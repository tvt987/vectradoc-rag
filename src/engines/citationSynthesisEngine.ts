import type {
  AnswerSegment,
  CitationRef,
  ClaimAudit,
  FaithfulnessAudit,
  RetrievedChunk,
  SynthesizedAnswer,
} from '../types/rag';
import { scanAndRedactPii, scanPromptInjection } from './piiGuardEngine';
import {
  lightStem,
  splitIntoSentenceSpans,
  stripDiacritics,
  tokenize,
} from './tokenizer';

interface CandidateSentence {
  text: string;
  startOffset: number;
  endOffset: number;
  chunkIdx: number;
  retrieved: RetrievedChunk;
  tokens: string[];
  tokenSet: Set<string>;
  score: number;
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const item of a) {
    if (b.has(item)) inter++;
  }
  const union = a.size + b.size - inter;
  return union > 0 ? inter / union : 0;
}

function extractNumericTokens(text: string): string[] {
  const matches = text.match(/\$?\d+(?:[.,]\d+)?%?(?:[KMBkmb]|ms|rps|bps|h|hr|hrs|days?)?/g);
  if (!matches) return [];
  return Array.from(
    new Set(matches.map((m) => m.toLowerCase().replace(/,/g, '')))
  );
}

/**
 * Deterministic sentence-level claim verification against cited source chunks.
 * Can be called both for synthesized answers and for auditing arbitrary candidate claims
 * to surface unsupported/hallucinated statements.
 */
export function auditClaimsAgainstSources(
  segments: AnswerSegment[],
  citations: CitationRef[],
  sourceChunksById: Map<string, RetrievedChunk>,
  queryTerms: string[]
): FaithfulnessAudit {
  if (segments.length === 0) {
    return {
      faithfulnessScore: 0,
      contextCoverage: 0,
      citationDensity: 0,
      supportedClaimsCount: 0,
      unsupportedClaimsCount: 0,
      claims: [],
      abstained: true,
    };
  }

  const citationMap = new Map<number, CitationRef>();
  for (const c of citations) {
    citationMap.set(c.citationNumber, c);
  }

  const claims: ClaimAudit[] = [];
  let totalSupport = 0;
  let totalCitationsUsed = 0;
  const coveredQueryTerms = new Set<string>();
  const queryTermSet = new Set(queryTerms);

  segments.forEach((seg, idx) => {
    const claimTokens = tokenize(seg.text, {
      removeStopwords: true,
      foldDiacritics: true,
    }).map(lightStem);
    const uniqueClaimTokens = Array.from(new Set(claimTokens));
    const claimNumbers = extractNumericTokens(seg.text);

    for (const t of uniqueClaimTokens) {
      if (queryTermSet.has(t)) coveredQueryTerms.add(t);
    }

    totalCitationsUsed += seg.citationNumbers.length;

    // Collect combined token set & text of all cited source chunks
    const citedSourceTokens = new Set<string>();
    const citedSourceNumbers = new Set<string>();
    let combinedSourceFolded = '';

    for (const cNum of seg.citationNumbers) {
      const ref = citationMap.get(cNum);
      if (!ref) continue;
      const retrieved = sourceChunksById.get(ref.chunkId);
      const sourceText = retrieved ? retrieved.chunk.text : ref.quote;
      combinedSourceFolded += ' ' + stripDiacritics(sourceText).toLowerCase();

      for (const tok of tokenize(sourceText, {
        removeStopwords: true,
        foldDiacritics: true,
      }).map(lightStem)) {
        citedSourceTokens.add(tok);
      }
      for (const num of extractNumericTokens(sourceText)) {
        citedSourceNumbers.add(num);
      }
    }

    if (seg.citationNumbers.length === 0 || citedSourceTokens.size === 0) {
      claims.push({
        sentenceIndex: idx,
        sentence: seg.text,
        citationNumbers: seg.citationNumbers,
        supportScore: 0,
        verifiedNumbers: [],
        unverifiedNumbers: claimNumbers,
        supported: false,
        reason: 'Claim lacks verifiable source citation.',
      });
      return;
    }

    // Lexical entailment overlap
    let matchedTokens = 0;
    for (const tok of uniqueClaimTokens) {
      if (citedSourceTokens.has(tok)) matchedTokens++;
    }
    const tokenRatio =
      uniqueClaimTokens.length > 0
        ? matchedTokens / uniqueClaimTokens.length
        : 1;

    // Exact numeric preservation verification
    const verifiedNumbers: string[] = [];
    const unverifiedNumbers: string[] = [];
    for (const num of claimNumbers) {
      const bare = num.replace(/[$%]/g, '');
      if (
        citedSourceNumbers.has(num) ||
        combinedSourceFolded.includes(num) ||
        combinedSourceFolded.includes(bare)
      ) {
        verifiedNumbers.push(num);
      } else {
        unverifiedNumbers.push(num);
      }
    }

    const numericPenalty =
      claimNumbers.length > 0
        ? (unverifiedNumbers.length / claimNumbers.length) * 0.45
        : 0;
    const rawScore = Math.max(0, Math.min(1, tokenRatio - numericPenalty));
    const supportScore = Math.round(rawScore * 100);
    const supported = supportScore >= 60 && unverifiedNumbers.length === 0;

    totalSupport += supportScore;
    claims.push({
      sentenceIndex: idx,
      sentence: seg.text,
      citationNumbers: seg.citationNumbers,
      supportScore,
      verifiedNumbers,
      unverifiedNumbers,
      supported,
      reason: supported
        ? 'Verbatim token & numeric entailment verified against cited span.'
        : unverifiedNumbers.length > 0
          ? `Unverified quantitative value(s): ${unverifiedNumbers.join(', ')}`
          : 'Low lexical overlap with cited passage.',
    });
  });

  const supportedClaimsCount = claims.filter((c) => c.supported).length;
  const unsupportedClaimsCount = claims.length - supportedClaimsCount;
  const avgSupport = claims.length > 0 ? totalSupport / claims.length : 0;
  const unsupportedPenalty =
    claims.length > 0 ? (unsupportedClaimsCount / claims.length) * 25 : 0;
  const faithfulnessScore = Math.max(
    0,
    Math.min(100, Math.round(avgSupport - unsupportedPenalty))
  );

  // Context coverage measures how well cited chunks + answer cover query concepts
  for (const cit of citations) {
    const citTokens = tokenize(cit.quote, {
      removeStopwords: true,
      foldDiacritics: true,
    }).map(lightStem);
    for (const t of citTokens) {
      if (queryTermSet.has(t)) coveredQueryTerms.add(t);
    }
  }
  const contextCoverage =
    queryTermSet.size > 0
      ? Math.round((coveredQueryTerms.size / queryTermSet.size) * 100)
      : 100;

  return {
    faithfulnessScore,
    contextCoverage,
    citationDensity: Number((totalCitationsUsed / claims.length).toFixed(2)),
    supportedClaimsCount,
    unsupportedClaimsCount,
    claims,
    abstained: false,
  };
}

