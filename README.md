# VectraDoc AI Enterprise v2.0 — Full-Stack Hybrid RAG & Citation Faithfulness Platform

**Live Frontend Workbench:** [https://tvt987.github.io/vectradoc-rag/](https://tvt987.github.io/vectradoc-rag/)  
**Author:** Truong Van Tinh ([github.com/tvt987](https://github.com/tvt987)) — Solution Architect & Applied AI Engineer

VectraDoc AI Enterprise v2.0 is a full-stack **Enterprise Document Intelligence, Live Hybrid RAG, and Citation Faithfulness Monorepo** combining a zero-latency **React 19 + TypeScript + Tailwind CSS v4** editorial research workbench with a production **Python 3.12 FastAPI** backend, **OpenAPI 3.1** specification, and **Docker Compose** stack (`web` + `api` + `qdrant` + `redis`).

---

## System Architecture

```mermaid
flowchart LR
    subgraph Client["Frontend Research Workbench (React 19 + Vite Code-Split)"]
        UI["3-Pane Editorial Workspace<br/>(Corpus + Split Reader + Minimap)"]
        PDF["Client-Side Pure-TS PDF Parser<br/>(BT..ET, Tj/TJ, FlateDecode, CMap)"]
        LOCAL["Local Hybrid RAG Engines<br/>(BM25 + N-Gram Cosine + RRF + Rerank)"]
        AB["4-Way A/B Strategy Matrix<br/>(Lazy-Loaded)"]
        BYOK["Optional Ephemeral BYOK Connector<br/>(Session RAM Only — Gemini / OpenAI)"]
    end

    subgraph Edge["Docker Edge Gateway (Nginx 1.27)"]
        NGX["Hardened Nginx<br/>(Strict CSP + /api Reverse Proxy)"]
    end

    subgraph Backend["Python 3.12 FastAPI Service (backend/vectradoc_api)"]
        API["FastAPI v2.0 REST API<br/>(/health, /documents, /query, /eval, /security)"]
        ENG["Python RAG & DLP Engines<br/>(Chunker, BM25, Cosine, RRF, Luhn PII, Firewall)"]
        EVAL["12-Query IR Benchmark Runner<br/>(Precision@3, Recall@5, MRR, NDCG@5)"]
    end

    subgraph Infra["Scalable Storage Plane (docker-compose.yml)"]
        QD["Qdrant v1.13<br/>(Vector Storage)"]
        RD["Redis 7.4<br/>(Idempotency & Cache)"]
    end

    UI --> PDF
    UI --> LOCAL
    UI --> AB
    UI -. "Optional SSE (PII Scrubbed)" .-> BYOK
    NGX --> UI
    NGX --> API
    API --> ENG
    API --> EVAL
    API --- QD
    API --- RD
```

---

## Key Capabilities Shipped in v2.0

### 1. Frontend Editorial Workbench (`src/`)
- **Client-Side Pure-TS PDF Extraction (`src/engines/pdfParserEngine.ts`):** Zero-dependency PDF text-stream parser supporting uncompressed & real `FlateDecode` compressed streams (via browser `DecompressionStream`), `BT...ET`, `Tj`/`TJ` kerning arrays, literal escapes & octal codes, UTF-16BE hex strings, `ToUnicode` CMap tables, encrypted/scanned PDF warnings, and graceful UTF-8 fallback. Drop `.pdf`, `.md`, `.txt`, `.json`, or `.csv` files directly into the corpus pane.
- **4-Way Retrieval Strategy Comparator (`src/components/StrategyComparatorPanel.tsx`):** Side-by-side A/B matrix comparing **Pure BM25** vs **Pure Vector Cosine** vs **Hybrid RRF** vs **Hybrid RRF + Cross-Encoder Reranker** on the active query — displaying Top-1 doc/score, Faithfulness %, Latency ms, one-click preset apply, and a full **Chunk Rank Delta Matrix**.
- **Interactive Jump-To-Chunk Document Minimap (`src/components/DocumentChunkMinimap.tsx`):** Proportional vertical chunk map bar inside the Split Passage Reader highlighting cited passages with warm burgundy markers — clicking any marker scrolls directly to that exact character span.
- **Optional BYOK Live Streaming Synthesis (`src/components/ByokDrawer.tsx` & `src/engines/byokLlmEngine.ts`):** Collapsible connector supporting Google Gemini (`x-goog-api-key`) and OpenAI streaming SSE over PII-redacted retrieved chunks while keeping **100% zero-cost deterministic extractive RAG** as the instant default. API keys stay strictly in React session RAM (never persisted to `localStorage`) and streamed responses still pass the deterministic numeric-entailment Faithfulness Auditor.
- **Surgical Bundle Code-Splitting:** `React.lazy` for `StrategyComparatorPanel`, `EvalSuitePanel`, `ByokDrawer`, dynamic imports for `pdfParserEngine`, `byokLlmEngine`, `evalHarnessEngine`, plus `vite.config.ts` `manualChunks` (`react-vendor`, `rag-core-engines`, `corpus-data`, `pdf-parser-engine`).

### 2. Python 3.12 FastAPI Production Backend (`backend/vectradoc_api/`)
| Endpoint | Method | Description |
| --- | :---: | --- |
| `/health` | `GET` | Service status, active document/chunk counts, index build latency, and loaded engines. |
| `/api/v1/documents` | `GET` | Lists corpus documents with word counts, chunk counts, and detected PII entity counts. |
| `/api/v1/documents/ingest` | `POST` | Ingests custom documents (`IngestRequest`), optional pre-index PII redaction, and rebuilds live index (`201 Created`). |
| `/api/v1/query` | `POST` | Executes Hybrid BM25 + Vector Cosine + RRF + Reranker retrieval, MMR synthesis, exact verbatim citation offsets, Luhn PII scrubbing, prompt injection blocking, and faithfulness auditing. |
| `/api/v1/eval/run` | `POST` | Runs the 12-query IR benchmark returning `Precision@3`, `Recall@5`, `MRR`, `NDCG@5`, pass rate, and latency breakdown. |
| `/api/v1/security/scan-pii` | `POST` | Scans arbitrary text for 7 PII classes (Luhn-verified cards, VN CCCD, US SSN, VN/US phones, emails, API keys) + bilingual prompt injections. |

### 3. Architecture Docs & Contract Specifications (`docs/`)
- **OpenAPI 3.1 Specification:** [docs/openapi.yaml](docs/openapi.yaml) (exported directly from FastAPI `app.openapi()`).
- **ADR-001:** [Hybrid BM25 + RRF + Cross-Encoder Reranking](docs/ADR-001-Hybrid-BM25-RRF-Retrieval.md).
- **ADR-002:** [Zero-Leak Multi-Layer PII Guardrails & Ephemeral BYOK Isolation](docs/ADR-002-Zero-Leak-PII-Guardrails.md).

---

## Quick Start (Local Development & Docker Compose)

### Option A: Full-Stack Docker Compose (`web` + `api` + `qdrant` + `redis`)
```bash
docker compose up --build -d

# Frontend Research Workbench (Nginx + /api reverse proxy):
#   http://localhost:4173
# FastAPI Interactive OpenAPI Docs:
#   http://localhost:8000/docs
# Health check:
#   curl http://localhost:8000/health
```

### Option B: Run Frontend & FastAPI Backend Locally
```bash
# 1. Frontend (React 19 + Vite)
npm ci
npm test            # 98 Vitest unit tests across 8 engine suites
npm run build       # Strict TypeScript + code-split production bundle
npm run dev         # http://localhost:5173

# 2. Backend (Python 3.12 + FastAPI)
pip install -r backend/requirements.txt
python -m pytest backend/tests
uvicorn vectradoc_api.main:app --app-dir backend --reload --port 8000
```

---

## Verified Test & IR Benchmark Summary

### Test Suite Verification
| Layer | Runner | Suite Coverage | Result |
| --- | --- | --- | :---: |
| Frontend Engines | `npm test` (Vitest) | Chunking, Hybrid BM25/RRF, Citation Synthesis, PII/Injection, IR Eval, Pure-TS PDF Parser, 4-Way Comparator, BYOK SSE | **98 / 98 PASS** |
| Backend API & Engines | `python -m pytest backend/tests` | All 6 FastAPI routes, chunk offset parity, Vietnamese diacritics, Luhn cards, 7 PII classes, injection blocking, 12-query eval, OpenAPI 3.1 | **22 / 22 PASS** |
| E2E Browser Audit | Playwright Headless (`1440x900` & `390x844`) | Live query, citations, A/B Matrix, Chunk Minimap jump, PDF upload, BYOK drawer, PII guard, Eval suite | **0 Errors · 0px Overflow** |

### Live 12-Query IR Benchmark (`POST /api/v1/eval/run`, `recursive-paragraph`, 160w / 30w overlap)
| Retrieval Strategy | Pass Rate | Precision@3 | Recall@5 | MRR | NDCG@5 | Avg Latency |
| --- | :---: | :---: | :---: | :---: | :---: | :---: |
| Pure BM25 (`α = 0.0`, No Rerank) | 12 / 12 (100%) | 58.3% | 100.0% | 100.0% | 94.9% | 1.15 ms |
| Pure Vector Cosine (`α = 1.0`, No Rerank) | 12 / 12 (100%) | 58.3% | 100.0% | 95.8% | 89.5% | 0.82 ms |
| Hybrid RRF (`α = 0.5`, No Rerank) | 12 / 12 (100%) | 58.3% | 100.0% | 100.0% | 94.6% | 0.99 ms |
| **Hybrid RRF + Reranker (`α = 0.5`)** | **12 / 12 (100%)** | **58.3%** | **100.0%** | **100.0%** | **94.9%** | **1.26 ms** |

---

## Security & Engineering Standards
- Strict `Content-Security-Policy` & `Referrer-Policy` headers in `index.html` and `nginx.conf` (zero `unsafe-eval`, zero `dangerouslySetInnerHTML`, zero `innerHTML`).
- Zero-persistence BYOK session memory isolation (`x-goog-api-key` / `Authorization: Bearer`, never stored in `localStorage`).
- CSV formula injection neutralization (`=`, `+`, `-`, `@`, `\t`, `\r`) with UTF-8 BOM (`\uFEFF`) export hygiene.
- Bilingual **EN / VI** editorial workspace with warm light/dark themes and A4 print audit stylesheet.
