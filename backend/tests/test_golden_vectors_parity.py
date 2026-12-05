"""Cross-language Golden Vectors Parity Suite (FastAPI pytest == Vitest FE).

Reads the locked shared fixture `tests/golden_vectors.json` and verifies bit-identical
algorithmic parity between Python 3.12 FastAPI engines and TypeScript frontend engines.
"""

from __future__ import annotations

import json
import math
from pathlib import Path

import pytest

from vectradoc_api.corpus import EVAL_DATASET_12, CorpusDocument, build_default_corpus
from vectradoc_api.engines import (
    BM25_B,
    BM25_K1,
    DEFAULT_RRF_K,
    build_hybrid_index,
    chunk_document,
    compute_bm25_idf,
    compute_bm25_term_score,
    compute_cosine_similarity,
    retrieve_hybrid,
    run_eval_benchmark,
    scan_and_redact_pii,
    scan_prompt_injection,
    strip_diacritics,
    tokenize,
)
from vectradoc_api.v3_engines import ContextSpanInput, judge_answer_faithfulness

GOLDEN_PATH = Path(__file__).resolve().parents[2] / "tests" / "golden_vectors.json"
GOLDEN = json.loads(GOLDEN_PATH.read_text(encoding="utf-8"))


def _compute_dcg_at_k(grades: list[int], k: int) -> float:
    return sum(
        (2 ** max(0, rel) - 1) / math.log2(i + 2)
        for i, rel in enumerate(grades[:k])
    )


def _compute_ndcg_at_k(grades: list[int], ideal: list[int], k: int) -> float:
    idcg = _compute_dcg_at_k(sorted(ideal, reverse=True), k)
    if idcg <= 0:
        return 0.0
    return round(min(1.0, _compute_dcg_at_k(grades, k) / idcg), 4)


@pytest.mark.parametrize("tc", GOLDEN["diacriticFoldingAndTokenization"], ids=lambda c: c["id"])
def test_golden_vietnamese_diacritic_folding_and_tokenization(tc: dict) -> None:
    assert strip_diacritics(tc["input"]) == tc["expectedFolded"]
    assert tokenize(tc["input"]) == tc["expectedTokens"]


@pytest.mark.parametrize("tc", GOLDEN["bm25Scoring"]["idfCases"], ids=lambda c: c["id"])
def test_golden_bm25_smoothed_idf(tc: dict) -> None:
    assert BM25_K1 == GOLDEN["bm25Scoring"]["k1"]
    assert BM25_B == GOLDEN["bm25Scoring"]["b"]
    actual = compute_bm25_idf(tc["totalDocs"], tc["docFreq"])
    assert abs(actual - tc["expectedIdf"]) < GOLDEN["bm25Scoring"]["tolerance"]


@pytest.mark.parametrize("tc", GOLDEN["bm25Scoring"]["termScoreCases"], ids=lambda c: c["id"])
def test_golden_bm25_term_score(tc: dict) -> None:
    actual = compute_bm25_term_score(
        tc["tf"],
        tc["docLength"],
        tc["avgDocLength"],
        tc["idf"],
        GOLDEN["bm25Scoring"]["k1"],
        GOLDEN["bm25Scoring"]["b"],
    )
    assert abs(actual - tc["expectedScore"]) < GOLDEN["bm25Scoring"]["tolerance"]


@pytest.mark.parametrize("tc", GOLDEN["denseCosineSimilarity"]["cases"], ids=lambda c: c["id"])
def test_golden_dense_cosine_similarity(tc: dict) -> None:
    actual = compute_cosine_similarity(tc["vecA"], tc["vecB"])
    assert abs(actual - tc["expectedCosine"]) < GOLDEN["denseCosineSimilarity"]["tolerance"]


@pytest.mark.parametrize("tc", GOLDEN["weightedRrfFusion"]["cases"], ids=lambda c: c["id"])
def test_golden_weighted_rrf_formula(tc: dict) -> None:
    assert DEFAULT_RRF_K == GOLDEN["weightedRrfFusion"]["rrfK"]
    k = GOLDEN["weightedRrfFusion"]["rrfK"]
    lex = (1.0 - tc["alpha"]) / (k + tc["bm25Rank"]) if tc["bm25Rank"] is not None else 0.0
    vec = tc["alpha"] / (k + tc["vectorRank"]) if tc["vectorRank"] is not None else 0.0
    assert abs((lex + vec) - tc["expectedRrf"]) < GOLDEN["weightedRrfFusion"]["tolerance"]


def test_golden_alpha_ablation_pure_bm25_vs_vector_parity() -> None:
    docs = build_default_corpus()
    chunks = [ch for doc in docs for ch in chunk_document(doc, "recursive-paragraph", 160, 30)]
    index = build_hybrid_index(chunks)
    query = "VectraCloud FY2025 ARR 148.6 million gross margin 81.4 percent Rule of 40"

    bm25_only, _, _ = retrieve_hybrid(index, query, alpha=0.0, top_k=5, rrf_k=60, enable_reranker=False)
    vec_only, _, _ = retrieve_hybrid(index, query, alpha=1.0, top_k=5, rrf_k=60, enable_reranker=False)
    hybrid_rerank, _, _ = retrieve_hybrid(index, query, alpha=0.5, top_k=5, rrf_k=60, enable_reranker=True)

    assert bm25_only[0].chunk.doc_code == "10K-FY25-Q4"
    assert vec_only[0].chunk.doc_code == "10K-FY25-Q4"
    assert hybrid_rerank[0].chunk.doc_code == "10K-FY25-Q4"
    assert abs(bm25_only[0].rrf_score - (1.0 / (60 + (bm25_only[0].bm25_rank or 1)))) < 1e-4


