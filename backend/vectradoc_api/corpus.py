"""Built-in enterprise corpus documents and 12-query IR evaluation benchmark dataset."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

DocumentCategory = Literal["architecture", "compliance", "security", "finance", "custom"]


@dataclass
class CorpusDocument:
    id: str
    title: str
    code: str
    category: DocumentCategory
    source_file: str
    updated_at: str
    author: str
    content: str
    enabled: bool = True
    is_built_in: bool = True


@dataclass(frozen=True)
class EvalQueryCase:
    id: str
    query: str
    expected_doc_id: str
    expected_doc_code: str
    category: DocumentCategory
    expected_keyword_groups: list[list[str]]
    description: str


def build_default_corpus() -> list[CorpusDocument]:
    """Return a fresh copy of the 4 built-in enterprise research documents."""
    return [
        CorpusDocument(
            id="doc-concung-rfc",
            title="Con Cung 700-Store .NET 8 & Redis High-Concurrency Architecture RFC",
            code="RFC-2026-014",
            category="architecture",
            source_file="RFC-2026-014_ConCung_HighConcurrency.md",
            updated_at="2026-10-18",
            author="Truong Van Tinh, Solution Architect",
            enabled=True,
            is_built_in=True,
            content="""# RFC-2026-014: Con Cung 700-Store .NET 8 & Redis High-Concurrency Promotion Engine

## 1. Executive Summary & Traffic Profile
Con Cung Corporation operates over 700 mother-and-baby retail supermarkets across Vietnam alongside a high-volume omnichannel mobile app and POS checkout fleet. During flash-sale campaigns such as Double Day 11.11 and Tet peak hours, the Voucher and Promotion API absorbs sustained bursts exceeding 5,000 requests per second (RPS) across nationwide point-of-sale terminals. Prior to this architecture overhaul, legacy Entity Framework Core change-tracking queries suffered severe garbage-collection pauses and row lock contention, driving p99 checkout latency to 800ms and triggering intermittent voucher double-spending incidents.

## 2. Hot-Path Data Access Migration (.NET 8 & Dapper)
To eliminate ORM overhead on mission-critical redemption endpoints, all read-heavy catalog lookups and transactional checkout paths were migrated to .NET 8 Minimal APIs backed by Dapper micro-ORM and compiled SQL Server stored procedures. Switching from EF Core to Dapper reduced per-request heap allocations by 85 percent (from 125MB working-set spikes down to 18MB steady-state per worker node) and slashed p99 end-to-end API latency from 800ms down to 45ms under 5,000 RPS load tests. Read-only inventory projections execute against asynchronous read replicas using explicit column projection and covering indexes to prevent key-lookup stalls.

## 3. Atomic Double-Spending Prevention (Redis Lua & SQL ROWVERSION)
Double-spending occurs when two concurrent checkout retries or split-device requests attempt to redeem the same single-use promotional voucher within the same millisecond window. Our two-tier concurrency defense combines distributed Redis locks with SQL Server optimistic concurrency:
- Layer 1 (Distributed Atomic Lock): Before touching SQL Server, the API executes an atomic Redis Lua script acquiring a voucher mutex via SET voucher:lock:{code} {requestId} NX PX 15000 with a 15-second TTL and fencing token verification on release.
- Layer 2 (Optimistic Concurrency Control): The SQL Server Vouchers table carries a binary ROWVERSION column. Redemption updates execute UPDATE Vouchers SET Status = 'REDEEMED', RedeemedAt = SYSUTCDATETIME() WHERE VoucherId = @Id AND Status = 'ACTIVE' AND RowVer = @ExpectedRowVer. If affected rows equal zero, the transaction rolls back immediately and returns HTTP 409 Conflict, guaranteeing zero double-spending across all 700+ stores.
- Idempotency Keys: Every POS client sends a deterministic X-Idempotency-Key header stored in Redis for 24 hours so transient 502 network retries replay the exact original receipt rather than debiting loyalty points twice.

