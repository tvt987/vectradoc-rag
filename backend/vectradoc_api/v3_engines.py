"""VectraDoc AI v3.0 Python Engines:
  7. Character-Budget Chunking Parameter & 12-Query Eval Impact Lab
  8. Sentence-Level Grounding & Hallucination Faithfulness Judge
  9. Deterministic Multi-Document Knowledge Graph & Cross-Doc Entity Extractor
"""

from __future__ import annotations

import math
import re
import time
from collections import defaultdict
from dataclasses import dataclass
from typing import Literal

from .corpus import CorpusDocument, EvalQueryCase
from .engines import (
    DEFAULT_RRF_K,
    DocumentChunk,
    RetrievedChunk,
    _dcg_at_k,
    _extract_headings,
    _grade_chunk,
    _resolve_heading,
    build_hybrid_index,
    count_words,
    light_stem,
    retrieve_hybrid,
    split_sentence_spans,
    strip_diacritics,
    tokenize,
)

ChunkLabStrategy = Literal["fixed-window", "sentence-semantic"]
FaithfulnessVerdict = Literal["SUPPORTED", "PARTIAL", "UNSUPPORTED"]
EntityCategory = Literal["security", "compliance", "architecture", "finance", "ai-rag"]

MIN_LAB_CHUNK_CHARS = 160
MAX_LAB_CHUNK_CHARS = 720
MIN_LAB_OVERLAP_CHARS = 0
MAX_LAB_OVERLAP_CHARS = 140


# ---------------------------------------------------------------------------
# 7. Live Chunking Parameter & Eval Impact Lab (160-720 chars / 0-140 overlap)
# ---------------------------------------------------------------------------


def estimate_token_count(text: str) -> int:
    """Deterministic BPE-proxy subword token counter."""
    trimmed = text.strip()
    if not trimmed:
        return 0
    sub_tokens = re.findall(r"[A-Za-z0-9\u00C0-\u024F\u1E00-\u1EFF]+|[^\sA-Za-z0-9]", trimmed)
    if not sub_tokens:
        return max(1, count_words(trimmed))
    total = sum(math.ceil(len(tok) / 5) if len(tok) > 9 else 1 for tok in sub_tokens)
    return max(1, total)


def _chunk_fixed_char_window(
    doc: CorpusDocument,
    chunk_size: int,
    overlap: int,
    headings: list[tuple[int, str]],
) -> list[DocumentChunk]:
    content = doc.content
    length = len(content)
    if length == 0:
        return []

    step = max(20, chunk_size - overlap)
    chunks: list[DocumentChunk] = []
    cursor = 0

    while cursor < length:
        raw_start = cursor
        raw_end = min(length, raw_start + chunk_size)

        if raw_end < length and not content[raw_end].isspace():
            floor = max(raw_start + int(chunk_size * 0.72), raw_end - 22)
            for i in range(raw_end, floor - 1, -1):
                if content[i].isspace():
                    raw_end = i
                    break

        while raw_start < raw_end and content[raw_start].isspace():
            raw_start += 1
        while raw_end > raw_start and content[raw_end - 1].isspace():
            raw_end -= 1

        if raw_end > raw_start:
            text = content[raw_start:raw_end]
            chunks.append(
                DocumentChunk(
                    id=f"{doc.id}::lab{len(chunks)}",
                    doc_id=doc.id,
                    doc_title=doc.title,
                    doc_code=doc.code,
                    chunk_index=len(chunks),
                    heading=_resolve_heading(headings, raw_start, doc.title),
                    text=text,
                    word_count=count_words(text),
                    start_offset=raw_start,
                    end_offset=raw_end,
                )
            )

        if raw_end >= length:
            break

        next_cursor = (
            max(cursor + 20, raw_end - overlap) if overlap > 0 else max(cursor + step, raw_end)
        )
        aligned = next_cursor
        if (
            0 < aligned < length
            and not content[aligned - 1].isspace()
            and not content[aligned].isspace()
        ):
            forward = aligned
            while forward < raw_end and not content[forward].isspace():
                forward += 1
            if forward < raw_end:
                aligned = forward + 1
        cursor = max(cursor + 1, aligned)

    return chunks


def _chunk_sentence_semantic(
    doc: CorpusDocument,
    chunk_size: int,
    overlap: int,
    headings: list[tuple[int, str]],
) -> list[DocumentChunk]:
    content = doc.content
    raw_sentences = split_sentence_spans(content, 0)
    if not raw_sentences:
        return []

    units: list[tuple[int, int, bool]] = []
    for s in raw_sentences:
        is_heading = bool(re.match(r"^#{1,4}\s+", s.text))
        char_len = s.end_offset - s.start_offset
        if char_len <= chunk_size:
            units.append((s.start_offset, s.end_offset, is_heading))
        else:
            pos = s.start_offset
            while pos < s.end_offset:
                end = min(s.end_offset, pos + chunk_size)
                if end < s.end_offset:
                    floor = max(pos + int(chunk_size * 0.65), end - 28)
                    for i in range(end, floor - 1, -1):
                        if content[i].isspace():
                            end = i
                            break
                s_trim, e_trim = pos, end
                while s_trim < e_trim and content[s_trim].isspace():
                    s_trim += 1
                while e_trim > s_trim and content[e_trim - 1].isspace():
                    e_trim -= 1
                if e_trim > s_trim:
                    units.append((s_trim, e_trim, False))
                pos = max(pos + 1, end)

    chunks: list[DocumentChunk] = []
    idx = 0
    pending_overlap_start: int | None = None

    while idx < len(units):
        base_start = (
            pending_overlap_start
            if (pending_overlap_start is not None and pending_overlap_start < units[idx][0])
            else units[idx][0]
        )
        end_idx = idx
        while end_idx + 1 < len(units):
            next_start, next_end, next_is_head = units[end_idx + 1]
            cur_chars = units[end_idx][1] - base_start
            if next_is_head and cur_chars >= min(110, int(chunk_size * 0.45)):
                break
            if (next_end - base_start) <= chunk_size:
                end_idx += 1
            else:
                break

        start_off = base_start
        end_off = units[end_idx][1]
        text = content[start_off:end_off]
        chunks.append(
            DocumentChunk(
                id=f"{doc.id}::lab{len(chunks)}",
                doc_id=doc.id,
                doc_title=doc.title,
                doc_code=doc.code,
                chunk_index=len(chunks),
                heading=_resolve_heading(headings, units[idx][0], doc.title),
                text=text,
                word_count=count_words(text),
                start_offset=start_off,
                end_offset=end_off,
            )
        )

        if end_idx >= len(units) - 1:
            break

        next_starts_head = units[end_idx + 1][2]
        if overlap > 0 and not next_starts_head:
            back_idx = end_idx
            stepped = False
            while back_idx > idx and (units[end_idx][1] - units[back_idx][0]) <= overlap:
                back_idx -= 1
                stepped = True
            if stepped and back_idx + 1 > idx:
                idx = back_idx + 1
                pending_overlap_start = None
            else:
                tail = max(start_off + 1, end_off - overlap)
                while tail < end_off and tail > start_off and not content[tail - 1].isspace():
                    tail += 1
                while tail < end_off and content[tail].isspace():
                    tail += 1
                idx = end_idx + 1
                pending_overlap_start = (
                    tail if (start_off < tail < units[idx][0]) else None
                )
        else:
            idx = end_idx + 1
            pending_overlap_start = None

    return chunks


