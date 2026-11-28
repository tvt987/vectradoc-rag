"""VectraDoc AI Enterprise v4.0 — Production FastAPI Service."""

from __future__ import annotations

import threading
import time
import uuid
from datetime import date

from fastapi import FastAPI, Query, status
from fastapi.middleware.cors import CORSMiddleware

from . import __version__
from .corpus import EVAL_DATASET_12, CorpusDocument, build_default_corpus
from .engines import (
    DocumentChunk,
    HybridIndex,
    build_hybrid_index,
    chunk_document,
    count_words,
    retrieve_hybrid,
    run_eval_benchmark,
    scan_and_redact_pii,
    scan_prompt_injection,
    synthesize_grounded_answer,
)
from .schemas import (
    ChunkEvalRequest,
    ChunkEvalResponse,
    CitationSpan,
    ClaimAuditModel,
    DocumentListResponse,
    DocumentSummary,
    EntityCategory,
    EvalQueryResultModel,
    EvalReportResponse,
    EvalRequest,
    FaithfulnessRequest,
    FaithfulnessResponse,
    HealthResponse,
    IngestRequest,
    IngestResponse,
    InjectionDetectionModel,
    InjectionScanModel,
    KnowledgeGraphResponse,
    PiiFindingModel,
    PiiScanRequest,
    PiiScanResponse,
    QueryRequest,
    QueryResponse,
    RegressionEvalRequest,
    RegressionEvalResponse,
    RetrievedChunkScore,
)
from .v3_engines import (
    ContextSpanInput,
    extract_knowledge_graph,
    judge_answer_faithfulness,
    retrieved_chunks_to_context_inputs,
    run_chunk_eval,
)
from .v4_engines import run_regression_eval_suite


class WorkspaceStore:
    """Thread-safe in-memory document corpus and live Hybrid BM25 + Cosine index store."""

    def __init__(self) -> None:
        self._lock = threading.RLock()
        self.documents: list[CorpusDocument] = []
        self.chunks: list[DocumentChunk] = []
        self.index: HybridIndex = build_hybrid_index([])
        self.last_index_latency_ms: float = 0.0
        self.reset()

    def reset(self) -> None:
        with self._lock:
            self.documents = build_default_corpus()
            self._rebuild_index_locked()

    def _rebuild_index_locked(self) -> None:
        start = time.perf_counter()
        all_chunks: list[DocumentChunk] = []
        for doc in self.documents:
            if doc.enabled:
                all_chunks.extend(
                    chunk_document(
                        doc,
                        strategy="recursive-paragraph",
                        chunk_size=160,
                        overlap=30,
                    )
                )
        self.chunks = all_chunks
        self.index = build_hybrid_index(all_chunks)
        self.last_index_latency_ms = round((time.perf_counter() - start) * 1000.0, 2)

    def summarize_document(self, doc: CorpusDocument) -> DocumentSummary:
        chunk_count = sum(1 for c in self.chunks if c.doc_id == doc.id)
        pii_scan = scan_and_redact_pii(doc.content)
        return DocumentSummary(
            id=doc.id,
            title=doc.title,
            code=doc.code,
            category=doc.category,
            source_file=doc.source_file,
            updated_at=doc.updated_at,
            author=doc.author,
            enabled=doc.enabled,
            is_built_in=doc.is_built_in,
            word_count=count_words(doc.content),
            chunk_count=chunk_count,
            pii_entity_count=len(pii_scan.findings),
        )

    def list_documents(self) -> DocumentListResponse:
        with self._lock:
            summaries = [self.summarize_document(d) for d in self.documents]
            return DocumentListResponse(
                total_documents=len(summaries),
                total_chunks=len(self.chunks),
                documents=summaries,
            )

    def ingest_document(self, payload: IngestRequest) -> IngestResponse:
        with self._lock:
            pii_result = scan_and_redact_pii(payload.content)
            final_content = (
                pii_result.redacted_text
                if payload.redact_pii_pre_index
                else payload.content
            )
            doc = CorpusDocument(
                id=f"doc-api-{uuid.uuid4().hex[:10]}",
                title=payload.title.strip(),
                code=payload.code.strip().upper(),
                category=payload.category,
                source_file=payload.source_file.strip(),
                updated_at=date.today().isoformat(),
                author=payload.author.strip() or "API Client",
                content=final_content,
                enabled=True,
                is_built_in=False,
            )
            self.documents.insert(0, doc)
            self._rebuild_index_locked()

            chunks_for_doc = sum(1 for c in self.chunks if c.doc_id == doc.id)
            summary = self.summarize_document(doc)
            finding_models = [
                PiiFindingModel(
                    type=f.type,
                    masked_preview=f.masked_preview,
                    start_offset=f.start_offset,
                    end_offset=f.end_offset,
                    confidence=f.confidence,
                    replacement=f.replacement,
                )
                for f in pii_result.findings
            ]
            return IngestResponse(
                document=summary,
                chunks_created=chunks_for_doc,
                pii_redacted_count=(
                    len(finding_models) if payload.redact_pii_pre_index else 0
                ),
                pii_findings=finding_models,
                index_latency_ms=self.last_index_latency_ms,
            )


