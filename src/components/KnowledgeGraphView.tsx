import React, { useMemo, useState } from 'react';
import {
  extractKnowledgeGraph,
  filterKnowledgeGraph,
} from '../engines/knowledgeGraphEngine';
import type { Translations } from '../i18n/translations';
import type {
  CorpusDocument,
  DocumentChunk,
  GraphEvidenceExcerpt,
  KnowledgeEntityCategory,
} from '../types/rag';
import { BookOpenIcon, CloseIcon, NetworkGraphIcon } from './Icons';

export interface KnowledgeGraphViewProps {
  t: Translations;
  documents: CorpusDocument[];
  chunks: DocumentChunk[];
  onInspectExcerpt: (excerpt: GraphEvidenceExcerpt) => void;
}

const CATEGORY_COLORS: Record<
  KnowledgeEntityCategory,
  { fill: string; stroke: string; label: string }
> = {
  security: { fill: '#9B2C2C', stroke: '#9B2C2C', label: 'Security' },
  compliance: { fill: '#1B4332', stroke: '#1B4332', label: 'Compliance' },
  architecture: { fill: '#B45309', stroke: '#B45309', label: 'Architecture' },
  finance: { fill: '#334155', stroke: '#475569', label: 'Finance' },
  'ai-rag': { fill: '#6D28D9', stroke: '#6D28D9', label: 'AI / RAG' },
};