def chunk_document_by_chars(
    doc: CorpusDocument,
    *,
    strategy: ChunkLabStrategy = "sentence-semantic",
    chunk_size: int = 440,
    overlap: int = 60,
) -> list[DocumentChunk]:
    if not doc.content or not doc.content.strip():
        return []
    safe_size = max(MIN_LAB_CHUNK_CHARS, min(MAX_LAB_CHUNK_CHARS, int(chunk_size)))
    safe_overlap = max(
        MIN_LAB_OVERLAP_CHARS, min(MAX_LAB_OVERLAP_CHARS, safe_size - 20, int(overlap))
    )
    headings = _extract_headings(doc.content)
    if strategy == "fixed-window":
        return _chunk_fixed_char_window(doc, safe_size, safe_overlap, headings)
    return _chunk_sentence_semantic(doc, safe_size, safe_overlap, headings)


def _run_golden_eval_over_chunks(
    chunks: list[DocumentChunk],
    eval_cases: list[EvalQueryCase],
    *,
    alpha: float,
    top_k: int,
    enable_reranker: bool,
) -> dict:
    index = build_hybrid_index(chunks)
    per_query: list[dict] = []

    for case in eval_cases:
        retrieved, _, latency_ms = retrieve_hybrid(
            index,
            case.query,
            alpha=alpha,
            top_k=max(5, top_k),
            rrf_k=DEFAULT_RRF_K,
            enable_reranker=enable_reranker,
        )
        top5 = retrieved[:5]
        graded = [
            _grade_chunk(r.chunk.doc_id, r.chunk.heading, r.chunk.text, case) for r in top5
        ]
        grades = [g for g, _ in graded]
        covered_facets = {idx for _, idxs in graded for idx in idxs}

        corpus_ideal = sorted(
            (
                g
                for entry in index.entries
                for g in [
                    _grade_chunk(
                        entry.chunk.doc_id, entry.chunk.heading, entry.chunk.text, case
                    )[0]
                ]
                if g > 0
            ),
            reverse=True,
        )

        p_at_3 = round(sum(1 for g in grades[:3] if g > 0) / 3.0, 4)
        total_facets = len(case.expected_keyword_groups)
        r_at_5 = (
            round(min(1.0, len(covered_facets) / total_facets), 4)
            if total_facets > 0
            else 0.0
        )
        rr = next((round(1.0 / (i + 1), 4) for i, g in enumerate(grades) if g > 0), 0.0)
        idcg = _dcg_at_k(corpus_ideal, 5)
        ndcg_at_5 = round(min(1.0, _dcg_at_k(grades, 5) / idcg), 4) if idcg > 0 else 0.0
        passed = rr >= 0.5 and r_at_5 >= 0.5

        per_query.append(
            {
                "id": case.id,
                "query": case.query,
                "expected_doc_id": case.expected_doc_id,
                "expected_doc_code": case.expected_doc_code,
                "top_retrieved_doc_id": top5[0].chunk.doc_id if top5 else None,
                "top_retrieved_doc_code": top5[0].chunk.doc_code if top5 else None,
                "precision_at_3": p_at_3,
                "recall_at_5": r_at_5,
                "reciprocal_rank": rr,
                "ndcg_at_5": ndcg_at_5,
                "latency_ms": latency_ms,
                "matched_facets": len(covered_facets),
                "total_facets": total_facets,
                "passed": passed,
            }
        )

    n = len(per_query) or 1
    passed_count = sum(1 for r in per_query if r["passed"])
    total_chunks = len(chunks)
    total_tokens = sum(estimate_token_count(c.text) for c in chunks)
    total_chars = sum(c.end_offset - c.start_offset for c in chunks)

    return {
        "total_chunks": total_chunks,
        "avg_tokens_per_chunk": round(total_tokens / total_chunks, 1) if total_chunks else 0.0,
        "avg_chars_per_chunk": round(total_chars / total_chunks, 1) if total_chunks else 0.0,
        "total_queries": len(per_query),
        "passed_queries": passed_count,
        "pass_rate": round(passed_count / n, 4),
        "precision_at_3": round(sum(r["precision_at_3"] for r in per_query) / n, 4),
        "recall_at_5": round(sum(r["recall_at_5"] for r in per_query) / n, 4),
        "mrr": round(sum(r["reciprocal_rank"] for r in per_query) / n, 4),
        "ndcg_at_5": round(sum(r["ndcg_at_5"] for r in per_query) / n, 4),
        "results": per_query,
    }


