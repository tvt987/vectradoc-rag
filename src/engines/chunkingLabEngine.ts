import type {
  ChunkRibbonSegment,
  ChunkingLabConfig,
  ChunkingLabDelta,
  ChunkingLabMetrics,
  ChunkingLabReport,
  CorpusDocument,
  DocChunkRibbon,
  DocumentChunk,
  EvalQueryCase,
  RetrievalConfig,
} from '../types/rag';
import { runEvalBenchmark } from './evalHarnessEngine';
import { buildHybridIndex } from './hybridRetrievalEngine';
import { countWords, splitIntoSentenceSpans } from './tokenizer';

export const CHUNKING_LAB_BOUNDS = {
  minChunkChars: 160,
  maxChunkChars: 720,
  minOverlapChars: 0,
  maxOverlapChars: 140,
} as const;

export const DEFAULT_CHUNKING_LAB_CONFIG: ChunkingLabConfig = {
  strategy: 'sentence-semantic',
  chunkSizeChars: 440,
  overlapChars: 60,
};

interface HeadingAnchor {
  title: string;
  offset: number;
}

function extractHeadings(content: string): HeadingAnchor[] {
  const anchors: HeadingAnchor[] = [];
  const regex = /^#{1,4}\s+(.+)$/gm;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(content)) !== null) {
    anchors.push({ title: match[1].trim(), offset: match.index });
  }
  return anchors;
}

function resolveHeading(
  headings: HeadingAnchor[],
  offset: number,
  fallback: string
): string {
  let active = fallback;
  for (const h of headings) {
    if (h.offset <= offset) {
      active = h.title;
    } else {
      break;
    }
  }
  return active;
}

/**
 * Deterministic BPE-proxy token counter (~1.33 subword tokens per whitespace word,
 * accounting for technical punctuation/numbers).
 */
export function estimateTokenCount(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  const subTokens = trimmed.match(/[\p{L}\p{N}]+|[^\s\p{L}\p{N}]/gu);
  if (!subTokens) return Math.max(1, countWords(trimmed));
  let total = 0;
  for (const tok of subTokens) {
    total += tok.length > 9 ? Math.ceil(tok.length / 5) : 1;
  }
  return Math.max(1, total);
}

export function clampChunkingLabConfig(
  config: ChunkingLabConfig
): ChunkingLabConfig {
  const chunkSizeChars = Math.max(
    CHUNKING_LAB_BOUNDS.minChunkChars,
    Math.min(CHUNKING_LAB_BOUNDS.maxChunkChars, Math.round(config.chunkSizeChars))
  );
  const overlapChars = Math.max(
    CHUNKING_LAB_BOUNDS.minOverlapChars,
    Math.min(
      CHUNKING_LAB_BOUNDS.maxOverlapChars,
      chunkSizeChars - 20,
      Math.round(config.overlapChars)
    )
  );
  return {
    strategy:
      config.strategy === 'fixed-window' ? 'fixed-window' : 'sentence-semantic',
    chunkSizeChars,
    overlapChars,
  };
}

/**
 * Fixed Character Window chunker: advances strictly by (chunkSizeChars - overlapChars)
 * while trimming outer whitespace so doc.content.slice(startOffset, endOffset) === text.
 */
function chunkFixedCharWindow(
  doc: CorpusDocument,
  chunkSizeChars: number,
  overlapChars: number,
  headings: HeadingAnchor[]
): DocumentChunk[] {
  const content = doc.content;
  const len = content.length;
  if (len === 0) return [];

  const step = Math.max(20, chunkSizeChars - overlapChars);
  const chunks: DocumentChunk[] = [];
  let cursor = 0;

  while (cursor < len) {
    let rawStart = cursor;
    let rawEnd = Math.min(len, rawStart + chunkSizeChars);

    // Gently avoid cutting mid-word at right boundary if a space exists within 18 chars
    if (rawEnd < len && !/\s/.test(content[rawEnd])) {
      const lookbackFloor = Math.max(rawStart + Math.floor(chunkSizeChars * 0.72), rawEnd - 22);
      for (let i = rawEnd; i >= lookbackFloor; i--) {
        if (/\s/.test(content[i])) {
          rawEnd = i;
          break;
        }
      }
    }

    // Trim leading/trailing whitespace while keeping exact offsets
    while (rawStart < rawEnd && /\s/.test(content[rawStart])) rawStart++;
    while (rawEnd > rawStart && /\s/.test(content[rawEnd - 1])) rawEnd--;

    if (rawEnd > rawStart) {
      const text = content.slice(rawStart, rawEnd);
      chunks.push({
        id: `${doc.id}::lab${chunks.length}`,
        docId: doc.id,
        docTitle: doc.title,
        docCode: doc.code,
        chunkIndex: chunks.length,
        heading: resolveHeading(headings, rawStart, doc.title),
        text,
        wordCount: countWords(text),
        startOffset: rawStart,
        endOffset: rawEnd,
      });
    }

    if (rawEnd >= len) break;

    const nextCursor =
      overlapChars > 0
        ? Math.max(cursor + 20, rawEnd - overlapChars)
        : Math.max(cursor + step, rawEnd);

    // Align next start to word boundary if inside a word
    let aligned = nextCursor;
    if (aligned > 0 && aligned < len && !/\s/.test(content[aligned - 1]) && !/\s/.test(content[aligned])) {
      let forward = aligned;
      while (forward < rawEnd && !/\s/.test(content[forward])) forward++;
      if (forward < rawEnd) {
        aligned = forward + 1;
      }
    }
    cursor = Math.max(cursor + 1, aligned);
  }

  return chunks;
}