const KnowledgeGraphView: React.FC<KnowledgeGraphViewProps> = ({
  t,
  documents,
  chunks,
  onInspectExcerpt,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<
    KnowledgeEntityCategory | 'all'
  >('all');
  const [crossDocOnly, setCrossDocOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedEntityId, setSelectedEntityId] = useState<string | null>(null);
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);

  const fullGraph = useMemo(
    () => extractKnowledgeGraph(documents, chunks),
    [documents, chunks]
  );

  const graph = useMemo(
    () =>
      filterKnowledgeGraph(fullGraph, {
        category: categoryFilter,
        crossDocOnly,
        search: searchQuery,
      }),
    [fullGraph, categoryFilter, crossDocOnly, searchQuery]
  );

  const entityById = useMemo(() => {
    const map = new Map(graph.entityNodes.map((e) => [e.id, e]));
    return map;
  }, [graph.entityNodes]);

  const docByNodeId = useMemo(() => {
    const map = new Map(graph.documentNodes.map((d) => [d.id, d]));
    return map;
  }, [graph.documentNodes]);

  const activeEntity = selectedEntityId
    ? entityById.get(selectedEntityId) ?? null
    : null;

  const activeDocHub = selectedDocId
    ? graph.documentNodes.find((d) => d.docId === selectedDocId) ?? null
    : null;

  const highlightedDocIds = useMemo(() => {
    if (activeEntity) return new Set(activeEntity.connectedDocIds);
    if (activeDocHub) return new Set([activeDocHub.docId]);
    return null;
  }, [activeEntity, activeDocHub]);

  const highlightedEntityIds = useMemo(() => {
    if (activeEntity) {
      return new Set([activeEntity.id, ...activeEntity.coOccurringEntityIds]);
    }
    if (activeDocHub) {
      return new Set(
        graph.entityNodes
          .filter((e) => e.connectedDocIds.includes(activeDocHub.docId))
          .map((e) => e.id)
      );
    }
    return null;
  }, [activeEntity, activeDocHub, graph.entityNodes]);

  // Entities attached to active document hub (when a doc hub is clicked)
  const docHubEntities = useMemo(() => {
    if (!activeDocHub) return [];
    return graph.entityNodes.filter((e) =>
      e.connectedDocIds.includes(activeDocHub.docId)
    );
  }, [activeDocHub, graph.entityNodes]);

  const handleSelectEntity = (entityId: string) => {
    setSelectedDocId(null);
    setSelectedEntityId((prev) => (prev === entityId ? null : entityId));
  };

  const handleSelectDoc = (docId: string) => {
    setSelectedEntityId(null);
    setSelectedDocId((prev) => (prev === docId ? null : docId));
  };

  const resolveCoords = (nodeId: string): { x: number; y: number } | null => {
    const doc = docByNodeId.get(nodeId);
    if (doc) return { x: doc.x, y: doc.y };
    const ent = entityById.get(nodeId);
    if (ent) return { x: ent.x, y: ent.y };
    return null;
  };

  return (
    <div
      data-testid="knowledge-graph-view"
      className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-4 min-h-0"
      style={{ backgroundColor: 'var(--bg-paper)' }}
    >
      {/* Header & Live Graph Telemetry */}
      <div
        className="rounded-xl border p-4 space-y-3"
        style={{
          backgroundColor: 'var(--bg-sheet)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <NetworkGraphIcon className="w-4 h-4 shrink-0" />
              <h3 className="font-editorial text-base sm:text-lg font-semibold leading-tight">
                {t.kgTitle}
              </h3>
            </div>
            <p
              className="text-xs leading-relaxed mt-1"
              style={{ color: 'var(--ink-muted)' }}
            >
              {t.kgSubtitle}
            </p>
          </div>
          <span
            className="font-mono-code text-[10px] px-2 py-0.5 rounded-full border shrink-0"
            style={{
              backgroundColor: 'var(--bg-paper)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--ink-muted)',
            }}
          >
            {graph.stats.latencyMs.toFixed(2)} ms
          </span>
        </div>

        {/* Stat Pills */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono-code">
          {[
            { label: t.kgDocsStat, val: graph.stats.totalDocuments, accent: 'var(--ink-primary)' },
            { label: t.kgEntitiesStat, val: graph.stats.totalEntities, accent: 'var(--accent-burgundy)' },
            { label: t.kgBridgesStat, val: graph.stats.crossDocEntities, accent: 'var(--accent-forest)' },
            { label: t.kgEdgesStat, val: graph.stats.totalEdges, accent: 'var(--ink-secondary)' },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-lg border px-2.5 py-1.5 flex items-center justify-between"
              style={{
                backgroundColor: 'var(--bg-paper)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <span
                className="text-[10px] truncate"
                style={{ color: 'var(--ink-muted)' }}
              >
                {stat.label}
              </span>
              <span
                className="text-sm font-bold"
                style={{ color: stat.accent }}
              >
                {stat.val}
              </span>
            </div>
          ))}
        </div>

        {/* Filter Controls */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.kgSearchPlaceholder}
            aria-label={t.kgSearchPlaceholder}
            className="flex-1 min-w-[160px] px-2.5 py-1.5 rounded-md border text-xs focus:outline-none"
            style={{
              backgroundColor: 'var(--bg-paper)',
              borderColor: 'var(--border-strong)',
              color: 'var(--ink-primary)',
            }}
          />

          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                ['all', t.kgCatAll],
                ['security', 'Security'],
                ['compliance', 'Compliance'],
                ['architecture', 'Arch'],
                ['ai-rag', 'AI/RAG'],
                ['finance', 'Finance'],
              ] as const
            ).map(([cat, label]) => {
              const active = categoryFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className="px-2 py-1 rounded-md border text-[10px] font-mono-code font-medium transition-colors cursor-pointer"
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
                  {label}
                </button>
              );
            })}
          </div>

          <label className="inline-flex items-center gap-1.5 text-[11px] font-medium cursor-pointer ml-auto">
            <input
              type="checkbox"
              data-testid="kg-cross-doc-toggle"
              checked={crossDocOnly}
              onChange={(e) => setCrossDocOnly(e.target.checked)}
              className="accent-[#9B2C2C] cursor-pointer"
            />
            <span style={{ color: 'var(--ink-secondary)' }}>
              {t.kgCrossDocOnly}
            </span>
          </label>
        </div>
      </div>

      {/* Interactive SVG Radial / Force Knowledge Graph */}
      <div
        className="rounded-xl border overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-sheet)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div
          className="px-3.5 py-2 border-b flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono-code"
          style={{
            backgroundColor: 'var(--bg-sidebar)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--ink-muted)',
          }}
        >
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-3 h-2 rounded-sm inline-block border"
                style={{
                  backgroundColor: 'var(--ink-primary)',
                  borderColor: 'var(--ink-primary)',
                }}
              />
              Doc Hub
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-full inline-block border-2"
                style={{
                  borderColor: 'var(--accent-forest)',
                  backgroundColor: 'var(--accent-forest-soft)',
                }}
              />
              Cross-Doc Bridge
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-4 h-0.5 inline-block"
                style={{ backgroundColor: 'var(--accent-burgundy)' }}
              />
              Doc-Entity Edge
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-4 h-0 border-t border-dashed inline-block"
                style={{ borderColor: 'var(--ink-muted)' }}
              />
              Co-Occurrence
            </span>
          </div>
          {(activeEntity || activeDocHub) && (
            <button
              type="button"
              onClick={() => {
                setSelectedEntityId(null);
                setSelectedDocId(null);
              }}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-sheet)',
                borderColor: 'var(--border-strong)',
                color: 'var(--accent-burgundy)',
              }}
            >
              <CloseIcon className="w-3 h-3" />
              <span>{t.kgClearSelection}</span>
            </button>
          )}
        </div>

        <div className="w-full p-2">
          <svg
            viewBox="0 0 760 440"
            className="w-full h-auto block select-none"
            role="img"
            aria-label="Multi-Document Knowledge Graph"
          >
            {/* Subtle radial reference guides */}
            <circle
              cx="380"
              cy="220"
              r="95"
              fill="none"
              stroke="var(--border-hairline)"
              strokeDasharray="3 5"
              strokeWidth="1"
            />
            <ellipse
              cx="380"
              cy="220"
              rx="225"
              ry="128"
              fill="none"
              stroke="var(--border-hairline)"
              strokeDasharray="4 6"
              strokeWidth="1"
            />

            {/* Edges Layer */}
            <g>
              {graph.edges.map((edge) => {
                const a = resolveCoords(edge.source);
                const b = resolveCoords(edge.target);
                if (!a || !b) return null;

                const isDocEdge = edge.kind === 'doc-entity';
                let isHighlighted = false;
                let isDimmed = false;

                if (activeEntity) {
                  isHighlighted =
                    edge.source === activeEntity.id ||
                    edge.target === activeEntity.id;
                  isDimmed = !isHighlighted;
                } else if (activeDocHub) {
                  isHighlighted = edge.source === activeDocHub.id;
                  isDimmed = !isHighlighted;
                }

                const strokeColor = isHighlighted
                  ? isDocEdge
                    ? 'var(--accent-burgundy)'
                    : 'var(--accent-forest)'
                  : isDocEdge
                    ? 'var(--border-strong)'
                    : 'var(--border-hairline)';

                const strokeWidth = isHighlighted
                  ? Math.min(3.5, 1.5 + edge.weight * 0.45)
                  : isDocEdge
                    ? Math.min(2.4, 0.9 + edge.weight * 0.3)
                    : 0.9;

                return (
                  <line
                    key={edge.id}
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke={strokeColor}
                    strokeWidth={strokeWidth}
                    strokeDasharray={isDocEdge ? undefined : '3 3'}
                    opacity={isDimmed ? 0.14 : isHighlighted ? 0.92 : 0.62}
                  />
                );
              })}
            </g>

            {/* Document Hub Nodes Layer */}
            <g>
              {graph.documentNodes.map((doc) => {
                const isSelected = activeDocHub?.docId === doc.docId;
                const isConnected =
                  highlightedDocIds === null || highlightedDocIds.has(doc.docId);

                return (
                  <g
                    key={doc.id}
                    data-testid={`kg-doc-node-${doc.docId}`}
                    transform={`translate(${doc.x}, ${doc.y})`}
                    onClick={() => handleSelectDoc(doc.docId)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleSelectDoc(doc.docId);
                      }
                    }}
                    role="button"
                    tabIndex={0}
                    style={{
                      cursor: 'pointer',
                      opacity: isConnected ? 1 : 0.25,
                    }}
                  >
                    <rect
                      x="-52"
                      y="-19"
                      width="104"
                      height="38"
                      rx="8"
                      fill={
                        isSelected || (activeEntity && isConnected)
                          ? 'var(--accent-burgundy)'
                          : 'var(--bg-paper)'
                      }
                      stroke={
                        isSelected || (activeEntity && isConnected)
                          ? 'var(--accent-burgundy)'
                          : 'var(--ink-primary)'
                      }
                      strokeWidth={isSelected ? 2.4 : 1.5}
                    />
                    <text
                      x="0"
                      y="-2"
                      textAnchor="middle"
                      fontSize="10.5"
                      fontWeight="700"
                      fontFamily="var(--font-mono)"
                      fill={
                        isSelected || (activeEntity && isConnected)
                          ? '#FFFFFF'
                          : 'var(--ink-primary)'
                      }
                    >
                      {doc.code}
                    </text>
                    <text
                      x="0"
                      y="11"
                      textAnchor="middle"
                      fontSize="8.5"
                      fontFamily="var(--font-mono)"
                      fill={
                        isSelected || (activeEntity && isConnected)
                          ? '#FDE8E8'
                          : 'var(--ink-muted)'
                      }
                    >
                      {doc.entityCount} ent · {doc.mentionCount}x
                    </text>
                  </g>
                );
              })}
            </g>

            {/* Entity Nodes Layer */}
            <g>
              {graph.entityNodes.map((ent) => {
                const style = CATEGORY_COLORS[ent.category];
                const isSelected = activeEntity?.id === ent.id;
                const isHighlighted =
                  highlightedEntityIds === null ||
                  highlightedEntityIds.has(ent.id);
                const radius = ent.isCrossDoc
                  ? 10.5 + Math.min(4, ent.docCount)
                  : 8 + Math.min(3, Math.floor(ent.mentionCount / 2));

                return (
                  <g
                    key={ent.id}
                    data-testid={`kg-entity-node-${ent.id}`}
                    transform={`translate(${ent.x}, ${ent.y})`}
                    onClick={() => handleSelectEntity(ent.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleSelectEntity(ent.id);
                      }
                    }}
                    role="button"
                    tabIndex={0}
                    style={{
                      cursor: 'pointer',
                      opacity: isHighlighted ? 1 : 0.22,
                    }}
                  >
                    {/* Cross-doc bridge outer ring */}
                    {ent.isCrossDoc && (
                      <circle
                        r={radius + 4}
                        fill="none"
                        stroke={
                          isSelected
                            ? 'var(--accent-burgundy)'
                            : 'var(--accent-forest)'
                        }
                        strokeWidth={isSelected ? 2.2 : 1.4}
                        strokeDasharray={isSelected ? undefined : '2.5 2'}
                      />
                    )}
                    <circle
                      r={radius}
                      fill={isSelected ? 'var(--accent-burgundy)' : 'var(--bg-sheet)'}
                      stroke={isSelected ? 'var(--accent-burgundy)' : style.stroke}
                      strokeWidth={isSelected ? 2.4 : 1.8}
                    />
                    <text
                      x="0"
                      y="3"
                      textAnchor="middle"
                      fontSize="8.5"
                      fontWeight="700"
                      fontFamily="var(--font-mono)"
                      fill={isSelected ? '#FFFFFF' : style.fill}
                    >
                      {ent.docCount}d
                    </text>

                    {/* Legible Label Pill */}
                    <rect
                      x={-(Math.min(130, ent.label.length * 5.3 + 12)) / 2}
                      y={radius + 4}
                      width={Math.min(130, ent.label.length * 5.3 + 12)}
                      height="15"
                      rx="4"
                      fill="var(--bg-sheet)"
                      stroke={
                        isSelected
                          ? 'var(--accent-burgundy)'
                          : 'var(--border-hairline)'
                      }
                      strokeWidth="0.9"
                      opacity="0.95"
                    />
                    <text
                      x="0"
                      y={radius + 14.5}
                      textAnchor="middle"
                      fontSize="8.8"
                      fontWeight={isSelected || ent.isCrossDoc ? '700' : '500'}
                      fontFamily="var(--font-sans)"
                      fill={
                        isSelected
                          ? 'var(--accent-burgundy)'
                          : 'var(--ink-primary)'
                      }
                    >
                      {ent.label.length > 21
                        ? ent.label.slice(0, 20) + '…'
                        : ent.label}
                    </text>
                  </g>
                );
              })}
            </g>
          </svg>
        </div>

        {/* Accessible Entity Quick-Select Bar (great for mobile & keyboard navigation) */}
        <div
          className="px-3.5 py-2.5 border-t flex flex-wrap gap-1.5"
          style={{
            backgroundColor: 'var(--bg-paper)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          {graph.entityNodes.map((ent) => {
            const selected = activeEntity?.id === ent.id;
            return (
              <button
                key={ent.id}
                type="button"
                data-testid={`kg-entity-pill-${ent.id}`}
                onClick={() => handleSelectEntity(ent.id)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-mono-code transition-colors cursor-pointer"
                style={{
                  backgroundColor: selected
                    ? 'var(--accent-burgundy)'
                    : ent.isCrossDoc
                      ? 'var(--accent-forest-soft)'
                      : 'var(--bg-sheet)',
                  borderColor: selected
                    ? 'var(--accent-burgundy)'
                    : ent.isCrossDoc
                      ? 'var(--accent-forest-border)'
                      : 'var(--border-hairline)',
                  color: selected
                    ? '#FFFFFF'
                    : ent.isCrossDoc
                      ? 'var(--accent-forest)'
                      : 'var(--ink-secondary)',
                }}
              >
                <span>{ent.label}</span>
                <span className="opacity-75">
                  ({ent.docCount}d·{ent.mentionCount}x)
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Cross-Document Evidence Excerpt Panel */}
      <div
        data-testid="kg-evidence-panel"
        className="rounded-xl border p-4 space-y-3"
        style={{
          backgroundColor: 'var(--bg-sheet)',
          borderColor: activeEntity || activeDocHub
            ? 'var(--accent-burgundy)'
            : 'var(--border-hairline)',
        }}
      >
        {activeEntity ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b" style={{ borderColor: 'var(--border-hairline)' }}>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h4
                    data-testid="kg-selected-entity-title"
                    className="font-editorial text-base font-semibold"
                  >
                    {activeEntity.label}
                  </h4>
                  <span
                    className="font-mono-code text-[10px] px-2 py-0.5 rounded-full font-semibold border"
                    style={{
                      backgroundColor: activeEntity.isCrossDoc
                        ? 'var(--accent-forest-soft)'
                        : 'var(--bg-paper)',
                      borderColor: activeEntity.isCrossDoc
                        ? 'var(--accent-forest-border)'
                        : 'var(--border-hairline)',
                      color: activeEntity.isCrossDoc
                        ? 'var(--accent-forest)'
                        : 'var(--ink-secondary)',
                    }}
                  >
                    {activeEntity.isCrossDoc ? 'CROSS-DOC BRIDGE' : CATEGORY_COLORS[activeEntity.category].label}
                  </span>
                </div>
                <div
                  className="text-[11px] font-mono-code mt-1 flex flex-wrap items-center gap-2"
                  style={{ color: 'var(--ink-muted)' }}
                >
                  <span>
                    {t.kgConnectedDocs}: {activeEntity.connectedDocCodes.join(' · ')}
                  </span>
                  <span>·</span>
                  <span>{activeEntity.excerpts.length} chunk excerpts</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEntityId(null)}
                className="text-[11px] px-2 py-1 rounded border cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-paper)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--ink-secondary)',
                }}
              >
                {t.kgClearSelection}
              </button>
            </div>

            {/* Co-Occurring Entities */}
            {activeEntity.coOccurringEntityIds.length > 0 && (
              <div className="space-y-1.5">
                <div
                  className="text-[10px] font-mono-code uppercase tracking-wider font-semibold"
                  style={{ color: 'var(--ink-muted)' }}
                >
                  {t.kgCoOccurring}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {activeEntity.coOccurringEntityIds.map((coId) => {
                    const coEnt = fullGraph.entityNodes.find((e) => e.id === coId);
                    if (!coEnt) return null;
                    return (
                      <button
                        key={coId}
                        type="button"
                        onClick={() => handleSelectEntity(coId)}
                        className="px-2 py-0.5 rounded border text-[10px] font-mono-code cursor-pointer hover:border-[#9B2C2C]"
                        style={{
                          backgroundColor: 'var(--bg-paper)',
                          borderColor: 'var(--border-hairline)',
                          color: 'var(--ink-secondary)',
                        }}
                      >
                        {coEnt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Cross-Document Evidence Excerpts with Chunk IDs */}
            <div className="space-y-2">
              <div
                className="text-[10px] font-mono-code uppercase tracking-wider font-semibold"
                style={{ color: 'var(--ink-muted)' }}
              >
                {t.kgEvidenceExcerpts} ({activeEntity.excerpts.length})
              </div>
              <div className="grid grid-cols-1 gap-2">
                {activeEntity.excerpts.map((ex) => (
                  <div
                    key={`${activeEntity.id}-${ex.chunkId}`}
                    data-testid="kg-excerpt-item"
                    className="rounded-lg border p-3 space-y-1.5"
                    style={{
                      backgroundColor: 'var(--bg-paper)',
                      borderColor: 'var(--border-hairline)',
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 font-mono-code text-[10px]">
                        <span
                          className="font-bold px-1.5 py-0.5 rounded"
                          style={{
                            backgroundColor: 'var(--accent-burgundy-soft)',
                            color: 'var(--accent-burgundy)',
                          }}
                        >
                          {ex.docCode}
                        </span>
                        <span
                          className="px-1.5 py-0.5 rounded border"
                          style={{
                            backgroundColor: 'var(--bg-sheet)',
                            borderColor: 'var(--border-hairline)',
                            color: 'var(--ink-secondary)',
                          }}
                        >
                          {ex.chunkId}
                        </span>
                        <span style={{ color: 'var(--ink-muted)' }}>
                          chars {ex.startOffset}–{ex.endOffset}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onInspectExcerpt(ex)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-medium cursor-pointer"
                        style={{
                          backgroundColor: 'var(--bg-sheet)',
                          borderColor: 'var(--border-strong)',
                          color: 'var(--ink-primary)',
                        }}
                      >
                        <BookOpenIcon className="w-3 h-3" />
                        <span>{t.kgInspectSpan}</span>
                      </button>
                    </div>
                    <div className="text-[11px] font-semibold">
                      {ex.heading}
                    </div>
                    <p
                      className="text-xs leading-relaxed break-words"
                      style={{ color: 'var(--ink-secondary)' }}
                    >
                      {ex.quote}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </>
        ) : activeDocHub ? (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 pb-2 border-b" style={{ borderColor: 'var(--border-hairline)' }}>
              <div>
                <h4 className="font-editorial text-base font-semibold">
                  {activeDocHub.code} — {activeDocHub.title}
                </h4>
                <p
                  className="text-[11px] font-mono-code mt-0.5"
                  style={{ color: 'var(--ink-muted)' }}
                >
                  {docHubEntities.length} extracted entities · {activeDocHub.mentionCount} total mentions
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDocId(null)}
                className="text-[11px] px-2 py-1 rounded border cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-paper)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--ink-secondary)',
                }}
              >
                {t.kgClearSelection}
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {docHubEntities.map((ent) => (
                <button
                  key={ent.id}
                  type="button"
                  onClick={() => handleSelectEntity(ent.id)}
                  className="text-left rounded-lg border p-2.5 space-y-1 cursor-pointer hover:border-[#9B2C2C]"
                  style={{
                    backgroundColor: 'var(--bg-paper)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-xs font-semibold">{ent.label}</span>
                    <span
                      className="font-mono-code text-[10px]"
                      style={{
                        color: ent.isCrossDoc
                          ? 'var(--accent-forest)'
                          : 'var(--ink-muted)',
                      }}
                    >
                      {ent.docCount} docs
                    </span>
                  </div>
                  <p
                    className="text-[11px] line-clamp-2"
                    style={{ color: 'var(--ink-muted)' }}
                  >
                    {ent.excerpts.find((e) => e.docId === activeDocHub.docId)?.quote ??
                      ent.excerpts[0]?.quote}
                  </p>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
              {t.kgSelectHint}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {graph.entityNodes
                .filter((e) => e.isCrossDoc)
                .slice(0, 6)
                .map((ent) => (
                  <button
                    key={ent.id}
                    type="button"
                    onClick={() => handleSelectEntity(ent.id)}
                    className="text-left rounded-lg border p-2.5 space-y-1 cursor-pointer hover:border-[#9B2C2C]"
                    style={{
                      backgroundColor: 'var(--bg-paper)',
                      borderColor: 'var(--border-hairline)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold">{ent.label}</span>
                      <span
                        className="font-mono-code text-[10px] px-1.5 py-0.5 rounded"
                        style={{
                          backgroundColor: 'var(--accent-forest-soft)',
                          color: 'var(--accent-forest)',
                        }}
                      >
                        {ent.docCount} docs · {ent.excerpts.length} chunks
                      </span>
                    </div>
                    <div
                      className="font-mono-code text-[10px]"
                      style={{ color: 'var(--ink-muted)' }}
                    >
                      {ent.connectedDocCodes.join(' ↔ ')}
                    </div>
                  </button>
                ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default KnowledgeGraphView;
