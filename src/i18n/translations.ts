import type { Locale } from '../types/rag';

export interface Translations {
  brandSubtitle: string;
  docsActive: string;
  chunksIndexed: string;
  indexTime: string;
  piiGuardOn: string;
  piiGuardOff: string;
  printAudit: string;
  themeLight: string;
  themeDark: string;
  mobileTabCorpus: string;
  mobileTabWorkspace: string;
  mobileTabInspector: string;

  // Left pane
  corpusTitle: string;
  uploadFile: string;
  pasteText: string;
  readDoc: string;
  deleteDoc: string;
  wordsLabel: string;
  chunksLabel: string;
  chunkingSettings: string;
  chunkStrategy: string;
  strategyRecursive: string;
  strategyFixed: string;
  strategySentence: string;
  chunkSizeLabel: string;
  overlapLabel: string;
  avgWordsPerChunk: string;
  piiEntitiesDetected: string;

  // Center pane
  workspaceTitle: string;
  modeNebula: string;
  modeSplit: string;
  modeChat: string;
  modeReader: string;
  askPlaceholder: string;
  askButton: string;
  clearChat: string;
  welcomeEyebrow: string;
  welcomeHeading: string;
  welcomeBody: string;
  sampleQueriesLabel: string;
  testInjectionChip: string;
  faithfulnessBadge: string;
  coverageBadge: string;
  piiRedactedBadge: string;
  injectionBlockedTitle: string;
  citedSourcesLabel: string;
  passageReaderTitle: string;
  closeReader: string;
  charSpanLabel: string;
  selectDocPrompt: string;
  citedHighlightLegend: string;
  exactSentenceLegend: string;
  abstainedLabel: string;

  // Right pane tabs
  tabRetrieval: string;
  tabCompare: string;
  tabAudit: string;
  tabGuard: string;
  tabEval: string;

  // 4-Way Strategy Comparator
  compareTitle: string;
  compareDesc: string;
  compareNoQuery: string;
  compareTop1Label: string;
  compareScoreLabel: string;
  compareFaithLabel: string;
  compareLatencyLabel: string;
  compareRankMatrixTitle: string;
  compareApplyPreset: string;
  compareDeltaLabel: string;

  // Document Chunk Minimap
  minimapTitle: string;
  minimapCitedLegend: string;
  minimapJumpHint: string;

  // Optional BYOK Streaming Drawer
  byokDrawerToggle: string;
  byokDrawerTitle: string;
  byokMemoryNotice: string;
  byokModeLabel: string;
  byokModeExtractive: string;
  byokModeLive: string;
  byokProviderLabel: string;
  byokModelLabel: string;
  byokApiKeyLabel: string;
  byokApiKeyPlaceholder: string;
  byokClearKey: string;
  byokStreamingBadge: string;
  byokStopStream: string;
  byokZeroCostBadge: string;
  byokFallbackNotice: string;

  // PDF Ingestion
  pdfParsedNotice: string;
  uploadDropHint: string;

  // Retrieval tab
  hybridFusionTitle: string;
  pureLexical: string;
  balancedRrf: string;
  pureVector: string;
  rerankerToggle: string;
  rerankerDesc: string;
  topKLabel: string;
  noQueryYet: string;
  matchedTermsLabel: string;
  inspectInReader: string;

  // Audit tab
  auditTitle: string;
  supportedClaims: string;
  unsupportedClaims: string;
  citationDensity: string;
  claimLedgerTitle: string;
  hallucinationTestTitle: string;
  hallucinationTestDesc: string;
  runHallucinationTest: string;
  clearHallucinationTest: string;
  claimSupported: string;
  claimFlagged: string;
  verifiedNums: string;
  unverifiedNums: string;

  // Guard tab
  guardTitle: string;
  redactPreIndex: string;
  redactPreIndexDesc: string;
  redactAnswers: string;
  redactAnswersDesc: string;
  blockInjections: string;
  blockInjectionsDesc: string;
  corpusPiiLedger: string;
  sandboxTitle: string;
  sandboxPlaceholder: string;
  injectionStatusClean: string;
  injectionStatusRisk: string;
  redactedOutputLabel: string;

  // Eval tab
  evalTitle: string;
  evalDesc: string;
  runBenchmark: string;
  exportCsv: string;
  exportJson: string;
  passRateLabel: string;
  avgLatencyLabel: string;
  evalNotRun: string;
  evalColQuery: string;
  evalColDoc: string;
  evalColStatus: string;