export interface SynthesisOptions {
  maxSentences?: number;
  enablePiiGuard?: boolean;
  blockPromptInjection?: boolean;
}

/**
 * Synthesizes a structured, multi-sentence extractive grounded answer strictly
 * from top retrieved chunks, attaching verifiable [1][2] citation spans and
 * computing deterministic Faithfulness & Context Coverage metrics.
 */
export function synthesizeGroundedAnswer(
  query: string,
  retrievedChunks: RetrievedChunk[],
  options: SynthesisOptions = {}
): SynthesizedAnswer {
  const start = performance.now();
  const maxSentences = options.maxSentences ?? 4;
  const enablePiiGuard = options.enablePiiGuard ?? true;
  const blockPromptInjection = options.blockPromptInjection ?? true;

  // 1. Prompt injection firewall scan
  const injectionReport = scanPromptInjection(query);
  if (blockPromptInjection && !injectionReport.safe) {
    return {
      query,
      segments: [],
      plainText:
        'Security Guardrail Triggered: Query matched high-risk prompt injection or policy bypass patterns and was blocked prior to answer synthesis.',
      citations: [],
      audit: {
        faithfulnessScore: 100,
        contextCoverage: 0,
        citationDensity: 0,
        supportedClaimsCount: 0,
        unsupportedClaimsCount: 0,
        claims: [],
        abstained: true,
      },
      latencyMs: Number((performance.now() - start).toFixed(2)),
      piiRedactedCount: 0,
      injectionBlocked: true,
      injectionReport,
    };
  }

  const queryTerms = Array.from(
    new Set(
      tokenize(query, { removeStopwords: true, foldDiacritics: true }).map(
        lightStem
      )
    )
  );
  const queryTermSet = new Set(queryTerms);
  const asksQuantitative =
    /\b(?:how\s+much|how\s+many|what\s+(?:is|was|are)\s+the|sla|latency|rate|margin|arr|revenue|hours?|days?|percent|%|rps|p99|score|budget|penalty|bao\s+nhieu|thoi\s+han)\b/i.test(
      stripDiacritics(query)
    );

  // 2. Check evidence sufficiency threshold (abstain rather than hallucinate!)
  const bestEvidence = retrievedChunks.reduce(
    (best, r) =>
      Math.max(best, r.bm25Score > 0 ? 1 : 0, r.cosineScore >= 0.14 ? 1 : 0),
    0
  );
  const topRelevanceWeak =
    retrievedChunks.length === 0 ||
    bestEvidence === 0 ||
    (retrievedChunks[0].bm25Score < 0.25 &&
      retrievedChunks[0].cosineScore < 0.14);

  if (topRelevanceWeak) {
    return {
      query,
      segments: [],
      plainText:
        'Insufficient grounded evidence in the active document corpus to answer this query reliably. Try enabling additional documents, adjusting the hybrid alpha slider, or refining your search terms.',
      citations: [],
      audit: {
        faithfulnessScore: 100,
        contextCoverage: 0,
        citationDensity: 0,
        supportedClaimsCount: 0,
        unsupportedClaimsCount: 0,
        claims: [],
        abstained: true,
      },
      latencyMs: Number((performance.now() - start).toFixed(2)),
      piiRedactedCount: 0,
      injectionBlocked: false,
      injectionReport,
    };
  }

  // 3. Extract and score candidate verbatim sentences from top retrieved chunks
  const candidates: CandidateSentence[] = [];
  const sourceChunksById = new Map<string, RetrievedChunk>();

  retrievedChunks.slice(0, 5).forEach((retrieved, chunkIdx) => {
    sourceChunksById.set(retrieved.chunk.id, retrieved);
    const spans = splitIntoSentenceSpans(
      retrieved.chunk.text,
      retrieved.chunk.startOffset
    );

    for (const span of spans) {
      // Skip bare markdown headings or ultra-short fragments
      if (/^#{1,4}\s+/.test(span.text)) continue;
      if (span.wordCount < 6) continue;

      const cleanText = span.text.replace(/^[-*•]\s+/, '').trim();
      if (cleanText.length < 24) continue;

      const sTokens = tokenize(cleanText, {
        removeStopwords: true,
        foldDiacritics: true,
      }).map(lightStem);
      if (sTokens.length === 0) continue;

      const sSet = new Set(sTokens);
      let hits = 0;
      for (const qt of queryTermSet) {
        if (sSet.has(qt)) hits++;
      }

      const queryOverlap =
        queryTermSet.size > 0 ? hits / queryTermSet.size : 0;
      if (hits === 0 && chunkIdx > 1) continue;

      const hasNumbers = /\d/.test(cleanText);
      const quantBonus = asksQuantitative && hasNumbers ? 0.16 : hasNumbers ? 0.05 : 0;
      const rankPrior = 1 / (1 + chunkIdx * 0.45);
      const chunkScoreFactor = Math.min(1, retrieved.rerankScore || 0.5);

      const score =
        0.52 * queryOverlap +
        0.24 * rankPrior +
        0.14 * chunkScoreFactor +
        quantBonus;

      candidates.push({
        text: cleanText,
        startOffset: span.startOffset,
        endOffset: span.endOffset,
        chunkIdx,
        retrieved,
        tokens: sTokens,
        tokenSet: sSet,
        score,
      });
    }
  });

  // Fallback if chunks only had bullet/short lines
  if (candidates.length === 0 && retrievedChunks.length > 0) {
    const top = retrievedChunks[0];
    sourceChunksById.set(top.chunk.id, top);
    const fallbackText = top.chunk.text.trim();
    const fallbackTokens = tokenize(fallbackText, {
      removeStopwords: true,
      foldDiacritics: true,
    }).map(lightStem);
    candidates.push({
      text: fallbackText,
      startOffset: top.chunk.startOffset,
      endOffset: top.chunk.endOffset,
      chunkIdx: 0,
      retrieved: top,
      tokens: fallbackTokens,
      tokenSet: new Set(fallbackTokens),
      score: 0.8,
    });
  }

  // 4. Maximal Marginal Relevance (MMR) selection for diverse, non-redundant grounded synthesis
  const selected: CandidateSentence[] = [];
  const remaining = [...candidates].sort((a, b) => b.score - a.score);
  const lambda = 0.74;

  while (selected.length < maxSentences && remaining.length > 0) {
    let bestIdx = 0;
    let bestMmr = -Infinity;

    for (let i = 0; i < remaining.length; i++) {
      const cand = remaining[i];
      let maxSim = 0;
      for (const chosen of selected) {
        const sim = jaccardSimilarity(cand.tokenSet, chosen.tokenSet);
        if (sim > maxSim) maxSim = sim;
      }
      // Reject near-duplicate sentences from overlapping chunk windows
      if (maxSim >= 0.72) continue;

      const mmrScore = lambda * cand.score - (1 - lambda) * maxSim;
      if (mmrScore > bestMmr) {
        bestMmr = mmrScore;
        bestIdx = i;
      }
    }

    if (bestMmr === -Infinity) break;
    selected.push(remaining.splice(bestIdx, 1)[0]);
  }

  // Order selected evidence cleanly by source rank then document offset
  selected.sort(
    (a, b) => a.chunkIdx - b.chunkIdx || a.startOffset - b.startOffset
  );

  // 5. Assign sequential [1][2][3] citation numbers per unique cited chunk & apply optional PII redaction
  const chunkIdToCitationNum = new Map<string, number>();
  const citations: CitationRef[] = [];
  let totalPiiRedacted = 0;

  const segments: AnswerSegment[] = selected.map((item) => {
    const chunkId = item.retrieved.chunk.id;
    let citNum = chunkIdToCitationNum.get(chunkId);

    let sentenceOut = item.text;
    if (enablePiiGuard) {
      const pii = scanAndRedactPii(sentenceOut);
      if (pii.findings.length > 0) {
        sentenceOut = pii.redactedText;
        totalPiiRedacted += pii.findings.length;
      }
    }

    if (citNum === undefined) {
      citNum = citations.length + 1;
      chunkIdToCitationNum.set(chunkId, citNum);

      let quoteOut = item.text;
      if (enablePiiGuard) {
        quoteOut = scanAndRedactPii(quoteOut).redactedText;
      }

      citations.push({
        citationNumber: citNum,
        chunkId,
        docId: item.retrieved.chunk.docId,
        docTitle: item.retrieved.chunk.docTitle,
        docCode: item.retrieved.chunk.docCode,
        heading: item.retrieved.chunk.heading,
        startOffset: item.retrieved.chunk.startOffset,
        endOffset: item.retrieved.chunk.endOffset,
        sentenceStartOffset: item.startOffset,
        sentenceEndOffset: item.endOffset,
        quote: quoteOut,
        bm25Score: item.retrieved.bm25Score,
        cosineScore: item.retrieved.cosineScore,
        rrfScore: item.retrieved.rrfScore,
        finalScore: item.retrieved.finalScore,
      });
    }

    // Ensure clean terminal punctuation
    if (!/[.!?]$/.test(sentenceOut)) {
      sentenceOut += '.';
    }

    return {
      text: sentenceOut,
      citationNumbers: [citNum],
      supported: true,
    };
  });

  // 6. Run deterministic Faithfulness & Context Coverage Audit
  // If PII guard redacted tokens in the answer, audit against PII-redacted source chunks so valid redactions are not penalized
  const auditSourceMap = new Map<string, RetrievedChunk>();
  for (const [id, r] of sourceChunksById.entries()) {
    if (enablePiiGuard) {
      auditSourceMap.set(id, {
        ...r,
        chunk: {
          ...r.chunk,
          text: scanAndRedactPii(r.chunk.text).redactedText,
        },
      });
    } else {
      auditSourceMap.set(id, r);
    }
  }

  const audit = auditClaimsAgainstSources(
    segments,
    citations,
    auditSourceMap,
    queryTerms
  );

  // Sync supported flag back onto segments
  const auditedSegments = segments.map((seg, i) => ({
    ...seg,
    supported: audit.claims[i]?.supported ?? false,
  }));

  const plainText = auditedSegments
    .map((s) => `${s.text} ${s.citationNumbers.map((n) => `[${n}]`).join('')}`)
    .join(' ');

  return {
    query,
    segments: auditedSegments,
    plainText,
    citations,
    audit,
    latencyMs: Number((performance.now() - start).toFixed(2)),
    piiRedactedCount: totalPiiRedacted,
    injectionBlocked: false,
    injectionReport,
  };
}