store = WorkspaceStore()

app = FastAPI(
    title="VectraDoc AI Enterprise API",
    version=__version__,
    description=(
        "Enterprise Hybrid RAG & Citation Faithfulness v4.0 backend providing Okapi BM25 + "
        "TF-IDF N-Gram Cosine + Reciprocal Rank Fusion (RRF), Cross-Encoder Precision "
        "Reranking, Live Chunking Parameter & Eval Impact Lab, Multi-Document Knowledge Graph, "
        "Sentence-Level Faithfulness Judge, Prompt-Injection Red-Team Guardrail Bench, "
        "5-Stage RAG Latency/Cost Waterfall, CI Golden-Dataset Regression Merge Gate, and Luhn/Regex PII Redaction."
    ),
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://localhost:4173",
        "http://localhost:3000",
        "http://127.0.0.1:5173",
        "http://127.0.0.1:4173",
    ],
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)


def _to_injection_model(report) -> InjectionScanModel:
    return InjectionScanModel(
        safe=report.safe,
        risk_score=report.risk_score,
        risk_level=report.risk_level,
        detections=[
            InjectionDetectionModel(
                rule_id=d.rule_id,
                category=d.category,
                severity=d.severity,
                matched_text=d.matched_text,
                description=d.description,
            )
            for d in report.detections
        ],
    )


def _to_pii_model(finding) -> PiiFindingModel:
    return PiiFindingModel(
        type=finding.type,
        masked_preview=finding.masked_preview,
        start_offset=finding.start_offset,
        end_offset=finding.end_offset,
        confidence=finding.confidence,
        replacement=finding.replacement,
    )


@app.get("/health", response_model=HealthResponse, tags=["System"])
def health_check() -> HealthResponse:
    """Return service liveness, active document counts, and loaded engine capabilities."""
    return HealthResponse(
        status="ok",
        service="vectradoc-api",
        version=__version__,
        active_documents=sum(1 for d in store.documents if d.enabled),
        total_chunks=len(store.chunks),
        index_latency_ms=store.last_index_latency_ms,
        engines=[
            "okapi-bm25",
            "tfidf-ngram-cosine",
            "weighted-rrf",
            "cross-encoder-reranker",
            "luhn-pii-guard",
            "prompt-injection-firewall",
            "ir-eval-harness",
            "knowledge-graph-extractor",
            "chunking-eval-lab",
            "sentence-faithfulness-judge",
            "red-team-guardrail-bench",
            "latency-cost-waterfall",
            "ci-golden-regression-gate",
        ],
    )


@app.get("/api/v1/documents", response_model=DocumentListResponse, tags=["Corpus"])
def list_documents() -> DocumentListResponse:
    """List all enterprise and custom documents currently loaded in the workspace."""
    return store.list_documents()


@app.post(
    "/api/v1/documents/ingest",
    response_model=IngestResponse,
    status_code=status.HTTP_201_CREATED,
    tags=["Corpus"],
)
def ingest_document(payload: IngestRequest) -> IngestResponse:
    """Ingest a custom document, optionally scrub PII pre-index, and rebuild Hybrid BM25 + Vector index."""
    return store.ingest_document(payload)


