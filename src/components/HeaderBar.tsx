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
}) => {
  return (
    <header
      className="no-print shrink-0 border-b px-3 sm:px-5 py-2.5 flex items-center justify-between gap-2 min-w-0"
      style={{
        backgroundColor: 'var(--bg-sheet)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      {/* Left: Editorial Brand Mark */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div
          className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border"
          style={{
            backgroundColor: 'var(--bg-paper)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--ink-primary)',
          }}
        >
          <BrandMarkIcon className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <div className="flex items-baseline gap-2">
            <h1 className="font-editorial text-lg sm:text-xl font-semibold tracking-tight leading-none truncate">
              VectraDoc AI
            </h1>
            <span
              className="hidden sm:inline-block font-mono-code text-[10px] font-medium px-1.5 py-0.5 rounded border"
              style={{
                backgroundColor: 'var(--accent-burgundy-soft)',
                borderColor: 'var(--accent-burgundy-border)',
                color: 'var(--accent-burgundy)',
              }}
            >
              Enterprise v5.0
            </span>
          </div>
          <p
            className="hidden md:block text-[11px] truncate mt-0.5"
            style={{ color: 'var(--ink-muted)' }}
          >
            {t.brandSubtitle}
          </p>
        </div>
      </div>

      {/* Center: Live Telemetry Strip (desktop) */}
      <div
        className="hidden xl:flex items-center gap-4 px-3 py-1 rounded-full border text-xs"
        style={{
          backgroundColor: 'var(--bg-paper)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="flex items-center gap-1.5">
          <span style={{ color: 'var(--ink-muted)' }}>{t.docsActive}:</span>
          <span className="font-mono-code font-semibold">
            {activeDocCount}/{totalDocCount}
          </span>
        </div>
        <span
          className="w-px h-3.5"
          style={{ backgroundColor: 'var(--border-strong)' }}
        />
        <div className="flex items-center gap-1.5">
          <span style={{ color: 'var(--ink-muted)' }}>{t.chunksIndexed}:</span>
          <span className="font-mono-code font-semibold">{chunkCount}</span>
        </div>
        <span
          className="w-px h-3.5"
          style={{ backgroundColor: 'var(--border-strong)' }}
        />
        <div className="flex items-center gap-1.5">
          <span style={{ color: 'var(--ink-muted)' }}>{t.indexTime}:</span>
          <span className="font-mono-code font-semibold">
            {indexLatencyMs.toFixed(1)} ms
          </span>
        </div>
        <span
          className="w-px h-3.5"
          style={{ backgroundColor: 'var(--border-strong)' }}
        />
        <div
          className="flex items-center gap-1 font-medium"
          style={{
            color: piiGuardActive ? 'var(--accent-forest)' : 'var(--ink-muted)',
          }}
        >
          <ShieldCheckIcon className="w-3.5 h-3.5" />
          <span>{piiGuardActive ? t.piiGuardOn : t.piiGuardOff}</span>
        </div>
      </div>

      {/* Right: Controls (EN/VI, Theme, Print A4) */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {/* EN / VI Segmented Toggle */}
        <div
          className="inline-flex rounded-md border p-0.5 text-[11px] font-mono-code font-medium"
          style={{
            backgroundColor: 'var(--bg-sidebar)',
            borderColor: 'var(--border-hairline)',
          }}
          role="group"
          aria-label="Language toggle"
        >
          <button
            type="button"
            onClick={() => onLocaleChange('en')}
            className="px-2 py-1 rounded transition-colors cursor-pointer"
            style={{
              backgroundColor:
                locale === 'en' ? 'var(--bg-sheet)' : 'transparent',
              color:
                locale === 'en' ? 'var(--accent-burgundy)' : 'var(--ink-muted)',
              boxShadow:
                locale === 'en' ? '0 1px 2px rgba(28,25,23,0.08)' : 'none',
            }}
          >
            EN
          </button>
          <button
            type="button"
            onClick={() => onLocaleChange('vi')}
            className="px-2 py-1 rounded transition-colors cursor-pointer"
            style={{
              backgroundColor:
                locale === 'vi' ? 'var(--bg-sheet)' : 'transparent',
              color:
                locale === 'vi' ? 'var(--accent-burgundy)' : 'var(--ink-muted)',
              boxShadow:
                locale === 'vi' ? '0 1px 2px rgba(28,25,23,0.08)' : 'none',
            }}
          >
            VI
          </button>
        </div>

        {/* Light/Dark Toggle */}
        <button
          type="button"
          onClick={onToggleTheme}
          title={theme === 'light' ? t.themeDark : t.themeLight}
          aria-label={theme === 'light' ? t.themeDark : t.themeLight}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-medium transition-colors cursor-pointer"
          style={{
            backgroundColor: 'var(--bg-paper)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--ink-secondary)',
          }}
        >
          {theme === 'light' ? (
            <MoonIcon className="w-3.5 h-3.5" />
          ) : (
            <SunIcon className="w-3.5 h-3.5" />
          )}
          <span className="hidden sm:inline">
            {theme === 'light' ? t.themeDark : t.themeLight}
          </span>
        </button>

        {/* Studio Keyboard Shortcuts Legend Trigger (?) */}
        <button
          type="button"
          onClick={onToggleShortcuts}
          data-testid="shortcuts-toggle-btn"
          aria-expanded={shortcutsOpen}
          aria-label={locale === 'vi' ? 'Bảng phím tắt Studio' : 'Studio keyboard shortcuts'}
          title={locale === 'vi' ? 'Phím tắt (?)' : 'Shortcuts (?)'}
          className="hidden sm:inline-flex items-center justify-center px-2 py-1.5 rounded-md border font-mono-code text-xs font-semibold transition-colors cursor-pointer"
          style={{
            backgroundColor: shortcutsOpen ? 'var(--accent-burgundy-soft)' : 'var(--bg-paper)',
            borderColor: shortcutsOpen ? 'var(--accent-burgundy-border)' : 'var(--border-hairline)',
            color: shortcutsOpen ? 'var(--accent-burgundy)' : 'var(--ink-secondary)',
          }}
        >
          ?
        </button>

        {/* Print A4 Audit */}
        <button
          type="button"
          onClick={onPrint}
          className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-medium transition-colors cursor-pointer"
          style={{
            backgroundColor: 'var(--bg-paper)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--ink-secondary)',
          }}
        >
          <PrinterIcon className="w-3.5 h-3.5" />
          <span>{t.printAudit}</span>
        </button>
      </div>
    </header>
  );
};
