import { describe, expect, it } from 'vitest';
import { BUILT_IN_DOCUMENTS } from '../../data/corpusDocuments';
import type { CorpusDocument } from '../../types/rag';
import { chunkCorpus } from '../chunkingEngine';
import {
  extractKnowledgeGraph,
  filterKnowledgeGraph,
} from '../knowledgeGraphEngine';

const defaultChunked = chunkCorpus(BUILT_IN_DOCUMENTS, {
  strategy: 'recursive-paragraph',
  chunkSize: 160,
  overlap: 30,
});

describe('knowledgeGraphEngine', () => {
  it('extracts all 4 built-in document hubs and high-signal domain entities deterministically', () => {
    const graph = extractKnowledgeGraph(BUILT_IN_DOCUMENTS, defaultChunked.chunks);
    expect(graph.documentNodes).toHaveLength(4);
    expect(graph.entityNodes.length).toBeGreaterThanOrEqual(12);
    expect(graph.edges.length).toBeGreaterThanOrEqual(20);

    const labels = graph.entityNodes.map((e) => e.label);
    expect(labels).toContain('SOC2 Type II');
    expect(labels).toContain('Decree 13 PDPD');
    expect(labels).toContain('Redis Lua');
    expect(labels).toContain('SLA 99.95%');
    expect(labels).toContain('PII Redaction');
    expect(labels).toContain('RRF k=60 / Hybrid RAG');
    expect(labels).toContain('Encryption AES-256');
  });

  it('identifies true cross-document bridge entities linking multiple corpus documents', () => {
    const graph = extractKnowledgeGraph(BUILT_IN_DOCUMENTS, defaultChunked.chunks);
    const bridges = graph.entityNodes.filter((e) => e.isCrossDoc);
    expect(bridges.length).toBeGreaterThanOrEqual(5);

    const pii = graph.entityNodes.find((e) => e.id === 'ent-pii-redaction');
    expect(pii?.isCrossDoc).toBe(true);
    expect(pii?.docCount).toBeGreaterThanOrEqual(3);

    const decree13 = graph.entityNodes.find((e) => e.id === 'ent-decree-13-pdpd');
    expect(decree13?.isCrossDoc).toBe(true);
    expect(decree13?.connectedDocCodes).toContain('PDPD-VN-13');
    expect(decree13?.connectedDocCodes).toContain('10K-FY25-Q4');
  });

  it('produces verifiable chunk IDs and exact source-document character offsets for every excerpt', () => {
    const graph = extractKnowledgeGraph(BUILT_IN_DOCUMENTS, defaultChunked.chunks);
    const docMap = new Map(BUILT_IN_DOCUMENTS.map((d) => [d.id, d]));

    for (const ent of graph.entityNodes) {
      expect(ent.excerpts.length).toBeGreaterThanOrEqual(1);
      for (const ex of ent.excerpts) {
        const doc = docMap.get(ex.docId);
        expect(doc).toBeDefined();
        expect(ex.chunkId).toContain(ex.docId);
        expect(ex.startOffset).toBeGreaterThanOrEqual(0);
        expect(ex.endOffset).toBeGreaterThan(ex.startOffset);
        expect(ex.endOffset).toBeLessThanOrEqual(doc!.content.length);
        expect(ex.quote.length).toBeGreaterThan(10);
      }
    }
  });

  it('builds both doc-entity weighted edges and entity-entity co-occurrence edges', () => {
    const graph = extractKnowledgeGraph(BUILT_IN_DOCUMENTS, defaultChunked.chunks);
    const docEntityEdges = graph.edges.filter((e) => e.kind === 'doc-entity');
    const coOccurEdges = graph.edges.filter((e) => e.kind === 'entity-entity');

    expect(docEntityEdges.length).toBeGreaterThanOrEqual(15);
    expect(coOccurEdges.length).toBeGreaterThanOrEqual(8);
    for (const edge of coOccurEdges) {
      expect(edge.weight).toBeGreaterThanOrEqual(1);
      expect(edge.sharedChunkIds.length).toBe(edge.weight);
    }
  });

  it('computes deterministic non-NaN SVG coordinates inside the 760x440 viewport', () => {
    const g1 = extractKnowledgeGraph(BUILT_IN_DOCUMENTS, defaultChunked.chunks);
    const g2 = extractKnowledgeGraph(BUILT_IN_DOCUMENTS, defaultChunked.chunks);

    expect(g1.documentNodes.map((n) => [n.x, n.y])).toEqual(
      g2.documentNodes.map((n) => [n.x, n.y])
    );
    expect(g1.entityNodes.map((n) => [n.x, n.y])).toEqual(
      g2.entityNodes.map((n) => [n.x, n.y])
    );

    for (const node of [...g1.documentNodes, ...g1.entityNodes]) {
      expect(Number.isFinite(node.x)).toBe(true);
      expect(Number.isFinite(node.y)).toBe(true);
      expect(node.x).toBeGreaterThanOrEqual(40);
      expect(node.x).toBeLessThanOrEqual(720);
      expect(node.y).toBeGreaterThanOrEqual(30);
      expect(node.y).toBeLessThanOrEqual(410);
    }
  });

  it('excludes disabled documents and their chunks cleanly', () => {
    const docs = BUILT_IN_DOCUMENTS.map((d) =>
      d.id === 'doc-q4-saas-10k' ? { ...d, enabled: false } : d
    );
    const chunked = chunkCorpus(docs, {
      strategy: 'recursive-paragraph',
      chunkSize: 160,
      overlap: 30,
    });
    const graph = extractKnowledgeGraph(docs, chunked.chunks);
    expect(graph.documentNodes).toHaveLength(3);
    expect(graph.entityNodes.some((e) => e.id === 'ent-arr-rule-of-40')).toBe(false);
  });

  it('integrates custom ingested documents and discovers dynamic technical entities', () => {
    const customDoc: CorpusDocument = {
      id: 'doc-custom-qdrant',
      title: 'Qdrant Hybrid RRF k=60 Production Architecture',
      code: 'RFC-QDRANT',
      category: 'architecture',
      sourceFile: 'qdrant-rrf.md',
      updatedAt: '2026-11-27',
      author: 'Platform Team',
      enabled: true,
      content:
        '# Qdrant Hybrid Search\n\nOur Qdrant cluster enforces RRF k=60 fusion with AES-256 encryption at rest and Kubernetes autoscaling.',
    };
    const docs = [customDoc, ...BUILT_IN_DOCUMENTS];
    const chunked = chunkCorpus(docs, {
      strategy: 'recursive-paragraph',
      chunkSize: 160,
      overlap: 30,
    });
    const graph = extractKnowledgeGraph(docs, chunked.chunks);

    expect(graph.documentNodes).toHaveLength(5);
    const qdrantNode = graph.entityNodes.find((e) => e.id === 'ent-dyn-qdrant');
    expect(qdrantNode).toBeDefined();
    expect(qdrantNode?.connectedDocCodes).toContain('RFC-QDRANT');

    const rrfNode = graph.entityNodes.find((e) => e.id === 'ent-rrf-hybrid-rag');
    expect(rrfNode?.connectedDocCodes).toContain('RFC-QDRANT');
  });

  it('creates a fallback custom entity when an uploaded doc has zero canonical keywords', () => {
    const customDoc: CorpusDocument = {
      id: 'doc-custom-plain',
      title: 'Internal Onboarding Schedule',
      code: 'HR-ONBOARD',
      category: 'custom',
      sourceFile: 'onboarding.txt',
      updatedAt: '2026-11-27',
      author: 'People Ops',
      enabled: true,
      content:
        'New engineers receive laptops on Monday morning and attend team orientation on Tuesday.',
    };
    const chunked = chunkCorpus([customDoc], {
      strategy: 'recursive-paragraph',
      chunkSize: 160,
      overlap: 30,
    });
    const graph = extractKnowledgeGraph([customDoc], chunked.chunks);
    expect(graph.documentNodes).toHaveLength(1);
    expect(graph.entityNodes).toHaveLength(1);
    expect(graph.entityNodes[0].label).toBe('HR-ONBOARD');
  });

  it('filters entities by category, crossDocOnly flag, and search substring', () => {
    const graph = extractKnowledgeGraph(BUILT_IN_DOCUMENTS, defaultChunked.chunks);

    const securityOnly = filterKnowledgeGraph(graph, { category: 'security' });
    expect(securityOnly.entityNodes.length).toBeGreaterThanOrEqual(4);
    expect(securityOnly.entityNodes.every((e) => e.category === 'security')).toBe(true);

    const bridgesOnly = filterKnowledgeGraph(graph, { crossDocOnly: true });
    expect(bridgesOnly.entityNodes.every((e) => e.isCrossDoc)).toBe(true);
    expect(bridgesOnly.entityNodes.length).toBe(graph.stats.crossDocEntities);

    const redisSearch = filterKnowledgeGraph(graph, { search: 'redis' });
    expect(redisSearch.entityNodes.some((e) => e.id === 'ent-redis-lua')).toBe(true);
  });

  it('populates bidirectional coOccurringEntityIds for entities appearing in the same chunk', () => {
    const graph = extractKnowledgeGraph(BUILT_IN_DOCUMENTS, defaultChunked.chunks);
    const redis = graph.entityNodes.find((e) => e.id === 'ent-redis-lua');
    const rowver = graph.entityNodes.find((e) => e.id === 'ent-sql-rowversion');
    expect(redis).toBeDefined();
    expect(rowver).toBeDefined();
    expect(redis!.coOccurringEntityIds).toContain('ent-sql-rowversion');
    expect(rowver!.coOccurringEntityIds).toContain('ent-redis-lua');
  });
});