@app.post("/api/v1/query", response_model=QueryResponse, tags=["Retrieval & Synthesis"])
def query_workspace(payload: QueryRequest) -> QueryResponse:
    """Execute Hybrid BM25 + Vector Cosine + RRF + Rerank retrieval and grounded citation synthesis."""
    total_start = time.perf_counter()
    retrieved, _, retrieval_latency_ms = retrieve_hybrid(
        store.index,
        payload.query,
        alpha=payload.alpha,
        top_k=payload.top_k,
        rrf_k=payload.rrf_k,
        enable_reranker=payload.enable_reranker,
    )

    synth = synthesize_grounded_answer(
        payload.query,
        retrieved,
        enable_pii_guard=payload.enable_pii_guard,
        block_prompt_injection=payload.block_prompt_injection,
    )

    total_latency_ms = round((time.perf_counter() - total_start) * 1000.0, 2)

    return QueryResponse(
        query=payload.query,
        answer=synth.answer,
        citations=[
            CitationSpan(
                citation_number=c.citation_number,
                chunk_id=c.chunk_id,
                doc_id=c.doc_id,
                doc_title=c.doc_title,
                doc_code=c.doc_code,
                heading=c.heading,
                start_offset=c.start_offset,
                end_offset=c.end_offset,
                sentence_start_offset=c.sentence_start_offset,
                sentence_end_offset=c.sentence_end_offset,
                quote=c.quote,
                bm25_score=c.bm25_score,
                cosine_score=c.cosine_score,
                rrf_score=c.rrf_score,
                final_score=c.final_score,
            )
            for c in synth.citations
        ],
        retrieved_chunks=[
            RetrievedChunkScore(
                chunk_id=r.chunk.id,
                doc_id=r.chunk.doc_id,
                doc_code=r.chunk.doc_code,
                heading=r.chunk.heading,
                start_offset=r.chunk.start_offset,
                end_offset=r.chunk.end_offset,
                bm25_score=r.bm25_score,
                bm25_rank=r.bm25_rank,
                cosine_score=r.cosine_score,
                vector_rank=r.vector_rank,
                rrf_score=r.rrf_score,
                rerank_score=r.rerank_score,
                final_score=r.final_score,
                matched_terms=r.matched_terms,
                proximity_score=r.proximity_score,
                phrase_boost=r.phrase_boost,
                heading_boost=r.heading_boost,
            )
            for r in retrieved
        ],
        faithfulness_score=synth.faithfulness_score,
        context_coverage=synth.context_coverage,
        abstained=synth.abstained,
        injection_blocked=synth.injection_blocked,
        injection_report=_to_injection_model(synth.injection_report),
        pii_redacted_count=synth.pii_redacted_count,
        pii_detections=[_to_pii_model(f) for f in synth.pii_detections],
        claims=[
            ClaimAuditModel(
                sentence_index=cl.sentence_index,
                sentence=cl.sentence,
                citation_numbers=cl.citation_numbers,
                support_score=cl.support_score,
                verified_numbers=cl.verified_numbers,
                unverified_numbers=cl.unverified_numbers,
                supported=cl.supported,
                reason=cl.reason,
            )
            for cl in synth.claims
        ],
        retrieval_latency_ms=retrieval_latency_ms,
        total_latency_ms=total_latency_ms,
    )


@app.post("/api/v1/eval/run", response_model=EvalReportResponse, tags=["Evaluation"])
def run_evaluation(payload: EvalRequest | None = None) -> EvalReportResponse:
    """Run the 12-query IR benchmark returning Precision@3, Recall@5, MRR, and corpus NDCG@5."""
    req = payload or EvalRequest()
    report = run_eval_benchmark(
        store.documents,
        EVAL_DATASET_12,
        strategy=req.strategy,
        chunk_size=req.chunk_size,
        overlap=req.overlap,
        alpha=req.alpha,
        top_k=req.top_k,
        rrf_k=req.rrf_k,
        enable_reranker=req.enable_reranker,
    )
    return EvalReportResponse(
        timestamp=report["timestamp"],
        strategy=report["strategy"],
        chunk_size=report["chunk_size"],
        overlap=report["overlap"],
        alpha=report["alpha"],
        enable_reranker=report["enable_reranker"],
        total_queries=report["total_queries"],
        passed_queries=report["passed_queries"],
        pass_rate=report["pass_rate"],
        precision_at_3=report["precision_at_3"],
        recall_at_5=report["recall_at_5"],
        mrr=report["mrr"],
        ndcg_at_5=report["ndcg_at_5"],
        avg_latency_ms=report["avg_latency_ms"],
        results=[EvalQueryResultModel(**row) for row in report["results"]],
    )


@app.post("/api/v1/security/scan-pii", response_model=PiiScanResponse, tags=["Security"])
def scan_pii_endpoint(payload: PiiScanRequest) -> PiiScanResponse:
    """Scan raw text for Luhn credit cards, VN CCCD, US SSN, phones, emails, API keys, and prompt injections."""
    pii = scan_and_redact_pii(payload.text)
    inj = scan_prompt_injection(payload.text)
    return PiiScanResponse(
        original_length=pii.original_length,
        redacted_text=pii.redacted_text,
        findings=[_to_pii_model(f) for f in pii.findings],
        counts_by_type=pii.counts_by_type,
        injection_report=_to_injection_model(inj),
    )


