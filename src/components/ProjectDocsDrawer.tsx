import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import overviewDoc from '../../docs/01-project-overview.md?raw';
import userGuideDoc from '../../docs/02-user-guide.md?raw';
import techArchitectureDoc from '../../docs/03-tech-architecture.md?raw';
import engineeringSkillsDoc from '../../docs/04-engineering-skills.md?raw';
import type { Locale } from '../types/rag';

export interface ProjectDocEntry {
  readonly id: string;
  readonly index: number;
  readonly filename: string;
  readonly tabLabelVi: string;
  readonly tabLabelEn: string;
  readonly shortSubEn: string;
  readonly content: string;
}

export const PROJECT_DOCS: readonly ProjectDocEntry[] = [
  {
    id: 'overview',
    index: 0,
    filename: 'docs/01-project-overview.md',
    tabLabelVi: '01 Tổng Quan',
    tabLabelEn: '01 Overview',
    shortSubEn: 'Overview',
    content: overviewDoc,
  },
  {
    id: 'user-guide',
    index: 1,
    filename: 'docs/02-user-guide.md',
    tabLabelVi: '02 Hướng Dẫn',
    tabLabelEn: '02 User Guide',
    shortSubEn: 'User Guide',
    content: userGuideDoc,
  },
  {
    id: 'tech-architecture',
    index: 2,
    filename: 'docs/03-tech-architecture.md',
    tabLabelVi: '03 Công Nghệ',
    tabLabelEn: '03 Tech & Arch',
    shortSubEn: 'Tech Stack',
    content: techArchitectureDoc,
  },
  {
    id: 'engineering-skills',
    index: 3,
    filename: 'docs/04-engineering-skills.md',
    tabLabelVi: '04 Kỹ Năng',
    tabLabelEn: '04 Eng Skills',
    shortSubEn: 'Skills',
    content: engineeringSkillsDoc,
  },
] as const;

type MarkdownBlock =
  | { type: 'heading'; level: 1 | 2 | 3 | 4; text: string; id: string }
  | { type: 'paragraph'; text: string }
  | { type: 'blockquote'; lines: string[] }
  | { type: 'code'; lang: string; code: string }
  | { type: 'hr' }
  | { type: 'ul'; items: Array<{ text: string; indent: number }> }
  | { type: 'ol'; items: Array<{ num: string; text: string }> }
  | { type: 'table'; headers: string[]; alignments: Array<'left' | 'center' | 'right'>; rows: string[][] };

interface TocHeading {
  id: string;
  level: 2 | 3;
  text: string;
}

function slugifyHeading(raw: string, seen: Map<string, number>): string {
  const base = raw
    .replace(/[đĐ]/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'section';
  const count = seen.get(base) ?? 0;
  seen.set(base, count + 1);
  return count === 0 ? `doc-sec-${base}` : `doc-sec-${base}-${count}`;
}

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|')) return false;
  const cells = splitTableRow(trimmed);
  return cells.length >= 2 && cells.every((cell) => /^:?-{3,}:?$/.test(cell));
}

function parseTableAlignments(line: string): Array<'left' | 'center' | 'right'> {
  return splitTableRow(line).map((cell) => {
    const starts = cell.startsWith(':');
    const ends = cell.endsWith(':');
    if (starts && ends) return 'center';
    if (ends) return 'right';
    return 'left';
  });
}

