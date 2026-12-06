import React, { Suspense, lazy, useState } from 'react';
import {
  CenterWorkspacePane,
  type ActiveHighlight,
} from './CenterWorkspacePane';
import { LeftCorpusPane } from './LeftCorpusPane';
import {
  RightInspectorPane,
  type InspectorTab,
} from './RightInspectorPane';
import { CloseIcon, DownloadIcon, PrinterIcon } from './Icons';

const ChunkingEvalLab = lazy(() => import('./ChunkingEvalLab'));
const CustomDocModal = lazy(() => import('./CustomDocModal'));
const EvalSuitePanel = lazy(() => import('./EvalSuitePanel'));
const KnowledgeGraphView = lazy(() => import('./KnowledgeGraphView'));
const RagSecurityRegressionLab = lazy(() => import('./RagSecurityRegressionLab'));
const StrategyComparatorPanel = lazy(() => import('./StrategyComparatorPanel'));
import { UTF8_BOM, triggerTextDownload } from '../engines/exportUtils';
import type { HybridIndex } from '../engines/hybridRetrievalEngine';
import type { Translations } from '../i18n/translations';
import type {
  ByokSessionConfig,
  ChatTurn,
  ChunkRibbonSegment,
  ChunkingConfig,
  CitationRef,
  CorpusDocument,
  DocumentChunk,
  EvalBenchmarkReport,
  GraphEvidenceExcerpt,
  Locale,
  PiiFinding,
  RetrievalConfig,
  RetrievedChunk,
} from '../types/rag';

export type WorkbenchSectionTab =
  | 'citations'
  | 'compare'
  | 'chunk-lab'
  | 'graph'
  | 'audit-pii'
  | 'red-team-eval';

export interface DeepWorkbenchProps {
  t: Translations;
  locale: Locale;
  activeSection: WorkbenchSectionTab;
  onSectionChange: (next: WorkbenchSectionTab) => void;
  documents: CorpusDocument[];
  indexedDocuments: CorpusDocument[];
  chunks: DocumentChunk[];
  hybridIndex: HybridIndex;
  chunkingConfig: ChunkingConfig;
  onChunkingChange: (next: ChunkingConfig) => void;
  retrievalConfig: RetrievalConfig;
  onRetrievalConfigChange: (next: RetrievalConfig) => void;
  totalIndexMs: number;
  turns: ChatTurn[];
  activeTurn: ChatTurn | null;
  activeTurnId: string | null;
  readerDocId: string | null;
  activeHighlight: ActiveHighlight | null;
  focusReaderToken: number;
  byokConfig: ByokSessionConfig;
  isByokStreaming: boolean;
  onByokConfigChange: (next: ByokSessionConfig) => void;
  onStopByokStreaming: () => void;
  onSubmitQuery: (query: string) => void;
  onSelectTurn: (turnId: string) => void;
  onClickCitation: (citation: CitationRef, turnId: string) => void;
  onJumpToChunk: (chunk: DocumentChunk, citation?: CitationRef) => void;
  onInspectSpan: (highlight: ActiveHighlight) => void;
  onInspectRetrievedChunk: (item: RetrievedChunk) => void;
  onCloseReader: () => void;
  onClearChat: () => void;
  onToggleDocument: (docId: string) => void;
  onDeleteDocument: (docId: string) => void;
  onSelectReadDocument: (docId: string) => void;
  onUploadDocument: (doc: CorpusDocument) => void;
  redactPreIndex: boolean;
  onToggleRedactPreIndex: () => void;
  redactAnswers: boolean;
  onToggleRedactAnswers: () => void;
  blockInjections: boolean;
  onToggleBlockInjections: () => void;
  corpusPiiFindings: Array<{ docCode: string; finding: PiiFinding }>;
  evalReport: EvalBenchmarkReport | null;
  onRunEvalBenchmark: () => void;
  corpusDrawerOpen: boolean;
  onCloseCorpusDrawer: () => void;
  pasteModalOpen: boolean;
  onOpenPasteModal: () => void;
  onClosePasteModal: () => void;
  onPrintAudit: () => void;
}

