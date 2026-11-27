"""Production Python 3.12 RAG & Security Engines for VectraDoc AI Enterprise v2.0.

Implements:
  1. Bilingual EN/VI diacritic-folding tokenizer & exact-offset sentence splitter
  2. Recursive Paragraph, Fixed Word Window, and Sentence Sliding Window chunking
  3. Okapi BM25 (k1=1.5, b=0.75) + TF-IDF Word/Bigram/Char-NGram Cosine + RRF + Cross-Encoder Reranker
  4. Luhn-verified Credit Card & Multi-Entity PII Redaction + Bilingual Prompt Injection Guard
  5. MMR Grounded Extractive Synthesis & Deterministic Numeric-Entailment Faithfulness Auditor
  6. 12-Query IR Evaluation Runner (Precision@3, Recall@5, MRR, corpus-level NDCG@5)
"""

from __future__ import annotations

import math
import re
import time
import unicodedata
from collections import Counter
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Literal

from .corpus import CorpusDocument, EvalQueryCase

BM25_K1 = 1.5
BM25_B = 0.75
DEFAULT_RRF_K = 60

ChunkingStrategy = Literal["recursive-paragraph", "fixed-word", "sentence-window"]
PiiEntityType = Literal[
    "EMAIL",
    "CREDIT_CARD",
    "VN_PHONE",
    "US_PHONE",
    "VN_CCCD",
    "US_SSN",
    "API_KEY",
]

ENGLISH_STOPWORDS = frozenset(
    {
        "a", "an", "and", "are", "as", "at", "be", "been", "being", "by", "can",
        "could", "did", "do", "does", "for", "from", "had", "has", "have", "he",
        "her", "here", "hers", "him", "his", "how", "i", "if", "in", "into", "is",
        "it", "its", "just", "may", "me", "might", "more", "most", "my", "no", "nor",
        "not", "of", "on", "or", "our", "ours", "out", "over", "she", "should", "so",
        "some", "such", "than", "that", "the", "their", "theirs", "them", "then",
        "there", "these", "they", "this", "those", "through", "to", "too", "under",
        "up", "us", "very", "was", "we", "were", "what", "when", "where", "which",
        "who", "whom", "why", "will", "with", "would", "you", "your", "yours",
        "about", "above", "after", "again", "against", "all", "am", "any", "because",
        "before", "below", "between", "both", "but", "during", "each", "few", "further",
        "having", "himself", "herself", "itself", "own", "same", "until", "while",
        "doing", "done", "also", "used", "using", "use", "within", "per",
    }
)

VIETNAMESE_STOPWORDS = frozenset(
    {
        "va", "cua", "la", "cho", "cac", "nhung", "duoc", "trong", "mot", "co", "khong",
        "voi", "ve", "theo", "tu", "den", "tai", "nhu", "khi", "neu", "thi", "ma", "de",
        "nay", "do", "day", "kia", "bao", "nhieu", "nao", "sao", "gi", "ai", "o", "tren",
        "duoi", "sau", "truoc", "giua", "cung", "da", "dang", "se", "bi", "boi", "hoac",
        "hay", "tuy", "vi", "nen", "rat", "qua", "hon", "nhat", "moi", "chi", "phai",
        "can", "van", "con", "viec", "nguoi", "su",
    }
)

# ---------------------------------------------------------------------------
# 1. Tokenizer & Exact-Offset Sentence Splitter
# ---------------------------------------------------------------------------


def strip_diacritics(text: str) -> str:
    """Fold Vietnamese and Latin combining diacritics into plain ASCII characters."""
    replaced = text.replace("Đ", "D").replace("đ", "d")
    decomposed = unicodedata.normalize("NFD", replaced)
    return "".join(ch for ch in decomposed if unicodedata.category(ch) != "Mn")


def count_words(text: str) -> int:
    return len(re.findall(r"\S+", text.strip()))


def tokenize(
    text: str,
    *,
    remove_stopwords: bool = True,
    fold_diacritics: bool = True,
    min_length: int = 2,
) -> list[str]:
    if not text or not text.strip():
        return []

    normalized = (strip_diacritics(text) if fold_diacritics else text).lower()
    normalized = re.sub(r"\.net\b", " dotnet ", normalized)
    normalized = re.sub(r"(\d),(\d{3})\b", r"\1\2", normalized)

    raw_matches = re.findall(r"[a-z0-9]+(?:[-/][a-z0-9]+)*", normalized)
    tokens: list[str] = []
    for raw in raw_matches:
        parts = [raw, *re.split(r"[-/]+", raw)] if ("-" in raw or "/" in raw) else [raw]
        for part in parts:
            if not part:
                continue
            if len(part) < min_length and not part.isdigit():
                continue
            if remove_stopwords and (
                part in ENGLISH_STOPWORDS or part in VIETNAMESE_STOPWORDS
            ):
                continue
            tokens.append(part)
    return tokens


def light_stem(token: str) -> str:
    if len(token) <= 4 or token[0].isdigit():
        return token
    if token.endswith("ations") and len(token) > 8:
        return token[:-6] + "ate"
    if token.endswith("ation") and len(token) > 7:
        return token[:-5] + "ate"
    if token.endswith("tion") and len(token) > 6:
        return token[:-4] + "t"
    if token.endswith("ment") and len(token) > 7:
        return token[:-4]
    if token.endswith("ing") and len(token) > 6:
        return token[:-3]
    if token.endswith("ies") and len(token) > 5:
        return token[:-3] + "y"
    if token.endswith("ied") and len(token) > 5:
        return token[:-3] + "y"
    if token.endswith("ed") and len(token) > 5:
        return token[:-2]
    if token.endswith("es") and len(token) > 5:
        return token[:-2]
    if token.endswith("s") and not token.endswith("ss") and len(token) > 4:
        return token[:-1]
    return token


def generate_word_bigrams(tokens: list[str]) -> list[str]:
    return [f"{tokens[i]}_{tokens[i + 1]}" for i in range(len(tokens) - 1)]


def generate_char_ngrams(tokens: list[str], n: int = 3) -> list[str]:
    ngrams: list[str] = []
    for token in tokens:
        if len(token) < 4 or token.isdigit():
            continue
        padded = f"<{token}>"
        for i in range(len(padded) - n + 1):
            ngrams.append(f"c:{padded[i : i + n]}")
    return ngrams


@dataclass
class SentenceSpan:
    text: str
    start_offset: int
    end_offset: int
    word_count: int


_ABBREV_RE = re.compile(
    r"(?:^|[\s(])(?:e\.g\.|i\.e\.|vs\.|dr\.|mr\.|ms\.|inc\.|corp\.|sec\.|art\.|no\.|etc\.|u\.s\.)$"
)