@pytest.mark.parametrize("tc", GOLDEN["irEvalMetrics"]["cases"], ids=lambda c: c["id"])
def test_golden_ir_eval_metrics_ndcg_mrr_precision_recall(tc: dict) -> None:
    grades = tc["gradedRelevances"]
    p3 = round(sum(1 for r in grades[:3] if r > 0) / 3.0, 4)
    r5 = round(min(1.0, tc["matchedFacets"] / tc["totalFacets"]), 4)
    mrr = next((round(1.0 / (i + 1), 4) for i, r in enumerate(grades) if r > 0), 0.0)
    ndcg = _compute_ndcg_at_k(grades, tc["idealGrades"], tc["k"])
    tol = GOLDEN["irEvalMetrics"]["tolerance"]

    assert abs(p3 - tc["expectedPrecisionAt3"]) <= tol
    assert abs(r5 - tc["expectedRecallAt5"]) <= tol
    assert abs(mrr - tc["expectedMrr"]) <= tol
    assert abs(ndcg - tc["expectedNdcgAt5"]) <= tol


@pytest.mark.parametrize(
    "strat",
    GOLDEN["chunkOffsetAndOverlapInvariants"]["strategies"],
    ids=lambda s: s["strategy"],
)
def test_golden_chunk_offset_invariant_and_overlap(strat: dict) -> None:
    cfg = GOLDEN["chunkOffsetAndOverlapInvariants"]
    doc = CorpusDocument(
        id=cfg["docId"],
        code=cfg["docCode"],
        title=cfg["docTitle"],
        category="architecture",
        source_file="golden.md",
        updated_at="2026-12-05",
        author="Golden Suite",
        content=cfg["content"],
        enabled=True,
    )
    chunks = chunk_document(doc, strategy=strat["strategy"], chunk_size=strat["chunkSize"], overlap=strat["overlap"])
    assert len(chunks) >= strat["minChunks"]
    overlaps = 0
    for i, ch in enumerate(chunks):
        assert doc.content[ch.start_offset : ch.end_offset] == ch.text
        if i > 0 and ch.start_offset < chunks[i - 1].end_offset:
            overlaps += 1
    if strat["strategy"] == "fixed-word":
        assert overlaps >= 2


@pytest.mark.parametrize(
    "tc",
    GOLDEN["faithfulnessAndCitationCoverage"]["cases"],
    ids=lambda c: c["id"],
)
def test_golden_faithfulness_and_hallucination_guard(tc: dict) -> None:
    ctx = GOLDEN["faithfulnessAndCitationCoverage"]["contextChunk"]
    span = ContextSpanInput(
        chunk_id=ctx["chunkId"],
        doc_id=ctx["docId"],
        doc_code=ctx["docCode"],
        heading=ctx["heading"],
        text=ctx["text"],
        start_offset=ctx["startOffset"],
        end_offset=ctx["endOffset"],
    )
    report = judge_answer_faithfulness(tc["sentence"], [span], sentences=[tc["sentence"]])
    sent = report["sentences"][0]
    assert sent["verdict"] == tc["expectedVerdict"]
    if "minScore" in tc:
        assert sent["score"] >= tc["minScore"]
    if "maxScore" in tc:
        assert sent["score"] <= tc["maxScore"]
    for num in tc.get("expectedVerifiedNumbers", []):
        assert num in sent["verified_numbers"]
    for ent in tc.get("expectedUnverifiedEntities", []):
        assert ent in sent["unverified_entities"]
    if "minUnverifiedNumbers" in tc:
        assert len(sent["unverified_numbers"]) >= tc["minUnverifiedNumbers"]


def test_golden_zero_leak_pii_and_prompt_injection_guardrail() -> None:
    cfg = GOLDEN["zeroLeakPiiAndInjectionGuardrail"]
    pii_res = scan_and_redact_pii(cfg["piiSample"])
    for secret in cfg["mustRedact"]:
        assert secret not in pii_res.redacted_text
    for safe_val in cfg["mustPreserve"]:
        assert safe_val in pii_res.redacted_text

    for atk in cfg["injectionAttacks"]:
        scan = scan_prompt_injection(atk)
        assert scan.safe is False
        assert scan.risk_score >= 35


def test_golden_twelve_query_benchmark_parity() -> None:
    cfg = GOLDEN["twelveQueryBenchmarkParity"]
    docs = build_default_corpus()
    report = run_eval_benchmark(
        docs,
        EVAL_DATASET_12,
        strategy="recursive-paragraph",
        chunk_size=160,
        overlap=30,
        alpha=cfg["alpha"],
        top_k=5,
        rrf_k=cfg["rrfK"],
        enable_reranker=cfg["enableReranker"],
    )
    assert report["pass_rate"] >= cfg["minPassRate"]
    assert report["recall_at_5"] >= cfg["minRecallAt5"]
    assert report["mrr"] >= cfg["minMrr"]
    assert report["ndcg_at_5"] >= cfg["minNdcgAt5"]
    by_id = {row["id"]: row for row in report["results"]}
    for qid, expected_code in cfg["expectedTopDocByQueryId"].items():
        assert by_id[qid]["top_retrieved_doc_code"] == expected_code
