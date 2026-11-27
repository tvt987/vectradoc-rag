"""Strict Pydantic v2 schemas for VectraDoc AI Enterprise v2.0 FastAPI service."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

ChunkingStrategy = Literal["recursive-paragraph", "fixed-word", "sentence-window"]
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
    version: str = "2.0.0"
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
