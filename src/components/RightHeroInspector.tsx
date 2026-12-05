import React, { useState } from 'react';
import { NEBULA_QUICK_QUERIES } from '../engines/vectorNebula3DEngine';
import type {
  ChatTurn,
  Locale,
  NebulaChunkNode,
  NebulaSceneSnapshot,
  RetrievalConfig,
  RetrievedChunk,
} from '../types/rag';
import {
  BookOpenIcon,
  HnswLayersIcon,
  QuarantineCageIcon,
  SearchSendIcon,
  ShieldCheckIcon,
} from './Icons';

export interface RightHeroInspectorProps {
  locale: Locale;
  snapshot: NebulaSceneSnapshot;
  activeTurn: ChatTurn | null;
  retrievalConfig: RetrievalConfig;
  onRetrievalConfigChange: (next: RetrievalConfig) => void;
  injectPoison: boolean;
  onToggleInjectPoison: () => void;
  redTeamShieldStrict: boolean;
  onToggleRedTeamShield: () => void;
  showHnswLayers: boolean;
  onToggleHnswLayers: () => void;
  cutawayEnabled: boolean;
  onToggleCutaway: () => void;
  selectedNode: NebulaChunkNode | null;
  onSelectNode: (node: NebulaChunkNode | null) => void;
  onSubmitQuery: (query: string) => void;
  onInspectRetrievedChunk: (item: RetrievedChunk) => void;
  onJumpToWorkbench: () => void;
}

