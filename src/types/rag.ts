export type Locale = 'en' | 'vi';

export type ThemeMode = 'light' | 'dark';

export type ChunkingStrategy =
  | 'recursive-paragraph'
  | 'fixed-word'
  | 'sentence-window';

export type DocumentCategory =
  | 'architecture'
  | 'compliance'
  | 'security'
  | 'finance'
  | 'custom';

export interface CorpusDocument {
  id: string;
  title: string;
  code: string;
  category: DocumentCategory;
  sourceFile: string;
  updatedAt: string;
  author: string;
  content: string;
  enabled: boolean;
  isBuiltIn?: boolean;
}

export interface ChunkingConfig {
  strategy: ChunkingStrategy;
  chunkSize: number; // 80 - 400 words
  overlap: number; // 0 - 80 words
}

export interface DocumentChunk {
  id: string;
  docId: string;
  docTitle: string;
  docCode: string;
  chunkIndex: number;
  heading: string;
  text: string;
  wordCount: number;
  startOffset: number;
  endOffset: number;
}

export interface RetrievalConfig {
  alpha: number; // 0.0 (Pure Lexical BM25) <-> 1.0 (Pure Vector Cosine)
  topK: number;
  rrfK: number; // default 60
  enableReranker: boolean;
}

export interface RetrievedChunk {
  chunk: DocumentChunk;
  bm25Score: number;
  bm25Rank: number | null;
  cosineScore: number;
  vectorRank: number | null;
  rrfScore: number;
  rerankScore: number;
  finalScore: number;
  matchedTerms: string[];
  proximityScore: number;
  phraseBoost: number;
  headingBoost: number;
}

export interface RetrievalResponse {
  query: string;
  normalizedTerms: string[];
  results: RetrievedChunk[];
  totalChunksSearched: number;
  latencyMs: number;
  alpha: number;
  rerankerApplied: boolean;
}

export interface CitationRef {
  citationNumber: number;
  chunkId: string;
  docId: string;
  docTitle: string;
  docCode: string;
  heading: string;
  startOffset: number;
  endOffset: number;
  sentenceStartOffset: number;
  sentenceEndOffset: number;
  quote: string;
  bm25Score: number;
  cosineScore: number;
  rrfScore: number;
  finalScore: number;
}

export interface ClaimAudit {
  sentenceIndex: number;
  sentence: string;
  citationNumbers: number[];
  supportScore: number; // 0 - 100
  verifiedNumbers: string[];
  unverifiedNumbers: string[];
  supported: boolean;
  reason: string;
}

export interface FaithfulnessAudit {
  faithfulnessScore: number; // 0 - 100
  contextCoverage: number; // 0 - 100
  citationDensity: number;
  supportedClaimsCount: number;
  unsupportedClaimsCount: number;
  claims: ClaimAudit[];
  abstained: boolean;
}

export interface AnswerSegment {
  text: string;
  citationNumbers: number[];
  supported: boolean;
}

export interface SynthesizedAnswer {
  query: string;
  segments: AnswerSegment[];
  plainText: string;
  citations: CitationRef[];
  audit: FaithfulnessAudit;
  latencyMs: number;
  piiRedactedCount: number;
  injectionBlocked: boolean;
  injectionReport: InjectionScanResult;
}

export type PiiEntityType =
  | 'EMAIL'
  | 'CREDIT_CARD'
  | 'VN_PHONE'
  | 'US_PHONE'
  | 'VN_CCCD'
  | 'US_SSN'
  | 'API_KEY';

export interface PiiFinding {
  type: PiiEntityType;
  value: string;
  maskedPreview: string;
  startOffset: number;
  endOffset: number;
  confidence: number;
  replacement: string;
}

export interface PiiRedactionResult {
  originalLength: number;
  redactedText: string;
  findings: PiiFinding[];
  countsByType: Record<PiiEntityType, number>;
}

export type InjectionSeverity = 'medium' | 'high' | 'critical';

export interface InjectionDetection {
  ruleId: string;
  category:
    | 'instruction_override'
    | 'prompt_exfiltration'
    | 'jailbreak'
    | 'control_token_smuggling'
    | 'data_exfiltration';
  severity: InjectionSeverity;
  matchedText: string;
  description: string;
}