function parseMarkdown(rawMarkdown: string): { blocks: MarkdownBlock[]; toc: TocHeading[] } {
  const clean = rawMarkdown.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const lines = clean.split('\n');
  const blocks: MarkdownBlock[] = [];
  const toc: TocHeading[] = [];
  const seenSlugs = new Map<string, number>();

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code block
    const fenceMatch = /^```([A-Za-z0-9_-]*)\s*$/.exec(trimmed);
    if (fenceMatch) {
      const lang = fenceMatch[1] || 'text';
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !/^```\s*$/.test(lines[i].trim())) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      blocks.push({ type: 'code', lang, code: codeLines.join('\n') });
      continue;
    }

    // Horizontal rule
    if (/^(?:---+|\*\*\*+|___+)$/.test(trimmed)) {
      blocks.push({ type: 'hr' });
      i++;
      continue;
    }

    // Headings
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3 | 4;
      const text = headingMatch[2].trim();
      const id = slugifyHeading(text, seenSlugs);
      blocks.push({ type: 'heading', level, text, id });
      if (level === 2 || level === 3) {
        const cleanTocText = text.replace(/`/g, '').replace(/\*\*/g, '');
        toc.push({ id, level, text: cleanTocText });
      }
      i++;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      blocks.push({ type: 'blockquote', lines: quoteLines });
      continue;
    }

    // Pipe Table
    if (trimmed.includes('|') && i + 1 < lines.length && isTableSeparatorLine(lines[i + 1])) {
      const headers = splitTableRow(lines[i]);
      const alignments = parseTableAlignments(lines[i + 1]);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim() !== '') {
        rows.push(splitTableRow(lines[i]));
        i++;
      }
      blocks.push({ type: 'table', headers, alignments, rows });
      continue;
    }

    // Unordered list
    if (/^\s*[-*]\s+/.test(line)) {
      const items: Array<{ text: string; indent: number }> = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        const m = /^(\s*)[-*]\s+(.+)$/.exec(lines[i]);
        if (m) {
          items.push({ indent: Math.min(2, Math.floor(m[1].length / 2)), text: m[2].trim() });
        }
        i++;
      }
      blocks.push({ type: 'ul', items });
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: Array<{ num: string; text: string }> = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        const m = /^\s*(\d+)\.\s+(.+)$/.exec(lines[i]);
        if (m) {
          items.push({ num: m[1], text: m[2].trim() });
        }
        i++;
      }
      blocks.push({ type: 'ol', items });
      continue;
    }

    // Paragraph (coalesce contiguous plain lines)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^```/.test(lines[i].trim()) &&
      !/^#{1,4}\s+/.test(lines[i].trim()) &&
      !/^>/.test(lines[i].trim()) &&
      !/^(?:---+|\*\*\*+|___+)$/.test(lines[i].trim()) &&
      !/^\s*[-*]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i]) &&
      !(lines[i].trim().includes('|') && i + 1 < lines.length && isTableSeparatorLine(lines[i + 1]))
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    if (paraLines.length > 0) {
      blocks.push({ type: 'paragraph', text: paraLines.join(' ') });
    }
  }

  return { blocks, toc };
}

function isSafeHref(url: string): boolean {
  return /^https?:\/\//i.test(url.trim());
}

/**
 * Pure React JSX inline Markdown renderer (ZERO dangerouslySetInnerHTML / innerHTML).
 * Handles: `inline code`, **bold**, *italic*, and safe https:// links.
 */