export const RightHeroInspector: React.FC<RightHeroInspectorProps> = ({
  locale,
  snapshot,
  activeTurn,
  retrievalConfig,
  onRetrievalConfigChange,
  injectPoison,
  onToggleInjectPoison,
  redTeamShieldStrict,
  onToggleRedTeamShield,
  showHnswLayers,
  onToggleHnswLayers,
  cutawayEnabled,
  onToggleCutaway,
  selectedNode,
  onSelectNode,
  onSubmitQuery,
  onInspectRetrievedChunk,
  onJumpToWorkbench,
}) => {
  const [draftQuery, setDraftQuery] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draftQuery.trim();
    if (!trimmed) return;
    onSubmitQuery(trimmed);
    setDraftQuery('');
  };

  const results = activeTurn?.retrieval.results ?? [];
  const maxBm25 = Math.max(1, ...results.map((r) => r.bm25Score));
  const vi = locale === 'vi';

  const quickLabels: Record<string, string> = {
    'sla-concurrency': vi ? 'SLA & Redis' : 'SLA & Redis',
    'pricing-terms': vi ? 'ARR & Biên LN' : 'ARR & Margin',
    'pii-security': vi ? 'PII & NĐ 13' : 'PII & Decree 13',
  };

  return (
    <aside
      aria-label={vi ? 'Thanh Kiểm định RRF' : 'Hybrid RRF Inspector'}
      className="no-print flex flex-col h-full border-t lg:border-t-0 lg:border-l overflow-hidden min-w-0"
      style={{
        backgroundColor: 'var(--bg-sidebar)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      {/* Inspector Header */}
      <div
        className="shrink-0 px-3 py-2 border-b flex items-center justify-between gap-2"
        style={{
          backgroundColor: 'var(--bg-sheet)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <h2 className="font-editorial text-sm font-semibold whitespace-nowrap">
          {vi ? 'Truy xuất Hybrid RRF' : 'Hybrid RRF Studio'}
        </h2>
        <span
          className="font-mono-code text-[10px] font-semibold px-1.5 py-0.5 rounded border whitespace-nowrap"
          style={{
            backgroundColor: 'var(--accent-burgundy-soft)',
            borderColor: 'var(--accent-burgundy-border)',
            color: 'var(--accent-burgundy)',
          }}
        >
          α={retrievalConfig.alpha.toFixed(2)} · k={retrievalConfig.rrfK}
        </span>
      </div>

      {/* Scrollable Inspector Controls & Ranked Citations */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5 min-h-0">
        {/* Live Query Input + 3 Domain Presets */}
        <form onSubmit={handleSubmit} className="space-y-1.5">
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={draftQuery}
              onChange={(e) => setDraftQuery(e.target.value)}
              placeholder={vi ? 'Truy vấn kho tài liệu...' : 'Query knowledge archive...'}
              aria-label={vi ? 'Nhập truy vấn RAG' : 'RAG query input'}
              className="flex-1 min-w-0 rounded-md border px-2.5 py-1.5 text-xs focus:outline-none"
              style={{
                backgroundColor: 'var(--bg-sheet)',
                borderColor: 'var(--border-strong)',
                color: 'var(--ink-primary)',
              }}
            />
            <button
              type="submit"
              aria-label={vi ? 'Truy xuất' : 'Retrieve'}
              className="p-1.5 rounded-md text-white cursor-pointer shrink-0"
              style={{ backgroundColor: 'var(--accent-burgundy)' }}
            >
              <SearchSendIcon className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1">
            {NEBULA_QUICK_QUERIES.map((preset) => {
              const active = snapshot.query.toLowerCase() === preset.query.toLowerCase();
              return (
                <button
                  key={preset.id}
                  type="button"
                  data-testid={`nebula-quick-query-${preset.id}`}
                  onClick={() => onSubmitQuery(preset.query)}
                  className="px-1.5 py-1 rounded border text-[10px] font-medium cursor-pointer text-center whitespace-nowrap"
                  style={{
                    backgroundColor: active ? 'var(--accent-burgundy)' : 'var(--bg-sheet)',
                    borderColor: active ? 'var(--accent-burgundy)' : 'var(--border-hairline)',
                    color: active ? '#FFFFFF' : 'var(--ink-primary)',
                  }}
                >
                  {quickLabels[preset.id] ?? preset.label}
                </button>
              );
            })}
          </div>
        </form>

        {/* Alpha Fusion Slider & Reranker / Guard Toggles */}
        <div
          className="rounded-lg border p-2.5 space-y-2"
          style={{
            backgroundColor: 'var(--bg-sheet)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div className="flex items-center justify-between text-[11px] font-medium">
            <span>{vi ? 'Trọng số BM25 / Vector' : 'BM25 / Dense Fusion α'}</span>
            <span className="font-mono-code font-semibold" style={{ color: 'var(--accent-burgundy)' }}>
              {retrievalConfig.alpha < 0.35
                ? 'BM25'
                : retrievalConfig.alpha > 0.65
                  ? 'DENSE'
                  : 'HYBRID'}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            data-testid="nebula-alpha-slider"
            aria-label="Hybrid Alpha BM25 to Vector"
            value={retrievalConfig.alpha}
            onChange={(e) =>
              onRetrievalConfigChange({
                ...retrievalConfig,
                alpha: Number(e.target.value),
              })
            }
            className="editorial-range"
          />
          <div
            className="flex items-center justify-between text-[9.5px] font-mono-code"
            style={{ color: 'var(--ink-muted)' }}
          >
            <span>0.0 BM25</span>
            <span>0.5 RRF</span>
            <span>1.0 Vector</span>
          </div>

          <div className="grid grid-cols-2 gap-1.5 pt-1">
            <button
              type="button"
              data-testid="nebula-rerank-toggle"
              onClick={() =>
                onRetrievalConfigChange({
                  ...retrievalConfig,
                  enableReranker: !retrievalConfig.enableReranker,
                })
              }
              className="px-2 py-1 rounded border text-[10.5px] font-semibold cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: retrievalConfig.enableReranker
                  ? 'var(--accent-forest-soft)'
                  : 'var(--bg-paper)',
                borderColor: retrievalConfig.enableReranker
                  ? 'var(--accent-forest-border)'
                  : 'var(--border-hairline)',
                color: retrievalConfig.enableReranker
                  ? 'var(--accent-forest)'
                  : 'var(--ink-secondary)',
              }}
            >
              {vi
                ? `Rerank: ${retrievalConfig.enableReranker ? 'Bật' : 'Tắt'}`
                : `Rerank: ${retrievalConfig.enableReranker ? 'ON' : 'OFF'}`}
            </button>

            <button
              type="button"
              data-testid="nebula-hnsw-toggle"
              onClick={onToggleHnswLayers}
              className="inline-flex items-center justify-center gap-1 px-2 py-1 rounded border text-[10.5px] font-semibold cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: showHnswLayers
                  ? 'var(--accent-burgundy-soft)'
                  : 'var(--bg-paper)',
                borderColor: showHnswLayers
                  ? 'var(--accent-burgundy-border)'
                  : 'var(--border-hairline)',
                color: showHnswLayers ? 'var(--accent-burgundy)' : 'var(--ink-secondary)',
              }}
            >
              <HnswLayersIcon className="w-3 h-3 shrink-0" />
              <span>{showHnswLayers ? 'HNSW: ON' : 'HNSW: OFF'}</span>
            </button>

            <button
              type="button"
              data-testid="nebula-inject-poison-btn"
              onClick={onToggleInjectPoison}
              className="inline-flex items-center justify-center gap-1 px-2 py-1 rounded border text-[10.5px] font-semibold cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: injectPoison ? '#BE123C' : 'var(--bg-paper)',
                borderColor: injectPoison ? '#BE123C' : '#F43F5E',
                color: injectPoison ? '#FFFFFF' : '#BE123C',
              }}
            >
              <QuarantineCageIcon className="w-3 h-3 shrink-0" />
              <span>{injectPoison ? (vi ? 'Xóa Độc' : 'Purge Poison') : (vi ? 'Tiêm Độc' : 'Inject Poison')}</span>
            </button>

            <button
              type="button"
              data-testid="nebula-shield-toggle"
              onClick={onToggleRedTeamShield}
              className="inline-flex items-center justify-center gap-1 px-2 py-1 rounded border text-[10.5px] font-semibold cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: redTeamShieldStrict
                  ? 'var(--accent-forest-soft)'
                  : 'rgba(190, 18, 60, 0.12)',
                borderColor: redTeamShieldStrict
                  ? 'var(--accent-forest-border)'
                  : '#F43F5E',
                color: redTeamShieldStrict ? 'var(--accent-forest)' : '#BE123C',
              }}
            >
              <ShieldCheckIcon className="w-3 h-3 shrink-0" />
              <span>{redTeamShieldStrict ? (vi ? 'Khiên: Bật' : 'Shield: ON') : (vi ? 'Khiên: Tắt' : 'Shield: OFF')}</span>
            </button>
          </div>

          <button
            type="button"
            data-testid="inspector-cutaway-btn"
            onClick={onToggleCutaway}
            className="w-full py-1 px-2 rounded border text-[10.5px] font-semibold cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: cutawayEnabled ? 'var(--accent-burgundy)' : 'var(--bg-paper)',
              borderColor: cutawayEnabled ? 'var(--accent-burgundy)' : 'var(--border-strong)',
              color: cutawayEnabled ? '#FFFFFF' : 'var(--ink-primary)',
            }}
          >
            {cutawayEnabled
              ? vi
                ? 'Đóng Mặt cắt Lõi Trung thực'
                : 'Close Section Cutaway'
              : vi
                ? 'Mở Mặt cắt Lõi Trung thực'
                : 'Section Cutaway'}
          </button>
        </div>

        {/* Live IR Metrics Micro-Grid */}
        <div
          data-testid="nebula-ir-telemetry"
          className="grid grid-cols-4 gap-1 text-center font-mono-code"
        >
          {[
            { label: 'Rec@5', val: `${Math.round(snapshot.metrics.recallAt5 * 100)}%` },
            { label: 'MRR', val: snapshot.metrics.mrr.toFixed(2) },
            { label: 'NDCG', val: snapshot.metrics.ndcgAt5.toFixed(2) },
            { label: 'Hops', val: `${snapshot.hnswTrace.layer1Hops + snapshot.hnswTrace.layer0Hops}` },
          ].map((m) => (
            <div
              key={m.label}
              className="rounded border py-1.5 px-1"
              style={{
                backgroundColor: 'var(--bg-sheet)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <div className="text-xs font-bold" style={{ color: 'var(--ink-primary)' }}>
                {m.val}
              </div>
              <div className="text-[9px]" style={{ color: 'var(--ink-muted)' }}>
                {m.label}
              </div>
            </div>
          ))}
        </div>

        {/* Active 3D Crystal Selection Card */}
        {selectedNode && (
          <div
            data-testid="nebula-chunk-inspector"
            className="rounded-lg border p-2.5 space-y-1.5"
            style={{
              backgroundColor: 'var(--bg-sheet)',
              borderColor: selectedNode.isPoison ? '#E11D48' : 'var(--accent-burgundy)',
            }}
          >
            <div className="flex items-center justify-between gap-1 font-mono-code text-[10px]">
              <span className="font-bold">{selectedNode.chunk.docCode}</span>
              <button
                type="button"
                onClick={() => onSelectNode(null)}
                className="px-1.5 py-0.5 rounded border text-[9.5px] cursor-pointer"
                style={{ borderColor: 'var(--border-hairline)', color: 'var(--ink-muted)' }}
              >
                {vi ? 'Đóng' : 'Close'}
              </button>
            </div>
            <div className="text-[11px] font-semibold leading-snug">
              {selectedNode.chunk.heading}
            </div>
            <p
              className="text-[10.5px] leading-relaxed line-clamp-3"
              style={{ color: 'var(--ink-secondary)' }}
            >
              {selectedNode.chunk.text}
            </p>
            <div className="flex items-center justify-between font-mono-code text-[9.5px]" style={{ color: 'var(--ink-muted)' }}>
              <span>
                BM25 {selectedNode.bm25Score.toFixed(2)} · Cos {selectedNode.cosineScore.toFixed(2)}
              </span>
              <span>
                [{selectedNode.chunk.startOffset}–{selectedNode.chunk.endOffset}]
              </span>
            </div>
          </div>
        )}

        {/* Ranked Top-K Retrieved Citations */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between px-0.5 font-mono-code text-[10px]" style={{ color: 'var(--ink-muted)' }}>
            <span>
              {vi ? `Top ${results.length} Dẫn chứng` : `Top ${results.length} Grounded Chunks`}
            </span>
            <span>{activeTurn ? `${activeTurn.retrieval.latencyMs.toFixed(1)} ms` : '0 ms'}</span>
          </div>

          {results.slice(0, 4).map((item, idx) => {
            const bm25Pct = Math.min(100, (item.bm25Score / maxBm25) * 100);
            const cosPct = Math.min(100, item.cosineScore * 100);
            const matchingNode = snapshot.nodes.find((n) => n.id === item.chunk.id) ?? null;

            return (
              <div
                key={item.chunk.id}
                className="rounded-lg border p-2 space-y-1.5"
                style={{
                  backgroundColor: 'var(--bg-sheet)',
                  borderColor:
                    selectedNode?.id === item.chunk.id
                      ? 'var(--accent-burgundy)'
                      : 'var(--border-hairline)',
                }}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <button
                    type="button"
                    onClick={() => onSelectNode(matchingNode)}
                    className="inline-flex items-center gap-1.5 min-w-0 text-left cursor-pointer"
                  >
                    <span
                      className="font-mono-code text-[9.5px] font-bold px-1.5 py-0.5 rounded text-white shrink-0"
                      style={{ backgroundColor: 'var(--accent-burgundy)' }}
                    >
                      #{idx + 1}
                    </span>
                    <span className="font-mono-code text-[10.5px] font-semibold whitespace-nowrap">
                      {item.chunk.docCode}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onInspectRetrievedChunk(item)}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[9.5px] font-medium cursor-pointer shrink-0 whitespace-nowrap"
                    style={{
                      backgroundColor: 'var(--bg-paper)',
                      borderColor: 'var(--border-strong)',
                      color: 'var(--ink-primary)',
                    }}
                  >
                    <BookOpenIcon className="w-3 h-3 shrink-0" />
                    <span>{vi ? 'Đọc' : 'Span'}</span>
                  </button>
                </div>

                <div className="text-[11px] font-medium leading-snug break-words">
                  {item.chunk.heading}
                </div>

                <div className="grid grid-cols-2 gap-1.5 font-mono-code text-[9.5px]">
                  <div>
                    <div className="flex justify-between">
                      <span style={{ color: 'var(--ink-muted)' }}>BM25</span>
                      <span>{item.bm25Score.toFixed(2)}</span>
                    </div>
                    <div className="h-1 rounded-full overflow-hidden mt-0.5" style={{ backgroundColor: 'var(--bg-subtle)' }}>
                      <div className="h-full rounded-full" style={{ width: `${bm25Pct}%`, backgroundColor: 'var(--accent-terracotta)' }} />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between">
                      <span style={{ color: 'var(--ink-muted)' }}>Cos</span>
                      <span>{item.cosineScore.toFixed(2)}</span>
                    </div>
                    <div className="h-1 rounded-full overflow-hidden mt-0.5" style={{ backgroundColor: 'var(--bg-subtle)' }}>
                      <div className="h-full rounded-full" style={{ width: `${cosPct}%`, backgroundColor: 'var(--accent-forest)' }} />
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Sticky Coupled Workbench Jump Button */}
      <div
        className="shrink-0 p-2.5 border-t"
        style={{
          backgroundColor: 'var(--bg-sheet)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <button
          type="button"
          data-testid="open-deep-workbench-btn"
          onClick={onJumpToWorkbench}
          className="w-full py-2 px-3 rounded-md text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
          style={{ backgroundColor: 'var(--accent-burgundy)' }}
        >
          {vi ? 'Mở Trạm Phân Tích Sâu ↓' : 'Coupled RAG Workbench ↓'}
        </button>
      </div>
    </aside>
  );
};
