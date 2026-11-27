import { describe, expect, it } from 'vitest';
import { BUILT_IN_DOCUMENTS } from '../../data/corpusDocuments';
import { chunkCorpus } from '../chunkingEngine';
import {
  extractClaimEntities,
  extractNumericClaims,
  judgeAnswerFaithfulness,
  judgeSentenceFaithfulness,
} from '../faithfulnessEngine';
import { buildHybridIndex, retrieveHybrid } from '../hybridRetrievalEngine';

const chunked = chunkCorpus(BUILT_IN_DOCUMENTS, {
  strategy: 'recursive-paragraph',
  chunkSize: 160,
  overlap: 30,
});
const index = buildHybridIndex(chunked.chunks);

describe('faithfulnessEngine', () => {
  it('tags verbatim grounded claims as SUPPORTED with high score and verified metrics/entities', () => {
    const ret = retrieveHybrid(
      index,
      'How does Con Cung prevent voucher double-spending with Redis Lua and SQL Server ROWVERSION?',
      { alpha: 0.5, topK: 5, rrfK: 60, enableReranker: true }
    );
    const sentence =
      'Before touching SQL Server, the API executes an atomic Redis Lua script acquiring a voucher mutex via SET voucher:lock:{code} {requestId} NX PX 15000 with a 15-second TTL and fencing token verification on release.';

    const judgment = judgeSentenceFaithfulness(sentence, 0, ret.results);
    expect(judgment.verdict).toBe('SUPPORTED');
    expect(judgment.score).toBeGreaterThanOrEqual(85);
    expect(judgment.badgeLabel).toMatch(/^SUPPORTED \(\d+%\)$/);
    expect(judgment.unverifiedNumbers).toHaveLength(0);
    expect(judgment.verifiedNumbers).toContain('15000');
    expect(judgment.verifiedEntities).toContain('Redis');
    expect(judgment.bestEvidence).not.toBeNull();
    expect(judgment.bestEvidence?.docCode).toBe('RFC-2026-014');
  });

  it('flags fabricated quantitative hallucinations as UNSUPPORTED / HALLUCINATION RISK', () => {
    const ret = retrieveHybrid(
      index,
      'What were VectraCloud FY2025 ARR and gross margin?',
      { alpha: 0.5, topK: 5, rrfK: 60, enableReranker: true }
    );
    const hallucination =
      'External analysts estimate $999.9 million ARR and 0.1ms global latency across 14,500 stores using Oracle Exadata.';

    const judgment = judgeSentenceFaithfulness(hallucination, 0, ret.results);
    expect(judgment.verdict).toBe('UNSUPPORTED');
    expect(judgment.badgeLabel).toBe('UNSUPPORTED / HALLUCINATION RISK');
    expect(judgment.unverifiedNumbers.length).toBeGreaterThanOrEqual(2);
    expect(judgment.unverifiedEntities).toContain('Oracle');
  });

  it('tags blended partially-grounded sentences as PARTIAL with exact score', () => {
    const ret = retrieveHybrid(
      index,
      'How does Con Cung prevent voucher double-spending with Redis Lua and SQL Server ROWVERSION?',
      { alpha: 0.5, topK: 5, rrfK: 60, enableReranker: true }
    );
    const partialSentence =
      'Con Cung uses Redis Lua locks and SQL Server ROWVERSION together with Kafka streaming partitions to replicate voucher audits.';

    const judgment = judgeSentenceFaithfulness(partialSentence, 0, ret.results);
    expect(judgment.verdict).toBe('PARTIAL');
    expect(judgment.badgeLabel).toMatch(/^PARTIAL \(\d+%\)$/);
    expect(judgment.score).toBeGreaterThanOrEqual(45);
    expect(judgment.score).toBeLessThan(75);
    expect(judgment.verifiedEntities).toContain('Redis');
    expect(judgment.unverifiedEntities).toContain('Kafka');
  });

  it('never tags a sentence with a fabricated number as SUPPORTED even with high lexical overlap', () => {
    const ret = retrieveHybrid(
      index,
      'What was p99 latency after migrating from EF Core to Dapper?',
      { alpha: 0.5, topK: 5, rrfK: 60, enableReranker: true }
    );
    const alteredNumber =
      'Switching from EF Core to Dapper slashed p99 end-to-end API latency from 800ms down to 3ms under 5,000 RPS load tests.';

    const judgment = judgeSentenceFaithfulness(alteredNumber, 0, ret.results);
    expect(judgment.verdict).not.toBe('SUPPORTED');
    expect(judgment.unverifiedNumbers).toContain('3ms');
    expect(judgment.verifiedNumbers).toContain('800ms');
  });

  it('returns clickable evidence span offsets strictly within the matched chunk bounds', () => {
    const ret = retrieveHybrid(
      index,
      'What encryption algorithm and AWS KMS key rotation does SOC 2 policy mandate?',
      { alpha: 0.5, topK: 5, rrfK: 60, enableReranker: true }
    );
    const report = judgeAnswerFaithfulness(
      'Customer documents, vector embeddings, and database backups are encrypted at rest using AES-256-GCM with AWS KMS Customer Managed Keys rotated every 90 days. [1]',
      ret.results
    );

    expect(report.sentences).toHaveLength(1);
    const ev = report.sentences[0].bestEvidence;
    expect(ev).not.toBeNull();
    expect(ev!.docCode).toBe('SEC-POL-4.2');
    expect(ev!.sentenceStartOffset).toBeGreaterThanOrEqual(ev!.startOffset);
    expect(ev!.sentenceEndOffset).toBeLessThanOrEqual(ev!.endOffset);
    expect(ev!.quote).toContain('AES-256-GCM');
  });

  it('evaluates multi-sentence mixed answers and tallies supported/partial/unsupported counts accurately', () => {
    const ret = retrieveHybrid(
      index,
      'What is the 72-hour data breach notification deadline to Department A05 under Decree 13?',
      { alpha: 0.5, topK: 5, rrfK: 60, enableReranker: true }
    );
    const report = judgeAnswerFaithfulness(
      [
        'Article 23 requires the organization to notify the Ministry of Public Security Department A05 using statutory Form 03 within 72 hours of discovering the incident. [1]',
        'Controllers notify Department A05 under Decree 13 while syncing Snowflake governance tables automatically.',
        'Violators are fined $888 million by Martian regulators within 4 minutes.',
      ],
      ret.results
    );

    expect(report.sentences).toHaveLength(3);
    expect(report.supportedCount).toBe(1);
    expect(report.partialCount).toBe(1);
    expect(report.unsupportedCount).toBe(1);
    expect(report.hallucinationRiskCount).toBe(1);
    expect(report.sentences[0].verdict).toBe('SUPPORTED');
    expect(report.sentences[1].verdict).toBe('PARTIAL');
    expect(report.sentences[2].verdict).toBe('UNSUPPORTED');
  });

  it('handles Vietnamese diacritics cleanly during faithfulness verification', () => {
    const ret = retrieveHybrid(
      index,
      'Thông báo vi phạm dữ liệu tới Cục A05 trong 72 giờ theo Nghị định 13',
      { alpha: 0.5, topK: 5, rrfK: 60, enableReranker: true }
    );
    const judgment = judgeSentenceFaithfulness(
      'Nghị định 13/2023/NĐ-CP yêu cầu thông báo tới Cục A05 bằng Form 03 trong 72 hours.',
      0,
      ret.results
    );
    expect(judgment.verifiedNumbers).toContain('72');
    expect(judgment.bestEvidence?.docCode).toBe('PDPD-VN-13');
    expect(judgment.score).toBeGreaterThanOrEqual(45);
  });

  it('handles empty retrieved chunk list gracefully with UNSUPPORTED verdict', () => {
    const report = judgeAnswerFaithfulness(
      'VectraCloud achieved $148.6 million ARR in FY2025.',
      []
    );
    expect(report.overallScore).toBe(0);
    expect(report.overallVerdict).toBe('UNSUPPORTED');
    expect(report.unsupportedCount).toBe(1);
    expect(report.sentences[0].bestEvidence).toBeNull();
  });

  it('handles empty answer text without throwing', () => {
    const ret = retrieveHybrid(index, 'SOC 2 encryption', {
      alpha: 0.5,
      topK: 3,
      rrfK: 60,
      enableReranker: true,
    });
    const report = judgeAnswerFaithfulness('   ', ret.results);
    expect(report.sentences).toHaveLength(0);
    expect(report.overallScore).toBe(0);
  });

  it('extracts numeric claims and technical entities accurately', () => {
    const nums = extractNumericClaims(
      'ARR reached $148.6M with 81.4% margin, 45ms p99 latency, and 5,000 RPS.'
    );
    expect(nums).toContain('$148.6m');
    expect(nums).toContain('81.4%');
    expect(nums).toContain('45ms');
    expect(nums).toContain('5000');

    const ents = extractClaimEntities(
      'SOC 2 Type II mandates AES-256-GCM encryption via AWS KMS and Redis Lua locks.'
    );
    expect(ents.some((e) => /SOC\s*2/i.test(e))).toBe(true);
    expect(ents.some((e) => /AES-256-GCM/i.test(e))).toBe(true);
    expect(ents).toContain('AWS');
    expect(ents).toContain('KMS');
    expect(ents).toContain('Redis');
  });
});
