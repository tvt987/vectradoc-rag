import {
  Suspense,
  lazy,
  startTransition,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { HeaderBar } from './components/HeaderBar';
import { RightHeroInspector } from './components/RightHeroInspector';
import { DocumentIcon, PlusDocIcon } from './components/Icons';
import type { ActiveHighlight } from './components/CenterWorkspacePane';
import type { WorkbenchSectionTab } from './components/DeepWorkbench';
import { BUILT_IN_DOCUMENTS } from './data/corpusDocuments';
import { chunkCorpus } from './engines/chunkingEngine';
import { synthesizeGroundedAnswer } from './engines/citationSynthesisEngine';
import { buildHybridIndex, retrieveHybrid } from './engines/hybridRetrievalEngine';
import { scanAndRedactPii } from './engines/piiGuardEngine';
import {
  buildVectorNebulaSpace,
  evaluateNebulaQuery,
} from './engines/vectorNebula3DEngine';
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
  NebulaChunkNode,
  PiiFinding,
  RetrievalConfig,
  RetrievedChunk,
  ThemeMode,
} from './types/rag';

// T=0 Hero 3D Observatory chunk (1 of <= 4 T=0 eager chunks)
const HnswObservatoryStage = lazy(() => import('./components/HnswObservatoryStage'));
// Single deferred workbench-deep chunk (mounted strictly AFTER initial hero paint!)
const DeepWorkbench = lazy(() => import('./components/DeepWorkbench'));
// Lazy-loaded interactive 4-file Engineering Documentation Dossier Reader
const preloadProjectDocsDrawer = () => import('./components/ProjectDocsDrawer');
const ProjectDocsDrawer = lazy(preloadProjectDocsDrawer);

const INITIAL_HERO_QUERY =
  'SLA p99 latency 45ms Con Cung 5,000 RPS concurrency Redis Lua ROWVERSION containment';

const DOC_RAIL_BADGES: Record<CorpusDocument['category'], string> = {
  architecture: 'RFC',
  compliance: 'PDPD',
  security: 'SOC2',
  finance: '10-K',
  custom: 'DOC',
};

