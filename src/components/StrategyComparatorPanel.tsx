import React, { useMemo } from 'react';
import type { HybridIndex } from '../engines/hybridRetrievalEngine';
import { runFourWayStrategyComparison } from '../engines/strategyComparatorEngine';
import type { Translations } from '../i18n/translations';
import type {
  ChatTurn,
  RetrievalConfig,
  RetrievedChunk,
  StrategyRankDeltaRow,
} from '../types/rag';

export interface StrategyComparatorPanelProps {
  t: Translations;
  hybridIndex: HybridIndex;
  activeTurn: ChatTurn | null;
  retrievalConfig: RetrievalConfig;
  redactAnswers: boolean;
  blockInjections: boolean;
  onApplyPreset: (alpha: number, enableReranker: boolean) => void;
  onInspectRetrievedChunk: (item: RetrievedChunk) => void;
}

function formatRankCell(rank: number | null): string {
  return rank !== null ? `#${rank}` : '-';
}

function formatDeltaBadge(row: StrategyRankDeltaRow): {
  label: string;
  bg: string;
  fg: string;
} {
  if (row.status === 'new') {
    return {
      label: 'NEW',
      bg: 'var(--accent-forest-soft)',
      fg: 'var(--accent-forest)',
    };
  }
  if (row.status === 'lost') {
    return {
      label: 'OUT',
      bg: 'var(--bg-subtle)',
      fg: 'var(--ink-muted)',
    };
  }
  if (row.deltaVsBm25 !== null && row.deltaVsBm25 > 0) {
    return {
      label: `+${row.deltaVsBm25}`,
      bg: 'var(--accent-forest-soft)',
      fg: 'var(--accent-forest)',
    };
  }
  if (row.deltaVsBm25 !== null && row.deltaVsBm25 < 0) {
    return {
      label: `${row.deltaVsBm25}`,
      bg: 'var(--accent-burgundy-soft)',
      fg: 'var(--accent-burgundy)',
    };
  }
  return {
    label: '=',
    bg: 'var(--bg-subtle)',
    fg: 'var(--ink-muted)',
  };
}

