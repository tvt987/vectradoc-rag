import { describe, expect, it } from 'vitest';
import { BUILT_IN_DOCUMENTS } from '../../data/corpusDocuments';
import { EVAL_DATASET_12 } from '../../data/evalDataset';
import { chunkCorpus } from '../chunkingEngine';
import {
  computeDCGAtK,
  computeNDCGAtK,
  computePrecisionAtK,
  computeRecallAtK,
  computeReciprocalRank,
  exportEvalReportToCsv,
  exportEvalReportToJson,
  runEvalBenchmark,
} from '../evalHarnessEngine';
import { buildSafeCsv, sanitizeCsvCell, UTF8_BOM } from '../exportUtils';
import { buildHybridIndex } from '../hybridRetrievalEngine';

describe('evalHarnessEngine & exportUtils', () => {
  it('computes exact Precision@K values', () => {
    expect(computePrecisionAtK([2, 0, 1, 1, 0], 3)).toBeCloseTo(2 / 3, 4);
    expect(computePrecisionAtK([1, 1, 1], 3)).toBe(1);
    expect(computePrecisionAtK([0, 0, 0], 3)).toBe(0);
    expect(computePrecisionAtK([1], 3)).toBeCloseTo(1 / 3, 4);
  });

  it('computes exact Recall@K bounded in [0, 1]', () => {
    expect(computeRecallAtK(2, 3)).toBeCloseTo(2 / 3, 4);
    expect(computeRecallAtK(3, 3)).toBe(1);
    expect(computeRecallAtK(0, 3)).toBe(0);
    expect(computeRecallAtK(5, 3)).toBe(1);
    expect(computeRecallAtK(2, 0)).toBe(0);
  });

  it('computes exact Reciprocal Rank (MRR component)', () => {
    expect(computeReciprocalRank([2, 0, 0])).toBe(1);
    expect(computeReciprocalRank([0, 1, 0])).toBe(0.5);
    expect(computeReciprocalRank([0, 0, 0, 2])).toBe(0.25);
    expect(computeReciprocalRank([0, 0, 0])).toBe(0);
  });

  it('computes exact exponential DCG@K and NDCG@K', () => {
    // grades = [2, 1, 0] -> (2^2-1)/log2(2) + (2^1-1)/log2(3) + 0 = 3/1 + 1/1.5849625
    const expectedDcg = 3 / Math.log2(2) + 1 / Math.log2(3);
    expect(computeDCGAtK([2, 1, 0], 3)).toBeCloseTo(expectedDcg, 6);
    // Perfect ordering matches ideal -> NDCG = 1.0
    expect(computeNDCGAtK([2, 1, 0], [2, 1, 0], 3)).toBe(1);
    // Reversed ordering scores strictly less than 1.0
    expect(computeNDCGAtK([0, 1, 2], [2, 1, 0], 3)).toBeLessThan(0.75);
    // All zeros -> NDCG = 0
    expect(computeNDCGAtK([0, 0, 0], [2, 1, 1], 3)).toBe(0);
  });

  it('executes the full 12-query benchmark suite over the 4 built-in docs with high MRR and Recall@5', () => {
    const chunkingConfig = {
      strategy: 'recursive-paragraph' as const,
      chunkSize: 160,
      overlap: 30,
    };
    const retrievalConfig = {
      alpha: 0.5,
      topK: 5,
      rrfK: 60,
      enableReranker: true,
    };
    const { chunks } = chunkCorpus(BUILT_IN_DOCUMENTS, chunkingConfig);
    const index = buildHybridIndex(chunks);
    const report = runEvalBenchmark(
      index,
      EVAL_DATASET_12,
      chunkingConfig,
      retrievalConfig
    );

    expect(report.totalQueries).toBe(12);
    expect(report.results).toHaveLength(12);
    expect(report.mrr).toBeGreaterThanOrEqual(0.85);
    expect(report.meanRecallAt5).toBeGreaterThanOrEqual(0.8);
    expect(report.meanNdcgAt5).toBeGreaterThanOrEqual(0.6);
    expect(report.passRate).toBeGreaterThanOrEqual(0.83);
    expect(report.avgLatencyMs).toBeGreaterThanOrEqual(0);
  });

  it('produces valid eval metrics across all three chunking strategies', () => {
    const strategies = [
      'recursive-paragraph',
      'fixed-word',
      'sentence-window',
    ] as const;

    for (const strategy of strategies) {
      const cfg = { strategy, chunkSize: 160, overlap: 30 };
      const { chunks } = chunkCorpus(BUILT_IN_DOCUMENTS, cfg);
      const index = buildHybridIndex(chunks);
      const report = runEvalBenchmark(index, EVAL_DATASET_12, cfg, {
        alpha: 0.5,
        topK: 5,
        rrfK: 60,
        enableReranker: true,
      });
      expect(report.mrr).toBeGreaterThanOrEqual(0.75);
      expect(report.meanRecallAt5).toBeGreaterThanOrEqual(0.75);
    }
  });

  it('neutralizes CSV formula injection payloads starting with =, +, -, @, tab, or CR', () => {
    expect(sanitizeCsvCell('=CMD("calc")')).toBe(`"'=CMD(""calc"")"`);
    expect(sanitizeCsvCell('+1+1')).toBe("'+1+1");
    expect(sanitizeCsvCell('-2+3')).toBe("'-2+3");
    expect(sanitizeCsvCell('@SUM(A1:A2)')).toBe("'@SUM(A1:A2)");
    expect(sanitizeCsvCell('\t=1')).toBe("'\t=1");
    expect(sanitizeCsvCell('Safe text, with comma')).toBe(
      '"Safe text, with comma"'
    );
  });

  it('prepends UTF-8 BOM to safe CSV exports', () => {
    const csv = buildSafeCsv(['ColA', 'ColB'], [['=1+1', 'normal']]);
    expect(csv.startsWith(UTF8_BOM)).toBe(true);
    expect(csv).toContain("'=1+1,normal");
  });

  it('exports EvalBenchmarkReport to UTF-8 BOM CSV with header + 12 queries + summary row', () => {
    const cfg = {
      strategy: 'recursive-paragraph' as const,
      chunkSize: 160,
      overlap: 30,
    };
    const { chunks } = chunkCorpus(BUILT_IN_DOCUMENTS, cfg);
    const report = runEvalBenchmark(
      buildHybridIndex(chunks),
      EVAL_DATASET_12,
      cfg,
      { alpha: 0.5, topK: 5, rrfK: 60, enableReranker: true }
    );
    const csv = exportEvalReportToCsv(report);
    expect(csv.startsWith(UTF8_BOM)).toBe(true);
    const lines = csv.slice(1).split('\r\n');
    expect(lines).toHaveLength(14); // 1 header + 12 queries + 1 summary
    expect(lines[0]).toContain('Precision@3');
    expect(lines[13]).toContain('SUMMARY');
  });

  it('exports EvalBenchmarkReport to valid UTF-8 BOM JSON', () => {
    const cfg = {
      strategy: 'recursive-paragraph' as const,
      chunkSize: 160,
      overlap: 30,
    };
    const { chunks } = chunkCorpus(BUILT_IN_DOCUMENTS, cfg);
    const report = runEvalBenchmark(
      buildHybridIndex(chunks),
      EVAL_DATASET_12,
      cfg,
      { alpha: 0.5, topK: 5, rrfK: 60, enableReranker: true }
    );
    const json = exportEvalReportToJson(report);
    expect(json.startsWith(UTF8_BOM)).toBe(true);
    const parsed = JSON.parse(json.slice(1));
    expect(parsed.totalQueries).toBe(12);
    expect(parsed.mrr).toBe(report.mrr);
  });

  it('handles bilingual Vietnamese Decree 13 benchmark query EQ-06 cleanly', () => {
    const cfg = {
      strategy: 'recursive-paragraph' as const,
      chunkSize: 160,
      overlap: 30,
    };
    const { chunks } = chunkCorpus(BUILT_IN_DOCUMENTS, cfg);
    const report = runEvalBenchmark(
      buildHybridIndex(chunks),
      EVAL_DATASET_12,
      cfg,
      { alpha: 0.5, topK: 5, rrfK: 60, enableReranker: true }
    );
    const eq06 = report.results.find((r) => r.id === 'EQ-06')!;
    expect(eq06.topRetrievedDocId).toBe('doc-vn-decree13');
    expect(eq06.passed).toBe(true);
  });

  it('evaluates gracefully against an empty index (all metrics 0, no NaN)', () => {
    const report = runEvalBenchmark(
      buildHybridIndex([]),
      EVAL_DATASET_12,
      { strategy: 'recursive-paragraph', chunkSize: 160, overlap: 30 },
      { alpha: 0.5, topK: 5, rrfK: 60, enableReranker: true }
    );
    expect(report.mrr).toBe(0);
    expect(report.meanPrecisionAt3).toBe(0);
    expect(report.meanRecallAt5).toBe(0);
    expect(report.meanNdcgAt5).toBe(0);
    expect(Number.isNaN(report.mrr)).toBe(false);
  });

  it('has 12 distinct curated test queries spanning all 4 built-in documents evenly (3 each)', () => {
    expect(EVAL_DATASET_12).toHaveLength(12);
    const counts = new Map<string, number>();
    for (const q of EVAL_DATASET_12) {
      counts.set(q.expectedDocId, (counts.get(q.expectedDocId) ?? 0) + 1);
    }
    expect(counts.size).toBe(4);
    for (const c of counts.values()) {
      expect(c).toBe(3);
    }
  });
});
