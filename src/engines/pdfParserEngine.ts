import type { PdfExtractionResult } from '../types/rag';

/**
 * Pure TypeScript, zero-dependency client-side PDF text-stream parser.
 * Supports:
 *   - Uncompressed and FlateDecode (zlib / raw deflate) content streams via Web DecompressionStream
 *   - PDF text objects (BT ... ET) with Tj, TJ (kerning-aware), ', ", Td/TD/T*, and Tm positioning
 *   - Literal strings (...) with nested parentheses, escape sequences, and octal codes (\ddd)
 *   - Hex strings <...> with UTF-16BE BOM (FEFF), ToUnicode CMap bfchar/bfrange, and Latin-1 decoding
 *   - Encrypted & scanned PDF detection with graceful UTF-8 printable fallback
 */

const PDF_DOC_EXTENDED: Record<number, string> = {
  0x80: '\u2022', // bullet
  0x81: '\u2020', // dagger
  0x82: '\u2021', // double dagger
  0x83: '\u2026', // ellipsis
  0x84: '\u2014', // em dash
  0x85: '\u2013', // en dash
  0x88: '\u02c6',
  0x8b: '\u2039',
  0x8c: '\u0152',
  0x8d: '\u201e',
  0x8e: '\u201c',
  0x8f: '\u201d',
  0x90: '\u2018',
  0x91: '\u2019',
  0x92: '\u201a',
  0x93: '\u2122',
  0x94: '\ufb01',
  0x95: '\ufb02',
  0x96: '\u0141',
  0x97: '\u0152',
  0x98: '\u0160',
  0x99: '\u0178',
  0x9a: '\u017d',
  0xa0: '\u20ac', // Euro
};

function bytesToLatin1(bytes: Uint8Array): string {
  // Process in chunks to avoid call stack limits on large PDFs
  const CHUNK = 32768;
  let result = '';
  for (let i = 0; i < bytes.length; i += CHUNK) {
    const slice = bytes.subarray(i, Math.min(bytes.length, i + CHUNK));
    let part = '';
    for (let j = 0; j < slice.length; j++) {
      part += String.fromCharCode(slice[j]);
    }
    result += part;
  }
  return result;
}

async function runDecompressionStream(
  data: Uint8Array,
  format: 'deflate' | 'deflate-raw'
): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('DecompressionStream API is unavailable in this runtime.');
  }
  const ds = new DecompressionStream(format);
  const writer = ds.writable.getWriter();
  // Create a clean ArrayBuffer copy to satisfy strict BufferSource typing
  const copy = new Uint8Array(data.byteLength);
  copy.set(data);
  const writePromise = writer.write(copy).then(() => writer.close());

  const reader = ds.readable.getReader();
  const chunks: Uint8Array[] = [];
  let totalLength = 0;

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        totalLength += value.byteLength;
      }
    }
    await writePromise;
  } catch (err) {
    // Prevent unhandled rejection from writePromise if stream errored early
    writePromise.catch(() => undefined);
    throw err;
  }

  const merged = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

/**
 * Attempts to inflate a PDF FlateDecode stream using zlib ('deflate') first,
 * falling back to raw deflate ('deflate-raw') if the 2-byte zlib header is missing.
 */
export async function inflateFlateStream(
  compressed: Uint8Array
): Promise<Uint8Array | null> {
  if (compressed.byteLength === 0) return null;

  // Trim trailing whitespace that PDF writers occasionally include before endstream
  let end = compressed.byteLength;
  while (
    end > 0 &&
    (compressed[end - 1] === 0x0a ||
      compressed[end - 1] === 0x0d ||
      compressed[end - 1] === 0x20)
  ) {
    end--;
  }
  const trimmed = compressed.subarray(0, end);
  if (trimmed.byteLength === 0) return null;

  try {
    return await runDecompressionStream(trimmed, 'deflate');
  } catch {
    try {
      // Try raw deflate (strip 2-byte zlib header if it looks like 0x78)
      const rawStart = trimmed.byteLength > 2 && trimmed[0] === 0x78 ? 2 : 0;
      return await runDecompressionStream(
        trimmed.subarray(rawStart),
        'deflate-raw'
      );
    } catch {
      return null;
    }
  }
}

