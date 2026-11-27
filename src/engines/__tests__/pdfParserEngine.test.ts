import { describe, expect, it } from 'vitest';
import {
  decodePdfHexString,
  decodePdfLiteralString,
  extractTextFromContentStream,
  extractTextFromPdf,
  parseToUnicodeCMap,
} from '../pdfParserEngine';

async function compressDeflateWeb(raw: Uint8Array): Promise<Uint8Array> {
  const cs = new CompressionStream('deflate');
  const writer = cs.writable.getWriter();
  const copy = new Uint8Array(raw.byteLength);
  copy.set(raw);
  const writePromise = writer.write(copy).then(() => writer.close());

  const reader = cs.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      total += value.byteLength;
    }
  }
  await writePromise;

  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

/**
 * Helper that constructs a valid minimal PDF binary containing one or more content streams
 * (either uncompressed or real zlib FlateDecode compressed) plus optional CMap streams.
 */
async function buildSyntheticPdf(
  contentStreams: Array<{ data: string; compress?: boolean; dictExtra?: string }>,
  options?: { encrypted?: boolean; pageCount?: number }
): Promise<Uint8Array> {
  const parts: Uint8Array[] = [];
  const enc = new TextEncoder();
  const pushStr = (s: string) => parts.push(enc.encode(s));

  pushStr('%PDF-1.7\n');
  const pageCount = options?.pageCount ?? Math.max(1, contentStreams.length);
  for (let p = 0; p < pageCount; p++) {
    pushStr(
      `${p + 1} 0 obj\n<< /Type /Page /Parent 100 0 R /Contents ${p + 20} 0 R >>\nendobj\n`
    );
  }

  if (options?.encrypted) {
    pushStr('99 0 obj\n<< /Filter /Standard /V 2 /R 3 /Encrypt 99 0 R >>\nendobj\n');
  }

  for (let idx = 0; idx < contentStreams.length; idx++) {
    const entry = contentStreams[idx];
    const objId = idx + 20;
    const rawBytes = enc.encode(entry.data);
    const streamBytes = entry.compress
      ? await compressDeflateWeb(rawBytes)
      : rawBytes;
    const filter = entry.compress ? '/Filter /FlateDecode ' : '';
    const extra = entry.dictExtra ? `${entry.dictExtra} ` : '';
    pushStr(
      `${objId} 0 obj\n<< ${filter}${extra}/Length ${streamBytes.byteLength} >>\nstream\n`
    );
    parts.push(streamBytes);
    pushStr('\nendstream\nendobj\n');
  }

  pushStr('%%EOF\n');

  const total = parts.reduce((sum, p) => sum + p.byteLength, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.byteLength;
  }
  return out;
}