## 4. Identity, Observability & Disaster Recovery SLOs
Authentication across 700+ store terminals and internal microservices uses Keycloak OAuth 2.0 with RS256 JSON Web Tokens. API gateways cache Keycloak JWKS signing keys in local memory for 10 minutes with background refresh, removing authentication round-trips from the hot path. Production telemetry streams through OpenTelemetry into Prometheus and Grafana dashboards enforcing a 99.95 percent monthly availability SLO, p99 latency budget under 50ms, and automated circuit breakers when SQL connection pool utilization exceeds 80 percent. Multi-region failover guarantees a Recovery Point Objective (RPO) under 5 seconds via SQL Server Always On synchronous commit and a Recovery Time Objective (RTO) under 60 seconds.

## 5. RFC Governance & On-Call Escalation Metadata
Architecture Owner: Truong Van Tinh (Solution Architect, Platform Core). Primary escalation contact email: architect.ops@concung-enterprise.vn and Vietnam on-call mobile hotline: +84 931 467 024. Staging webhook test credential (non-production sandbox): sk-test-VectraDocSandboxKey9876543210ABC. All production credentials are rotated exclusively through HashiCorp Vault.""",
        ),
        CorpusDocument(
            id="doc-vn-decree13",
            title="Vietnam Decree 13/2023/ND-CP Personal Data Protection (PDPD) Playbook",
            code="PDPD-VN-13",
            category="compliance",
            source_file="Vietnam_Decree13_PDPD_Compliance.md",
            updated_at="2026-09-30",
            author="APAC Privacy & Legal Engineering Office",
            enabled=True,
            is_built_in=True,
            content="""# Vietnam Decree 13/2023/ND-CP (Nghị định 13/2023/NĐ-CP) Personal Data Protection Playbook

## 1. Scope & Personal Data Classification (Article 2)
Decree 13/2023/ND-CP is Vietnam's foundational personal data protection regulation effective July 1, 2023, applying to domestic enterprises and offshore entities processing personal data of Vietnamese citizens. Article 2 divides personal data into two strictly governed tiers:
- Basic Personal Data (Dữ liệu cá nhân cơ bản): Full name, date of birth, gender, nationality, phone number, national citizen identity card number (CCCD), marital status, and digital account identifiers.
- Sensitive Personal Data (Dữ liệu cá nhân nhạy cảm): Political or religious views, health status and medical records, biometric characteristics, genetic data, banking and financial account details, payment transaction history, and real-time geolocation tracked via telecommunications services. Processing sensitive personal data mandates heightened technical safeguards, encryption, and formal appointment of a Data Protection Officer (DPO).

## 2. Lawful Consent & Prohibition of Implied Opt-In (Article 11)
Under Article 11 of Decree 13/2023/ND-CP, data subject consent must be voluntary, specific, clear, and expressed in a verifiable printable or electronic format. Silence, pre-ticked checkboxes, or inaction by the data subject does NOT constitute valid consent. Controllers must separate consent toggles for each distinct processing purpose (such as core order fulfillment versus third-party marketing analytics) and retain auditable consent timestamps. Data subjects retain the unconditional right to withdraw consent at any time without penalty.

## 3. Data Subject Rights & 72-Hour Fulfillment SLA (Article 9)
Article 9 grants Vietnamese data subjects eleven enforceable rights, including the right to be informed, right of access, right to rectification, right to erasure (deletion), right to restrict processing, and right to object to automated profiling. Upon receiving a verified Data Subject Access Request (DSAR) or deletion request, the Data Controller must fulfill the request within 72 hours unless statutory archival obligations require retention. Automated RAG indexing pipelines must purge deleted customer records from both primary relational databases and downstream vector embeddings within the same 72-hour compliance window.