def _build_chunk_ribbons(
    documents: list[CorpusDocument], chunks: list[DocumentChunk]
) -> list[dict]:
    by_doc: dict[str, list[DocumentChunk]] = defaultdict(list)
    for ch in chunks:
        by_doc[ch.doc_id].append(ch)

    ribbons: list[dict] = []
    for doc in documents:
        if not doc.enabled:
            continue
        total_chars = max(1, len(doc.content))
        doc_chunks = sorted(by_doc.get(doc.id, []), key=lambda c: c.chunk_index)
        segments: list[dict] = []
        total_tokens = 0

        for idx, ch in enumerate(doc_chunks):
            prev = doc_chunks[idx - 1] if idx > 0 else None
            has_overlap = prev is not None and ch.start_offset < prev.end_offset
            ov_start = ch.start_offset if has_overlap else None
            ov_end = min(ch.end_offset, prev.end_offset) if has_overlap and prev else None
            ov_chars = max(0, ov_end - ov_start) if (ov_start is not None and ov_end is not None) else 0
            toks = estimate_token_count(ch.text)
            total_tokens += toks

            segments.append(
                {
                    "chunk_id": ch.id,
                    "doc_id": ch.doc_id,
                    "doc_code": ch.doc_code,
                    "chunk_index": ch.chunk_index,
                    "heading": ch.heading,
                    "start_offset": ch.start_offset,
                    "end_offset": ch.end_offset,
                    "char_length": ch.end_offset - ch.start_offset,
                    "token_count": toks,
                    "overlap_with_prev_chars": ov_chars,
                    "start_pct": round((ch.start_offset / total_chars) * 100.0, 2),
                    "width_pct": round(
                        max(1.2, ((ch.end_offset - ch.start_offset) / total_chars) * 100.0), 2
                    ),
                }
            )

        ribbons.append(
            {
                "doc_id": doc.id,
                "doc_code": doc.code,
                "doc_title": doc.title,
                "total_chars": len(doc.content),
                "total_chunks": len(segments),
                "avg_tokens": round(total_tokens / len(segments), 1) if segments else 0.0,
                "segments": segments,
            }
        )
    return ribbons


def run_chunk_eval(
    documents: list[CorpusDocument],
    eval_cases: list[EvalQueryCase],
    *,
    strategy: ChunkLabStrategy = "sentence-semantic",
    chunk_size: int = 440,
    overlap: int = 60,
    alpha: float = 0.5,
    top_k: int = 5,
    enable_reranker: bool = True,
    baseline_strategy: ChunkLabStrategy = "sentence-semantic",
    baseline_chunk_size: int = 440,
    baseline_overlap: int = 60,
) -> dict:
    """Re-chunk active corpus with char-budget params and run the 12-query golden benchmark."""
    c_start = time.perf_counter()
    chunks: list[DocumentChunk] = []
    for doc in documents:
        if doc.enabled:
            chunks.extend(
                chunk_document_by_chars(
                    doc, strategy=strategy, chunk_size=chunk_size, overlap=overlap
                )
            )
    chunking_latency_ms = round((time.perf_counter() - c_start) * 1000.0, 2)

    e_start = time.perf_counter()
    current = _run_golden_eval_over_chunks(
        chunks, eval_cases, alpha=alpha, top_k=top_k, enable_reranker=enable_reranker
    )
    eval_latency_ms = round((time.perf_counter() - e_start) * 1000.0, 2)

    if (
        strategy == baseline_strategy
        and chunk_size == baseline_chunk_size
        and overlap == baseline_overlap
    ):
        baseline = current
    else:
        base_chunks: list[DocumentChunk] = []
        for doc in documents:
            if doc.enabled:
                base_chunks.extend(
                    chunk_document_by_chars(
                        doc,
                        strategy=baseline_strategy,
                        chunk_size=baseline_chunk_size,
                        overlap=baseline_overlap,
                    )
                )
        baseline = _run_golden_eval_over_chunks(
            base_chunks,
            eval_cases,
            alpha=alpha,
            top_k=top_k,
            enable_reranker=enable_reranker,
        )

    deltas = {
        "total_chunks_delta": current["total_chunks"] - baseline["total_chunks"],
        "avg_tokens_delta": round(
            current["avg_tokens_per_chunk"] - baseline["avg_tokens_per_chunk"], 1
        ),
        "recall_at_5_delta": round(current["recall_at_5"] - baseline["recall_at_5"], 4),
        "mrr_delta": round(current["mrr"] - baseline["mrr"], 4),
        "ndcg_at_5_delta": round(current["ndcg_at_5"] - baseline["ndcg_at_5"], 4),
        "precision_at_3_delta": round(
            current["precision_at_3"] - baseline["precision_at_3"], 4
        ),
    }

    return {
        "strategy": strategy,
        "chunk_size": chunk_size,
        "overlap": overlap,
        "total_chunks": current["total_chunks"],
        "avg_tokens_per_chunk": current["avg_tokens_per_chunk"],
        "avg_chars_per_chunk": current["avg_chars_per_chunk"],
        "total_queries": current["total_queries"],
        "passed_queries": current["passed_queries"],
        "pass_rate": current["pass_rate"],
        "precision_at_3": current["precision_at_3"],
        "recall_at_5": current["recall_at_5"],
        "mrr": current["mrr"],
        "ndcg_at_5": current["ndcg_at_5"],
        "chunking_latency_ms": chunking_latency_ms,
        "eval_latency_ms": eval_latency_ms,
        "deltas": deltas,
        "ribbons": _build_chunk_ribbons(documents, chunks),
        "results": current["results"],
    }


# ---------------------------------------------------------------------------
# 8. Sentence-Level Grounding & Hallucination Faithfulness Judge
# ---------------------------------------------------------------------------

