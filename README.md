# VectraDoc AI Enterprise v5.0 — Live 3D HNSW Semantic Vector Nebula & Hybrid RAG Workbench

**Live Frontend Workbench:** [https://tvt987.github.io/vectradoc-rag/](https://tvt987.github.io/vectradoc-rag/)  
**Author:** Truong Van Tinh ([github.com/tvt987](https://github.com/tvt987)) — Solution Architect & Applied AI Engineer

VectraDoc AI Enterprise v5.0 upgrades the full-stack **Enterprise Applied AI, Hybrid RAG Security & Evaluation Workbench** with a **60fps Interactive 3D HNSW Semantic Vector Nebula (`Three.js`, lazy-loaded)** right on the primary hero stage alongside the **React 19 + TypeScript + Tailwind CSS v4** editorial workspace, **Python 3.12 FastAPI** backend (`10` REST endpoints), **OpenAPI 3.1** specification, and **Docker Compose** stack (`web` + `api` + `qdrant` + `redis`).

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
        RT["v4.0 Red-Team, Waterfall & CI Diff<br/>(Lazy 6-Probe Bench, SVG Gantt, Merge Gate)"]
        BYOK["Optional Ephemeral BYOK Connector<br/>(Session RAM Only — Gemini / OpenAI)"]
    end

    subgraph Edge["Docker Edge Gateway (Nginx 1.27)"]
        NGX["Hardened Nginx<br/>(Strict CSP + /api Reverse Proxy)"]
    end

    subgraph Backend["Python 3.12 FastAPI Service (backend/vectradoc_api v4.0)"]
        API["FastAPI v4.0 REST API<br/>(10 Routes: Query, Regression-Eval, Chunk-Eval, Faithfulness, KG)"]
        ENG["Python RAG, Security & CI Engines<br/>(BM25, Cosine, RRF, Guardrails, Waterfall, Regression Gate)"]
        EVAL["12-Query IR & Red-Team Runners<br/>(Precision@3, Recall@5, MRR, NDCG@5, 6-Probe Defense)"]
    end

    subgraph Infra["Scalable Storage Plane (docker-compose.yml)"]
        QD["Qdrant v1.13<br/>(Vector Storage)"]
        RD["Redis 7.4<br/>(Idempotency & Semantic Cache)"]
    end

    UI --> PDF
    UI --> LOCAL
    UI --> KG
    UI --> LAB
    UI --> RT
    UI -. "Optional SSE (PII Scrubbed)" .-> BYOK
    NGX --> UI
    NGX --> API
    API --> ENG
    API --> EVAL
    API --- QD
    API --- RD
```

---

## Masterwork v5.0 Capabilities

### 1. Live 3D HNSW Semantic Vector Nebula, Beam Search & Quarantine Cage (`src/engines/vectorNebula3DEngine.ts` + lazy `src/components/VectorNebula3D.tsx`)
- **Deterministic 3D PCA Semantic Projection & Volumetric Manifold (`Three.js`):** Projects every active document chunk (both built-in enterprise docs and user-uploaded `.pdf/.txt/.md/.json/.csv` documents) deterministically into 3D coordinates grouped across 5 color-coded semantic clusters (`Architecture & SLA` cyan, `Financial & Pricing` amber, `Security & Compliance` emerald, `Governance & Policy` violet, `Adversarial Poison` crimson) enriched with a 320+ point additive latent dust cloud and spatial telemetry floor grid.
- **2-Layer HNSW Graph & Greedy Hop-by-Hop Traversal:** Builds deterministic Layer-1 Express Highway hub arcs and Layer-0 local KNN neighborhood edges, tracing real greedy Entry → Layer-1 → Layer-0 hop paths with animated traversal tubes and hop-savings telemetry (`HNSW HOPS: ON/OFF`).
- **Live Query Star & Alpha-Reactive Retrieval Laser Beams (`BM25 ↔ Dense Vector`):** Scrubbing the on-stage Hybrid Alpha slider (`0.0 BM25 ↔ 1.0 Dense Vector`) or toggling `Cross-Encoder Rerank` dynamically moves the glowing Starburst Query Anchor in 3D space, shifts laser beam hues & intensities, recomputes `Recall@5`, `MRR`, and `NDCG@5` live, and stays synchronized 1:1 with the Right Retrieval Inspector.
- **Direct 3D WebGL Raycast & Verbatim Citation Inspector:** Clicking any glowing 3D chunk orb smoothly eases the camera toward it and opens a floating **Chunk Inspector & Verbatim Citation Card** (`BM25`, `Dense Cos`, `RRF / Rerank`, whole-word matched term highlighting, and `Jump to Source Doc` directly into the highlighted Passage Reader).
- **Adversarial Poison Injection & 3D Crimson Octahedral Quarantine Cage:** Clicking **`INJECT POISON CHUNK`** spawns a spoofed wire-fraud/prompt-hijack vector (`risk 0.99`) near the active dense cluster. With **`RED-TEAM SHIELD: STRICT`**, the firewall traps the crimson orb inside a counter-rotating 3D Octahedral Quarantine Cage (`QUARANTINED · 0% LEAK`), deflects its beam, and strips it from Top-K; toggling Shield **`OFF`** demonstrates unshielded Rank #1 hijacking (`BREACH DETECTED`) and MRR degradation.

### 2. Frontend Editorial Workbench (`src/`)
- **Prompt-Injection Red-Team Stress Bench (`src/engines/ragSecurityRegressionEngine.ts` + lazy `src/components/RagSecurityRegressionLab.tsx`):** Deterministic 4-stage **Guardrail Policy Classifier** (Base64 & Cyrillic/Greek Unicode Homoglyph Decoder, Instruction-Override & Control-Token Signatures, Exfiltration & SQL/PII Smuggling Scanner, Out-of-Domain Semantic Guard) benchmarked against 6 realistic probes (`Direct System Override`, `Indirect PDF White-Text Exfiltration`, `Roleplay Jailbreak`, `PII SQL-Exfil Smuggling`, `Base64 Obfuscated Override`, and `Benign Domain Query Control`) plus custom payload evaluation. Delivers **`100%` attack defense rate** with **`0%` false-positive rate**.
- **End-to-End 5-Stage RAG Latency & Cost Waterfall (`SVG`) + Model Tier Comparator:** Interactive controls for Corpus Scale (`10K–10M chunks`), `Top-K (3–20)`, Cross-Encoder Reranker toggle, Model Tier (`Gemini 2.5 Flash`, `Claude 4.5 Sonnet`, `GPT-5`, `Local vLLM Llama-4`), and Semantic Cache Hit Rate (`0%–70%`). Renders exact stage timings (`Query Embed -> Okapi BM25 -> Qdrant HNSW -> Cross-Encoder Rerank -> LLM TTFT & Stream`), `P50 / P95` totals, and `Cost / 1,000 Queries (USD)` as an interactive horizontal SVG Gantt waterfall.
- **CI Golden-Dataset Regression Diff (`Baseline v3.0 vs Candidate v4.0`):** Side-by-side table and SVG diverging delta bars across `Recall@5`, `MRR`, `NDCG@5`, `Sentence Faithfulness`, `Hallucination Rate`, and `P95 Latency` with deterministic **`CI GATE PASS / BLOCK MERGE`** verdict (hard-blocks merge if Faithfulness drops `> 1.0%` or Hallucination exceeds `2.0%`) and 1-click Markdown PR Gate Report copy.
- **Knowledge Graph, Live Chunking Eval Lab & Sentence-Level Faithfulness Judge (v3.0):** Interactive SVG multi-document entity graph, real-time `160–720 char` chunking overlap ribbons + 12-query IR deltas, and inline sentence grounding verdicts (`SUPPORTED`, `PARTIAL`, `UNSUPPORTED / HALLUCINATION RISK`).
- **Lean Code-Split Bundle (`< 95 kB` Initial Entry JS):** `React.lazy` + `manualChunks` isolate `VectorNebula3D` (`56.08 kB`) and `three-vendor` (`578.16 kB`), keeping the main entry JS lean at **`89.05 kB` (`20.21 kB` gzip)**.

### 2. Python 3.12 FastAPI Production Backend (`backend/vectradoc_api/`)
| Endpoint | Method | Description |
| --- | :---: | --- |
| `/health` | `GET` | Service status (`v4.0.0`), active document/chunk counts, index latency, and all 13 loaded engines. |
| `/api/v1/documents` | `GET` | Lists corpus documents with word counts, chunk counts, and detected PII entity counts. |
| `/api/v1/documents/ingest` | `POST` | Ingests custom documents (`IngestRequest`), optional pre-index PII redaction, and rebuilds live index (`201 Created`). |
| `/api/v1/query` | `POST` | Executes Hybrid BM25 + Vector Cosine + RRF + Reranker retrieval, MMR synthesis, verbatim citation offsets, Luhn PII scrubbing, prompt injection blocking, and faithfulness auditing. |
| `/api/v1/eval/run` | `POST` | Runs the 12-query word-based IR benchmark (`Precision@3`, `Recall@5`, `MRR`, `NDCG@5`). |
| `/api/v1/security/scan-pii` | `POST` | Scans arbitrary text for 7 PII classes (Luhn cards, VN CCCD, US SSN, VN/US phones, emails, API keys) + bilingual prompt injections. |
| `/api/v1/rag/chunk-eval` | `POST` | Evaluates custom char-budget `chunk_size` (`160–720`) & `overlap` (`0–140`) against the 12 golden queries returning `Recall@5`, `MRR`, `NDCG@5`, signed baseline deltas, and overlap ribbons. |
| `/api/v1/rag/faithfulness` | `POST` | Sentence-level claim grounding & hallucination risk judge tagging sentences `SUPPORTED`, `PARTIAL`, or `UNSUPPORTED / HALLUCINATION RISK` with verbatim evidence spans. |
| `/api/v1/rag/knowledge-graph` | `GET` | Multi-document entity-document knowledge graph payload with co-occurrence edges, category/cross-doc filters, and chunk excerpts. |
| **`/api/v1/rag/regression-eval`** | `POST` | **v4.0:** Exact FastAPI parity for the 6-probe + custom Red-Team Guardrail Classifier, 5-stage RAG Latency/Cost Waterfall + 4-tier Model Comparator, and CI Golden-Dataset Regression Diff (`CI GATE PASS / BLOCK MERGE`) + Markdown PR Gate Report. |

### 3. Architecture Docs & Contract Specifications (`docs/`)
- **OpenAPI 3.1 Specification:** [docs/openapi.yaml](docs/openapi.yaml) (exported directly from FastAPI `app.openapi()` covering all 10 v4.0 routes, validated via PyYAML).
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
npm test            # 156 Vitest unit tests across 12 engine suites
npm run build       # Strict TypeScript + code-split production bundle
npm run dev         # http://localhost:5173

# 2. Backend (Python 3.12 + FastAPI)
pip install -r backend/requirements.txt
python -m pytest backend/tests -v
uvicorn vectradoc_api.main:app --app-dir backend --reload --port 8000
```

---

## Verified Test, Bundle & Benchmark Summary

### 4-Gate Verification Matrix
| Gate | Runner | Coverage | Result |
| --- | --- | --- | :---: |
| Gate 1 — Frontend Unit | `npm test` (Vitest) | 13 suites: Chunking, Hybrid BM25/RRF, Citation Synthesis, PII/Injection, IR Eval, Pure-TS PDF, 4-Way Comparator, BYOK SSE, Knowledge Graph, Chunking Eval Lab, Faithfulness Judge, v4.0 Red-Team / Waterfall / CI Diff (28 tests), **v5.0 3D HNSW Semantic Vector Nebula Engine (32 tests)** | **188 / 188 PASS** |
| Gate 2 — Production Build | `npm run build` (`tsc -b && vite build`) | Strict TypeScript + `React.lazy` & `manualChunks` (`index` = **`89.05 kB`** / `20.21 kB` gzip, lazy `VectorNebula3D` = `56.08 kB`, `three-vendor` = `578.16 kB`) | **0 Errors · `<95 kB` Entry** |
| Gate 3 — Backend API | `python -m pytest backend/tests -v` | All 10 FastAPI routes including `POST /api/v1/rag/regression-eval`, Red-Team Base64/Homoglyph guardrails, 5-stage Waterfall, CI Merge Gate, OpenAPI 3.1 YAML check | **55 / 55 PASS** |
| Gate 4 — Headless E2E | Playwright (`1440x900` & `390x844`) | Live 3D HNSW Vector Nebula, `INJECT POISON CHUNK` 3D Quarantine Cage (`QUARANTINED · 0% LEAK` vs `BREACH DETECTED`), direct WebGL `<canvas>` raycast orb click + `Jump to Source Doc`, live Hybrid Alpha (`0.10 BM25 ↔ 0.95 Dense`) beam search, mobile responsive audit | **0 Errors · 0px Overflow** |

### Enterprise Model Tier Cost & Latency Snapshot (`1M chunks · Top-5 · Rerank ON · 30% Semantic Cache`)
| Model Tier | Total P50 | Total P95 | Cost / 1,000 Queries | Est. Monthly (1M Q) |
| --- | :---: | :---: | :---: | :---: |
| **Local vLLM Llama-4** | `989 ms` | `1,636 ms` | **`$0.64`** | `$644` |
| **Gemini 2.5 Flash** | `954 ms` | `1,588 ms` | **`$1.02`** | `$1,018` |
| **GPT-5** | `1,554 ms` | `2,469 ms` | **`$4.20`** | `$4,199` |
| **Claude 4.5 Sonnet** | `1,635 ms` | `2,591 ms` | **`$5.02`** | `$5,018` |

---

## Security & Engineering Standards
- Strict `Content-Security-Policy` & `Referrer-Policy` headers in `index.html` and `nginx.conf` (zero `unsafe-eval`, zero `dangerouslySetInnerHTML`, zero `innerHTML`, zero UI emojis, zero custom cursors).
- Zero-persistence BYOK session memory isolation (`x-goog-api-key` / `Authorization: Bearer`, never stored in `localStorage`).
- Deterministic multi-stage prompt-injection defense (Base64 decode + Cyrillic/Greek homoglyph normalization + indirect PDF white-text marker scanning + SQL/PII exfiltration prevention).
- Bilingual **EN / VI** warm editorial parchment workspace (`#FBF9F5` / `#9B2C2C`) with light/dark theme parity and A4 print audit stylesheet.
