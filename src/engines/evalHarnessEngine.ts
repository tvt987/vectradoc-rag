import type {
  ChunkingConfig,
  EvalBenchmarkReport,
  EvalQueryCase,
  EvalQueryResult,
  RetrievalConfig,
  RetrievedChunk,
} from '../types/rag';
import { buildSafeCsv, UTF8_BOM } from './exportUtils';
import { HybridIndex, retrieveHybrid } from './hybridRetrievalEngine';
import { stripDiacritics } from './tokenizer';

/**
 * Computes Precision@K given binary or graded relevance labels (grade > 0 is relevant).
 */
export function computePrecisionAtK(relevances: number[], k: number): number {
  if (k <= 0) return 0;
  const top = relevances.slice(0, k);
  const hits = top.filter((r) => r > 0).length;
  return Number((hits / k).toFixed(4));
}

/**
 * Computes Recall@K given number of relevant facets/items retrieved within top-K
 * divided by total expected relevant facets/items.
 */
export function computeRecallAtK(
  matchedRelevantCount: number,
  totalExpectedRelevant: number
): number {
  if (totalExpectedRelevant <= 0) return 0;
  return Number(
    Math.min(1, matchedRelevantCount / totalExpectedRelevant).toFixed(4)
  );
}

/**
 * Computes Reciprocal Rank (1 / rank of first relevant item, or 0 if none found).
 */
export function computeReciprocalRank(relevances: number[]): number {
  for (let i = 0; i < relevances.length; i++) {
    if (relevances[i] > 0) {
      return Number((1 / (i + 1)).toFixed(4));
    }
  }
  return 0;
}

/**
 * Computes Discounted Cumulative Gain (DCG@K) using exponential gain (2^rel - 1) / log2(rank + 1).
 */
export function computeDCGAtK(gradedRelevances: number[], k: number): number {
  let dcg = 0;
  const limit = Math.min(k, gradedRelevances.length);
  for (let i = 0; i < limit; i++) {
    const rel = Math.max(0, gradedRelevances[i]);
    const gain = Math.pow(2, rel) - 1;
    const discount = Math.log2(i + 2);
    dcg += gain / discount;
  }
  return dcg;
}

/**
 * Computes Normalized Discounted Cumulative Gain (NDCG@K) in [0, 1].
 */
export function computeNDCGAtK(
  gradedRelevances: number[],
  idealGrades: number[],
  k: number
): number {
  if (k <= 0 || idealGrades.length === 0) return 0;
  const sortedIdeal = [...idealGrades].sort((a, b) => b - a);
  const idcg = computeDCGAtK(sortedIdeal, k);
  if (idcg <= 0) return 0;
  const dcg = computeDCGAtK(gradedRelevances, k);
  return Number(Math.min(1, dcg / idcg).toFixed(4));
}

export function gradeChunkText(
  docId: string,
  heading: string,
  text: string,
  evalCase: EvalQueryCase
): { grade: number; matchedGroupIndices: number[] } {
  if (docId !== evalCase.expectedDocId) {
    return { grade: 0, matchedGroupIndices: [] };
  }

  const folded = stripDiacritics(`${heading} ${text}`).toLowerCase();

  const matchedGroupIndices: number[] = [];
  evalCase.expectedKeywordGroups.forEach((group, idx) => {
    const groupMatched = group.some((kw) =>
      folded.includes(stripDiacritics(kw).toLowerCase())
    );
    if (groupMatched) {
      matchedGroupIndices.push(idx);
    }
  });

  if (matchedGroupIndices.length >= 2) {
    return { grade: 2, matchedGroupIndices };
  }
  if (matchedGroupIndices.length === 1) {
    return { grade: 1, matchedGroupIndices };
  }
  return { grade: 0, matchedGroupIndices: [] };
}

/**
 * Evaluates a single retrieved chunk against an EvalQueryCase:
 *   - Grade 0: wrong document OR matches 0 expected keyword groups
 *   - Grade 1: expected document AND matches 1 expected keyword group
 *   - Grade 2: expected document AND matches >= 2 expected keyword groups
 */
export function gradeRetrievedChunk(
  retrieved: RetrievedChunk,
  evalCase: EvalQueryCase
): { grade: number; matchedGroupIndices: number[] } {
  return gradeChunkText(
    retrieved.chunk.docId,
    retrieved.chunk.heading,
    retrieved.chunk.text,
    evalCase
  );
}

/**
 * Runs the full RAG IR Evaluation Benchmark Suite across all curated test queries
 * against the active live HybridIndex and returns Precision@3, Recall@5, MRR, NDCG@5.
 */