export function App() {
  const [locale, setLocale] = useState<Locale>('en');
  // DARK #4: Espresso-Obsidian, Burnished Terracotta & Warm Ivory-Gold default (squad_11f.md Sec 2/3.6)
  const [theme, setTheme] = useState<ThemeMode>('dark');
  const [mountDeepWorkbench, setMountDeepWorkbench] = useState<boolean>(false);
  const [workbenchSection, setWorkbenchSection] = useState<WorkbenchSectionTab>('citations');
  const [corpusDrawerOpen, setCorpusDrawerOpen] = useState<boolean>(false);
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

  // Observatory 3D State
  const [injectPoison, setInjectPoison] = useState<boolean>(false);
  const [showHnswLayers, setShowHnswLayers] = useState<boolean>(true);
  const [cutawayEnabled, setCutawayEnabled] = useState<boolean>(false);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  // Security & PII Guard toggles
  const [redactPreIndex, setRedactPreIndex] = useState<boolean>(false);
  const [redactAnswers, setRedactAnswers] = useState<boolean>(true);
  const [blockInjections, setBlockInjections] = useState<boolean>(true);

  // Ephemeral BYOK session config
  const [byokConfig, setByokConfig] = useState<ByokSessionConfig>({
    enabled: false,
    provider: 'gemini',
    model: 'gemini-2.0-flash',
    apiKey: '',
  });
  const [isByokStreaming, setIsByokStreaming] = useState<boolean>(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Research turns & inspection state
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [activeTurnId, setActiveTurnId] = useState<string | null>(null);
  const [readerDocId, setReaderDocId] = useState<string | null>(null);
  const [activeHighlight, setActiveHighlight] = useState<ActiveHighlight | null>(null);
  const [evalReport, setEvalReport] = useState<EvalBenchmarkReport | null>(null);
  const [pasteModalOpen, setPasteModalOpen] = useState<boolean>(false);
  const [shortcutsOpen, setShortcutsOpen] = useState<boolean>(false);
  const [docsOpen, setDocsOpen] = useState<boolean>(false);

  // Wave 19 Zero-Lag Concurrent Deferral: keep sliders & search inputs 60 FPS while
  // deferring non-urgent 3D HNSW manifold & deep workbench recomputations.
  const deferredRetrievalConfig = useDeferredValue(retrievalConfig);
  const deferredInjectPoison = useDeferredValue(injectPoison);
  const deferredBlockInjections = useDeferredValue(blockInjections);

  const t = TRANSLATIONS[locale];
  const lightingMode = theme === 'dark' ? 'obsidian' : 'daylight';

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  // Rule 5: Defer workbench-deep & docs chunk fetch until AFTER initial hero paint (<= 2 T=0 eager chunks!)
  useEffect(() => {
    let timerId = 0;
    const rafId = requestAnimationFrame(() => {
      timerId = window.setTimeout(() => {
        setMountDeepWorkbench(true);
        void preloadProjectDocsDrawer();
      }, 240);
    });
    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
    };
  }, []);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  // Keyboard shortcuts (Space pause/play 3D, R reset camera, L EN/VI, ? legend, Escape)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShortcutsOpen(false);
        setPasteModalOpen(false);
        setCorpusDrawerOpen(false);
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isEditableKeyboardTarget(e.target)) return;
      if (document.querySelector('[data-testid="project-docs-drawer"]')) return;

      if (e.key === '?' || (e.shiftKey && e.key === '/')) {
        e.preventDefault();
        setShortcutsOpen((prev) => !prev);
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

  // Corpus PII scan & live indexing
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

  const indexedDocuments = useMemo(() => {
    if (!redactPreIndex) return documents;
    return documents.map((doc) => ({
      ...doc,
      content: scanAndRedactPii(doc.content).redactedText,
    }));
  }, [documents, redactPreIndex]);

  const { chunks, hybridIndex, totalIndexMs } = useMemo(() => {
    const chunked = chunkCorpus(indexedDocuments, chunkingConfig);
    const index = buildHybridIndex(chunked.chunks);
    return {
      chunks: chunked.chunks,
      hybridIndex: index,
      totalIndexMs: Number((chunked.latencyMs + index.buildLatencyMs).toFixed(2)),
    };
  }, [indexedDocuments, chunkingConfig]);

  // Seed initial live query turn once on mount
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

  // Live re-evaluate active extractive turn on deferred parameter changes (zero slider stutter!)
  useEffect(() => {
    if (!activeTurnId) return;
    startTransition(() => {
      setTurns((prev) =>
        prev.map((turn) => {
          if (turn.id !== activeTurnId || turn.isStreaming) return turn;
          const retrieval = retrieveHybrid(hybridIndex, turn.query, deferredRetrievalConfig);
          if (turn.synthesisMode && turn.synthesisMode !== 'extractive') {
            return { ...turn, retrieval };
          }
          const answer = synthesizeGroundedAnswer(turn.query, retrieval.results, {
            enablePiiGuard: redactAnswers,
            blockPromptInjection: deferredBlockInjections,
          });
          return { ...turn, retrieval, answer };
        }),
      );
    });
  }, [hybridIndex, deferredRetrievalConfig, redactAnswers, deferredBlockInjections, activeTurnId]);

  const activeTurn = useMemo(
    () => turns.find((turn) => turn.id === activeTurnId) ?? turns[turns.length - 1] ?? null,
    [turns, activeTurnId],
  );
  const deferredActiveQuery = useDeferredValue(activeTurn?.query ?? INITIAL_HERO_QUERY);

  // Deterministic 3D HNSW Semantic Manifold Snapshot
  const baseSpace = useMemo(
    () => buildVectorNebulaSpace(indexedDocuments, chunks, hybridIndex),
    [indexedDocuments, chunks, hybridIndex],
  );

  const observatorySnapshot = useMemo(
    () =>
      evaluateNebulaQuery(baseSpace, hybridIndex, deferredActiveQuery, {
        alpha: deferredRetrievalConfig.alpha,
        topK: deferredRetrievalConfig.topK,
        rrfK: deferredRetrievalConfig.rrfK,
        enableReranker: deferredRetrievalConfig.enableReranker,
        injectPoison: deferredInjectPoison,
        redTeamShieldStrict: deferredBlockInjections,
      }),
    [
      baseSpace,
      hybridIndex,
      deferredActiveQuery,
      deferredRetrievalConfig.alpha,
      deferredRetrievalConfig.topK,
      deferredRetrievalConfig.rrfK,
      deferredRetrievalConfig.enableReranker,
      deferredInjectPoison,
      deferredBlockInjections,
    ],
  );

  const selectedNode: NebulaChunkNode | null = useMemo(
    () => observatorySnapshot.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [observatorySnapshot.nodes, selectedNodeId],
  );

  const handleStopByokStreaming = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsByokStreaming(false);
  };

  const handleSubmitQuery = (query: string) => {
    startTransition(() => {
      const retrieval = retrieveHybrid(hybridIndex, query, retrievalConfig);
      const extractiveAnswer = synthesizeGroundedAnswer(query, retrieval.results, {
        enablePiiGuard: redactAnswers,
        blockPromptInjection: blockInjections,
      });
      const turnId = `turn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setTurns((prev) => [
        ...prev,
        {
          id: turnId,
          timestamp: new Date().toISOString(),
          query,
          retrieval,
          answer: extractiveAnswer,
          synthesisMode: 'extractive',
          isStreaming: false,
        },
      ]);
      setActiveTurnId(turnId);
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
    });
  };

  const scrollToWorkbenchSection = (section?: WorkbenchSectionTab) => {
    setMountDeepWorkbench(true);
    if (section) setWorkbenchSection(section);
    // Rule 12: smooth scroll ONLY inside explicit user navigation click handlers
    const target = document.getElementById('deep-workbench');
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
    scrollToWorkbenchSection('citations');
  };

  const handleInspectSpan = (highlight: ActiveHighlight) => {
    setReaderDocId(highlight.docId);
    setActiveHighlight(highlight);
    setFocusReaderToken((n) => n + 1);
    setWorkbenchSection('citations');
  };

  const handleToggleDocument = (docId: string) => {
    startTransition(() => {
      setDocuments((prev) =>
        prev.map((d) => (d.id === docId ? { ...d, enabled: !d.enabled } : d)),
      );
    });
  };

  const handleDeleteDocument = (docId: string) => {
    startTransition(() => {
      setDocuments((prev) => prev.filter((d) => d.id !== docId));
      if (readerDocId === docId) {
        setReaderDocId(null);
        setActiveHighlight(null);
      }
    });
  };

  const handleIngestDocument = (doc: CorpusDocument) => {
    startTransition(() => {
      setDocuments((prev) => [doc, ...prev]);
      setReaderDocId(doc.id);
      setActiveHighlight(null);
    });
  };

  const handleChunkingChange = (next: ChunkingConfig) => {
    startTransition(() => {
      setChunkingConfig(next);
    });
  };

  const handleSelectReadDocument = (docId: string) => {
    setReaderDocId(docId);
    if (activeHighlight?.docId !== docId) setActiveHighlight(null);
    setFocusReaderToken((n) => n + 1);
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
      retrievalConfig,
    );
    setEvalReport(report);
  };

  const activeDocCount = documents.filter((d) => d.enabled).length;

  return (
    <div
      className="min-h-screen w-full flex flex-col"
      style={{
        backgroundColor: 'var(--bg-paper)',
        color: 'var(--ink-primary)',
      }}
    >
      {/* Top Compact Masthead (48px <= 52px) */}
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
        docsSlot={
          <>
            <button
              type="button"
              data-testid="project-docs-launcher"
              aria-haspopup="dialog"
              aria-expanded={docsOpen}
              onMouseEnter={() => {
                void preloadProjectDocsDrawer();
              }}
              onFocus={() => {
                void preloadProjectDocsDrawer();
              }}
              onClick={() => setDocsOpen(true)}
              title={
                locale === 'vi'
                  ? 'Mở Hồ Sơ Tài Liệu Kỹ Thuật (4 phần)'
                  : 'Open Engineering Docs & Tech Dossier (4 files)'
              }
              className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-md border text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              style={{
                backgroundColor: docsOpen ? 'var(--accent-burgundy)' : 'var(--accent-burgundy-soft)',
                borderColor: docsOpen ? 'var(--accent-burgundy)' : 'var(--accent-burgundy-border)',
                color: docsOpen ? '#FFFFFF' : 'var(--accent-burgundy)',
              }}
            >
              <svg viewBox="0 0 20 20" fill="none" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
                <path
                  d="M10 5C8.5 3.9 6.2 3.5 3.25 4V15.5C6.2 15 8.5 15.4 10 16.5M10 5C11.5 3.9 13.8 3.5 16.75 4V15.5C13.8 15 11.5 15.4 10 16.5M10 5V16.5"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                />
              </svg>
              <span className="sm:hidden">{locale === 'vi' ? 'Tài Liệu' : 'Docs'}</span>
              <span className="hidden sm:inline">{locale === 'vi' ? 'Tài Liệu Dự Án' : 'Docs & Tech'}</span>
            </button>
            {docsOpen && (
              <Suspense fallback={null}>
                <ProjectDocsDrawer
                  locale={locale}
                  initialOpen
                  hideLauncher
                  onRequestClose={() => setDocsOpen(false)}
                />
              </Suspense>
            )}
          </>
        }
      />

      {/* Primary Hero Band: 44px Collapsed Doc-Rail | >= 74% Unobstructed 3D Observatory | <= 316px Right RRF Studio */}
      <div className="w-full grid grid-cols-1 lg:grid-cols-[44px_minmax(0,1fr)_316px] lg:h-[calc(100vh-48px)] lg:min-h-[640px] lg:max-h-[920px]">
        {/* Squad 11F Section 0: 44px Vertical Collapsed Left Doc-Rail (1-click expand!) */}
        <nav
          aria-label={locale === 'vi' ? 'Thanh Tài liệu Thu gọn' : 'Collapsed Corpus Rail'}
          className="no-print hidden lg:flex flex-col items-center py-2.5 gap-2 border-r shrink-0"
          style={{
            backgroundColor: 'var(--bg-sidebar)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <button
            type="button"
            data-testid="expand-corpus-rail-btn"
            onClick={() => {
              setMountDeepWorkbench(true);
              setCorpusDrawerOpen(true);
            }}
            title={locale === 'vi' ? 'Mở Kho Tài Liệu' : 'Expand Document Corpus'}
            aria-label={locale === 'vi' ? 'Mở Kho Tài Liệu' : 'Expand Document Corpus'}
            className="w-8 h-8 rounded-md border flex items-center justify-center cursor-pointer transition-colors"
            style={{
              backgroundColor: 'var(--bg-sheet)',
              borderColor: 'var(--border-strong)',
              color: 'var(--accent-burgundy)',
            }}
          >
            <DocumentIcon className="w-4 h-4" />
          </button>

          <div className="w-5 h-px" style={{ backgroundColor: 'var(--border-strong)' }} />

          {documents.slice(0, 5).map((doc) => (
            <button
              key={doc.id}
              type="button"
              onClick={() => {
                setMountDeepWorkbench(true);
                handleSelectReadDocument(doc.id);
                setCorpusDrawerOpen(true);
              }}
              title={doc.title}
              className="w-8 h-8 rounded-md border font-mono-code text-[8.5px] font-bold flex items-center justify-center cursor-pointer"
              style={{
                backgroundColor: doc.enabled ? 'var(--bg-sheet)' : 'transparent',
                borderColor:
                  readerDocId === doc.id
                    ? 'var(--accent-burgundy)'
                    : 'var(--border-hairline)',
                color: doc.enabled ? 'var(--ink-primary)' : 'var(--ink-muted)',
              }}
            >
              {DOC_RAIL_BADGES[doc.category]}
            </button>
          ))}

          <button
            type="button"
            data-testid="rail-add-doc-btn"
            onClick={() => {
              setMountDeepWorkbench(true);
              setPasteModalOpen(true);
            }}
            title={t.pasteText}
            aria-label={t.pasteText}
            className="mt-auto w-8 h-8 rounded-md flex items-center justify-center text-white cursor-pointer"
            style={{ backgroundColor: 'var(--accent-burgundy)' }}
          >
            <PlusDocIcon className="w-4 h-4" />
          </button>
        </nav>

        {/* Center Hero 3D Observatory Canvas (>= 75% width × >= 640px desktop!) */}
        <div className="min-w-0 h-[460px] sm:h-[580px] lg:h-full">
          <Suspense
            fallback={
              <div
                className="w-full h-full flex items-center justify-center font-mono-code text-xs"
                style={{ backgroundColor: 'var(--bg-paper)', color: 'var(--ink-muted)' }}
              >
                Initializing 3D Library-Archive HNSW Observatory...
              </div>
            }
          >
            <HnswObservatoryStage
              locale={locale}
              snapshot={observatorySnapshot}
              lightingMode={lightingMode}
              onLightingModeChange={(mode) => setTheme(mode === 'obsidian' ? 'dark' : 'light')}
              cutawayEnabled={cutawayEnabled}
              onToggleCutaway={() => setCutawayEnabled((v) => !v)}
              showHnswLayers={showHnswLayers}
              enableReranker={retrievalConfig.enableReranker}
              selectedNodeId={selectedNodeId}
              onSelectNode={(node) => setSelectedNodeId(node ? node.id : null)}
            />
          </Suspense>
        </div>

        {/* Right Hero Retrieval & RRF Inspector (<= 316px) */}
        <div className="min-w-0 lg:h-full lg:overflow-hidden">
          <RightHeroInspector
            locale={locale}
            snapshot={observatorySnapshot}
            activeTurn={activeTurn}
            retrievalConfig={retrievalConfig}
            onRetrievalConfigChange={setRetrievalConfig}
            injectPoison={injectPoison}
            onToggleInjectPoison={() => setInjectPoison((v) => !v)}
            redTeamShieldStrict={blockInjections}
            onToggleRedTeamShield={() => setBlockInjections((v) => !v)}
            showHnswLayers={showHnswLayers}
            onToggleHnswLayers={() => setShowHnswLayers((v) => !v)}
            cutawayEnabled={cutawayEnabled}
            onToggleCutaway={() => setCutawayEnabled((v) => !v)}
            selectedNode={selectedNode}
            onSelectNode={(node) => setSelectedNodeId(node ? node.id : null)}
            onSubmitQuery={handleSubmitQuery}
            onInspectRetrievedChunk={handleInspectRetrievedChunk}
            onJumpToWorkbench={() => scrollToWorkbenchSection('citations')}
          />
        </div>
      </div>

      {/* Below-the-Fold Deferred Coupled RAG Workbench (ONE single workbench-deep chunk!) */}
      {mountDeepWorkbench ? (
        <Suspense
          fallback={
            <section
              id="deep-workbench"
              className="min-h-[680px] border-t flex items-center justify-center font-mono-code text-xs"
              style={{ borderColor: 'var(--border-hairline)', color: 'var(--ink-muted)' }}
            >
              Loading Coupled Hybrid-RAG Workbench...
            </section>
          }
        >
          <DeepWorkbench
            t={t}
            locale={locale}
            activeSection={workbenchSection}
            onSectionChange={setWorkbenchSection}
            documents={documents}
            indexedDocuments={indexedDocuments}
            chunks={chunks}
            hybridIndex={hybridIndex}
            chunkingConfig={chunkingConfig}
            onChunkingChange={handleChunkingChange}
            retrievalConfig={retrievalConfig}
            onRetrievalConfigChange={setRetrievalConfig}
            totalIndexMs={totalIndexMs}
            turns={turns}
            activeTurn={activeTurn}
            activeTurnId={activeTurn?.id ?? null}
            readerDocId={readerDocId}
            activeHighlight={activeHighlight}
            focusReaderToken={focusReaderToken}
            byokConfig={byokConfig}
            isByokStreaming={isByokStreaming}
            onByokConfigChange={setByokConfig}
            onStopByokStreaming={handleStopByokStreaming}
            onSubmitQuery={handleSubmitQuery}
            onSelectTurn={setActiveTurnId}
            onClickCitation={handleClickCitation}
            onJumpToChunk={handleJumpToChunk}
            onInspectSpan={handleInspectSpan}
            onInspectRetrievedChunk={handleInspectRetrievedChunk}
            onCloseReader={() => setReaderDocId(null)}
            onClearChat={() => {
              handleStopByokStreaming();
              setTurns([]);
              setActiveTurnId(null);
              setActiveHighlight(null);
            }}
            onToggleDocument={handleToggleDocument}
            onDeleteDocument={handleDeleteDocument}
            onSelectReadDocument={handleSelectReadDocument}
            onUploadDocument={handleIngestDocument}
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
            corpusDrawerOpen={corpusDrawerOpen}
            onCloseCorpusDrawer={() => setCorpusDrawerOpen(false)}
            pasteModalOpen={pasteModalOpen}
            onOpenPasteModal={() => setPasteModalOpen(true)}
            onClosePasteModal={() => setPasteModalOpen(false)}
            onPrintAudit={() => window.print()}
          />
        </Suspense>
      ) : (
        <section
          id="deep-workbench"
          className="min-h-[680px] border-t"
          style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-paper)' }}
        />
      )}

      {/* Shortcuts Popover (?) */}
      {shortcutsOpen && (
        <div
          data-testid="shortcuts-legend-panel"
          role="dialog"
          aria-label={locale === 'vi' ? 'Phím tắt Studio' : 'Studio Keyboard Shortcuts'}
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
              {locale === 'vi' ? 'Phím Tắt Studio' : 'Observatory Shortcuts'}
            </span>
            <button
              type="button"
              onClick={() => setShortcutsOpen(false)}
              className="rounded border px-1.5 py-0.5 font-mono-code text-[10px] font-semibold cursor-pointer"
              style={{ borderColor: 'var(--border-hairline)', color: 'var(--ink-muted)' }}
            >
              ESC
            </button>
          </div>
          <div className="space-y-1.5 font-mono-code text-[11px]">
            {[
              { k: 'Space', d: locale === 'vi' ? 'Tạm dừng / Xoay 3D' : 'Pause / Orbit 3D' },
              { k: 'R', d: locale === 'vi' ? 'Đặt lại góc máy' : 'Reset 3D camera' },
              { k: 'Ctrl+Wheel', d: locale === 'vi' ? 'Thu phóng 3D' : 'Zoom 3D stage' },
              { k: 'L', d: locale === 'vi' ? 'Đổi ngôn ngữ EN / VI' : 'Toggle EN / VI' },
              { k: '?', d: locale === 'vi' ? 'Bảng phím tắt' : 'Toggle shortcuts' },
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
    </div>
  );
}

export default App;