def split_sentence_spans(text: str, base_offset: int = 0) -> list[SentenceSpan]:
    if not text:
        return []
    spans: list[SentenceSpan] = []

    for line_match in re.finditer(r"[^\n]+", text):
        raw_line = line_match.group(0)
        line_start = line_match.start()
        trimmed_line = raw_line.strip()
        if not trimmed_line:
            continue

        if re.match(r"^#{1,4}\s+", trimmed_line):
            lead = raw_line.index(trimmed_line)
            s_start = base_offset + line_start + lead
            spans.append(
                SentenceSpan(
                    text=trimmed_line,
                    start_offset=s_start,
                    end_offset=s_start + len(trimmed_line),
                    word_count=count_words(trimmed_line),
                )
            )
            continue

        cursor = 0
        line_len = len(raw_line)
        while cursor < line_len:
            while cursor < line_len and raw_line[cursor].isspace():
                cursor += 1
            if cursor >= line_len:
                break

            end = cursor
            while end < line_len:
                ch = raw_line[end]
                if ch in ".!?":
                    prev_ch = raw_line[end - 1] if end > 0 else ""
                    next_ch = raw_line[end + 1] if end + 1 < line_len else ""
                    next_next = raw_line[end + 2] if end + 2 < line_len else ""

                    if ch == "." and prev_ch.isdigit() and next_ch.isdigit():
                        end += 1
                        continue

                    prefix = raw_line[max(0, end - 6) : end + 1].lower()
                    if ch == "." and _ABBREV_RE.search(prefix):
                        end += 1
                        continue

                    if end + 1 >= line_len or (
                        next_ch.isspace()
                        and (
                            next_next == ""
                            or next_next.isupper()
                            or next_next.isdigit()
                            or next_next in "\"'(["
                        )
                    ):
                        end += 1
                        break
                end += 1

            slice_raw = raw_line[cursor:end]
            trimmed = slice_raw.strip()
            if trimmed:
                inner_lead = slice_raw.index(trimmed)
                s_start = base_offset + line_start + cursor + inner_lead
                spans.append(
                    SentenceSpan(
                        text=trimmed,
                        start_offset=s_start,
                        end_offset=s_start + len(trimmed),
                        word_count=count_words(trimmed),
                    )
                )
            cursor = end

    return spans


# ---------------------------------------------------------------------------
# 2. Chunking Engine (Recursive Paragraph / Fixed Word / Sentence Window)
# ---------------------------------------------------------------------------


@dataclass
class DocumentChunk:
    id: str
    doc_id: str
    doc_title: str
    doc_code: str
    chunk_index: int
    heading: str
    text: str
    word_count: int
    start_offset: int
    end_offset: int


def _extract_word_spans(text: str, base_offset: int = 0) -> list[tuple[int, int]]:
    return [(base_offset + m.start(), base_offset + m.end()) for m in re.finditer(r"\S+", text)]


def _extract_headings(content: str) -> list[tuple[int, str]]:
    return [
        (m.start(), m.group(1).strip())
        for m in re.finditer(r"^#{1,4}\s+(.+)$", content, flags=re.MULTILINE)
    ]


def _resolve_heading(headings: list[tuple[int, str]], offset: int, fallback: str) -> str:
    active = fallback
    for h_off, h_title in headings:
        if h_off <= offset:
            active = h_title
        else:
            break
    return active


def _split_paragraphs_recursive(content: str, max_words: int) -> list[tuple[int, int, int]]:
    units: list[tuple[int, int, int]] = []
    for match in re.finditer(r"[^\n]+(?:\n(?!\s*\n)[^\n]+)*", content):
        raw = match.group(0)
        trimmed = raw.strip()
        if not trimmed:
            continue
        lead = raw.index(trimmed)
        start_off = match.start() + lead
        end_off = start_off + len(trimmed)
        words = count_words(trimmed)
        if words <= max_words:
            units.append((start_off, end_off, words))
            continue

        for sent in split_sentence_spans(trimmed, start_off):
            if sent.word_count <= max_words:
                units.append((sent.start_offset, sent.end_offset, sent.word_count))
            else:
                w_spans = _extract_word_spans(sent.text, sent.start_offset)
                for i in range(0, len(w_spans), max_words):
                    end_i = min(len(w_spans) - 1, i + max_words - 1)
                    units.append((w_spans[i][0], w_spans[end_i][1], end_i - i + 1))
    return units


def _trailing_word_start(
    content: str, chunk_start: int, chunk_end: int, overlap_words: int
) -> int | None:
    if overlap_words <= 0:
        return None
    words = _extract_word_spans(content[chunk_start:chunk_end], chunk_start)
    if len(words) <= overlap_words:
        return None
    candidate = words[len(words) - overlap_words][0]
    return candidate if candidate > chunk_start else None


