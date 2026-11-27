"""Strict Pydantic v2 schemas for VectraDoc AI Enterprise v3.0 FastAPI service."""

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


class HealthResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: Literal["ok"] = "ok"
    service: str = "vectradoc-api"
    version: str = "3.0.0"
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