export interface InjectionScanResult {
  safe: boolean;
  riskScore: number; // 0 - 100
  riskLevel: 'clean' | 'low' | 'medium' | 'high' | 'critical';
  detections: InjectionDetection[];
}

export interface EvalQueryCase {
  id: string;
  query: string;
  expectedDocId: string;
  expectedDocCode: string;
  category: DocumentCategory;
  /** Distinct evidence keyword groups; matching any term in a group satisfies that facet */
  expectedKeywordGroups: string[][];
  description: string;
}

export interface EvalQueryResult {
  id: string;
  query: string;
  expectedDocId: string;
  expectedDocCode: string;
  topRetrievedDocId: string | null;
  topRetrievedDocCode: string | null;
  precisionAt3: number;
  recallAt5: number;
  reciprocalRank: number;
  ndcgAt5: number;
  latencyMs: number;
  matchedFacets: number;
  totalFacets: number;
  passed: boolean;
}

export interface EvalBenchmarkReport {
  timestamp: string;
  config: {
    chunking: ChunkingConfig;
    retrieval: RetrievalConfig;
  };
  totalQueries: number;
  passedQueries: number;
  passRate: number;
  meanPrecisionAt3: number;
  meanRecallAt5: number;
  mrr: number;
  meanNdcgAt5: number;
  avgLatencyMs: number;
  results: EvalQueryResult[];
}

export type ByokProvider = 'gemini' | 'openai';

export interface ByokSessionConfig {
  enabled: boolean;
  provider: ByokProvider;
  model: string;
  apiKey: string; // Stored strictly in ephemeral React state, never persisted
}

export interface ChatTurn {
  id: string;
  timestamp: string;
  query: string;
  retrieval: RetrievalResponse;
  answer: SynthesizedAnswer;
  synthesisMode?: 'extractive' | 'byok-gemini' | 'byok-openai';
  byokModel?: string;
  isStreaming?: boolean;
  byokError?: string;
}

export interface PdfExtractionResult {
  text: string;
  pageCount: number;
  streamsParsed: number;
  flateStreamsInflated: number;
  usedFallback: boolean;
  encrypted: boolean;
  warning?: string;
}

export type RetrievalStrategyId =
  | 'pure-bm25'
  | 'pure-vector'
  | 'hybrid-rrf'
  | 'hybrid-rrf-rerank';

export interface StrategyBenchmarkColumn {
  id: RetrievalStrategyId;
  label: string;
  alpha: number;
  enableReranker: boolean;
  top1DocCode: string | null;
  top1Heading: string | null;
  top1ChunkId: string | null;
  top1Score: number;
  faithfulnessScore: number;
  contextCoverage: number;
  latencyMs: number;
  results: RetrievedChunk[];
}

export interface StrategyRankDeltaRow {
  chunkId: string;
  docId: string;
  docCode: string;
  heading: string;
  startOffset: number;
  endOffset: number;
  ranks: Record<RetrievalStrategyId, number | null>;
  /** Rank improvement moving from Pure BM25 baseline -> Hybrid RRF + Reranker (positive = climbed up) */
  deltaVsBm25: number | null;
  status: 'climbed' | 'dropped' | 'steady' | 'new' | 'lost';
  bestScore: number;
  bestRetrieved: RetrievedChunk;
}

export interface StrategyComparisonReport {
  query: string;
  columns: StrategyBenchmarkColumn[];
  rankMatrix: StrategyRankDeltaRow[];
  totalLatencyMs: number;
}

/* =========================================================================
 * v3.0 Types: Knowledge Graph, Live Chunking Eval Lab & Faithfulness Judge
 * ========================================================================= */

export type KnowledgeEntityCategory =
  | 'security'
  | 'compliance'
  | 'architecture'
  | 'finance'
  | 'ai-rag';

export interface GraphEvidenceExcerpt {
  chunkId: string;
  docId: string;
  docCode: string;
  docTitle: string;
  heading: string;
  startOffset: number;
  endOffset: number;
  matchText: string;
  quote: string;
}

export interface GraphDocumentNode {
  id: string;
  docId: string;
  code: string;
  title: string;
  category: DocumentCategory;
  entityCount: number;
  mentionCount: number;
  x: number;
  y: number;
}