/**
 * Decodes a PDF literal string body (without outer parentheses), handling escapes and octal codes.
 */
export function decodePdfLiteralString(raw: string): string {
  let out = '';
  let i = 0;
  while (i < raw.length) {
    const ch = raw[i];
    if (ch === '\\' && i + 1 < raw.length) {
      const next = raw[i + 1];
      switch (next) {
        case 'n':
          out += '\n';
          i += 2;
          break;
        case 'r':
          out += '\r';
          i += 2;
          break;
        case 't':
          out += '\t';
          i += 2;
          break;
        case 'b':
          out += '\b';
          i += 2;
          break;
        case 'f':
          out += '\f';
          i += 2;
          break;
        case '(':
        case ')':
        case '\\':
          out += next;
          i += 2;
          break;
        case '\r':
          i += raw[i + 2] === '\n' ? 3 : 2;
          break;
        case '\n':
          i += 2;
          break;
        default: {
          if (next >= '0' && next <= '7') {
            let oct = next;
            let step = 2;
            if (i + 2 < raw.length && raw[i + 2] >= '0' && raw[i + 2] <= '7') {
              oct += raw[i + 2];
              step++;
              if (
                i + 3 < raw.length &&
                raw[i + 3] >= '0' &&
                raw[i + 3] <= '7'
              ) {
                oct += raw[i + 3];
                step++;
              }
            }
            const code = parseInt(oct, 8) & 0xff;
            out += PDF_DOC_EXTENDED[code] ?? String.fromCharCode(code);
            i += step;
          } else {
            out += next;
            i += 2;
          }
          break;
        }
      }
    } else {
      const code = raw.charCodeAt(i);
      out += PDF_DOC_EXTENDED[code] ?? ch;
      i++;
    }
  }
  return out;
}

function decodeHexToUnicode(hex: string): string {
  const clean = hex.replace(/\s+/g, '');
  if (clean.length === 0) return '';
  const padded = clean.length % 2 === 1 ? `${clean}0` : clean;

  // UTF-16BE BOM (FEFF)
  if (padded.length >= 4 && padded.slice(0, 4).toUpperCase() === 'FEFF') {
    let out = '';
    for (let i = 4; i + 3 < padded.length; i += 4) {
      const codeUnit = parseInt(padded.slice(i, i + 4), 16);
      if (!Number.isNaN(codeUnit) && codeUnit !== 0) {
        out += String.fromCharCode(codeUnit);
      }
    }
    return out;
  }

  let out = '';
  for (let i = 0; i < padded.length; i += 2) {
    const byte = parseInt(padded.slice(i, i + 2), 16);
    if (!Number.isNaN(byte)) {
      out += PDF_DOC_EXTENDED[byte] ?? String.fromCharCode(byte);
    }
  }
  return out;
}

/**
 * Decodes a PDF hex string (<...>) using an optional ToUnicode CMap before UTF-16BE / Latin-1 fallback.
 */
export function decodePdfHexString(
  hex: string,
  cmap?: Map<string, string>
): string {
  const clean = hex.replace(/\s+/g, '').toUpperCase();
  if (!clean) return '';

  if (cmap && cmap.size > 0) {
    // Try 4-hex-digit (2-byte CID) mapping first, then 2-hex-digit mapping
    if (clean.length % 4 === 0) {
      let mapped = '';
      let hits = 0;
      for (let i = 0; i < clean.length; i += 4) {
        const key = clean.slice(i, i + 4);
        const val = cmap.get(key);
        if (val !== undefined) {
          mapped += val;
          hits++;
        } else {
          mapped += decodeHexToUnicode(key);
        }
      }
      if (hits > 0) return mapped;
    }
    if (clean.length % 2 === 0) {
      let mapped = '';
      let hits = 0;
      for (let i = 0; i < clean.length; i += 2) {
        const key = clean.slice(i, i + 2);
        const val = cmap.get(key);
        if (val !== undefined) {
          mapped += val;
          hits++;
        } else {
          mapped += decodeHexToUnicode(key);
        }
      }
      if (hits > 0) return mapped;
    }
  }

  return decodeHexToUnicode(clean);
}

