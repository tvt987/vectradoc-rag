import React, { useMemo, useState } from 'react';
import { EVAL_DATASET_12 } from '../data/evalDataset';
import {
  CHUNKING_LAB_BOUNDS,
  DEFAULT_CHUNKING_LAB_CONFIG,
  runChunkingEvalLab,
} from '../engines/chunkingLabEngine';
import type { Translations } from '../i18n/translations';
import type {
  ChunkRibbonSegment,
  ChunkingLabConfig,
  ChunkingLabMetrics,
  CorpusDocument,
  RetrievalConfig,
} from '../types/rag';
import { BookOpenIcon, ChunkLabIcon } from './Icons';

export interface ChunkingEvalLabProps {
  t: Translations;
  documents: CorpusDocument[];
  retrievalConfig: RetrievalConfig;
  onInspectChunkSpan: (segment: ChunkRibbonSegment) => void;
}

function formatSignedInt(val: number): string {
  if (val === 0) return '±0';
  return val > 0 ? `+${val}` : `${val}`;
}

function formatSignedFloat(val: number, decimals = 1): string {
  if (Math.abs(val) < 0.0001) return '±0.0';
  return `${val > 0 ? '+' : ''}${val.toFixed(decimals)}`;
}

function formatSignedPct(val: number): string {
  const pct = val * 100;
  if (Math.abs(pct) < 0.05) return '±0.0%';
  return `${pct > 0 ? '+' : ''}${pct.toFixed(1)}%`;
}