export const DeepWorkbench: React.FC<DeepWorkbenchProps> = ({
  t,
  locale,
  activeSection,
  onSectionChange,
  documents,
  indexedDocuments,
  chunks,
  hybridIndex,
  chunkingConfig,
  onChunkingChange,
  retrievalConfig,
  onRetrievalConfigChange,
  totalIndexMs,
  turns,
  activeTurn,
  activeTurnId,
  readerDocId,
  activeHighlight,
  focusReaderToken,
  byokConfig,
  isByokStreaming,
  onByokConfigChange,
  onStopByokStreaming,
  onSubmitQuery,
  onSelectTurn,
  onClickCitation,
  onJumpToChunk,
  onInspectSpan,
  onInspectRetrievedChunk,
  onCloseReader,
  onClearChat,
  onToggleDocument,
  onDeleteDocument,
  onSelectReadDocument,
  onUploadDocument,
  redactPreIndex,
  onToggleRedactPreIndex,
  redactAnswers,
  onToggleRedactAnswers,
  blockInjections,
  onToggleBlockInjections,
  corpusPiiFindings,
  evalReport,
  onRunEvalBenchmark,
  corpusDrawerOpen,
  onCloseCorpusDrawer,
  pasteModalOpen,
  onOpenPasteModal,
  onClosePasteModal,
  onPrintAudit,
}) => {
  const [inspectorSubTab, setInspectorSubTab] = useState<InspectorTab>('audit');
  const vi = locale === 'vi';

  const handleInspectGraphExcerpt = (excerpt: GraphEvidenceExcerpt) => {
    onInspectSpan({
      docId: excerpt.docId,
      startOffset: excerpt.startOffset,
      endOffset: excerpt.endOffset,
      heading: excerpt.heading,
    });
    onSectionChange('citations');
  };

  const handleInspectLabChunk = (segment: ChunkRibbonSegment) => {
    onInspectSpan({
      docId: segment.docId,
      startOffset: segment.startOffset,
      endOffset: segment.endOffset,
      heading: segment.heading,
    });
    onSectionChange('citations');
  };

  const handleExportAuditJson = () => {
    const bundle = {
      exportedAt: new Date().toISOString(),
      service: 'VectraDoc AI Enterprise RAG Studio',
      chunkingConfig,
      retrievalConfig,
      corpusStats: {
        activeDocs: documents.filter((d) => d.enabled).length,
        totalDocs: documents.length,
        totalChunks: chunks.length,
        piiFindings: corpusPiiFindings.length,
      },
      activeQuery: activeTurn?.query ?? null,
      faithfulnessScore: activeTurn?.answer.audit.faithfulnessScore ?? null,
      topK: activeTurn?.retrieval.results.map((r, idx) => ({
        rank: idx + 1,
        chunkId: r.chunk.id,
        docCode: r.chunk.docCode,
        bm25Score: r.bm25Score,
        cosineScore: r.cosineScore,
        rrfScore: r.rrfScore,
        rerankScore: r.rerankScore,
      })) ?? [],
    };
    triggerTextDownload(
      'vectradoc-rag-audit-bundle.json',
      UTF8_BOM + JSON.stringify(bundle, null, 2),
      'application/json;charset=utf-8',
    );
  };

  const tabs: ReadonlyArray<{ id: WorkbenchSectionTab; label: string }> = [
    { id: 'citations', label: vi ? 'Trích dẫn & Reader' : 'Citations & Reader' },
    { id: 'compare', label: vi ? 'Ma trận A/B' : '4-Way A/B Matrix' },
    { id: 'chunk-lab', label: vi ? 'Chunking Lab' : 'Chunking Lab' },
    { id: 'graph', label: vi ? 'Đồ thị Tri thức' : 'Knowledge Graph' },
    { id: 'audit-pii', label: vi ? 'Trung thực & PII' : 'Faithfulness & PII' },
    { id: 'red-team-eval', label: vi ? 'Red-Team & Eval' : 'Red-Team & Eval' },
  ];

  return (
    <>
      <section
        id="deep-workbench"
        aria-label={vi ? 'Trạm Phân tích RAG Chuyên sâu' : 'Coupled Hybrid-RAG Deep Workbench'}
        className="w-full border-t"
        style={{
          backgroundColor: 'var(--bg-paper)',
          borderColor: 'var(--border-strong)',
        }}
      >
        {/* Coupled Workbench Top Navigation Strip */}
        <div
          className="no-print px-4 py-3 border-b flex flex-wrap items-center justify-between gap-3"
          style={{
            backgroundColor: 'var(--bg-sheet)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div className="min-w-0">
            <div
              className="font-mono-code text-[10px] font-semibold uppercase tracking-wider"
              style={{ color: 'var(--accent-burgundy)' }}
            >
              {vi ? 'TRẠM PHÂN TÍCH HYBRID-RAG & KIỂM ĐỊNH' : 'COUPLED HYBRID-RAG WORKBENCH'}
            </div>
            <h2 className="font-editorial text-base sm:text-lg font-semibold leading-tight">
              {vi
                ? 'Đọc Dẫn chứng 1:1, So sánh A/B, Chunking Lab, Red-Team & Eval 12 Truy vấn'
                : 'Verbatim Citation Reader, 4-Way A/B Matrix, Chunking Lab, Knowledge Graph & Red-Team'}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {tabs.map((tab) => {
              const active = activeSection === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`workbench-tab-${tab.id}`}
                  onClick={() => onSectionChange(tab.id)}
                  className="px-2.5 py-1.5 rounded-md border text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--accent-burgundy)' : 'var(--bg-paper)',
                    borderColor: active ? 'var(--accent-burgundy)' : 'var(--border-hairline)',
                    color: active ? '#FFFFFF' : 'var(--ink-primary)',
                  }}
                >
                  {tab.label}
                </button>
              );
            })}

            <button
              type="button"
              onClick={handleExportAuditJson}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border text-xs font-medium cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: 'var(--bg-paper)',
                borderColor: 'var(--border-strong)',
                color: 'var(--ink-primary)',
              }}
            >
              <DownloadIcon className="w-3.5 h-3.5 shrink-0" />
              <span>JSON</span>
            </button>
            <button
              type="button"
              onClick={onPrintAudit}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border text-xs font-medium cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: 'var(--bg-paper)',
                borderColor: 'var(--border-strong)',
                color: 'var(--ink-primary)',
              }}
            >
              <PrinterIcon className="w-3.5 h-3.5 shrink-0" />
              <span>A4 PDF</span>
            </button>
          </div>
        </div>

        {/* Active Coupled Analytical Module Canvas */}
        <div className="min-h-[680px] p-3 sm:p-4">
          {activeSection === 'citations' && (
            <div
              className="rounded-xl border overflow-hidden h-[700px]"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <CenterWorkspacePane
                t={t}
                locale={locale}
                turns={turns}
                activeTurnId={activeTurnId}
                retrievalConfig={retrievalConfig}
                onRetrievalConfigChange={onRetrievalConfigChange}
                hybridIndex={hybridIndex}
                blockInjections={blockInjections}
                onToggleBlockInjections={onToggleBlockInjections}
                focusReaderToken={focusReaderToken}
                indexedDocuments={indexedDocuments}
                chunks={chunks}
                activeHighlight={activeHighlight}
                readerDocId={readerDocId}
                byokConfig={byokConfig}
                isByokStreaming={isByokStreaming}
                onByokConfigChange={onByokConfigChange}
                onStopByokStreaming={onStopByokStreaming}
                onSubmitQuery={onSubmitQuery}
                onSelectTurn={onSelectTurn}
                onClickCitation={onClickCitation}
                onJumpToChunk={onJumpToChunk}
                onInspectSpan={onInspectSpan}
                onCloseReader={onCloseReader}
                onClearChat={onClearChat}
              />
            </div>
          )}

          {activeSection === 'compare' && (
            <div
              className="rounded-xl border p-4"
              style={{
                backgroundColor: 'var(--bg-sheet)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <Suspense fallback={<div className="p-6 text-xs font-mono-code" style={{ color: 'var(--ink-muted)' }}>Loading Strategy Comparator...</div>}>
                <StrategyComparatorPanel
                  t={t}
                  hybridIndex={hybridIndex}
                  activeTurn={activeTurn}
                  retrievalConfig={retrievalConfig}
                  redactAnswers={redactAnswers}
                  blockInjections={blockInjections}
                  onApplyPreset={(alpha, enableReranker) =>
                    onRetrievalConfigChange({
                      ...retrievalConfig,
                      alpha,
                      enableReranker,
                    })
                  }
                  onInspectRetrievedChunk={onInspectRetrievedChunk}
                />
              </Suspense>
            </div>
          )}

          {activeSection === 'chunk-lab' && (
            <div
              className="rounded-xl border overflow-hidden min-h-[660px]"
              style={{
                backgroundColor: 'var(--bg-sheet)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <Suspense fallback={<div className="p-6 text-xs font-mono-code" style={{ color: 'var(--ink-muted)' }}>Loading Chunking Eval Lab...</div>}>
                <ChunkingEvalLab
                  t={t}
                  documents={indexedDocuments}
                  retrievalConfig={retrievalConfig}
                  onInspectChunkSpan={handleInspectLabChunk}
                />
              </Suspense>
            </div>
          )}

          {activeSection === 'graph' && (
            <div
              className="rounded-xl border overflow-hidden h-[680px]"
              style={{
                backgroundColor: 'var(--bg-sheet)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <Suspense fallback={<div className="p-6 text-xs font-mono-code" style={{ color: 'var(--ink-muted)' }}>Loading Knowledge Graph...</div>}>
                <KnowledgeGraphView
                  t={t}
                  documents={indexedDocuments}
                  chunks={chunks}
                  onInspectExcerpt={handleInspectGraphExcerpt}
                />
              </Suspense>
            </div>
          )}

          {activeSection === 'audit-pii' && (
            <div
              className="rounded-xl border overflow-hidden h-[680px]"
              style={{
                backgroundColor: 'var(--bg-sheet)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <RightInspectorPane
                t={t}
                activeTab={inspectorSubTab}
                onTabChange={setInspectorSubTab}
                activeTurn={activeTurn}
                hybridIndex={hybridIndex}
                retrievalConfig={retrievalConfig}
                onRetrievalConfigChange={onRetrievalConfigChange}
                onInspectRetrievedChunk={onInspectRetrievedChunk}
                redactPreIndex={redactPreIndex}
                onToggleRedactPreIndex={onToggleRedactPreIndex}
                redactAnswers={redactAnswers}
                onToggleRedactAnswers={onToggleRedactAnswers}
                blockInjections={blockInjections}
                onToggleBlockInjections={onToggleBlockInjections}
                corpusPiiFindings={corpusPiiFindings}
                evalReport={evalReport}
                onRunEvalBenchmark={onRunEvalBenchmark}
              />
            </div>
          )}

          {activeSection === 'red-team-eval' && (
            <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_380px] gap-4">
              <div
                className="rounded-xl border overflow-hidden min-h-[660px]"
                style={{
                  backgroundColor: 'var(--bg-sheet)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <Suspense fallback={<div className="p-6 text-xs font-mono-code" style={{ color: 'var(--ink-muted)' }}>Loading Security Regression Lab...</div>}>
                  <RagSecurityRegressionLab t={t} />
                </Suspense>
              </div>
              <div
                className="rounded-xl border p-4"
                style={{
                  backgroundColor: 'var(--bg-sheet)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <Suspense fallback={<div className="p-6 text-xs font-mono-code" style={{ color: 'var(--ink-muted)' }}>Loading Eval Suite...</div>}>
                  <EvalSuitePanel
                    t={t}
                    evalReport={evalReport}
                    onRunEvalBenchmark={onRunEvalBenchmark}
                  />
                </Suspense>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Expandable Corpus & Chunking Drawer triggered from 44px Left Doc-Rail */}
      {corpusDrawerOpen && (
        <div
          className="no-print fixed inset-0 z-40 flex"
          role="dialog"
          aria-label={t.corpusTitle}
        >
          <div
            className="w-[300px] max-w-[88vw] h-full shadow-2xl flex flex-col scroll-contain"
            style={{ backgroundColor: 'var(--bg-sidebar)' }}
          >
            <div
              className="px-3 py-2 border-b flex items-center justify-between"
              style={{
                backgroundColor: 'var(--bg-sheet)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <span className="font-editorial text-sm font-semibold">{t.corpusTitle}</span>
              <button
                type="button"
                data-testid="close-corpus-drawer-btn"
                onClick={onCloseCorpusDrawer}
                aria-label="Close corpus drawer"
                className="p-1 rounded border cursor-pointer"
                style={{ borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
              >
                <CloseIcon className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex-1 min-h-0">
              <LeftCorpusPane
                t={t}
                documents={documents}
                chunks={chunks}
                chunkingConfig={chunkingConfig}
                indexLatencyMs={totalIndexMs}
                corpusPiiTotal={corpusPiiFindings.length}
                selectedReaderDocId={readerDocId}
                onToggleDocument={onToggleDocument}
                onDeleteDocument={onDeleteDocument}
                onSelectReadDocument={(docId) => {
                  onSelectReadDocument(docId);
                  onCloseCorpusDrawer();
                  onSectionChange('citations');
                }}
                onUploadDocument={onUploadDocument}
                onOpenPasteModal={onOpenPasteModal}
                onChunkingChange={onChunkingChange}
              />
            </div>
          </div>
          <button
            type="button"
            aria-label="Dismiss corpus overlay"
            onClick={onCloseCorpusDrawer}
            className="flex-1 bg-black/35 cursor-pointer"
          />
        </div>
      )}

      {/* Paste Custom Document Modal */}
      {pasteModalOpen && (
        <Suspense fallback={null}>
          <CustomDocModal
            t={t}
            open={pasteModalOpen}
            onClose={onClosePasteModal}
            onIngest={onUploadDocument}
          />
        </Suspense>
      )}
    </>
  );
};

export default DeepWorkbench;
