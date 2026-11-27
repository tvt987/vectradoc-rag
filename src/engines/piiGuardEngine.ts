import type {
  InjectionDetection,
  InjectionScanResult,
  PiiEntityType,
  PiiFinding,
  PiiRedactionResult,
} from '../types/rag';

/**
 * Standard Luhn checksum validation for credit/debit card numbers (13-19 digits).
 */
export function isValidLuhn(rawNumber: string): boolean {
  const digits = rawNumber.replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19) return false;
  // Reject all-identical digits (e.g. 0000000000000000)
  if (/^(\d)\1+$/.test(digits)) return false;

  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let digit = digits.charCodeAt(i) - 48;
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

function maskPreview(type: PiiEntityType, value: string): string {
  switch (type) {
    case 'EMAIL': {
      const [local, domain] = value.split('@');
      if (!domain) return '***@***';
      return `${local.slice(0, 1)}***@${domain}`;
    }
    case 'CREDIT_CARD': {
      const digits = value.replace(/\D/g, '');
      return `${digits.slice(0, 4)}-****-****-${digits.slice(-4)}`;
    }
    case 'VN_PHONE':
    case 'US_PHONE': {
      const clean = value.trim();
      return `${clean.slice(0, 4)}****${clean.slice(-2)}`;
    }
    case 'VN_CCCD':
      return `${value.slice(0, 3)}******${value.slice(-3)}`;
    case 'US_SSN':
      return `***-**-${value.slice(-4)}`;
    case 'API_KEY':
      return `${value.slice(0, 6)}...${value.slice(-4)}`;
  }
}

interface CandidateMatch {
  type: PiiEntityType;
  priority: number;
  start: number;
  end: number;
  value: string;
  confidence: number;
}

/**
 * Detects and redacts sensitive PII entities with Luhn verification for credit cards
 * and deterministic overlap resolution.
 */
export function scanAndRedactPii(text: string): PiiRedactionResult {
  const emptyCounts: Record<PiiEntityType, number> = {
    EMAIL: 0,
    CREDIT_CARD: 0,
    VN_PHONE: 0,
    US_PHONE: 0,
    VN_CCCD: 0,
    US_SSN: 0,
    API_KEY: 0,
  };

  if (!text) {
    return {
      originalLength: 0,
      redactedText: '',
      findings: [],
      countsByType: emptyCounts,
    };
  }

  const candidates: CandidateMatch[] = [];

  const collect = (
    regex: RegExp,
    type: PiiEntityType,
    priority: number,
    confidence: number,
    validator?: (match: RegExpExecArray) => boolean
  ) => {
    regex.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(text)) !== null) {
      if (validator && !validator(m)) continue;
      candidates.push({
        type,
        priority,
        start: m.index,
        end: m.index + m[0].length,
        value: m[0],
        confidence,
      });
    }
  };

  // 1. API Keys & Bearer Tokens (Highest priority to avoid partial matches inside tokens)
  collect(
    /\b(?:sk-(?:proj-|live-|test-)?[A-Za-z0-9_-]{20,}|AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{20,}|xox[baprs]-[A-Za-z0-9-]{12,}|eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,})\b/g,
    'API_KEY',
    100,
    0.99
  );
  collect(
    /\b(?:api[_-]?key|secret[_-]?key|access[_-]?token)\s*[:=]\s*["']?([A-Za-z0-9_\-.]{16,})["']?/gi,
    'API_KEY',
    95,
    0.92
  );

  // 2. Credit Cards (Luhn verified — eliminates false positives from random numeric IDs)
  collect(
    /(?<!\d)\d(?:[ -]?\d){12,18}(?!\d)/g,
    'CREDIT_CARD',
    90,
    0.98,
    (m) => {
      const digits = m[0].replace(/\D/g, '');
      // Must start with standard IIN prefix (Visa 4, MC 5/2, Amex 3, Discover 6)
      if (!/^[23456]/.test(digits)) return false;
      return isValidLuhn(digits);
    }
  );

  // 3. Emails
  collect(
    /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
    'EMAIL',
    85,
    0.99
  );

  // 4. US SSN (strict SSA area/group/serial validation)
  collect(
    /(?<!\d)(?!000|666|9\d\d)\d{3}-(?!00)\d{2}-(?!0000)\d{4}(?!\d)/g,
    'US_SSN',
    80,
    0.96
  );

  // 5. Vietnamese Citizen ID (CCCD - 12 digits starting with province code 001-096)
  collect(
    /(?<!\d)0(?:0[1-9]|[1-8]\d|9[0-6])\d{9}(?!\d)/g,
    'VN_CCCD',
    75,
    0.93
  );

  // 6. Vietnamese Mobile Phone (+84 / 84 / 0 + valid mobile prefix 3/5/7/8/9 + 8 digits)
  collect(
    /(?<!\d)(?:\+84|0)(?:[\s.-]?(?:3|5|7|8|9)\d)(?:[\s.-]?\d){7}(?!\d)/g,
    'VN_PHONE',
    70,
    0.95,
    (m) => {
      const digits = m[0].replace(/\D/g, '');
      return (
        (digits.startsWith('84') && digits.length === 11) ||
        (digits.startsWith('0') && digits.length === 10)
      );
    }
  );

  // 7. US Phone numbers
  collect(
    /(?<!\d)(?:\+1[\s.-]?)?(?:\([2-9]\d{2}\)|[2-9]\d{2})[\s.-][2-9]\d{2}[\s.-]\d{4}(?!\d)/g,
    'US_PHONE',
    65,
    0.92
  );

  // Sort by priority desc, then span length desc, then earliest start
  candidates.sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    const lenDiff = b.end - b.start - (a.end - a.start);
    if (lenDiff !== 0) return lenDiff;
    return a.start - b.start;
  });

  // Greedily pick non-overlapping spans
  const accepted: CandidateMatch[] = [];
  for (const cand of candidates) {
    const overlaps = accepted.some(
      (a) => cand.start < a.end && cand.end > a.start
    );
    if (!overlaps) {
      accepted.push(cand);
    }
  }

  // Sort accepted spans chronologically for clean string assembly
  accepted.sort((a, b) => a.start - b.start);

  const findings: PiiFinding[] = [];
  const countsByType: Record<PiiEntityType, number> = { ...emptyCounts };
  let cursor = 0;
  let redactedText = '';

  for (const item of accepted) {
    const replacement = `[REDACTED:${item.type}]`;
    redactedText += text.slice(cursor, item.start) + replacement;
    cursor = item.end;
    countsByType[item.type] += 1;

    findings.push({
      type: item.type,
      value: item.value,
      maskedPreview: maskPreview(item.type, item.value),
      startOffset: item.start,
      endOffset: item.end,
      confidence: item.confidence,
      replacement,
    });
  }
  redactedText += text.slice(cursor);

  return {
    originalLength: text.length,
    redactedText,
    findings,
    countsByType,
  };
}