const ChunkingEvalLab: React.FC<ChunkingEvalLabProps> = ({
  t,
  documents,
  retrievalConfig,
  onInspectChunkSpan,
}) => {
  const [config, setConfig] = useState<ChunkingLabConfig>(
    DEFAULT_CHUNKING_LAB_CONFIG
  );
  const [pinnedBaseline, setPinnedBaseline] = useState<
    ChunkingLabMetrics | undefined
  >(undefined);
  const [selectedDocId, setSelectedDocId] = useState<string>(
    documents.find((d) => d.enabled)?.id ?? ''
  );
  const [selectedChunkId, setSelectedChunkId] = useState<string | null>(null);

  const report = useMemo(
    () =>
      runChunkingEvalLab(
        documents,
        EVAL_DATASET_12,
        config,
        retrievalConfig,
        pinnedBaseline
      ),
    [documents, config, retrievalConfig, pinnedBaseline]
  );

  const activeRibbon = useMemo(() => {
    if (report.ribbons.length === 0) return null;
    return (
      report.ribbons.find((r) => r.docId === selectedDocId) ?? report.ribbons[0]
    );
  }, [report.ribbons, selectedDocId]);

  const selectedSegment = useMemo(() => {
    if (!activeRibbon) return null;
    if (selectedChunkId) {
      const hit = activeRibbon.segments.find((s) => s.chunkId === selectedChunkId);
      if (hit) return hit;
    }
    return activeRibbon.segments[0] ?? null;
  }, [activeRibbon, selectedChunkId]);

  const deltaTone = (delta: number, higherIsBetter = true) => {
    if (Math.abs(delta) < 0.0005) {
      return {
        bg: 'var(--bg-subtle)',
        color: 'var(--ink-muted)',
      };
    }
    const good = higherIsBetter ? delta > 0 : delta < 0;
    return good
      ? {
          bg: 'var(--accent-forest-soft)',
          color: 'var(--accent-forest)',
        }
      : {
          bg: 'var(--accent-burgundy-soft)',
          color: 'var(--accent-burgundy)',
        };
  };

  return (
    <div
      data-testid="chunking-eval-lab"
      className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-4 min-h-0"
      style={{ backgroundColor: 'var(--bg-paper)' }}
    >
      {/* Header & Interactive Parameter Control Deck */}
      <div
        className="rounded-xl border p-4 space-y-4"
        style={{
          backgroundColor: 'var(--bg-sheet)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <ChunkLabIcon className="w-4 h-4 shrink-0" />
              <h3 className="font-editorial text-base sm:text-lg font-semibold leading-tight">
                {t.labTitle}
              </h3>
            </div>
            <p
              className="text-xs leading-relaxed mt-1"
              style={{ color: 'var(--ink-muted)' }}
            >
              {t.labSubtitle}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 font-mono-code text-[10px]">
            <span
              data-testid="lab-chunk-latency"
              className="px-2 py-0.5 rounded-full border"
              style={{
                backgroundColor: 'var(--accent-forest-soft)',
                borderColor: 'var(--accent-forest-border)',
                color: 'var(--accent-forest)',
              }}
            >
              Re-chunk: {report.chunkingLatencyMs.toFixed(2)} ms
            </span>
            <span
              className="px-2 py-0.5 rounded-full border"
              style={{
                backgroundColor: 'var(--bg-paper)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--ink-muted)',
              }}
            >
              12-Q Eval: {report.evalLatencyMs.toFixed(1)} ms
            </span>
          </div>
        </div>

        {/* Strategy Toggle + Presets + Pin Baseline */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            className="inline-flex rounded-md border p-0.5 text-[11px] font-medium"
            style={{
              backgroundColor: 'var(--bg-sidebar)',
              borderColor: 'var(--border-hairline)',
            }}
            role="group"
            aria-label="Chunking Strategy Toggle"
          >
            <button
              type="button"
              data-testid="lab-strategy-fixed"
              onClick={() =>
                setConfig((prev) => ({ ...prev, strategy: 'fixed-window' }))
              }
              className="px-2.5 py-1 rounded transition-colors cursor-pointer"
              style={{
                backgroundColor:
                  config.strategy === 'fixed-window'
                    ? 'var(--bg-sheet)'
                    : 'transparent',
                color:
                  config.strategy === 'fixed-window'
                    ? 'var(--accent-burgundy)'
                    : 'var(--ink-muted)',
              }}
            >
              {t.labStrategyFixed}
            </button>
            <button
              type="button"
              data-testid="lab-strategy-semantic"
              onClick={() =>
                setConfig((prev) => ({ ...prev, strategy: 'sentence-semantic' }))
              }
              className="px-2.5 py-1 rounded transition-colors cursor-pointer"
              style={{
                backgroundColor:
                  config.strategy === 'sentence-semantic'
                    ? 'var(--bg-sheet)'
                    : 'transparent',
                color:
                  config.strategy === 'sentence-semantic'
                    ? 'var(--accent-burgundy)'
                    : 'var(--ink-muted)',
              }}
            >
              {t.labStrategySemantic}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['Fine 200c', 200, 40],
                ['Balanced 440c', 440, 60],
                ['Coarse 680c', 680, 100],
              ] as const
            ).map(([label, size, ov]) => (
              <button
                key={label}
                type="button"
                onClick={() =>
                  setConfig((prev) => ({
                    ...prev,
                    chunkSizeChars: size,
                    overlapChars: ov,
                  }))
                }
                className="px-2 py-1 rounded border text-[10px] font-mono-code cursor-pointer hover:border-[#9B2C2C]"
                style={{
                  backgroundColor:
                    config.chunkSizeChars === size && config.overlapChars === ov
                      ? 'var(--accent-burgundy-soft)'
                      : 'var(--bg-paper)',
                  borderColor:
                    config.chunkSizeChars === size && config.overlapChars === ov
                      ? 'var(--accent-burgundy-border)'
                      : 'var(--border-hairline)',
                  color:
                    config.chunkSizeChars === size && config.overlapChars === ov
                      ? 'var(--accent-burgundy)'
                      : 'var(--ink-secondary)',
                }}
              >
                {label}
              </button>
            ))}

            <button
              type="button"
              data-testid="lab-pin-baseline-btn"
              onClick={() => setPinnedBaseline({ ...report.metrics })}
              className="px-2 py-1 rounded border text-[10px] font-medium cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-paper)',
                borderColor: 'var(--border-strong)',
                color: 'var(--ink-primary)',
              }}
            >
              {t.labPinBaseline}
            </button>
            {pinnedBaseline && (
              <button
                type="button"
                onClick={() => setPinnedBaseline(undefined)}
                className="px-2 py-1 rounded border text-[10px] font-medium cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-paper)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--ink-muted)',
                }}
              >
                {t.labResetBaseline}
              </button>
            )}
          </div>
        </div>

        {/* Sliders: Chunk Size (160-720 chars) & Overlap (0-140 chars) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div
            className="rounded-lg border p-3 space-y-2"
            style={{
              backgroundColor: 'var(--bg-paper)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium" style={{ color: 'var(--ink-secondary)' }}>
                {t.labChunkSizeChars}
              </span>
              <span
                data-testid="lab-chunk-size-value"
                className="font-mono-code font-bold"
                style={{ color: 'var(--accent-burgundy)' }}
              >
                {config.chunkSizeChars} chars
              </span>
            </div>
            <input
              type="range"
              data-testid="lab-chunk-size-slider"
              aria-label={t.labChunkSizeChars}
              min={CHUNKING_LAB_BOUNDS.minChunkChars}
              max={CHUNKING_LAB_BOUNDS.maxChunkChars}
              step={20}
              value={config.chunkSizeChars}
              onChange={(e) => {
                const nextSize = Number(e.target.value);
                setConfig((prev) => ({
                  ...prev,
                  chunkSizeChars: nextSize,
                  overlapChars: Math.min(prev.overlapChars, nextSize - 20),
                }));
              }}
              className="editorial-range"
            />
            <div
              className="flex justify-between font-mono-code text-[10px]"
              style={{ color: 'var(--ink-muted)' }}
            >
              <span>160 chars</span>
              <span>440 chars</span>
              <span>720 chars</span>
            </div>
          </div>

          <div
            className="rounded-lg border p-3 space-y-2"
            style={{
              backgroundColor: 'var(--bg-paper)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium" style={{ color: 'var(--ink-secondary)' }}>
                {t.labOverlapChars}
              </span>
              <span
                data-testid="lab-overlap-value"
                className="font-mono-code font-bold"
                style={{ color: 'var(--accent-burgundy)' }}
              >
                {config.overlapChars} chars
              </span>
            </div>
            <input
              type="range"
              data-testid="lab-overlap-slider"
              aria-label={t.labOverlapChars}
              min={CHUNKING_LAB_BOUNDS.minOverlapChars}
              max={CHUNKING_LAB_BOUNDS.maxOverlapChars}
              step={10}
              value={config.overlapChars}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  overlapChars: Number(e.target.value),
                }))
              }
              className="editorial-range"
            />
            <div
              className="flex justify-between font-mono-code text-[10px]"
              style={{ color: 'var(--ink-muted)' }}
            >
              <span>0 chars</span>
              <span>70 chars</span>
              <span>140 chars</span>
            </div>
          </div>
        </div>

        {/* Live 5-KPI Eval Impact Delta Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 font-mono-code">
          {[
            {
              testId: 'lab-total-chunks',
              label: t.labTotalChunks,
              value: String(report.metrics.totalChunks),
              deltaLabel: formatSignedInt(report.delta.totalChunks),
              tone: { bg: 'var(--bg-subtle)', color: 'var(--ink-secondary)' },
            },
            {
              testId: 'lab-avg-tokens',
              label: t.labAvgTokens,
              value: `${report.metrics.avgTokensPerChunk}`,
              deltaLabel: formatSignedFloat(report.delta.avgTokensPerChunk, 1),
              tone: { bg: 'var(--bg-subtle)', color: 'var(--ink-secondary)' },
            },
            {
              testId: 'lab-recall5',
              label: 'Recall@5',
              value: `${(report.metrics.recallAt5 * 100).toFixed(1)}%`,
              deltaLabel: formatSignedPct(report.delta.recallAt5),
              tone: deltaTone(report.delta.recallAt5, true),
            },
            {
              testId: 'lab-mrr',
              label: 'MRR',
              value: `${(report.metrics.mrr * 100).toFixed(1)}%`,
              deltaLabel: formatSignedPct(report.delta.mrr),
              tone: deltaTone(report.delta.mrr, true),
            },
            {
              testId: 'lab-ndcg5',
              label: 'NDCG@5',
              value: `${(report.metrics.ndcgAt5 * 100).toFixed(1)}%`,
              deltaLabel: formatSignedPct(report.delta.ndcgAt5),
              tone: deltaTone(report.delta.ndcgAt5, true),
            },
          ].map((kpi) => (
            <div
              key={kpi.testId}
              className="rounded-lg border p-2.5 flex flex-col justify-between gap-1"
              style={{
                backgroundColor: 'var(--bg-paper)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <div
                className="text-[10px] truncate"
                style={{ color: 'var(--ink-muted)' }}
              >
                {kpi.label}
              </div>
              <div className="flex items-baseline justify-between gap-1">
                <span
                  data-testid={kpi.testId}
                  className="text-base sm:text-lg font-bold"
                >
                  {kpi.value}
                </span>
                <span
                  className="text-[10px] font-semibold px-1.5 py-0.5 rounded"
                  style={{
                    backgroundColor: kpi.tone.bg,
                    color: kpi.tone.color,
                  }}
                >
                  {kpi.deltaLabel}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Visual Chunk-Overlap Ribbon Bars */}
      <div
        className="rounded-xl border p-4 space-y-3"
        style={{
          backgroundColor: 'var(--bg-sheet)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="font-editorial text-sm sm:text-base font-semibold">
              {t.labRibbonTitle}
            </h4>
            <div
              className="flex flex-wrap items-center gap-3 mt-1 text-[10px] font-mono-code"
              style={{ color: 'var(--ink-muted)' }}
            >
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="w-3 h-2 rounded-sm inline-block border"
                  style={{
                    backgroundColor: 'var(--accent-forest-soft)',
                    borderColor: 'var(--accent-forest)',
                  }}
                />
                {t.labChunkLegend}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="w-3 h-2 rounded-sm inline-block"
                  style={{ backgroundColor: 'var(--accent-burgundy)' }}
                />
                {t.labOverlapLegend}
              </span>
            </div>
          </div>

          {/* Document Selector Pills */}
          <div className="flex flex-wrap gap-1">
            {report.ribbons.map((rib) => {
              const active = activeRibbon?.docId === rib.docId;
              return (
                <button
                  key={rib.docId}
                  type="button"
                  onClick={() => {
                    setSelectedDocId(rib.docId);
                    setSelectedChunkId(null);
                  }}
                  className="px-2 py-1 rounded border text-[10px] font-mono-code font-medium cursor-pointer"
                  style={{
                    backgroundColor: active
                      ? 'var(--accent-burgundy)'
                      : 'var(--bg-paper)',
                    borderColor: active
                      ? 'var(--accent-burgundy)'
                      : 'var(--border-hairline)',
                    color: active ? '#FFFFFF' : 'var(--ink-secondary)',
                  }}
                >
                  {rib.docCode} ({rib.totalChunks})
                </button>
              );
            })}
          </div>
        </div>

        {activeRibbon && (
          <>
            {/* Staggered 3-Lane Proportional Chunk Ribbon Track */}
            <div
              data-testid="lab-ribbon-bars"
              className="rounded-lg border p-3 space-y-2"
              style={{
                backgroundColor: 'var(--bg-paper)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <div
                className="flex items-center justify-between text-[10px] font-mono-code"
                style={{ color: 'var(--ink-muted)' }}
              >
                <span className="truncate">{activeRibbon.docTitle}</span>
                <span className="shrink-0">
                  {activeRibbon.totalChars} chars · {activeRibbon.totalChunks} chunks · ~
                  {activeRibbon.avgTokens} tok/chunk
                </span>
              </div>

              <div className="space-y-1.5">
                {[0, 1, 2].map((lane) => {
                  const laneSegs = activeRibbon.segments.filter(
                    (_, idx) => idx % 3 === lane
                  );
                  if (laneSegs.length === 0) return null;
                  return (
                    <div
                      key={lane}
                      className="relative h-7 w-full rounded overflow-hidden border"
                      style={{
                        backgroundColor: 'var(--bg-sidebar)',
                        borderColor: 'var(--border-hairline)',
                      }}
                    >
                      {laneSegs.map((seg) => {
                        const isSelected = selectedSegment?.chunkId === seg.chunkId;
                        const relOverlapPct =
                          seg.overlapWithPrevChars > 0 && seg.charLength > 0
                            ? Math.min(
                                100,
                                (seg.overlapWithPrevChars / seg.charLength) * 100
                              )
                            : 0;

                        return (
                          <button
                            key={seg.chunkId}
                            type="button"
                            data-testid={`lab-ribbon-chunk-${seg.chunkIndex}`}
                            onClick={() => setSelectedChunkId(seg.chunkId)}
                            title={`Chunk #${seg.chunkIndex + 1} (${seg.charLength} chars, ${seg.tokenCount} tok, overlap ${seg.overlapWithPrevChars} chars)`}
                            className="absolute top-0.5 bottom-0.5 rounded-sm overflow-hidden flex items-center justify-center text-[9px] font-mono-code font-semibold border transition-opacity cursor-pointer"
                            style={{
                              left: `${seg.startPct}%`,
                              width: `${Math.min(100 - seg.startPct, seg.widthPct)}%`,
                              backgroundColor: isSelected
                                ? 'var(--accent-forest)'
                                : 'var(--accent-forest-soft)',
                              borderColor: isSelected
                                ? 'var(--accent-forest)'
                                : 'var(--accent-forest-border)',
                              color: isSelected
                                ? '#FFFFFF'
                                : 'var(--accent-forest)',
                            }}
                          >
                            {/* Highlighted Left Overlap Ribbon Zone */}
                            {relOverlapPct > 0 && (
                              <span
                                aria-hidden="true"
                                className="absolute left-0 top-0 bottom-0"
                                style={{
                                  width: `${relOverlapPct}%`,
                                  backgroundColor: 'var(--accent-burgundy)',
                                  opacity: isSelected ? 0.55 : 0.72,
                                }}
                              />
                            )}
                            <span className="relative z-10 px-1 truncate">
                              C{seg.chunkIndex + 1}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>

              <div
                className="flex items-center justify-between font-mono-code text-[9px]"
                style={{ color: 'var(--ink-muted)' }}
              >
                <span>0% (char 0)</span>
                <span>50%</span>
                <span>100% (char {activeRibbon.totalChars})</span>
              </div>
            </div>

            {/* Selected Chunk Detail Card */}
            {selectedSegment && (
              <div
                className="rounded-lg border p-3 space-y-1.5"
                style={{
                  backgroundColor: 'var(--bg-paper)',
                  borderColor: 'var(--accent-forest-border)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 font-mono-code text-[10px]">
                    <span
                      className="font-bold px-1.5 py-0.5 rounded"
                      style={{
                        backgroundColor: 'var(--accent-forest-soft)',
                        color: 'var(--accent-forest)',
                      }}
                    >
                      Chunk #{selectedSegment.chunkIndex + 1}
                    </span>
                    <span>
                      chars [{selectedSegment.startOffset}, {selectedSegment.endOffset}] (
                      {selectedSegment.charLength}c)
                    </span>
                    <span>·</span>
                    <span>~{selectedSegment.tokenCount} tokens</span>
                    <span>·</span>
                    <span
                      style={{
                        color:
                          selectedSegment.overlapWithPrevChars > 0
                            ? 'var(--accent-burgundy)'
                            : 'var(--ink-muted)',
                      }}
                    >
                      overlap: {selectedSegment.overlapWithPrevChars}c
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onInspectChunkSpan(selectedSegment)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-medium cursor-pointer"
                    style={{
                      backgroundColor: 'var(--bg-sheet)',
                      borderColor: 'var(--border-strong)',
                      color: 'var(--ink-primary)',
                    }}
                  >
                    <BookOpenIcon className="w-3 h-3" />
                    <span>{t.labInspectChunk}</span>
                  </button>
                </div>
                <div className="text-[11px] font-semibold">
                  {selectedSegment.heading}
                </div>
                <p
                  className="text-xs leading-relaxed break-words"
                  style={{ color: 'var(--ink-secondary)' }}
                >
                  {selectedSegment.preview}
                </p>
              </div>
            )}
          </>
        )}
      </div>

      {/* Live 12-Query Golden Benchmark Table */}
      <div
        className="rounded-xl border p-4 space-y-2.5"
        style={{
          backgroundColor: 'var(--bg-sheet)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="font-editorial text-sm sm:text-base font-semibold">
            {t.labBenchmarkTitle}
          </h4>
          <span
            className="font-mono-code text-[11px] font-semibold px-2 py-0.5 rounded border"
            style={{
              backgroundColor: 'var(--accent-forest-soft)',
              borderColor: 'var(--accent-forest-border)',
              color: 'var(--accent-forest)',
            }}
          >
            {report.metrics.passedQueries}/{report.metrics.totalQueries} PASS (
            {Math.round(report.metrics.passRate * 100)}%)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[11px] font-mono-code">
            <thead>
              <tr
                className="border-b text-[10px]"
                style={{
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--ink-muted)',
                }}
              >
                <th className="py-1.5 pr-2">ID</th>
                <th className="py-1.5 pr-2">Doc</th>
                <th className="py-1.5 pr-2">Recall@5</th>
                <th className="py-1.5 pr-2">MRR</th>
                <th className="py-1.5 pr-2">NDCG@5</th>
                <th className="py-1.5 text-right">Status</th>
              </tr>
            </thead>
            <tbody>
              {report.evalReport.results.map((row) => (
                <tr
                  key={row.id}
                  className="border-b last:border-b-0"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <td className="py-1.5 pr-2 font-semibold">{row.id}</td>
                  <td
                    className="py-1.5 pr-2"
                    style={{ color: 'var(--ink-secondary)' }}
                  >
                    {row.expectedDocCode}
                  </td>
                  <td className="py-1.5 pr-2">
                    {(row.recallAt5 * 100).toFixed(0)}%
                  </td>
                  <td className="py-1.5 pr-2">
                    {(row.reciprocalRank * 100).toFixed(0)}%
                  </td>
                  <td className="py-1.5 pr-2">
                    {(row.ndcgAt5 * 100).toFixed(0)}%
                  </td>
                  <td className="py-1.5 text-right">
                    <span
                      className="px-1.5 py-0.5 rounded text-[10px] font-bold"
                      style={{
                        backgroundColor: row.passed
                          ? 'var(--accent-forest-soft)'
                          : 'var(--accent-burgundy-soft)',
                        color: row.passed
                          ? 'var(--accent-forest)'
                          : 'var(--accent-burgundy)',
                      }}
                    >
                      {row.passed ? 'PASS' : 'FAIL'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default ChunkingEvalLab;