const StrategyComparatorPanel: React.FC<StrategyComparatorPanelProps> = ({
  t,
  hybridIndex,
  activeTurn,
  retrievalConfig,
  redactAnswers,
  blockInjections,
  onApplyPreset,
  onInspectRetrievedChunk,
}) => {
  const report = useMemo(() => {
    if (!activeTurn || !activeTurn.query.trim()) return null;
    return runFourWayStrategyComparison(hybridIndex, activeTurn.query, {
      topK: retrievalConfig.topK,
      rrfK: retrievalConfig.rrfK,
      enablePiiGuard: redactAnswers,
      blockPromptInjection: blockInjections,
    });
  }, [
    hybridIndex,
    activeTurn,
    retrievalConfig.topK,
    retrievalConfig.rrfK,
    redactAnswers,
    blockInjections,
  ]);

  return (
    <div className="space-y-3" data-testid="strategy-comparator-panel">
      {/* Header Card */}
      <div
        className="rounded-lg border p-3 space-y-1.5"
        style={{
          backgroundColor: 'var(--bg-sheet)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-editorial text-sm font-semibold">
            {t.compareTitle}
          </h3>
          {report && (
            <span
              className="font-mono-code text-[10px] px-1.5 py-0.5 rounded shrink-0"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                color: 'var(--ink-muted)',
              }}
            >
              {report.totalLatencyMs.toFixed(1)} ms
            </span>
          )}
        </div>
        <p
          className="text-[11px] leading-snug"
          style={{ color: 'var(--ink-muted)' }}
        >
          {t.compareDesc}
        </p>
      </div>

      {!report ? (
        <div
          className="rounded-lg border p-4 text-xs leading-relaxed text-center"
          style={{
            backgroundColor: 'var(--bg-paper)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--ink-muted)',
          }}
        >
          {t.compareNoQuery}
        </div>
      ) : (
        <>
          {/* 4-Way Strategy Comparison Cards (2x2 Matrix) */}
          <div
            className="grid grid-cols-2 gap-2"
            data-testid="strategy-cards-grid"
          >
            {report.columns.map((col) => {
              const isCurrent =
                Math.abs(retrievalConfig.alpha - col.alpha) < 0.01 &&
                retrievalConfig.enableReranker === col.enableReranker;

              return (
                <div
                  key={col.id}
                  data-testid={`strategy-card-${col.id}`}
                  className="rounded-lg border p-2.5 flex flex-col justify-between gap-2 min-w-0"
                  style={{
                    backgroundColor: 'var(--bg-sheet)',
                    borderColor: isCurrent
                      ? 'var(--accent-burgundy)'
                      : 'var(--border-hairline)',
                  }}
                >
                  <div>
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <span
                        className="text-[11px] font-semibold truncate"
                        style={{
                          color: isCurrent
                            ? 'var(--accent-burgundy)'
                            : 'var(--ink-primary)',
                        }}
                      >
                        {col.label}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onApplyPreset(col.alpha, col.enableReranker)
                        }
                        className="font-mono-code text-[9px] px-1.5 py-0.5 rounded border shrink-0 cursor-pointer"
                        style={{
                          backgroundColor: isCurrent
                            ? 'var(--accent-burgundy)'
                            : 'var(--bg-paper)',
                          borderColor: isCurrent
                            ? 'var(--accent-burgundy)'
                            : 'var(--border-strong)',
                          color: isCurrent ? '#FFFFFF' : 'var(--ink-secondary)',
                        }}
                      >
                        {t.compareApplyPreset}
                      </button>
                    </div>

                    <div
                      className="font-mono-code text-[9px] mb-1.5"
                      style={{ color: 'var(--ink-muted)' }}
                    >
                      a={col.alpha.toFixed(1)} ·{' '}
                      {col.enableReranker ? 'Rerank' : 'No Rerank'}
                    </div>

                    <div
                      className="rounded border px-2 py-1 text-[10px] mb-1.5 min-w-0"
                      style={{
                        backgroundColor: 'var(--bg-paper)',
                        borderColor: 'var(--border-hairline)',
                      }}
                    >
                      <div
                        className="font-mono-code text-[9px] font-semibold truncate"
                        style={{ color: 'var(--accent-burgundy)' }}
                      >
                        {t.compareTop1Label}: {col.top1DocCode ?? 'NONE'}
                      </div>
                      <div
                        className="text-[10px] truncate"
                        style={{ color: 'var(--ink-secondary)' }}
                        title={col.top1Heading ?? ''}
                      >
                        {col.top1Heading ?? '-'}
                      </div>
                    </div>
                  </div>

                  {/* Metrics Row */}
                  <div className="grid grid-cols-3 gap-1 font-mono-code text-center">
                    <div
                      className="rounded py-1 px-0.5"
                      style={{ backgroundColor: 'var(--bg-subtle)' }}
                    >
                      <div className="text-[10px] font-bold">
                        {col.id === 'hybrid-rrf'
                          ? col.top1Score.toFixed(4)
                          : col.top1Score.toFixed(2)}
                      </div>
                      <div
                        className="text-[8px] truncate"
                        style={{ color: 'var(--ink-muted)' }}
                      >
                        {t.compareScoreLabel}
                      </div>
                    </div>

                    <div
                      className="rounded py-1 px-0.5"
                      style={{
                        backgroundColor: 'var(--accent-forest-soft)',
                      }}
                    >
                      <div
                        className="text-[10px] font-bold"
                        style={{ color: 'var(--accent-forest)' }}
                      >
                        {col.faithfulnessScore}%
                      </div>
                      <div
                        className="text-[8px] truncate"
                        style={{ color: 'var(--ink-secondary)' }}
                      >
                        {t.compareFaithLabel}
                      </div>
                    </div>

                    <div
                      className="rounded py-1 px-0.5"
                      style={{ backgroundColor: 'var(--bg-subtle)' }}
                    >
                      <div className="text-[10px] font-bold">
                        {col.latencyMs.toFixed(1)}
                      </div>
                      <div
                        className="text-[8px] truncate"
                        style={{ color: 'var(--ink-muted)' }}
                      >
                        ms
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Rank Delta Matrix */}
          <div
            className="rounded-lg border p-2.5 space-y-2"
            style={{
              backgroundColor: 'var(--bg-sheet)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div
              className="font-mono-code text-[10px] uppercase tracking-wider font-semibold"
              style={{ color: 'var(--ink-muted)' }}
            >
              {t.compareRankMatrixTitle}
            </div>

            <div className="space-y-1.5" data-testid="rank-delta-matrix">
              {/* Compact Column Header */}
              <div
                className="grid grid-cols-[minmax(0,1fr)_32px_32px_32px_36px_38px] gap-1 px-1.5 text-[9px] font-mono-code uppercase"
                style={{ color: 'var(--ink-muted)' }}
              >
                <span>Chunk</span>
                <span className="text-center">BM25</span>
                <span className="text-center">Vec</span>
                <span className="text-center">RRF</span>
                <span className="text-center">Rrnk</span>
                <span className="text-right">{t.compareDeltaLabel}</span>
              </div>

              {report.rankMatrix.map((row) => {
                const badge = formatDeltaBadge(row);
                return (
                  <button
                    key={row.chunkId}
                    type="button"
                    onClick={() => onInspectRetrievedChunk(row.bestRetrieved)}
                    className="w-full text-left grid grid-cols-[minmax(0,1fr)_32px_32px_32px_36px_38px] gap-1 items-center px-1.5 py-1.5 rounded border transition-colors cursor-pointer hover:border-[#9B2C2C]"
                    style={{
                      backgroundColor: 'var(--bg-paper)',
                      borderColor: 'var(--border-hairline)',
                    }}
                    title={`${row.docCode} — ${row.heading} (chars ${row.startOffset}-${row.endOffset})`}
                  >
                    <div className="min-w-0">
                      <div
                        className="font-mono-code text-[9px] font-semibold truncate"
                        style={{ color: 'var(--accent-burgundy)' }}
                      >
                        {row.docCode}
                      </div>
                      <div className="text-[10px] truncate leading-tight">
                        {row.heading}
                      </div>
                    </div>

                    <span className="font-mono-code text-[10px] text-center">
                      {formatRankCell(row.ranks['pure-bm25'])}
                    </span>
                    <span className="font-mono-code text-[10px] text-center">
                      {formatRankCell(row.ranks['pure-vector'])}
                    </span>
                    <span className="font-mono-code text-[10px] text-center">
                      {formatRankCell(row.ranks['hybrid-rrf'])}
                    </span>
                    <span
                      className="font-mono-code text-[10px] text-center font-bold"
                      style={{
                        color:
                          row.ranks['hybrid-rrf-rerank'] === 1
                            ? 'var(--accent-burgundy)'
                            : 'var(--ink-primary)',
                      }}
                    >
                      {formatRankCell(row.ranks['hybrid-rrf-rerank'])}
                    </span>

                    <span
                      className="font-mono-code text-[9px] font-bold px-1 py-0.5 rounded text-center"
                      style={{
                        backgroundColor: badge.bg,
                        color: badge.fg,
                      }}
                    >
                      {badge.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default StrategyComparatorPanel;
