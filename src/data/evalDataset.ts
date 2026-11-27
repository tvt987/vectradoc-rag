import type { EvalQueryCase } from '../types/rag';

export const EVAL_DATASET_12: EvalQueryCase[] = [
  // Con Cung 700-Store RFC (3 queries)
  {
    id: 'EQ-01',
    query: 'How does Con Cung prevent voucher double-spending using Redis Lua and SQL Server ROWVERSION?',
    expectedDocId: 'doc-concung-rfc',
    expectedDocCode: 'RFC-2026-014',
    category: 'architecture',
    expectedKeywordGroups: [
      ['redis', 'lua', 'nx px 15000'],
      ['rowversion', 'optimistic concurrency'],
      ['409', 'conflict', 'double-spending'],
    ],
    description: 'Two-tier concurrency defense preventing double-spending across 700+ stores.',
  },
  {
    id: 'EQ-02',
    query: 'What was the p99 latency and heap memory improvement after migrating from EF Core to .NET 8 and Dapper?',
    expectedDocId: 'doc-concung-rfc',
    expectedDocCode: 'RFC-2026-014',
    category: 'architecture',
    expectedKeywordGroups: [
      ['800ms', '45ms', 'p99'],
      ['dapper', 'ef core'],
      ['85 percent', '125mb', '18mb'],
    ],
    description: 'Quantified latency and RAM reduction from Dapper migration.',
  },
  {
    id: 'EQ-03',
    query: 'What are the availability SLO, RPO, and RTO targets for the 700-store POS platform?',
    expectedDocId: 'doc-concung-rfc',
    expectedDocCode: 'RFC-2026-014',
    category: 'architecture',
    expectedKeywordGroups: [
      ['99.95', 'slo'],
      ['rpo', '5 seconds'],
      ['rto', '60 seconds'],
    ],
    description: 'Observability SLO and disaster recovery targets.',
  },

  // Vietnam Decree 13 PDPD (3 queries)
  {
    id: 'EQ-04',
    query: 'What is the data breach notification deadline and which authority receives Form 03 under Vietnam Decree 13?',
    expectedDocId: 'doc-vn-decree13',
    expectedDocCode: 'PDPD-VN-13',
    category: 'compliance',
    expectedKeywordGroups: [
      ['72 hours', 'article 23'],
      ['a05', 'ministry of public security', 'cuc a05'],
      ['form 03', 'breach'],
    ],
    description: '72-hour breach reporting to MPS Department A05.',
  },
  {
    id: 'EQ-05',
    query: 'Does silence or a pre-ticked checkbox count as valid personal data consent under Article 11?',
    expectedDocId: 'doc-vn-decree13',
    expectedDocCode: 'PDPD-VN-13',
    category: 'compliance',
    expectedKeywordGroups: [
      ['article 11', 'consent'],
      ['silence', 'pre-ticked'],
      ['voluntary', 'verifiable', 'withdraw'],
    ],
    description: 'Strict affirmative consent requirement under Decree 13 Article 11.',
  },
  {
    id: 'EQ-06',
    query: 'Thời hạn nộp hồ sơ đánh giá tác động DPIA và chuyển dữ liệu xuyên biên giới ra nước ngoài cho Cục A05 là bao nhiêu ngày?',
    expectedDocId: 'doc-vn-decree13',
    expectedDocCode: 'PDPD-VN-13',
    category: 'compliance',
    expectedKeywordGroups: [
      ['60 days', 'dpia'],
      ['cross-border', 'tia', 'article 25'],
      ['a05', 'article 24'],
    ],
    description: 'Bilingual Vietnamese query testing diacritic-aware cross-lingual retrieval for DPIA/TIA 60-day filing.',
  },

  // SOC 2 Type II Security & AI Governance (3 queries)
  {
    id: 'EQ-07',
    query: 'What encryption algorithm, AWS KMS key rotation schedule, and WORM audit log retention are required by SOC 2 policy?',
    expectedDocId: 'doc-soc2-security',
    expectedDocCode: 'SEC-POL-4.2',
    category: 'security',
    expectedKeywordGroups: [
      ['aes-256-gcm', 'tls 1.3'],
      ['90 days', 'kms', 'cmk'],
      ['365 days', 'worm', 'siem'],
    ],
    description: 'Cryptographic standards and immutable 365-day audit retention.',
  },
  {
    id: 'EQ-08',
    query: 'What are the SEV-1 incident containment SLA and Critical CVSS 9.0 vulnerability patching deadlines?',
    expectedDocId: 'doc-soc2-security',
    expectedDocCode: 'SEC-POL-4.2',
    category: 'security',
    expectedKeywordGroups: [
      ['15 minutes', 'sev-1', 'containment'],
      ['cvss 9.0', '24 hours'],
      ['5 business days', 'postmortem', '1 hour'],
    ],
    description: 'Incident containment SLA and critical CVE patch window.',
  },
  {
    id: 'EQ-09',
    query: 'What four AI governance controls protect RAG pipelines against data leakage and prompt injection?',
    expectedDocId: 'doc-soc2-security',
    expectedDocCode: 'SEC-POL-4.2',
    category: 'security',
    expectedKeywordGroups: [
      ['zero training retention', 'zdr'],
      ['pii redaction', 'luhn'],
      ['prompt injection firewall', 'citation faithfulness'],
    ],
    description: 'Mandatory RAG & LLM security guardrails under SOC 2 AI Governance.',
  },

  // VectraCloud Q4 FY2025 10-K Financial Report (3 queries)
  {
    id: 'EQ-10',
    query: 'What were VectraCloud FY2025 ARR, Q4 GAAP revenue, and Net Dollar Retention rate?',
    expectedDocId: 'doc-q4-saas-10k',
    expectedDocCode: '10K-FY25-Q4',
    category: 'finance',
    expectedKeywordGroups: [
      ['148.6', '34.2'],
      ['39.4', 'gaap'],
      ['124 percent', 'net dollar retention', 'ndr'],
    ],
    description: 'Core SaaS topline financial metrics from Form 10-K.',
  },
  {
    id: 'EQ-11',
    query: 'What drove Q4 non-GAAP gross margin expansion to 81.4 percent and what was the Rule of 40 score?',
    expectedDocId: 'doc-q4-saas-10k',
    expectedDocCode: '10K-FY25-Q4',
    category: 'finance',
    expectedKeywordGroups: [
      ['81.4', '260 basis points'],
      ['quantization', 'prompt caching', 'pre-filtering'],
      ['48.2', 'rule of 40', '14.0'],
    ],
    description: 'AI infrastructure unit economics and Rule of 40 calculation.',
  },
  {
    id: 'EQ-12',
    query: 'How much cash liquidity, long-term debt, and R&D investment did VectraCloud report at year-end?',
    expectedDocId: 'doc-q4-saas-10k',
    expectedDocCode: '10K-FY25-Q4',
    category: 'finance',
    expectedKeywordGroups: [
      ['112.5', 'cash'],
      ['zero long-term debt', 'debt'],
      ['31.8', '21.4', 'r&d'],
    ],
    description: 'Balance sheet strength and R&D allocation.',
  },
];