/**
 * Parses PDF ToUnicode CMap tables (beginbfchar / beginbfrange) into a hex-key -> Unicode map.
 */
export function parseToUnicodeCMap(
  streamText: string,
  targetMap: Map<string, string>
): void {
  const bfcharRegex = /beginbfchar([\s\S]*?)endbfchar/g;
  let match: RegExpExecArray | null;
  while ((match = bfcharRegex.exec(streamText)) !== null) {
    const body = match[1];
    const pairRegex = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g;
    let pair: RegExpExecArray | null;
    while ((pair = pairRegex.exec(body)) !== null) {
      const src = pair[1].toUpperCase();
      const dstHex = pair[2];
      // Decode dstHex as big-endian UTF-16 code units
      let unicode = '';
      for (let i = 0; i + 3 < dstHex.length; i += 4) {
        const code = parseInt(dstHex.slice(i, i + 4), 16);
        if (!Number.isNaN(code)) unicode += String.fromCharCode(code);
      }
      if (!unicode && dstHex.length === 2) {
        unicode = String.fromCharCode(parseInt(dstHex, 16));
      }
      if (unicode) {
        targetMap.set(src, unicode);
      }
    }
  }

  const bfrangeRegex = /beginbfrange([\s\S]*?)endbfrange/g;
  while ((match = bfrangeRegex.exec(streamText)) !== null) {
    const body = match[1];
    const rangeRegex = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g;
    let r: RegExpExecArray | null;
    while ((r = rangeRegex.exec(body)) !== null) {
      const start = parseInt(r[1], 16);
      const end = parseInt(r[2], 16);
      const dstStart = parseInt(r[3], 16);
      const hexWidth = r[1].length;
      const limit = Math.min(end, start + 256);
      for (let code = start; code <= limit; code++) {
        const key = code.toString(16).toUpperCase().padStart(hexWidth, '0');
        const unicodeCode = dstStart + (code - start);
        targetMap.set(key, String.fromCharCode(unicodeCode));
      }
    }
  }
}

type PdfToken =
  | { kind: 'string'; value: string }
  | { kind: 'number'; value: number }
  | { kind: 'array'; items: PdfToken[] }
  | { kind: 'op'; value: string };