export function runEvalBenchmark(
  index: HybridIndex,
  evalCases: EvalQueryCase[],
  chunkingConfig: ChunkingConfig,
  retrievalConfig: RetrievalConfig
): EvalBenchmarkReport {
  const results: EvalQueryResult[] = [];

  for (const testCase of evalCases) {
    const response = retrieveHybrid(index, testCase.query, {
      ...retrievalConfig,
      topK: Math.max(5, retrievalConfig.topK),
    });

    const top5 = response.results.slice(0, 5);
    const graded = top5.map((r) => gradeRetrievedChunk(r, testCase));
    const grades = graded.map((g) => g.grade);

    // Distinct evidence facets covered across top 5 chunks
    const coveredFacets = new Set<number>();
    for (const g of graded) {
      for (const idx of g.matchedGroupIndices) {
        coveredFacets.add(idx);
      }
    }

    // True corpus-level ideal grades for textbook IDCG@5
    const corpusIdealGrades = index.entries
      .map(
        (entry) =>
          gradeChunkText(
            entry.chunk.docId,
            entry.chunk.heading,
            entry.chunk.text,
            testCase
          ).grade
      )
      .filter((g) => g > 0);

    const precisionAt3 = computePrecisionAtK(grades, 3);
    const recallAt5 = computeRecallAtK(
      coveredFacets.size,
      testCase.expectedKeywordGroups.length
    );
    const reciprocalRank = computeReciprocalRank(grades);
    const ndcgAt5 = computeNDCGAtK(grades, corpusIdealGrades, 5);

    const passed = reciprocalRank >= 0.5 && recallAt5 >= 0.5;

    results.push({
      id: testCase.id,
      query: testCase.query,
      expectedDocId: testCase.expectedDocId,
      expectedDocCode: testCase.expectedDocCode,
      topRetrievedDocId: top5[0]?.chunk.docId ?? null,
      topRetrievedDocCode: top5[0]?.chunk.docCode ?? null,
      precisionAt3,
      recallAt5,
      reciprocalRank,
      ndcgAt5,
      latencyMs: response.latencyMs,
      matchedFacets: coveredFacets.size,
      totalFacets: testCase.expectedKeywordGroups.length,
      passed,
    });
  }

  const count = results.length || 1;
  const passedQueries = results.filter((r) => r.passed).length;

  const avg = (getter: (r: EvalQueryResult) => number) =>
    Number((results.reduce((acc, r) => acc + getter(r), 0) / count).toFixed(4));

  return {
    timestamp: new Date().toISOString(),
    config: {
      chunking: { ...chunkingConfig },
      retrieval: { ...retrievalConfig },
    },
    totalQueries: results.length,
    passedQueries,
    passRate: Number((passedQueries / count).toFixed(4)),
    meanPrecisionAt3: avg((r) => r.precisionAt3),
    meanRecallAt5: avg((r) => r.recallAt5),
    mrr: avg((r) => r.reciprocalRank),
    meanNdcgAt5: avg((r) => r.ndcgAt5),
    avgLatencyMs: Number(
      (results.reduce((acc, r) => acc + r.latencyMs, 0) / count).toFixed(2)
    ),
    results,
  };
}

/**
 * Serializes an EvalBenchmarkReport to UTF-8 BOM safe CSV with formula neutralization.
 */
export function exportEvalReportToCsv(report: EvalBenchmarkReport): string {
  const headers = [
    'Query ID',
    'Query',
    'Expected Doc',
    'Top-1 Retrieved Doc',
    'Precision@3',
    'Recall@5',
    'Reciprocal Rank',
    'NDCG@5',
    'Facets Matched',
    'Latency (ms)',
    'Status',
  ];

  const rows = report.results.map((r) => [
    r.id,
    r.query,
    r.expectedDocCode,
    r.topRetrievedDocCode ?? 'NONE',
    r.precisionAt3.toFixed(4),
    r.recallAt5.toFixed(4),
    r.reciprocalRank.toFixed(4),
    r.ndcgAt5.toFixed(4),
    `${r.matchedFacets}/${r.totalFacets}`,
    r.latencyMs.toFixed(2),
    r.passed ? 'PASS' : 'FAIL',
  ]);

  rows.push([
    'SUMMARY',
    `Strategy=${report.config.chunking.strategy}; Size=${report.config.chunking.chunkSize}; Overlap=${report.config.chunking.overlap}; Alpha=${report.config.retrieval.alpha}; Reranker=${report.config.retrieval.enableReranker}`,
    `${report.totalQueries} queries`,
    `${report.passedQueries}/${report.totalQueries} passed`,
    report.meanPrecisionAt3.toFixed(4),
    report.meanRecallAt5.toFixed(4),
    report.mrr.toFixed(4),
    report.meanNdcgAt5.toFixed(4),
    `${Math.round(report.passRate * 100)}%`,
    report.avgLatencyMs.toFixed(2),
    report.passRate >= 0.8 ? 'BENCHMARK_OK' : 'NEEDS_TUNING',
  ]);

  return buildSafeCsv(headers, rows);
}

/**
 * Serializes an EvalBenchmarkReport to UTF-8 BOM pretty-printed JSON.
 */
export function exportEvalReportToJson(report: EvalBenchmarkReport): string {
  return UTF8_BOM + JSON.stringify(report, null, 2);
}
