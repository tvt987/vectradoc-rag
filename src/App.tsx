import { useEffect, useMemo, useState } from 'react';
import {
  CenterWorkspacePane,
  type ActiveHighlight,
} from './components/CenterWorkspacePane';
import { CustomDocModal } from './components/CustomDocModal';
import { HeaderBar } from './components/HeaderBar';
import { LeftCorpusPane } from './components/LeftCorpusPane';
import {
  RightInspectorPane,
  type InspectorTab,
} from './components/RightInspectorPane';
import { BUILT_IN_DOCUMENTS } from './data/corpusDocuments';
import { EVAL_DATASET_12 } from './data/evalDataset';
import { chunkCorpus } from './engines/chunkingEngine';
import { synthesizeGroundedAnswer } from './engines/citationSynthesisEngine';
import { runEvalBenchmark } from './engines/evalHarnessEngine';
import { buildHybridIndex, retrieveHybrid } from './engines/hybridRetrievalEngine';
import { scanAndRedactPii } from './engines/piiGuardEngine';
import { TRANSLATIONS } from './i18n/translations';
import type {
  ChatTurn,
  ChunkingConfig,
  CitationRef,
  CorpusDocument,
  EvalBenchmarkReport,
  Locale,
  PiiFinding,
  RetrievalConfig,
  RetrievedChunk,
  ThemeMode,
} from './types/rag';

type MobilePane = 'corpus' | 'workspace' | 'inspector';