function tokenizeContentStream(block: string, cmap?: Map<string, string>): PdfToken[] {
  const tokens: PdfToken[] = [];
  let i = 0;
  const len = block.length;

  const parseArray = (): PdfToken => {
    const items: PdfToken[] = [];
    i++; // skip '['
    while (i < len) {
      while (i < len && /[\s\0]/.test(block[i])) i++;
      if (i >= len || block[i] === ']') {
        i++;
        break;
      }
      const nextTok = readNextToken();
      if (nextTok) items.push(nextTok);
    }
    return { kind: 'array', items };
  };

  const readNextToken = (): PdfToken | null => {
    while (i < len && /[\s\0]/.test(block[i])) i++;
    if (i >= len) return null;

    const ch = block[i];

    // Comment
    if (ch === '%') {
      while (i < len && block[i] !== '\n' && block[i] !== '\r') i++;
      return null;
    }

    // Literal string (...)
    if (ch === '(') {
      i++;
      let depth = 1;
      let raw = '';
      while (i < len && depth > 0) {
        const c = block[i];
        if (c === '\\' && i + 1 < len) {
          raw += c + block[i + 1];
          i += 2;
          continue;
        }
        if (c === '(') {
          depth++;
          raw += c;
        } else if (c === ')') {
          depth--;
          if (depth > 0) raw += c;
        } else {
          raw += c;
        }
        i++;
      }
      return { kind: 'string', value: decodePdfLiteralString(raw) };
    }

    // Hex string <...> (not dictionary <<)
    if (ch === '<') {
      if (block[i + 1] === '<') {
        i += 2;
        return { kind: 'op', value: '<<' };
      }
      i++;
      const start = i;
      while (i < len && block[i] !== '>') i++;
      const hex = block.slice(start, i);
      if (i < len && block[i] === '>') i++;
      return { kind: 'string', value: decodePdfHexString(hex, cmap) };
    }

    if (ch === '>' && block[i + 1] === '>') {
      i += 2;
      return { kind: 'op', value: '>>' };
    }

    // Array [...]
    if (ch === '[') {
      return parseArray();
    }

    if (ch === ']') {
      i++;
      return null;
    }

    // Single-character quote operators ' and "
    if (ch === "'" || ch === '"') {
      i++;
      return { kind: 'op', value: ch };
    }

    // Name token /Foo
    if (ch === '/') {
      const start = i;
      i++;
      while (i < len && !/[\s()<>[\]{}/%]/.test(block[i])) i++;
      return { kind: 'op', value: block.slice(start, i) };
    }

    // Number or operator word
    const start = i;
    while (i < len && !/[\s()<>[\]{}/%'"\0]/.test(block[i])) i++;
    const word = block.slice(start, i);
    if (!word) {
      i++;
      return null;
    }
    if (/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(word)) {
      return { kind: 'number', value: Number(word) };
    }
    return { kind: 'op', value: word };
  };

  while (i < len) {
    const tok = readNextToken();
    if (tok) tokens.push(tok);
  }

  return tokens;
}

/**
 * Extracts readable text from all BT ... ET blocks within a decoded PDF content stream.
 */
export function extractTextFromContentStream(
  streamText: string,
  cmap?: Map<string, string>
): string {
  const blocks: string[] = [];
  const btEtRegex = /\bBT\b([\s\S]*?)\bET\b/g;
  let match: RegExpExecArray | null;

  while ((match = btEtRegex.exec(streamText)) !== null) {
    const tokens = tokenizeContentStream(match[1], cmap);
    const operands: PdfToken[] = [];
    let blockOut = '';
    let lastTmY: number | null = null;

    const appendPiece = (piece: string) => {
      if (!piece) return;
      blockOut += piece;
    };

    for (const tok of tokens) {
      if (tok.kind !== 'op') {
        operands.push(tok);
        continue;
      }

      const op = tok.value;
      if (op === 'Tj') {
        const last = operands[operands.length - 1];
        if (last && last.kind === 'string') {
          appendPiece(last.value);
        }
        operands.length = 0;
      } else if (op === 'TJ') {
        const last = operands[operands.length - 1];
        if (last && last.kind === 'array') {
          let segment = '';
          for (const item of last.items) {
            if (item.kind === 'string') {
              segment += item.value;
            } else if (item.kind === 'number' && item.value < -120) {
              // PDF kerning adjustment: large negative offset advances horizontally like a word space
              if (segment.length > 0 && !segment.endsWith(' ')) {
                segment += ' ';
              }
            }
          }
          appendPiece(segment);
        }
        operands.length = 0;
      } else if (op === "'" || op === '"') {
        const last = operands[operands.length - 1];
        if (blockOut.length > 0 && !blockOut.endsWith('\n')) {
          blockOut += '\n';
        }
        if (last && last.kind === 'string') {
          appendPiece(last.value);
        }
        operands.length = 0;
      } else if (op === 'T*') {
        if (blockOut.length > 0 && !blockOut.endsWith('\n')) {
          blockOut += '\n';
        }
        operands.length = 0;
      } else if (op === 'Td' || op === 'TD') {
        const ty = operands[operands.length - 1];
        const tx = operands[operands.length - 2];
        if (ty && ty.kind === 'number' && Math.abs(ty.value) > 1) {
          if (blockOut.length > 0 && !blockOut.endsWith('\n')) {
            blockOut += Math.abs(ty.value) > 22 ? '\n\n' : '\n';
          }
        } else if (
          tx &&
          tx.kind === 'number' &&
          Math.abs(tx.value) > 1 &&
          blockOut.length > 0 &&
          !/[\s\n]$/.test(blockOut)
        ) {
          blockOut += ' ';
        }
        operands.length = 0;
      } else if (op === 'Tm') {
        // Matrix: a b c d e f (f is vertical y coordinate)
        const fTok = operands[operands.length - 1];
        if (fTok && fTok.kind === 'number') {
          if (lastTmY !== null && Math.abs(fTok.value - lastTmY) > 2) {
            if (blockOut.length > 0 && !blockOut.endsWith('\n')) {
              blockOut += Math.abs(fTok.value - lastTmY) > 22 ? '\n\n' : '\n';
            }
          } else if (
            lastTmY !== null &&
            blockOut.length > 0 &&
            !/[\s\n]$/.test(blockOut)
          ) {
            blockOut += ' ';
          }
          lastTmY = fTok.value;
        }
        operands.length = 0;
      } else {
        operands.length = 0;
      }
    }

    const cleaned = blockOut.trim();
    if (cleaned) blocks.push(cleaned);
  }

  return blocks.join('\n\n');
}

function normalizeExtractedText(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    // Collapse excess horizontal spaces on each line
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    // Collapse 3+ consecutive newlines into paragraph breaks
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function extractUtf8Fallback(bytes: Uint8Array, isPdfContainer = false): string {
  let decoded = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  if (isPdfContainer) {
    // Strip binary stream payloads inside PDF containers so image/font bytes aren't mistaken for prose
    decoded = decoded.replace(/stream\r?\n[\s\S]*?endstream/g, '\n');
  }
  // Strip obvious PDF structure keywords & binary garbage while keeping clean prose runs
  const lines = decoded
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => {
      if (l.length < 4) return false;
      if (
        /^(?:%PDF-|%%EOF|xref|trailer|startxref|\d+\s+\d+\s+obj|endobj|stream|endstream|<<|>>|\/[A-Za-z0-9]+)/.test(
          l
        )
      ) {
        return false;
      }
      // Require mostly printable characters
      let printable = 0;
      for (let i = 0; i < l.length; i++) {
        const code = l.charCodeAt(i);
        if (code >= 0x20 && code !== 0x7f && code !== 0xfffd) {
          printable++;
        }
      }
      return printable / l.length >= 0.85;
    });

  return normalizeExtractedText(lines.join('\n'));
}

/**
 * Extracts text from a PDF file buffer completely client-side with zero external dependencies.
 */
export async function extractTextFromPdf(
  input: ArrayBuffer | Uint8Array
): Promise<PdfExtractionResult> {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes.byteLength === 0) {
    return {
      text: '',
      pageCount: 0,
      streamsParsed: 0,
      flateStreamsInflated: 0,
      usedFallback: false,
      encrypted: false,
      warning: 'Empty PDF buffer.',
    };
  }

  const rawLatin1 = bytesToLatin1(bytes);
  const isPdfHeader = rawLatin1.slice(0, 1024).includes('%PDF-');

  if (!isPdfHeader) {
    const fallbackText = extractUtf8Fallback(bytes);
    return {
      text: fallbackText,
      pageCount: fallbackText ? 1 : 0,
      streamsParsed: 0,
      flateStreamsInflated: 0,
      usedFallback: true,
      encrypted: false,
      warning: 'Input lacked a standard %PDF- header; applied UTF-8 text fallback.',
    };
  }

  const encrypted = /\/Encrypt\b/.test(rawLatin1);
  if (encrypted) {
    return {
      text: '',
      pageCount: 0,
      streamsParsed: 0,
      flateStreamsInflated: 0,
      usedFallback: false,
      encrypted: true,
      warning:
        'This PDF appears to be password-protected or encrypted (/Encrypt dictionary detected). Decrypt the file before ingestion.',
    };
  }

  const pageMatches = rawLatin1.match(/\/Type\s*\/Page\b(?!s)/g);
  const pageCount = pageMatches ? pageMatches.length : 1;

  // Locate all stream ... endstream blocks
  const streamRegex = /stream\r?\n([\s\S]*?)endstream/g;
  const decodedStreams: string[] = [];
  const cmap = new Map<string, string>();

  let streamsParsed = 0;
  let flateStreamsInflated = 0;
  let match: RegExpExecArray | null;

  while ((match = streamRegex.exec(rawLatin1)) !== null) {
    const streamStartInFull =
      match.index + match[0].indexOf(match[1]);
    const streamEndInFull = streamStartInFull + match[1].length;

    // Isolate ONLY the immediately preceding object dictionary (after last endobj/endstream)
    const lookbackStart = Math.max(0, match.index - 1024);
    const lookbackChunk = rawLatin1.slice(lookbackStart, match.index);
    const lastEndObj = lookbackChunk.lastIndexOf('endobj');
    const lastEndStream = lookbackChunk.lastIndexOf('endstream');
    const objBoundary = Math.max(lastEndObj, lastEndStream);
    const dictWindow =
      objBoundary >= 0 ? lookbackChunk.slice(objBoundary) : lookbackChunk;

    // Skip binary raster image XObjects
    if (/\/Subtype\s*\/Image\b/.test(dictWindow)) {
      continue;
    }

    const isFlate = /\/FlateDecode\b/.test(dictWindow);
    const hasUnsupportedFilter =
      /\/(?:DCTDecode|JPXDecode|JBIG2Decode|CCITTFaxDecode|LZWDecode)\b/.test(
        dictWindow
      );
    if (hasUnsupportedFilter) {
      continue;
    }

    streamsParsed++;
    let streamText = '';

    if (isFlate) {
      const compressedSlice = bytes.subarray(streamStartInFull, streamEndInFull);
      const inflated = await inflateFlateStream(compressedSlice);
      if (inflated) {
        flateStreamsInflated++;
        streamText = bytesToLatin1(inflated);
      }
    } else {
      streamText = match[1];
    }

    if (!streamText) continue;

    if (
      streamText.includes('beginbfchar') ||
      streamText.includes('beginbfrange')
    ) {
      parseToUnicodeCMap(streamText, cmap);
    }

    if (streamText.includes('BT') && streamText.includes('ET')) {
      decodedStreams.push(streamText);
    }
  }

  // Extract text from all content streams using any accumulated ToUnicode CMap
  const extractedParts: string[] = [];
  for (const s of decodedStreams) {
    const text = extractTextFromContentStream(s, cmap.size > 0 ? cmap : undefined);
    if (text) extractedParts.push(text);
  }

  const combined = normalizeExtractedText(extractedParts.join('\n\n'));
  if (combined.length > 0) {
    return {
      text: combined,
      pageCount,
      streamsParsed,
      flateStreamsInflated,
      usedFallback: false,
      encrypted: false,
    };
  }

  // Graceful UTF-8 fallback if no BT...ET streams yielded text
  const fallbackText = extractUtf8Fallback(bytes, true);
  return {
    text: fallbackText,
    pageCount,
    streamsParsed,
    flateStreamsInflated,
    usedFallback: fallbackText.length > 0,
    encrypted: false,
    warning:
      fallbackText.length === 0
        ? 'No extractable PDF text streams were found (this document may contain scanned images requiring OCR).'
        : 'Extracted text using UTF-8 stream fallback.',
  };
}
