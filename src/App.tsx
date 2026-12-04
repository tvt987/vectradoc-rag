import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  CenterWorkspacePane,
  type ActiveHighlight,
} from './components/CenterWorkspacePane';
import { HeaderBar } from './components/HeaderBar';
import { LeftCorpusPane } from './components/LeftCorpusPane';
import {
  RightInspectorPane,
  type InspectorTab,
} from './components/RightInspectorPane';

const CustomDocModal = lazy(() => import('./components/CustomDocModal'));
import { BUILT_IN_DOCUMENTS } from './data/corpusDocuments';
import { chunkCorpus } from './engines/chunkingEngine';
import { synthesizeGroundedAnswer } from './engines/citationSynthesisEngine';
import { buildHybridIndex, retrieveHybrid } from './engines/hybridRetrievalEngine';
import { scanAndRedactPii } from './engines/piiGuardEngine';
import { isEditableKeyboardTarget } from './engines/wave9Smoothness';
import { TRANSLATIONS } from './i18n/translations';
import type {
  ByokSessionConfig,
  ChatTurn,
  ChunkingConfig,
  CitationRef,
  CorpusDocument,
  DocumentChunk,
  EvalBenchmarkReport,
  Locale,
  PiiFinding,
  RetrievalConfig,
  RetrievedChunk,
  ThemeMode,
} from './types/rag';

type MobilePane = 'corpus' | 'workspace' | 'inspector';

const INITIAL_HERO_QUERY =
  'SLA p99 latency 45ms Con Cung 5,000 RPS concurrency Redis Lua ROWVERSION containment';

