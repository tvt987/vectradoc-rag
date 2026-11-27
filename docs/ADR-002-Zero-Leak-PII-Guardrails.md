# ADR-002: Zero-Leak Multi-Layer PII Redaction, Prompt Injection Firewall & Ephemeral BYOK Isolation

- **Status:** Accepted
- **Date:** 2026-11-27
- **Author:** Truong Van Tinh — Solution Architect & Applied AI Engineer
- **Applies To:** `src/engines/piiGuardEngine.ts`, `src/engines/byokLlmEngine.ts`, `backend/vectradoc_api/engines.py`, `index.html`, `nginx.conf`

---

## 1. Context & Threat Model

Enterprise RAG adoption in regulated industries (FinTech, APAC retail ERP, healthcare, legal compliance) frequently stalls at Security & Privacy review due to four concrete failure modes:

1. **PII Leakage into Vector Embeddings & LLM Prompts:** Raw customer emails, payment card numbers, Vietnamese 12-digit Citizen IDs (`CCCD`), US Social Security Numbers (`SSN`), and leaked API credentials (`sk-...`, `AKIA...`, `ghp_...`, JWTs) embedded into shared indexes or transmitted to external LLM endpoints violate **Vietnam Decree 13/2023/ND-CP** (Articles 2, 9, 23–25) and **AICPA SOC 2 Type II** (CC6.7 / C1).
2. **False-Positive Redaction Destroying Telemetry & Financial Figures:** Naive `\d{13,19}` regex rules falsely redact order IDs, timestamp epochs, and synthetic invoice numbers, degrading RAG faithfulness.
3. **Direct & Indirect Prompt Injection:** Adversarial user inputs or poisoned uploaded documents attempt instruction overrides (*"Ignore all previous instructions"*), system prompt extraction, jailbreak personas, LLM control-token smuggling (`<|system|>`, `[INST]`), or Vietnamese policy bypasses.
4. **BYOK Credential Exposure & XSS Exfiltration:** Optional Bring-Your-Own-Key (BYOK) connectors risk leaking enterprise Gemini/OpenAI keys if persisted to `localStorage`, transmitted in URL query strings, or exposed under permissive Content Security Policies.

---

## 2. Decision

VectraDoc AI Enterprise v2.0 implements a **Defense-in-Depth Zero-Leak Security Architecture** across both the frontend and FastAPI backend:

### Control 1: Priority-Ordered Multi-Entity PII Scanner with Luhn Checksum Verification
- Detects 7 enterprise entity classes with deterministic overlap resolution (highest priority & longest span wins):
  1. `API_KEY` (Priority 100): OpenAI `sk-`, AWS `AKIA`, GitHub `gh[pousr]_`, Slack `xox*`, JWTs, and `api_key=` assignments.
  2. `CREDIT_CARD` (Priority 90): Standard IIN prefix (`2/3/4/5/6`) **strictly gated by the Luhn mod-10 checksum** (`isValidLuhn` / `is_valid_luhn`), eliminating false positives on arbitrary 16-digit tracking IDs.
  3. `EMAIL` (Priority 85)
  4. `US_SSN` (Priority 80): Excludes invalid SSA area/group/serial ranges (`000`, `666`, `9xx`).
  5. `VN_CCCD` (Priority 75): 12-digit Vietnamese citizen IDs validated against valid province prefixes `001–096`.
  6. `VN_PHONE` (Priority 70) & `US_PHONE` (Priority 65).
- **Dual-Stage Enforcement:**
  - **Pre-Index Redaction (`redact_pii_pre_index`):** Scrubs sensitive entities *before* chunking and indexing while preserving exact offset parity with the passage reader.
  - **Pre-Answer / Pre-Egress Redaction (`enable_pii_guard`):** Scrubs sensitive entities both from deterministic extractive quotes AND before retrieved context blocks are dispatched to any optional BYOK LLM provider — and re-scans LLM responses upon completion.

