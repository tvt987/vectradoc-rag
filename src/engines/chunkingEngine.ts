import type {
  ChunkingConfig,
  CorpusDocument,
  DocumentChunk,
} from '../types/rag';
import { countWords, splitIntoSentenceSpans } from './tokenizer';

interface WordSpan {
  start: number;
  end: number;
}

interface HeadingAnchor {
  title: string;
  offset: number;
}

interface TextUnit {
  startOffset: number;
  endOffset: number;
  wordCount: number;
}

function extractWordSpans(text: string, baseOffset = 0): WordSpan[] {
  const spans: WordSpan[] = [];
  const regex = /\S+/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    spans.push({
      start: baseOffset + match.index,
      end: baseOffset + match.index + match[0].length,
    });
  }
  return spans;
}

function extractHeadings(content: string): HeadingAnchor[] {
  const anchors: HeadingAnchor[] = [];
  const regex = /^#{1,4}\s+(.+)$/gm;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(content)) !== null) {
    anchors.push({
      title: match[1].trim(),
      offset: match.index,
    });
  }
  return anchors;
}

function resolveHeadingForOffset(
  headings: HeadingAnchor[],
  offset: number,
  fallbackTitle: string
): string {
  let active = fallbackTitle;
  for (const h of headings) {
    if (h.offset <= offset) {
      active = h.title;
    } else {
      break;
    }
  }
  return active;
}

function splitParagraphsRecursive(content: string, maxWords: number): TextUnit[] {
  const units: TextUnit[] = [];
  // Match contiguous non-blank paragraph blocks
  const paraRegex = /[^\n]+(?:\n(?!\s*\n)[^\n]+)*/g;
  let match: RegExpExecArray | null;

  while ((match = paraRegex.exec(content)) !== null) {
    const raw = match[0];
    const trimmed = raw.trim();
    if (!trimmed) continue;

    const leadSpaces = raw.indexOf(trimmed);
    const startOffset = match.index + leadSpaces;
    const endOffset = startOffset + trimmed.length;
    const words = countWords(trimmed);

    if (words <= maxWords) {
      units.push({ startOffset, endOffset, wordCount: words });
      continue;
    }

    // Oversized paragraph: recursively fall back to sentence boundaries
    const sentences = splitIntoSentenceSpans(trimmed, startOffset);
    for (const s of sentences) {
      if (s.wordCount <= maxWords) {
        units.push({
          startOffset: s.startOffset,
          endOffset: s.endOffset,
          wordCount: s.wordCount,
        });
      } else {
        // Oversized single sentence: fall back to exact word windows
        const wordSpans = extractWordSpans(s.text, s.startOffset);
        for (let i = 0; i < wordSpans.length; i += maxWords) {
          const endIdx = Math.min(wordSpans.length - 1, i + maxWords - 1);
          units.push({
            startOffset: wordSpans[i].start,
            endOffset: wordSpans[endIdx].end,
            wordCount: endIdx - i + 1,
          });
        }
      }
    }
  }

  return units;
}

function computeTrailingWordStart(
  content: string,
  chunkStart: number,
  chunkEnd: number,
  overlapWords: number
): number | null {
  if (overlapWords <= 0) return null;
  const slice = content.slice(chunkStart, chunkEnd);
  const words = extractWordSpans(slice, chunkStart);
  if (words.length <= overlapWords) return null;
  const targetIdx = words.length - overlapWords;
  const candidate = words[targetIdx].start;
  return candidate > chunkStart ? candidate : null;
}