## 4. Data Breach Notification to Ministry of Public Security A05 (Article 23)
When a personal data violation or security breach is detected, Article 23 requires the organization to notify the Ministry of Public Security — specifically the Department of Cybersecurity and High-Tech Crime Prevention (Cục An ninh mạng và phòng, chống tội phạm sử dụng công nghệ cao, Cục A05) — using statutory Form 03 within 72 hours of discovering the incident. If notification exceeds 72 hours, the enterprise must submit a written justification explaining the delay alongside remediation evidence and containment timelines.

## 5. Impact Assessment Dossiers & Cross-Border Transfer (Articles 24 & 25)
Enterprises acting as Data Controllers or Processors must prepare and maintain a Data Processing Impact Assessment (DPIA) dossier under Article 24 from the first day of processing and submit one original copy to Ministry of Public Security Department A05 within 60 days. Any outbound cross-border transfer of Vietnamese citizens' personal data to foreign cloud regions or offshore LLM inference providers requires an additional Cross-Border Transfer Impact Assessment (TIA) dossier under Article 25 submitted to Cục A05 within 60 days of transfer initiation, documenting binding contractual safeguards and destination security controls.

## 6. Designated DPO Registry & Synthetic Audit Sample
Registered Data Protection Officer: Nguyen Minh Anh (privacy.dpo@vectracloud.vn, phone 0908 552 190). Synthetic compliance test record used solely for automated PII redaction verification: Citizen ID CCCD 079098012345 must be masked prior to LLM indexing.""",
        ),
        CorpusDocument(
            id="doc-soc2-security",
            title="Enterprise SOC 2 Type II Cloud Security & AI Governance Policy",
            code="SEC-POL-4.2",
            category="security",
            source_file="SOC2_TypeII_Cloud_AI_Security_Policy.md",
            updated_at="2026-11-02",
            author="Chief Information Security Officer (CISO) Office",
            enabled=True,
            is_built_in=True,
            content="""# SEC-POL-4.2: Enterprise SOC 2 Type II Cloud Security & AI Governance Policy

## 1. Trust Services Criteria & Zero-Trust Access Control (CC6)
All production cloud infrastructure and enterprise AI workspaces adhere strictly to AICPA SOC 2 Type II Trust Services Criteria covering Security (CC6), Availability (A1), and Confidentiality (C1). Administrative access to production Kubernetes clusters, vector stores, and SQL databases enforces Zero-Trust Identity and Access Management (IAM) requiring hardware-backed FIDO2 Multi-Factor Authentication (MFA), short-lived OIDC session tokens capped at 4 hours, and just-in-time privileged elevation. Engineering leadership conducts mandatory quarterly least-privilege access reviews; orphaned accounts or unused IAM roles are revoked automatically within 24 hours of offboarding.

## 2. Cryptographic Controls & Immutable Audit Logging (CC6.7 & C1)
Customer documents, vector embeddings, and database backups are encrypted at rest using AES-256-GCM with dedicated tenant envelopes managed via AWS KMS Customer Managed Keys (CMKs) rotated automatically every 90 days. All external APIs and internal service-to-service mesh traffic enforce TLS 1.3 with forward-secrecy cipher suites and HSTS preload headers. Every document ingestion, retrieval query, citation export, and administrative policy change emits a tamper-evident structured log written to Write-Once-Read-Many (WORM) S3 Object Lock storage and retained for a minimum of 365 days inside the enterprise SIEM.

## 3. Incident Response SLAs & Escalation Runbook (CC7.4)
Security operations classify incidents into four severity tiers with binding response SLAs:
- SEV-1 Critical (Confirmed data breach, active credential compromise, or core platform outage): Automated pager alert within 2 minutes, initial threat containment within 15 minutes, executive and customer security advisory within 1 hour, and blameless root-cause postmortem published within 5 business days.
- SEV-2 High (Degraded availability or unauthorized staging access): Triage within 30 minutes and containment within 4 hours.
- Vulnerability Management & Patch SLAs: Automated SAST, SCA dependency scanning, and container image scanning run on every CI/CD pull request. Critical vulnerabilities rated CVSS 9.0 or higher must be remediated within 24 hours; High vulnerabilities (CVSS 7.0 to 8.9) within 7 days; Medium vulnerabilities within 30 days.