_INLINE_CITE_RE = re.compile(r"\s*(?:\[\d+\])+\s*")
_NUM_CLAIM_RE = re.compile(
    r"\$?\d+(?:[.,]\d+)?%?(?:[KMBkmb]\b|ms\b|rps\b|bps\b|h\b|hr\b|hrs\b|days?\b)?"
)
_COMMON_STARTERS = frozenset(
    {
        "the", "this", "that", "these", "those", "when", "where", "while", "with",
        "under", "upon", "every", "all", "prior", "after", "before", "during",
        "within", "however", "additionally", "furthermore", "moreover", "therefore",
        "combining", "switching", "processing", "automated", "production", "enterprise",
        "security", "customer", "customers", "management", "engineering", "administrative",
        "registered", "synthetic", "fourth-quarter", "full-year", "non-gaap", "average",
        "layer", "basic", "sensitive", "primary", "staging", "read-only", "multi-region",
    }
)
_TECH_ENTITY_PATTERNS = [
    re.compile(r"\.NET\s*\d+", re.IGNORECASE),
    re.compile(r"\bAES-256(?:-GCM)?\b", re.IGNORECASE),
    re.compile(r"\bTLS\s*1\.\d\b", re.IGNORECASE),
    re.compile(r"\bSOC\s*2(?:\s*Type\s*II)?\b", re.IGNORECASE),
    re.compile(r"\bDecree\s*13(?:\/2023\/ND-CP)?\b", re.IGNORECASE),
    re.compile(r"\bForm\s*03\b", re.IGNORECASE),
    re.compile(r"\bRule\s+of\s+40\b", re.IGNORECASE),
    re.compile(r"\bSEV-[1-4]\b", re.IGNORECASE),
    re.compile(r"\bCVSS\s*\d+(?:\.\d+)?\b", re.IGNORECASE),
    re.compile(r"\bHTTP\s*\d{3}\b", re.IGNORECASE),
    re.compile(
        r"\b(?:AWS|KMS|WORM|SIEM|DPIA|TIA|PDPD|CCCD|SSN|OIDC|FIDO2|MFA|IAM|JWKS|SLO|SLA|RPO|RTO|ARR|GAAP|FCF|NDR|POS|ORM|DLP|SAST|SCA|RAG|LLM|RRF|BM25|HNSW|SQL|API|PII|A05|CC6|CC7)\b"
    ),
    re.compile(r"\b[A-Z]{2,}[A-Z0-9_-]{1,}\b"),
]
_PROPER_TECH_RE = re.compile(
    r"^(?:Vietnam|Vietnamese|Con|Cung|Redis|Lua|Dapper|Keycloak|OpenTelemetry|Prometheus|Grafana|HashiCorp|Vault|VectraCloud|Qdrant|Kafka|MongoDB|PostgreSQL|Oracle|Snowflake|Databricks|Kubernetes|Docker|Claude|OpenAI|Gemini|Article|Ministry|Department|Entity|Framework|Server|Always|Double|Tet|Luhn|Zero-Trust|Cross-Encoder|Microservices)$",
    re.IGNORECASE,
)


def _strip_cites(text: str) -> str:
    return re.sub(r"\s+", " ", _INLINE_CITE_RE.sub(" ", text)).strip()


def _extract_num_claims(text: str) -> list[str]:
    found = [
        m.group(0).lower().replace(",", "").strip()
        for m in _NUM_CLAIM_RE.finditer(text)
        if any(ch.isdigit() for ch in m.group(0))
    ]
    return list(dict.fromkeys(found))


def _extract_claim_entities(text: str) -> list[str]:
    clean = _strip_cites(text)
    entities: list[str] = []
    seen: set[str] = set()
    for pat in _TECH_ENTITY_PATTERNS:
        for m in pat.finditer(clean):
            val = m.group(0).strip()
            if len(val) >= 2 and val not in seen:
                seen.add(val)
                entities.append(val)

    for m in re.finditer(r"\b[A-Z][a-zA-Z0-9]+(?:-[A-Z][a-zA-Z0-9]+)?\b", clean):
        w = m.group(0)
        if len(w) < 3 or w.lower() in _COMMON_STARTERS:
            continue
        if _PROPER_TECH_RE.match(w) or re.search(r"[a-z][A-Z]", w):
            if w not in seen:
                seen.add(w)
                entities.append(w)
    return entities


@dataclass
class ContextSpanInput:
    chunk_id: str
    doc_id: str
    doc_code: str
    heading: str
    text: str
    start_offset: int = 0
    end_offset: int = 0


def _locate_best_sentence_in_span(
    span_in: ContextSpanInput, claim_tokens: set[str], claim_nums: list[str]
) -> tuple[int, int, str]:
    spans = split_sentence_spans(span_in.text, span_in.start_offset)
    if not spans:
        end_off = span_in.end_offset or (span_in.start_offset + len(span_in.text))
        return span_in.start_offset, end_off, span_in.text[:280]

    best = spans[0]
    best_score = -1.0
    for s in spans:
        if re.match(r"^#{1,4}\s+", s.text) and len(spans) > 1:
            continue
        s_toks = {light_stem(t) for t in tokenize(s.text)}
        tok_hit = (len(claim_tokens & s_toks) / len(claim_tokens)) if claim_tokens else 0.0
        folded = strip_diacritics(s.text).lower()
        num_hit = (
            sum(
                1
                for n in claim_nums
                if n in folded or (n.replace("$", "").replace("%", "") in folded)
            )
            / len(claim_nums)
            if claim_nums
            else 0.0
        )
        score = 0.75 * tok_hit + 0.25 * num_hit
        if score > best_score:
            best_score = score
            best = s

    cleaned = re.sub(r"^[-*•]\s+", "", best.text).strip()
    quote = cleaned if len(cleaned) <= 280 else cleaned[:277].rstrip() + "..."
    return best.start_offset, best.end_offset, quote