@app.post(
    "/api/v1/rag/chunk-eval",
    response_model=ChunkEvalResponse,
    tags=["RAG Lab v3.0"],
)
def chunk_eval_endpoint(payload: ChunkEvalRequest | None = None) -> ChunkEvalResponse:
    """Evaluate custom character-budget chunk_size (160-720) & overlap (0-140) against 12 golden queries."""
    req = payload or ChunkEvalRequest()
    report = run_chunk_eval(
        store.documents,
        EVAL_DATASET_12,
        strategy=req.strategy,
        chunk_size=req.chunk_size,
        overlap=req.overlap,
        alpha=req.alpha,
        top_k=req.top_k,
        enable_reranker=req.enable_reranker,
        baseline_strategy=req.baseline_strategy,
        baseline_chunk_size=req.baseline_chunk_size,
        baseline_overlap=req.baseline_overlap,
    )
    return ChunkEvalResponse(**report)


@app.post(
    "/api/v1/rag/faithfulness",
    response_model=FaithfulnessResponse,
    tags=["RAG Lab v3.0"],
)
def faithfulness_judge_endpoint(payload: FaithfulnessRequest) -> FaithfulnessResponse:
    """Evaluate sentence-level claim grounding & hallucination risk against top-K context spans."""
    if payload.chunks is not None:
        ctx_spans = [
            ContextSpanInput(
                chunk_id=c.chunk_id,
                doc_id=c.doc_id,
                doc_code=c.doc_code,
                heading=c.heading,
                text=c.text,
                start_offset=c.start_offset,
                end_offset=c.end_offset or (c.start_offset + len(c.text)),
            )
            for c in payload.chunks
        ]
    else:
        search_q = payload.query or payload.answer
        retrieved, _, _ = retrieve_hybrid(
            store.index,
            search_q,
            alpha=0.5,
            top_k=payload.top_k,
            enable_reranker=True,
        )
        ctx_spans = retrieved_chunks_to_context_inputs(retrieved)

    report = judge_answer_faithfulness(
        payload.answer,
        ctx_spans,
        sentences=payload.sentences,
    )
    return FaithfulnessResponse(**report)


@app.get(
    "/api/v1/rag/knowledge-graph",
    response_model=KnowledgeGraphResponse,
    tags=["RAG Lab v3.0"],
)
def knowledge_graph_endpoint(
    category: EntityCategory | None = Query(default=None),
    cross_doc_only: bool = Query(default=False),
    entity_id: str | None = Query(default=None),
) -> KnowledgeGraphResponse:
    """Extract multi-document entity-document knowledge graph with co-occurrence edges and chunk excerpts."""
    payload = extract_knowledge_graph(
        store.documents,
        store.chunks,
        category=category,
        cross_doc_only=cross_doc_only,
        entity_id=entity_id,
    )
    return KnowledgeGraphResponse(**payload)


@app.post(
    "/api/v1/rag/regression-eval",
    response_model=RegressionEvalResponse,
    tags=["RAG Lab v4.0"],
)
def regression_eval_endpoint(
    payload: RegressionEvalRequest | None = None,
) -> RegressionEvalResponse:
    """Run v4.0 Red-Team Security Bench, 5-Stage Latency/Cost Waterfall, and CI Golden-Dataset Regression Diff."""
    req = payload or RegressionEvalRequest()
    report = run_regression_eval_suite(
        custom_payload=req.custom_payload,
        run_red_team=req.run_red_team_suite,
        corpus_scale_chunks=req.waterfall.corpus_scale_chunks,
        top_k=req.waterfall.top_k,
        enable_reranker=req.waterfall.enable_reranker,
        model_tier=req.waterfall.model_tier,
        semantic_cache_hit_pct=req.waterfall.semantic_cache_hit_pct,
        baseline_metrics=(
            req.baseline_metrics.model_dump() if req.baseline_metrics is not None else None
        ),
        candidate_metrics=(
            req.candidate_metrics.model_dump() if req.candidate_metrics is not None else None
        ),
        baseline_label=req.baseline_label,
        candidate_label=req.candidate_label,
        max_faithfulness_drop_pct=req.max_faithfulness_drop_pct,
        max_hallucination_rate_pct=req.max_hallucination_rate_pct,
    )
    return RegressionEvalResponse(**report)
