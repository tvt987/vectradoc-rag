# VectraDoc AI Enterprise v3.0 — Hybrid RAG, Knowledge Graph, Live Chunking Lab & Faithfulness Judge

**Live Frontend Workbench:** [https://tvt987.github.io/vectradoc-rag/](https://tvt987.github.io/vectradoc-rag/)  
**Author:** Truong Van Tinh ([github.com/tvt987](https://github.com/tvt987)) — Solution Architect & Applied AI Engineer

VectraDoc AI Enterprise v3.0 is a full-stack **Enterprise Document Intelligence, Hybrid RAG & Citation Faithfulness Platform** combining a zero-latency **React 19 + TypeScript + Tailwind CSS v4** editorial research workbench with a production **Python 3.12 FastAPI** backend (`9` REST endpoints), **OpenAPI 3.1** specification, and **Docker Compose** stack (`web` + `api` + `qdrant` + `redis`).

---

## System Architecture

```mermaid
flowchart LR
    subgraph Client["Frontend Research Workbench (React 19 + Vite Code-Split)"]
        UI["3-Pane Editorial Workspace<br/>(Corpus + Split Reader + Minimap)"]
        PDF["Client-Side Pure-TS PDF Parser<br/>(BT..ET, Tj/TJ, FlateDecode, CMap)"]
        LOCAL["Hybrid RAG + Faithfulness Judge<br/>(BM25 + Cosine + RRF + 3-Tier Judge)"]
        KG["Multi-Doc Knowledge Graph<br/>(Lazy SVG Radial/Force + Excerpts)"]
        LAB["Live Chunking Eval Lab<br/>(Lazy 160-720c Sliders + Overlap Ribbons)"]
        AB["4-Way A/B Strategy Matrix & Eval<br/>(Lazy-Loaded)"]
        BYOK["Optional Ephemeral BYOK Connector<br/>(Session RAM Only — Gemini / OpenAI)"]
    end

    subgraph Edge["Docker Edge Gateway (Nginx 1.27)"]
        NGX["Hardened Nginx<br/>(Strict CSP + /api Reverse Proxy)"]
    end

    subgraph Backend["Python 3.12 FastAPI Service (backend/vectradoc_api v3.0)"]
        API["FastAPI v3.0 REST API<br/>(9 Routes: Query, Chunk-Eval, Faithfulness, KG)"]
        ENG["Python RAG, KG & DLP Engines<br/>(BM25, Cosine, RRF, Luhn PII, Judge, KG)"]
        EVAL["12-Query IR Benchmark Runner<br/>(Precision@3, Recall@5, MRR, NDCG@5)"]
    end

    subgraph Infra["Scalable Storage Plane (docker-compose.yml)"]
        QD["Qdrant v1.13<br/>(Vector Storage)"]
        RD["Redis 7.4<br/>(Idempotency & Cache)"]
    end

    UI --> PDF
    UI --> LOCAL
    UI --> KG
    UI --> LAB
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

## Masterwork v3.0 Capabilities

### 1. Frontend Editorial Workbench (`src/`)
- **Interactive Multi-Document Knowledge Graph & Entity Explorer (`src/engines/knowledgeGraphEngine.ts` + lazy `src/components/KnowledgeGraphView.tsx`):** Deterministically extracts high-signal domain entities (`SOC2 Type II`, `Decree 13 PDPD`, `Redis Lua`, `SLA 99.95%`, `PII Redaction`, `RRF k=60 / Hybrid RAG`, `Encryption AES-256`, `Citation Faithfulness`, `SQL ROWVERSION`, etc.) and co-occurrence edges across all active and custom-ingested documents. Renders an interactive **SVG Radial/Force Knowledge Graph** where clicking any entity node highlights connected document hubs, dims unrelated subgraphs, and filters every cross-document evidence excerpt with chunk IDs and one-click Passage Reader jump.
- **Live Chunking Parameter & Eval Impact Lab (`src/engines/chunkingLabEngine.ts` + lazy `src/components/ChunkingEvalLab.tsx`):** Interactive sliders for **`Chunk Size (160–720 chars)`** and **`Overlap (0–140 chars)`** plus strategy toggle (`Fixed Window` vs `Sentence-Aware Semantic`). Re-chunks the active corpus in real time, renders proportional 3-lane **Chunk-Overlap Ribbon Bars**, and re-runs the 12-query golden benchmark live displaying signed deltas for `Total Chunks`, `Avg Tokens/Chunk`, `Recall@5`, `MRR`, and `NDCG@5`.
- **Sentence-Level Grounding & Hallucination Faithfulness Judge (`src/engines/faithfulnessEngine.ts`):** Evaluates each answer sentence against retrieved top-K chunk spans using stemmed lexical overlap + numeric claim verification + technical entity verification, tagging every sentence inline inside the Q&A stream as `SUPPORTED (XX%)`, `PARTIAL (XX%)`, or `UNSUPPORTED / HALLUCINATION RISK` with a clickable **Evidence Span Inspector** and Passage Reader jump.
- **Pure-TS PDF Extraction, 4-Way A/B Matrix, Chunk Minimap & Optional BYOK Streaming:** Zero-dependency `FlateDecode` PDF parser, side-by-side 4-way retrieval comparator, proportional chunk minimap, and ephemeral session-RAM-only Gemini/OpenAI streaming connector.
- **Lean Code-Split Bundle (`< 100 kB` Initial Entry JS):** `React.lazy` for `KnowledgeGraphView`, `ChunkingEvalLab`, `StrategyComparatorPanel`, `EvalSuitePanel`, `ByokDrawer`, and `CustomDocModal`, plus Vite `manualChunks` (`react-vendor`, `rag-core-engines`, `corpus-data`, `i18n-locales`, `pdf-parser-engine`) keeping the main entry JS at **`82.25 kB` (`18.80 kB` gzip)**.

### 2. Python 3.12 FastAPI Production Backend (`backend/vectradoc_api/`)
| Endpoint | Method | Description |
| --- | :---: | --- |
| `/health` | `GET` | Service status (`v3.0.0`), active document/chunk counts, index latency, and all 10 loaded engines. |
| `/api/v1/documents` | `GET` | Lists corpus documents with word counts, chunk counts, and detected PII entity counts. |
| `/api/v1/documents/ingest` | `POST` | Ingests custom documents (`IngestRequest`), optional pre-index PII redaction, and rebuilds live index (`201 Created`). |
| `/api/v1/query` | `POST` | Executes Hybrid BM25 + Vector Cosine + RRF + Reranker retrieval, MMR synthesis, verbatim citation offsets, Luhn PII scrubbing, prompt injection blocking, and faithfulness auditing. |
| `/api/v1/eval/run` | `POST` | Runs the 12-query word-based IR benchmark (`Precision@3`, `Recall@5`, `MRR`, `NDCG@5`). |
| `/api/v1/security/scan-pii` | `POST` | Scans arbitrary text for 7 PII classes (Luhn cards, VN CCCD, US SSN, VN/US phones, emails, API keys) + bilingual prompt injections. |
| **`/api/v1/rag/chunk-eval`** | `POST` | **v3.0:** Evaluates custom char-budget `chunk_size` (`160–720`) & `overlap` (`0–140`) against the 12 golden queries returning `Recall@5`, `MRR`, `NDCG@5`, signed baseline deltas, and overlap ribbons. |
| **`/api/v1/rag/faithfulness`** | `POST` | **v3.0:** Sentence-level claim grounding & hallucination risk judge tagging sentences `SUPPORTED`, `PARTIAL`, or `UNSUPPORTED / HALLUCINATION RISK` with verbatim evidence spans. |
| **`/api/v1/rag/knowledge-graph`** | `GET` | **v3.0:** Multi-document entity-document knowledge graph payload with co-occurrence edges, category/cross-doc filters, and chunk excerpts. |

### 3. Architecture Docs & Contract Specifications (`docs/`)
- **OpenAPI 3.1 Specification:** [docs/openapi.yaml](docs/openapi.yaml) (exported directly from FastAPI `app.openapi()` covering all 9 v3.0 routes).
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
npm test            # 128 Vitest unit tests across 11 engine suites
npm run build       # Strict TypeScript + code-split production bundle
npm run dev         # http://localhost:5173

# 2. Backend (Python 3.12 + FastAPI)
pip install -r backend/requirements.txt
python -m pytest backend/tests
uvicorn vectradoc_api.main:app --app-dir backend --reload --port 8000
```

---

## Verified Test, Bundle & IR Benchmark Summary

### 4-Gate Verification Matrix
| Gate | Runner | Coverage | Result |
| --- | --- | --- | :---: |
| Gate 1 — Frontend Unit | `npm test` (Vitest) | 11 suites: Chunking, Hybrid BM25/RRF, Citation Synthesis, PII/Injection, IR Eval, Pure-TS PDF, 4-Way Comparator, BYOK SSE, **Knowledge Graph**, **Chunking Eval Lab**, **Faithfulness Judge** | **128 / 128 PASS** |
| Gate 2 — Production Build | `npm run build` (`tsc -b && vite build`) | Strict TypeScript + `React.lazy` & `manualChunks` (`index` = **`82.25 kB`**, `KnowledgeGraphView` = `27.23 kB`, `ChunkingEvalLab` = `22.00 kB`) | **0 Errors · `<100 kB` Entry** |
| Gate 3 — Backend API | `python -m pytest backend/tests` | All 9 FastAPI v3.0 routes, char-budget chunk-eval deltas, 3-tier faithfulness judge, knowledge graph bridges, Vietnamese diacritics, Luhn PII, injection firewall, OpenAPI 3.1 | **37 / 37 PASS** |
| Gate 4 — Headless E2E | Playwright (`1440x900` & `390x844`) | Live Q&A, 3-tier Faithfulness badges + Evidence Span jump, Knowledge Graph node click filtering excerpts, Chunking Lab live slider & Recall@5 recalc, Strict CSP | **0 Errors · 0px Overflow** |

### Live Chunking Parameter Tradeoff Benchmark (`POST /api/v1/rag/chunk-eval`, 12 Golden Queries)
| Chunking Strategy & Budget | Total Chunks | Avg Tokens/Chunk | Recall@5 | MRR | NDCG@5 |
| --- | :---: | :---: | :---: | :---: | :---: |
| Fixed Window (`200 chars / 40 overlap`) | 93 | 41.9 | 91.7% | 94.4% | 69.0% |
| Fixed Window (`440 chars / 60 overlap`) | 41 | 88.8 | 100.0% | 95.8% | 87.9% |
| Sentence-Aware Semantic (`200 chars / 40 overlap`) | 111 | 35.2 | 97.2% | 91.7% | 70.5% |
| Sentence-Aware Semantic (`440 chars / 60 overlap`) | 54 | 66.3 | 97.2% | 100.0% | 82.9% |
| **Sentence-Aware Semantic (`680 chars / 100 overlap`)** | **34** | **101.6** | **100.0%** | **100.0%** | **91.1%** |

---

## Security & Engineering Standards
- Strict `Content-Security-Policy` & `Referrer-Policy` headers in `index.html` and `nginx.conf` (zero `unsafe-eval`, zero `dangerouslySetInnerHTML`, zero `innerHTML`, zero UI emojis, zero custom cursors).
- Zero-persistence BYOK session memory isolation (`x-goog-api-key` / `Authorization: Bearer`, never stored in `localStorage`).
- CSV formula injection neutralization (`=`, `+`, `-`, `@`, `\t`, `\r`) with UTF-8 BOM (`\uFEFF`) export hygiene.
- Bilingual **EN / VI** warm editorial workspace with light/dark theme parity and A4 print audit stylesheet.