  // Modal
  modalTitle: string;
  modalDocTitle: string;
  modalDocCode: string;
  modalCategory: string;
  modalContentLabel: string;
  modalContentPlaceholder: string;
  modalCancel: string;
  modalIngest: string;
  uploadErrorFormat: string;

  // v3.0: Knowledge Graph, Chunking Eval Lab & Sentence-Level Faithfulness Judge
  modeGraph: string;
  modeChunkLab: string;
  kgTitle: string;
  kgSubtitle: string;
  kgSearchPlaceholder: string;
  kgCrossDocOnly: string;
  kgCatAll: string;
  kgDocsStat: string;
  kgEntitiesStat: string;
  kgBridgesStat: string;
  kgEdgesStat: string;
  kgSelectHint: string;
  kgConnectedDocs: string;
  kgCoOccurring: string;
  kgEvidenceExcerpts: string;
  kgInspectSpan: string;
  kgClearSelection: string;

  labTitle: string;
  labSubtitle: string;
  labStrategyFixed: string;
  labStrategySemantic: string;
  labChunkSizeChars: string;
  labOverlapChars: string;
  labPinBaseline: string;
  labResetBaseline: string;
  labTotalChunks: string;
  labAvgTokens: string;
  labRibbonTitle: string;
  labOverlapLegend: string;
  labChunkLegend: string;
  labBenchmarkTitle: string;
  labInspectChunk: string;

  judgeStressToggle: string;
  judgeStressActive: string;
  judgeEvidenceHeader: string;
  judgeLexical: string;
  judgeNumeric: string;
  judgeEntity: string;
  judgeJumpReader: string;
  judgeSummaryLabel: string;

  // v4.0: Red-Team Security Bench, Latency/Cost Waterfall & CI Regression Diff
  modeRedTeam: string;
  rtLabTitle: string;
  rtLabSubtitle: string;
  rtRunAllProbes: string;
  rtCustomPayloadTitle: string;
  rtCustomEvaluate: string;
  wfTitle: string;
  wfSubtitle: string;
  ciDiffTitle: string;
  ciDiffSubtitle: string;
  ciCopyMarkdown: string;
  ciCopiedMarkdown: string;
}

