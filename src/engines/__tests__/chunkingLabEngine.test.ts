import { describe, expect, it } from 'vitest';
import { BUILT_IN_DOCUMENTS } from '../../data/corpusDocuments';
import { EVAL_DATASET_12 } from '../../data/evalDataset';
import type { RetrievalConfig } from '../../types/rag';
import {
  buildDocChunkRibbons,
  CHUNKING_LAB_BOUNDS,
  chunkCorpusByChars,
  chunkDocumentByChars,
  clampChunkingLabConfig,
  DEFAULT_CHUNKING_LAB_CONFIG,
  estimateTokenCount,
  runChunkingEvalLab,
} from '../chunkingLabEngine';

const DEFAULT_RETRIEVAL: RetrievalConfig = {
  alpha: 0.5,
  topK: 5,
  rrfK: 60,
  enableReranker: true,
};

describe('chunkingLabEngine', () => {
  it('clamps chunk size into [160, 720] chars and overlap into [0, 140] chars', () => {
    const low = clampChunkingLabConfig({
      strategy: 'fixed-window',
      chunkSizeChars: 40,
      overlapChars: -10,
    });
    expect(low.chunkSizeChars).toBe(CHUNKING_LAB_BOUNDS.minChunkChars);
    expect(low.overlapChars).toBe(CHUNKING_LAB_BOUNDS.minOverlapChars);

    const high = clampChunkingLabConfig({
      strategy: 'sentence-semantic',
      chunkSizeChars: 2000,
      overlapChars: 500,
    });
    expect(high.chunkSizeChars).toBe(CHUNKING_LAB_BOUNDS.maxChunkChars);
    expect(high.overlapChars).toBe(CHUNKING_LAB_BOUNDS.maxOverlapChars);
  });

  it('strictly preserves doc.content.slice(startOffset, endOffset) === chunk.text for Fixed Window', () => {
    for (const doc of BUILT_IN_DOCUMENTS) {
      const chunks = chunkDocumentByChars(doc, {
        strategy: 'fixed-window',
        chunkSizeChars: 280,
        overlapChars: 60,
      });
      expect(chunks.length).toBeGreaterThanOrEqual(5);
      for (const ch of chunks) {
        expect(doc.content.slice(ch.startOffset, ch.endOffset)).toBe(ch.text);
        expect(ch.text.length).toBeLessThanOrEqual(280);
      }
    }
  });

  it('strictly preserves doc.content.slice(startOffset, endOffset) === chunk.text for Sentence-Aware Semantic', () => {
    for (const doc of BUILT_IN_DOCUMENTS) {
      const chunks = chunkDocumentByChars(doc, {
        strategy: 'sentence-semantic',
        chunkSizeChars: 440,
        overlapChars: 80,
      });
      expect(chunks.length).toBeGreaterThanOrEqual(4);
      for (const ch of chunks) {
        expect(doc.content.slice(ch.startOffset, ch.endOffset)).toBe(ch.text);
        expect(ch.heading.length).toBeGreaterThan(0);
      }
    }
  });

  it('produces strictly more chunks at smaller chunk size (180 chars) than larger (680 chars)', () => {
    const small = chunkCorpusByChars(BUILT_IN_DOCUMENTS, {
      strategy: 'fixed-window',
      chunkSizeChars: 180,
      overlapChars: 20,
    });
    const large = chunkCorpusByChars(BUILT_IN_DOCUMENTS, {
      strategy: 'fixed-window',
      chunkSizeChars: 680,
      overlapChars: 20,
    });
    expect(small.chunks.length).toBeGreaterThan(large.chunks.length * 2);
  });

  it('creates real overlapping character spans when overlapChars > 0 and zero overlap when overlapChars = 0', () => {
    const withOverlap = chunkDocumentByChars(BUILT_IN_DOCUMENTS[0], {
      strategy: 'fixed-window',
      chunkSizeChars: 360,
      overlapChars: 90,
    });
    const ribbonsOverlap = buildDocChunkRibbons(
      [BUILT_IN_DOCUMENTS[0]],
      withOverlap
    )[0];
    const overlappingSegments = ribbonsOverlap.segments.filter(
      (s) => s.overlapWithPrevChars > 0
    );
    expect(overlappingSegments.length).toBeGreaterThanOrEqual(3);

    const noOverlap = chunkDocumentByChars(BUILT_IN_DOCUMENTS[0], {
      strategy: 'fixed-window',
      chunkSizeChars: 360,
      overlapChars: 0,
    });
    const ribbonsZero = buildDocChunkRibbons([BUILT_IN_DOCUMENTS[0]], noOverlap)[0];
    expect(ribbonsZero.segments.every((s) => s.overlapWithPrevChars === 0)).toBe(
      true
    );
  });

  it('re-chunks the active 4-document enterprise corpus in real time (< 50ms)', () => {
    const res = chunkCorpusByChars(BUILT_IN_DOCUMENTS, DEFAULT_CHUNKING_LAB_CONFIG);
    expect(res.chunks.length).toBeGreaterThanOrEqual(20);
    expect(res.latencyMs).toBeLessThan(50);
  });

  it('computes accurate proportional chunk-overlap ribbons for all 4 documents', () => {
    const { chunks } = chunkCorpusByChars(
      BUILT_IN_DOCUMENTS,
      DEFAULT_CHUNKING_LAB_CONFIG
    );
    const ribbons = buildDocChunkRibbons(BUILT_IN_DOCUMENTS, chunks);
    expect(ribbons).toHaveLength(4);
    for (const r of ribbons) {
      expect(r.totalChunks).toBeGreaterThan(0);
      expect(r.avgTokens).toBeGreaterThan(10);
      for (const seg of r.segments) {
        expect(seg.startPct).toBeGreaterThanOrEqual(0);
        expect(seg.startPct).toBeLessThanOrEqual(100);
        expect(seg.widthPct).toBeGreaterThan(0);
        expect(seg.tokenCount).toBeGreaterThan(0);
      }
    }
  });

  it('runs the 12-query golden benchmark live with high Recall@5, MRR, and NDCG@5 at default config', () => {
    const report = runChunkingEvalLab(
      BUILT_IN_DOCUMENTS,
      EVAL_DATASET_12,
      DEFAULT_CHUNKING_LAB_CONFIG,
      DEFAULT_RETRIEVAL
    );
    expect(report.metrics.totalQueries).toBe(12);
    expect(report.metrics.recallAt5).toBeGreaterThanOrEqual(0.8);
    expect(report.metrics.mrr).toBeGreaterThanOrEqual(0.85);
    expect(report.metrics.ndcgAt5).toBeGreaterThanOrEqual(0.75);
    // Comparing default against itself produces zero deltas
    expect(report.delta.totalChunks).toBe(0);
    expect(report.delta.recallAt5).toBe(0);
    expect(report.delta.mrr).toBe(0);
    expect(report.delta.ndcgAt5).toBe(0);
  });

  it('computes exact signed deltas when chunk size changes against a pinned baseline', () => {
    const baseReport = runChunkingEvalLab(
      BUILT_IN_DOCUMENTS,
      EVAL_DATASET_12,
      DEFAULT_CHUNKING_LAB_CONFIG,
      DEFAULT_RETRIEVAL
    );
    const fineReport = runChunkingEvalLab(
      BUILT_IN_DOCUMENTS,
      EVAL_DATASET_12,
      {
        strategy: 'fixed-window',
        chunkSizeChars: 200,
        overlapChars: 40,
      },
      DEFAULT_RETRIEVAL,
      baseReport.metrics
    );

    expect(fineReport.delta.totalChunks).toBe(
      fineReport.metrics.totalChunks - baseReport.metrics.totalChunks
    );
    expect(fineReport.delta.totalChunks).toBeGreaterThan(10);
    expect(fineReport.delta.avgTokensPerChunk).toBeLessThan(0);
    expect(fineReport.delta.recallAt5).toBeCloseTo(
      fineReport.metrics.recallAt5 - baseReport.metrics.recallAt5,
      4
    );
  });

  it('estimates positive subword token counts proportionally to text complexity', () => {
    expect(estimateTokenCount('')).toBe(0);
    const shortToks = estimateTokenCount('AES-256-GCM encryption');
    const longToks = estimateTokenCount(
      'AES-256-GCM encryption rotated every 90 days via AWS KMS Customer Managed Keys.'
    );
    expect(shortToks).toBeGreaterThanOrEqual(3);
    expect(longToks).toBeGreaterThan(shortToks * 2);
  });
});