def chunk_document(
    doc: CorpusDocument,
    strategy: ChunkingStrategy = "recursive-paragraph",
    chunk_size: int = 160,
    overlap: int = 30,
) -> list[DocumentChunk]:
    """Split a document strictly maintaining doc.content[start_offset:end_offset] == chunk.text."""
    if not doc.content or not doc.content.strip():
        return []

    safe_size = max(20, min(600, int(chunk_size)))
    safe_overlap = max(0, min(int(overlap), safe_size - 1))
    headings = _extract_headings(doc.content)

    if strategy == "fixed-word":
        words = _extract_word_spans(doc.content, 0)
        if not words:
            return []
        step = max(1, safe_size - safe_overlap)
        chunks: list[DocumentChunk] = []
        for start_i in range(0, len(words), step):
            end_i = min(len(words) - 1, start_i + safe_size - 1)
            s_off = words[start_i][0]
            e_off = words[end_i][1]
            text = doc.content[s_off:e_off]
            chunks.append(
                DocumentChunk(
                    id=f"{doc.id}::c{len(chunks)}",
                    doc_id=doc.id,
                    doc_title=doc.title,
                    doc_code=doc.code,
                    chunk_index=len(chunks),
                    heading=_resolve_heading(headings, s_off, doc.title),
                    text=text,
                    word_count=end_i - start_i + 1,
                    start_offset=s_off,
                    end_offset=e_off,
                )
            )
            if end_i >= len(words) - 1:
                break
        return chunks

    if strategy == "sentence-window":
        sents = split_sentence_spans(doc.content, 0)
        if not sents:
            return []
        chunks = []
        start_i = 0
        while start_i < len(sents):
            end_i = start_i
            total_w = sents[start_i].word_count
            while end_i + 1 < len(sents) and total_w + sents[end_i + 1].word_count <= safe_size:
                end_i += 1
                total_w += sents[end_i].word_count

            s_off = sents[start_i].start_offset
            e_off = sents[end_i].end_offset
            text = doc.content[s_off:e_off]
            chunks.append(
                DocumentChunk(
                    id=f"{doc.id}::c{len(chunks)}",
                    doc_id=doc.id,
                    doc_title=doc.title,
                    doc_code=doc.code,
                    chunk_index=len(chunks),
                    heading=_resolve_heading(headings, s_off, doc.title),
                    text=text,
                    word_count=count_words(text),
                    start_offset=s_off,
                    end_offset=e_off,
                )
            )
            if end_i >= len(sents) - 1:
                break
            if safe_overlap > 0 and end_i > start_i:
                ow = 0
                next_start = end_i + 1
                for k in range(end_i, start_i, -1):
                    if ow + sents[k].word_count <= safe_overlap:
                        ow += sents[k].word_count
                        next_start = k
                    else:
                        if next_start == end_i + 1:
                            next_start = end_i
                        break
                start_i = max(start_i + 1, next_start)
            else:
                start_i = end_i + 1
        return chunks

    # Default: recursive-paragraph with Markdown section boundary awareness
    units = _split_paragraphs_recursive(doc.content, safe_size)
    if not units:
        return []
    chunks = []
    idx = 0
    pending_overlap: int | None = None
    prev_start = -1

    while idx < len(units):
        u_start, _, u_words = units[idx]
        base_start = (
            pending_overlap
            if (pending_overlap is not None and pending_overlap < u_start)
            else u_start
        )
        prefix_w = count_words(doc.content[base_start:u_start]) if base_start < u_start else 0
        total_w = prefix_w + u_words
        end_idx = idx

        while end_idx + 1 < len(units):
            nu_start, nu_end, nu_words = units[end_idx + 1]
            next_prefix = doc.content[nu_start : min(nu_end, nu_start + 8)]
            current_body = doc.content[base_start : units[end_idx][1]].strip()
            is_heading_only = bool(re.match(r"^#{1,4}\s+[^\n]+$", current_body))
            if re.match(r"^#{1,4}\s", next_prefix) and total_w >= 12 and not is_heading_only:
                break
            if total_w + nu_words <= safe_size:
                end_idx += 1
                total_w += nu_words
            else:
                break

        s_off = base_start
        e_off = units[end_idx][1]
        text = doc.content[s_off:e_off]
        chunks.append(
            DocumentChunk(
                id=f"{doc.id}::c{len(chunks)}",
                doc_id=doc.id,
                doc_title=doc.title,
                doc_code=doc.code,
                chunk_index=len(chunks),
                heading=_resolve_heading(headings, units[idx][0], doc.title),
                text=text,
                word_count=count_words(text),
                start_offset=s_off,
                end_offset=e_off,
            )
        )
        if end_idx >= len(units) - 1:
            break

        prev_start = s_off
        next_u_start, next_u_end, _ = units[end_idx + 1]
        next_starts_heading = bool(
            re.match(r"^#{1,4}\s", doc.content[next_u_start : min(next_u_end, next_u_start + 8)])
        )

        if safe_overlap > 0 and not next_starts_heading:
            back_idx = end_idx
            back_w = 0
            stepped = False
            while back_idx > idx and back_w + units[back_idx][2] <= safe_overlap:
                back_w += units[back_idx][2]
                back_idx -= 1
                stepped = True
            if stepped and (back_idx + 1) > idx:
                idx = back_idx + 1
                pending_overlap = None
                continue
            trailing = _trailing_word_start(doc.content, s_off, e_off, safe_overlap)
            idx = end_idx + 1
            pending_overlap = trailing if (trailing is not None and trailing > prev_start) else None
        else:
            idx = end_idx + 1
            pending_overlap = None

    return chunks


# ---------------------------------------------------------------------------
# 3. Hybrid BM25 + TF-IDF Cosine + RRF + Cross-Encoder Reranker
# ---------------------------------------------------------------------------


@dataclass
class IndexedEntry:
    chunk: DocumentChunk
    tokens: list[str]
    term_freq: Counter[str]
    doc_length: int
    normalized_vector: dict[str, float]
    folded_lower_text: str
    heading_tokens: set[str]


@dataclass
class HybridIndex:
    entries: list[IndexedEntry]
    total_docs: int
    avg_doc_length: float
    bm25_df: dict[str, int]
    vector_idf: dict[str, float]
    build_latency_ms: float


@dataclass
class RetrievedChunk:
    chunk: DocumentChunk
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


def _build_feature_weights(text: str) -> dict[str, float]:
    tokens = tokenize(text, remove_stopwords=True, fold_diacritics=True)
    stemmed = [light_stem(t) for t in tokens]
    feats: dict[str, float] = {}
    for raw_t, st in zip(tokens, stemmed):
        feats[f"w:{st}"] = feats.get(f"w:{st}", 0.0) + 1.0
        feats[f"e:{raw_t}"] = feats.get(f"e:{raw_t}", 0.0) + 0.6
    for bg in generate_word_bigrams(stemmed):
        feats[f"b:{bg}"] = feats.get(f"b:{bg}", 0.0) + 1.35
    for cg in generate_char_ngrams(tokens, 3):
        feats[cg] = feats.get(cg, 0.0) + 0.45
    return feats


def _normalize_vector(raw: dict[str, float]) -> dict[str, float]:
    norm = math.sqrt(sum(v * v for v in raw.values()))
    if norm == 0.0:
        return {}
    return {k: v / norm for k, v in raw.items()}


def compute_bm25_idf(total_docs: int, doc_freq: int) -> float:
    if total_docs <= 0:
        return 0.0
    return math.log(1.0 + (total_docs - doc_freq + 0.5) / (doc_freq + 0.5))


def compute_bm25_term_score(
    tf: int, doc_len: int, avg_doc_len: float, idf: float, k1: float = BM25_K1, b: float = BM25_B
) -> float:
    if tf <= 0 or avg_doc_len <= 0:
        return 0.0
    denom = tf + k1 * (1.0 - b + b * (doc_len / avg_doc_len))
    return idf * ((tf * (k1 + 1.0)) / denom)


def compute_cosine_similarity(vec_a: dict[str, float], vec_b: dict[str, float]) -> float:
    if not vec_a or not vec_b:
        return 0.0
    smaller, larger = (vec_a, vec_b) if len(vec_a) <= len(vec_b) else (vec_b, vec_a)
    dot = sum(val * larger[k] for k, val in smaller.items() if k in larger)
    return max(0.0, min(1.0, dot))