/**
 * Sentence-Aware Semantic chunker: packs complete sentence spans up to chunkSizeChars,
 * respects markdown section headings, and carries trailing overlap up to overlapChars
 * while preserving the exact source-offset invariant.
 */
function chunkSentenceSemantic(
  doc: CorpusDocument,
  chunkSizeChars: number,
  overlapChars: number,
  headings: HeadingAnchor[]
): DocumentChunk[] {
  const content = doc.content;
  const rawSentences = splitIntoSentenceSpans(content, 0);
  if (rawSentences.length === 0) return [];

  // Sub-split any oversized single sentence > chunkSizeChars at word boundaries
  interface SemanticSpan {
    startOffset: number;
    endOffset: number;
    isHeading: boolean;
  }

  const units: SemanticSpan[] = [];
  for (const s of rawSentences) {
    const isHeading = /^#{1,4}\s+/.test(s.text);
    const charLen = s.endOffset - s.startOffset;
    if (charLen <= chunkSizeChars) {
      units.push({
        startOffset: s.startOffset,
        endOffset: s.endOffset,
        isHeading,
      });
    } else {
      let pos = s.startOffset;
      while (pos < s.endOffset) {
        let end = Math.min(s.endOffset, pos + chunkSizeChars);
        if (end < s.endOffset) {
          const floor = Math.max(pos + Math.floor(chunkSizeChars * 0.65), end - 28);
          for (let i = end; i >= floor; i--) {
            if (/\s/.test(content[i])) {
              end = i;
              break;
            }
          }
        }
        let sTrim = pos;
        let eTrim = end;
        while (sTrim < eTrim && /\s/.test(content[sTrim])) sTrim++;
        while (eTrim > sTrim && /\s/.test(content[eTrim - 1])) eTrim--;
        if (eTrim > sTrim) {
          units.push({ startOffset: sTrim, endOffset: eTrim, isHeading: false });
        }
        pos = Math.max(pos + 1, end);
      }
    }
  }

  const chunks: DocumentChunk[] = [];
  let idx = 0;
  let pendingOverlapStart: number | null = null;

  while (idx < units.length) {
    const baseStart: number =
      pendingOverlapStart !== null && pendingOverlapStart < units[idx].startOffset
        ? pendingOverlapStart
        : units[idx].startOffset;

    let endIdx = idx;
    while (endIdx + 1 < units.length) {
      const next = units[endIdx + 1];
      const currentChars = units[endIdx].endOffset - baseStart;
      // Start a new semantic chunk when hitting a section heading after accumulating meaningful content
      if (next.isHeading && currentChars >= Math.min(110, chunkSizeChars * 0.45)) {
        break;
      }
      const candidateChars = next.endOffset - baseStart;
      if (candidateChars <= chunkSizeChars) {
        endIdx++;
      } else {
        break;
      }
    }

    const startOffset: number = baseStart;
    const endOffset: number = units[endIdx].endOffset;
    const text = content.slice(startOffset, endOffset);

    chunks.push({
      id: `${doc.id}::lab${chunks.length}`,
      docId: doc.id,
      docTitle: doc.title,
      docCode: doc.code,
      chunkIndex: chunks.length,
      heading: resolveHeading(headings, units[idx].startOffset, doc.title),
      text,
      wordCount: countWords(text),
      startOffset,
      endOffset,
    });

    if (endIdx >= units.length - 1) break;

    const nextStartsHeading = units[endIdx + 1].isHeading;
    if (overlapChars > 0 && !nextStartsHeading) {
      // Try stepping back whole sentence units that fit in overlapChars
      let backIdx = endIdx;
      let stepped = false;
      while (backIdx > idx && units[endIdx].endOffset - units[backIdx].startOffset <= overlapChars) {
        backIdx--;
        stepped = true;
      }
      if (stepped && backIdx + 1 > idx) {
        idx = backIdx + 1;
        pendingOverlapStart = null;
      } else {
        // Carry clean word-aligned trailing character overlap
        let tailStart = Math.max(startOffset + 1, endOffset - overlapChars);
        while (tailStart < endOffset && tailStart > startOffset && !/\s/.test(content[tailStart - 1])) {
          tailStart++;
        }
        while (tailStart < endOffset && /\s/.test(content[tailStart])) {
          tailStart++;
        }
        idx = endIdx + 1;
        pendingOverlapStart =
          tailStart > startOffset && tailStart < units[idx].startOffset
            ? tailStart
            : null;
      }
    } else {
      idx = endIdx + 1;
      pendingOverlapStart = null;
    }
  }

  return chunks;
}

