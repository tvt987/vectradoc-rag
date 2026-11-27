import { describe, expect, it } from 'vitest';
import { BUILT_IN_DOCUMENTS } from '../../data/corpusDocuments';
import {
  buildGroundedByokPrompt,
  finalizeByokAnswer,
  parseGeminiSseLine,
  parseOpenAiSseLine,
} from '../byokLlmEngine';
import { chunkCorpus } from '../chunkingEngine';
import { buildHybridIndex, retrieveHybrid } from '../hybridRetrievalEngine';

const { chunks } = chunkCorpus(BUILT_IN_DOCUMENTS, {
  strategy: 'recursive-paragraph',
  chunkSize: 160,
  overlap: 30,
});
const index = buildHybridIndex(chunks);

describe('byokLlmEngine', () => {
  it('builds a citation-enforced prompt and redacts PII before context leaves the browser', () => {
    const retrieval = retrieveHybrid(
      index,
      'RFC escalation email architect.ops and on-call mobile hotline',
      { alpha: 0.5, topK: 3, rrfK: 60, enableReranker: true }
    );

    const built = buildGroundedByokPrompt(
      'Who is the on-call contact?',
      retrieval.results,
      true
    );

    expect(built.systemPrompt).toContain('[1]');
    expect(built.userPrompt).toContain('[1]');
    expect(built.userPrompt).not.toContain('architect.ops@concung-enterprise.vn');
    expect(built.userPrompt).not.toContain('sk-test-VectraDocSandboxKey9876543210ABC');
    expect(built.redactedCount).toBeGreaterThan(0);
  });

  it('parses OpenAI SSE delta lines and ignores [DONE] sentinel', () => {
    expect(
      parseOpenAiSseLine(
        'data: {"choices":[{"delta":{"content":"Redis Lua "}}]}'
      )
    ).toBe('Redis Lua ');
    expect(parseOpenAiSseLine('data: [DONE]')).toBeNull();
    expect(parseOpenAiSseLine(': keepalive')).toBeNull();
    expect(parseOpenAiSseLine('data: {malformed')).toBeNull();
  });

  it('parses Gemini SSE streamGenerateContent lines cleanly', () => {
    expect(
      parseGeminiSseLine(
        'data: {"candidates":[{"content":{"parts":[{"text":"72 hours [1]."}]}}]}'
      )
    ).toBe('72 hours [1].');
    expect(parseGeminiSseLine('data: {"candidates":[]}')).toBeNull();
    expect(parseGeminiSseLine('')).toBeNull();
  });

  it('finalizes a grounded BYOK response and verifies high faithfulness via deterministic auditor', () => {
    const query =
      'How does Con Cung prevent voucher double-spending with Redis Lua and SQL Server ROWVERSION?';
    const retrieval = retrieveHybrid(index, query, {
      alpha: 0.5,
      topK: 4,
      rrfK: 60,
      enableReranker: true,
    });
    const built = buildGroundedByokPrompt(query, retrieval.results, true);

    // Cite both [1] and [2] as an LLM would across retrieved top chunks
    const simulatedLlmText =
      'Our two-tier concurrency defense combines distributed Redis Lua locks with SQL Server optimistic concurrency [1][2]. Before touching SQL Server, the API executes an atomic Redis Lua script acquiring a voucher mutex with a 15-second TTL and fencing token verification [1][2].';

    const finalized = finalizeByokAnswer(
      query,
      simulatedLlmText,
      retrieval.results,
      built.citations,
      {
        enablePiiGuard: true,
        latencyMs: 312.4,
        preRedactedCount: built.redactedCount,
      }
    );

    expect(finalized.segments.length).toBe(2);
    expect(finalized.citations.length).toBeGreaterThanOrEqual(1);
    expect(finalized.audit.faithfulnessScore).toBeGreaterThanOrEqual(80);
    expect(finalized.audit.unsupportedClaimsCount).toBe(0);
  });

  it('catches fabricated numbers inside a BYOK LLM answer via deterministic numeric entailment auditing', () => {
    const query = 'What was VectraCloud FY2025 ARR?';
    const retrieval = retrieveHybrid(index, query, {
      alpha: 0.5,
      topK: 3,
      rrfK: 60,
      enableReranker: true,
    });
    const built = buildGroundedByokPrompt(query, retrieval.results, true);

    const hallucinatedLlmText =
      'VectraCloud closed FY2025 with $999.9 million ARR and 99.5% gross margin [1].';

    const finalized = finalizeByokAnswer(
      query,
      hallucinatedLlmText,
      retrieval.results,
      built.citations,
      {
        enablePiiGuard: true,
        latencyMs: 250,
        preRedactedCount: 0,
      }
    );

    expect(finalized.audit.unsupportedClaimsCount).toBe(1);
    expect(finalized.audit.claims[0].unverifiedNumbers).toContain('$999.9');
  });

  it('scrubs any PII accidentally echoed by a BYOK LLM response when PII guard is active', () => {
    const query = 'Who is the DPO?';
    const retrieval = retrieveHybrid(index, query, {
      alpha: 0.5,
      topK: 2,
      rrfK: 60,
      enableReranker: true,
    });
    const built = buildGroundedByokPrompt(query, retrieval.results, true);

    const leakyLlmText =
      'Contact privacy.dpo@vectracloud.vn with card 4532-0151-1283-0366 [1].';
    const finalized = finalizeByokAnswer(
      query,
      leakyLlmText,
      retrieval.results,
      built.citations,
      {
        enablePiiGuard: true,
        latencyMs: 120,
        preRedactedCount: 0,
      }
    );

    expect(finalized.plainText).toContain('[REDACTED:EMAIL]');
    expect(finalized.plainText).toContain('[REDACTED:CREDIT_CARD]');
    expect(finalized.piiRedactedCount).toBeGreaterThanOrEqual(2);
  });
});