describe('pdfParserEngine', () => {
  it('extracts text from uncompressed BT...ET Tj streams across multiple pages', async () => {
    const pdf = await buildSyntheticPdf([
      {
        data: 'BT /F1 12 Tf 72 720 Td (Con Cung 700-Store .NET 8 RFC) Tj 0 -18 Td (p99 latency dropped from 800ms to 45ms.) Tj ET',
      },
      {
        data: 'BT /F1 12 Tf 72 720 Td (Redis Lua lock NX PX 15000 prevents double-spending.) Tj ET',
      },
    ]);

    const res = await extractTextFromPdf(pdf);
    expect(res.encrypted).toBe(false);
    expect(res.usedFallback).toBe(false);
    expect(res.pageCount).toBe(2);
    expect(res.streamsParsed).toBe(2);
    expect(res.text).toContain('Con Cung 700-Store .NET 8 RFC');
    expect(res.text).toContain('p99 latency dropped from 800ms to 45ms.');
    expect(res.text).toContain('Redis Lua lock NX PX 15000 prevents double-spending.');
  });

  it('decompresses real zlib FlateDecode PDF streams via DecompressionStream', async () => {
    const streamData =
      'BT /F1 11 Tf 50 700 Td (Vietnam Decree 13/2023/ND-CP mandates 72-hour breach reporting to Department A05.) Tj ET';
    const pdf = await buildSyntheticPdf([{ data: streamData, compress: true }]);

    const res = await extractTextFromPdf(pdf);
    expect(res.flateStreamsInflated).toBe(1);
    expect(res.usedFallback).toBe(false);
    expect(res.text).toContain('Vietnam Decree 13/2023/ND-CP');
    expect(res.text).toContain('72-hour breach reporting to Department A05.');
  });

  it('parses TJ kerning arrays and inserts word spaces only on large negative offsets', () => {
    const stream =
      'BT /F1 12 Tf [(Vectra) -10 (Doc) -260 (Enterprise) -220 (Hybrid) -15 (RAG)] TJ ET';
    const extracted = extractTextFromContentStream(stream);
    expect(extracted).toBe('VectraDoc Enterprise HybridRAG');
  });

  it('decodes PDF literal string escapes, nested parentheses, and octal codes', () => {
    const decoded = decodePdfLiteralString(
      'Rule \\(40\\): 48.2%\\nEscaped \\\\ slash and octal \\050ok\\051'
    );
    expect(decoded).toBe('Rule (40): 48.2%\nEscaped \\ slash and octal (ok)');
  });

  it('decodes ASCII and UTF-16BE BOM hex strings accurately', () => {
    // ASCII hex: "SOC 2"
    expect(decodePdfHexString('534F432032')).toBe('SOC 2');
    // UTF-16BE with FEFF BOM: "A05"
    expect(decodePdfHexString('FEFF004100300035')).toBe('A05');
  });

  it('applies ToUnicode CMap beginbfchar and beginbfrange mappings when decoding hex streams', async () => {
    const cmapStream = `
      /CIDInit /ProcSet findresource begin
      2 beginbfchar
      <0001> <0052>
      <0002> <0041>
      endbfchar
      1 beginbfrange
      <0003> <0004> <0047>
      endbfrange
      end
    `;
    const map = new Map<string, string>();
    parseToUnicodeCMap(cmapStream, map);
    expect(map.get('0001')).toBe('R');
    expect(map.get('0002')).toBe('A');
    expect(map.get('0003')).toBe('G');
    expect(map.get('0004')).toBe('H');

    const pdf = await buildSyntheticPdf([
      { data: cmapStream, compress: true },
      { data: 'BT /F1 12 Tf <000100020003> Tj ET', compress: true },
    ]);
    const res = await extractTextFromPdf(pdf);
    expect(res.text).toContain('RAG');
  });

  it('handles Tm matrix vertical moves and quote operators for clean line separation', () => {
    const stream = `
      BT
      1 0 0 1 72 720 Tm (Heading Line) Tj
      1 0 0 1 72 680 Tm (Body paragraph sentence one.) Tj
      (Second line via quote operator.) '
      T* (Third line via T-star.) Tj
      ET
    `;
    const extracted = extractTextFromContentStream(stream);
    expect(extracted).toContain('Heading Line');
    expect(extracted).toContain('Body paragraph sentence one.');
    expect(extracted).toContain('Second line via quote operator.');
    expect(extracted).toContain('Third line via T-star.');
    expect(extracted.split('\n').length).toBeGreaterThanOrEqual(3);
  });

  it('skips raster image XObjects while still parsing text streams in the same PDF', async () => {
    const pdf = await buildSyntheticPdf([
      { data: 'BINARY_IMAGE_BYTES_BT_FAKE_ET', dictExtra: '/Subtype /Image' },
      { data: 'BT (Valid Architectural Spec Text) Tj ET', compress: true },
    ]);

    const res = await extractTextFromPdf(pdf);
    expect(res.text).toBe('Valid Architectural Spec Text');
    expect(res.text).not.toContain('BINARY_IMAGE_BYTES');
  });

  it('detects encrypted PDFs cleanly and returns an actionable warning', async () => {
    const pdf = await buildSyntheticPdf([{ data: 'BT (Secret) Tj ET' }], {
      encrypted: true,
    });
    const res = await extractTextFromPdf(pdf);
    expect(res.encrypted).toBe(true);
    expect(res.text).toBe('');
    expect(res.warning).toMatch(/encrypted/i);
  });

  it('returns scanned/image-only warning when valid PDF has no extractable text streams', async () => {
    const pdf = await buildSyntheticPdf([
      { data: 'raw-image-payload', dictExtra: '/Subtype /Image' },
    ]);
    const res = await extractTextFromPdf(pdf);
    expect(res.encrypted).toBe(false);
    expect(res.text).toBe('');
    expect(res.warning).toMatch(/scanned images|no extractable/i);
  });

  it('gracefully applies UTF-8 fallback when input lacks a %PDF- header', async () => {
    const plain = new TextEncoder().encode(
      'Enterprise Architecture Specification\nZero-leak PII redaction guard.'
    );
    const res = await extractTextFromPdf(plain);
    expect(res.usedFallback).toBe(true);
    expect(res.text).toContain('Enterprise Architecture Specification');
    expect(res.text).toContain('Zero-leak PII redaction guard.');
  });

  it('handles empty buffers safely without throwing', async () => {
    const res = await extractTextFromPdf(new Uint8Array(0));
    expect(res.text).toBe('');
    expect(res.pageCount).toBe(0);
    expect(res.warning).toBeDefined();
  });
});