/**
 * Character-budget chunker for the Live Chunking Parameter & Eval Impact Lab.
 * Strictly preserves: doc.content.slice(chunk.startOffset, chunk.endOffset) === chunk.text.
 */
export function chunkDocumentByChars(
  doc: CorpusDocument,
  rawConfig: ChunkingLabConfig
): DocumentChunk[] {
  if (!doc.content || !doc.content.trim()) return [];
  const config = clampChunkingLabConfig(rawConfig);
  const headings = extractHeadings(doc.content);

  if (config.strategy === 'fixed-window') {
    return chunkFixedCharWindow(
      doc,
      config.chunkSizeChars,
      config.overlapChars,
      headings
    );
  }
  return chunkSentenceSemantic(
    doc,
    config.chunkSizeChars,
    config.overlapChars,
    headings
  );
}

export function chunkCorpusByChars(
  documents: CorpusDocument[],
  rawConfig: ChunkingLabConfig
): { chunks: DocumentChunk[]; config: ChunkingLabConfig; latencyMs: number } {
  const config = clampChunkingLabConfig(rawConfig);
  const start = performance.now();
  const chunks: DocumentChunk[] = [];
  for (const doc of documents) {
    if (!doc.enabled) continue;
    chunks.push(...chunkDocumentByChars(doc, config));
  }
  const latencyMs = Number((performance.now() - start).toFixed(2));
  return { chunks, config, latencyMs };
}

/**
 * Builds proportional visual chunk-overlap ribbon geometry for every enabled document.
 */
export function buildDocChunkRibbons(
  documents: CorpusDocument[],
  chunks: DocumentChunk[]
): DocChunkRibbon[] {
  const enabledDocs = documents.filter((d) => d.enabled);
  const byDoc = new Map<string, DocumentChunk[]>();
  for (const c of chunks) {
    const list = byDoc.get(c.docId) ?? [];
    list.push(c);
    byDoc.set(c.docId, list);
  }

  return enabledDocs.map((doc) => {
    const totalChars = Math.max(1, doc.content.length);
    const docChunks = (byDoc.get(doc.id) ?? []).sort(
      (a, b) => a.chunkIndex - b.chunkIndex
    );

    let totalTokens = 0;
    const segments: ChunkRibbonSegment[] = docChunks.map((ch, i) => {
      const prev = i > 0 ? docChunks[i - 1] : null;
      const hasOverlap = prev !== null && ch.startOffset < prev.endOffset;
      const overlapStartOffset = hasOverlap ? ch.startOffset : null;
      const overlapEndOffset = hasOverlap
        ? Math.min(ch.endOffset, prev!.endOffset)
        : null;
      const overlapWithPrevChars =
        overlapStartOffset !== null && overlapEndOffset !== null
          ? Math.max(0, overlapEndOffset - overlapStartOffset)
          : 0;

      const tokenCount = estimateTokenCount(ch.text);
      totalTokens += tokenCount;

      const startPct = Number(((ch.startOffset / totalChars) * 100).toFixed(2));
      const widthPct = Number(
        Math.max(1.2, ((ch.endOffset - ch.startOffset) / totalChars) * 100).toFixed(2)
      );
      const overlapStartPct =
        overlapStartOffset !== null
          ? Number(((overlapStartOffset / totalChars) * 100).toFixed(2))
          : null;
      const overlapWidthPct =
        overlapWithPrevChars > 0
          ? Number(((overlapWithPrevChars / totalChars) * 100).toFixed(2))
          : null;

      const preview =
        ch.text.replace(/\s+/g, ' ').trim().slice(0, 140) +
        (ch.text.length > 140 ? '...' : '');

      return {
        chunkId: ch.id,
        docId: ch.docId,
        docCode: ch.docCode,
        chunkIndex: ch.chunkIndex,
        heading: ch.heading,
        startOffset: ch.startOffset,
        endOffset: ch.endOffset,
        charLength: ch.endOffset - ch.startOffset,
        tokenCount,
        overlapWithPrevChars,
        overlapStartOffset,
        overlapEndOffset,
        startPct,
        widthPct,
        overlapStartPct,
        overlapWidthPct,
        preview,
      };
    });

    return {
      docId: doc.id,
      docCode: doc.code,
      docTitle: doc.title,
      totalChars: doc.content.length,
      totalChunks: segments.length,
      avgTokens:
        segments.length > 0
          ? Number((totalTokens / segments.length).toFixed(1))
          : 0,
      segments,
    };
  });
}