function chunkRecursiveParagraph(
  doc: CorpusDocument,
  chunkSize: number,
  overlap: number,
  headings: HeadingAnchor[]
): DocumentChunk[] {
  const units = splitParagraphsRecursive(doc.content, chunkSize);
  if (units.length === 0) return [];

  const chunks: DocumentChunk[] = [];
  let idx = 0;
  let pendingOverlapStart: number | null = null;
  let prevChunkStart = -1;

  while (idx < units.length) {
    const baseStart =
      pendingOverlapStart !== null && pendingOverlapStart < units[idx].startOffset
        ? pendingOverlapStart
        : units[idx].startOffset;

    let endIdx = idx;
    const prefixWords =
      baseStart < units[idx].startOffset
        ? countWords(doc.content.slice(baseStart, units[idx].startOffset))
        : 0;
    let totalWords = prefixWords + units[idx].wordCount;

    while (endIdx + 1 < units.length) {
      const nextUnit = units[endIdx + 1];
      const nextSlice = doc.content.slice(
        nextUnit.startOffset,
        Math.min(nextUnit.endOffset, nextUnit.startOffset + 8)
      );
      // Respect markdown section boundaries once current chunk has meaningful body content
      if (/^#{1,4}\s/.test(nextSlice) && totalWords >= 12) {
        break;
      }
      const candidateWords = totalWords + nextUnit.wordCount;
      if (candidateWords <= chunkSize) {
        endIdx++;
        totalWords = candidateWords;
      } else {
        break;
      }
    }

    const startOffset = baseStart;
    const endOffset = units[endIdx].endOffset;
    const text = doc.content.slice(startOffset, endOffset);
    const actualWordCount = countWords(text);

    // If the chunk begins at a heading (or includes a new section heading right after overlap),
    // resolve the active heading at units[idx].startOffset (the new section's start)
    const activeHeading = resolveHeadingForOffset(
      headings,
      units[idx].startOffset,
      doc.title
    );

    chunks.push({
      id: `${doc.id}::c${chunks.length}`,
      docId: doc.id,
      docTitle: doc.title,
      docCode: doc.code,
      chunkIndex: chunks.length,
      heading: activeHeading,
      text,
      wordCount: actualWordCount,
      startOffset,
      endOffset,
    });

    if (endIdx >= units.length - 1) break;

    prevChunkStart = startOffset;
    // Do not bleed overlap across an explicit markdown section heading boundary
    const nextStartsHeading = /^#{1,4}\s/.test(
      doc.content.slice(
        units[endIdx + 1].startOffset,
        Math.min(units[endIdx + 1].endOffset, units[endIdx + 1].startOffset + 8)
      )
    );

    // Compute overlap for next chunk
    if (overlap > 0 && !nextStartsHeading) {
      // First try stepping back whole units if they fit nicely within overlap budget
      let backIdx = endIdx;
      let backWords = 0;
      let steppedBack = false;
      while (backIdx > idx && backWords + units[backIdx].wordCount <= overlap) {
        backWords += units[backIdx].wordCount;
        backIdx--;
        steppedBack = true;
      }

      if (steppedBack) {
        const nextUnitIdx = backIdx + 1;
        if (nextUnitIdx > idx) {
          idx = nextUnitIdx;
          pendingOverlapStart = null;
          continue;
        }
      }

      // Otherwise carry exact trailing word offset from current chunk into next unit
      const trailingStart = computeTrailingWordStart(
        doc.content,
        startOffset,
        endOffset,
        overlap
      );
      idx = endIdx + 1;
      pendingOverlapStart =
        trailingStart !== null && trailingStart > prevChunkStart
          ? trailingStart
          : null;
    } else {
      idx = endIdx + 1;
      pendingOverlapStart = null;
    }
  }

  return chunks;
}

function chunkFixedWordWindow(
  doc: CorpusDocument,
  chunkSize: number,
  overlap: number,
  headings: HeadingAnchor[]
): DocumentChunk[] {
  const words = extractWordSpans(doc.content, 0);
  if (words.length === 0) return [];

  const step = Math.max(1, chunkSize - overlap);
  const chunks: DocumentChunk[] = [];

  for (let startIdx = 0; startIdx < words.length; startIdx += step) {
    const endIdx = Math.min(words.length - 1, startIdx + chunkSize - 1);
    const startOffset = words[startIdx].start;
    const endOffset = words[endIdx].end;
    const text = doc.content.slice(startOffset, endOffset);

    chunks.push({
      id: `${doc.id}::c${chunks.length}`,
      docId: doc.id,
      docTitle: doc.title,
      docCode: doc.code,
      chunkIndex: chunks.length,
      heading: resolveHeadingForOffset(headings, startOffset, doc.title),
      text,
      wordCount: endIdx - startIdx + 1,
      startOffset,
      endOffset,
    });

    if (endIdx >= words.length - 1) break;
  }

  return chunks;
}