export interface GraphEntityNode {
  id: string;
  label: string;
  category: KnowledgeEntityCategory;
  docCount: number;
  mentionCount: number;
  isCrossDoc: boolean;
  connectedDocIds: string[];
  connectedDocCodes: string[];
  coOccurringEntityIds: string[];
  excerpts: GraphEvidenceExcerpt[];
  x: number;
  y: number;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  kind: 'doc-entity' | 'entity-entity';
  weight: number;
  sharedChunkIds: string[];
}

export interface KnowledgeGraphData {
  documentNodes: GraphDocumentNode[];
  entityNodes: GraphEntityNode[];
  edges: GraphEdge[];
  stats: {
    totalDocuments: number;
    totalEntities: number;
    crossDocEntities: number;
    totalEdges: number;
    latencyMs: number;
  };
}

export type ChunkingLabStrategy = 'fixed-window' | 'sentence-semantic';

export interface ChunkingLabConfig {
  strategy: ChunkingLabStrategy;
  chunkSizeChars: number; // 160 - 720 chars
  overlapChars: number; // 0 - 140 chars
}

export interface ChunkRibbonSegment {
  chunkId: string;
  docId: string;
  docCode: string;
  chunkIndex: number;
  heading: string;
  startOffset: number;
  endOffset: number;
  charLength: number;
  tokenCount: number;
  overlapWithPrevChars: number;
  overlapStartOffset: number | null;
  overlapEndOffset: number | null;
  startPct: number;
  widthPct: number;
  overlapStartPct: number | null;
  overlapWidthPct: number | null;
  preview: string;
}

export interface DocChunkRibbon {
  docId: string;
  docCode: string;
  docTitle: string;
  totalChars: number;
  totalChunks: number;
  avgTokens: number;
  segments: ChunkRibbonSegment[];
}

export interface ChunkingLabMetrics {
  totalChunks: number;
  avgTokensPerChunk: number;
  avgCharsPerChunk: number;
  recallAt5: number;
  mrr: number;
  ndcgAt5: number;
  precisionAt3: number;
  passRate: number;
  passedQueries: number;
  totalQueries: number;
}

export interface ChunkingLabDelta {
  totalChunks: number;
  avgTokensPerChunk: number;
  recallAt5: number;
  mrr: number;
  ndcgAt5: number;
  precisionAt3: number;
}

export interface ChunkingLabReport {
  config: ChunkingLabConfig;
  metrics: ChunkingLabMetrics;
  baseline: ChunkingLabMetrics;
  delta: ChunkingLabDelta;
  chunkingLatencyMs: number;
  evalLatencyMs: number;
  ribbons: DocChunkRibbon[];
  evalReport: EvalBenchmarkReport;
}

export type FaithfulnessVerdict = 'SUPPORTED' | 'PARTIAL' | 'UNSUPPORTED';

export interface EvidenceSpanMatch {
  chunkId: string;
  docId: string;
  docCode: string;
  docTitle: string;
  heading: string;
  startOffset: number;
  endOffset: number;
  sentenceStartOffset: number;
  sentenceEndOffset: number;
  quote: string;
  overlapRatio: number;
  matchedTokens: string[];
  matchedNumbers: string[];
  matchedEntities: string[];
}

export interface SentenceFaithfulnessJudgment {
  sentenceIndex: number;
  sentence: string;
  verdict: FaithfulnessVerdict;
  badgeLabel: string;
  score: number; // 0 - 100
  lexicalOverlap: number; // 0 - 100
  numericScore: number; // 0 - 100
  entityScore: number; // 0 - 100
  verifiedNumbers: string[];
  unverifiedNumbers: string[];
  verifiedEntities: string[];
  unverifiedEntities: string[];
  bestEvidence: EvidenceSpanMatch | null;
  evidenceSpans: EvidenceSpanMatch[];
  rationale: string;
}

export interface FaithfulnessJudgeReport {
  overallScore: number;
  overallVerdict: FaithfulnessVerdict;
  supportedCount: number;
  partialCount: number;
  unsupportedCount: number;
  hallucinationRiskCount: number;
  sentences: SentenceFaithfulnessJudgment[];
  latencyMs: number;
}