function summarizeLabMetrics(
  chunks: DocumentChunk[],
  evalReport: ReturnType<typeof runEvalBenchmark>
): ChunkingLabMetrics {
  const totalChunks = chunks.length;
  const totalTokens = chunks.reduce((sum, c) => sum + estimateTokenCount(c.text), 0);
  const totalChars = chunks.reduce((sum, c) => sum + (c.endOffset - c.startOffset), 0);

  return {
    totalChunks,
    avgTokensPerChunk:
      totalChunks > 0 ? Number((totalTokens / totalChunks).toFixed(1)) : 0,
    avgCharsPerChunk:
      totalChunks > 0 ? Number((totalChars / totalChunks).toFixed(1)) : 0,
    recallAt5: evalReport.meanRecallAt5,
    mrr: evalReport.mrr,
    ndcgAt5: evalReport.meanNdcgAt5,
    precisionAt3: evalReport.meanPrecisionAt3,
    passRate: evalReport.passRate,
    passedQueries: evalReport.passedQueries,
    totalQueries: evalReport.totalQueries,
  };
}

/**
 * Executes the full Live Chunking Parameter & Eval Impact Lab:
 * 1. Re-chunks active corpus using char-budget Fixed Window or Sentence-Aware Semantic (<5ms).
 * 2. Builds chunk-overlap ribbon visualization geometry.
 * 3. Re-runs the 12-query golden IR benchmark live.
 * 4. Computes exact deltas vs the pinned baseline metrics.
 */
export function runChunkingEvalLab(
  documents: CorpusDocument[],
  evalCases: EvalQueryCase[],
  rawConfig: ChunkingLabConfig,
  retrievalConfig: RetrievalConfig,
  pinnedBaseline?: ChunkingLabMetrics
): ChunkingLabReport {
  const { chunks, config, latencyMs: chunkingLatencyMs } = chunkCorpusByChars(
    documents,
    rawConfig
  );

  const evalStart = performance.now();
  const index = buildHybridIndex(chunks);
  const evalReport = runEvalBenchmark(
    index,
    evalCases,
    {
      strategy:
        config.strategy === 'fixed-window' ? 'fixed-word' : 'sentence-window',
      chunkSize: Math.round(config.chunkSizeChars / 5),
      overlap: Math.round(config.overlapChars / 5),
    },
    retrievalConfig
  );
  const evalLatencyMs = Number((performance.now() - evalStart).toFixed(2));

  const metrics = summarizeLabMetrics(chunks, evalReport);

  let baseline: ChunkingLabMetrics;
  if (pinnedBaseline) {
    baseline = pinnedBaseline;
  } else if (
    config.strategy === DEFAULT_CHUNKING_LAB_CONFIG.strategy &&
    config.chunkSizeChars === DEFAULT_CHUNKING_LAB_CONFIG.chunkSizeChars &&
    config.overlapChars === DEFAULT_CHUNKING_LAB_CONFIG.overlapChars
  ) {
    baseline = { ...metrics };
  } else {
    const baseChunked = chunkCorpusByChars(documents, DEFAULT_CHUNKING_LAB_CONFIG);
    const baseIndex = buildHybridIndex(baseChunked.chunks);
    const baseEval = runEvalBenchmark(
      baseIndex,
      evalCases,
      {
        strategy: 'sentence-window',
        chunkSize: Math.round(DEFAULT_CHUNKING_LAB_CONFIG.chunkSizeChars / 5),
        overlap: Math.round(DEFAULT_CHUNKING_LAB_CONFIG.overlapChars / 5),
      },
      retrievalConfig
    );
    baseline = summarizeLabMetrics(baseChunked.chunks, baseEval);
  }

  const delta: ChunkingLabDelta = {
    totalChunks: metrics.totalChunks - baseline.totalChunks,
    avgTokensPerChunk: Number(
      (metrics.avgTokensPerChunk - baseline.avgTokensPerChunk).toFixed(1)
    ),
    recallAt5: Number((metrics.recallAt5 - baseline.recallAt5).toFixed(4)),
    mrr: Number((metrics.mrr - baseline.mrr).toFixed(4)),
    ndcgAt5: Number((metrics.ndcgAt5 - baseline.ndcgAt5).toFixed(4)),
    precisionAt3: Number(
      (metrics.precisionAt3 - baseline.precisionAt3).toFixed(4)
    ),
  };

  const ribbons = buildDocChunkRibbons(documents, chunks);

  return {
    config,
    metrics,
    baseline,
    delta,
    chunkingLatencyMs,
    evalLatencyMs,
    ribbons,
    evalReport,
  };
}