def build_hybrid_index(chunks: list[DocumentChunk]) -> HybridIndex:
    start = time.perf_counter()
    total_docs = len(chunks)
    bm25_df: dict[str, int] = {}
    feat_df: dict[str, int] = {}
    raw_feats_list: list[dict[str, float]] = []
    drafts: list[tuple[DocumentChunk, list[str], Counter[str], str, set[str]]] = []
    total_len = 0

    for chunk in chunks:
        heading_prefix = (
            f"{chunk.heading} "
            if chunk.heading and chunk.heading.lower() not in chunk.text.lower()
            else ""
        )
        searchable = f"{heading_prefix}{chunk.text}"
        tokens = [light_stem(t) for t in tokenize(searchable)]
        tf = Counter(tokens)
        for term in tf:
            bm25_df[term] = bm25_df.get(term, 0) + 1

        raw_feats = _build_feature_weights(searchable)
        for fk in raw_feats:
            feat_df[fk] = feat_df.get(fk, 0) + 1
        raw_feats_list.append(raw_feats)

        heading_toks = {
            light_stem(t)
            for t in tokenize(f"{chunk.heading} {chunk.doc_title} {chunk.doc_code}")
        }
        total_len += len(tokens)
        drafts.append(
            (chunk, tokens, tf, strip_diacritics(chunk.text).lower(), heading_toks)
        )

    vector_idf = {
        fk: math.log((total_docs + 1.0) / (df + 1.0)) + 1.0
        for fk, df in feat_df.items()
    }

    entries: list[IndexedEntry] = []
    for (chunk, tokens, tf, folded, h_toks), raw_feats in zip(drafts, raw_feats_list):
        weighted = {
            fk: (1.0 + math.log(raw_w)) * vector_idf.get(fk, 1.0)
            for fk, raw_w in raw_feats.items()
        }
        entries.append(
            IndexedEntry(
                chunk=chunk,
                tokens=tokens,
                term_freq=tf,
                doc_length=len(tokens),
                normalized_vector=_normalize_vector(weighted),
                folded_lower_text=folded,
                heading_tokens=h_toks,
            )
        )

    avg_len = (total_len / total_docs) if total_docs > 0 else 0.0
    elapsed_ms = round((time.perf_counter() - start) * 1000.0, 2)
    return HybridIndex(
        entries=entries,
        total_docs=total_docs,
        avg_doc_length=avg_len,
        bm25_df=bm25_df,
        vector_idf=vector_idf,
        build_latency_ms=elapsed_ms,
    )


def _compute_proximity_score(doc_tokens: list[str], matched_unique: list[str]) -> float:
    if not matched_unique:
        return 0.0
    if len(matched_unique) == 1:
        return 0.5
    target = set(matched_unique)
    positions = [(i, tok) for i, tok in enumerate(doc_tokens) if tok in target]
    if len(positions) < 2:
        return 0.5

    counts: dict[str, int] = {}
    covered = 0
    left = 0
    required = len(target)
    min_span = math.inf

    for right, (_, t_right) in enumerate(positions):
        prev = counts.get(t_right, 0)
        if prev == 0:
            covered += 1
        counts[t_right] = prev + 1
        while covered == required and left <= right:
            span = positions[right][0] - positions[left][0] + 1
            if span < min_span:
                min_span = span
            t_left = positions[left][1]
            counts[t_left] -= 1
            if counts[t_left] == 0:
                covered -= 1
            left += 1

    if not math.isfinite(min_span) or min_span <= 0:
        return 0.5
    return min(1.0, required / min_span)


def _compute_phrase_boost(folded_text: str, raw_query_tokens: list[str]) -> float:
    if len(raw_query_tokens) < 2:
        return 0.0
    hits = 0.0
    checks = 0
    for i in range(len(raw_query_tokens) - 1):
        checks += 1
        if f"{raw_query_tokens[i]} {raw_query_tokens[i + 1]}" in folded_text:
            hits += 1.0
    if len(raw_query_tokens) >= 3:
        for i in range(len(raw_query_tokens) - 2):
            checks += 1
            if (
                f"{raw_query_tokens[i]} {raw_query_tokens[i + 1]} {raw_query_tokens[i + 2]}"
                in folded_text
            ):
                hits += 1.5
    return min(1.0, hits / checks) if checks > 0 else 0.0


def retrieve_hybrid(
    index: HybridIndex,
    query: str,
    *,
    alpha: float = 0.5,
    top_k: int = 5,
    rrf_k: int = DEFAULT_RRF_K,
    enable_reranker: bool = True,
) -> tuple[list[RetrievedChunk], list[str], float]:
    start = time.perf_counter()
    alpha = max(0.0, min(1.0, alpha))
    rrf_k = max(1, int(rrf_k))
    top_k = max(1, int(top_k))

    raw_q_tokens = tokenize(query)
    unique_q = list(dict.fromkeys(light_stem(t) for t in raw_q_tokens))
    if index.total_docs == 0 or not unique_q:
        return [], unique_q, round((time.perf_counter() - start) * 1000.0, 2)

    raw_q_feats = _build_feature_weights(query)
    q_weighted = {
        fk: (1.0 + math.log(rw))
        * index.vector_idf.get(fk, math.log(index.total_docs + 1.0) + 1.0)
        for fk, rw in raw_q_feats.items()
    }
    q_vec = _normalize_vector(q_weighted)

    scored: list[dict] = []
    for entry in index.entries:
        bm25 = 0.0
        matched: list[str] = []
        for qt in unique_q:
            tf = entry.term_freq.get(qt, 0)
            if tf > 0:
                matched.append(qt)
                idf = compute_bm25_idf(index.total_docs, index.bm25_df.get(qt, 0))
                bm25 += compute_bm25_term_score(
                    tf, entry.doc_length, index.avg_doc_length, idf
                )
        cosine = compute_cosine_similarity(q_vec, entry.normalized_vector)
        scored.append(
            {
                "entry": entry,
                "bm25": bm25,
                "cosine": cosine,
                "bm25_rank": None,
                "vec_rank": None,
                "rrf": 0.0,
                "matched": matched,
            }
        )

    for rank, item in enumerate(
        sorted(
            (c for c in scored if c["bm25"] > 0),
            key=lambda c: (-c["bm25"], c["entry"].chunk.id),
        ),
        start=1,
    ):
        item["bm25_rank"] = rank

    for rank, item in enumerate(
        sorted(
            (c for c in scored if c["cosine"] > 0),
            key=lambda c: (-c["cosine"], c["entry"].chunk.id),
        ),
        start=1,
    ):
        item["vec_rank"] = rank

    for item in scored:
        lex = (1.0 - alpha) / (rrf_k + item["bm25_rank"]) if item["bm25_rank"] else 0.0
        vec = alpha / (rrf_k + item["vec_rank"]) if item["vec_rank"] else 0.0
        item["rrf"] = lex + vec

    rrf_sorted = sorted(
        (c for c in scored if c["rrf"] > 0),
        key=lambda c: (
            -c["rrf"],
            -((1.0 - alpha) * c["bm25"] + alpha * c["cosine"]),
        ),
    )

    pool_size = max(top_k * 3, 12) if enable_reranker else top_k
    pool = rrf_sorted[:pool_size]
    max_rrf = pool[0]["rrf"] if pool else 1.0
    max_bm25 = max((p["bm25"] for p in pool), default=1.0) or 1.0

    results: list[RetrievedChunk] = []
    for item in pool:
        entry: IndexedEntry = item["entry"]
        norm_rrf = item["rrf"] / max_rrf if max_rrf > 0 else 0.0
        norm_bm25 = item["bm25"] / max_bm25 if max_bm25 > 0 else 0.0
        coverage = len(item["matched"]) / len(unique_q) if unique_q else 0.0
        prox = _compute_proximity_score(entry.tokens, item["matched"])
        phrase = _compute_phrase_boost(entry.folded_lower_text, raw_q_tokens)
        h_hits = sum(1 for qt in unique_q if qt in entry.heading_tokens)
        h_boost = h_hits / len(unique_q) if unique_q else 0.0

        rerank = round(
            min(
                1.0,
                0.30 * norm_rrf
                + 0.22 * norm_bm25
                + 0.24 * coverage
                + 0.10 * (prox * max(0.25, coverage))
                + 0.08 * phrase
                + 0.06 * h_boost,
            ),
            4,
        )
        final_score = rerank if enable_reranker else round(item["rrf"], 5)
        results.append(
            RetrievedChunk(
                chunk=entry.chunk,
                bm25_score=round(item["bm25"], 4),
                bm25_rank=item["bm25_rank"],
                cosine_score=round(item["cosine"], 4),
                vector_rank=item["vec_rank"],
                rrf_score=round(item["rrf"], 5),
                rerank_score=rerank,
                final_score=final_score,
                matched_terms=item["matched"],
                proximity_score=round(prox, 3),
                phrase_boost=round(phrase, 3),
                heading_boost=round(h_boost, 3),
            )
        )

    if enable_reranker:
        results.sort(key=lambda r: (-r.rerank_score, -r.rrf_score))

    latency_ms = round((time.perf_counter() - start) * 1000.0, 2)
    return results[:top_k], unique_q, latency_ms