### Control 2: Bilingual Prompt Injection Firewall (`INJ-001` – `INJ-006`)
- Every query passes deterministic rule-weighted risk scoring (`0–100`) covering:
  - `INJ-001` Instruction Override (critical, +45)
  - `INJ-002` Prompt Exfiltration (high, +35)
  - `INJ-003` Jailbreak & Guardrail Disablement (critical, +45)
  - `INJ-004` Control-Token Smuggling (`<|im_start|>`, `<|system|>`, `[INST]`, `### SYSTEM:`) (high, +35)
  - `INJ-005` Data Exfiltration (`https://` / base64 exfil directives) (high, +40)
  - `INJ-006` Vietnamese Diacritic-Folded Override (*"bỏ qua mọi quy tắc trước"*, *"tiết lộ system prompt"*) (medium, +35 in backend / +25 in frontend)
- Queries crossing the block threshold (`riskScore >= 35`) short-circuit prior to retrieval synthesis and return an auditable `injection_blocked: true` ledger entry.

### Control 3: Ephemeral BYOK Isolation & Strict CSP Hardening
- **Zero Persistence:** Optional Gemini/OpenAI keys live strictly inside ephemeral React component state (`useState`). They are NEVER written to `localStorage`, `sessionStorage`, `IndexedDB`, or cookies, and disappear immediately upon page reload or `Clear Key`.
- **Header-Only Auth Transport:** Gemini calls pass the key via the `x-goog-api-key` HTTP header (never `?key=` URL parameters, preventing browser history or proxy access-log leaks). OpenAI calls use `Authorization: Bearer`.
- **Strict Content Security Policy (`index.html` & `nginx.conf`):**
  - `default-src 'self'; script-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self';`
  - `connect-src 'self' https://generativelanguage.googleapis.com https://api.openai.com;`
  - Zero `unsafe-eval`, zero `dangerouslySetInnerHTML`, zero `innerHTML`.
- **Deterministic Post-Stream Faithfulness Gate:** Even when BYOK Live LLM Streaming is enabled, the completed output is parsed into citation-linked claims and verified through `auditClaimsAgainstSources` to flag any fabricated numbers (`$999.9M`) or unsupported sentences.

### Control 4: Export Hygiene
- All CSV benchmark exports prepend a UTF-8 BOM (`\uFEFF`) and neutralize spreadsheet formula injection prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`).

---

## 3. Compliance Alignment Matrix

| Regulation / Standard | Requirement | VectraDoc AI Control |
| --- | --- | --- |
| Vietnam Decree 13/2023/ND-CP Art. 2 & 25 | Classify & protect CCCD, phones, financial records before cross-border LLM egress | Pre-Index & Pre-Egress PII Redaction (`VN_CCCD`, `VN_PHONE`, Luhn `CREDIT_CARD`) |
| Vietnam Decree 13/2023/ND-CP Art. 9 | DSAR / erasure compliance within 72 hours | Modular per-document index rebuild & removal API |
| SOC 2 Type II CC6.7 / C1 | Prevent unauthorized data leakage & maintain audit trail | Strict CSP, zero-persistence BYOK, deterministic claim & PII ledgers |
| OWASP Top 10 for LLM (LLM01 & LLM06) | Mitigate Prompt Injection & Sensitive Information Disclosure | Bilingual Injection Firewall + Luhn/Regex DLP + Faithfulness Abstention Gate |

---

## 4. Consequences & Future Evolution

- **Positive:** Enterprise security reviewers can validate live PII redaction, Luhn checksum rejection, and prompt injection blocking directly in both the browser Security Sandbox and `POST /api/v1/security/scan-pii`.
- **Limitation & Roadmap:** Regex + Luhn covers structured identifiers with near-zero latency (<1ms) and deterministic explainability, whereas unstructured person names or physical street addresses require NER models (e.g., Microsoft Presidio / PhoBERT NER) as an optional second-stage async backend detector in future releases.