def judge_answer_faithfulness(
    answer: str,
    context_chunks: list[ContextSpanInput],
    *,
    sentences: list[str] | None = None,
) -> dict:
    """Evaluate every sentence in an answer against retrieved top-K chunks."""
    start = time.perf_counter()
    raw_sentences = (
        [_strip_cites(s) for s in sentences if _strip_cites(s)]
        if sentences
        else [_strip_cites(s.text) for s in split_sentence_spans(answer, 0) if _strip_cites(s.text)]
    )

    if not raw_sentences:
        return {
            "overall_score": 0,
            "overall_verdict": "UNSUPPORTED",
            "supported_count": 0,
            "partial_count": 0,
            "unsupported_count": 0,
            "hallucination_risk_detected": True,
            "sentences": [],
            "latency_ms": round((time.perf_counter() - start) * 1000.0, 2),
        }

    # Precompute chunk structures
    chunk_precomp: list[tuple[ContextSpanInput, str, set[str], set[str]]] = []
    union_tokens: set[str] = set()
    union_nums: set[str] = set()
    union_folded_parts: list[str] = []

    for ch in context_chunks:
        folded = strip_diacritics(ch.text).lower()
        toks = {light_stem(t) for t in tokenize(ch.text)}
        nums = set(_extract_num_claims(ch.text))
        chunk_precomp.append((ch, folded, toks, nums))
        union_tokens.update(toks)
        union_nums.update(nums)
        union_folded_parts.append(folded)

    union_folded = " ".join(union_folded_parts)
    judged_rows: list[dict] = []

    for idx, sent in enumerate(raw_sentences):
        c_tokens = list(dict.fromkeys(light_stem(t) for t in tokenize(sent)))
        c_token_set = set(c_tokens)
        c_nums = _extract_num_claims(sent)
        c_ents = _extract_claim_entities(sent)

        if not chunk_precomp or not c_tokens:
            judged_rows.append(
                {
                    "sentence_index": idx,
                    "sentence": sent,
                    "verdict": "UNSUPPORTED",
                    "badge_label": "UNSUPPORTED / HALLUCINATION RISK",
                    "score": 0,
                    "lexical_overlap": 0,
                    "numeric_score": 100 if not c_nums else 0,
                    "entity_score": 100 if not c_ents else 0,
                    "verified_numbers": [],
                    "unverified_numbers": c_nums,
                    "verified_entities": [],
                    "unverified_entities": c_ents,
                    "best_evidence": None,
                    "rationale": "No retrieved context chunks available to verify this claim.",
                }
            )
            continue

        matches: list[dict] = []
        for ch, folded, c_tok_set, c_num_set in chunk_precomp:
            matched_toks = [t for t in c_tokens if t in c_tok_set]
            matched_nums = [
                n
                for n in c_nums
                if n in c_num_set
                or n in folded
                or (n.replace("$", "").replace("%", "") in folded)
            ]
            matched_ents = [
                e for e in c_ents if strip_diacritics(e).lower() in folded
            ]
            overlap_ratio = len(matched_toks) / len(c_tokens)
            if matched_toks or matched_nums or matched_ents:
                s_start, s_end, quote = _locate_best_sentence_in_span(
                    ch, c_token_set, c_nums
                )
                matches.append(
                    {
                        "chunk_id": ch.chunk_id,
                        "doc_id": ch.doc_id,
                        "doc_code": ch.doc_code,
                        "heading": ch.heading,
                        "start_offset": ch.start_offset,
                        "end_offset": ch.end_offset or (ch.start_offset + len(ch.text)),
                        "sentence_start_offset": s_start,
                        "sentence_end_offset": s_end,
                        "quote": quote,
                        "overlap_ratio": round(overlap_ratio, 4),
                        "matched_num_count": len(matched_nums),
                        "matched_ent_count": len(matched_ents),
                    }
                )

        matches.sort(
            key=lambda m: (
                -m["overlap_ratio"],
                -m["matched_num_count"],
                -m["matched_ent_count"],
            )
        )
        best_ev = matches[0] if matches else None

        best_lex = best_ev["overlap_ratio"] if best_ev else 0.0
        union_lex = sum(1 for t in c_tokens if t in union_tokens) / len(c_tokens)
        blended_lex = 0.75 * best_lex + 0.25 * union_lex
        lex_pct = round(blended_lex * 100)

        ver_nums: list[str] = []
        unver_nums: list[str] = []
        for n in c_nums:
            bare = n.replace("$", "").replace("%", "")
            if n in union_nums or n in union_folded or (bare and bare in union_folded):
                ver_nums.append(n)
            else:
                unver_nums.append(n)
        num_ratio = (len(ver_nums) / len(c_nums)) if c_nums else 1.0
        num_pct = round(num_ratio * 100)

        ver_ents: list[str] = []
        unver_ents: list[str] = []
        for e in c_ents:
            fe = strip_diacritics(e).lower()
            if fe in union_folded or light_stem(fe) in union_tokens:
                ver_ents.append(e)
            else:
                unver_ents.append(e)
        ent_ratio = (len(ver_ents) / len(c_ents)) if c_ents else 1.0
        ent_pct = round(ent_ratio * 100)

        raw_score = 0.56 * blended_lex + 0.24 * num_ratio + 0.20 * ent_ratio
        if unver_nums:
            raw_score -= 0.34 * (len(unver_nums) / max(1, len(c_nums)))
        if unver_ents:
            raw_score -= 0.18 * (len(unver_ents) / max(1, len(c_ents)))

        score = max(0, min(100, round(raw_score * 100)))
        if unver_nums and score >= 75:
            score = 68 if ver_nums else 42

        verdict: FaithfulnessVerdict
        if score >= 75 and not unver_nums:
            verdict = "SUPPORTED"
            badge = f"SUPPORTED ({score}%)"
            rationale = (
                f"Grounded in {best_ev['doc_code'] if best_ev else 'context'}: "
                f"{lex_pct}% lexical overlap with verified numeric/entity entailment."
            )
        elif score >= 45 and not (len(unver_nums) >= 2 and not ver_nums):
            verdict = "PARTIAL"
            badge = f"PARTIAL ({score}%)"
            gaps: list[str] = []
            if unver_nums:
                gaps.append(f"unverified metrics ({', '.join(unver_nums)})")
            if unver_ents:
                gaps.append(f"unverified entities ({', '.join(unver_ents)})")
            if not gaps:
                gaps.append(f"partial lexical entailment ({lex_pct}%)")
            rationale = f"Partially grounded — {'; '.join(gaps)}."
        else:
            verdict = "UNSUPPORTED"
            badge = "UNSUPPORTED / HALLUCINATION RISK"
            risks: list[str] = []
            if unver_nums:
                risks.append(f"fabricated/unverified numbers ({', '.join(unver_nums)})")
            if unver_ents:
                risks.append(f"ungrounded entities ({', '.join(unver_ents)})")
            if not risks:
                risks.append(f"insufficient lexical entailment ({lex_pct}%)")
            rationale = f"Hallucination risk flagged: {' and '.join(risks)}."

        best_ev_payload = (
            {
                "chunk_id": best_ev["chunk_id"],
                "doc_id": best_ev["doc_id"],
                "doc_code": best_ev["doc_code"],
                "heading": best_ev["heading"],
                "start_offset": best_ev["start_offset"],
                "end_offset": best_ev["end_offset"],
                "sentence_start_offset": best_ev["sentence_start_offset"],
                "sentence_end_offset": best_ev["sentence_end_offset"],
                "quote": best_ev["quote"],
                "overlap_ratio": best_ev["overlap_ratio"],
            }
            if best_ev
            else None
        )

        judged_rows.append(
            {
                "sentence_index": idx,
                "sentence": sent,
                "verdict": verdict,
                "badge_label": badge,
                "score": score,
                "lexical_overlap": lex_pct,
                "numeric_score": num_pct,
                "entity_score": ent_pct,
                "verified_numbers": ver_nums,
                "unverified_numbers": unver_nums,
                "verified_entities": ver_ents,
                "unverified_entities": unver_ents,
                "best_evidence": best_ev_payload,
                "rationale": rationale,
            }
        )

    sup = sum(1 for r in judged_rows if r["verdict"] == "SUPPORTED")
    part = sum(1 for r in judged_rows if r["verdict"] == "PARTIAL")
    unsup = sum(1 for r in judged_rows if r["verdict"] == "UNSUPPORTED")
    mean_score = sum(r["score"] for r in judged_rows) / len(judged_rows)
    overall_score = max(0, min(100, round(mean_score - (unsup / len(judged_rows)) * 18.0)))
    overall_verdict: FaithfulnessVerdict = (
        "SUPPORTED"
        if (overall_score >= 75 and unsup == 0)
        else ("PARTIAL" if overall_score >= 45 else "UNSUPPORTED")
    )

    return {
        "overall_score": overall_score,
        "overall_verdict": overall_verdict,
        "supported_count": sup,
        "partial_count": part,
        "unsupported_count": unsup,
        "hallucination_risk_detected": unsup > 0,
        "sentences": judged_rows,
        "latency_ms": round((time.perf_counter() - start) * 1000.0, 2),
    }