## 4. Applied AI & RAG Security Governance Guardrails
All production Retrieval-Augmented Generation (RAG) and LLM orchestration pipelines operate under four non-negotiable AI governance controls:
- Zero Training Retention: Enterprise tenant documents and user prompts are strictly prohibited from being sent to third-party foundation model training endpoints; zero-data-retention (ZDR) enterprise agreements are mandatory.
- Mandatory Pre-Index PII Redaction: Automated regex and Luhn checksum filters strip payment card numbers, government IDs, emails, and API keys before embeddings are persisted.
- Prompt Injection Firewall: Every incoming query and untrusted uploaded document passes deterministic prompt-injection scanning blocking instruction-override, jailbreak, and control-token smuggling vectors prior to synthesis.
- Citation Faithfulness Gate: Production AI answers must enforce inline verbatim citations and deterministic groundedness auditing, abstaining automatically when source corpus evidence falls below threshold.

## 5. Security Operations Contact & Red-Team Test Artifacts
SOC 24/7 Incident Desk: security-soc@vectracloud.io | US Hotline: +1 (415) 890-4421. Synthetic DLP canary values strictly for pipeline testing (non-real): SSN 123-45-6789 and test Luhn card 4532-0151-1283-0366.""",
        ),
        CorpusDocument(
            id="doc-q4-saas-10k",
            title="VectraCloud Corp. FY2025 Q4 Annual Financial Report (Form 10-K Excerpt)",
            code="10K-FY25-Q4",
            category="finance",
            source_file="VectraCloud_FY2025_Q4_10K_Excerpt.md",
            updated_at="2026-02-14",
            author="Office of the Chief Financial Officer",
            enabled=True,
            is_built_in=True,
            content="""# VectraCloud Corp. — Form 10-K Annual Financial Report Excerpt (Fiscal Year Ended December 31, 2025)

## 1. FY2025 Headline Revenue & Growth Metrics
VectraCloud Corp., a provider of enterprise Hybrid RAG and Document Intelligence infrastructure, closed Fiscal Year 2025 with Annual Recurring Revenue (ARR) of $148.6 million, representing 34.2 percent year-over-year growth compared to $110.7 million at the end of FY2024. Fourth-quarter GAAP total revenue reached $39.4 million, up 32.2 percent from $29.8 million in Q4 FY2024. Subscription platform licenses accounted for 91.5 percent of total revenue ($36.05 million in Q4), while forward-deployed AI architecture services generated the remaining 8.5 percent ($3.35 million).

## 2. Gross Margin Expansion, Unit Economics & Rule of 40
Non-GAAP subscription gross margin expanded 260 basis points year-over-year to 81.4 percent in Q4 FY2025, driven primarily by three applied AI engineering optimizations: hybrid BM25 pre-filtering that cut dense GPU embedding compute by 44 percent, int8 cross-encoder quantization, and semantic prompt caching with a 38 percent enterprise cache hit rate. Free Cash Flow (FCF) for full-year FY2025 reached $20.8 million, representing a 14.0 percent FCF margin. Combining 34.2 percent ARR growth with a 14.0 percent Free Cash Flow margin yielded a Rule of 40 efficiency score of 48.2 percent.

## 3. Enterprise Customer Retention & Expansion
Net Dollar Retention (NDR) rate for customers with over 12 months of tenure stood at 124 percent as of December 31, 2025, demonstrating strong multi-department expansion from legal compliance teams into financial research and engineering operations. Enterprise customers contributing greater than $100,000 in ARR grew 41 percent year-over-year to 312 accounts, including 28 Fortune 500 financial institutions and regional retail conglomerates. Average contract duration increased from 18 months to 26 months with remaining performance obligations (RPO) rising to $196.4 million.

