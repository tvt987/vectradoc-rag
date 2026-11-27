import React, { useRef, useState } from 'react';
import { countWords } from '../engines/tokenizer';
import type { Translations } from '../i18n/translations';
import type {
  ChunkingConfig,
  ChunkingStrategy,
  CorpusDocument,
  DocumentChunk,
} from '../types/rag';
import {
  BookOpenIcon,
  DocumentIcon,
  PlusDocIcon,
  SlidersIcon,
  TrashIcon,
  UploadIcon,
} from './Icons';

interface LeftCorpusPaneProps {
  t: Translations;
  documents: CorpusDocument[];
  chunks: DocumentChunk[];
  chunkingConfig: ChunkingConfig;
  indexLatencyMs: number;
  corpusPiiTotal: number;
  selectedReaderDocId: string | null;
  onToggleDocument: (docId: string) => void;
  onDeleteDocument: (docId: string) => void;
  onSelectReadDocument: (docId: string) => void;
  onUploadDocument: (doc: CorpusDocument) => void;
  onOpenPasteModal: () => void;
  onChunkingChange: (next: ChunkingConfig) => void;
}

const CATEGORY_LABELS: Record<CorpusDocument['category'], string> = {
  architecture: 'RFC',
  compliance: 'PDPD',
  security: 'SOC2',
  finance: '10-K',
  custom: 'USER',
};

function formatUploadedContent(filename: string, rawText: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.json')) {
    try {
      const parsed = JSON.parse(rawText);
      if (Array.isArray(parsed)) {
        return parsed
          .map((item, idx) => `## Record ${idx + 1}\n${JSON.stringify(item, null, 2)}`)
          .join('\n\n');
      }
      return `# ${filename}\n\n${JSON.stringify(parsed, null, 2)}`;
    } catch {
      return rawText;
    }
  }
  if (lower.endsWith('.csv')) {
    const lines = rawText.split(/\r?\n/).filter((l) => l.trim());
    if (lines.length <= 1) return rawText;
    const headers = lines[0].split(',').map((h) => h.trim().replace(/^"|"$/g, ''));
    const body = lines.slice(1).map((line, i) => {
      const cols = line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
      const pairs = headers
        .map((h, idx) => `${h}: ${cols[idx] ?? ''}`)
        .join('. ');
      return `Row ${i + 1}: ${pairs}.`;
    });
    return `# ${filename}\n\n## Tabular Dataset\n${body.join('\n\n')}`;
  }
  return rawText;
}

