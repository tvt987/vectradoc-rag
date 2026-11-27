import type {
  AnswerSegment,
  ByokProvider,
  CitationRef,
  RetrievedChunk,
  SynthesizedAnswer,
} from '../types/rag';
import { auditClaimsAgainstSources } from './citationSynthesisEngine';
import { scanAndRedactPii, scanPromptInjection } from './piiGuardEngine';
import { lightStem, splitIntoSentenceSpans, tokenize } from './tokenizer';

export const DEFAULT_BYOK_MODELS: Record<ByokProvider, string> = {
  gemini: 'gemini-2.0-flash',
  openai: 'gpt-4o-mini',
};

export interface BuiltGroundedPrompt {
  systemPrompt: string;
  userPrompt: string;
  citations: CitationRef[];
  redactedCount: number;
}

/**
 * Constructs a strict citation-enforced prompt from retrieved top-K chunks,
 * optionally applying PII redaction before chunks ever leave the browser.
 */
export function buildGroundedByokPrompt(
  query: string,
  retrievedChunks: RetrievedChunk[],
  enablePiiGuard: boolean
): BuiltGroundedPrompt {
  const top = retrievedChunks.slice(0, 5);
  let redactedCount = 0;
  const citations: CitationRef[] = [];

  const contextBlocks = top.map((item, idx) => {
    const cNum = idx + 1;
    let chunkText = item.chunk.text;
    if (enablePiiGuard) {
      const scan = scanAndRedactPii(chunkText);
      if (scan.findings.length > 0) {
        chunkText = scan.redactedText;
        redactedCount += scan.findings.length;
      }
    }

    const firstSentence =
      splitIntoSentenceSpans(item.chunk.text, item.chunk.startOffset).find(
        (s) => !/^#{1,4}\s+/.test(s.text) && s.wordCount >= 5
      ) ?? {
        text: item.chunk.text.slice(0, 220),
        startOffset: item.chunk.startOffset,
        endOffset: Math.min(item.chunk.endOffset, item.chunk.startOffset + 220),
      };

    const quote = enablePiiGuard
      ? scanAndRedactPii(firstSentence.text).redactedText
      : firstSentence.text;

    citations.push({
      citationNumber: cNum,
      chunkId: item.chunk.id,
      docId: item.chunk.docId,
      docTitle: item.chunk.docTitle,
      docCode: item.chunk.docCode,
      heading: item.chunk.heading,
      startOffset: item.chunk.startOffset,
      endOffset: item.chunk.endOffset,
      sentenceStartOffset: firstSentence.startOffset,
      sentenceEndOffset: firstSentence.endOffset,
      quote,
      bm25Score: item.bm25Score,
      cosineScore: item.cosineScore,
      rrfScore: item.rrfScore,
      finalScore: item.finalScore,
    });

    return `[${cNum}] (${item.chunk.docCode} — ${item.chunk.heading})\n${chunkText}`;
  });

  const systemPrompt = [
    'You are VectraDoc AI, an enterprise research synthesis assistant.',
    'Answer ONLY using the numbered source passages provided below.',
    'Attach exact inline bracket citations like [1] or [2] at the end of every factual sentence.',
    'Preserve numbers, SLAs, and dates verbatim from the sources. Never invent figures.',
    'If the sources lack sufficient evidence, abstain clearly.',
  ].join(' ');

  const userPrompt = `QUESTION:\n${query}\n\nSOURCE PASSAGES:\n${contextBlocks.join('\n\n')}\n\nProvide a concise 2-4 sentence grounded answer with inline [n] citations.`;

  return { systemPrompt, userPrompt, citations, redactedCount };
}

/**
 * Parses a single OpenAI SSE `data:` line and returns any streamed delta token.
 */
export function parseOpenAiSseLine(line: string): string | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith('data:')) return null;
  const payload = trimmed.slice(5).trim();
  if (!payload || payload === '[DONE]') return null;
  try {
    const parsed = JSON.parse(payload) as {
      choices?: Array<{ delta?: { content?: string } }>;
    };
    return parsed.choices?.[0]?.delta?.content ?? null;
  } catch {
    return null;
  }
}

/**
 * Parses a single Gemini `streamGenerateContent?alt=sse` `data:` line and returns text delta.
 */
export function parseGeminiSseLine(line: string): string | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith('data:')) return null;
  const payload = trimmed.slice(5).trim();
  if (!payload) return null;
  try {
    const parsed = JSON.parse(payload) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };
    const parts = parsed.candidates?.[0]?.content?.parts;
    if (!parts || parts.length === 0) return null;
    return parts.map((p) => p.text ?? '').join('') || null;
  } catch {
    return null;
  }
}

/**
 * Parses a finished BYOK LLM response into citation-linked AnswerSegments and runs
 * the exact same deterministic Faithfulness & Numeric Entailment Audit on it.
 */