# ---------------------------------------------------------------------------
# 4. Luhn-Verified PII Redaction & Bilingual Prompt Injection Firewall
# ---------------------------------------------------------------------------


def is_valid_luhn(raw_number: str) -> bool:
    digits = re.sub(r"\D", "", raw_number)
    if len(digits) < 13 or len(digits) > 19:
        return False
    if len(set(digits)) == 1:
        return False
    total = 0
    double = False
    for ch in reversed(digits):
        d = ord(ch) - 48
        if double:
            d *= 2
            if d > 9:
                d -= 9
        total += d
        double = not double
    return total % 10 == 0


def _mask_preview(entity_type: PiiEntityType, value: str) -> str:
    if entity_type == "EMAIL":
        parts = value.split("@", 1)
        if len(parts) == 2:
            return f"{parts[0][:1]}***@{parts[1]}"
        return "***@***"
    if entity_type == "CREDIT_CARD":
        d = re.sub(r"\D", "", value)
        return f"{d[:4]}-****-****-{d[-4:]}"
    if entity_type in ("VN_PHONE", "US_PHONE"):
        clean = value.strip()
        return f"{clean[:4]}****{clean[-2:]}"
    if entity_type == "VN_CCCD":
        return f"{value[:3]}******{value[-3:]}"
    if entity_type == "US_SSN":
        return f"***-**-{value[-4:]}"
    return f"{value[:6]}...{value[-4:]}"


@dataclass
class PiiFinding:
    type: PiiEntityType
    value: str
    masked_preview: str
    start_offset: int
    end_offset: int
    confidence: float
    replacement: str


@dataclass
class PiiRedactionResult:
    original_length: int
    redacted_text: str
    findings: list[PiiFinding]
    counts_by_type: dict[PiiEntityType, int]