def retrieved_chunks_to_context_inputs(
    retrieved: list[RetrievedChunk],
) -> list[ContextSpanInput]:
    return [
        ContextSpanInput(
            chunk_id=r.chunk.id,
            doc_id=r.chunk.doc_id,
            doc_code=r.chunk.doc_code,
            heading=r.chunk.heading,
            text=r.chunk.text,
            start_offset=r.chunk.start_offset,
            end_offset=r.chunk.end_offset,
        )
        for r in retrieved
    ]


# ---------------------------------------------------------------------------
# 9. Multi-Document Knowledge Graph & Cross-Doc Entity Extractor
# ---------------------------------------------------------------------------

_CANONICAL_ENTITY_RULES: list[tuple[str, str, EntityCategory, list[re.Pattern[str]]]] = [
    (
        "ent-soc2-type-ii",
        "SOC2 Type II",
        "security",
        [
            re.compile(r"\bSOC\s*2\s*Type\s*II\b", re.I),
            re.compile(r"\bSOC\s*2\b", re.I),
            re.compile(r"\bTrust\s+Services\s+Criteria\b", re.I),
            re.compile(r"\bCC6(?:\.\d+)?\b", re.I),
            re.compile(r"\bCC7\.4\b", re.I),
        ],
    ),
    (
        "ent-decree-13-pdpd",
        "Decree 13 PDPD",
        "compliance",
        [
            re.compile(r"\bDecree\s*13(?:\/2023\/ND-CP)?\b", re.I),
            re.compile(r"\bNghi\s*dinh\s*13(?:\/2023\/ND-CP)?\b", re.I),
            re.compile(r"\bPDPD\b", re.I),
            re.compile(r"\bPersonal\s+Data\s+Protection\b", re.I),
        ],
    ),
    (
        "ent-redis-lua",
        "Redis Lua",
        "architecture",
        [
            re.compile(r"\bRedis\s+Lua\b", re.I),
            re.compile(r"\bSET\s+voucher:lock", re.I),
            re.compile(r"\bNX\s+PX\s+15000\b", re.I),
            re.compile(r"\bX-Idempotency-Key\b", re.I),
            re.compile(r"\bdistributed\s+Redis\s+locks?\b", re.I),
        ],
    ),
    (
        "ent-sla-9995",
        "SLA 99.95%",
        "architecture",
        [
            re.compile(r"\b99\.95\s*(?:%|percent)\b", re.I),
            re.compile(r"\bavailability\s+SLO\b", re.I),
            re.compile(r"\bresponse\s+SLAs?\b", re.I),
            re.compile(r"\bSEV-1\s+Critical\b", re.I),
            re.compile(r"\b72-?[Hh]our\b", re.I),
            re.compile(r"\bwithin\s+72\s+hours\b", re.I),
        ],
    ),
    (
        "ent-pii-redaction",
        "PII Redaction",
        "security",
        [
            re.compile(r"\bPII\s+redaction\b", re.I),
            re.compile(r"\bPre-Index\s+PII\b", re.I),
            re.compile(r"\bLuhn\s+checksum\b", re.I),
            re.compile(r"\bmasked\s+prior\s+to\s+LLM\b", re.I),
            re.compile(r"\bDLP\s+canary\b", re.I),
        ],
    ),
    (
        "ent-rrf-hybrid-rag",
        "RRF k=60 / Hybrid RAG",
        "ai-rag",
        [
            re.compile(r"\bRRF\s*(?:k\s*=\s*60)?\b", re.I),
            re.compile(r"\bHybrid\s+RAG\b", re.I),
            re.compile(r"\bhybrid\s+BM25\b", re.I),
            re.compile(r"\bRetrieval-Augmented\s+Generation\b", re.I),
            re.compile(r"\bRAG\s+indexing\s+pipelines?\b", re.I),
            re.compile(r"\bcross-encoder\b", re.I),
        ],
    ),
    (
        "ent-encryption-aes256",
        "Encryption AES-256",
        "security",
        [
            re.compile(r"\bAES-256-GCM\b", re.I),
            re.compile(r"\bAES-256\b", re.I),
            re.compile(r"\bencrypted\s+at\s+rest\b", re.I),
            re.compile(r"\bTLS\s+1\.3\b", re.I),
            re.compile(r"\bheightened\s+technical\s+safeguards,\s*encryption\b", re.I),
        ],
    ),
    (
        "ent-citation-faithfulness",
        "Citation Faithfulness",
        "ai-rag",
        [
            re.compile(r"\bcitation\s+faithfulness\b", re.I),
            re.compile(r"\bfaithfulness\s+auditing\b", re.I),
            re.compile(r"\bgroundedness\s+auditing\b", re.I),
            re.compile(r"\bverbatim\s+citations\b", re.I),
        ],
    ),
    (
        "ent-vector-embeddings",
        "Vector Embeddings",
        "ai-rag",
        [
            re.compile(r"\bvector\s+embeddings\b", re.I),
            re.compile(r"\bvector\s+stores?\b", re.I),
            re.compile(r"\bdense\s+GPU\s+embedding\b", re.I),
            re.compile(r"\bHNSW\s+vector\b", re.I),
        ],
    ),
    (
        "ent-sql-rowversion",
        "SQL ROWVERSION",
        "architecture",
        [
            re.compile(r"\bROWVERSION\b", re.I),
            re.compile(r"\bSQL\s+Server\b", re.I),
            re.compile(r"\boptimistic\s+concurrency\b", re.I),
            re.compile(r"\bHTTP\s+409\s+Conflict\b", re.I),
            re.compile(r"\bSQL\s+databases?\b", re.I),
        ],
    ),
    (
        "ent-dotnet-dapper",
        ".NET 8 & Dapper",
        "architecture",
        [
            re.compile(r"\.NET\s*8\b", re.I),
            re.compile(r"\bDapper\b", re.I),
            re.compile(r"\b5,000\s+requests\s+per\s+second\b", re.I),
            re.compile(r"\b45ms\b", re.I),
        ],
    ),
    (
        "ent-keycloak-iam",
        "Keycloak OAuth & IAM",
        "security",
        [
            re.compile(r"\bKeycloak\b", re.I),
            re.compile(r"\bOAuth\s+2\.0\b", re.I),
            re.compile(r"\bZero-Trust\s+Identity\b", re.I),
            re.compile(r"\bOIDC\b", re.I),
            re.compile(r"\bFIDO2\b", re.I),
        ],
    ),
    (
        "ent-department-a05",
        "Department A05 / Form 03",
        "compliance",
        [
            re.compile(r"\bDepartment\s+A05\b", re.I),
            re.compile(r"\bCuc\s+A05\b", re.I),
            re.compile(r"\bForm\s+03\b", re.I),
            re.compile(r"\bDPIA\b", re.I),
            re.compile(r"\bCross-Border\s+Transfer\b", re.I),
        ],
    ),
    (
        "ent-prompt-injection",
        "Prompt Injection Firewall",
        "security",
        [
            re.compile(r"\bPrompt\s+Injection\s+Firewall\b", re.I),
            re.compile(r"\bprompt-injection\b", re.I),
            re.compile(r"\bcontrol-token\s+smuggling\b", re.I),
            re.compile(r"\bZero\s+Training\s+Retention\b", re.I),
        ],
    ),
    (
        "ent-kms-worm-audit",
        "AWS KMS & WORM 365d",
        "security",
        [
            re.compile(r"\bAWS\s+KMS\b", re.I),
            re.compile(r"\b90\s+days\b", re.I),
            re.compile(r"\bWORM\b", re.I),
            re.compile(r"\b365\s+days\b", re.I),
        ],
    ),
    (
        "ent-arr-rule-of-40",
        "FY2025 ARR $148.6M",
        "finance",
        [
            re.compile(r"\$148\.6\s*million\b", re.I),
            re.compile(r"\bRule\s+of\s+40\b", re.I),
            re.compile(r"\b81\.4\s*(?:%|percent)\b", re.I),
            re.compile(r"\bNet\s+Dollar\s+Retention\b", re.I),
            re.compile(r"\bFree\s+Cash\s+Flow\b", re.I),
        ],
    ),
]