export function finalizeByokAnswer(
  query: string,
  rawAnswerText: string,
  retrievedChunks: RetrievedChunk[],
  candidateCitations: CitationRef[],
  options: {
    enablePiiGuard: boolean;
    latencyMs: number;
    preRedactedCount: number;
  }
): SynthesizedAnswer {
  const injectionReport = scanPromptInjection(query);
  let cleanedText = rawAnswerText.trim();
  let piiRedactedCount = options.preRedactedCount;

  if (options.enablePiiGuard && cleanedText) {
    const outScan = scanAndRedactPii(cleanedText);
    if (outScan.findings.length > 0) {
      cleanedText = outScan.redactedText;
      piiRedactedCount += outScan.findings.length;
    }
  }

  const maxCiteNum = candidateCitations.length;
  const sentenceSpans = splitIntoSentenceSpans(cleanedText, 0);
  const usedCitationNums = new Set<number>();

  const segments: AnswerSegment[] = sentenceSpans
    .filter((s) => s.text.trim().length > 0)
    .map((span) => {
      const citeNums: number[] = [];
      const citeRegex = /\[(\d+)\]/g;
      let m: RegExpExecArray | null;
      while ((m = citeRegex.exec(span.text)) !== null) {
        const num = Number(m[1]);
        if (num >= 1 && num <= maxCiteNum && !citeNums.includes(num)) {
          citeNums.push(num);
          usedCitationNums.add(num);
        }
      }
      const textWithoutBrackets = span.text
        .replace(/\s*\[\d+\]/g, '')
        .replace(/\s{2,}/g, ' ')
        .trim();

      return {
        text: textWithoutBrackets || span.text,
        citationNumbers: citeNums,
        supported: true,
      };
    });

  // Retain citations that were referenced (or top 1 if none explicitly numbered)
  const activeCitations =
    usedCitationNums.size > 0
      ? candidateCitations.filter((c) => usedCitationNums.has(c.citationNumber))
      : candidateCitations.slice(0, 1);

  const sourceChunksById = new Map<string, RetrievedChunk>();
  for (const r of retrievedChunks) {
    sourceChunksById.set(
      r.chunk.id,
      options.enablePiiGuard
        ? {
            ...r,
            chunk: {
              ...r.chunk,
              text: scanAndRedactPii(r.chunk.text).redactedText,
            },
          }
        : r
    );
  }

  const queryTerms = Array.from(
    new Set(
      tokenize(query, { removeStopwords: true, foldDiacritics: true }).map(
        lightStem
      )
    )
  );

  const audit = auditClaimsAgainstSources(
    segments,
    candidateCitations,
    sourceChunksById,
    queryTerms
  );

  const auditedSegments = segments.map((seg, i) => ({
    ...seg,
    supported: audit.claims[i]?.supported ?? false,
  }));

  return {
    query,
    segments: auditedSegments,
    plainText: cleanedText,
    citations: activeCitations,
    audit,
    latencyMs: Number(options.latencyMs.toFixed(2)),
    piiRedactedCount,
    injectionBlocked: false,
    injectionReport,
  };
}

export interface StreamByokParams {
  provider: ByokProvider;
  apiKey: string;
  model: string;
  query: string;
  retrievedChunks: RetrievedChunk[];
  enablePiiGuard: boolean;
  signal?: AbortSignal;
  onToken: (accumulatedText: string) => void;
}

/**
 * Streams a grounded answer directly from Gemini or OpenAI using the ephemeral session API key.
 */
export async function streamByokGroundedAnswer(
  params: StreamByokParams
): Promise<SynthesizedAnswer> {
  const start = performance.now();
  const key = params.apiKey.trim();
  if (!key) {
    throw new Error('Missing BYOK API key in session memory.');
  }

  const built = buildGroundedByokPrompt(
    params.query,
    params.retrievedChunks,
    params.enablePiiGuard
  );

  let response: Response;
  if (params.provider === 'gemini') {
    const model = params.model.trim() || DEFAULT_BYOK_MODELS.gemini;
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:streamGenerateContent?alt=sse`;
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': key,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: built.systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: built.userPrompt }] }],
        generationConfig: {
          temperature: 0.15,
          maxOutputTokens: 512,
        },
      }),
      signal: params.signal,
    });
  } else {
    const model = params.model.trim() || DEFAULT_BYOK_MODELS.openai;
    response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model,
        stream: true,
        temperature: 0.15,
        max_tokens: 512,
        messages: [
          { role: 'system', content: built.systemPrompt },
          { role: 'user', content: built.userPrompt },
        ],
      }),
      signal: params.signal,
    });
  }

  if (!response.ok) {
    let errDetail = `HTTP ${response.status}`;
    try {
      const body = await response.text();
      if (body) errDetail += ` — ${body.slice(0, 180)}`;
    } catch {
      // ignore body read error
    }
    throw new Error(`${params.provider.toUpperCase()} API error: ${errDetail}`);
  }

  if (!response.body) {
    throw new Error('Streaming response body was unavailable.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let accumulated = '';

  const parseLine =
    params.provider === 'gemini' ? parseGeminiSseLine : parseOpenAiSseLine;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      const delta = parseLine(line);
      if (delta) {
        accumulated += delta;
        params.onToken(accumulated);
      }
    }
  }

  if (buffer.trim()) {
    const delta = parseLine(buffer);
    if (delta) {
      accumulated += delta;
      params.onToken(accumulated);
    }
  }

  const latencyMs = performance.now() - start;
  return finalizeByokAnswer(
    params.query,
    accumulated,
    params.retrievedChunks,
    built.citations,
    {
      enablePiiGuard: params.enablePiiGuard,
      latencyMs,
      preRedactedCount: built.redactedCount,
    }
  );
}
