import { describe, expect, it } from 'vitest';
import overviewDoc from '../../../docs/01-project-overview.md?raw';
import userGuideDoc from '../../../docs/02-user-guide.md?raw';
import techArchitectureDoc from '../../../docs/03-tech-architecture.md?raw';
import engineeringSkillsDoc from '../../../docs/04-engineering-skills.md?raw';
import { PROJECT_DOCS } from '../ProjectDocsDrawer';

const RAW_DOCS = [
  { name: '01-project-overview.md', content: overviewDoc },
  { name: '02-user-guide.md', content: userGuideDoc },
  { name: '03-tech-architecture.md', content: techArchitectureDoc },
  { name: '04-engineering-skills.md', content: engineeringSkillsDoc },
] as const;

// Forbidden UI emojis (U+1F300..U+1FAFF) and dingbats (U+2600..U+27BF)
const FORBIDDEN_EMOJI_OR_DINGBAT = /[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u;
// Forbidden raw HTML / XSS injection patterns
const FORBIDDEN_RAW_HTML = /<\s*(?:script|iframe|object|embed|style|img|svg|div|span|a)\b|javascript:|on(?:error|load|click)\s*=/i;

describe('VectraDoc AI 4-File Engineering Documentation Dossier', () => {
  it('exposes exactly 4 standalone docs mapped to tabs 0..3 with raw parity', () => {
    expect(PROJECT_DOCS).toHaveLength(4);
    PROJECT_DOCS.forEach((entry, idx) => {
      expect(entry.index).toBe(idx);
      expect(entry.content).toBe(RAW_DOCS[idx].content);
      expect(entry.filename).toBe(`docs/${RAW_DOCS[idx].name}`);
    });
  });

  it('loads all 4 standalone markdown docs non-empty with proper H1 and H2 hierarchy', () => {
    for (const doc of RAW_DOCS) {
      const normalized = doc.content.replace(/^\uFEFF/, '').trim();
      expect(normalized.length, `${doc.name} should be rich and substantial`).toBeGreaterThan(2000);
      expect(normalized.startsWith('# '), `${doc.name} must start with an H1 heading`).toBe(true);
      const h2Matches = normalized.match(/^##\s+.+$/gm) ?? [];
      expect(h2Matches.length, `${doc.name} should have at least 4 H2 sections`).toBeGreaterThanOrEqual(4);
    }
  });

  it('contains zero forbidden UI emojis, zero dingbats, and zero raw HTML injection tags', () => {
    for (const doc of RAW_DOCS) {
      expect(
        FORBIDDEN_EMOJI_OR_DINGBAT.test(doc.content),
        `${doc.name} must contain zero UI emojis or dingbats`,
      ).toBe(false);
      expect(
        FORBIDDEN_RAW_HTML.test(doc.content),
        `${doc.name} must contain zero raw HTML or XSS injection vectors`,
      ).toBe(false);
    }
  });

  it('covers 100% factual VectraDoc AI domain architecture, Living World phases, RRF & PII Guard', () => {
    // 01 Overview
    expect(overviewDoc).toContain('Deterministic Twin');
    expect(overviewDoc).toContain('RFC-2026-014');
    expect(overviewDoc).toContain('PDPD-VN-13');
    expect(overviewDoc).toContain('SEC-POL-4.2');
    expect(overviewDoc).toContain('10K-FY25-Q4');
    expect(overviewDoc).toContain('Knowledge Architect');

    // 02 User Guide
    expect(userGuideDoc).toContain('Knowledge Architect');
    expect(userGuideDoc).toContain('Query Embed');
    expect(userGuideDoc).toContain('HNSW Hop');
    expect(userGuideDoc).toContain('Rerank Cross');
    expect(userGuideDoc).toContain('Cited Answer');
    expect(userGuideDoc).toContain('BM25 / Dense Fusion');
    expect(userGuideDoc).toContain('PII Guard');
    expect(userGuideDoc).toContain('Inject Poison');

    // 03 Tech Architecture
    expect(techArchitectureDoc).toContain('React ^19.0.0');
    expect(techArchitectureDoc).toContain('Three.js ^0.187.0');
    expect(techArchitectureDoc).toContain('FastAPI');
    expect(techArchitectureDoc).toContain('Qdrant v1.13.4');
    expect(techArchitectureDoc).toContain('0 PointLights');
    expect(techArchitectureDoc).toContain('SwiftShader');
    expect(techArchitectureDoc).toContain('tvt:pause-bg-webgl');
    expect(techArchitectureDoc).toContain('Content Security Policy');

    // 04 Engineering Skills
    expect(engineeringSkillsDoc).toContain('Solution Architect');
    expect(engineeringSkillsDoc).toContain('Luhn');
    expect(engineeringSkillsDoc).toContain('Homoglyph');
    expect(engineeringSkillsDoc).toContain('InstancedMesh');
    expect(engineeringSkillsDoc).toContain('DisposableRegistry');
    expect(engineeringSkillsDoc).toContain('golden_vectors.json');
  });
});
