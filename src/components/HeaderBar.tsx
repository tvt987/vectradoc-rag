import React from 'react';
import type { Translations } from '../i18n/translations';
import type { Locale, ThemeMode } from '../types/rag';
import {
  BrandMarkIcon,
  MoonIcon,
  PrinterIcon,
  ShieldCheckIcon,
  SunIcon,
} from './Icons';

interface HeaderBarProps {
  t: Translations;
  locale: Locale;
  onLocaleChange: (next: Locale) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  activeDocCount: number;
  totalDocCount: number;
  chunkCount: number;
  indexLatencyMs: number;
  piiGuardActive: boolean;
  onPrint: () => void;
  shortcutsOpen: boolean;
  onToggleShortcuts: () => void;
  docsSlot?: React.ReactNode;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  t,
  locale,
  onLocaleChange,
  theme,
  onToggleTheme,
  activeDocCount,
  totalDocCount,
  chunkCount,
  indexLatencyMs,
  piiGuardActive,
  onPrint,
  shortcutsOpen,
  onToggleShortcuts,
  docsSlot,
}) => {
  return (
    <header
      className="no-print shrink-0 h-12 border-b px-3 sm:px-4 flex items-center justify-between gap-2 min-w-0"
      style={{
        backgroundColor: 'var(--bg-sheet)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      {/* Left: Compact Editorial Brand Mark (<= 52px masthead) */}
      <div className="flex items-center gap-2 min-w-0">
        <div
          className="w-7 h-7 rounded-md flex items-center justify-center shrink-0 border"
          style={{
            backgroundColor: 'var(--bg-paper)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--accent-burgundy)',
          }}
        >
          <BrandMarkIcon className="w-4 h-4" />
        </div>
        <div className="flex items-center gap-2 min-w-0">
          <h1 className="font-editorial text-base sm:text-lg font-semibold tracking-tight leading-none whitespace-nowrap">
            VectraDoc AI
          </h1>
          <span
            className="hidden md:inline-block font-mono-code text-[9.5px] font-semibold px-1.5 py-0.5 rounded border whitespace-nowrap"
            style={{
              backgroundColor: 'var(--accent-burgundy-soft)',
              borderColor: 'var(--accent-burgundy-border)',
              color: 'var(--accent-burgundy)',
            }}
          >
            DETERMINISTIC TWIN
          </span>
        </div>
      </div>

      {/* Center: Live Telemetry Strip (xl+) */}
      <div
        className="hidden xl:flex items-center gap-3 px-3 py-1 rounded-full border text-[11px] shrink-0"
        style={{
          backgroundColor: 'var(--bg-paper)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <span className="inline-flex items-center gap-1 whitespace-nowrap">
          <span style={{ color: 'var(--ink-muted)' }}>{t.docsActive}:</span>
          <strong className="font-mono-code">
            {activeDocCount}/{totalDocCount}
          </strong>
        </span>
        <span className="w-px h-3" style={{ backgroundColor: 'var(--border-strong)' }} />
        <span className="inline-flex items-center gap-1 whitespace-nowrap">
          <span style={{ color: 'var(--ink-muted)' }}>{t.chunksIndexed}:</span>
          <strong className="font-mono-code">{chunkCount}</strong>
        </span>
        <span className="w-px h-3" style={{ backgroundColor: 'var(--border-strong)' }} />
        <span className="inline-flex items-center gap-1 whitespace-nowrap">
          <span style={{ color: 'var(--ink-muted)' }}>{t.indexTime}:</span>
          <strong className="font-mono-code">{indexLatencyMs.toFixed(1)} ms</strong>
        </span>
        <span className="w-px h-3" style={{ backgroundColor: 'var(--border-strong)' }} />
        <span
          className="inline-flex items-center gap-1 font-medium whitespace-nowrap"
          style={{
            color: piiGuardActive ? 'var(--accent-forest)' : 'var(--ink-muted)',
          }}
        >
          <ShieldCheckIcon className="w-3.5 h-3.5 shrink-0" />
          <span>{piiGuardActive ? t.piiGuardOn : t.piiGuardOff}</span>
        </span>
      </div>

      {/* Right: Compact Controls (Docs, EN/VI, Theme, Shortcuts, A4 Print) */}
      <div className="flex items-center gap-1.5 shrink-0">
        {docsSlot}
        <div
          className="inline-flex rounded-md border p-0.5 text-[10.5px] font-mono-code font-semibold"
          style={{
            backgroundColor: 'var(--bg-sidebar)',
            borderColor: 'var(--border-hairline)',
          }}
          role="group"
          aria-label="Language toggle"
        >
          <button
            type="button"
            data-testid="locale-en-btn"
            onClick={() => onLocaleChange('en')}
            className="px-2 py-0.5 rounded transition-colors cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: locale === 'en' ? 'var(--accent-burgundy)' : 'transparent',
              color: locale === 'en' ? '#FFFFFF' : 'var(--ink-secondary)',
            }}
          >
            EN
          </button>
          <button
            type="button"
            data-testid="locale-vi-btn"
            onClick={() => onLocaleChange('vi')}
            className="px-2 py-0.5 rounded transition-colors cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: locale === 'vi' ? 'var(--accent-burgundy)' : 'transparent',
              color: locale === 'vi' ? '#FFFFFF' : 'var(--ink-secondary)',
            }}
          >
            VI
          </button>
        </div>

        <button
          type="button"
          data-testid="header-theme-toggle"
          onClick={onToggleTheme}
          title={theme === 'light' ? t.themeDark : t.themeLight}
          aria-label={theme === 'light' ? t.themeDark : t.themeLight}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap"
          style={{
            backgroundColor: 'var(--bg-paper)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--ink-primary)',
          }}
        >
          {theme === 'light' ? (
            <MoonIcon className="w-3.5 h-3.5 shrink-0" />
          ) : (
            <SunIcon className="w-3.5 h-3.5 shrink-0" />
          )}
          <span className="hidden sm:inline">
            {theme === 'light' ? t.themeDark : t.themeLight}
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleShortcuts}
          data-testid="shortcuts-toggle-btn"
          aria-expanded={shortcutsOpen}
          aria-label={locale === 'vi' ? 'Phím tắt' : 'Shortcuts'}
          className="hidden sm:inline-flex items-center justify-center w-7 h-7 rounded-md border font-mono-code text-xs font-semibold cursor-pointer"
          style={{
            backgroundColor: shortcutsOpen ? 'var(--accent-burgundy-soft)' : 'var(--bg-paper)',
            borderColor: shortcutsOpen ? 'var(--accent-burgundy-border)' : 'var(--border-hairline)',
            color: shortcutsOpen ? 'var(--accent-burgundy)' : 'var(--ink-primary)',
          }}
        >
          ?
        </button>

        <button
          type="button"
          onClick={onPrint}
          className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-medium cursor-pointer whitespace-nowrap"
          style={{
            backgroundColor: 'var(--bg-paper)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--ink-primary)',
          }}
        >
          <PrinterIcon className="w-3.5 h-3.5 shrink-0" />
          <span>{t.printAudit}</span>
        </button>
      </div>
    </header>
  );
};
