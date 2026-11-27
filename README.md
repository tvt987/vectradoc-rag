# VectraDoc AI — Enterprise Hybrid RAG & Citation Faithfulness Workspace

**Live Demo:** [https://tvt987.github.io/vectradoc-rag/](https://tvt987.github.io/vectradoc-rag/)  
**Author:** Truong Van Tinh ([github.com/tvt987](https://github.com/tvt987)) — Applied AI & Solution Architect

VectraDoc AI is a deterministic, zero-backend client-side **Enterprise Document Intelligence, Live Hybrid RAG, and Citation Faithfulness Workbench** built with React 19, TypeScript, Tailwind CSS v4, and Vite. Every retrieval score, character highlight offset, PII redaction, and IR evaluation metric runs live in milliseconds over both built-in enterprise corpora and user-uploaded files (`.txt`, `.md`, `.json`, `.csv`).

---

## Core Engineering Engines (`src/engines/`)

| Module | Real Deterministic Implementation |
| --- | --- |
| `chunkingEngine.ts` | Three production splitters (`Recursive Paragraph` with Markdown section awareness, `Fixed Word Window`, `Sentence Sliding Window`), configurable `80–400` word chunks and `0–80` word overlap, strictly preserving `doc.content.slice(startOffset, endOffset) === chunk.text`. |
| `hybridRetrievalEngine.ts` | Genuine **Okapi BM25** inverted index (`k1 = 1.5`, `b = 0.75`, positive smoothed IDF, English + Vietnamese diacritic-insensitive tokenization) fused with a **TF-IDF Word + Char N-Gram Cosine Vectorizer** via adjustable **Reciprocal Rank Fusion (`RRF`, `k = 60`, `α ∈ [0.0, 1.0]`)** and a **Cross-Encoder Precision Reranker** (query-term coverage, minimum-window proximity, exact phrase boost, and section heading alignment). |
| `citationSynthesisEngine.ts` | Extractive MMR multi-sentence grounded answer composer attaching verbatim `[1][2][3]` citation spans, deterministic **Faithfulness (`0–100%`)** & **Context Coverage** scoring, numeric entailment verification, and graceful abstention when corpus evidence is insufficient. |
| `piiGuardEngine.ts` | Multi-entity **PII Redaction & Prompt Injection Firewall** detecting Emails, Vietnamese & US Phones, **Luhn-verified** Credit Cards, Vietnamese 12-digit CCCD, US SSN, OpenAI/AWS/GitHub/JWT API keys, plus instruction-override, prompt-exfiltration, jailbreak, and control-token smuggling vectors. |
| `evalHarnessEngine.ts` | Live **12-Query IR Benchmark Suite** computing `Precision@3`, `Recall@5`, `MRR`, and corpus-level `NDCG@5` across the 4 built-in enterprise documents (*Con Cung 700-Store .NET 8/Redis RFC*, *Vietnam Decree 13/2023/ND-CP PDPD*, *SOC 2 Type II Cloud & AI Security Policy*, *FY2025 Q4 Form 10-K*) with UTF-8 BOM formula-safe CSV and JSON report export. |

---

## Quick Start & Verification

```bash
npm ci
npm test          # 72 Vitest unit tests across all 5 RAG & security engines
npm run build     # TypeScript strict check + Vite production bundle
npm run preview   # Serve production build locally
```

## Security & Standards
- Strict `Content-Security-Policy` & `Referrer-Policy` headers in `index.html` (zero `unsafe-eval`, zero `dangerouslySetInnerHTML`, zero `innerHTML`).
- CSV formula injection neutralization (`=`, `+`, `-`, `@`, `\t`, `\r`) with UTF-8 BOM (`\uFEFF`) export hygiene.
- Bilingual **EN / VI** interface with optional warm dark theme and A4 print stylesheet.