function chunkSentenceSlidingWindow(
  doc: CorpusDocument,
  chunkSize: number,
  overlap: number,
  headings: HeadingAnchor[]
): DocumentChunk[] {
  const sentences = splitIntoSentenceSpans(doc.content, 0);
  if (sentences.length === 0) return [];

  const chunks: DocumentChunk[] = [];
  let startIdx = 0;

  while (startIdx < sentences.length) {
    let endIdx = startIdx;
    let totalWords = sentences[startIdx].wordCount;

    while (endIdx + 1 < sentences.length) {
      if (totalWords + sentences[endIdx + 1].wordCount <= chunkSize) {
        endIdx++;
        totalWords += sentences[endIdx].wordCount;
      } else {
        break;
      }
    }

    const startOffset = sentences[startIdx].startOffset;
    const endOffset = sentences[endIdx].endOffset;
    const text = doc.content.slice(startOffset, endOffset);

    chunks.push({
      id: `${doc.id}::c${chunks.length}`,
      docId: doc.id,
      docTitle: doc.title,
      docCode: doc.code,
      chunkIndex: chunks.length,
      heading: resolveHeadingForOffset(headings, startOffset, doc.title),
      text,
      wordCount: countWords(text),
      startOffset,
      endOffset,
    });

    if (endIdx >= sentences.length - 1) break;

    if (overlap > 0 && endIdx > startIdx) {
      let overlapWords = 0;
      let nextStart = endIdx + 1;
      for (let k = endIdx; k > startIdx; k--) {
        if (overlapWords + sentences[k].wordCount <= overlap) {
          overlapWords += sentences[k].wordCount;
          nextStart = k;
        } else {
          // Ensure at least 1 sentence overlap if budget > 0 and chunk has > 1 sentence
          if (nextStart === endIdx + 1) {
            nextStart = endIdx;
          }
          break;
        }
      }
      startIdx = Math.max(startIdx + 1, nextStart);
    } else {
      startIdx = endIdx + 1;
    }
  }

  return chunks;
}

/**
 * Splits a single document using the chosen strategy while strictly preserving
 * the invariant: doc.content.slice(chunk.startOffset, chunk.endOffset) === chunk.text.
 */
export function chunkDocument(
  doc: CorpusDocument,
  config: ChunkingConfig
): DocumentChunk[] {
  if (!doc.content || !doc.content.trim()) return [];

  const safeChunkSize = Math.max(20, Math.min(600, Math.round(config.chunkSize)));
  const safeOverlap = Math.max(
    0,
    Math.min(Math.round(config.overlap), safeChunkSize - 1)
  );
  const headings = extractHeadings(doc.content);

  switch (config.strategy) {
    case 'fixed-word':
      return chunkFixedWordWindow(doc, safeChunkSize, safeOverlap, headings);
    case 'sentence-window':
      return chunkSentenceSlidingWindow(doc, safeChunkSize, safeOverlap, headings);
    case 'recursive-paragraph':
    default:
      return chunkRecursiveParagraph(doc, safeChunkSize, safeOverlap, headings);
  }
}

/**
 * Chunks all enabled documents in the corpus and returns chunks plus timing telemetry.
 */
export function chunkCorpus(
  documents: CorpusDocument[],
  config: ChunkingConfig
): { chunks: DocumentChunk[]; latencyMs: number } {
  const start = performance.now();
  const chunks: DocumentChunk[] = [];
  for (const doc of documents) {
    if (!doc.enabled) continue;
    chunks.push(...chunkDocument(doc, config));
  }
  const latencyMs = Number((performance.now() - start).toFixed(2));
  return { chunks, latencyMs };
}
