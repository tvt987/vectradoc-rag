import type {
  RetrievedChunk,
  RetrievalStrategyId,
  StrategyBenchmarkColumn,
  StrategyComparisonReport,
  StrategyRankDeltaRow,
} from '../types/rag';
import { synthesizeGroundedAnswer } from './citationSynthesisEngine';
import {
  DEFAULT_RRF_K,
  type HybridIndex,
  retrieveHybrid,
} from './hybridRetrievalEngine';

export interface StrategyPreset {
  id: RetrievalStrategyId;
  label: string;
  alpha: number;
  enableReranker: boolean;
}

export const FOUR_WAY_STRATEGIES: StrategyPreset[] = [
  {
    id: 'pure-bm25',
    label: 'Pure BM25',
    alpha: 0.0,
    enableReranker: false,
  },
  {
    id: 'pure-vector',
    label: 'Pure Vector',
    alpha: 1.0,
    enableReranker: false,
  },
  {
    id: 'hybrid-rrf',
    label: 'Hybrid RRF',
    alpha: 0.5,
    enableReranker: false,
  },
  {
    id: 'hybrid-rrf-rerank',
    label: 'Hybrid + Rerank',
    alpha: 0.5,
    enableReranker: true,
  },
];

export interface StrategyCompareOptions {
  topK?: number;
  rrfK?: number;
  enablePiiGuard?: boolean;
  blockPromptInjection?: boolean;
}

function getStrategyDisplayScore(
  strategyId: RetrievalStrategyId,
  item: RetrievedChunk | undefined
): number {
  if (!item) return 0;
  switch (strategyId) {
    case 'pure-bm25':
      return item.bm25Score;
    case 'pure-vector':
      return item.cosineScore;
    case 'hybrid-rrf':
      return item.rrfScore;
    case 'hybrid-rrf-rerank':
      return item.rerankScore;
  }
}

/**
 * Benchmarks all 4 retrieval strategies side-by-side against the active query:
 *   1. Pure BM25 (alpha = 0.0, reranker OFF)
 *   2. Pure Vector Cosine (alpha = 1.0, reranker OFF)
 *   3. Hybrid RRF (alpha = 0.5, reranker OFF)
 *   4. Hybrid RRF + Cross-Encoder Reranker (alpha = 0.5, reranker ON)
 * Returns per-strategy latency, top-1 score, faithfulness, coverage, and chunk rank deltas.
 */
export function runFourWayStrategyComparison(
  index: HybridIndex,
  query: string,
  options: StrategyCompareOptions = {}
): StrategyComparisonReport {
  const totalStart = performance.now();
  const topK = Math.max(1, options.topK ?? 5);
  const rrfK = Math.max(1, options.rrfK ?? DEFAULT_RRF_K);
  const enablePiiGuard = options.enablePiiGuard ?? true;
  const blockPromptInjection = options.blockPromptInjection ?? true;

  const columns: StrategyBenchmarkColumn[] = FOUR_WAY_STRATEGIES.map((preset) => {
    const colStart = performance.now();
    const retrieval = retrieveHybrid(index, query, {
      alpha: preset.alpha,
      topK,
      rrfK,
      enableReranker: preset.enableReranker,
    });

    const synthesis = synthesizeGroundedAnswer(query, retrieval.results, {
      enablePiiGuard,
      blockPromptInjection,
    });

    const colLatency = Number((performance.now() - colStart).toFixed(2));
    const top1 = retrieval.results[0];

    return {
      id: preset.id,
      label: preset.label,
      alpha: preset.alpha,
      enableReranker: preset.enableReranker,
      top1DocCode: top1?.chunk.docCode ?? null,
      top1Heading: top1?.chunk.heading ?? null,
      top1ChunkId: top1?.chunk.id ?? null,
      top1Score: getStrategyDisplayScore(preset.id, top1),
      faithfulnessScore: synthesis.audit.faithfulnessScore,
      contextCoverage: synthesis.audit.contextCoverage,
      latencyMs: colLatency,
      results: retrieval.results,
    };
  });

  // Build unified rank matrix across all chunks appearing in any strategy's top-K
  const chunkMetaMap = new Map<
    string,
    {
      retrieved: RetrievedChunk;
      ranks: Record<RetrievalStrategyId, number | null>;
      bestScore: number;
    }
  >();

  for (const col of columns) {
    col.results.forEach((item, idx) => {
      const rank = idx + 1;
      const existing = chunkMetaMap.get(item.chunk.id);
      if (!existing) {
        chunkMetaMap.set(item.chunk.id, {
          retrieved: item,
          ranks: {
            'pure-bm25': col.id === 'pure-bm25' ? rank : null,
            'pure-vector': col.id === 'pure-vector' ? rank : null,
            'hybrid-rrf': col.id === 'hybrid-rrf' ? rank : null,
            'hybrid-rrf-rerank': col.id === 'hybrid-rrf-rerank' ? rank : null,
          },
          bestScore: item.rerankScore,
        });
      } else {
        existing.ranks[col.id] = rank;
        if (col.id === 'hybrid-rrf-rerank') {
          existing.retrieved = item;
          existing.bestScore = item.rerankScore;
        }
      }
    });
  }

  const rankMatrix: StrategyRankDeltaRow[] = Array.from(
    chunkMetaMap.entries()
  ).map(([chunkId, entry]) => {
    const bm25Rank = entry.ranks['pure-bm25'];
    const rerankRank = entry.ranks['hybrid-rrf-rerank'];

    let deltaVsBm25: number | null = null;
    let status: StrategyRankDeltaRow['status'] = 'steady';

    if (bm25Rank !== null && rerankRank !== null) {
      deltaVsBm25 = bm25Rank - rerankRank; // positive means climbed toward #1
      if (deltaVsBm25 > 0) status = 'climbed';
      else if (deltaVsBm25 < 0) status = 'dropped';
      else status = 'steady';
    } else if (bm25Rank === null && rerankRank !== null) {
      status = 'new';
    } else if (bm25Rank !== null && rerankRank === null) {
      status = 'lost';
    }

    return {
      chunkId,
      docId: entry.retrieved.chunk.docId,
      docCode: entry.retrieved.chunk.docCode,
      heading: entry.retrieved.chunk.heading,
      startOffset: entry.retrieved.chunk.startOffset,
      endOffset: entry.retrieved.chunk.endOffset,
      ranks: entry.ranks,
      deltaVsBm25,
      status,
      bestScore: entry.bestScore,
      bestRetrieved: entry.retrieved,
    };
  });

  // Sort primarily by Hybrid+Rerank rank, then Hybrid RRF rank, then Pure BM25 rank
  rankMatrix.sort((a, b) => {
    const ra = a.ranks['hybrid-rrf-rerank'] ?? 99;
    const rb = b.ranks['hybrid-rrf-rerank'] ?? 99;
    if (ra !== rb) return ra - rb;
    const ha = a.ranks['hybrid-rrf'] ?? 99;
    const hb = b.ranks['hybrid-rrf'] ?? 99;
    if (ha !== hb) return ha - hb;
    const ba = a.ranks['pure-bm25'] ?? 99;
    const bb = b.ranks['pure-bm25'] ?? 99;
    return ba - bb;
  });

  const totalLatencyMs = Number((performance.now() - totalStart).toFixed(2));

  return {
    query,
    columns,
    rankMatrix: rankMatrix.slice(0, Math.max(6, topK + 2)),
    totalLatencyMs,
  };
}