_DYNAMIC_ENTITY_RULES: list[tuple[str, str, EntityCategory, list[re.Pattern[str]]]] = [
    ("ent-dyn-qdrant", "Qdrant HNSW", "ai-rag", [re.compile(r"\bQdrant\b", re.I)]),
    ("ent-dyn-k8s", "Kubernetes", "architecture", [re.compile(r"\bKubernetes\b", re.I)]),
    ("ent-dyn-otel", "OpenTelemetry", "architecture", [re.compile(r"\bOpenTelemetry\b", re.I)]),
    (
        "ent-dyn-eu-ai-act",
        "EU AI Act",
        "compliance",
        [re.compile(r"\bEuropean\s+Union\s+AI\s+Act\b|\bEU\s+AI\s+Act\b", re.I)],
    ),
    ("ent-dyn-vault", "HashiCorp Vault", "security", [re.compile(r"\bHashiCorp\s+Vault\b", re.I)]),
    ("ent-dyn-quantization", "INT8 Quantization", "ai-rag", [re.compile(r"\bint8\b|\bquantization\b", re.I)]),
]


def _extract_quote_for_match(chunk_text: str, start_idx: int, end_idx: int) -> str:
    for s in split_sentence_spans(chunk_text, 0):
        if s.start_offset <= start_idx <= s.end_offset and not re.match(r"^#{1,4}\s+", s.text):
            cleaned = re.sub(r"^[-*•]\s+", "", s.text).strip()
            return cleaned if len(cleaned) <= 260 else cleaned[:257].rstrip() + "..."
    win = chunk_text[max(0, start_idx - 80) : min(len(chunk_text), end_idx + 120)]
    snippet = re.sub(r"\s+", " ", win).strip()
    return snippet if len(snippet) <= 260 else snippet[:257].rstrip() + "..."


