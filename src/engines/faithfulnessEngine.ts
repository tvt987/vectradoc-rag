import type {
  EvidenceSpanMatch,
  FaithfulnessJudgeReport,
  FaithfulnessVerdict,
  RetrievedChunk,
  SentenceFaithfulnessJudgment,
} from '../types/rag';
import {
  lightStem,
  splitIntoSentenceSpans,
  stripDiacritics,
  tokenize,
} from './tokenizer';

const COMMON_SENTENCE_STARTERS = new Set([
  'the', 'this', 'that', 'these', 'those', 'when', 'where', 'while', 'with',
  'under', 'upon', 'every', 'all', 'prior', 'after', 'before', 'during',
  'within', 'however', 'additionally', 'furthermore', 'moreover', 'therefore',
  'combining', 'switching', 'processing', 'automated', 'production', 'enterprise',
  'security', 'customer', 'customers', 'management', 'engineering', 'administrative',
  'registered', 'synthetic', 'fourth-quarter', 'full-year', 'non-gaap', 'average',
  'layer', 'basic', 'sensitive', 'primary', 'staging', 'read-only', 'multi-region',
]);

function stripInlineCitations(text: string): string {
  return text.replace(/\s*(?:\[\d+\])+\s*/g, ' ').replace(/\s+/g, ' ').trim();
}

export function extractNumericClaims(text: string): string[] {
  const matches = text.match(
    /\$?\d+(?:[.,]\d+)?%?(?:[KMBkmb]\b|ms\b|rps\b|bps\b|h\b|hr\b|hrs\b|days?\b)?/g
  );
  if (!matches) return [];
  const normalized = matches
    .map((m) => m.toLowerCase().replace(/,/g, '').trim())
    .filter((m) => /\d/.test(m));
  return Array.from(new Set(normalized));
}

/**
 * Extracts high-signal domain entities & technical acronyms from a claim sentence
 * (e.g., Redis, Lua, ROWVERSION, Dapper, Keycloak, SOC 2, AES-256-GCM, KMS, A05, Decree 13, VectraCloud, Kafka).
 */
export function extractClaimEntities(text: string): string[] {
  const clean = stripInlineCitations(text);
  const found = new Set<string>();

  // 1. Compound technical identifiers & acronyms (uppercase/mixed, hyphenated versions, .NET 8, AES-256-GCM, SOC 2, CVSS 9.0, A05, CC6)
  const techPatterns = [
    /\.NET\s*\d+/gi,
    /\bAES-256(?:-GCM)?\b/gi,
    /\bTLS\s*1\.\d\b/gi,
    /\bSOC\s*2(?:\s*Type\s*II)?\b/gi,
    /\bDecree\s*13(?:\/2023\/ND-CP)?\b/gi,
    /\bForm\s*03\b/gi,
    /\bRule\s+of\s+40\b/gi,
    /\bSEV-[1-4]\b/gi,
    /\bCVSS\s*\d+(?:\.\d+)?\b/gi,
    /\bHTTP\s*\d{3}\b/gi,
    /\b(?:AWS|KMS|WORM|SIEM|DPIA|TIA|PDPD|CCCD|SSN|OIDC|FIDO2|MFA|IAM|JWKS|SLO|SLA|RPO|RTO|ARR|GAAP|FCF|NDR|POS|ORM|DLP|SAST|SCA|RAG|LLM|RRF|BM25|HNSW|SQL|API|PII|A05|CC6|CC7)\b/g,
    /\b[A-Z]{2,}[A-Z0-9_-]{1,}\b/g,
  ];

  for (const pat of techPatterns) {
    const matches = clean.match(pat);
    if (!matches) continue;
    for (const m of matches) {
      const norm = m.trim();
      if (norm.length >= 2) found.add(norm);
    }
  }

  // 2. Proper-cased technical/organization terms (excluding generic sentence starters)
  const words = clean.match(/\b[A-Z][a-zA-Z0-9]+(?:-[A-Z][a-zA-Z0-9]+)?\b/g) ?? [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const lower = w.toLowerCase();
    if (w.length < 3) continue;
    if (COMMON_SENTENCE_STARTERS.has(lower)) continue;
    // Skip very generic English title words unless camelCase or technical
    if (
      /^(?:Vietnam|Vietnamese|Con|Cung|Redis|Lua|Dapper|Keycloak|OpenTelemetry|Prometheus|Grafana|HashiCorp|Vault|VectraCloud|Qdrant|Kafka|MongoDB|PostgreSQL|Oracle|Snowflake|Databricks|Kubernetes|Docker|Claude|OpenAI|Gemini|Article|Ministry|Department|Entity|Framework|Server|Always|Double|Tet|Luhn|Zero-Trust|Cross-Encoder|Microservices|Always-On)$/i.test(
        w
      ) ||
      /[a-z][A-Z]/.test(w)
    ) {
      found.add(w);
    }
  }

  return Array.from(found);
}

