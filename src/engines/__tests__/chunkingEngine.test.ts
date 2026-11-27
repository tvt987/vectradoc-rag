import { describe, expect, it } from 'vitest';
import { BUILT_IN_DOCUMENTS } from '../../data/corpusDocuments';
import type { ChunkingConfig, CorpusDocument } from '../../types/rag';
import { chunkCorpus, chunkDocument } from '../chunkingEngine';

function makeDoc(content: string, id = 'test-doc'): CorpusDocument {
  return {
    id,
    title: 'Test Document',
    code: 'TEST-01',
    category: 'custom',
    sourceFile: 'test.md',
    updatedAt: '2026-11-27',
    author: 'Tester',
    content,
    enabled: true,
  };
}

describe('chunkingEngine', () => {
  const sampleDoc = makeDoc(`# Architecture Overview

## Section One
Alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron pi rho sigma tau upsilon phi chi psi omega. Second sentence provides extra words for chunking overlap validation across paragraph boundaries.

## Section Two
Redis Lua scripts execute atomically on a single thread without lock contention. Optimistic concurrency in SQL Server uses binary ROWVERSION columns to detect concurrent modifications. When affected rows equal zero, the API returns HTTP 409 Conflict immediately.

## Section Three
OpenTelemetry instrumentation exports traces to Prometheus and Grafana dashboards. Monthly availability meets a 99.95 percent SLO with recovery point objective under 5 seconds.`);

  it('preserves exact doc.content.slice(startOffset, endOffset) === chunk.text across recursive-paragraph', () => {
    const config: ChunkingConfig = {
      strategy: 'recursive-paragraph',
      chunkSize: 40,
      overlap: 10,
    };
    const chunks = chunkDocument(sampleDoc, config);
    expect(chunks.length).toBeGreaterThan(2);
    for (const c of chunks) {
      expect(sampleDoc.content.slice(c.startOffset, c.endOffset)).toBe(c.text);
      expect(c.startOffset).toBeGreaterThanOrEqual(0);
      expect(c.endOffset).toBeGreaterThan(c.startOffset);
      expect(c.endOffset).toBeLessThanOrEqual(sampleDoc.content.length);
    }
  });

  it('preserves exact character offsets across fixed-word window strategy', () => {
    const config: ChunkingConfig = {
      strategy: 'fixed-word',
      chunkSize: 30,
      overlap: 8,
    };
    const chunks = chunkDocument(sampleDoc, config);
    expect(chunks.length).toBeGreaterThan(3);
    for (const c of chunks) {
      expect(sampleDoc.content.slice(c.startOffset, c.endOffset)).toBe(c.text);
    }
  });

  it('preserves exact character offsets across sentence-window strategy', () => {
    const config: ChunkingConfig = {
      strategy: 'sentence-window',
      chunkSize: 35,
      overlap: 12,
    };
    const chunks = chunkDocument(sampleDoc, config);
    expect(chunks.length).toBeGreaterThan(2);
    for (const c of chunks) {
      expect(sampleDoc.content.slice(c.startOffset, c.endOffset)).toBe(c.text);
    }
  });

  it('produces strictly advancing startOffsets and genuine overlapping spans when overlap > 0', () => {
    const config: ChunkingConfig = {
      strategy: 'fixed-word',
      chunkSize: 25,
      overlap: 10,
    };
    const chunks = chunkDocument(sampleDoc, config);
    for (let i = 1; i < chunks.length; i++) {
      expect(chunks[i].startOffset).toBeGreaterThan(chunks[i - 1].startOffset);
      expect(chunks[i].startOffset).toBeLessThan(chunks[i - 1].endOffset);
    }
  });

  it('produces zero overlap between adjacent chunks when overlap === 0 in fixed-word mode', () => {
    const config: ChunkingConfig = {
      strategy: 'fixed-word',
      chunkSize: 25,
      overlap: 0,
    };
    const chunks = chunkDocument(sampleDoc, config);
    expect(chunks.length).toBeGreaterThan(2);
    for (let i = 1; i < chunks.length; i++) {
      expect(chunks[i].startOffset).toBeGreaterThanOrEqual(
        chunks[i - 1].endOffset
      );
    }
  });

  it('produces overlapping sentences in sentence-window when overlap > 0', () => {
    const config: ChunkingConfig = {
      strategy: 'sentence-window',
      chunkSize: 35,
      overlap: 18,
    };
    const chunks = chunkDocument(sampleDoc, config);
    let overlapCount = 0;
    for (let i = 1; i < chunks.length; i++) {
      expect(chunks[i].startOffset).toBeGreaterThan(chunks[i - 1].startOffset);
      if (chunks[i].startOffset < chunks[i - 1].endOffset) overlapCount++;
    }
    expect(overlapCount).toBeGreaterThan(0);
  });

  it('attaches the active markdown section heading to each chunk', () => {
    const chunks = chunkDocument(sampleDoc, {
      strategy: 'recursive-paragraph',
      chunkSize: 35,
      overlap: 5,
    });
    const redisChunk = chunks.find((c) => c.text.includes('Redis Lua'));
    expect(redisChunk).toBeDefined();
    expect(redisChunk?.heading).toBe('Section Two');

    const otelChunk = chunks.find((c) => c.text.includes('OpenTelemetry'));
    expect(otelChunk).toBeDefined();
    expect(otelChunk?.heading).toBe('Section Three');
  });

  it('falls back to document title when document contains no markdown headings', () => {
    const plain = makeDoc(
      'Plain text document without headings. Contains multiple sentences for baseline verification.'
    );
    const chunks = chunkDocument(plain, {
      strategy: 'recursive-paragraph',
      chunkSize: 100,
      overlap: 0,
    });
    expect(chunks).toHaveLength(1);
    expect(chunks[0].heading).toBe('Test Document');
  });

  it('recursively splits oversized paragraphs exceeding chunkSize cleanly', () => {
    const hugePara = Array.from(
      { length: 60 },
      (_, i) => `Sentence number ${i + 1} verifies recursive splitting logic accurately.`
    ).join(' ');
    const doc = makeDoc(hugePara);
    const chunks = chunkDocument(doc, {
      strategy: 'recursive-paragraph',
      chunkSize: 60,
      overlap: 15,
    });
    expect(chunks.length).toBeGreaterThan(5);
    for (const c of chunks) {
      expect(doc.content.slice(c.startOffset, c.endOffset)).toBe(c.text);
      expect(c.wordCount).toBeLessThanOrEqual(80);
    }
  });

  it('clamps overlap strictly below chunkSize to guarantee termination', () => {
    const chunks = chunkDocument(sampleDoc, {
      strategy: 'fixed-word',
      chunkSize: 25,
      overlap: 999,
    });
    expect(chunks.length).toBeGreaterThan(1);
    for (let i = 1; i < chunks.length; i++) {
      expect(chunks[i].startOffset).toBeGreaterThan(chunks[i - 1].startOffset);
    }
  });

  it('returns empty array for blank or whitespace-only documents', () => {
    expect(
      chunkDocument(makeDoc('   \n\n\t  '), {
        strategy: 'recursive-paragraph',
        chunkSize: 120,
        overlap: 20,
      })
    ).toEqual([]);
  });

  it('preserves exact offsets on all 4 built-in enterprise documents across all 3 strategies', () => {
    const strategies: ChunkingConfig['strategy'][] = [
      'recursive-paragraph',
      'fixed-word',
      'sentence-window',
    ];
    for (const strategy of strategies) {
      for (const doc of BUILT_IN_DOCUMENTS) {
        const chunks = chunkDocument(doc, {
          strategy,
          chunkSize: 140,
          overlap: 25,
        });
        expect(chunks.length).toBeGreaterThan(1);
        for (const chunk of chunks) {
          expect(doc.content.slice(chunk.startOffset, chunk.endOffset)).toBe(
            chunk.text
          );
        }
      }
    }
  });

  it('chunkCorpus skips disabled documents and reports non-negative latencyMs', () => {
    const docs = BUILT_IN_DOCUMENTS.map((d, i) => ({
      ...d,
      enabled: i < 2,
    }));
    const { chunks, latencyMs } = chunkCorpus(docs, {
      strategy: 'recursive-paragraph',
      chunkSize: 140,
      overlap: 20,
    });
    const docIds = new Set(chunks.map((c) => c.docId));
    expect(docIds.size).toBe(2);
    expect(docIds.has(BUILT_IN_DOCUMENTS[0].id)).toBe(true);
    expect(docIds.has(BUILT_IN_DOCUMENTS[2].id)).toBe(false);
    expect(latencyMs).toBeGreaterThanOrEqual(0);
  });

  it('does not split decimal numbers like 81.4% or $148.6M mid-number during sentence chunking', () => {
    const finance = makeDoc(
      'Non-GAAP margin expanded to 81.4 percent in Q4. ARR reached $148.6 million with 34.2 percent growth.'
    );
    const chunks = chunkDocument(finance, {
      strategy: 'sentence-window',
      chunkSize: 20,
      overlap: 0,
    });
    for (const c of chunks) {
      expect(c.text).not.toMatch(/\d\.$/);
      expect(finance.content.slice(c.startOffset, c.endOffset)).toBe(c.text);
    }
  });

  it('handles Vietnamese Unicode text with diacritics without corrupting UTF-16 character offsets', () => {
    const viDoc = makeDoc(
      '## Điều 23 Nghị định 13\nThông báo vi phạm bảo vệ dữ liệu cá nhân gửi tới Cục An ninh mạng và phòng, chống tội phạm sử dụng công nghệ cao (Cục A05) trong thời hạn 72 giờ kể từ khi xảy ra hành vi vi phạm.'
    );
    const chunks = chunkDocument(viDoc, {
      strategy: 'recursive-paragraph',
      chunkSize: 80,
      overlap: 10,
    });
    expect(chunks.length).toBeGreaterThanOrEqual(1);
    for (const c of chunks) {
      expect(viDoc.content.slice(c.startOffset, c.endOffset)).toBe(c.text);
    }
  });
});
