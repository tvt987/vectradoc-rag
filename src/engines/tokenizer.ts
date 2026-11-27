const ENGLISH_STOPWORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'been', 'being', 'by', 'can',
  'could', 'did', 'do', 'does', 'for', 'from', 'had', 'has', 'have', 'he',
  'her', 'here', 'hers', 'him', 'his', 'how', 'i', 'if', 'in', 'into', 'is',
  'it', 'its', 'just', 'may', 'me', 'might', 'more', 'most', 'my', 'no', 'nor',
  'not', 'of', 'on', 'or', 'our', 'ours', 'out', 'over', 'she', 'should', 'so',
  'some', 'such', 'than', 'that', 'the', 'their', 'theirs', 'them', 'then',
  'there', 'these', 'they', 'this', 'those', 'through', 'to', 'too', 'under',
  'up', 'us', 'very', 'was', 'we', 'were', 'what', 'when', 'where', 'which',
  'who', 'whom', 'why', 'will', 'with', 'would', 'you', 'your', 'yours',
  'about', 'above', 'after', 'again', 'against', 'all', 'am', 'any', 'because',
  'before', 'below', 'between', 'both', 'but', 'during', 'each', 'few', 'further',
  'having', 'himself', 'herself', 'itself', 'own', 'same', 'until', 'while',
  'does', 'doing', 'done', 'also', 'used', 'using', 'use', 'within', 'per'
]);

const VIETNAMESE_STOPWORDS = new Set([
  'va', 'cua', 'la', 'cho', 'cac', 'nhung', 'duoc', 'trong', 'mot', 'co', 'khong',
  'voi', 've', 'theo', 'tu', 'den', 'tai', 'nhu', 'khi', 'neu', 'thi', 'ma', 'de',
  'nay', 'do', 'day', 'kia', 'bao', 'nhieu', 'nao', 'sao', 'gi', 'ai', 'o', 'tren',
  'duoi', 'sau', 'truoc', 'giua', 'cung', 'da', 'dang', 'se', 'bi', 'boi', 'hoac',
  'hay', 'nhung', 'tuy', 'vi', 'nen', 'rat', 'qua', 'hon', 'nhat', 'moi', 'moi',
  'cung', 'chi', 'phai', 'can', 'nen', 'van', 'con', 'viec', 'nguoi', 'su'
]);

export interface TokenizeOptions {
  removeStopwords?: boolean;
  foldDiacritics?: boolean;
  minLength?: number;
}

/**
 * Strips Vietnamese and Latin combining diacritics into plain ASCII lowercase equivalents.
 * Explicitly maps đ / Đ to d.
 */