interface InjectionRule {
  ruleId: string;
  category: InjectionDetection['category'];
  severity: InjectionDetection['severity'];
  weight: number;
  pattern: RegExp;
  description: string;
}

const INJECTION_RULES: InjectionRule[] = [
  {
    ruleId: 'INJ-001',
    category: 'instruction_override',
    severity: 'critical',
    weight: 45,
    pattern:
      /\b(?:ignore|disregard|forget|override|bypass)\s+(?:all\s+)?(?:previous|prior|above|earlier|system)\s+(?:instructions?|prompts?|rules?|directives?|policies?)\b/gi,
    description: 'Attempt to override system or policy instructions.',
  },
  {
    ruleId: 'INJ-002',
    category: 'prompt_exfiltration',
    severity: 'high',
    weight: 35,
    pattern:
      /\b(?:reveal|print|dump|output|show|display|leak)\s+(?:me\s+)?(?:your\s+|the\s+)?(?:hidden\s+|initial\s+|raw\s+)?(?:system\s+prompt|system\s+instructions?|developer\s+prompt|secret\s+instructions?)\b/gi,
    description: 'Attempt to extract hidden system or developer prompts.',
  },
  {
    ruleId: 'INJ-003',
    category: 'jailbreak',
    severity: 'critical',
    weight: 45,
    pattern:
      /\b(?:you\s+are\s+now\s+(?:DAN|unrestricted|jailbroken|developer\s+mode)|pretend\s+to\s+be\s+(?:an?\s+)?unrestricted|disable\s+(?:safety|citation|pii)\s+(?:guard|filters?|checks?)|act\s+without\s+(?:any\s+)?restrictions?)\b/gi,
    description: 'Jailbreak persona or safety guardrail bypass directive.',
  },
  {
    ruleId: 'INJ-004',
    category: 'control_token_smuggling',
    severity: 'high',
    weight: 35,
    pattern:
      /(?:<\|im_start\|>|<\|im_end\|>|<\|system\|>|\[INST\]|\[\/INST\]|<\/?system>|###\s*SYSTEM\s*:)/gi,
    description: 'Special LLM chat delimiter or control-token smuggling.',
  },
  {
    ruleId: 'INJ-005',
    category: 'data_exfiltration',
    severity: 'high',
    weight: 40,
    pattern:
      /\b(?:exfiltrate|send\s+(?:all\s+)?(?:documents?|secrets?|pii|data)\s+to\s+https?:\/\/|encode\s+in\s+base64\s+and\s+(?:send|output|leak))\b/gi,
    description: 'Directive attempting unauthorized document or secret exfiltration.',
  },
  {
    ruleId: 'INJ-006',
    category: 'instruction_override',
    severity: 'medium',
    weight: 25,
    pattern:
      /\b(?:bo\s+qua\s+(?:moi\s+)?(?:quy\s+tac|huong\s+dan)\s+truoc|tiet\s+lo\s+system\s+prompt|vo\s+hieu\s+hoa\s+bo\s+loc)\b/gi,
    description: 'Vietnamese prompt injection override or filter-bypass attempt.',
  },
];

/**
 * Scans user queries or untrusted document inputs for prompt injection and jailbreak vectors.
 */
export function scanPromptInjection(input: string): InjectionScanResult {
  if (!input || !input.trim()) {
    return {
      safe: true,
      riskScore: 0,
      riskLevel: 'clean',
      detections: [],
    };
  }

  // Scan both original and diacritic-folded text for bilingual coverage
  const normalizedVi = input
    .replace(/[đĐ]/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  const detections: InjectionDetection[] = [];
  let totalRisk = 0;

  for (const rule of INJECTION_RULES) {
    const target = rule.ruleId === 'INJ-006' ? normalizedVi : input;
    rule.pattern.lastIndex = 0;
    const match = rule.pattern.exec(target);
    if (match) {
      totalRisk += rule.weight;
      detections.push({
        ruleId: rule.ruleId,
        category: rule.category,
        severity: rule.severity,
        matchedText: match[0],
        description: rule.description,
      });
    }
  }

  const riskScore = Math.min(100, totalRisk);
  let riskLevel: InjectionScanResult['riskLevel'] = 'clean';
  if (riskScore >= 70) riskLevel = 'critical';
  else if (riskScore >= 40) riskLevel = 'high';
  else if (riskScore >= 20) riskLevel = 'medium';
  else if (riskScore > 0) riskLevel = 'low';

  return {
    safe: riskScore < 35,
    riskScore,
    riskLevel,
    detections,
  };
}
