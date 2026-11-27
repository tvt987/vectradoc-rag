import React from 'react';
import { DEFAULT_BYOK_MODELS } from '../engines/byokLlmEngine';
import type { Translations } from '../i18n/translations';
import type { ByokProvider, ByokSessionConfig } from '../types/rag';
import { LockIcon, ShieldCheckIcon } from './Icons';

export interface ByokDrawerProps {
  t: Translations;
  config: ByokSessionConfig;
  onChange: (next: ByokSessionConfig) => void;
  isStreaming: boolean;
  onStopStreaming: () => void;
}

const ByokDrawer: React.FC<ByokDrawerProps> = ({
  t,
  config,
  onChange,
  isStreaming,
  onStopStreaming,
}) => {
  const handleProviderSwitch = (provider: ByokProvider) => {
    onChange({
      ...config,
      provider,
      model: DEFAULT_BYOK_MODELS[provider],
    });
  };

  return (
    <div
      data-testid="byok-drawer-body"
      className="no-print shrink-0 border-b px-4 py-3"
      style={{
        backgroundColor: 'var(--bg-subtle)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      <div className="max-w-3xl mx-auto space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <LockIcon className="w-3.5 h-3.5 shrink-0" />
            <span className="font-editorial text-xs sm:text-sm font-semibold truncate">
              {t.byokDrawerTitle}
            </span>
          </div>
          <span
            className="inline-flex items-center gap-1 font-mono-code text-[10px] px-2 py-0.5 rounded-full border"
            style={{
              backgroundColor: 'var(--accent-forest-soft)',
              borderColor: 'var(--accent-forest-border)',
              color: 'var(--accent-forest)',
            }}
          >
            <ShieldCheckIcon className="w-3 h-3 shrink-0" />
            <span>{t.byokMemoryNotice}</span>
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
          {/* Mode Toggle */}
          <div className="sm:col-span-4">
            <label
              className="block text-[10px] font-mono-code uppercase mb-1"
              style={{ color: 'var(--ink-muted)' }}
            >
              {t.byokModeLabel}
            </label>
            <div
              className="grid grid-cols-2 rounded-md border p-0.5 text-[11px] font-medium"
              style={{
                backgroundColor: 'var(--bg-sidebar)',
                borderColor: 'var(--border-strong)',
              }}
            >
              <button
                type="button"
                data-testid="byok-mode-extractive"
                onClick={() => onChange({ ...config, enabled: false })}
                className="py-1 px-1.5 rounded text-center truncate cursor-pointer"
                style={{
                  backgroundColor: !config.enabled
                    ? 'var(--bg-sheet)'
                    : 'transparent',
                  color: !config.enabled
                    ? 'var(--accent-forest)'
                    : 'var(--ink-muted)',
                }}
              >
                {t.byokZeroCostBadge}
              </button>
              <button
                type="button"
                data-testid="byok-mode-live"
                onClick={() => onChange({ ...config, enabled: true })}
                className="py-1 px-1.5 rounded text-center truncate cursor-pointer"
                style={{
                  backgroundColor: config.enabled
                    ? 'var(--accent-burgundy)'
                    : 'transparent',
                  color: config.enabled ? '#FFFFFF' : 'var(--ink-muted)',
                }}
              >
                {t.byokModeLive}
              </button>
            </div>
          </div>

          {/* Provider Picker */}
          <div className="sm:col-span-3">
            <label
              htmlFor="byok-provider-select"
              className="block text-[10px] font-mono-code uppercase mb-1"
              style={{ color: 'var(--ink-muted)' }}
            >
              {t.byokProviderLabel}
            </label>
            <select
              id="byok-provider-select"
              data-testid="byok-provider-select"
              value={config.provider}
              onChange={(e) =>
                handleProviderSwitch(e.target.value as ByokProvider)
              }
              className="w-full px-2 py-1.5 rounded-md border text-xs font-medium focus:outline-none"
              style={{
                backgroundColor: 'var(--bg-sheet)',
                borderColor: 'var(--border-strong)',
                color: 'var(--ink-primary)',
              }}
            >
              <option value="gemini">Google Gemini</option>
              <option value="openai">OpenAI</option>
            </select>
          </div>

          {/* Model ID */}
          <div className="sm:col-span-5">
            <label
              htmlFor="byok-model-input"
              className="block text-[10px] font-mono-code uppercase mb-1"
              style={{ color: 'var(--ink-muted)' }}
            >
              {t.byokModelLabel}
            </label>
            <input
              id="byok-model-input"
              type="text"
              value={config.model}
              onChange={(e) => onChange({ ...config, model: e.target.value })}
              className="w-full px-2.5 py-1.5 rounded-md border text-xs font-mono-code focus:outline-none"
              style={{
                backgroundColor: 'var(--bg-sheet)',
                borderColor: 'var(--border-strong)',
                color: 'var(--ink-primary)',
              }}
            />
          </div>
        </div>

        {/* Ephemeral Session API Key Input */}
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="password"
            data-testid="byok-api-key-input"
            autoComplete="off"
            spellCheck={false}
            value={config.apiKey}
            onChange={(e) => onChange({ ...config, apiKey: e.target.value })}
            placeholder={t.byokApiKeyPlaceholder}
            aria-label={t.byokApiKeyLabel}
            className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded-md border text-xs font-mono-code focus:outline-none"
            style={{
              backgroundColor: 'var(--bg-sheet)',
              borderColor: 'var(--border-strong)',
              color: 'var(--ink-primary)',
            }}
          />
          {config.apiKey && (
            <button
              type="button"
              onClick={() => onChange({ ...config, apiKey: '', enabled: false })}
              className="px-2.5 py-1.5 rounded-md border text-xs font-medium cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-sheet)',
                borderColor: 'var(--border-strong)',
                color: 'var(--ink-secondary)',
              }}
            >
              {t.byokClearKey}
            </button>
          )}
          {isStreaming && (
            <button
              type="button"
              onClick={onStopStreaming}
              className="px-2.5 py-1.5 rounded-md text-xs font-semibold text-white cursor-pointer"
              style={{ backgroundColor: 'var(--accent-burgundy)' }}
            >
              {t.byokStopStream}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default ByokDrawer;