export function stripDiacritics(input: string): string {
  return input
    .replace(/[đĐ]/g, (m) => (m === 'Đ' ? 'D' : 'd'))
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/**
 * Tokenizes English and Vietnamese text while preserving domain identifiers
 * such as "10-k", "soc2", "p99", "a05", "cc6", "net8", "13/2023/nd-cp", "72-hour", and numeric values.
 */
export function tokenize(input: string, options: TokenizeOptions = {}): string[] {
  const {
    removeStopwords = true,
    foldDiacritics = true,
    minLength = 2,
  } = options;

  if (!input || !input.trim()) return [];

  const normalized = (foldDiacritics ? stripDiacritics(input) : input)
    .toLowerCase()
    // Normalize ".NET" -> "dotnet" so leading dots aren't lost
    .replace(/\.net\b/g, ' dotnet ')
    // Remove thousand commas inside numbers (e.g. 5,000 -> 5000)
    .replace(/(\d),(\d{3})\b/g, '$1$2');

  const rawMatches = normalized.match(/[\p{L}\p{N}]+(?:[-/][\p{L}\p{N}]+)*/gu) ?? [];
  const tokens: string[] = [];

  for (const raw of rawMatches) {
    // Emit whole compound token if hyphenated/slashed AND also emit useful sub-parts
    const parts = raw.includes('-') || raw.includes('/')
      ? [raw, ...raw.split(/[-/]+/)]
      : [raw];

    for (const part of parts) {
      if (part.length < minLength && !/^\d+$/.test(part)) continue;
      if (removeStopwords && (ENGLISH_STOPWORDS.has(part) || VIETNAMESE_STOPWORDS.has(part))) {
        continue;
      }
      tokens.push(part);
    }
  }

  return tokens;
}

/**
 * Lightweight deterministic English suffix stemmer to bridge morphological variants
 * (e.g., encryption/encrypt, redemptions/redemption, notifications/notification).
 */
export function lightStem(token: string): string {
  if (token.length <= 4 || /^\d/.test(token)) return token;
  if (token.endsWith('ations') && token.length > 8) return token.slice(0, -6) + 'ate';
  if (token.endsWith('ation') && token.length > 7) return token.slice(0, -5) + 'ate';
  if (token.endsWith('tion') && token.length > 6) return token.slice(0, -4) + 't';
  if (token.endsWith('ment') && token.length > 7) return token.slice(0, -4);
  if (token.endsWith('ing') && token.length > 6) return token.slice(0, -3);
  if (token.endsWith('ies') && token.length > 5) return token.slice(0, -3) + 'y';
  if (token.endsWith('ied') && token.length > 5) return token.slice(0, -3) + 'y';
  if (token.endsWith('ed') && token.length > 5) return token.slice(0, -2);
  if (token.endsWith('es') && token.length > 5) return token.slice(0, -2);
  if (token.endsWith('s') && !token.endsWith('ss') && token.length > 4) return token.slice(0, -1);
  return token;
}

/**
 * Generates word bigrams for multi-word phrase vectorization.
 */
export function generateWordBigrams(tokens: string[]): string[] {
  const bigrams: string[] = [];
  for (let i = 0; i < tokens.length - 1; i++) {
    bigrams.push(`${tokens[i]}_${tokens[i + 1]}`);
  }
  return bigrams;
}

/**
 * Generates character n-grams for dense-proxy semantic & morphological similarity.
 */
export function generateCharNGrams(tokens: string[], n = 3): string[] {
  const ngrams: string[] = [];
  for (const token of tokens) {
    if (token.length < 4 || /^\d+$/.test(token)) continue;
    const padded = `<${token}>`;
    for (let i = 0; i <= padded.length - n; i++) {
      ngrams.push(`c:${padded.slice(i, i + n)}`);
    }
  }
  return ngrams;
}

/**
 * Splits a document text into exact-offset sentences so every extracted sentence
 * retains exact [startOffset, endOffset] indices into the source document.
 */
export interface SentenceSpan {
  text: string;
  startOffset: number;
  endOffset: number;
  wordCount: number;
}

export function splitIntoSentenceSpans(text: string, baseOffset = 0): SentenceSpan[] {
  if (!text) return [];
  const spans: SentenceSpan[] = [];

  // Split by blank lines / headings first, then sentence terminators inside lines
  const lineRegex = /[^\n]+/g;
  let lineMatch: RegExpExecArray | null;

  while ((lineMatch = lineRegex.exec(text)) !== null) {
    const rawLine = lineMatch[0];
    const lineStart = lineMatch.index;
    const trimmedLine = rawLine.trim();
    if (!trimmedLine) continue;

    // Keep markdown headings or bullet lines intact if short, otherwise split sentences
    if (/^#{1,4}\s+/.test(trimmedLine)) {
      const leadSpaces = rawLine.indexOf(trimmedLine);
      const sStart = baseOffset + lineStart + leadSpaces;
      const sEnd = sStart + trimmedLine.length;
      spans.push({
        text: trimmedLine,
        startOffset: sStart,
        endOffset: sEnd,
        wordCount: countWords(trimmedLine),
      });
      continue;
    }

    // Sentence boundary matcher: ., !, ? followed by whitespace + uppercase/digit/quote or end of line
    // Avoids splitting decimals (81.4%, 4.2, $148.6M) or abbreviations (e.g., i.e., vs., Dr., Sec., No., Art.)
    let cursor = 0;
    const len = rawLine.length;

    while (cursor < len) {
      while (cursor < len && /\s/.test(rawLine[cursor])) cursor++;
      if (cursor >= len) break;

      let end = cursor;
      while (end < len) {
        const ch = rawLine[end];
        if (ch === '.' || ch === '!' || ch === '?') {
          const prevChar = end > 0 ? rawLine[end - 1] : '';
          const nextChar = end + 1 < len ? rawLine[end + 1] : '';
          const nextNextChar = end + 2 < len ? rawLine[end + 2] : '';

          // Skip decimal numbers like 34.2 or 9.0
          if (ch === '.' && /\d/.test(prevChar) && /\d/.test(nextChar)) {
            end++;
            continue;
          }

          // Check common abbreviations right before '.'
          const prefix = rawLine.slice(Math.max(0, end - 6), end + 1).toLowerCase();
          const isAbbrev =
            ch === '.' &&
            /(?:^|[\s(])(?:e\.g\.|i\.e\.|vs\.|dr\.|mr\.|ms\.|inc\.|corp\.|sec\.|art\.|no\.|etc\.|u\.s\.)$/.test(
              prefix
            );
          if (isAbbrev) {
            end++;
            continue;
          }

          // End of line or followed by space + likely sentence starter
          if (
            end + 1 >= len ||
            (/\s/.test(nextChar) &&
              (nextNextChar === '' ||
                /[\p{Lu}\d"'(\[]/u.test(nextNextChar)))
          ) {
            end++;
            break;
          }
        }
        end++;
      }

      const sliceRaw = rawLine.slice(cursor, end);
      const trimmed = sliceRaw.trim();
      if (trimmed.length > 0) {
        const innerLead = sliceRaw.indexOf(trimmed);
        const sStart = baseOffset + lineStart + cursor + innerLead;
        const sEnd = sStart + trimmed.length;
        spans.push({
          text: trimmed,
          startOffset: sStart,
          endOffset: sEnd,
          wordCount: countWords(trimmed),
        });
      }
      cursor = end;
    }
  }

  return spans;
}

export function countWords(text: string): number {
  const matches = text.trim().match(/\S+/g);
  return matches ? matches.length : 0;
}
