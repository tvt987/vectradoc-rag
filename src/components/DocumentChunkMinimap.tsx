import React from 'react';
import type { Translations } from '../i18n/translations';
import type { CitationRef, DocumentChunk } from '../types/rag';

interface DocumentChunkMinimapProps {
  t: Translations;
  docLength: number;
  docChunks: DocumentChunk[];
  citedByChunkId: Map<string, CitationRef>;
  retrievedChunkIds: Set<string>;
  activeStartOffset: number | null;
  activeEndOffset: number | null;
  onJumpToChunk: (chunk: DocumentChunk, citation?: CitationRef) => void;
}

/**
 * Sleek vertical editorial chunk minimap rendered inside the Split Passage Reader.
 * Displays non-overlapping proportional blocks for every chunk in the active document
 * with warm burgundy markers for cited passages. Clicking any segment scrolls directly to that span.
 */
export const DocumentChunkMinimap: React.FC<DocumentChunkMinimapProps> = ({
  t,
  docChunks,
  citedByChunkId,
  retrievedChunkIds,
  activeStartOffset,
  activeEndOffset,
  onJumpToChunk,
}) => {
  const citedCount = docChunks.filter((c) => citedByChunkId.has(c.id)).length;

  return (
    <div
      data-testid="document-chunk-minimap"
      aria-label={t.minimapTitle}
      className="no-print shrink-0 w-10 sm:w-12 border-l flex flex-col items-center py-2 px-1 select-none"
      style={{
        backgroundColor: 'var(--bg-paper)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      <div
        className="font-mono-code text-[8px] uppercase tracking-wider text-center leading-tight mb-1.5"
        style={{ color: 'var(--ink-muted)' }}
        title={t.minimapJumpHint}
      >
        <div>{docChunks.length}c</div>
        {citedCount > 0 && (
          <div style={{ color: 'var(--accent-burgundy)', fontWeight: 700 }}>
            {citedCount} cit
          </div>
        )}
      </div>

      {/* Non-overlapping Proportional Vertical Chunk Track */}
      <div
        className="flex-1 w-5 sm:w-6 rounded-md border p-0.5 flex flex-col gap-[3px] min-h-0 overflow-y-auto"
        style={{
          backgroundColor: 'var(--bg-subtle)',
          borderColor: 'var(--border-hairline)',
        }}
        title={t.minimapJumpHint}
      >
        {docChunks.map((chunk, idx) => {
          const citation = citedByChunkId.get(chunk.id);
          const isCited = citation !== undefined;
          const isRetrieved = retrievedChunkIds.has(chunk.id);
          const isActive =
            activeStartOffset !== null &&
            activeEndOffset !== null &&
            activeStartOffset === chunk.startOffset &&
            activeEndOffset === chunk.endOffset;

          let bgColor = 'var(--border-strong)';
          let opacity = 0.6;
          if (isCited) {
            bgColor = 'var(--accent-burgundy)';
            opacity = 0.92;
          } else if (isRetrieved) {
            bgColor = 'var(--accent-forest)';
            opacity = 0.68;
          }
          if (isActive) {
            opacity = 1;
          }

          const tooltip = [
            `Chunk #${idx + 1} (${chunk.wordCount}w)`,
            chunk.heading,
            `chars ${chunk.startOffset}-${chunk.endOffset}`,
            isCited ? `Cited [${citation.citationNumber}]` : '',
          ]
            .filter(Boolean)
            .join(' · ');

          return (
            <button
              key={chunk.id}
              type="button"
              data-testid={`minimap-marker-${idx}`}
              data-cited={isCited ? 'true' : 'false'}
              onClick={() => onJumpToChunk(chunk, citation)}
              title={tooltip}
              aria-label={tooltip}
              className="w-full rounded-[3px] transition-all cursor-pointer flex items-center justify-center focus:outline-none shrink-0"
              style={{
                flexGrow: Math.max(1, chunk.wordCount),
                flexBasis: '10px',
                minHeight: '10px',
                backgroundColor: bgColor,
                opacity,
                boxShadow: isActive
                  ? '0 0 0 1.5px var(--highlight-chunk-border), 0 1px 3px rgba(28,25,23,0.28)'
                  : 'none',
              }}
            >
              {isCited && (
                <span className="font-mono-code text-[8px] font-bold leading-none text-white pointer-events-none">
                  {citation.citationNumber}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Compact Burgundy Legend Dot */}
      <div
        className="mt-1.5 flex flex-col items-center gap-0.5 font-mono-code text-[8px]"
        style={{ color: 'var(--ink-muted)' }}
      >
        <span
          className="w-2 h-2 rounded-full inline-block"
          style={{ backgroundColor: 'var(--accent-burgundy)' }}
        />
        <span className="truncate max-w-full">{t.minimapCitedLegend}</span>
      </div>
    </div>
  );
};