export const LeftCorpusPane: React.FC<LeftCorpusPaneProps> = ({
  t,
  documents,
  chunks,
  chunkingConfig,
  indexLatencyMs,
  corpusPiiTotal,
  selectedReaderDocId,
  onToggleDocument,
  onDeleteDocument,
  onSelectReadDocument,
  onUploadDocument,
  onOpenPasteModal,
  onChunkingChange,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [uploadNoticeTone, setUploadNoticeTone] = useState<'error' | 'info'>(
    'error'
  );
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const chunkCountByDoc = new Map<string, number>();
  let totalChunkWords = 0;
  for (const c of chunks) {
    chunkCountByDoc.set(c.docId, (chunkCountByDoc.get(c.docId) ?? 0) + 1);
    totalChunkWords += c.wordCount;
  }
  const avgWords =
    chunks.length > 0 ? Math.round(totalChunkWords / chunks.length) : 0;

  const ingestFileObject = async (file: File) => {
    const validExt = /\.(pdf|txt|md|json|csv)$/i.test(file.name);
    if (!validExt) {
      setUploadNoticeTone('error');
      setUploadNotice(t.uploadErrorFormat);
      return;
    }

    let formatted = '';
    let authorLabel = 'Local File Upload';

    if (/\.pdf$/i.test(file.name)) {
      const { extractTextFromPdf } = await import('../engines/pdfParserEngine');
      const buffer = await file.arrayBuffer();
      const pdfResult = await extractTextFromPdf(buffer);
      if (pdfResult.encrypted || !pdfResult.text.trim()) {
        setUploadNoticeTone('error');
        setUploadNotice(
          pdfResult.warning ??
            'Could not extract text streams from this PDF.'
        );
        return;
      }
      formatted = `# ${file.name.replace(/\.pdf$/i, '')}\n\n${pdfResult.text}`;
      authorLabel = `Client PDF Parser (${pdfResult.pageCount}p)`;
      setUploadNoticeTone('info');
      setUploadNotice(
        `${t.pdfParsedNotice}: ${pdfResult.pageCount}p · ${countWords(
          pdfResult.text
        )} ${t.wordsLabel}${
          pdfResult.flateStreamsInflated > 0
            ? ` · ${pdfResult.flateStreamsInflated} Flate`
            : ''
        }`
      );
    } else {
      const rawText = await file.text();
      formatted = formatUploadedContent(file.name, rawText).trim();
      setUploadNotice(null);
    }

    if (!formatted) return;

    const baseName = file.name.replace(/\.[^.]+$/, '');
    const code = baseName
      .replace(/[^A-Za-z0-9]+/g, '-')
      .slice(0, 12)
      .toUpperCase();

    onUploadDocument({
      id: `doc-upload-${Date.now()}`,
      title: baseName,
      code: code || 'UPLOAD',
      category: 'custom',
      sourceFile: file.name,
      updatedAt: new Date().toISOString().slice(0, 10),
      author: authorLabel,
      content: formatted,
      enabled: true,
      isBuiltIn: false,
    });
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    await ingestFileObject(file);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (!isDraggingFile) setIsDraggingFile(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFile(false);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      await ingestFileObject(file);
    }
  };

  return (
    <aside
      className="no-print flex flex-col h-full border-r overflow-hidden min-w-0"
      style={{
        backgroundColor: 'var(--bg-sidebar)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      {/* Corpus Header & Actions */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className="px-3.5 py-3 border-b shrink-0 transition-colors"
        style={{
          borderColor: isDraggingFile
            ? 'var(--accent-burgundy)'
            : 'var(--border-hairline)',
          backgroundColor: isDraggingFile
            ? 'var(--accent-burgundy-soft)'
            : 'transparent',
        }}
      >
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <DocumentIcon className="w-4 h-4 shrink-0" />
            <h2 className="font-editorial text-sm font-semibold tracking-tight truncate">
              {t.corpusTitle}
            </h2>
          </div>
          <span
            className="font-mono-code text-[10px] px-1.5 py-0.5 rounded border shrink-0"
            style={{
              backgroundColor: 'var(--bg-sheet)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--ink-secondary)',
            }}
          >
            {documents.filter((d) => d.enabled).length}/{documents.length}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <input
            ref={fileInputRef}
            type="file"
            data-testid="corpus-file-input"
            accept=".pdf,.txt,.md,.json,.csv"
            onChange={handleFileSelected}
            className="hidden"
            aria-label={t.uploadFile}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-medium transition-colors cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-sheet)',
              borderColor: 'var(--border-strong)',
              color: 'var(--ink-primary)',
            }}
          >
            <UploadIcon className="w-3.5 h-3.5" />
            <span className="truncate">{t.uploadFile}</span>
          </button>

          <button
            type="button"
            onClick={onOpenPasteModal}
            data-testid="open-paste-modal-btn"
            className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-white transition-opacity hover:opacity-90 cursor-pointer"
            style={{ backgroundColor: 'var(--accent-burgundy)' }}
          >
            <PlusDocIcon className="w-3.5 h-3.5" />
            <span className="truncate">{t.pasteText}</span>
          </button>
        </div>

        <p
          className="text-[10px] font-mono-code mt-1.5 truncate"
          style={{ color: 'var(--ink-muted)' }}
        >
          {t.uploadDropHint}
        </p>

        {uploadNotice && (
          <p
            data-testid="upload-notice"
            className="text-[11px] mt-1.5 font-medium break-words"
            style={{
              color:
                uploadNoticeTone === 'error'
                  ? 'var(--accent-burgundy)'
                  : 'var(--accent-forest)',
            }}
          >
            {uploadNotice}
          </p>
        )}
      </div>

      {/* Document List */}
      <div className="flex-1 overflow-y-auto px-3 py-2.5 space-y-2 min-h-0">
        {documents.map((doc) => {
          const docChunkCount = chunkCountByDoc.get(doc.id) ?? 0;
          const words = countWords(doc.content);
          const isBeingRead = selectedReaderDocId === doc.id;

          return (
            <div
              key={doc.id}
              className="rounded-lg border p-2.5 transition-colors"
              style={{
                backgroundColor: isBeingRead
                  ? 'var(--bg-sheet)'
                  : doc.enabled
                    ? 'var(--bg-paper)'
                    : 'transparent',
                borderColor: isBeingRead
                  ? 'var(--accent-burgundy)'
                  : 'var(--border-hairline)',
                opacity: doc.enabled ? 1 : 0.62,
              }}
            >
              <div className="flex items-start gap-2">
                <input
                  type="checkbox"
                  checked={doc.enabled}
                  onChange={() => onToggleDocument(doc.id)}
                  aria-label={`Toggle ${doc.title}`}
                  className="mt-0.5 rounded accent-[#9B2C2C] cursor-pointer shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1.5 mb-0.5">
                    <span
                      className="font-mono-code text-[10px] font-semibold px-1.5 py-0.5 rounded"
                      style={{
                        backgroundColor: 'var(--bg-subtle)',
                        color: 'var(--accent-burgundy)',
                      }}
                    >
                      {doc.code}
                    </span>
                    <span
                      className="font-mono-code text-[9px] uppercase tracking-wider"
                      style={{ color: 'var(--ink-muted)' }}
                    >
                      {CATEGORY_LABELS[doc.category]}
                    </span>
                  </div>
                  <p className="text-xs font-medium leading-snug break-words">
                    {doc.title}
                  </p>
                  <div
                    className="flex items-center justify-between gap-1 mt-1.5 text-[10px] font-mono-code"
                    style={{ color: 'var(--ink-muted)' }}
                  >
                    <span>
                      {words} {t.wordsLabel} · {docChunkCount} {t.chunksLabel}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onSelectReadDocument(doc.id)}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-sans font-medium cursor-pointer"
                        style={{
                          backgroundColor: 'var(--bg-sheet)',
                          borderColor: 'var(--border-hairline)',
                          color: 'var(--ink-secondary)',
                        }}
                      >
                        <BookOpenIcon className="w-3 h-3" />
                        <span>{t.readDoc}</span>
                      </button>
                      {!doc.isBuiltIn && (
                        <button
                          type="button"
                          onClick={() => onDeleteDocument(doc.id)}
                          aria-label={t.deleteDoc}
                          title={t.deleteDoc}
                          className="p-1 rounded border cursor-pointer"
                          style={{
                            borderColor: 'var(--border-hairline)',
                            color: 'var(--accent-burgundy)',
                          }}
                        >
                          <TrashIcon className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Chunking Pipeline Controls */}
      <div
        className="shrink-0 border-t px-3.5 py-3 space-y-3"
        style={{
          backgroundColor: 'var(--bg-paper)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <SlidersIcon className="w-3.5 h-3.5" />
            <h3 className="font-editorial text-xs font-semibold uppercase tracking-wide">
              {t.chunkingSettings}
            </h3>
          </div>
          <span
            className="font-mono-code text-[10px]"
            style={{ color: 'var(--ink-muted)' }}
          >
            {indexLatencyMs.toFixed(1)} ms
          </span>
        </div>

        {/* Strategy Select */}
        <div>
          <label
            htmlFor="chunk-strategy-select"
            className="block text-[11px] font-medium mb-1"
            style={{ color: 'var(--ink-secondary)' }}
          >
            {t.chunkStrategy}
          </label>
          <select
            id="chunk-strategy-select"
            data-testid="chunk-strategy-select"
            value={chunkingConfig.strategy}
            onChange={(e) =>
              onChunkingChange({
                ...chunkingConfig,
                strategy: e.target.value as ChunkingStrategy,
              })
            }
            className="w-full px-2.5 py-1.5 rounded-md border text-xs font-medium focus:outline-none"
            style={{
              backgroundColor: 'var(--bg-sheet)',
              borderColor: 'var(--border-strong)',
              color: 'var(--ink-primary)',
            }}
          >
            <option value="recursive-paragraph">{t.strategyRecursive}</option>
            <option value="fixed-word">{t.strategyFixed}</option>
            <option value="sentence-window">{t.strategySentence}</option>
          </select>
        </div>

        {/* Chunk Size Slider */}
        <div>
          <div className="flex items-center justify-between text-[11px] mb-1">
            <span style={{ color: 'var(--ink-secondary)' }}>
              {t.chunkSizeLabel}
            </span>
            <span className="font-mono-code font-semibold">
              {chunkingConfig.chunkSize} w
            </span>
          </div>
          <input
            type="range"
            min={80}
            max={400}
            step={10}
            aria-label={t.chunkSizeLabel}
            value={chunkingConfig.chunkSize}
            onChange={(e) => {
              const nextSize = Number(e.target.value);
              onChunkingChange({
                ...chunkingConfig,
                chunkSize: nextSize,
                overlap: Math.min(chunkingConfig.overlap, nextSize - 10),
              });
            }}
            className="editorial-range"
          />
        </div>

        {/* Overlap Slider */}
        <div>
          <div className="flex items-center justify-between text-[11px] mb-1">
            <span style={{ color: 'var(--ink-secondary)' }}>
              {t.overlapLabel}
            </span>
            <span className="font-mono-code font-semibold">
              {chunkingConfig.overlap} w
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={80}
            step={5}
            aria-label={t.overlapLabel}
            value={chunkingConfig.overlap}
            onChange={(e) =>
              onChunkingChange({
                ...chunkingConfig,
                overlap: Number(e.target.value),
              })
            }
            className="editorial-range"
          />
        </div>

        {/* Live Telemetry Micro-Grid */}
        <div
          className="grid grid-cols-3 gap-1.5 pt-1 text-center font-mono-code"
        >
          <div
            className="rounded border py-1.5 px-1"
            style={{
              backgroundColor: 'var(--bg-sheet)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div className="text-xs font-semibold" data-testid="total-chunks-stat">
              {chunks.length}
            </div>
            <div className="text-[9px] truncate" style={{ color: 'var(--ink-muted)' }}>
              {t.chunksIndexed}
            </div>
          </div>
          <div
            className="rounded border py-1.5 px-1"
            style={{
              backgroundColor: 'var(--bg-sheet)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div className="text-xs font-semibold">{avgWords}</div>
            <div className="text-[9px] truncate" style={{ color: 'var(--ink-muted)' }}>
              {t.avgWordsPerChunk}
            </div>
          </div>
          <div
            className="rounded border py-1.5 px-1"
            style={{
              backgroundColor: 'var(--bg-sheet)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div
              className="text-xs font-semibold"
              style={{
                color:
                  corpusPiiTotal > 0
                    ? 'var(--accent-burgundy)'
                    : 'var(--accent-forest)',
              }}
            >
              {corpusPiiTotal}
            </div>
            <div className="text-[9px] truncate" style={{ color: 'var(--ink-muted)' }}>
              {t.piiEntitiesDetected}
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
};
