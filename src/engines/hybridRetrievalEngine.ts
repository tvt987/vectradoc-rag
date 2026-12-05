import type {
  DocumentChunk,
  RetrievalConfig,
  RetrievalResponse,
  RetrievedChunk,
} from '../types/rag';
import {
  generateCharNGrams,
  generateWordBigrams,
  lightStem,
  stripDiacritics,
  tokenize,
} from './tokenizer';

export const BM25_K1 = 1.5;
export const BM25_B = 0.75;
export const DEFAULT_RRF_K = 60;

interface IndexedChunkEntry {
  chunk: DocumentChunk;
  tokens: string[];
  tokenSet: Set<string>;
  termFreq: Map<string, number>;
  docLength: number;
  normalizedVector: Map<string, number>;
  foldedLowerText: string;
  headingTokenSet: Set<string>;
}

export interface HybridIndex {
  entries: IndexedChunkEntry[];
  totalDocs: number;
  avgDocLength: number;
  bm25Df: Map<string, number>;
  vectorIdf: Map<string, number>;
  buildLatencyMs: number;
}

function buildFeatureWeights(text: string): Map<string, number> {
  const tokens = tokenize(text, { removeStopwords: true, foldDiacritics: true });
  const features = new Map<string, number>();

  const add = (key: string, weight: number) => {
    features.set(key, (features.get(key) ?? 0) + weight);
  };

  const stemmed = tokens.map(lightStem);
  for (let i = 0; i < tokens.length; i++) {
    add(`w:${stemmed[i]}`, 1.0);
    add(`e:${tokens[i]}`, 0.6);
  }

  for (const bigram of generateWordBigrams(stemmed)) {
    add(`b:${bigram}`, 1.35);
  }

  for (const cgram of generateCharNGrams(tokens, 3)) {
    add(cgram, 0.45);
  }

  return features;
}

function normalizeSparseVector(raw: Map<string, number>): Map<string, number> {
  let sumSq = 0;
  for (const val of raw.values()) {
    sumSq += val * val;
  }
  const norm = Math.sqrt(sumSq);
  const out = new Map<string, number>();
  if (norm === 0) return out;
  for (const [k, v] of raw.entries()) {
    out.set(k, v / norm);
  }
  return out;
}

/**
 * Pure Okapi BM25 smoothed IDF (Lucene positive variant):
 * IDF(t) = ln(1 + (N - df + 0.5) / (df + 0.5))
 */
export function computeBm25Idf(totalDocs: number, docFreq: number): number {
  if (totalDocs <= 0) return 0;
  return Math.log(1 + (totalDocs - docFreq + 0.5) / (docFreq + 0.5));
}

/**
 * Pure Okapi BM25 term contribution for a single document.
 */
export function computeBm25TermScore(
  tf: number,
  docLength: number,
  avgDocLength: number,
  idf: number,
  k1 = BM25_K1,
  b = BM25_B
): number {
  if (tf <= 0 || avgDocLength <= 0) return 0;
  const denom = tf + k1 * (1 - b + b * (docLength / avgDocLength));
  return idf * ((tf * (k1 + 1)) / denom);
}

/**
 * Computes dot product of two L2-normalized sparse vectors (Cosine Similarity in [0, 1]).
 */
export function computeCosineSimilarity(
  vecA: Map<string, number>,
  vecB: Map<string, number>
): number {
  if (vecA.size === 0 || vecB.size === 0) return 0;
  const [smaller, larger] = vecA.size <= vecB.size ? [vecA, vecB] : [vecB, vecA];
  let dot = 0;
  for (const [key, val] of smaller.entries()) {
    const other = larger.get(key);
    if (other !== undefined) {
      dot += val * other;
    }
  }
  return Math.max(0, Math.min(1, dot));
}

/**
 * Builds an in-memory Hybrid Index combining Okapi BM25 inverted statistics
 * and L2-normalized TF-IDF word+char n-gram dense-proxy vectors.
 */