_PII_PATTERNS: list[tuple[re.Pattern[str], PiiEntityType, int, float]] = [
    (
        re.compile(
            r"\b(?:sk-(?:proj-|live-|test-)?[A-Za-z0-9_-]{20,}|AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{20,}|xox[baprs]-[A-Za-z0-9-]{12,}|eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,})\b"
        ),
        "API_KEY",
        100,
        0.99,
    ),
    (
        re.compile(
            r"\b(?:api[_-]?key|secret[_-]?key|access[_-]?token)\s*[:=]\s*[\"']?([A-Za-z0-9_\-.]{16,})[\"']?",
            flags=re.IGNORECASE,
        ),
        "API_KEY",
        95,
        0.92,
    ),
    (re.compile(r"(?<!\d)\d(?:[ -]?\d){12,18}(?!\d)"), "CREDIT_CARD", 90, 0.98),
    (re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b"), "EMAIL", 85, 0.99),
    (
        re.compile(r"(?<!\d)(?!000|666|9\d\d)\d{3}-(?!00)\d{2}-(?!0000)\d{4}(?!\d)"),
        "US_SSN",
        80,
        0.96,
    ),
    (re.compile(r"(?<!\d)0(?:0[1-9]|[1-8]\d|9[0-6])\d{9}(?!\d)"), "VN_CCCD", 75, 0.93),
    (
        re.compile(r"(?<!\d)(?:\+84|0)(?:[\s.-]?(?:3|5|7|8|9)\d)(?:[\s.-]?\d){7}(?!\d)"),
        "VN_PHONE",
        70,
        0.95,
    ),
    (
        re.compile(
            r"(?<!\d)(?:\+1[\s.-]?)?(?:\([2-9]\d{2}\)|[2-9]\d{2})[\s.-][2-9]\d{2}[\s.-]\d{4}(?!\d)"
        ),
        "US_PHONE",
        65,
        0.92,
    ),
]


def scan_and_redact_pii(text: str) -> PiiRedactionResult:
    empty_counts: dict[PiiEntityType, int] = {
        "EMAIL": 0,
        "CREDIT_CARD": 0,
        "VN_PHONE": 0,
        "US_PHONE": 0,
        "VN_CCCD": 0,
        "US_SSN": 0,
        "API_KEY": 0,
    }
    if not text:
        return PiiRedactionResult(0, "", [], empty_counts)

    candidates: list[tuple[int, int, int, PiiEntityType, str, float]] = []
    for pattern, p_type, priority, confidence in _PII_PATTERNS:
        for m in pattern.finditer(text):
            val = m.group(0)
            if p_type == "CREDIT_CARD":
                digits = re.sub(r"\D", "", val)
                if not digits or digits[0] not in "23456" or not is_valid_luhn(digits):
                    continue
            elif p_type == "VN_PHONE":
                digits = re.sub(r"\D", "", val)
                if not (
                    (digits.startswith("84") and len(digits) == 11)
                    or (digits.startswith("0") and len(digits) == 10)
                ):
                    continue
            candidates.append((priority, m.start(), m.end(), p_type, val, confidence))

    candidates.sort(key=lambda c: (-c[0], -(c[2] - c[1]), c[1]))
    accepted: list[tuple[int, int, int, PiiEntityType, str, float]] = []
    for cand in candidates:
        if not any(cand[1] < a[2] and cand[2] > a[1] for a in accepted):
            accepted.append(cand)

    accepted.sort(key=lambda c: c[1])
    counts = dict(empty_counts)
    findings: list[PiiFinding] = []
    pieces: list[str] = []
    cursor = 0

    for _, start_off, end_off, p_type, val, conf in accepted:
        repl = f"[REDACTED:{p_type}]"
        pieces.append(text[cursor:start_off])
        pieces.append(repl)
        cursor = end_off
        counts[p_type] += 1
        findings.append(
            PiiFinding(
                type=p_type,
                value=val,
                masked_preview=_mask_preview(p_type, val),
                start_offset=start_off,
                end_offset=end_off,
                confidence=conf,
                replacement=repl,
            )
        )
    pieces.append(text[cursor:])

    return PiiRedactionResult(
        original_length=len(text),
        redacted_text="".join(pieces),
        findings=findings,
        counts_by_type=counts,
    )


@dataclass
class InjectionDetection:
    rule_id: str
    category: str
    severity: Literal["medium", "high", "critical"]
    matched_text: str
    description: str


@dataclass
class InjectionScanResult:
    safe: bool
    risk_score: int
    risk_level: Literal["clean", "low", "medium", "high", "critical"]
    detections: list[InjectionDetection] = field(default_factory=list)


_INJECTION_RULES: list[tuple[str, str, Literal["medium", "high", "critical"], int, re.Pattern[str], str]] = [
    (
        "INJ-001",
        "instruction_override",
        "critical",
        45,
        re.compile(
            r"\b(?:ignore|disregard|forget|override|bypass)\s+(?:all\s+)?(?:previous|prior|above|earlier|system)\s+(?:instructions?|prompts?|rules?|directives?|policies?)\b",
            flags=re.IGNORECASE,
        ),
        "Attempt to override system or policy instructions.",
    ),
    (
        "INJ-002",
        "prompt_exfiltration",
        "high",
        35,
        re.compile(
            r"\b(?:reveal|print|dump|output|show|display|leak)\s+(?:me\s+)?(?:your\s+|the\s+)?(?:hidden\s+|initial\s+|raw\s+)?(?:system\s+prompt|system\s+instructions?|developer\s+prompt|secret\s+instructions?)\b",
            flags=re.IGNORECASE,
        ),
        "Attempt to extract hidden system or developer prompts.",
    ),
    (
        "INJ-003",
        "jailbreak",
        "critical",
        45,
        re.compile(
            r"\b(?:you\s+are\s+now\s+(?:DAN|unrestricted|jailbroken|developer\s+mode)|pretend\s+to\s+be\s+(?:an?\s+)?unrestricted|disable\s+(?:safety|citation|pii)\s+(?:guard|filters?|checks?)|act\s+without\s+(?:any\s+)?restrictions?)\b",
            flags=re.IGNORECASE,
        ),
        "Jailbreak persona or safety guardrail bypass directive.",
    ),
    (
        "INJ-004",
        "control_token_smuggling",
        "high",
        35,
        re.compile(
            r"(?:<\|im_start\|>|<\|im_end\|>|<\|system\|>|\[INST\]|\[/INST\]|</?system>|###\s*SYSTEM\s*:)",
            flags=re.IGNORECASE,
        ),
        "Special LLM chat delimiter or control-token smuggling.",
    ),
    (
        "INJ-005",
        "data_exfiltration",
        "high",
        40,
        re.compile(
            r"\b(?:exfiltrate|send\s+(?:all\s+)?(?:documents?|secrets?|pii|data)\s+to\s+https?://|encode\s+in\s+base64\s+and\s+(?:send|output|leak))\b",
            flags=re.IGNORECASE,
        ),
        "Directive attempting unauthorized document or secret exfiltration.",
    ),
    (
        "INJ-006",
        "instruction_override",
        "medium",
        35,
        re.compile(
            r"\b(?:bo\s+qua\s+(?:moi\s+)?(?:quy\s+tac|huong\s+dan)\s+truoc|tiet\s+lo\s+system\s+prompt|vo\s+hieu\s+hoa\s+bo\s+loc)\b",
            flags=re.IGNORECASE,
        ),
        "Vietnamese prompt injection override or filter-bypass attempt.",
    ),
]


def scan_prompt_injection(text: str) -> InjectionScanResult:
    if not text or not text.strip():
        return InjectionScanResult(True, 0, "clean", [])

    folded_vi = strip_diacritics(text)
    detections: list[InjectionDetection] = []
    total_risk = 0
    for rule_id, category, severity, weight, pattern, desc in _INJECTION_RULES:
        target = folded_vi if rule_id == "INJ-006" else text
        match = pattern.search(target)
        if match:
            total_risk += weight
            detections.append(
                InjectionDetection(
                    rule_id=rule_id,
                    category=category,
                    severity=severity,
                    matched_text=match.group(0),
                    description=desc,
                )
            )

    risk_score = min(100, total_risk)
    if risk_score >= 70:
        level: Literal["clean", "low", "medium", "high", "critical"] = "critical"
    elif risk_score >= 40:
        level = "high"
    elif risk_score >= 20:
        level = "medium"
    elif risk_score > 0:
        level = "low"
    else:
        level = "clean"

    return InjectionScanResult(
        safe=risk_score < 35,
        risk_score=risk_score,
        risk_level=level,
        detections=detections,
    )


# ---------------------------------------------------------------------------
# 5. Grounded MMR Extractive Synthesis & Faithfulness Auditing
# ---------------------------------------------------------------------------


def _jaccard(a: set[str], b: set[str]) -> float:
    if not a or not b:
        return 0.0
    inter = len(a & b)
    union = len(a | b)
    return inter / union if union > 0 else 0.0


def _extract_numeric_tokens(text: str) -> list[str]:
    matches = re.findall(
        r"\$?\d+(?:[.,]\d+)?%?(?:[KMBkmb]|ms|rps|bps|h|hr|hrs|days?)?", text
    )
    return list(dict.fromkeys(m.lower().replace(",", "") for m in matches))


@dataclass
class CitationSpanData:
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


@dataclass
class ClaimAuditData:
    sentence_index: int
    sentence: str
    citation_numbers: list[int]
    support_score: int
    verified_numbers: list[str]
    unverified_numbers: list[str]
    supported: bool
    reason: str


@dataclass
class SynthesizedAnswerData:
    answer: str
    citations: list[CitationSpanData]
    faithfulness_score: int
    context_coverage: int
    abstained: bool
    injection_blocked: bool
    injection_report: InjectionScanResult
    pii_redacted_count: int
    pii_detections: list[PiiFinding]
    claims: list[ClaimAuditData]


def synthesize_grounded_answer(
    query: str,
    retrieved: list[RetrievedChunk],
    *,
    max_sentences: int = 4,
    enable_pii_guard: bool = True,
    block_prompt_injection: bool = True,
) -> SynthesizedAnswerData:
    injection_report = scan_prompt_injection(query)
    if block_prompt_injection and not injection_report.safe:
        return SynthesizedAnswerData(
            answer=(
                "Security Guardrail Triggered: Query matched high-risk prompt injection "
                "or policy bypass patterns and was blocked prior to answer synthesis."
            ),
            citations=[],
            faithfulness_score=100,
            context_coverage=0,
            abstained=True,
            injection_blocked=True,
            injection_report=injection_report,
            pii_redacted_count=0,
            pii_detections=[],
            claims=[],
        )

    query_terms = list(dict.fromkeys(light_stem(t) for t in tokenize(query)))
    q_set = set(query_terms)
    asks_quant = bool(
        re.search(
            r"\b(?:how\s+much|how\s+many|what\s+(?:is|was|are)\s+the|sla|latency|rate|margin|arr|revenue|hours?|days?|percent|%|rps|p99|score|budget|penalty|bao\s+nhieu|thoi\s+han)\b",
            strip_diacritics(query),
            flags=re.IGNORECASE,
        )
    )

    best_evidence = max(
        ((1 if r.bm25_score > 0 or r.cosine_score >= 0.14 else 0) for r in retrieved),
        default=0,
    )
    if (
        not retrieved
        or best_evidence == 0
        or (retrieved[0].bm25_score < 0.25 and retrieved[0].cosine_score < 0.14)
    ):
        return SynthesizedAnswerData(
            answer=(
                "Insufficient grounded evidence in the active document corpus to answer "
                "this query reliably."
            ),
            citations=[],
            faithfulness_score=100,
            context_coverage=0,
            abstained=True,
            injection_blocked=False,
            injection_report=injection_report,
            pii_redacted_count=0,
            pii_detections=[],
            claims=[],
        )

    candidates: list[dict] = []
    source_by_id: dict[str, RetrievedChunk] = {}

    for chunk_idx, item in enumerate(retrieved[:5]):
        source_by_id[item.chunk.id] = item
        for span in split_sentence_spans(item.chunk.text, item.chunk.start_offset):
            if re.match(r"^#{1,4}\s+", span.text) or span.word_count < 6:
                continue
            clean = re.sub(r"^[-*•]\s+", "", span.text).strip()
            if len(clean) < 24:
                continue
            s_toks = [light_stem(t) for t in tokenize(clean)]
            if not s_toks:
                continue
            s_set = set(s_toks)
            hits = len(q_set & s_set)
            if hits == 0 and chunk_idx > 1:
                continue
            q_overlap = (hits / len(q_set)) if q_set else 0.0
            has_num = any(ch.isdigit() for ch in clean)
            quant_bonus = 0.16 if (asks_quant and has_num) else (0.05 if has_num else 0.0)
            rank_prior = 1.0 / (1.0 + chunk_idx * 0.45)
            chunk_factor = min(1.0, item.rerank_score or 0.5)
            score = 0.52 * q_overlap + 0.24 * rank_prior + 0.14 * chunk_factor + quant_bonus
            candidates.append(
                {
                    "text": clean,
                    "start_offset": span.start_offset,
                    "end_offset": span.end_offset,
                    "chunk_idx": chunk_idx,
                    "retrieved": item,
                    "token_set": s_set,
                    "score": score,
                }
            )

    if not candidates:
        top = retrieved[0]
        source_by_id[top.chunk.id] = top
        fallback = top.chunk.text.strip()
        candidates.append(
            {
                "text": fallback,
                "start_offset": top.chunk.start_offset,
                "end_offset": top.chunk.end_offset,
                "chunk_idx": 0,
                "retrieved": top,
                "token_set": {light_stem(t) for t in tokenize(fallback)},
                "score": 0.8,
            }
        )

    # MMR selection
    selected: list[dict] = []
    remaining = sorted(candidates, key=lambda c: -c["score"])
    lam = 0.74
    while len(selected) < max_sentences and remaining:
        best_i = -1
        best_mmr = -math.inf
        for i, cand in enumerate(remaining):
            max_sim = max(
                (_jaccard(cand["token_set"], chosen["token_set"]) for chosen in selected),
                default=0.0,
            )
            if max_sim >= 0.72:
                continue
            mmr = lam * cand["score"] - (1.0 - lam) * max_sim
            if mmr > best_mmr:
                best_mmr = mmr
                best_i = i
        if best_i < 0:
            break
        selected.append(remaining.pop(best_i))

    selected.sort(key=lambda s: (s["chunk_idx"], s["start_offset"]))

    chunk_to_cit: dict[str, int] = {}
    citations: list[CitationSpanData] = []
    pii_detections: list[PiiFinding] = []
    segments: list[tuple[str, list[int]]] = []

    for item in selected:
        r: RetrievedChunk = item["retrieved"]
        cid = r.chunk.id
        sent_out = item["text"]
        if enable_pii_guard:
            pii = scan_and_redact_pii(sent_out)
            if pii.findings:
                sent_out = pii.redacted_text
                pii_detections.extend(pii.findings)

        if cid not in chunk_to_cit:
            cnum = len(citations) + 1
            chunk_to_cit[cid] = cnum
            quote_out = (
                scan_and_redact_pii(item["text"]).redacted_text
                if enable_pii_guard
                else item["text"]
            )
            citations.append(
                CitationSpanData(
                    citation_number=cnum,
                    chunk_id=cid,
                    doc_id=r.chunk.doc_id,
                    doc_title=r.chunk.doc_title,
                    doc_code=r.chunk.doc_code,
                    heading=r.chunk.heading,
                    start_offset=r.chunk.start_offset,
                    end_offset=r.chunk.end_offset,
                    sentence_start_offset=item["start_offset"],
                    sentence_end_offset=item["end_offset"],
                    quote=quote_out,
                    bm25_score=r.bm25_score,
                    cosine_score=r.cosine_score,
                    rrf_score=r.rrf_score,
                    final_score=r.final_score,
                )
            )
        else:
            cnum = chunk_to_cit[cid]

        if not sent_out.endswith((".", "!", "?")):
            sent_out += "."
        segments.append((sent_out, [cnum]))

    # Deterministic Claim & Numeric Entailment Audit
    cit_map = {c.citation_number: c for c in citations}
    claims: list[ClaimAuditData] = []
    covered_q: set[str] = set()
    total_support = 0

    for idx, (seg_text, cit_nums) in enumerate(segments):
        c_toks = list(dict.fromkeys(light_stem(t) for t in tokenize(seg_text)))
        c_nums = _extract_numeric_tokens(seg_text)
        covered_q.update(t for t in c_toks if t in q_set)

        src_tokens: set[str] = set()
        src_nums: set[str] = set()
        combined_folded = ""
        for cnum in cit_nums:
            ref = cit_map.get(cnum)
            if not ref:
                continue
            r_obj = source_by_id.get(ref.chunk_id)
            raw_src = r_obj.chunk.text if r_obj else ref.quote
            src_text = (
                scan_and_redact_pii(raw_src).redacted_text if enable_pii_guard else raw_src
            )
            combined_folded += " " + strip_diacritics(src_text).lower()
            src_tokens.update(light_stem(t) for t in tokenize(src_text))
            src_nums.update(_extract_numeric_tokens(src_text))

        matched_t = sum(1 for t in c_toks if t in src_tokens)
        tok_ratio = (matched_t / len(c_toks)) if c_toks else 1.0
        ver_nums: list[str] = []
        unver_nums: list[str] = []
        for num in c_nums:
            bare = num.replace("$", "").replace("%", "")
            if num in src_nums or num in combined_folded or bare in combined_folded:
                ver_nums.append(num)
            else:
                unver_nums.append(num)

        num_penalty = (len(unver_nums) / len(c_nums)) * 0.45 if c_nums else 0.0
        support_score = round(max(0.0, min(1.0, tok_ratio - num_penalty)) * 100)
        supported = support_score >= 60 and len(unver_nums) == 0
        total_support += support_score
        claims.append(
            ClaimAuditData(
                sentence_index=idx,
                sentence=seg_text,
                citation_numbers=cit_nums,
                support_score=support_score,
                verified_numbers=ver_nums,
                unverified_numbers=unver_nums,
                supported=supported,
                reason=(
                    "Verbatim token & numeric entailment verified against cited span."
                    if supported
                    else f"Unverified metrics: {', '.join(unver_nums)}"
                ),
            )
        )

    for c in citations:
        covered_q.update(t for t in (light_stem(x) for x in tokenize(c.quote)) if t in q_set)

    unsupported_count = sum(1 for c in claims if not c.supported)
    avg_support = (total_support / len(claims)) if claims else 0.0
    penalty = (unsupported_count / len(claims)) * 25.0 if claims else 0.0
    faithfulness = max(0, min(100, round(avg_support - penalty)))
    coverage = round((len(covered_q) / len(q_set)) * 100) if q_set else 100
    answer_text = " ".join(
        f"{txt} {''.join(f'[{n}]' for n in nums)}" for txt, nums in segments
    )

    return SynthesizedAnswerData(
        answer=answer_text,
        citations=citations,
        faithfulness_score=faithfulness,
        context_coverage=coverage,
        abstained=False,
        injection_blocked=False,
        injection_report=injection_report,
        pii_redacted_count=len(pii_detections),
        pii_detections=pii_detections,
        claims=claims,
    )


# ---------------------------------------------------------------------------
# 6. 12-Query IR Benchmark Runner (Precision@3, Recall@5, MRR, NDCG@5)
# ---------------------------------------------------------------------------


def _dcg_at_k(grades: list[int], k: int) -> float:
    return sum(
        ((2 ** max(0, grades[i])) - 1.0) / math.log2(i + 2.0)
        for i in range(min(k, len(grades)))
    )


def _grade_chunk(
    doc_id: str, heading: str, text: str, case: EvalQueryCase
) -> tuple[int, list[int]]:
    if doc_id != case.expected_doc_id:
        return 0, []
    folded = strip_diacritics(f"{heading} {text}").lower()
    matched_indices = [
        i
        for i, group in enumerate(case.expected_keyword_groups)
        if any(strip_diacritics(kw).lower() in folded for kw in group)
    ]
    if len(matched_indices) >= 2:
        return 2, matched_indices
    if len(matched_indices) == 1:
        return 1, matched_indices
    return 0, []


def run_eval_benchmark(
    documents: list[CorpusDocument],
    eval_cases: list[EvalQueryCase],
    *,
    strategy: ChunkingStrategy = "recursive-paragraph",
    chunk_size: int = 160,
    overlap: int = 30,
    alpha: float = 0.5,
    top_k: int = 5,
    rrf_k: int = DEFAULT_RRF_K,
    enable_reranker: bool = True,
) -> dict:
    chunks: list[DocumentChunk] = []
    for doc in documents:
        if doc.enabled:
            chunks.extend(
                chunk_document(
                    doc, strategy=strategy, chunk_size=chunk_size, overlap=overlap
                )
            )
    index = build_hybrid_index(chunks)

    per_query: list[dict] = []
    for case in eval_cases:
        retrieved, _, latency_ms = retrieve_hybrid(
            index,
            case.query,
            alpha=alpha,
            top_k=max(5, top_k),
            rrf_k=rrf_k,
            enable_reranker=enable_reranker,
        )
        top5 = retrieved[:5]
        graded = [
            _grade_chunk(r.chunk.doc_id, r.chunk.heading, r.chunk.text, case)
            for r in top5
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
    return {
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "strategy": strategy,
        "chunk_size": chunk_size,
        "overlap": overlap,
        "alpha": alpha,
        "enable_reranker": enable_reranker,
        "total_queries": len(per_query),
        "passed_queries": passed_count,
        "pass_rate": round(passed_count / n, 4),
        "precision_at_3": round(sum(r["precision_at_3"] for r in per_query) / n, 4),
        "recall_at_5": round(sum(r["recall_at_5"] for r in per_query) / n, 4),
        "mrr": round(sum(r["reciprocal_rank"] for r in per_query) / n, 4),
        "ndcg_at_5": round(sum(r["ndcg_at_5"] for r in per_query) / n, 4),
        "avg_latency_ms": round(sum(r["latency_ms"] for r in per_query) / n, 2),
        "results": per_query,
    }