export function App() {
  const [locale, setLocale] = useState<Locale>('en');
  const [theme, setTheme] = useState<ThemeMode>('dark');
  const [mobilePane, setMobilePane] = useState<MobilePane>('workspace');
  const [focusReaderToken, setFocusReaderToken] = useState<number>(0);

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

  // Ephemeral BYOK session config (strictly in React memory, never persisted)
  const [byokConfig, setByokConfig] = useState<ByokSessionConfig>({
    enabled: false,
    provider: 'gemini',
    model: 'gemini-2.0-flash',
    apiKey: '',
  });
  const [isByokStreaming, setIsByokStreaming] = useState<boolean>(false);
  const abortControllerRef = useRef<AbortController | null>(null);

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
  const [shortcutsOpen, setShortcutsOpen] = useState<boolean>(false);

  const t = TRANSLATIONS[locale];

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  // VIP Pro Studio Keyboard Shortcuts (1-5 center tabs, Space play/pause 3D, R reset camera, L EN/VI, ? legend, Escape)
  useEffect(() => {
    const CENTER_MODE_KEYS = ['nebula', 'split', 'graph', 'chunk-lab', 'red-team'] as const;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShortcutsOpen(false);
        setPasteModalOpen(false);
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isEditableKeyboardTarget(e.target)) return;

      if (e.key === '?' || (e.shiftKey && e.key === '/')) {
        e.preventDefault();
        setShortcutsOpen((prev) => !prev);
        return;
      }

      if (e.key >= '1' && e.key <= '5') {
        const mode = CENTER_MODE_KEYS[Number(e.key) - 1];
        if (mode) {
          e.preventDefault();
          setMobilePane('workspace');
          window.dispatchEvent(new CustomEvent('vectradoc:center-mode', { detail: mode }));
        }
        return;
      }

      const lower = e.key.toLowerCase();
      if (lower === 'l') {
        e.preventDefault();
        setLocale((prev) => (prev === 'en' ? 'vi' : 'en'));
        return;
      }
      if (lower === 'r') {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent('vectradoc:reset-camera'));
        return;
      }
      if (e.code === 'Space' || e.key === ' ') {
        const tag = (e.target as HTMLElement | null)?.tagName?.toUpperCase();
        if (tag !== 'BUTTON' && tag !== 'A') {
          e.preventDefault();
          window.dispatchEvent(new CustomEvent('vectradoc:toggle-play'));
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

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

  // Seed initial live query turn once on mount so Frame 1 displays live 3D beams + live Right Inspector telemetry
  const seededInitialTurnRef = useRef(false);
  useEffect(() => {
    if (seededInitialTurnRef.current || hybridIndex.totalDocs === 0) return;
    seededInitialTurnRef.current = true;
    const retrieval = retrieveHybrid(hybridIndex, INITIAL_HERO_QUERY, retrievalConfig);
    const answer = synthesizeGroundedAnswer(INITIAL_HERO_QUERY, retrieval.results, {
      enablePiiGuard: redactAnswers,
      blockPromptInjection: blockInjections,
    });
    const turnId = 'turn-initial-hero';
    setTurns([
      {
        id: turnId,
        timestamp: new Date().toISOString(),
        query: INITIAL_HERO_QUERY,
        retrieval,
        answer,
        synthesisMode: 'extractive',
        isStreaming: false,
      },
    ]);
    setActiveTurnId(turnId);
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
  }, [hybridIndex, retrievalConfig, redactAnswers, blockInjections]);

  // Live re-evaluate active extractive turn when alpha, reranker, chunking, or guard settings change
  useEffect(() => {
    if (!activeTurnId) return;
    setTurns((prev) =>
      prev.map((turn) => {
        if (turn.id !== activeTurnId) return turn;
        if (turn.isStreaming) return turn;
        const retrieval = retrieveHybrid(hybridIndex, turn.query, retrievalConfig);
        if (turn.synthesisMode && turn.synthesisMode !== 'extractive') {
          return { ...turn, retrieval };
        }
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

  const handleStopByokStreaming = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsByokStreaming(false);
  };

  const handleSubmitQuery = (query: string) => {
    const retrieval = retrieveHybrid(hybridIndex, query, retrievalConfig);
    const extractiveAnswer = synthesizeGroundedAnswer(query, retrieval.results, {
      enablePiiGuard: redactAnswers,
      blockPromptInjection: blockInjections,
    });

    const useLiveByok =
      byokConfig.enabled &&
      byokConfig.apiKey.trim().length > 0 &&
      !extractiveAnswer.injectionBlocked &&
      !extractiveAnswer.audit.abstained &&
      retrieval.results.length > 0;

    const turnId = `turn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    const newTurn: ChatTurn = {
      id: turnId,
      timestamp: new Date().toISOString(),
      query,
      retrieval,
      answer: useLiveByok
        ? {
            ...extractiveAnswer,
            segments: [],
            plainText: 'Streaming grounded response...',
          }
        : extractiveAnswer,
      synthesisMode: useLiveByok
        ? byokConfig.provider === 'gemini'
          ? 'byok-gemini'
          : 'byok-openai'
        : 'extractive',
      byokModel: useLiveByok ? byokConfig.model : undefined,
      isStreaming: useLiveByok,
    };

    setTurns((prev) => [...prev, newTurn]);
    setActiveTurnId(turnId);

    // Auto-highlight citation [1] if available for seamless research inspection
    if (extractiveAnswer.citations.length > 0) {
      const first = extractiveAnswer.citations[0];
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

    if (useLiveByok) {
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;
      setIsByokStreaming(true);

      void (async () => {
        try {
          const { streamByokGroundedAnswer } = await import(
            './engines/byokLlmEngine'
          );
          const streamedAnswer = await streamByokGroundedAnswer({
            provider: byokConfig.provider,
            apiKey: byokConfig.apiKey,
            model: byokConfig.model,
            query,
            retrievedChunks: retrieval.results,
            enablePiiGuard: redactAnswers,
            signal: controller.signal,
            onToken: (partial) => {
              setTurns((prev) =>
                prev.map((item) =>
                  item.id === turnId
                    ? {
                        ...item,
                        answer: {
                          ...item.answer,
                          plainText: partial,
                        },
                      }
                    : item
                )
              );
            },
          });

          setTurns((prev) =>
            prev.map((item) =>
              item.id === turnId
                ? {
                    ...item,
                    answer: streamedAnswer,
                    isStreaming: false,
                  }
                : item
            )
          );
        } catch (err) {
          const msg =
            err instanceof Error ? err.message : 'BYOK streaming error';
          setTurns((prev) =>
            prev.map((item) =>
              item.id === turnId
                ? {
                    ...item,
                    answer: extractiveAnswer,
                    synthesisMode: 'extractive',
                    isStreaming: false,
                    byokError: msg,
                  }
                : item
            )
          );
        } finally {
          setIsByokStreaming(false);
          if (abortControllerRef.current === controller) {
            abortControllerRef.current = null;
          }
        }
      })();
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

  const handleJumpToChunk = (chunk: DocumentChunk, citation?: CitationRef) => {
    setReaderDocId(chunk.docId);
    setActiveHighlight({
      docId: chunk.docId,
      startOffset: chunk.startOffset,
      endOffset: chunk.endOffset,
      sentenceStartOffset: citation?.sentenceStartOffset,
      sentenceEndOffset: citation?.sentenceEndOffset,
      citationNumber: citation?.citationNumber,
      heading: chunk.heading,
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
    setFocusReaderToken((n) => n + 1);
    setMobilePane('workspace');
  };

  const handleInspectSpan = (highlight: ActiveHighlight) => {
    setReaderDocId(highlight.docId);
    setActiveHighlight(highlight);
    setFocusReaderToken((n) => n + 1);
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
    setFocusReaderToken((n) => n + 1);
    setMobilePane('workspace');
  };

  const handleRunEvalBenchmark = async () => {
    const [{ runEvalBenchmark }, { EVAL_DATASET_12 }] = await Promise.all([
      import('./engines/evalHarnessEngine'),
      import('./data/evalDataset'),
    ]);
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
        shortcutsOpen={shortcutsOpen}
        onToggleShortcuts={() => setShortcutsOpen((prev) => !prev)}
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
      <div className="flex-1 min-h-0 w-full grid grid-cols-1 lg:grid-cols-[255px_minmax(0,1fr)_350px] overflow-hidden">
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

        {/* Center Pane: Grounded Q&A Chat + Verbatim Citation Passage Reader + Chunk Minimap */}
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
            onRetrievalConfigChange={setRetrievalConfig}
            hybridIndex={hybridIndex}
            blockInjections={blockInjections}
            onToggleBlockInjections={() => setBlockInjections((v) => !v)}
            focusReaderToken={focusReaderToken}
            indexedDocuments={indexedDocuments}
            chunks={chunks}
            activeHighlight={activeHighlight}
            readerDocId={readerDocId}
            byokConfig={byokConfig}
            isByokStreaming={isByokStreaming}
            onByokConfigChange={setByokConfig}
            onStopByokStreaming={handleStopByokStreaming}
            onSubmitQuery={handleSubmitQuery}
            onSelectTurn={setActiveTurnId}
            onClickCitation={handleClickCitation}
            onJumpToChunk={handleJumpToChunk}
            onInspectSpan={handleInspectSpan}
            onCloseReader={() => setReaderDocId(null)}
            onClearChat={() => {
              handleStopByokStreaming();
              setTurns([]);
              setActiveTurnId(null);
              setActiveHighlight(null);
            }}
          />
        </div>

        {/* Right Pane: Retrieval, 4-Way A/B Matrix, Faithfulness Audit, PII Guard & IR Eval Suite */}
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
            hybridIndex={hybridIndex}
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
            onRunEvalBenchmark={() => {
              void handleRunEvalBenchmark();
            }}
          />
        </div>
      </div>

      {/* Studio Keyboard Shortcuts Legend Popover (?) */}
      {shortcutsOpen && (
        <div
          data-testid="shortcuts-legend-panel"
          role="dialog"
          aria-label={locale === 'vi' ? 'Bảng phím tắt Studio' : 'Studio Keyboard Shortcuts'}
          className="no-print fixed bottom-4 right-4 z-50 w-72 max-w-[calc(100vw-2rem)] rounded-xl border p-3.5 shadow-2xl"
          style={{
            backgroundColor: 'var(--bg-sheet)',
            borderColor: 'var(--border-strong)',
            color: 'var(--ink-primary)',
          }}
        >
          <div
            className="mb-2 flex items-center justify-between border-b pb-2"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <span
              className="font-mono-code text-[10.5px] font-semibold uppercase tracking-wider"
              style={{ color: 'var(--accent-burgundy)' }}
            >
              {locale === 'vi' ? 'Phím Tắt Nghiên Cứu' : 'Research Studio Shortcuts'}
            </span>
            <button
              type="button"
              onClick={() => setShortcutsOpen(false)}
              className="rounded border px-1.5 py-0.5 font-mono-code text-[10px] font-semibold cursor-pointer"
              style={{
                borderColor: 'var(--border-hairline)',
                color: 'var(--ink-muted)',
              }}
              aria-label="Close shortcuts"
            >
              ESC
            </button>
          </div>
          <div className="space-y-1.5 font-mono-code text-[11px]">
            {[
              { k: '1-5', d: locale === 'vi' ? 'Chuyển tab 3D / Q&A / Graph / Chunk / Red-Team' : 'Switch 3D / Split / Graph / Chunk / Red-Team' },
              { k: 'Space', d: locale === 'vi' ? 'Chạy / Tạm dừng xoay 3D Nebula' : 'Play / Pause 3D Nebula orbit' },
              { k: 'R', d: locale === 'vi' ? 'Đặt lại góc máy 3D Nebula' : 'Reset 3D Nebula camera' },
              { k: 'L', d: locale === 'vi' ? 'Đổi ngôn ngữ EN / VI' : 'Toggle EN / VI language' },
              { k: '?', d: locale === 'vi' ? 'Hiện / Ẩn bảng phím tắt' : 'Toggle shortcuts legend' },
            ].map((row) => (
              <div key={row.k} className="flex items-center justify-between gap-2">
                <span style={{ color: 'var(--ink-secondary)' }}>{row.d}</span>
                <kbd
                  className="shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold"
                  style={{
                    backgroundColor: 'var(--bg-paper)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--ink-primary)',
                  }}
                >
                  {row.k}
                </kbd>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Lazy-Loaded Paste Custom Document Modal */}
      {pasteModalOpen && (
        <Suspense fallback={null}>
          <CustomDocModal
            t={t}
            open={pasteModalOpen}
            onClose={() => setPasteModalOpen(false)}
            onIngest={handleIngestDocument}
          />
        </Suspense>
      )}
    </div>
  );
}

export default App;