export function buildHybridIndex(chunks: DocumentChunk[]): HybridIndex {
  const start = performance.now();
  const totalDocs = chunks.length;

  const bm25Df = new Map<string, number>();
  const featureDf = new Map<string, number>();
  const rawFeaturesPerDoc: Map<string, number>[] = [];

  interface DraftEntry {
    chunk: DocumentChunk;
    tokens: string[];
    tokenSet: Set<string>;
    termFreq: Map<string, number>;
    docLength: number;
    foldedLowerText: string;
    headingTokenSet: Set<string>;
  }

  const drafts: DraftEntry[] = [];
  let totalLength = 0;

  for (const chunk of chunks) {
    // Combine body text + distinct heading context if heading isn't already in text
    const headingText =
      chunk.heading &&
      !chunk.text.toLowerCase().includes(chunk.heading.toLowerCase())
        ? `${chunk.heading} `
        : '';
    const searchable = `${headingText}${chunk.text}`;
    const tokens = tokenize(searchable, {
      removeStopwords: true,
      foldDiacritics: true,
    });
    const stemmedTokens = tokens.map(lightStem);

    const termFreq = new Map<string, number>();
    for (const tok of stemmedTokens) {
      termFreq.set(tok, (termFreq.get(tok) ?? 0) + 1);
    }

    for (const uniqueTerm of termFreq.keys()) {
      bm25Df.set(uniqueTerm, (bm25Df.get(uniqueTerm) ?? 0) + 1);
    }

    const rawFeat = buildFeatureWeights(searchable);
    for (const featKey of rawFeat.keys()) {
      featureDf.set(featKey, (featureDf.get(featKey) ?? 0) + 1);
    }
    rawFeaturesPerDoc.push(rawFeat);

    const headingContextTokens = tokenize(
      `${chunk.heading} ${chunk.docTitle} ${chunk.docCode}`,
      { removeStopwords: true, foldDiacritics: true }
    ).map(lightStem);

    totalLength += stemmedTokens.length;
    drafts.push({
      chunk,
      tokens: stemmedTokens,
      tokenSet: new Set(stemmedTokens),
      termFreq,
      docLength: stemmedTokens.length,
      foldedLowerText: stripDiacritics(chunk.text).toLowerCase(),
      headingTokenSet: new Set(headingContextTokens),
    });
  }

  // Compute smoothed vector IDF: ln((N + 1) / (df + 1)) + 1
  const vectorIdf = new Map<string, number>();
  for (const [featKey, df] of featureDf.entries()) {
    vectorIdf.set(featKey, Math.log((totalDocs + 1) / (df + 1)) + 1);
  }

  const entries: IndexedChunkEntry[] = drafts.map((draft, idx) => {
    const rawFeat = rawFeaturesPerDoc[idx];
    const weighted = new Map<string, number>();
    for (const [featKey, rawTf] of rawFeat.entries()) {
      const sublinearTf = 1 + Math.log(rawTf);
      const idf = vectorIdf.get(featKey) ?? 1;
      weighted.set(featKey, sublinearTf * idf);
    }
    return {
      ...draft,
      normalizedVector: normalizeSparseVector(weighted),
    };
  });

  const avgDocLength = totalDocs > 0 ? totalLength / totalDocs : 0;
  const buildLatencyMs = Number((performance.now() - start).toFixed(2));

  return {
    entries,
    totalDocs,
    avgDocLength,
    bm25Df,
    vectorIdf,
    buildLatencyMs,
  };
}

/**
 * Computes minimum token window span proximity score in [0, 1] for matched query terms.
 */
function computeProximityScore(
  docTokens: string[],
  matchedUniqueTerms: string[]
): number {
  if (matchedUniqueTerms.length === 0) return 0;
  if (matchedUniqueTerms.length === 1) return 0.5;

  const targetSet = new Set(matchedUniqueTerms);
  const positions: { idx: number; term: string }[] = [];
  for (let i = 0; i < docTokens.length; i++) {
    if (targetSet.has(docTokens[i])) {
      positions.push({ idx: i, term: docTokens[i] });
    }
  }

  if (positions.length < 2) return 0.5;

  // Two-pointer minimum covering window over matched positions
  const windowCounts = new Map<string, number>();
  let covered = 0;
  let left = 0;
  let minSpan = Infinity;
  const required = targetSet.size;

  for (let right = 0; right < positions.length; right++) {
    const tRight = positions[right].term;
    const prev = windowCounts.get(tRight) ?? 0;
    if (prev === 0) covered++;
    windowCounts.set(tRight, prev + 1);

    while (covered === required && left <= right) {
      const span = positions[right].idx - positions[left].idx + 1;
      if (span < minSpan) minSpan = span;

      const tLeft = positions[left].term;
      const nextCount = (windowCounts.get(tLeft) ?? 1) - 1;
      windowCounts.set(tLeft, nextCount);
      if (nextCount === 0) covered--;
      left++;
    }
  }

  if (!Number.isFinite(minSpan) || minSpan <= 0) return 0.5;
  // Ideal tight span equals number of distinct matched terms -> score 1.0
  return Math.min(1, required / minSpan);
}