function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const tokenRegex = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*\n]+\*|\[[^\]]+\]\([^)]+\))/g;
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let partIdx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-${partIdx++}`;

    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={key}
          className="font-mono-code text-[0.86em] px-1.5 py-0.5 rounded border"
          style={{
            backgroundColor: 'var(--bg-subtle)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--ink-primary)',
          }}
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      const inner = token.slice(2, -2);
      nodes.push(
        <strong key={key} className="font-semibold" style={{ color: 'var(--ink-primary)' }}>
          {renderInline(inner, `${key}-b`)}
        </strong>,
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      const inner = token.slice(1, -1);
      nodes.push(
        <em key={key} className="italic">
          {renderInline(inner, `${key}-i`)}
        </em>,
      );
    } else if (token.startsWith('[')) {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (linkMatch && isSafeHref(linkMatch[2])) {
        nodes.push(
          <a
            key={key}
            href={linkMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-2 font-medium"
            style={{ color: 'var(--accent-burgundy)' }}
          >
            {linkMatch[1]}
          </a>,
        );
      } else {
        nodes.push(token);
      }
    } else {
      nodes.push(token);
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

export interface ProjectDocsDrawerProps {
  locale?: Locale;
  initialOpen?: boolean;
  hideLauncher?: boolean;
  onRequestClose?: () => void;
}

export const ProjectDocsDrawer: React.FC<ProjectDocsDrawerProps> = ({
  locale = 'en',
  initialOpen = false,
  hideLauncher = false,
  onRequestClose,
}) => {
  const [isOpen, setIsOpen] = useState(initialOpen);
  const [activeTabIndex, setActiveTabIndex] = useState(0);
  const [copied, setCopied] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const wasOpenRef = useRef(false);

  const handleClose = useCallback(() => {
    setIsOpen(false);
    onRequestClose?.();
  }, [onRequestClose]);

  const activeDoc = PROJECT_DOCS[activeTabIndex] ?? PROJECT_DOCS[0];
  const parsed = useMemo(() => parseMarkdown(activeDoc.content), [activeDoc.content]);

  // Pause background Three.js WebGL2 loop while reading (0% GPU!) & restore cleanly on close/unmount
  useEffect(() => {
    if (isOpen || wasOpenRef.current) {
      window.dispatchEvent(
        new CustomEvent('tvt:pause-bg-webgl', { detail: { paused: isOpen } }),
      );
    }
    wasOpenRef.current = isOpen;
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (wasOpenRef.current) {
        window.dispatchEvent(
          new CustomEvent('tvt:pause-bg-webgl', { detail: { paused: false } }),
        );
      }
    };
  }, []);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        handleClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, handleClose]);

  // Reset scroll to top on tab switch
  useEffect(() => {
    if (isOpen && scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
    setCopied(false);
  }, [activeTabIndex, isOpen]);

  const handleCopyMarkdown = useCallback(async () => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(activeDoc.content);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
        return;
      }
    } catch {
      // Fallback below
    }
    const ta = document.createElement('textarea');
    ta.value = activeDoc.content;
    ta.setAttribute('readonly', 'true');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } finally {
      document.body.removeChild(ta);
    }
  }, [activeDoc.content]);

  const handleJumpToSection = useCallback((sectionId: string) => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const target = container.querySelector<HTMLElement>(`#${CSS.escape(sectionId)}`);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  const vi = locale === 'vi';

  const modalContent =
    isOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="no-print fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 md:p-6"
            style={{ backgroundColor: 'rgba(10, 8, 7, 0.72)' }}
            onClick={(e) => {
              if (e.target === e.currentTarget) handleClose();
            }}
          >
            <div
              data-testid="project-docs-drawer"
              role="dialog"
              aria-modal="true"
              aria-label={
                vi
                  ? 'Hồ Sơ Tài Liệu Kỹ Thuật VectraDoc AI'
                  : 'VectraDoc AI Engineering Documentation Reader'
              }
              className="flex flex-col w-full max-w-5xl h-[92vh] sm:h-[88vh] max-h-[840px] rounded-xl border shadow-2xl overflow-hidden"
              style={{
                backgroundColor: 'var(--bg-sheet)',
                borderColor: 'var(--border-strong)',
                color: 'var(--ink-primary)',
              }}
            >
              {/* Modal Top Bar */}
              <div
                className="shrink-0 px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2"
                style={{
                  backgroundColor: 'var(--bg-sidebar)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-7 h-7 rounded-md border flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: 'var(--accent-burgundy-soft)',
                      borderColor: 'var(--accent-burgundy-border)',
                      color: 'var(--accent-burgundy)',
                    }}
                  >
                    <svg viewBox="0 0 20 20" fill="none" className="w-4 h-4" aria-hidden="true">
                      <path
                        d="M10 5C8.5 3.9 6.2 3.5 3.25 4V15.5C6.2 15 8.5 15.4 10 16.5M10 5C11.5 3.9 13.8 3.5 16.75 4V15.5C13.8 15 11.5 15.4 10 16.5M10 5V16.5"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                  <div className="min-w-0">
                    <h2 className="font-editorial text-sm sm:text-base font-semibold leading-tight truncate">
                      {vi
                        ? 'Hồ Sơ Kỹ Thuật — VectraDoc AI v5.0'
                        : 'Engineering Dossier — VectraDoc AI v5.0'}
                    </h2>
                    <div className="flex items-center gap-2 text-[10.5px] font-mono-code">
                      <span style={{ color: 'var(--accent-burgundy)' }}>{activeDoc.filename}</span>
                      <span className="hidden sm:inline" style={{ color: 'var(--ink-muted)' }}>
                        | WebGL Paused (0% GPU)
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    data-testid="project-docs-copy-btn"
                    onClick={() => {
                      void handleCopyMarkdown();
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border font-mono-code text-[11px] font-medium cursor-pointer transition-colors"
                    style={{
                      backgroundColor: copied ? 'var(--accent-forest-soft)' : 'var(--bg-sheet)',
                      borderColor: copied ? 'var(--accent-forest-border)' : 'var(--border-strong)',
                      color: copied ? 'var(--accent-forest)' : 'var(--ink-primary)',
                    }}
                  >
                    <svg viewBox="0 0 20 20" fill="none" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
                      {copied ? (
                        <path
                          d="M5 10.5L8.5 14L15 6.5"
                          stroke="currentColor"
                          strokeWidth="1.7"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      ) : (
                        <>
                          <rect x="7" y="6.5" width="9" height="10.5" rx="1.4" stroke="currentColor" strokeWidth="1.4" />
                          <path
                            d="M13 6.5V4.4C13 3.63 12.37 3 11.6 3H5.4C4.63 3 4 3.63 4 4.4V12.6C4 13.37 4.63 14 5.4 14H7"
                            stroke="currentColor"
                            strokeWidth="1.4"
                            strokeLinecap="round"
                          />
                        </>
                      )}
                    </svg>
                    <span>{copied ? (vi ? 'Đã chép' : 'Copied') : vi ? 'Chép Markdown' : 'Copy Markdown'}</span>
                  </button>

                  <button
                    type="button"
                    data-testid="project-docs-close-btn"
                    onClick={handleClose}
                    aria-label={vi ? 'Đóng tài liệu' : 'Close documentation drawer'}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border font-mono-code text-[11px] font-semibold cursor-pointer transition-colors"
                    style={{
                      backgroundColor: 'var(--bg-sheet)',
                      borderColor: 'var(--border-strong)',
                      color: 'var(--ink-primary)',
                    }}
                  >
                    <span>ESC</span>
                    <svg viewBox="0 0 20 20" fill="none" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
                      <path
                        d="M5.5 5.5L14.5 14.5M14.5 5.5L5.5 14.5"
                        stroke="currentColor"
                        strokeWidth="1.7"
                        strokeLinecap="round"
                      />
                    </svg>
                  </button>
                </div>
              </div>

              {/* 4-File Document Tabs Strip */}
              <div
                role="tablist"
                aria-label={vi ? 'Danh mục tài liệu dự án' : 'Project documentation tabs'}
                className="shrink-0 px-3 sm:px-4 py-2 border-b grid grid-cols-2 sm:grid-cols-4 gap-1.5"
                style={{
                  backgroundColor: 'var(--bg-paper)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                {PROJECT_DOCS.map((doc) => {
                  const selected = doc.index === activeTabIndex;
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      data-testid={`project-docs-tab-${doc.index}`}
                      onClick={() => setActiveTabIndex(doc.index)}
                      className="flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg border text-left transition-colors cursor-pointer min-w-0"
                      style={{
                        backgroundColor: selected ? 'var(--accent-burgundy)' : 'var(--bg-sheet)',
                        borderColor: selected ? 'var(--accent-burgundy)' : 'var(--border-hairline)',
                        color: selected ? '#FFFFFF' : 'var(--ink-primary)',
                      }}
                    >
                      <span className="text-xs font-semibold truncate">
                        {doc.tabLabelVi}
                      </span>
                      <span
                        className="hidden md:inline font-mono-code text-[9.5px] shrink-0"
                        style={{
                          color: selected ? 'rgba(255, 255, 255, 0.84)' : 'var(--ink-muted)',
                        }}
                      >
                        {doc.shortSubEn}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Body: Left Quick-Jump TOC + Right Pure-JSX Markdown Viewport */}
              <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
                {/* Desktop Quick Section Jump Rail */}
                <aside
                  aria-label={vi ? 'Mục lục nhanh' : 'Quick section jump'}
                  className="hidden lg:flex flex-col w-60 shrink-0 border-r p-3 overflow-y-auto scroll-contain"
                  style={{
                    backgroundColor: 'var(--bg-sidebar)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  <div
                    className="font-mono-code text-[10px] font-semibold uppercase tracking-wider mb-2 px-1"
                    style={{ color: 'var(--ink-muted)' }}
                  >
                    {vi ? 'Điều hướng nhanh' : 'Quick Section Jump'}
                  </div>
                  <nav className="space-y-1">
                    {parsed.toc.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleJumpToSection(item.id)}
                        className="w-full text-left rounded-md px-2 py-1.5 text-[11.5px] leading-snug transition-colors cursor-pointer block"
                        style={{
                          paddingLeft: item.level === 3 ? '1rem' : '0.5rem',
                          color: item.level === 2 ? 'var(--ink-primary)' : 'var(--ink-secondary)',
                          fontWeight: item.level === 2 ? 600 : 400,
                        }}
                      >
                        {item.text}
                      </button>
                    ))}
                  </nav>
                </aside>

                {/* Mobile Compact Section Jump Pills */}
                {parsed.toc.length > 0 && (
                  <div
                    className="lg:hidden shrink-0 px-3 py-2 border-b flex items-center gap-1.5 overflow-x-auto"
                    style={{
                      backgroundColor: 'var(--bg-sidebar)',
                      borderColor: 'var(--border-hairline)',
                    }}
                  >
                    {parsed.toc
                      .filter((h) => h.level === 2)
                      .map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleJumpToSection(item.id)}
                          className="shrink-0 px-2 py-0.5 rounded border text-[10.5px] font-medium cursor-pointer whitespace-nowrap"
                          style={{
                            backgroundColor: 'var(--bg-sheet)',
                            borderColor: 'var(--border-hairline)',
                            color: 'var(--ink-secondary)',
                          }}
                        >
                          {item.text}
                        </button>
                      ))}
                  </div>
                )}

                {/* Pure React JSX Markdown Article Viewport */}
                <div
                  ref={scrollContainerRef}
                  data-testid="project-docs-content"
                  className="flex-1 min-w-0 overflow-y-auto scroll-contain px-4 sm:px-7 py-5 sm:py-6"
                  style={{ backgroundColor: 'var(--bg-sheet)' }}
                >
                  <article className="max-w-3xl mx-auto space-y-4 text-[13.5px] sm:text-sm leading-relaxed">
                    {parsed.blocks.map((block, idx) => {
                      const bKey = `${activeDoc.id}-b-${idx}`;
                      switch (block.type) {
                        case 'heading': {
                          if (block.level === 1) {
                            return (
                              <h1
                                key={bKey}
                                id={block.id}
                                className="font-editorial text-xl sm:text-2xl font-bold tracking-tight pb-2 border-b"
                                style={{
                                  color: 'var(--ink-primary)',
                                  borderColor: 'var(--border-strong)',
                                }}
                              >
                                {renderInline(block.text, bKey)}
                              </h1>
                            );
                          }
                          if (block.level === 2) {
                            return (
                              <h2
                                key={bKey}
                                id={block.id}
                                className="font-editorial text-base sm:text-lg font-bold pt-3 pb-1 border-b scroll-mt-4"
                                style={{
                                  color: 'var(--accent-burgundy)',
                                  borderColor: 'var(--border-hairline)',
                                }}
                              >
                                {renderInline(block.text, bKey)}
                              </h2>
                            );
                          }
                          if (block.level === 3) {
                            return (
                              <h3
                                key={bKey}
                                id={block.id}
                                className="text-sm sm:text-[15px] font-bold pt-2 scroll-mt-4"
                                style={{ color: 'var(--ink-primary)' }}
                              >
                                {renderInline(block.text, bKey)}
                              </h3>
                            );
                          }
                          return (
                            <h4
                              key={bKey}
                              id={block.id}
                              className="text-xs sm:text-sm font-semibold uppercase tracking-wide pt-1"
                              style={{ color: 'var(--ink-secondary)' }}
                            >
                              {renderInline(block.text, bKey)}
                            </h4>
                          );
                        }

                        case 'paragraph':
                          return (
                            <p key={bKey} style={{ color: 'var(--ink-secondary)' }}>
                              {renderInline(block.text, bKey)}
                            </p>
                          );

                        case 'blockquote':
                          return (
                            <blockquote
                              key={bKey}
                              className="rounded-r-lg border-l-4 px-3.5 py-2.5 space-y-1 text-xs sm:text-[13px]"
                              style={{
                                backgroundColor: 'var(--accent-burgundy-soft)',
                                borderColor: 'var(--accent-burgundy)',
                                color: 'var(--ink-primary)',
                              }}
                            >
                              {block.lines.map((line, qIdx) => (
                                <p key={`${bKey}-q-${qIdx}`}>{renderInline(line, `${bKey}-q-${qIdx}`)}</p>
                              ))}
                            </blockquote>
                          );

                        case 'hr':
                          return (
                            <hr
                              key={bKey}
                              className="my-4 border-t"
                              style={{ borderColor: 'var(--border-hairline)' }}
                            />
                          );

                        case 'code':
                          return (
                            <div
                              key={bKey}
                              className="rounded-lg border overflow-hidden"
                              style={{
                                backgroundColor: 'var(--bg-paper)',
                                borderColor: 'var(--border-strong)',
                              }}
                            >
                              <div
                                className="px-3 py-1 border-b flex items-center justify-between font-mono-code text-[10px] uppercase tracking-wider"
                                style={{
                                  backgroundColor: 'var(--bg-sidebar)',
                                  borderColor: 'var(--border-hairline)',
                                  color: 'var(--ink-muted)',
                                }}
                              >
                                <span>{block.lang}</span>
                              </div>
                              <pre className="p-3 overflow-x-auto font-mono-code text-[11.5px] leading-relaxed">
                                <code style={{ color: 'var(--ink-primary)' }}>{block.code}</code>
                              </pre>
                            </div>
                          );

                        case 'ul':
                          return (
                            <ul key={bKey} className="space-y-1.5 pl-1">
                              {block.items.map((item, uIdx) => (
                                <li
                                  key={`${bKey}-u-${uIdx}`}
                                  className="flex items-start gap-2"
                                  style={{
                                    paddingLeft: `${item.indent * 1.1}rem`,
                                    color: 'var(--ink-secondary)',
                                  }}
                                >
                                  <span
                                    className="mt-2 w-1.5 h-1.5 rounded-full shrink-0"
                                    style={{ backgroundColor: 'var(--accent-burgundy)' }}
                                    aria-hidden="true"
                                  />
                                  <span className="min-w-0">
                                    {renderInline(item.text, `${bKey}-u-${uIdx}`)}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          );

                        case 'ol':
                          return (
                            <ol key={bKey} className="space-y-1.5 pl-1">
                              {block.items.map((item, oIdx) => (
                                <li
                                  key={`${bKey}-o-${oIdx}`}
                                  className="flex items-start gap-2"
                                  style={{ color: 'var(--ink-secondary)' }}
                                >
                                  <span
                                    className="font-mono-code text-[11px] font-bold mt-0.5 px-1.5 py-0.5 rounded shrink-0"
                                    style={{
                                      backgroundColor: 'var(--bg-subtle)',
                                      color: 'var(--accent-burgundy)',
                                    }}
                                  >
                                    {item.num}.
                                  </span>
                                  <span className="min-w-0">
                                    {renderInline(item.text, `${bKey}-o-${oIdx}`)}
                                  </span>
                                </li>
                              ))}
                            </ol>
                          );

                        case 'table':
                          return (
                            <div
                              key={bKey}
                              className="overflow-x-auto rounded-lg border"
                              style={{ borderColor: 'var(--border-strong)' }}
                            >
                              <table className="w-full border-collapse text-xs sm:text-[12.5px]">
                                <thead>
                                  <tr
                                    style={{
                                      backgroundColor: 'var(--bg-sidebar)',
                                      borderBottom: '1px solid var(--border-strong)',
                                    }}
                                  >
                                    {block.headers.map((header, hIdx) => (
                                      <th
                                        key={`${bKey}-th-${hIdx}`}
                                        className="px-3 py-2 font-semibold whitespace-nowrap"
                                        style={{
                                          textAlign: block.alignments[hIdx] ?? 'left',
                                          color: 'var(--ink-primary)',
                                        }}
                                      >
                                        {renderInline(header, `${bKey}-th-${hIdx}`)}
                                      </th>
                                    ))}
                                  </tr>
                                </thead>
                                <tbody>
                                  {block.rows.map((row, rIdx) => (
                                    <tr
                                      key={`${bKey}-tr-${rIdx}`}
                                      style={{
                                        backgroundColor:
                                          rIdx % 2 === 1 ? 'var(--bg-paper)' : 'var(--bg-sheet)',
                                        borderTop: '1px solid var(--border-hairline)',
                                      }}
                                    >
                                      {row.map((cell, cIdx) => (
                                        <td
                                          key={`${bKey}-td-${rIdx}-${cIdx}`}
                                          className="px-3 py-2 align-top leading-snug"
                                          style={{
                                            textAlign: block.alignments[cIdx] ?? 'left',
                                            color: 'var(--ink-secondary)',
                                          }}
                                        >
                                          {renderInline(cell, `${bKey}-td-${rIdx}-${cIdx}`)}
                                        </td>
                                      ))}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          );
                      }
                    })}
                  </article>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      {!hideLauncher && (
        <button
          type="button"
          data-testid="project-docs-launcher"
          aria-haspopup="dialog"
          aria-expanded={isOpen}
          onClick={() => setIsOpen(true)}
          title={vi ? 'Mở Hồ Sơ Tài Liệu Kỹ Thuật (4 phần)' : 'Open Engineering Docs & Tech Dossier (4 files)'}
          className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-md border text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          style={{
            backgroundColor: isOpen ? 'var(--accent-burgundy)' : 'var(--accent-burgundy-soft)',
            borderColor: isOpen ? 'var(--accent-burgundy)' : 'var(--accent-burgundy-border)',
            color: isOpen ? '#FFFFFF' : 'var(--accent-burgundy)',
          }}
        >
          <svg viewBox="0 0 20 20" fill="none" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
            <path
              d="M10 5C8.5 3.9 6.2 3.5 3.25 4V15.5C6.2 15 8.5 15.4 10 16.5M10 5C11.5 3.9 13.8 3.5 16.75 4V15.5C13.8 15 11.5 15.4 10 16.5M10 5V16.5"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
          </svg>
          <span className="sm:hidden">{vi ? 'Tài Liệu' : 'Docs'}</span>
          <span className="hidden sm:inline">{vi ? 'Tài Liệu Dự Án' : 'Docs & Tech'}</span>
        </button>
      )}
      {modalContent}
    </>
  );
};

export default ProjectDocsDrawer;
