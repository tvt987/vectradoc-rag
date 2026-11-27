import { describe, expect, it } from 'vitest';
import { BUILT_IN_DOCUMENTS } from '../../data/corpusDocuments';
import type { DocumentChunk } from '../../types/rag';
import { chunkCorpus } from '../chunkingEngine';
import {
  BM25_B,
  BM25_K1,
  buildHybridIndex,
  computeBm25Idf,
  computeBm25TermScore,
  computeCosineSimilarity,
  retrieveHybrid,
} from '../hybridRetrievalEngine';

function makeChunk(
  id: string,
  text: string,
  heading = '',
  docId = 'doc-1'
): DocumentChunk {
  return {
    id,
    docId,
    docTitle: 'Synthetic Fixture',
    docCode: 'FIX-1',
    chunkIndex: 0,
    heading,
    text,
    wordCount: text.split(/\s+/).length,
    startOffset: 0,
    endOffset: text.length,
  };
}

describe('hybridRetrievalEngine', () => {
  it('computes exact Lucene-smoothed Okapi BM25 IDF values', () => {
    const N = 10;
    const df = 2;
    const expected = Math.log(1 + (10 - 2 + 0.5) / (2 + 0.5));
    expect(computeBm25Idf(N, df)).toBeCloseTo(expected, 10);
    // Rarer term must have strictly higher IDF than common term
    expect(computeBm25Idf(N, 1)).toBeGreaterThan(computeBm25Idf(N, 8));
    // Positive even when df === N
    expect(computeBm25Idf(N, N)).toBeGreaterThan(0);
  });

  it('computes exact Okapi BM25 term score with k1=1.5 and b=0.75', () => {
    const idf = computeBm25Idf(10, 2);
    const tf = 3;
    const dl = 120;
    const avgdl = 100;
    const expected =
      idf * ((tf * (BM25_K1 + 1)) / (tf + BM25_K1 * (1 - BM25_B + BM25_B * (dl / avgdl))));
    expect(computeBm25TermScore(tf, dl, avgdl, idf)).toBeCloseTo(expected, 10);
    // Shorter document with same tf scores higher than longer document (b=0.75 length normalization)
    expect(computeBm25TermScore(2, 50, 100, idf)).toBeGreaterThan(
      computeBm25TermScore(2, 200, 100, idf)
    );
  });

  it('exhibits BM25 term-frequency saturation (diminishing marginal returns)', () => {
    const idf = 2.0;
    const delta1to2 =
      computeBm25TermScore(2, 100, 100, idf) -
      computeBm25TermScore(1, 100, 100, idf);
    const delta10to11 =
      computeBm25TermScore(11, 100, 100, idf) -
      computeBm25TermScore(10, 100, 100, idf);
    expect(delta1to2).toBeGreaterThan(delta10to11);
  });

  it('computes exact cosine similarity in [0, 1] for normalized sparse vectors', () => {
    const a = new Map([
      ['x', 0.6],
      ['y', 0.8],
    ]);
    const b = new Map([
      ['x', 0.6],
      ['y', 0.8],
    ]);
    const orth = new Map([['z', 1.0]]);
    expect(computeCosineSimilarity(a, b)).toBeCloseTo(1.0, 6);
    expect(computeCosineSimilarity(a, orth)).toBe(0);
  });

  it('ranks lexical keyword match #1 under Pure Lexical BM25 mode (alpha = 0)', () => {
    const chunks = [
      makeChunk('c1', 'Redis Lua atomic voucher mutex lock prevents double spending across stores'),
      makeChunk('c2', 'Kubernetes horizontal pod autoscaling manages container cluster capacity'),
      makeChunk('c3', 'Annual recurring revenue expanded thirty four percent year over year'),
    ];
    const index = buildHybridIndex(chunks);
    const res = retrieveHybrid(index, 'Redis Lua voucher mutex', {
      alpha: 0,
      topK: 3,
      rrfK: 60,
      enableReranker: false,
    });

    expect(res.results[0].chunk.id).toBe('c1');
    expect(res.results[0].bm25Rank).toBe(1);
    expect(res.results[0].rrfScore).toBeCloseTo(1 / 61, 5);
  });

  it('uses pure vector rank formula (alpha / (k + vectorRank)) when alpha = 1.0', () => {
    const chunks = [
      makeChunk('c1', 'Cryptographic encryption using AES-256-GCM and key rotation every ninety days'),
      makeChunk('c2', 'Financial balance sheet liquidity and quarterly subscription revenue'),
    ];
    const index = buildHybridIndex(chunks);
    const res = retrieveHybrid(index, 'cryptography encrypting keys rotated', {
      alpha: 1.0,
      topK: 2,
      rrfK: 60,
      enableReranker: false,
    });

    expect(res.results[0].chunk.id).toBe('c1');
    expect(res.results[0].vectorRank).toBe(1);
    expect(res.results[0].rrfScore).toBeCloseTo(1 / 61, 5);
  });

  it('computes exact balanced RRF (alpha = 0.5, k = 60) merging BM25 and Cosine rankings', () => {
    const chunks = [
      makeChunk('c1', 'Vietnam Decree 13 requires breach notification to Ministry of Public Security A05 within 72 hours'),
      makeChunk('c2', 'SOC 2 audit logs are retained for 365 days in WORM storage'),
    ];
    const index = buildHybridIndex(chunks);
    const res = retrieveHybrid(index, 'Decree 13 breach notification A05 72 hours', {
      alpha: 0.5,
      topK: 2,
      rrfK: 60,
      enableReranker: false,
    });

    const top = res.results[0];
    expect(top.chunk.id).toBe('c1');
    expect(top.bm25Rank).toBe(1);
    expect(top.vectorRank).toBe(1);
    // 0.5 / 61 + 0.5 / 61 = 1 / 61
    expect(top.rrfScore).toBeCloseTo(1 / 61, 5);
  });

  it('bridges morphological variants via dense-proxy character n-grams even when exact BM25 word differs', () => {
    const chunks = [
      makeChunk('c1', 'Microservices observability instrumentation monitors microservice throughput'),
      makeChunk('c2', 'Quarterly dividend payout ratio and shareholder equity balance'),
    ];
    const index = buildHybridIndex(chunks);
    const res = retrieveHybrid(index, 'microserv observable instrument', {
      alpha: 1.0,
      topK: 2,
      rrfK: 60,
      enableReranker: false,
    });

    expect(res.results[0].chunk.id).toBe('c1');
    expect(res.results[0].cosineScore).toBeGreaterThan(0.15);
  });

  it('handles Vietnamese diacritic-insensitive matching accurately', () => {
    const chunks = [
      makeChunk('c1', 'Nghị định 13/2023/NĐ-CP quy định bảo vệ dữ liệu cá nhân nhạy cảm và báo cáo Cục A05 trong 72 giờ'),
      makeChunk('c2', 'Hệ thống quản trị bán hàng siêu thị sử dụng Redis và SQL Server'),
    ];
    const index = buildHybridIndex(chunks);
    // Query without Vietnamese diacritics
    const res = retrieveHybrid(index, 'nghi dinh 13 du lieu ca nhan nhay cam cuc a05', {
      alpha: 0.5,
      topK: 2,
      rrfK: 60,
      enableReranker: true,
    });

    expect(res.results[0].chunk.id).toBe('c1');
    expect(res.results[0].bm25Score).toBeGreaterThan(0);
    expect(res.results[0].cosineScore).toBeGreaterThan(0.2);
  });

  it('Cross-Encoder reranker rewards tight term proximity and exact phrase match over scattered terms', () => {
    const chunks = [
      makeChunk(
        'scattered',
        'Optimistic forecasts suggest revenue growth while various unrelated modules run concurrency tests across distant regions and legacy control planes.'
      ),
      makeChunk(
        'exact-phrase',
        'SQL Server implements optimistic concurrency control via binary ROWVERSION columns to prevent double spending.'
      ),
    ];
    const index = buildHybridIndex(chunks);
    const res = retrieveHybrid(index, 'optimistic concurrency control', {
      alpha: 0.5,
      topK: 2,
      rrfK: 60,
      enableReranker: true,
    });

    expect(res.results[0].chunk.id).toBe('exact-phrase');
    expect(res.results[0].phraseBoost).toBeGreaterThan(res.results[1].phraseBoost);
    expect(res.results[0].proximityScore).toBeGreaterThan(res.results[1].proximityScore);
  });

  it('Cross-Encoder reranker gives positive headingBoost when query terms match section heading', () => {
    const chunks = [
      makeChunk('c1', 'Systems enforce strict cryptographic key rotation every ninety days.', 'Cryptographic Controls', 'd1'),
      makeChunk('c2', 'Systems enforce strict cryptographic key rotation every ninety days.', 'General Appendix', 'd2'),
    ];
    const index = buildHybridIndex(chunks);
    const res = retrieveHybrid(index, 'cryptographic controls rotation', {
      alpha: 0.5,
      topK: 2,
      rrfK: 60,
      enableReranker: true,
    });

    const c1 = res.results.find((r) => r.chunk.id === 'c1')!;
    const c2 = res.results.find((r) => r.chunk.id === 'c2')!;
    expect(c1.headingBoost).toBeGreaterThan(c2.headingBoost);
  });

  it('returns empty results gracefully on empty corpus or stopword-only query', () => {
    const emptyIdx = buildHybridIndex([]);
    expect(
      retrieveHybrid(emptyIdx, 'redis', {
        alpha: 0.5,
        topK: 5,
        rrfK: 60,
        enableReranker: true,
      }).results
    ).toEqual([]);

    const idx = buildHybridIndex([makeChunk('c1', 'Enterprise RAG architecture')]);
    expect(
      retrieveHybrid(idx, 'the and or of to', {
        alpha: 0.5,
        topK: 5,
        rrfK: 60,
        enableReranker: true,
      }).results
    ).toEqual([]);
  });

  it('reports positive or zero millisecond retrieval latency and totalChunksSearched', () => {
    const { chunks } = chunkCorpus(BUILT_IN_DOCUMENTS, {
      strategy: 'recursive-paragraph',
      chunkSize: 150,
      overlap: 25,
    });
    const idx = buildHybridIndex(chunks);
    const res = retrieveHybrid(idx, 'Con Cung Dapper p99 latency 45ms', {
      alpha: 0.5,
      topK: 5,
      rrfK: 60,
      enableReranker: true,
    });

    expect(res.totalChunksSearched).toBe(chunks.length);
    expect(res.latencyMs).toBeGreaterThanOrEqual(0);
    expect(res.results.length).toBeLessThanOrEqual(5);
    expect(res.results[0].chunk.docId).toBe('doc-concung-rfc');
  });

  it('retrieves the correct built-in document #1 for each of the 4 enterprise domains', () => {
    const { chunks } = chunkCorpus(BUILT_IN_DOCUMENTS, {
      strategy: 'recursive-paragraph',
      chunkSize: 150,
      overlap: 25,
    });
    const idx = buildHybridIndex(chunks);
    const opts = { alpha: 0.5, topK: 3, rrfK: 60, enableReranker: true };

    expect(retrieveHybrid(idx, 'Redis Lua voucher double spending ROWVERSION', opts).results[0].chunk.docId).toBe('doc-concung-rfc');
    expect(retrieveHybrid(idx, 'Decree 13 Article 23 breach notification A05', opts).results[0].chunk.docId).toBe('doc-vn-decree13');
    expect(retrieveHybrid(idx, 'SOC 2 AES-256-GCM AWS KMS 90 days WORM', opts).results[0].chunk.docId).toBe('doc-soc2-security');
    expect(retrieveHybrid(idx, 'VectraCloud FY2025 ARR $148.6 million Rule of 40', opts).results[0].chunk.docId).toBe('doc-q4-saas-10k');
  });

  it('normalizes .NET token cleanly so ".NET 8" queries match ".NET 8" chunks', () => {
    const chunks = [
      makeChunk('c1', 'Migrated checkout paths to .NET 8 Minimal APIs and Dapper'),
      makeChunk('c2', 'Python FastAPI vector search service'),
    ];
    const idx = buildHybridIndex(chunks);
    const res = retrieveHybrid(idx, '.NET 8 Dapper', {
      alpha: 0.5,
      topK: 2,
      rrfK: 60,
      enableReranker: true,
    });
    expect(res.results[0].chunk.id).toBe('c1');
    expect(res.results[0].matchedTerms).toContain('dotnet');
  });

  it('respects topK limit strictly', () => {
    const { chunks } = chunkCorpus(BUILT_IN_DOCUMENTS, {
      strategy: 'fixed-word',
      chunkSize: 90,
      overlap: 15,
    });
    const idx = buildHybridIndex(chunks);
    const res = retrieveHybrid(idx, 'data security enterprise policy', {
      alpha: 0.5,
      topK: 2,
      rrfK: 60,
      enableReranker: true,
    });
    expect(res.results.length).toBe(2);
  });
});