/**
 * Computes verbatim phrase / query bigram boost in [0, 1].
 */
function computePhraseBoost(
  foldedLowerText: string,
  rawQueryTokens: string[]
): number {
  if (rawQueryTokens.length < 2) return 0;

  // Check consecutive 2-word and 3-word phrases from the query
  let hits = 0;
  let checks = 0;

  for (let i = 0; i < rawQueryTokens.length - 1; i++) {
    const phrase2 = `${rawQueryTokens[i]} ${rawQueryTokens[i + 1]}`;
    checks++;
    if (foldedLowerText.includes(phrase2)) {
      hits += 1;
    }
  }

  if (rawQueryTokens.length >= 3) {
    for (let i = 0; i < rawQueryTokens.length - 2; i++) {
      const phrase3 = `${rawQueryTokens[i]} ${rawQueryTokens[i + 1]} ${rawQueryTokens[i + 2]}`;
      checks++;
      if (foldedLowerText.includes(phrase3)) {
        hits += 1.5;
      }
    }
  }

  return checks > 0 ? Math.min(1, hits / checks) : 0;
}

/**
 * Executes Hybrid Retrieval:
 *   1. Okapi BM25 lexical scoring
 *   2. Dense-Proxy TF-IDF word+char n-gram Cosine Similarity
 *   3. Weighted Reciprocal Rank Fusion (RRF, k=60, alpha in [0,1])
 *   4. Cross-Encoder Precision Reranking (coverage + proximity + phrase + heading)
 */