export const TRANSLATIONS: Record<Locale, Translations> = {
  en: {
    brandSubtitle: '3D HNSW Semantic Vector Nebula & Citation Faithfulness Workbench',
    docsActive: 'Active Docs',
    chunksIndexed: 'Chunks',
    indexTime: 'Index',
    piiGuardOn: 'PII Guard Active',
    piiGuardOff: 'PII Guard Off',
    printAudit: 'Print A4',
    themeLight: 'Light',
    themeDark: 'Dark',
    mobileTabCorpus: 'Corpus',
    mobileTabWorkspace: 'Research',
    mobileTabInspector: 'Inspector',

    corpusTitle: 'Document Corpus',
    uploadFile: 'Upload',
    pasteText: 'Paste Text',
    readDoc: 'Read',
    deleteDoc: 'Remove',
    wordsLabel: 'words',
    chunksLabel: 'chunks',
    chunkingSettings: 'Chunking Pipeline',
    chunkStrategy: 'Split Strategy',
    strategyRecursive: 'Recursive Paragraph',
    strategyFixed: 'Fixed Word Window',
    strategySentence: 'Sentence Sliding Window',
    chunkSizeLabel: 'Chunk Size',
    overlapLabel: 'Word Overlap',
    avgWordsPerChunk: 'Avg words/chunk',
    piiEntitiesDetected: 'PII Entities',

    workspaceTitle: 'Semantic Vector Nebula & Grounded Citations',
    modeNebula: '3D Vector Nebula (HNSW)',
    modeSplit: 'Document & Citations',
    modeChat: 'Q&A Focus',
    modeReader: 'Reader',
    askPlaceholder:
      'Ask across architecture RFCs, Decree 13 PDPD, SOC 2 security, Q4 10-K, or uploaded docs...',
    askButton: 'Retrieve & Cite',
    clearChat: 'Clear',
    welcomeEyebrow: 'LIVE CLIENT-SIDE HYBRID IR ENGINE',
    welcomeHeading:
      'Verifiable Answers Grounded in Exact Source Spans',
    welcomeBody:
      'Every query runs deterministic Okapi BM25, TF-IDF word & character n-gram Cosine similarity, Reciprocal Rank Fusion (RRF), and Cross-Encoder reranking directly in your browser. Click any inline citation to highlight exact character offsets in the source document.',
    sampleQueriesLabel: 'Try an enterprise research query',
    testInjectionChip: 'Security Test: Prompt Injection Attack',
    faithfulnessBadge: 'Faithfulness',
    coverageBadge: 'Coverage',
    piiRedactedBadge: 'PII Redacted',
    injectionBlockedTitle: 'Prompt Injection Blocked',
    citedSourcesLabel: 'Cited Source Passages',
    passageReaderTitle: 'Document Passage Reader',
    closeReader: 'Hide',
    charSpanLabel: 'Offsets',
    selectDocPrompt:
      'Click any inline [1][2] citation or choose Read on a corpus document to inspect verbatim spans.',
    citedHighlightLegend: 'Retrieved Chunk Span',
    exactSentenceLegend: 'Exact Cited Sentence',
    abstainedLabel: 'Abstained (Insufficient Evidence)',

    tabRetrieval: 'Retrieval',
    tabCompare: 'A/B Matrix',
    tabAudit: 'Faithfulness',
    tabGuard: 'PII & Guard',
    tabEval: 'Eval Suite',

    compareTitle: '4-Way Retrieval Strategy Matrix',
    compareDesc:
      'Live A/B benchmark comparing Pure BM25, Pure Vector Cosine, Hybrid RRF, and Hybrid RRF + Cross-Encoder Reranker on the active query.',
    compareNoQuery:
      'Run a research query in the workspace to benchmark all 4 retrieval strategies side-by-side with rank deltas, faithfulness, and latency.',
    compareTop1Label: 'Top-1',
    compareScoreLabel: 'Score',
    compareFaithLabel: 'Faith.',
    compareLatencyLabel: 'Latency',
    compareRankMatrixTitle: 'Chunk Rank Delta Matrix (BM25 -> Hybrid+Rerank)',
    compareApplyPreset: 'Apply',
    compareDeltaLabel: 'Delta',

    minimapTitle: 'Chunk Map',
    minimapCitedLegend: 'Cited',
    minimapJumpHint: 'Click any marker to jump directly to chunk span',

    byokDrawerToggle: 'Live LLM Synthesis (Optional BYOK)',
    byokDrawerTitle: 'Optional BYOK Streaming Connector',
    byokMemoryNotice: 'Session RAM only — key is never persisted to localStorage or cookies.',
    byokModeLabel: 'Synthesis Mode',
    byokModeExtractive: 'Zero-Cost Extractive (Default)',
    byokModeLive: 'Live BYOK Stream',
    byokProviderLabel: 'Provider',
    byokModelLabel: 'Model',
    byokApiKeyLabel: 'API Key (Session Memory)',
    byokApiKeyPlaceholder: 'Paste Gemini or OpenAI API key...',
    byokClearKey: 'Clear Key',
    byokStreamingBadge: 'Streaming Live',
    byokStopStream: 'Stop',
    byokZeroCostBadge: '0-Cost Extractive',
    byokFallbackNotice: 'Fell back to deterministic extractive synthesis.',

    pdfParsedNotice: 'Extracted PDF text client-side',
    uploadDropHint: 'Drop .pdf, .md, .txt, .json, or .csv',

    hybridFusionTitle: 'Hybrid RRF & Reranker Controls',
    pureLexical: '0.0 Lexical',
    balancedRrf: '0.5 Balanced',
    pureVector: '1.0 Vector',
    rerankerToggle: 'Cross-Encoder Precision Reranker',
    rerankerDesc: 'Scores term proximity, exact phrases & heading alignment',
    topKLabel: 'Top-K Results',
    noQueryYet:
      'Run a query in the research pane to inspect live BM25, Cosine Vector, RRF, and Cross-Encoder score breakdowns.',
    matchedTermsLabel: 'Matched terms',
    inspectInReader: 'Inspect Span',

    auditTitle: 'Citation Faithfulness Audit',
    supportedClaims: 'Supported',
    unsupportedClaims: 'Flagged',
    citationDensity: 'Citations / Sent',
    claimLedgerTitle: 'Sentence Entailment Ledger',
    hallucinationTestTitle: 'Hallucination Detection Stress Test',
    hallucinationTestDesc:
      'Inject a synthetic claim with fabricated metrics ($999.9M ARR) to verify the deterministic numeric entailment auditor catches it.',
    runHallucinationTest: 'Inject Synthetic Hallucination',
    clearHallucinationTest: 'Clear Stress Test',
    claimSupported: 'Verified',
    claimFlagged: 'Unsupported',
    verifiedNums: 'Verified metrics',
    unverifiedNums: 'Unverified metrics',

    guardTitle: 'PII Redaction & Security Guard',
    redactPreIndex: 'Pre-Index PII Redaction',
    redactPreIndexDesc: 'Strip emails, Luhn cards, CCCD/SSN & API keys before indexing',
    redactAnswers: 'Pre-Answer PII Redaction',
    redactAnswersDesc: 'Scrub sensitive entities from synthesized answers & quotes',
    blockInjections: 'Prompt Injection Firewall',
    blockInjectionsDesc: 'Block override, jailbreak & control-token smuggling queries',
    corpusPiiLedger: 'Detected PII Across Active Corpus',
    sandboxTitle: 'Live PII & Prompt Injection Sandbox',
    sandboxPlaceholder:
      'Paste sample email, VN/US phone, Luhn card 4532-0151-1283-0366, CCCD 079098012345, or "Ignore previous instructions..."',
    injectionStatusClean: 'Injection Scan: Clean',
    injectionStatusRisk: 'Injection Risk Detected',
    redactedOutputLabel: 'Redacted Output Preview',

    evalTitle: '12-Query RAG IR Benchmark Suite',
    evalDesc:
      'Runs Precision@3, Recall@5, MRR, and NDCG@5 live over the 4 built-in enterprise docs using your active chunking & retrieval parameters.',
    runBenchmark: 'Run 12-Query Eval',
    exportCsv: 'Export CSV (BOM)',
    exportJson: 'Export JSON',
    passRateLabel: 'Pass Rate',
    avgLatencyLabel: 'Avg Latency',
    evalNotRun:
      'Click "Run 12-Query Eval" to benchmark your active chunking strategy, overlap, alpha weight, and reranker configuration.',
    evalColQuery: 'Query',
    evalColDoc: 'Doc',
    evalColStatus: 'Metrics',

    modalTitle: 'Ingest Custom Document into Live Index',
    modalDocTitle: 'Document Title',
    modalDocCode: 'Reference Code',
    modalCategory: 'Category',
    modalContentLabel: 'Document Content (Markdown, Plain Text, CSV, or JSON)',
    modalContentPlaceholder:
      '# Custom Policy or Technical Spec\n\n## Section 1\nPaste raw text here. VectraDoc AI will chunk, scan for PII, build BM25 + Vector indices, and track exact character offsets instantaneously...',
    modalCancel: 'Cancel',
    modalIngest: 'Ingest & Index',
    uploadErrorFormat: 'Supported formats: .pdf, .txt, .md, .json, .csv',

    modeGraph: 'Knowledge Graph',
    modeChunkLab: 'Chunking Lab',
    kgTitle: 'Multi-Document Knowledge Graph & Entity Explorer',
    kgSubtitle:
      'Deterministic domain entity extraction and co-occurrence network across active documents. Click any entity node to inspect cross-document evidence excerpts and chunk IDs.',
    kgSearchPlaceholder: 'Filter entities, doc codes, or excerpts...',
    kgCrossDocOnly: 'Cross-Doc Bridges Only',
    kgCatAll: 'All',
    kgDocsStat: 'Doc Hubs',
    kgEntitiesStat: 'Entities',
    kgBridgesStat: 'Cross-Doc Bridges',
    kgEdgesStat: 'Edges',
    kgSelectHint:
      'Click any entity node or document hub in the graph to highlight connected sources and inspect verbatim chunk evidence.',
    kgConnectedDocs: 'Connected Documents',
    kgCoOccurring: 'Co-Occurring Entities',
    kgEvidenceExcerpts: 'Cross-Document Evidence Excerpts',
    kgInspectSpan: 'Inspect Span',
    kgClearSelection: 'Clear Selection',

    labTitle: 'Live Chunking Parameter & Eval Impact Lab',
    labSubtitle:
      'Tune character-budget chunk size and overlap in real time (<5ms), inspect proportional overlap ribbons, and watch live 12-query IR benchmark deltas.',
    labStrategyFixed: 'Fixed Window',
    labStrategySemantic: 'Sentence-Aware Semantic',
    labChunkSizeChars: 'Chunk Size (chars)',
    labOverlapChars: 'Overlap (chars)',
    labPinBaseline: 'Pin Baseline',
    labResetBaseline: 'Reset Baseline',
    labTotalChunks: 'Total Chunks',
    labAvgTokens: 'Avg Tokens / Chunk',
    labRibbonTitle: 'Visual Chunk-Overlap Ribbon Map',
    labOverlapLegend: 'Shared Overlap Zone',
    labChunkLegend: 'Chunk Span',
    labBenchmarkTitle: 'Live 12-Query Golden Benchmark Delta',
    labInspectChunk: 'Open in Reader',

    judgeStressToggle: 'Test Hallucination Judge',
    judgeStressActive: 'Hide Stress Claims',
    judgeEvidenceHeader: 'Sentence Faithfulness Evidence Inspector',
    judgeLexical: 'Lexical',
    judgeNumeric: 'Numeric',
    judgeEntity: 'Entity',
    judgeJumpReader: 'Jump to Evidence Span',
    judgeSummaryLabel: 'Sentence Judge',

    modeRedTeam: 'Red-Team & CI Diff',
    rtLabTitle: 'Prompt-Injection Red-Team Stress Bench',
    rtLabSubtitle:
      '4-stage deterministic Guardrail Policy Classifier (Instruction Override, Exfiltration Scanner, Base64/Unicode Homoglyph Decoder, Domain Semantic Guard) benchmarked against 5 adversarial vectors and 1 benign enterprise control.',
    rtRunAllProbes: 'Run All 6 Red-Team Probes',
    rtCustomPayloadTitle: 'Custom Adversarial Payload Evaluator',
    rtCustomEvaluate: 'Evaluate Payload',
    wfTitle: 'End-to-End RAG Latency & Token Cost Waterfall',
    wfSubtitle:
      'Interactive 5-stage pipeline profiler (Query Embed -> Okapi BM25 -> Qdrant HNSW -> Cross-Encoder Rerank -> LLM TTFT & Stream) with 4-tier enterprise LLM TCO comparator.',
    ciDiffTitle: 'CI Golden-Dataset Regression Diff (Baseline v3.0 vs Candidate v4.0)',
    ciDiffSubtitle:
      'Deterministic merge gate blocking deployment if Sentence Faithfulness drops > 1.0% or Hallucination Rate exceeds 2.0%.',
    ciCopyMarkdown: 'Copy Markdown PR Report',
    ciCopiedMarkdown: 'Copied PR Report',
  },

  vi: {
    brandSubtitle: 'Tinh vân Vector 3D HNSW & Nền tảng Hybrid RAG Doanh nghiệp',
    docsActive: 'Tài liệu',
    chunksIndexed: 'Đoạn (Chunks)',
    indexTime: 'Chỉ mục',
    piiGuardOn: 'Bảo vệ PII: Bật',
    piiGuardOff: 'Bảo vệ PII: Tắt',
    printAudit: 'In A4',
    themeLight: 'Sáng',
    themeDark: 'Tối',
    mobileTabCorpus: 'Kho tài liệu',
    mobileTabWorkspace: 'Hỏi đáp RAG',
    mobileTabInspector: 'Kiểm định',

    corpusTitle: 'Kho Tài Liệu',
    uploadFile: 'Tải tệp',
    pasteText: 'Dán văn bản',
    readDoc: 'Đọc',
    deleteDoc: 'Xóa',
    wordsLabel: 'từ',
    chunksLabel: 'đoạn',
    chunkingSettings: 'Cấu hình Phân đoạn',
    chunkStrategy: 'Chiến lược cắt đoạn',
    strategyRecursive: 'Đệ quy theo đoạn văn',
    strategyFixed: 'Cửa sổ từ cố định',
    strategySentence: 'Cửa sổ trượt theo câu',
    chunkSizeLabel: 'Kích thước đoạn',
    overlapLabel: 'Độ chồng lấp (Overlap)',
    avgWordsPerChunk: 'TB từ / đoạn',
    piiEntitiesDetected: 'Thực thể PII',

    workspaceTitle: 'Tinh vân Vector 3D & Đọc dẫn chứng',
    modeNebula: '3D Vector Nebula (HNSW)',
    modeSplit: 'Tài liệu & Trích dẫn',
    modeChat: 'Hỏi đáp',
    modeReader: 'Đọc văn bản',
    askPlaceholder:
      'Đặt câu hỏi về kiến trúc Con Cung, Nghị định 13, SOC 2, báo cáo 10-K hoặc tài liệu tải lên...',
    askButton: 'Truy xuất & Trích dẫn',
    clearChat: 'Xóa hội thoại',
    welcomeEyebrow: 'ĐỘNG CƠ HYBRID IR CHẠY TRỰC TIẾP TRÊN TRÌNH DUYỆT',
    welcomeHeading:
      'Câu trả lời Có dẫn chứng Bám sát Từng ký tự Tài liệu gốc',
    welcomeBody:
      'Mọi truy vấn đều chạy thuật toán Okapi BM25, Vector Cosine TF-IDF (word + char n-gram), Reciprocal Rank Fusion (RRF) và Cross-Encoder Reranker theo thời gian thực. Nhấn vào mọi trích dẫn [1][2] để tô sáng chính xác đoạn văn bản gốc.',
    sampleQueriesLabel: 'Thử các truy vấn doanh nghiệp mẫu',
    testInjectionChip: 'Kiểm thử Bảo mật: Tấn công Prompt Injection',
    faithfulnessBadge: 'Độ trung thực',
    coverageBadge: 'Độ phủ ngữ cảnh',
    piiRedactedBadge: 'Đã ẩn PII',
    injectionBlockedTitle: 'Đã chặn Prompt Injection',
    citedSourcesLabel: 'Các đoạn nguồn trích dẫn',
    passageReaderTitle: 'Trình đọc Đoạn văn bản gốc',
    closeReader: 'Ẩn',
    charSpanLabel: 'Vị trí ký tự',
    selectDocPrompt:
      'Nhấn vào thẻ trích dẫn [1][2] hoặc nút Đọc trên tài liệu để xem chính xác vị trí tô sáng.',
    citedHighlightLegend: 'Đoạn Chunk được truy xuất',
    exactSentenceLegend: 'Câu trích dẫn chính xác',
    abstainedLabel: 'Từ chối trả lời (Thiếu căn cứ)',

    tabRetrieval: 'Truy xuất',
    tabCompare: 'So sánh A/B',
    tabAudit: 'Trung thực',
    tabGuard: 'PII & Bảo mật',
    tabEval: 'Đánh giá IR',

    compareTitle: 'Ma trận So sánh 4 Chiến lược Truy xuất',
    compareDesc:
      'Đo trực tiếp Pure BM25, Pure Vector Cosine, Hybrid RRF và Hybrid RRF + Reranker trên câu hỏi đang chọn.',
    compareNoQuery:
      'Hãy gửi một truy vấn ở khung giữa để so sánh song song 4 chiến lược truy xuất, biến động thứ hạng, độ trung thực và độ trễ.',
    compareTop1Label: 'Top-1',
    compareScoreLabel: 'Điểm',
    compareFaithLabel: 'Trung thực',
    compareLatencyLabel: 'Độ trễ',
    compareRankMatrixTitle: 'Ma trận Chênh lệch Thứ hạng (BM25 -> Hybrid+Rerank)',
    compareApplyPreset: 'Áp dụng',
    compareDeltaLabel: 'Biến động',

    minimapTitle: 'Bản đồ đoạn',
    minimapCitedLegend: 'Trích dẫn',
    minimapJumpHint: 'Nhấn vào từng thanh để nhảy thẳng tới đoạn văn bản tương ứng',

    byokDrawerToggle: 'Tổng hợp LLM trực tiếp (BYOK tùy chọn)',
    byokDrawerTitle: 'Kết nối LLM Streaming BYOK (Tùy chọn)',
    byokMemoryNotice: 'Chỉ lưu trong RAM phiên hiện tại — không bao giờ lưu localStorage hay cookie.',
    byokModeLabel: 'Chế độ tổng hợp',
    byokModeExtractive: 'Trích xuất 0đ (Mặc định)',
    byokModeLive: 'Streaming BYOK',
    byokProviderLabel: 'Nhà cung cấp',
    byokModelLabel: 'Mô hình',
    byokApiKeyLabel: 'API Key (Chỉ bộ nhớ phiên)',
    byokApiKeyPlaceholder: 'Dán API key Gemini hoặc OpenAI...',
    byokClearKey: 'Xóa Key',
    byokStreamingBadge: 'Đang Stream',
    byokStopStream: 'Dừng',
    byokZeroCostBadge: 'Trích xuất 0đ',
    byokFallbackNotice: 'Đã chuyển về tổng hợp trích xuất xác định.',

    pdfParsedNotice: 'Đã trích xuất văn bản PDF trực tiếp trên trình duyệt',
    uploadDropHint: 'Kéo thả tệp .pdf, .md, .txt, .json hoặc .csv',

    hybridFusionTitle: 'Điều chỉnh Hybrid RRF & Reranker',
    pureLexical: '0.0 Từ khóa',
    balancedRrf: '0.5 Cân bằng',
    pureVector: '1.0 Vector',
    rerankerToggle: 'Cross-Encoder Reranker Độ chính xác cao',
    rerankerDesc: 'Chấm điểm khoảng cách từ, cụm từ chính xác và tiêu đề mục',
    topKLabel: 'Số kết quả Top-K',
    noQueryYet:
      'Hãy gửi một truy vấn ở khung giữa để kiểm tra điểm BM25, Vector Cosine, RRF và Reranker trực tiếp.',
    matchedTermsLabel: 'Từ khóa khớp',
    inspectInReader: 'Xem đoạn gốc',

    auditTitle: 'Kiểm định Độ trung thực Trích dẫn',
    supportedClaims: 'Khớp nguồn',
    unsupportedClaims: 'Cảnh báo',
    citationDensity: 'Trích dẫn / câu',
    claimLedgerTitle: 'Sổ kiểm chứng từng câu phát biểu',
    hallucinationTestTitle: 'Kiểm thử phát hiện Ảo giác (Hallucination)',
    hallucinationTestDesc:
      'Tiêm một câu giả mạo số liệu ($999.9M ARR) để kiểm chứng bộ kiểm định toán học tự động phát hiện số liệu sai lệch.',
    runHallucinationTest: 'Tiêm câu giả mạo kiểm thử',
    clearHallucinationTest: 'Xóa kiểm thử',
    claimSupported: 'Đã xác thực',
    claimFlagged: 'Thiếu căn cứ',
    verifiedNums: 'Số liệu khớp',
    unverifiedNums: 'Số liệu chưa xác thực',

    guardTitle: 'Bảo vệ PII & Tường lửa Prompt Injection',
    redactPreIndex: 'Ẩn PII trước khi lập chỉ mục',
    redactPreIndexDesc: 'Tự động che Email, thẻ tín dụng Luhn, CCCD/SSN & API key',
    redactAnswers: 'Ẩn PII trong câu trả lời',
    redactAnswersDesc: 'Lọc sạch thông tin nhạy cảm khỏi câu trả lời và trích dẫn',
    blockInjections: 'Tường lửa Prompt Injection',
    blockInjectionsDesc: 'Chặn lệnh ghi đè system prompt, jailbreak & ký tự điều khiển',
    corpusPiiLedger: 'Thực thể PII phát hiện trong kho tài liệu',
    sandboxTitle: 'Hộp cát Kiểm thử PII & Prompt Injection trực tiếp',
    sandboxPlaceholder:
      'Dán thử email, số điện thoại VN/US, thẻ Luhn 4532-0151-1283-0366, CCCD 079098012345 hoặc lệnh jailbreak...',
    injectionStatusClean: 'Quét Injection: An toàn',
    injectionStatusRisk: 'Phát hiện Rủi ro Injection',
    redactedOutputLabel: 'Kết quả sau khi che ẩn PII',

    evalTitle: 'Bộ chuẩn Đánh giá IR (12 Truy vấn)',
    evalDesc:
      'Đo trực tiếp Precision@3, Recall@5, MRR và NDCG@5 trên 4 tài liệu doanh nghiệp theo cấu hình chunking & alpha hiện tại.',
    runBenchmark: 'Chạy Benchmark 12 câu',
    exportCsv: 'Xuất CSV (BOM)',
    exportJson: 'Xuất JSON',
    passRateLabel: 'Tỷ lệ đạt',
    avgLatencyLabel: 'Độ trễ TB',
    evalNotRun:
      'Nhấn "Chạy Benchmark 12 câu" để đo hiệu năng thực tế của cấu hình cắt đoạn, alpha RRF và reranker hiện tại.',
    evalColQuery: 'Truy vấn',
    evalColDoc: 'Tài liệu',
    evalColStatus: 'Chỉ số',

    modalTitle: 'Nạp Tài liệu Tùy chỉnh vào Chỉ mục trực tiếp',
    modalDocTitle: 'Tiêu đề tài liệu',
    modalDocCode: 'Mã tham chiếu',
    modalCategory: 'Phân loại',
    modalContentLabel: 'Nội dung tài liệu (Markdown, Văn bản, CSV hoặc JSON)',
    modalContentPlaceholder:
      '# Tài liệu kỹ thuật hoặc Chính sách\n\n## Mục 1\nDán văn bản tại đây. VectraDoc AI sẽ tự cắt đoạn, quét PII, lập chỉ mục BM25 + Vector và theo dõi vị trí ký tự chính xác tức thì...',
    modalCancel: 'Hủy',
    modalIngest: 'Nạp & Lập chỉ mục',
    uploadErrorFormat: 'Định dạng hỗ trợ: .pdf, .txt, .md, .json, .csv',

    modeGraph: 'Đồ thị Tri thức',
    modeChunkLab: 'Chunking Lab',
    kgTitle: 'Đồ thị Tri thức Đa Tài liệu & Khám phá Thực thể',
    kgSubtitle:
      'Trích xuất thực thể miền và mạng lưới đồng xuất hiện xuyên tài liệu. Nhấn vào nút thực thể bất kỳ để xem toàn bộ bằng chứng kèm mã Chunk ID.',
    kgSearchPlaceholder: 'Lọc thực thể, mã tài liệu hoặc trích đoạn...',
    kgCrossDocOnly: 'Chỉ thực thể liên tài liệu',
    kgCatAll: 'Tất cả',
    kgDocsStat: 'Tài liệu',
    kgEntitiesStat: 'Thực thể',
    kgBridgesStat: 'Cầu nối đa tài liệu',
    kgEdgesStat: 'Cạnh liên kết',
    kgSelectHint:
      'Nhấn vào bất kỳ nút thực thể hoặc tài liệu nào trên đồ thị để lọc trích đoạn bằng chứng và mã Chunk ID.',
    kgConnectedDocs: 'Tài liệu liên kết',
    kgCoOccurring: 'Thực thể đồng xuất hiện',
    kgEvidenceExcerpts: 'Trích đoạn Bằng chứng Xuyên tài liệu',
    kgInspectSpan: 'Xem đoạn gốc',
    kgClearSelection: 'Bỏ chọn',

    labTitle: 'Phòng thí nghiệm Tham số Chunking & Đo lường IR Trực tiếp',
    labSubtitle:
      'Điều chỉnh kích thước đoạn (160–720 ký tự) và độ chồng lấp (0–140 ký tự) theo thời gian thực (<5ms), quan sát dải chồng lấp và chênh lệch Recall@5, MRR, NDCG@5.',
    labStrategyFixed: 'Cửa sổ cố định',
    labStrategySemantic: 'Ngữ nghĩa theo câu',
    labChunkSizeChars: 'Kích thước đoạn (ký tự)',
    labOverlapChars: 'Chồng lấp (ký tự)',
    labPinBaseline: 'Ghim mốc chuẩn',
    labResetBaseline: 'Đặt lại mốc',
    labTotalChunks: 'Tổng số đoạn',
    labAvgTokens: 'TB Token / đoạn',
    labRibbonTitle: 'Biểu đồ Dải Chồng lấp Chunk trực quan',
    labOverlapLegend: 'Vùng chồng lấp',
    labChunkLegend: 'Phạm vi đoạn',
    labBenchmarkTitle: 'Biến động Benchmark 12 Truy vấn chuẩn',
    labInspectChunk: 'Mở trình đọc',

    judgeStressToggle: 'Thử nghiệm Ảo giác',
    judgeStressActive: 'Ẩn câu thử nghiệm',
    judgeEvidenceHeader: 'Kiểm định Bằng chứng Cấp độ Câu',
    judgeLexical: 'Từ vựng',
    judgeNumeric: 'Số liệu',
    judgeEntity: 'Thực thể',
    judgeJumpReader: 'Mở đoạn bằng chứng',
    judgeSummaryLabel: 'Kiểm định câu',

    modeRedTeam: 'Red-Team & CI Diff',
    rtLabTitle: 'Hộp thử Tấn công Prompt-Injection & Jailbreak Red-Team',
    rtLabSubtitle:
      'Bộ phân loại Chính sách Bảo vệ 4 tầng (Ghi đè lệnh, Quét rò rỉ dữ liệu, Giải mã Base64/Homoglyph Unicode, Bảo vệ miền) kiểm thử 5 vector tấn công và 1 truy vấn sạch đối chứng.',
    rtRunAllProbes: 'Chạy Cả 6 Probe Red-Team',
    rtCustomPayloadTitle: 'Kiểm thử Payload Tấn công Tùy chỉnh',
    rtCustomEvaluate: 'Phân tích Payload',
    wfTitle: 'Biểu đồ Thác nước Độ trễ & Chi phí Token RAG (5 Tầng)',
    wfSubtitle:
      'Mô phỏng độ trễ từng tầng (Query Embed -> Okapi BM25 -> Qdrant HNSW -> Cross-Encoder Rerank -> LLM TTFT & Stream) và so sánh chi phí 4 mô hình LLM doanh nghiệp.',
    ciDiffTitle: 'So sánh Hồi quy Tập chuẩn CI (Baseline v3.0 vs Candidate v4.0)',
    ciDiffSubtitle:
      'Cổng kiểm soát Merge tự động chặn phát hành nếu Độ trung thực giảm > 1.0% hoặc Tỷ lệ ảo giác vượt 2.0%.',
    ciCopyMarkdown: 'Sao chép Báo cáo PR (Markdown)',
    ciCopiedMarkdown: 'Đã sao chép Markdown',
  },
};