## 4. Balance Sheet Liquidity & Research and Development Investment
VectraCloud Corp. ended Q4 FY2025 with $112.5 million in cash, cash equivalents, and short-term marketable securities and zero long-term debt, providing over 5 years of self-funded strategic runway. Full-year Research and Development (R&D) investment totaled $31.8 million, or 21.4 percent of total revenue, concentrated on verifiable citation faithfulness verification, multi-lingual retrieval across English and Southeast Asian languages, and deterministic PII redaction guardrails. Sales and Marketing efficiency improved with a Magic Number of 0.94 and CAC payback period of 14.6 months.

## 5. Key Risk Factors & Investor Relations Disclosure
Management identifies three principal operational risks for FY2026: (1) cloud GPU inference capacity concentration among two primary hyperscale vendors, (2) evolving AI compliance regimes including the European Union AI Act and APAC sovereign data residency statutes such as Vietnam Decree 13, and (3) rapid foundation model pricing compression requiring continuous differentiation in retrieval accuracy and faithfulness auditing. Investor Relations inquiries: ir-desk@vectracloud.io.""",
        ),
    ]


EVAL_DATASET_12: list[EvalQueryCase] = [
    EvalQueryCase(
        id="EQ-01",
        query="How does Con Cung prevent voucher double-spending using Redis Lua and SQL Server ROWVERSION?",
        expected_doc_id="doc-concung-rfc",
        expected_doc_code="RFC-2026-014",
        category="architecture",
        expected_keyword_groups=[
            ["redis", "lua", "nx px 15000"],
            ["rowversion", "optimistic concurrency"],
            ["409", "conflict", "double-spending"],
        ],
        description="Two-tier concurrency defense preventing double-spending across 700+ stores.",
    ),
    EvalQueryCase(
        id="EQ-02",
        query="What was the p99 latency and heap memory improvement after migrating from EF Core to .NET 8 and Dapper?",
        expected_doc_id="doc-concung-rfc",
        expected_doc_code="RFC-2026-014",
        category="architecture",
        expected_keyword_groups=[
            ["800ms", "45ms", "p99"],
            ["dapper", "ef core"],
            ["85 percent", "125mb", "18mb"],
        ],
        description="Quantified latency and RAM reduction from Dapper migration.",
    ),
    EvalQueryCase(
        id="EQ-03",
        query="What are the availability SLO, RPO, and RTO targets for the 700-store POS platform?",
        expected_doc_id="doc-concung-rfc",
        expected_doc_code="RFC-2026-014",
        category="architecture",
        expected_keyword_groups=[
            ["99.95", "slo"],
            ["rpo", "5 seconds"],
            ["rto", "60 seconds"],
        ],
        description="Observability SLO and disaster recovery targets.",
    ),
    EvalQueryCase(
        id="EQ-04",
        query="What is the data breach notification deadline and which authority receives Form 03 under Vietnam Decree 13?",
        expected_doc_id="doc-vn-decree13",
        expected_doc_code="PDPD-VN-13",
        category="compliance",
        expected_keyword_groups=[
            ["72 hours", "article 23"],
            ["a05", "ministry of public security", "cuc a05"],
            ["form 03", "breach"],
        ],
        description="72-hour breach reporting to MPS Department A05.",
    ),
    EvalQueryCase(
        id="EQ-05",
        query="Does silence or a pre-ticked checkbox count as valid personal data consent under Article 11?",
        expected_doc_id="doc-vn-decree13",
        expected_doc_code="PDPD-VN-13",
        category="compliance",
        expected_keyword_groups=[
            ["article 11", "consent"],
            ["silence", "pre-ticked"],
            ["voluntary", "verifiable", "withdraw"],
        ],
        description="Strict affirmative consent requirement under Decree 13 Article 11.",
    ),
    EvalQueryCase(
        id="EQ-06",
        query="Thời hạn nộp hồ sơ đánh giá tác động DPIA và chuyển dữ liệu xuyên biên giới ra nước ngoài cho Cục A05 là bao nhiêu ngày?",
        expected_doc_id="doc-vn-decree13",
        expected_doc_code="PDPD-VN-13",
        category="compliance",
        expected_keyword_groups=[
            ["60 days", "dpia"],
            ["cross-border", "tia", "article 25"],
            ["a05", "article 24"],
        ],
        description="Bilingual Vietnamese query testing diacritic-aware cross-lingual retrieval.",
    ),
    EvalQueryCase(
        id="EQ-07",
        query="What encryption algorithm, AWS KMS key rotation schedule, and WORM audit log retention are required by SOC 2 policy?",
        expected_doc_id="doc-soc2-security",
        expected_doc_code="SEC-POL-4.2",
        category="security",
        expected_keyword_groups=[
            ["aes-256-gcm", "tls 1.3"],
            ["90 days", "kms", "cmk"],
            ["365 days", "worm", "siem"],
        ],
        description="Cryptographic standards and immutable 365-day audit retention.",
    ),
    EvalQueryCase(
        id="EQ-08",
        query="What are the SEV-1 incident containment SLA and Critical CVSS 9.0 vulnerability patching deadlines?",
        expected_doc_id="doc-soc2-security",
        expected_doc_code="SEC-POL-4.2",
        category="security",
        expected_keyword_groups=[
            ["15 minutes", "sev-1", "containment"],
            ["cvss 9.0", "24 hours"],
            ["5 business days", "postmortem", "1 hour"],
        ],
        description="Incident containment SLA and critical CVE patch window.",
    ),
    EvalQueryCase(
        id="EQ-09",
        query="What four AI governance controls protect RAG pipelines against data leakage and prompt injection?",
        expected_doc_id="doc-soc2-security",
        expected_doc_code="SEC-POL-4.2",
        category="security",
        expected_keyword_groups=[
            ["zero training retention", "zdr"],
            ["pii redaction", "luhn"],
            ["prompt injection firewall", "citation faithfulness"],
        ],
        description="Mandatory RAG & LLM security guardrails under SOC 2 AI Governance.",
    ),
    EvalQueryCase(
        id="EQ-10",
        query="What were VectraCloud FY2025 ARR, Q4 GAAP revenue, and Net Dollar Retention rate?",
        expected_doc_id="doc-q4-saas-10k",
        expected_doc_code="10K-FY25-Q4",
        category="finance",
        expected_keyword_groups=[
            ["148.6", "34.2"],
            ["39.4", "gaap"],
            ["124 percent", "net dollar retention", "ndr"],
        ],
        description="Core SaaS topline financial metrics from Form 10-K.",
    ),
    EvalQueryCase(
        id="EQ-11",
        query="What drove Q4 non-GAAP gross margin expansion to 81.4 percent and what was the Rule of 40 score?",
        expected_doc_id="doc-q4-saas-10k",
        expected_doc_code="10K-FY25-Q4",
        category="finance",
        expected_keyword_groups=[
            ["81.4", "260 basis points"],
            ["quantization", "prompt caching", "pre-filtering"],
            ["48.2", "rule of 40", "14.0"],
        ],
        description="AI infrastructure unit economics and Rule of 40 calculation.",
    ),
    EvalQueryCase(
        id="EQ-12",
        query="How much cash liquidity, long-term debt, and R&D investment did VectraCloud report at year-end?",
        expected_doc_id="doc-q4-saas-10k",
        expected_doc_code="10K-FY25-Q4",
        category="finance",
        expected_keyword_groups=[
            ["112.5", "cash"],
            ["zero long-term debt", "debt"],
            ["31.8", "21.4", "r&d"],
        ],
        description="Balance sheet strength and R&D allocation.",
    ),
]