export function retrieveHybrid(
  index: HybridIndex,
  query: string,
  config: RetrievalConfig
): RetrievalResponse {
  const start = performance.now();
  const alpha = Math.max(0, Math.min(1, config.alpha));
  const rrfK = Math.max(1, config.rrfK || DEFAULT_RRF_K);
  const topK = Math.max(1, config.topK || 5);

  const rawQueryTokens = tokenize(query, {
    removeStopwords: true,
    foldDiacritics: true,
  });
  const stemmedQueryTokens = rawQueryTokens.map(lightStem);
  const uniqueStemmedQuery = Array.from(new Set(stemmedQueryTokens));

  if (index.totalDocs === 0 || uniqueStemmedQuery.length === 0) {
    return {
      query,
      normalizedTerms: uniqueStemmedQuery,
      results: [],
      totalChunksSearched: index.totalDocs,
      latencyMs: Number((performance.now() - start).toFixed(2)),
      alpha,
      rerankerApplied: config.enableReranker,
    };
  }

  // Build L2-normalized query vector using corpus IDF weights
  const rawQueryFeatures = buildFeatureWeights(query);
  const weightedQueryFeat = new Map<string, number>();
  for (const [featKey, rawTf] of rawQueryFeatures.entries()) {
    const idf =
      index.vectorIdf.get(featKey) ??
      Math.log((index.totalDocs + 1) / 1) + 1;
    weightedQueryFeat.set(featKey, (1 + Math.log(rawTf)) * idf);
  }
  const queryVector = normalizeSparseVector(weightedQueryFeat);

  // Score every chunk on BM25 and Cosine Vector
  interface ScoredCandidate {
    entry: IndexedChunkEntry;
    bm25Score: number;
    cosineScore: number;
    bm25Rank: number | null;
    vectorRank: number | null;
    rrfScore: number;
    matchedTerms: string[];
  }

  const candidates: ScoredCandidate[] = index.entries.map((entry) => {
    let bm25Score = 0;
    const matchedTerms: string[] = [];

    for (const qTerm of uniqueStemmedQuery) {
      const tf = entry.termFreq.get(qTerm) ?? 0;
      if (tf > 0) {
        matchedTerms.push(qTerm);
        const df = index.bm25Df.get(qTerm) ?? 0;
        const idf = computeBm25Idf(index.totalDocs, df);
        bm25Score += computeBm25TermScore(
          tf,
          entry.docLength,
          index.avgDocLength,
          idf
        );
      }
    }

    const cosineScore = computeCosineSimilarity(
      queryVector,
      entry.normalizedVector
    );

    return {
      entry,
      bm25Score,
      cosineScore,
      bm25Rank: null,
      vectorRank: null,
      rrfScore: 0,
      matchedTerms,
    };
  });

  // Assign 1-based BM25 ranks for positive scores
  const byBm25 = [...candidates]
    .filter((c) => c.bm25Score > 0)
    .sort((a, b) => b.bm25Score - a.bm25Score || a.entry.chunk.id.localeCompare(b.entry.chunk.id));
  byBm25.forEach((c, idx) => {
    c.bm25Rank = idx + 1;
  });

  // Assign 1-based Vector ranks for positive scores
  const byCosine = [...candidates]
    .filter((c) => c.cosineScore > 0)
    .sort((a, b) => b.cosineScore - a.cosineScore || a.entry.chunk.id.localeCompare(b.entry.chunk.id));
  byCosine.forEach((c, idx) => {
    c.vectorRank = idx + 1;
  });

  // Compute Weighted Reciprocal Rank Fusion (RRF)
  for (const cand of candidates) {
    const lexicalPart =
      cand.bm25Rank !== null ? (1 - alpha) / (rrfK + cand.bm25Rank) : 0;
    const vectorPart =
      cand.vectorRank !== null ? alpha / (rrfK + cand.vectorRank) : 0;
    cand.rrfScore = lexicalPart + vectorPart;
  }

  const rrfSorted = candidates
    .filter((c) => c.rrfScore > 0)
    .sort((a, b) => {
      if (b.rrfScore !== a.rrfScore) return b.rrfScore - a.rrfScore;
      // Tie-breaker respects alpha preference
      const tieA = (1 - alpha) * a.bm25Score + alpha * a.cosineScore;
      const tieB = (1 - alpha) * b.bm25Score + alpha * b.cosineScore;
      return tieB - tieA;
    });

  // Rerank pool
  const poolSize = config.enableReranker
    ? Math.max(topK * 3, 12)
    : topK;
  const pool = rrfSorted.slice(0, poolSize);
  const maxRrf = pool.length > 0 ? pool[0].rrfScore : 1;
  const maxBm25 = Math.max(1e-9, ...pool.map((p) => p.bm25Score));

  const enriched: RetrievedChunk[] = pool.map((cand) => {
    const normalizedRrf = maxRrf > 0 ? cand.rrfScore / maxRrf : 0;
    const normalizedBm25 = maxBm25 > 0 ? cand.bm25Score / maxBm25 : 0;
    const termCoverage =
      uniqueStemmedQuery.length > 0
        ? cand.matchedTerms.length / uniqueStemmedQuery.length
        : 0;
    const proximityScore = computeProximityScore(
      cand.entry.tokens,
      cand.matchedTerms
    );
    const phraseBoost = computePhraseBoost(
      cand.entry.foldedLowerText,
      rawQueryTokens
    );

    let headingMatches = 0;
    for (const qTerm of uniqueStemmedQuery) {
      if (cand.entry.headingTokenSet.has(qTerm)) headingMatches++;
    }
    const headingBoost =
      uniqueStemmedQuery.length > 0
        ? headingMatches / uniqueStemmedQuery.length
        : 0;

    const rerankScore = Number(
      Math.min(
        1,
        0.30 * normalizedRrf +
          0.22 * normalizedBm25 +
          0.24 * termCoverage +
          0.10 * (proximityScore * Math.max(0.25, termCoverage)) +
          0.08 * phraseBoost +
          0.06 * headingBoost
      ).toFixed(4)
    );

    const finalScore = config.enableReranker
      ? rerankScore
      : Number(cand.rrfScore.toFixed(5));

    return {
      chunk: cand.entry.chunk,
      bm25Score: Number(cand.bm25Score.toFixed(4)),
      bm25Rank: cand.bm25Rank,
      cosineScore: Number(cand.cosineScore.toFixed(4)),
      vectorRank: cand.vectorRank,
      rrfScore: Number(cand.rrfScore.toFixed(5)),
      rerankScore,
      finalScore,
      matchedTerms: cand.matchedTerms,
      proximityScore: Number(proximityScore.toFixed(3)),
      phraseBoost: Number(phraseBoost.toFixed(3)),
      headingBoost: Number(headingBoost.toFixed(3)),
    };
  });

  if (config.enableReranker) {
    enriched.sort(
      (a, b) => b.rerankScore - a.rerankScore || b.rrfScore - a.rrfScore
    );
  }

  const latencyMs = Number((performance.now() - start).toFixed(2));

  return {
    query,
    normalizedTerms: uniqueStemmedQuery,
    results: enriched.slice(0, topK),
    totalChunksSearched: index.totalDocs,
    latencyMs,
    alpha,
    rerankerApplied: config.enableReranker,
  };
}