export function App() {
  const [locale, setLocale] = useState<Locale>('en');
  const [theme, setTheme] = useState<ThemeMode>('light');
  const [mobilePane, setMobilePane] = useState<MobilePane>('workspace');

  const [documents, setDocuments] = useState<CorpusDocument[]>(BUILT_IN_DOCUMENTS);
  const [chunkingConfig, setChunkingConfig] = useState<ChunkingConfig>({
    strategy: 'recursive-paragraph',
    chunkSize: 160,
    overlap: 30,
  });

  const [retrievalConfig, setRetrievalConfig] = useState<RetrievalConfig>({
    alpha: 0.5,
    topK: 5,
    rrfK: 60,
    enableReranker: true,
  });

  // Security & PII Guard toggles
  const [redactPreIndex, setRedactPreIndex] = useState<boolean>(false);
  const [redactAnswers, setRedactAnswers] = useState<boolean>(true);
  const [blockInjections, setBlockInjections] = useState<boolean>(true);

  // Workspace interactive states
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [activeTurnId, setActiveTurnId] = useState<string | null>(null);
  const [readerDocId, setReaderDocId] = useState<string | null>(null);
  const [activeHighlight, setActiveHighlight] = useState<ActiveHighlight | null>(
    null
  );
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('retrieval');
  const [evalReport, setEvalReport] = useState<EvalBenchmarkReport | null>(null);
  const [pasteModalOpen, setPasteModalOpen] = useState<boolean>(false);

  const t = TRANSLATIONS[locale];

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  // Scan raw active documents for PII ledger visibility
  const corpusPiiFindings = useMemo(() => {
    const all: Array<{ docCode: string; finding: PiiFinding }> = [];
    for (const doc of documents) {
      if (!doc.enabled) continue;
      const scan = scanAndRedactPii(doc.content);
      for (const finding of scan.findings) {
        all.push({ docCode: doc.code, finding });
      }
    }
    return all;
  }, [documents]);

  // Produce documents fed to chunker & passage reader (ensures exact offset 1:1 parity)
  const indexedDocuments = useMemo(() => {
    if (!redactPreIndex) return documents;
    return documents.map((doc) => ({
      ...doc,
      content: scanAndRedactPii(doc.content).redactedText,
    }));
  }, [documents, redactPreIndex]);

  // Live deterministic chunking + Hybrid BM25 + Cosine Vector index build
  const { chunks, hybridIndex, totalIndexMs } = useMemo(() => {
    const chunked = chunkCorpus(indexedDocuments, chunkingConfig);
    const index = buildHybridIndex(chunked.chunks);
    return {
      chunks: chunked.chunks,
      hybridIndex: index,
      totalIndexMs: Number((chunked.latencyMs + index.buildLatencyMs).toFixed(2)),
    };
  }, [indexedDocuments, chunkingConfig]);

  // Live re-evaluate active turn when alpha, reranker, chunking, or guard settings change
  useEffect(() => {
    if (!activeTurnId) return;
    setTurns((prev) =>
      prev.map((turn) => {
        if (turn.id !== activeTurnId) return turn;
        const retrieval = retrieveHybrid(hybridIndex, turn.query, retrievalConfig);
        const answer = synthesizeGroundedAnswer(turn.query, retrieval.results, {
          enablePiiGuard: redactAnswers,
          blockPromptInjection: blockInjections,
        });
        return { ...turn, retrieval, answer };
      })
    );
  }, [
    hybridIndex,
    retrievalConfig,
    redactAnswers,
    blockInjections,
    activeTurnId,
  ]);

  const activeTurn = useMemo(
    () => turns.find((turn) => turn.id === activeTurnId) ?? turns[turns.length - 1] ?? null,
    [turns, activeTurnId]
  );

  const handleSubmitQuery = (query: string) => {
    const retrieval = retrieveHybrid(hybridIndex, query, retrievalConfig);
    const answer = synthesizeGroundedAnswer(query, retrieval.results, {
      enablePiiGuard: redactAnswers,
      blockPromptInjection: blockInjections,
    });

    const newTurn: ChatTurn = {
      id: `turn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      query,
      retrieval,
      answer,
    };

    setTurns((prev) => [...prev, newTurn]);
    setActiveTurnId(newTurn.id);

    // Auto-highlight citation [1] if available for seamless research inspection
    if (answer.citations.length > 0) {
      const first = answer.citations[0];
      setReaderDocId(first.docId);
      setActiveHighlight({
        docId: first.docId,
        startOffset: first.startOffset,
        endOffset: first.endOffset,
        sentenceStartOffset: first.sentenceStartOffset,
        sentenceEndOffset: first.sentenceEndOffset,
        citationNumber: first.citationNumber,
        heading: first.heading,
      });
    }
  };

  const handleClickCitation = (citation: CitationRef, turnId: string) => {
    setActiveTurnId(turnId);
    setReaderDocId(citation.docId);
    setActiveHighlight({
      docId: citation.docId,
      startOffset: citation.startOffset,
      endOffset: citation.endOffset,
      sentenceStartOffset: citation.sentenceStartOffset,
      sentenceEndOffset: citation.sentenceEndOffset,
      citationNumber: citation.citationNumber,
      heading: citation.heading,
    });
  };

  const handleInspectRetrievedChunk = (item: RetrievedChunk) => {
    setReaderDocId(item.chunk.docId);
    setActiveHighlight({
      docId: item.chunk.docId,
      startOffset: item.chunk.startOffset,
      endOffset: item.chunk.endOffset,
      heading: item.chunk.heading,
    });
    setMobilePane('workspace');
  };

  const handleToggleDocument = (docId: string) => {
    setDocuments((prev) =>
      prev.map((d) => (d.id === docId ? { ...d, enabled: !d.enabled } : d))
    );
  };

  const handleDeleteDocument = (docId: string) => {
    setDocuments((prev) => prev.filter((d) => d.id !== docId));
    if (readerDocId === docId) {
      setReaderDocId(null);
      setActiveHighlight(null);
    }
  };

  const handleIngestDocument = (doc: CorpusDocument) => {
    setDocuments((prev) => [doc, ...prev]);
    setReaderDocId(doc.id);
    setActiveHighlight(null);
    setMobilePane('workspace');
  };

  const handleSelectReadDocument = (docId: string) => {
    setReaderDocId(docId);
    if (activeHighlight?.docId !== docId) {
      setActiveHighlight(null);
    }
    setMobilePane('workspace');
  };

  const handleRunEvalBenchmark = () => {
    const report = runEvalBenchmark(
      hybridIndex,
      EVAL_DATASET_12,
      chunkingConfig,
      retrievalConfig
    );
    setEvalReport(report);
  };

  const activeDocCount = documents.filter((d) => d.enabled).length;

  return (
    <div
      className="h-screen w-full flex flex-col overflow-hidden"
      style={{
        backgroundColor: 'var(--bg-paper)',
        color: 'var(--ink-primary)',
      }}
    >
      {/* Top Editorial Masthead */}
      <HeaderBar
        t={t}
        locale={locale}
        onLocaleChange={setLocale}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
        activeDocCount={activeDocCount}
        totalDocCount={documents.length}
        chunkCount={chunks.length}
        indexLatencyMs={totalIndexMs}
        piiGuardActive={redactPreIndex || redactAnswers || blockInjections}
        onPrint={() => window.print()}
      />

      {/* Mobile 3-Pane Navigation Bar (< lg) */}
      <div
        className="no-print lg:hidden shrink-0 grid grid-cols-3 border-b text-xs font-semibold"
        style={{
          backgroundColor: 'var(--bg-sidebar)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        {(
          [
            ['corpus', t.mobileTabCorpus],
            ['workspace', t.mobileTabWorkspace],
            ['inspector', t.mobileTabInspector],
          ] as const
        ).map(([pane, label]) => (
          <button
            key={pane}
            type="button"
            data-testid={`mobile-pane-${pane}`}
            onClick={() => setMobilePane(pane)}
            className="py-2.5 text-center border-b-2 transition-colors cursor-pointer"
            style={{
              borderBottomColor:
                mobilePane === pane ? 'var(--accent-burgundy)' : 'transparent',
              color:
                mobilePane === pane
                  ? 'var(--accent-burgundy)'
                  : 'var(--ink-muted)',
              backgroundColor:
                mobilePane === pane ? 'var(--bg-sheet)' : 'transparent',
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Main 3-Pane Desktop Research Split / Responsive Mobile Single Pane */}
      <div className="flex-1 min-h-0 w-full grid grid-cols-1 lg:grid-cols-[290px_minmax(0,1fr)_370px] overflow-hidden">
        {/* Left Pane: Document Corpus & Chunking Settings */}
        <div
          className={`${
            mobilePane === 'corpus' ? 'flex' : 'hidden'
          } lg:flex flex-col min-h-0 min-w-0 overflow-hidden`}
        >
          <LeftCorpusPane
            t={t}
            documents={documents}
            chunks={chunks}
            chunkingConfig={chunkingConfig}
            indexLatencyMs={totalIndexMs}
            corpusPiiTotal={corpusPiiFindings.length}
            selectedReaderDocId={readerDocId}
            onToggleDocument={handleToggleDocument}
            onDeleteDocument={handleDeleteDocument}
            onSelectReadDocument={handleSelectReadDocument}
            onUploadDocument={handleIngestDocument}
            onOpenPasteModal={() => setPasteModalOpen(true)}
            onChunkingChange={setChunkingConfig}
          />
        </div>

        {/* Center Pane: Grounded Q&A Chat + Verbatim Citation Passage Reader */}
        <div
          className={`${
            mobilePane === 'workspace' ? 'flex' : 'hidden'
          } lg:flex flex-col min-h-0 min-w-0 overflow-hidden`}
        >
          <CenterWorkspacePane
            t={t}
            locale={locale}
            turns={turns}
            activeTurnId={activeTurn?.id ?? null}
            retrievalConfig={retrievalConfig}
            indexedDocuments={indexedDocuments}
            activeHighlight={activeHighlight}
            readerDocId={readerDocId}
            onSubmitQuery={handleSubmitQuery}
            onSelectTurn={setActiveTurnId}
            onClickCitation={handleClickCitation}
            onCloseReader={() => setReaderDocId(null)}
            onClearChat={() => {
              setTurns([]);
              setActiveTurnId(null);
              setActiveHighlight(null);
            }}
          />
        </div>

        {/* Right Pane: Live Retrieval, Faithfulness Audit, PII Guard & IR Eval Suite */}
        <div
          className={`${
            mobilePane === 'inspector' ? 'flex' : 'hidden'
          } lg:flex flex-col min-h-0 min-w-0 overflow-hidden`}
        >
          <RightInspectorPane
            t={t}
            activeTab={inspectorTab}
            onTabChange={setInspectorTab}
            activeTurn={activeTurn}
            retrievalConfig={retrievalConfig}
            onRetrievalConfigChange={setRetrievalConfig}
            onInspectRetrievedChunk={handleInspectRetrievedChunk}
            redactPreIndex={redactPreIndex}
            onToggleRedactPreIndex={() => setRedactPreIndex((v) => !v)}
            redactAnswers={redactAnswers}
            onToggleRedactAnswers={() => setRedactAnswers((v) => !v)}
            blockInjections={blockInjections}
            onToggleBlockInjections={() => setBlockInjections((v) => !v)}
            corpusPiiFindings={corpusPiiFindings}
            evalReport={evalReport}
            onRunEvalBenchmark={handleRunEvalBenchmark}
          />
        </div>
      </div>

      {/* Paste Custom Document Modal */}
      <CustomDocModal
        t={t}
        open={pasteModalOpen}
        onClose={() => setPasteModalOpen(false)}
        onIngest={handleIngestDocument}
      />
    </div>
  );
}

export default App;