def extract_knowledge_graph(
    documents: list[CorpusDocument],
    chunks: list[DocumentChunk],
    *,
    category: EntityCategory | None = None,
    cross_doc_only: bool = False,
    entity_id: str | None = None,
) -> dict:
    """Deterministically build the entity-document knowledge graph payload."""
    start = time.perf_counter()
    enabled_docs = [d for d in documents if d.enabled]
    enabled_ids = {d.id for d in enabled_docs}
    active_chunks = [c for c in chunks if c.doc_id in enabled_ids]

    all_rules = [*_CANONICAL_ENTITY_RULES, *_DYNAMIC_ENTITY_RULES]

    entity_meta: dict[str, dict] = {}
    entity_doc_mentions: dict[str, dict[str, int]] = defaultdict(lambda: defaultdict(int))
    entity_doc_codes: dict[str, dict[str, str]] = defaultdict(dict)
    entity_seen_chunks: dict[str, set[str]] = defaultdict(set)
    entity_excerpts: dict[str, list[dict]] = defaultdict(list)
    chunk_to_entities: dict[str, list[str]] = defaultdict(list)

    for ch in active_chunks:
        folded = strip_diacritics(ch.text)
        for rule_id, label, cat, patterns in all_rules:
            best_start: int | None = None
            best_end = 0
            hit_count = 0
            for pat in patterns:
                for m in pat.finditer(folded):
                    hit_count += 1
                    if best_start is None or m.start() < best_start:
                        best_start = m.start()
                        best_end = m.end()
            if hit_count > 0 and best_start is not None:
                entity_meta[rule_id] = {"id": rule_id, "label": label, "category": cat}
                entity_doc_mentions[rule_id][ch.doc_id] += hit_count
                entity_doc_codes[rule_id][ch.doc_id] = ch.doc_code
                chunk_to_entities[ch.id].append(rule_id)
                if ch.id not in entity_seen_chunks[rule_id]:
                    entity_seen_chunks[rule_id].add(ch.id)
                    safe_s = min(best_start, len(ch.text))
                    safe_e = min(best_end, len(ch.text))
                    match_txt = ch.text[safe_s:safe_e] or folded[best_start:best_end]
                    entity_excerpts[rule_id].append(
                        {
                            "chunk_id": ch.id,
                            "doc_id": ch.doc_id,
                            "doc_code": ch.doc_code,
                            "doc_title": ch.doc_title,
                            "heading": ch.heading,
                            "start_offset": ch.start_offset,
                            "end_offset": ch.end_offset,
                            "match_text": match_txt,
                            "quote": _extract_quote_for_match(ch.text, safe_s, safe_e),
                        }
                    )

    # Co-occurrence edges between entities sharing chunks
    pair_chunks: dict[tuple[str, str], set[str]] = defaultdict(set)
    co_occur: dict[str, set[str]] = defaultdict(set)
    for cid, eids in chunk_to_entities.items():
        uniq = sorted(set(eids))
        for i in range(len(uniq)):
            for j in range(i + 1, len(uniq)):
                pair_chunks[(uniq[i], uniq[j])].add(cid)
                co_occur[uniq[i]].add(uniq[j])
                co_occur[uniq[j]].add(uniq[i])

    entity_nodes: list[dict] = []
    for eid, meta in entity_meta.items():
        doc_ids = list(entity_doc_mentions[eid].keys())
        doc_codes = [entity_doc_codes[eid][did] for did in doc_ids]
        mentions = sum(entity_doc_mentions[eid].values())
        is_cross = len(doc_ids) >= 2
        if category and meta["category"] != category:
            continue
        if cross_doc_only and not is_cross:
            continue
        if entity_id and eid != entity_id:
            continue
        entity_nodes.append(
            {
                "id": eid,
                "label": meta["label"],
                "category": meta["category"],
                "doc_count": len(doc_ids),
                "mention_count": mentions,
                "is_cross_doc": is_cross,
                "connected_doc_ids": doc_ids,
                "connected_doc_codes": doc_codes,
                "co_occurring_entity_ids": sorted(co_occur.get(eid, set())),
                "excerpts": entity_excerpts[eid],
            }
        )

    entity_nodes.sort(key=lambda e: (-e["doc_count"], -e["mention_count"], e["label"]))
    kept_eids = {e["id"] for e in entity_nodes}

    document_nodes: list[dict] = []
    for doc in enabled_docs:
        e_count = sum(1 for eid in kept_eids if doc.id in entity_doc_mentions[eid])
        m_count = sum(entity_doc_mentions[eid].get(doc.id, 0) for eid in kept_eids)
        document_nodes.append(
            {
                "id": f"doc-node::{doc.id}",
                "doc_id": doc.id,
                "code": doc.code,
                "title": doc.title,
                "category": doc.category,
                "entity_count": e_count,
                "mention_count": m_count,
            }
        )

    edges: list[dict] = []
    for eid in kept_eids:
        for did, weight in entity_doc_mentions[eid].items():
            shared = [ex["chunk_id"] for ex in entity_excerpts[eid] if ex["doc_id"] == did]
            edges.append(
                {
                    "id": f"edge::doc-node::{did}::{eid}",
                    "source": f"doc-node::{did}",
                    "target": eid,
                    "kind": "doc-entity",
                    "weight": weight,
                    "shared_chunk_ids": shared,
                }
            )

    for (a, b), shared_set in pair_chunks.items():
        if a in kept_eids and b in kept_eids:
            edges.append(
                {
                    "id": f"edge::{a}::{b}",
                    "source": a,
                    "target": b,
                    "kind": "entity-entity",
                    "weight": len(shared_set),
                    "shared_chunk_ids": sorted(shared_set),
                }
            )

    latency_ms = round((time.perf_counter() - start) * 1000.0, 2)
    return {
        "document_nodes": document_nodes,
        "entity_nodes": entity_nodes,
        "edges": edges,
        "stats": {
            "total_documents": len(document_nodes),
            "total_entities": len(entity_nodes),
            "cross_doc_entities": sum(1 for e in entity_nodes if e["is_cross_doc"]),
            "total_edges": len(edges),
            "latency_ms": latency_ms,
        },
    }
