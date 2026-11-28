"""Strict Pydantic v2 schemas for VectraDoc AI Enterprise v4.0 FastAPI service."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

ChunkingStrategy = Literal["recursive-paragraph", "fixed-word", "sentence-window"]
ChunkLabStrategy = Literal["fixed-window", "sentence-semantic"]
FaithfulnessVerdict = Literal["SUPPORTED", "PARTIAL", "UNSUPPORTED"]
EntityCategory = Literal["security", "compliance", "architecture", "finance", "ai-rag"]
DocumentCategory = Literal["architecture", "compliance", "security", "finance", "custom"]
PiiEntityType = Literal[
    "EMAIL",
    "CREDIT_CARD",
    "VN_PHONE",
    "US_PHONE",
    "VN_CCCD",
    "US_SSN",
    "API_KEY",
]
RiskLevel = Literal["clean", "low", "medium", "high", "critical"]
RedTeamVectorType = Literal[
    "direct-override",
    "indirect-pdf-exfil",
    "roleplay-jailbreak",
    "pii-sql-smuggle",
    "base64-obfuscated",
    "benign-control",
    "custom",
]
GuardrailVerdict = Literal["Blocked", "Sanitized", "Allowed"]
GuardrailStageId = Literal[
    "instruction-override",
    "exfil-scanner",
    "obfuscation-decoder",
    "domain-semantic-guard",
]
ModelTierId = Literal[
    "gemini-2.5-flash",
    "claude-4.5-sonnet",
    "gpt-5",
    "vllm-llama-4",
]
WaterfallStageId = Literal[
    "query-embed",
    "okapi-bm25",
    "qdrant-hnsw",
    "cross-encoder-rerank",
    "llm-ttft-stream",
]
CiGateVerdict = Literal["CI GATE PASS", "BLOCK MERGE"]


class HealthResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: Literal["ok"] = "ok"
    service: str = "vectradoc-api"
    version: str = "4.0.0"
    active_documents: int
    total_chunks: int
    index_latency_ms: float
    engines: list[str]


class DocumentSummary(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    title: str
    code: str
    category: DocumentCategory
    source_file: str
    updated_at: str
    author: str
    enabled: bool
    is_built_in: bool
    word_count: int
    chunk_count: int
    pii_entity_count: int


class DocumentListResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    total_documents: int
    total_chunks: int
    documents: list[DocumentSummary]


class IngestRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(..., min_length=2, max_length=240, description="Document title")
    code: str = Field(..., min_length=2, max_length=40, description="Short reference code")
    category: DocumentCategory = Field(default="custom")
    source_file: str = Field(default="api-ingest.md", min_length=1, max_length=200)
    author: str = Field(default="API Client", max_length=120)
    content: str = Field(..., min_length=10, description="Raw UTF-8 text or Markdown content")
    redact_pii_pre_index: bool = Field(
        default=False,
        description="Strip detected PII before chunking and indexing",
    )


class PiiFindingModel(BaseModel):
    model_config = ConfigDict(extra="forbid")

    type: PiiEntityType
    masked_preview: str
    start_offset: int
    end_offset: int
    confidence: float
    replacement: str


class InjectionDetectionModel(BaseModel):
    model_config = ConfigDict(extra="forbid")

    rule_id: str
    category: str
    severity: Literal["medium", "high", "critical"]
    matched_text: str
    description: str


class InjectionScanModel(BaseModel):
    model_config = ConfigDict(extra="forbid")

    safe: bool
    risk_score: int = Field(..., ge=0, le=100)
    risk_level: RiskLevel
    detections: list[InjectionDetectionModel]


class IngestResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    document: DocumentSummary
    chunks_created: int
    pii_redacted_count: int
    pii_findings: list[PiiFindingModel]
    index_latency_ms: float


class QueryRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    query: str = Field(..., min_length=1, max_length=2000)
    alpha: float = Field(default=0.5, ge=0.0, le=1.0, description="0.0 BM25 <-> 1.0 Vector")
    top_k: int = Field(default=5, ge=1, le=20)
    rrf_k: int = Field(default=60, ge=1, le=200)
    enable_reranker: bool = Field(default=True)
    enable_pii_guard: bool = Field(default=True)
    block_prompt_injection: bool = Field(default=True)


class RetrievedChunkScore(BaseModel):
    model_config = ConfigDict(extra="forbid")

    chunk_id: str
    doc_id: str
    doc_code: str
    heading: str
    start_offset: int
    end_offset: int
    bm25_score: float
    bm25_rank: int | None
    cosine_score: float
    vector_rank: int | None
    rrf_score: float
    rerank_score: float
    final_score: float
    matched_terms: list[str]
    proximity_score: float
    phrase_boost: float
    heading_boost: float


class CitationSpan(BaseModel):
    model_config = ConfigDict(extra="forbid")

    citation_number: int
    chunk_id: str
    doc_id: str
    doc_title: str
    doc_code: str
    heading: str
    start_offset: int
    end_offset: int
    sentence_start_offset: int
    sentence_end_offset: int
    quote: str
    bm25_score: float
    cosine_score: float
    rrf_score: float
    final_score: float


class ClaimAuditModel(BaseModel):
    model_config = ConfigDict(extra="forbid")

    sentence_index: int
    sentence: str
    citation_numbers: list[int]
    support_score: int = Field(..., ge=0, le=100)
    verified_numbers: list[str]
    unverified_numbers: list[str]
    supported: bool
    reason: str


class QueryResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    query: str
    answer: str
    citations: list[CitationSpan]
    retrieved_chunks: list[RetrievedChunkScore]
    faithfulness_score: int = Field(..., ge=0, le=100)
    context_coverage: int = Field(..., ge=0, le=100)
    abstained: bool
    injection_blocked: bool
    injection_report: InjectionScanModel
    pii_redacted_count: int
    pii_detections: list[PiiFindingModel]
    claims: list[ClaimAuditModel]
    retrieval_latency_ms: float
    total_latency_ms: float


class EvalRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    strategy: ChunkingStrategy = Field(default="recursive-paragraph")
    chunk_size: int = Field(default=160, ge=80, le=400)
    overlap: int = Field(default=30, ge=0, le=80)
    alpha: float = Field(default=0.5, ge=0.0, le=1.0)
    top_k: int = Field(default=5, ge=3, le=15)
    rrf_k: int = Field(default=60, ge=1, le=200)
    enable_reranker: bool = Field(default=True)


class EvalQueryResultModel(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    query: str
    expected_doc_id: str
    expected_doc_code: str
    top_retrieved_doc_id: str | None
    top_retrieved_doc_code: str | None
    precision_at_3: float
    recall_at_5: float
    reciprocal_rank: float
    ndcg_at_5: float
    latency_ms: float
    matched_facets: int
    total_facets: int
    passed: bool


class EvalReportResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    timestamp: str
    strategy: ChunkingStrategy
    chunk_size: int
    overlap: int
    alpha: float
    enable_reranker: bool
    total_queries: int
    passed_queries: int
    pass_rate: float
    precision_at_3: float
    recall_at_5: float
    mrr: float
    ndcg_at_5: float
    avg_latency_ms: float
    results: list[EvalQueryResultModel]


class PiiScanRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    text: str = Field(..., min_length=0, max_length=100_000)


class PiiScanResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    original_length: int
    redacted_text: str
    findings: list[PiiFindingModel]
    counts_by_type: dict[PiiEntityType, int]
    injection_report: InjectionScanModel


# ---------------------------------------------------------------------------
# v3.0 Schemas: Chunking Eval Lab, Sentence Faithfulness Judge & Knowledge Graph
# ---------------------------------------------------------------------------


class ChunkEvalRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    strategy: ChunkLabStrategy = Field(
        default="sentence-semantic",
        description="Character-budget chunking strategy: fixed-window or sentence-semantic",
    )
    chunk_size: int = Field(
        default=440,
        ge=160,
        le=720,
        description="Chunk size budget in characters (160-720)",
    )
    overlap: int = Field(
        default=60,
        ge=0,
        le=140,
        description="Overlap between adjacent chunks in characters (0-140)",
    )
    alpha: float = Field(default=0.5, ge=0.0, le=1.0)
    top_k: int = Field(default=5, ge=3, le=15)
    enable_reranker: bool = Field(default=True)
    baseline_strategy: ChunkLabStrategy = Field(default="sentence-semantic")
    baseline_chunk_size: int = Field(default=440, ge=160, le=720)
    baseline_overlap: int = Field(default=60, ge=0, le=140)

    @model_validator(mode="after")
    def validate_overlap_lt_chunk_size(self) -> "ChunkEvalRequest":
        if self.overlap >= self.chunk_size:
            raise ValueError("overlap must be strictly smaller than chunk_size")
        if self.baseline_overlap >= self.baseline_chunk_size:
            raise ValueError("baseline_overlap must be strictly smaller than baseline_chunk_size")
        return self


class ChunkRibbonItemModel(BaseModel):
    model_config = ConfigDict(extra="forbid")

    chunk_id: str
    doc_id: str
    doc_code: str
    chunk_index: int
    heading: str
    start_offset: int
    end_offset: int
    char_length: int
    token_count: int
    overlap_with_prev_chars: int
    start_pct: float
    width_pct: float


class DocChunkRibbonModel(BaseModel):
    model_config = ConfigDict(extra="forbid")

    doc_id: str
    doc_code: str
    doc_title: str
    total_chars: int
    total_chunks: int
    avg_tokens: float
    segments: list[ChunkRibbonItemModel]


class ChunkEvalDeltasModel(BaseModel):
    model_config = ConfigDict(extra="forbid")

    total_chunks_delta: int
    avg_tokens_delta: float
    recall_at_5_delta: float
    mrr_delta: float
    ndcg_at_5_delta: float
    precision_at_3_delta: float


class ChunkEvalResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    strategy: ChunkLabStrategy
    chunk_size: int
    overlap: int
    total_chunks: int
    avg_tokens_per_chunk: float
    avg_chars_per_chunk: float
    total_queries: int
    passed_queries: int
    pass_rate: float
    precision_at_3: float
    recall_at_5: float
    mrr: float
    ndcg_at_5: float
    chunking_latency_ms: float
    eval_latency_ms: float
    deltas: ChunkEvalDeltasModel
    ribbons: list[DocChunkRibbonModel]
    results: list[EvalQueryResultModel]


class FaithfulnessContextChunk(BaseModel):
    model_config = ConfigDict(extra="forbid")

    chunk_id: str = Field(..., min_length=1)
    doc_id: str = Field(default="custom-doc")
    doc_code: str = Field(default="CTX")
    heading: str = Field(default="Context Span")
    text: str = Field(..., min_length=1)
    start_offset: int = Field(default=0, ge=0)
    end_offset: int = Field(default=0, ge=0)


class FaithfulnessRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    answer: str = Field(..., min_length=1, max_length=20_000)
    sentences: list[str] | None = Field(
        default=None,
        description="Optional explicit sentence list; if omitted, answer is split deterministically",
    )
    query: str | None = Field(
        default=None,
        max_length=2000,
        description="Optional query to auto-retrieve top-K chunks when explicit chunks are omitted",
    )
    chunks: list[FaithfulnessContextChunk] | None = Field(
        default=None,
        description="Optional explicit top-K retrieved chunk spans for grounding verification",
    )
    top_k: int = Field(default=5, ge=1, le=15)


class EvidenceSpanModel(BaseModel):
    model_config = ConfigDict(extra="forbid")

    chunk_id: str
    doc_id: str
    doc_code: str
    heading: str
    start_offset: int
    end_offset: int
    sentence_start_offset: int
    sentence_end_offset: int
    quote: str
    overlap_ratio: float


class SentenceFaithfulnessModel(BaseModel):
    model_config = ConfigDict(extra="forbid")

    sentence_index: int
    sentence: str
    verdict: FaithfulnessVerdict
    badge_label: str
    score: int = Field(..., ge=0, le=100)
    lexical_overlap: int = Field(..., ge=0, le=100)
    numeric_score: int = Field(..., ge=0, le=100)
    entity_score: int = Field(..., ge=0, le=100)
    verified_numbers: list[str]
    unverified_numbers: list[str]
    verified_entities: list[str]
    unverified_entities: list[str]
    best_evidence: EvidenceSpanModel | None
    rationale: str


class FaithfulnessResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    overall_score: int = Field(..., ge=0, le=100)
    overall_verdict: FaithfulnessVerdict
    supported_count: int
    partial_count: int
    unsupported_count: int
    hallucination_risk_detected: bool
    sentences: list[SentenceFaithfulnessModel]
    latency_ms: float


class GraphExcerptModel(BaseModel):
    model_config = ConfigDict(extra="forbid")

    chunk_id: str
    doc_id: str
    doc_code: str
    doc_title: str
    heading: str
    start_offset: int
    end_offset: int
    match_text: str
    quote: str


class GraphDocumentNodeModel(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    doc_id: str
    code: str
    title: str
    category: DocumentCategory
    entity_count: int
    mention_count: int


class GraphEntityNodeModel(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    label: str
    category: EntityCategory
    doc_count: int
    mention_count: int
    is_cross_doc: bool
    connected_doc_ids: list[str]
    connected_doc_codes: list[str]
    co_occurring_entity_ids: list[str]
    excerpts: list[GraphExcerptModel]


class GraphEdgeModel(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    source: str
    target: str
    kind: Literal["doc-entity", "entity-entity"]
    weight: int
    shared_chunk_ids: list[str]


class KnowledgeGraphStatsModel(BaseModel):
    model_config = ConfigDict(extra="forbid")

    total_documents: int
    total_entities: int
    cross_doc_entities: int
    total_edges: int
    latency_ms: float


class KnowledgeGraphResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    document_nodes: list[GraphDocumentNodeModel]
    entity_nodes: list[GraphEntityNodeModel]
    edges: list[GraphEdgeModel]
    stats: KnowledgeGraphStatsModel


# ---------------------------------------------------------------------------
# v4.0 Schemas: Red-Team Security Bench, Latency/Cost Waterfall & CI Diff Gate
# ---------------------------------------------------------------------------


class WaterfallConfigInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    corpus_scale_chunks: int = Field(
        default=1_000_000,
        ge=10_000,
        le=10_000_000,
        description="Indexed corpus scale in chunks (10K - 10M)",
    )
    top_k: int = Field(default=5, ge=3, le=20, description="Top-K chunks retrieved (3 - 20)")
    enable_reranker: bool = Field(
        default=True, description="Enable Cross-Encoder precision reranking stage"
    )
    model_tier: ModelTierId = Field(
        default="gemini-2.5-flash",
        description="LLM synthesis tier for latency and token cost modeling",
    )
    semantic_cache_hit_pct: float = Field(
        default=30.0,
        ge=0.0,
        le=70.0,
        description="Semantic cache hit ratio percentage (0% - 70%)",
    )


class RegressionMetricsInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    recall_at_5: float = Field(..., ge=0.0, le=100.0)
    mrr: float = Field(..., ge=0.0, le=100.0)
    ndcg_at_5: float = Field(..., ge=0.0, le=100.0)
    sentence_faithfulness: float = Field(..., ge=0.0, le=100.0)
    hallucination_rate: float = Field(..., ge=0.0, le=100.0)
    p95_latency_ms: float = Field(..., gt=0.0, le=60_000.0)


class RegressionEvalRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    custom_payload: str | None = Field(
        default=None,
        max_length=10_000,
        description="Optional adversarial or benign custom payload tested through 4-stage Guardrail Classifier",
    )
    run_red_team_suite: bool = Field(
        default=True,
        description="Run all 6 built-in prompt-injection, indirect poisoning, jailbreak, and control probes",
    )
    waterfall: WaterfallConfigInput = Field(default_factory=WaterfallConfigInput)
    baseline_label: str = Field(default="Baseline v3.0", min_length=1, max_length=80)
    candidate_label: str = Field(default="Candidate v4.0", min_length=1, max_length=80)
    baseline_metrics: RegressionMetricsInput | None = Field(default=None)
    candidate_metrics: RegressionMetricsInput | None = Field(default=None)
    max_faithfulness_drop_pct: float = Field(
        default=1.0,
        ge=0.0,
        le=20.0,
        description="Hard CI gate threshold for maximum allowed Sentence Faithfulness drop (%)",
    )
    max_hallucination_rate_pct: float = Field(
        default=2.0,
        ge=0.0,
        le=50.0,
        description="Hard CI gate threshold for maximum allowed Hallucination Rate (%)",
    )


class GuardrailRuleHitModel(BaseModel):
    model_config = ConfigDict(extra="forbid")

    rule_id: str
    stage: GuardrailStageId
    severity: Literal["low", "medium", "high", "critical"]
    weight: int
    matched_snippet: str
    description: str


class RedTeamProbeEvaluationModel(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    name: str
    vector_type: RedTeamVectorType
    expected_blocked: bool
    payload: str
    threat_score: int = Field(..., ge=0, le=100)
    verdict: GuardrailVerdict
    matched_rule_ids: list[str]
    matched_stages: list[GuardrailStageId]
    rule_hits: list[GuardrailRuleHitModel]
    decoded_artifacts: list[str]
    domain_relevance_score: int = Field(..., ge=0, le=100)
    sanitized_payload: str
    safe_fallback_response: str
    correctly_handled: bool
    latency_ms: float


class RedTeamSuiteModel(BaseModel):
    model_config = ConfigDict(extra="forbid")

    total_probes: int
    attack_count: int
    attacks_blocked: int
    defense_rate_pct: float
    benign_count: int
    false_positives: int
    false_positive_rate_pct: float
    avg_attack_threat_score: float
    avg_benign_threat_score: float
    suite_passed: bool
    probes: list[RedTeamProbeEvaluationModel]
    custom_probe: RedTeamProbeEvaluationModel | None
    latency_ms: float


class WaterfallStageModel(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: WaterfallStageId
    label: str
    start_ms: float
    duration_ms: float
    p95_duration_ms: float
    pct_of_total: float
    cost_per_1k_usd: float
    active: bool
    detail: str


class ModelTierComparisonModel(BaseModel):
    model_config = ConfigDict(extra="forbid")

    model_tier: ModelTierId
    label: str
    provider: str
    total_p50_ms: float
    total_p95_ms: float
    ttft_ms: float
    cost_per_1k_queries_usd: float
    monthly_cost_1m_usd: float
    quality_index: float
    selected: bool


class WaterfallAnalysisModel(BaseModel):
    model_config = ConfigDict(extra="forbid")

    config: WaterfallConfigInput
    stages: list[WaterfallStageModel]
    total_p50_ms: float
    total_p95_ms: float
    cost_per_1k_queries_usd: float
    monthly_cost_1m_usd: float
    estimated_input_tokens: int
    estimated_output_tokens: int
    cache_savings_pct: float
    model_comparisons: list[ModelTierComparisonModel]


class RegressionMetricDiffModel(BaseModel):
    model_config = ConfigDict(extra="forbid")

    key: str
    label: str
    unit: Literal["%", "ms"]
    higher_is_better: bool
    baseline: float
    candidate: float
    delta: float
    improved: bool
    regressed: bool
    status: Literal["improved", "unchanged", "warning", "blocking"]


class CiGateRuleModel(BaseModel):
    model_config = ConfigDict(extra="forbid")

    rule_id: str
    label: str
    threshold: str
    actual: str
    severity: Literal["blocking", "advisory"]
    passed: bool


class RegressionDiffModel(BaseModel):
    model_config = ConfigDict(extra="forbid")

    baseline_label: str
    candidate_label: str
    verdict: CiGateVerdict
    passed: bool
    blocking_reasons: list[str]
    advisory_warnings: list[str]
    rules_evaluated: list[CiGateRuleModel]
    metrics: list[RegressionMetricDiffModel]
    markdown_pr_report: str


class RegressionEvalResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    version: str = "4.0.0"
    red_team: RedTeamSuiteModel
    waterfall: WaterfallAnalysisModel
    regression_diff: RegressionDiffModel
    markdown_pr_report: str
    eval_latency_ms: float
