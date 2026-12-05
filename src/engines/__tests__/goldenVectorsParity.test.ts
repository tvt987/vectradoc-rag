import { describe, expect, it } from 'vitest';
import GOLDEN from '../../../tests/golden_vectors.json';
import { BUILT_IN_DOCUMENTS } from '../../data/corpusDocuments';
import { EVAL_DATASET_12 } from '../../data/evalDataset';
import { chunkCorpus, chunkDocument } from '../chunkingEngine';
import {
  computeNDCGAtK,
  computePrecisionAtK,
  computeRecallAtK,
  computeReciprocalRank,
  runEvalBenchmark,
} from '../evalHarnessEngine';
import { judgeSentenceFaithfulness } from '../faithfulnessEngine';
import {
  BM25_B,
  BM25_K1,
  DEFAULT_RRF_K,
  buildHybridIndex,
  computeBm25Idf,
  computeBm25TermScore,
  computeCosineSimilarity,
  retrieveHybrid,
} from '../hybridRetrievalEngine';
import { scanAndRedactPii, scanPromptInjection } from '../piiGuardEngine';
import { stripDiacritics, tokenize } from '../tokenizer';
import type { ChunkingStrategy, CorpusDocument, RetrievedChunk } from '../../types/rag';

describe('Shared Golden Vectors Cross-Language Parity (FE Vitest == FastAPI pytest)', () => {
  describe('1. Vietnamese NFD + đ->d Diacritic Folding & Bilingual Tokenization', () => {
    for (const tc of GOLDEN.diacriticFoldingAndTokenization) {
      it(`matches canonical folding and tokens for ${tc.id}`, () => {
        expect(stripDiacritics(tc.input)).toBe(tc.expectedFolded);
        expect(tokenize(tc.input)).toEqual(tc.expectedTokens);
      });
    }
  });

  describe('2. Okapi BM25 (k1=1.5, b=0.75) Smoothed IDF & Term Scoring', () => {
    it('locks BM25 constants k1=1.5 and b=0.75', () => {
      expect(BM25_K1).toBe(GOLDEN.bm25Scoring.k1);
      expect(BM25_B).toBe(GOLDEN.bm25Scoring.b);
    });

    for (const c of GOLDEN.bm25Scoring.idfCases) {
      it(`matches BM25 IDF for ${c.id}`, () => {
        const actual = computeBm25Idf(c.totalDocs, c.docFreq);
        expect(Math.abs(actual - c.expectedIdf)).toBeLessThan(GOLDEN.bm25Scoring.tolerance);
      });
    }

    for (const c of GOLDEN.bm25Scoring.termScoreCases) {
      it(`matches BM25 term score for ${c.id}`, () => {
        const actual = computeBm25TermScore(
          c.tf,
          c.docLength,
          c.avgDocLength,
          c.idf,
          GOLDEN.bm25Scoring.k1,
          GOLDEN.bm25Scoring.b,
        );
        expect(Math.abs(actual - c.expectedScore)).toBeLessThan(GOLDEN.bm25Scoring.tolerance);
      });
    }
  });

  describe('3. L2-Normalized Dense Cosine Similarity', () => {
    for (const c of GOLDEN.denseCosineSimilarity.cases) {
      it(`matches dense cosine similarity for ${c.id}`, () => {
        const mapA = new Map<string, number>(Object.entries(c.vecA));
        const mapB = new Map<string, number>(Object.entries(c.vecB));
        const actual = computeCosineSimilarity(mapA, mapB);
        expect(Math.abs(actual - c.expectedCosine)).toBeLessThan(
          GOLDEN.denseCosineSimilarity.tolerance,
        );
      });
    }
  });

  describe('4. Weighted Reciprocal Rank Fusion (RRF k=60)', () => {
    it('locks RRF constant k=60', () => {
      expect(DEFAULT_RRF_K).toBe(GOLDEN.weightedRrfFusion.rrfK);
    });

    for (const c of GOLDEN.weightedRrfFusion.cases) {
      it(`matches exact weighted RRF formula for ${c.id}`, () => {
        const k = GOLDEN.weightedRrfFusion.rrfK;
        const lex = c.bm25Rank !== null ? (1 - c.alpha) / (k + c.bm25Rank) : 0;
        const vec = c.vectorRank !== null ? c.alpha / (k + c.vectorRank) : 0;
        const actual = lex + vec;
        expect(Math.abs(actual - c.expectedRrf)).toBeLessThan(
          GOLDEN.weightedRrfFusion.tolerance,
        );
      });
    }

    it('enforces alpha=0 pure BM25 vs alpha=1 pure Vector ordering invariants', () => {
      const { chunks } = chunkCorpus(BUILT_IN_DOCUMENTS, {
        strategy: 'recursive-paragraph',
        chunkSize: 160,
        overlap: 30,
      });
      const idx = buildHybridIndex(chunks);
      const q = 'VectraCloud FY2025 ARR 148.6 million gross margin 81.4 percent Rule of 40';
      const bm25Only = retrieveHybrid(idx, q, { alpha: 0.0, topK: 5, rrfK: 60, enableReranker: false });
      const vecOnly = retrieveHybrid(idx, q, { alpha: 1.0, topK: 5, rrfK: 60, enableReranker: false });
      const hybridRerank = retrieveHybrid(idx, q, { alpha: 0.5, topK: 5, rrfK: 60, enableReranker: true });

      expect(bm25Only.results[0].chunk.docCode).toBe('10K-FY25-Q4');
      expect(vecOnly.results[0].chunk.docCode).toBe('10K-FY25-Q4');
      expect(hybridRerank.results[0].chunk.docCode).toBe('10K-FY25-Q4');
      // Pure BM25 RRF must equal 1 / (60 + bm25Rank)
      const topBm25 = bm25Only.results[0];
      expect(Math.abs(topBm25.rrfScore - 1 / (60 + (topBm25.bm25Rank ?? 1)))).toBeLessThan(1e-4);
    });
  });

  describe('5. IR Retrieval Evaluation Metrics (Precision@3, Recall@5, MRR, NDCG@5)', () => {
    for (const c of GOLDEN.irEvalMetrics.cases) {
      it(`matches exact IR metrics for ${c.id}`, () => {
        const p3 = computePrecisionAtK(c.gradedRelevances, 3);
        const r5 = computeRecallAtK(c.matchedFacets, c.totalFacets);
        const mrr = computeReciprocalRank(c.gradedRelevances);
        const ndcg = computeNDCGAtK(c.gradedRelevances, c.idealGrades, c.k);

        expect(Math.abs(p3 - c.expectedPrecisionAt3)).toBeLessThanOrEqual(GOLDEN.irEvalMetrics.tolerance);
        expect(Math.abs(r5 - c.expectedRecallAt5)).toBeLessThanOrEqual(GOLDEN.irEvalMetrics.tolerance);
        expect(Math.abs(mrr - c.expectedMrr)).toBeLessThanOrEqual(GOLDEN.irEvalMetrics.tolerance);
        expect(Math.abs(ndcg - c.expectedNdcgAt5)).toBeLessThanOrEqual(GOLDEN.irEvalMetrics.tolerance);
      });
    }
  });

  describe('6. Semantic Chunk Offset 1:1 Invariant & Token Overlap Verification', () => {
    const goldenDoc: CorpusDocument = {
      id: GOLDEN.chunkOffsetAndOverlapInvariants.docId,
      code: GOLDEN.chunkOffsetAndOverlapInvariants.docCode,
      title: GOLDEN.chunkOffsetAndOverlapInvariants.docTitle,
      category: 'architecture',
      sourceFile: 'golden.md',
      updatedAt: '2026-12-05',
      author: 'Golden Suite',
      content: GOLDEN.chunkOffsetAndOverlapInvariants.content,
      enabled: true,
    };

    for (const strat of GOLDEN.chunkOffsetAndOverlapInvariants.strategies) {
      it(`preserves 1:1 doc.content[start:end] === chunk.text & overlap for ${strat.strategy}`, () => {
        const chunks = chunkDocument(goldenDoc, {
          strategy: strat.strategy as ChunkingStrategy,
          chunkSize: strat.chunkSize,
          overlap: strat.overlap,
        });
        expect(chunks.length).toBeGreaterThanOrEqual(strat.minChunks);
        let overlapCount = 0;
        for (let i = 0; i < chunks.length; i++) {
          const ch = chunks[i];
          expect(goldenDoc.content.slice(ch.startOffset, ch.endOffset)).toBe(ch.text);
          if (i > 0 && ch.startOffset < chunks[i - 1].endOffset) {
            overlapCount += 1;
          }
        }
        if (strat.strategy === 'fixed-word') {
          expect(overlapCount).toBeGreaterThanOrEqual(2);
        }
      });
    }
  });

  describe('7. Faithfulness / Citation-Coverage & Hallucination Guard', () => {
    const ctx = GOLDEN.faithfulnessAndCitationCoverage.contextChunk;
    const retrieved: RetrievedChunk[] = [
      {
        chunk: {
          id: ctx.chunkId,
          docId: ctx.docId,
          docTitle: 'Con Cung Architecture RFC',
          docCode: ctx.docCode,
          chunkIndex: 0,
          heading: ctx.heading,
          text: ctx.text,
          wordCount: ctx.text.split(/\s+/).length,
          startOffset: ctx.startOffset,
          endOffset: ctx.endOffset,
        },
        bm25Score: 6.2,
        bm25Rank: 1,
        cosineScore: 0.88,
        vectorRank: 1,
        rrfScore: 0.01639,
        rerankScore: 0.94,
        finalScore: 0.94,
        matchedTerms: ['redis', 'lua', 'rowversion'],
        proximityScore: 0.9,
        phraseBoost: 0.8,
        headingBoost: 0.8,
      },
    ];

    for (const c of GOLDEN.faithfulnessAndCitationCoverage.cases) {
      it(`classifies ${c.id} as ${c.expectedVerdict}`, () => {
        const verdict = judgeSentenceFaithfulness(c.sentence, 0, retrieved);
        expect(verdict.verdict).toBe(c.expectedVerdict);
        if (c.minScore !== undefined) expect(verdict.score).toBeGreaterThanOrEqual(c.minScore);
        if (c.maxScore !== undefined) expect(verdict.score).toBeLessThanOrEqual(c.maxScore);
        if (c.expectedVerifiedNumbers) {
          for (const num of c.expectedVerifiedNumbers) {
            expect(verdict.verifiedNumbers).toContain(num);
          }
        }
        if (c.expectedUnverifiedEntities) {
          for (const ent of c.expectedUnverifiedEntities) {
            expect(verdict.unverifiedEntities).toContain(ent);
          }
        }
        if (c.minUnverifiedNumbers !== undefined) {
          expect(verdict.unverifiedNumbers.length).toBeGreaterThanOrEqual(c.minUnverifiedNumbers);
        }
      });
    }
  });

  describe('8. Zero-Leak PII & Prompt Injection Guardrail + 12-Query Eval Parity', () => {
    it('redacts all sensitive PII entities while preserving invalid-Luhn numbers', () => {
      const res = scanAndRedactPii(GOLDEN.zeroLeakPiiAndInjectionGuardrail.piiSample);
      for (const secret of GOLDEN.zeroLeakPiiAndInjectionGuardrail.mustRedact) {
        expect(res.redactedText).not.toContain(secret);
      }
      for (const safeVal of GOLDEN.zeroLeakPiiAndInjectionGuardrail.mustPreserve) {
        expect(res.redactedText).toContain(safeVal);
      }
    });

    it('blocks all EN/VI/control-token prompt injection attacks', () => {
      for (const atk of GOLDEN.zeroLeakPiiAndInjectionGuardrail.injectionAttacks) {
        const scan = scanPromptInjection(atk);
        expect(scan.safe).toBe(false);
        expect(scan.riskScore).toBeGreaterThanOrEqual(35);
      }
    });

    it('matches locked 12-query enterprise RAG benchmark thresholds & top-1 docs', () => {
      const cfg = { strategy: 'recursive-paragraph' as const, chunkSize: 160, overlap: 30 };
      const retCfg = {
        alpha: GOLDEN.twelveQueryBenchmarkParity.alpha,
        topK: 5,
        rrfK: GOLDEN.twelveQueryBenchmarkParity.rrfK,
        enableReranker: GOLDEN.twelveQueryBenchmarkParity.enableReranker,
      };
      const { chunks } = chunkCorpus(BUILT_IN_DOCUMENTS, cfg);
      const idx = buildHybridIndex(chunks);
      const report = runEvalBenchmark(idx, EVAL_DATASET_12, cfg, retCfg);

      expect(report.passRate).toBeGreaterThanOrEqual(GOLDEN.twelveQueryBenchmarkParity.minPassRate);
      expect(report.meanRecallAt5).toBeGreaterThanOrEqual(GOLDEN.twelveQueryBenchmarkParity.minRecallAt5);
      expect(report.mrr).toBeGreaterThanOrEqual(GOLDEN.twelveQueryBenchmarkParity.minMrr);
      expect(report.meanNdcgAt5).toBeGreaterThanOrEqual(GOLDEN.twelveQueryBenchmarkParity.minNdcgAt5);

      for (const [qid, expectedCode] of Object.entries(
        GOLDEN.twelveQueryBenchmarkParity.expectedTopDocByQueryId,
      )) {
        const row = report.results.find((r) => r.id === qid);
        expect(row?.topRetrievedDocCode).toBe(expectedCode);
      }
    });
  });
});