function locateBestSentenceInChunk(
  chunk: RetrievedChunk,
  claimTokenSet: Set<string>,
  claimNumbers: string[]
): {
  sentenceStartOffset: number;
  sentenceEndOffset: number;
  quote: string;
} {
  const spans = splitIntoSentenceSpans(chunk.chunk.text, chunk.chunk.startOffset);
  let bestSpan = spans[0] ?? {
    text: chunk.chunk.text,
    startOffset: chunk.chunk.startOffset,
    endOffset: chunk.chunk.endOffset,
    wordCount: chunk.chunk.wordCount,
  };
  let bestScore = -1;

  for (const span of spans) {
    if (/^#{1,4}\s+/.test(span.text) && spans.length > 1) continue;
    const sTokens = new Set(
      tokenize(span.text, { removeStopwords: true, foldDiacritics: true }).map(
        lightStem
      )
    );
    let hits = 0;
    for (const t of claimTokenSet) {
      if (sTokens.has(t)) hits++;
    }
    const folded = stripDiacritics(span.text).toLowerCase();
    let numHits = 0;
    for (const num of claimNumbers) {
      const bare = num.replace(/[$%]/g, '');
      if (folded.includes(num) || (bare.length > 0 && folded.includes(bare))) {
        numHits++;
      }
    }
    const score =
      (claimTokenSet.size > 0 ? hits / claimTokenSet.size : 0) * 0.75 +
      (claimNumbers.length > 0 ? numHits / claimNumbers.length : 0) * 0.25;

    if (score > bestScore) {
      bestScore = score;
      bestSpan = span;
    }
  }

  const cleanedQuote = bestSpan.text.replace(/^[-*•]\s+/, '').trim();
  return {
    sentenceStartOffset: bestSpan.startOffset,
    sentenceEndOffset: bestSpan.endOffset,
    quote:
      cleanedQuote.length > 280
        ? cleanedQuote.slice(0, 277).trimEnd() + '...'
        : cleanedQuote,
  };
}

function formatVerdictBadge(verdict: FaithfulnessVerdict, score: number): string {
  if (verdict === 'SUPPORTED') return `SUPPORTED (${score}%)`;
  if (verdict === 'PARTIAL') return `PARTIAL (${score}%)`;
  return 'UNSUPPORTED / HALLUCINATION RISK';
}

/**
 * Evaluates a single answer sentence against retrieved top-K chunk spans using
 * lexical overlap + numeric claim verification + entity grounding.
 */
export function judgeSentenceFaithfulness(
  rawSentence: string,
  sentenceIndex: number,
  retrievedChunks: RetrievedChunk[]
): SentenceFaithfulnessJudgment {
  const sentence = stripInlineCitations(rawSentence);
  const claimTokens = Array.from(
    new Set(
      tokenize(sentence, { removeStopwords: true, foldDiacritics: true }).map(
        lightStem
      )
    )
  );
  const claimTokenSet = new Set(claimTokens);
  const claimNumbers = extractNumericClaims(sentence);
  const claimEntities = extractClaimEntities(sentence);

  if (retrievedChunks.length === 0 || claimTokens.length === 0) {
    return {
      sentenceIndex,
      sentence,
      verdict: 'UNSUPPORTED',
      badgeLabel: 'UNSUPPORTED / HALLUCINATION RISK',
      score: 0,
      lexicalOverlap: 0,
      numericScore: claimNumbers.length === 0 ? 100 : 0,
      entityScore: claimEntities.length === 0 ? 100 : 0,
      verifiedNumbers: [],
      unverifiedNumbers: claimNumbers,
      verifiedEntities: [],
      unverifiedEntities: claimEntities,
      bestEvidence: null,
      evidenceSpans: [],
      rationale:
        retrievedChunks.length === 0
          ? 'No retrieved context chunks available to verify this claim.'
          : 'Sentence contains insufficient verifiable lexical terms.',
    };
  }

  // Build corpus-union evidence across top-K chunks AND score each individual chunk
  const unionTokens = new Set<string>();
  const unionNumbers = new Set<string>();
  let unionFolded = '';

  const spanMatches: EvidenceSpanMatch[] = [];

  for (const r of retrievedChunks) {
    const chunkText = r.chunk.text;
    const foldedChunk = stripDiacritics(chunkText).toLowerCase();
    const chunkTokens = new Set(
      tokenize(chunkText, { removeStopwords: true, foldDiacritics: true }).map(
        lightStem
      )
    );
    const chunkNums = new Set(extractNumericClaims(chunkText));

    unionFolded += ' ' + foldedChunk;
    for (const t of chunkTokens) unionTokens.add(t);
    for (const n of chunkNums) unionNumbers.add(n);

    const matchedTokens = claimTokens.filter((t) => chunkTokens.has(t));
    const matchedNumbers = claimNumbers.filter((num) => {
      const bare = num.replace(/[$%]/g, '');
      return (
        chunkNums.has(num) ||
        foldedChunk.includes(num) ||
        (bare.length > 0 && foldedChunk.includes(bare))
      );
    });
    const matchedEntities = claimEntities.filter((ent) => {
      const foldedEnt = stripDiacritics(ent).toLowerCase();
      return foldedChunk.includes(foldedEnt);
    });

    const overlapRatio =
      claimTokens.length > 0 ? matchedTokens.length / claimTokens.length : 0;

    if (matchedTokens.length > 0 || matchedNumbers.length > 0 || matchedEntities.length > 0) {
      const bestLoc = locateBestSentenceInChunk(r, claimTokenSet, claimNumbers);
      spanMatches.push({
        chunkId: r.chunk.id,
        docId: r.chunk.docId,
        docCode: r.chunk.docCode,
        docTitle: r.chunk.docTitle,
        heading: r.chunk.heading,
        startOffset: r.chunk.startOffset,
        endOffset: r.chunk.endOffset,
        sentenceStartOffset: bestLoc.sentenceStartOffset,
        sentenceEndOffset: bestLoc.sentenceEndOffset,
        quote: bestLoc.quote,
        overlapRatio: Number(overlapRatio.toFixed(4)),
        matchedTokens,
        matchedNumbers,
        matchedEntities,
      });
    }
  }

  spanMatches.sort(
    (a, b) =>
      b.overlapRatio - a.overlapRatio ||
      b.matchedNumbers.length - a.matchedNumbers.length ||
      b.matchedEntities.length - a.matchedEntities.length
  );

  const bestEvidence = spanMatches[0] ?? null;

  // Lexical overlap blends best single chunk (75%) + top-K union (25%) for fair multi-chunk grounding
  const bestChunkLex = bestEvidence ? bestEvidence.overlapRatio : 0;
  const unionMatchedCount = claimTokens.filter((t) => unionTokens.has(t)).length;
  const unionLex =
    claimTokens.length > 0 ? unionMatchedCount / claimTokens.length : 0;
  const blendedLex = 0.75 * bestChunkLex + 0.25 * unionLex;
  const lexicalOverlap = Math.round(blendedLex * 100);

  // Numeric claim verification across top-K chunks
  const verifiedNumbers: string[] = [];
  const unverifiedNumbers: string[] = [];
  for (const num of claimNumbers) {
    const bare = num.replace(/[$%]/g, '');
    if (
      unionNumbers.has(num) ||
      unionFolded.includes(num) ||
      (bare.length > 0 && unionFolded.includes(bare))
    ) {
      verifiedNumbers.push(num);
    } else {
      unverifiedNumbers.push(num);
    }
  }
  const numericRatio =
    claimNumbers.length > 0 ? verifiedNumbers.length / claimNumbers.length : 1;
  const numericScore = Math.round(numericRatio * 100);

  // Entity claim verification across top-K chunks
  const verifiedEntities: string[] = [];
  const unverifiedEntities: string[] = [];
  for (const ent of claimEntities) {
    const foldedEnt = stripDiacritics(ent).toLowerCase();
    const stemEnt = lightStem(foldedEnt);
    if (unionFolded.includes(foldedEnt) || unionTokens.has(stemEnt)) {
      verifiedEntities.push(ent);
    } else {
      unverifiedEntities.push(ent);
    }
  }
  const entityRatio =
    claimEntities.length > 0 ? verifiedEntities.length / claimEntities.length : 1;
  const entityScore = Math.round(entityRatio * 100);

  // Weighted grounding score + strict hallucination penalties for fabricated numbers/entities
  let rawScore = 0.56 * blendedLex + 0.24 * numericRatio + 0.20 * entityRatio;
  if (unverifiedNumbers.length > 0) {
    const numMissFrac = unverifiedNumbers.length / Math.max(1, claimNumbers.length);
    rawScore -= 0.34 * numMissFrac;
  }
  if (unverifiedEntities.length > 0) {
    const entMissFrac = unverifiedEntities.length / Math.max(1, claimEntities.length);
    rawScore -= 0.18 * entMissFrac;
  }

  let score = Math.max(0, Math.min(100, Math.round(rawScore * 100)));

  // Enforce guardrails: fabricated numbers cannot masquerade as SUPPORTED
  if (unverifiedNumbers.length > 0 && score >= 75) {
    score = verifiedNumbers.length > 0 ? 68 : 42;
  }

  let verdict: FaithfulnessVerdict;
  if (score >= 75 && unverifiedNumbers.length === 0) {
    verdict = 'SUPPORTED';
  } else if (
    score >= 45 &&
    !(unverifiedNumbers.length >= 2 && verifiedNumbers.length === 0)
  ) {
    verdict = 'PARTIAL';
  } else {
    verdict = 'UNSUPPORTED';
  }

  // Construct transparent diagnostic rationale
  let rationale: string;
  if (verdict === 'SUPPORTED') {
    rationale = `Grounded in ${bestEvidence?.docCode ?? 'source'} (${bestEvidence?.chunkId ?? 'span'}): ${lexicalOverlap}% lexical match${
      verifiedNumbers.length > 0
        ? `, verified metrics (${verifiedNumbers.join(', ')})`
        : ''
    }${
      verifiedEntities.length > 0
        ? `, verified entities (${verifiedEntities.slice(0, 4).join(', ')})`
        : ''
    }.`;
  } else if (verdict === 'PARTIAL') {
    const gaps: string[] = [];
    if (unverifiedNumbers.length > 0) {
      gaps.push(`unverified metric(s): ${unverifiedNumbers.join(', ')}`);
    }
    if (unverifiedEntities.length > 0) {
      gaps.push(`unverified entity(ies): ${unverifiedEntities.join(', ')}`);
    }
    if (gaps.length === 0) {
      gaps.push(`partial lexical entailment (${lexicalOverlap}%)`);
    }
    rationale = `Partially grounded in ${bestEvidence?.docCode ?? 'retrieved context'} — ${gaps.join('; ')}.`;
  } else {
    const risks: string[] = [];
    if (unverifiedNumbers.length > 0) {
      risks.push(`fabricated/unverified numbers (${unverifiedNumbers.join(', ')})`);
    }
    if (unverifiedEntities.length > 0) {
      risks.push(`ungrounded entities (${unverifiedEntities.join(', ')})`);
    }
    if (risks.length === 0) {
      risks.push(`insufficient lexical entailment (${lexicalOverlap}%)`);
    }
    rationale = `Hallucination risk flagged: ${risks.join(' and ')} not supported by top-K retrieved chunks.`;
  }

  return {
    sentenceIndex,
    sentence,
    verdict,
    badgeLabel: formatVerdictBadge(verdict, score),
    score,
    lexicalOverlap,
    numericScore,
    entityScore,
    verifiedNumbers,
    unverifiedNumbers,
    verifiedEntities,
    unverifiedEntities,
    bestEvidence,
    evidenceSpans: spanMatches.slice(0, 3),
    rationale,
  };
}

/**
 * Evaluates a multi-sentence answer against retrieved top-K chunks, returning
 * per-sentence SUPPORTED / PARTIAL / UNSUPPORTED verdicts and clickable evidence spans.
 */
export function judgeAnswerFaithfulness(
  answerOrSentences: string | string[],
  retrievedChunks: RetrievedChunk[]
): FaithfulnessJudgeReport {
  const start = performance.now();

  const rawSentences: string[] = Array.isArray(answerOrSentences)
    ? answerOrSentences
        .map((s) => stripInlineCitations(s))
        .filter((s) => s.length > 0)
    : splitIntoSentenceSpans(answerOrSentences, 0)
        .map((s) => stripInlineCitations(s.text))
        .filter((s) => s.length > 0);

  if (rawSentences.length === 0) {
    return {
      overallScore: 0,
      overallVerdict: 'UNSUPPORTED',
      supportedCount: 0,
      partialCount: 0,
      unsupportedCount: 0,
      hallucinationRiskCount: 0,
      sentences: [],
      latencyMs: Number((performance.now() - start).toFixed(2)),
    };
  }

  const sentences = rawSentences.map((sent, idx) =>
    judgeSentenceFaithfulness(sent, idx, retrievedChunks)
  );

  const supportedCount = sentences.filter((s) => s.verdict === 'SUPPORTED').length;
  const partialCount = sentences.filter((s) => s.verdict === 'PARTIAL').length;
  const unsupportedCount = sentences.filter((s) => s.verdict === 'UNSUPPORTED').length;

  const meanScore =
    sentences.reduce((sum, s) => sum + s.score, 0) / sentences.length;
  const hallucinationPenalty = (unsupportedCount / sentences.length) * 18;
  const overallScore = Math.max(
    0,
    Math.min(100, Math.round(meanScore - hallucinationPenalty))
  );

  let overallVerdict: FaithfulnessVerdict;
  if (overallScore >= 75 && unsupportedCount === 0) {
    overallVerdict = 'SUPPORTED';
  } else if (overallScore >= 45) {
    overallVerdict = 'PARTIAL';
  } else {
    overallVerdict = 'UNSUPPORTED';
  }

  return {
    overallScore,
    overallVerdict,
    supportedCount,
    partialCount,
    unsupportedCount,
    hallucinationRiskCount: unsupportedCount,
    sentences,
    latencyMs: Number((performance.now() - start).toFixed(2)),
  };
}
