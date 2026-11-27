import React from 'react';
import {
  exportEvalReportToCsv,
  exportEvalReportToJson,
} from '../engines/evalHarnessEngine';
import { triggerTextDownload } from '../engines/exportUtils';
import type { Translations } from '../i18n/translations';
import type { EvalBenchmarkReport } from '../types/rag';
import { DownloadIcon, PlayIcon } from './Icons';

export interface EvalSuitePanelProps {
  t: Translations;
  evalReport: EvalBenchmarkReport | null;
  onRunEvalBenchmark: () => void;
}

const EvalSuitePanel: React.FC<EvalSuitePanelProps> = ({
  t,
  evalReport,
  onRunEvalBenchmark,
}) => {
  const handleExportCsv = () => {
    if (!evalReport) return;
    const csv = exportEvalReportToCsv(evalReport);
    triggerTextDownload(
      `vectradoc-eval-benchmark-${new Date().toISOString().slice(0, 10)}.csv`,
      csv,
      'text/csv;charset=utf-8'
    );
  };

  const handleExportJson = () => {
    if (!evalReport) return;
    const json = exportEvalReportToJson(evalReport);
    triggerTextDownload(
      `vectradoc-eval-benchmark-${new Date().toISOString().slice(0, 10)}.json`,
      json,
      'application/json;charset=utf-8'
    );
  };

  return (
    <div className="space-y-3.5" data-testid="eval-suite-panel">
      <div
        className="rounded-lg border p-3 space-y-3"
        style={{
          backgroundColor: 'var(--bg-sheet)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div>
          <h3 className="font-editorial text-sm font-semibold">
            {t.evalTitle}
          </h3>
          <p
            className="text-[11px] leading-snug mt-1"
            style={{ color: 'var(--ink-muted)' }}
          >
            {t.evalDesc}
          </p>
        </div>

        <button
          type="button"
          data-testid="run-eval-benchmark-btn"
          onClick={onRunEvalBenchmark}
          className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-md text-xs font-semibold text-white transition-opacity hover:opacity-90 cursor-pointer"
          style={{ backgroundColor: 'var(--accent-burgundy)' }}
        >
          <PlayIcon className="w-3.5 h-3.5" />
          <span>{t.runBenchmark}</span>
        </button>

        {evalReport && (
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              data-testid="export-eval-csv-btn"
              onClick={handleExportCsv}
              className="inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded border text-[11px] font-medium cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-paper)',
                borderColor: 'var(--border-strong)',
                color: 'var(--ink-primary)',
              }}
            >
              <DownloadIcon className="w-3.5 h-3.5" />
              <span className="truncate">{t.exportCsv}</span>
            </button>
            <button
              type="button"
              data-testid="export-eval-json-btn"
              onClick={handleExportJson}
              className="inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded border text-[11px] font-medium cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-paper)',
                borderColor: 'var(--border-strong)',
                color: 'var(--ink-primary)',
              }}
            >
              <DownloadIcon className="w-3.5 h-3.5" />
              <span className="truncate">{t.exportJson}</span>
            </button>
          </div>
        )}
      </div>

      {!evalReport ? (
        <div
          className="rounded-lg border p-4 text-xs leading-relaxed text-center"
          style={{
            backgroundColor: 'var(--bg-paper)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--ink-muted)',
          }}
        >
          {t.evalNotRun}
        </div>
      ) : (
        <>
          {/* 4 IR Metric Cards */}
          <div
            className="grid grid-cols-2 gap-2 font-mono-code"
            data-testid="eval-metrics-grid"
          >
            {[
              { label: 'Precision@3', value: evalReport.meanPrecisionAt3 },
              { label: 'Recall@5', value: evalReport.meanRecallAt5 },
              { label: 'MRR', value: evalReport.mrr },
              { label: 'NDCG@5', value: evalReport.meanNdcgAt5 },
            ].map((m) => (
              <div
                key={m.label}
                className="rounded-lg border p-2.5"
                style={{
                  backgroundColor: 'var(--bg-sheet)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <div
                  className="text-lg font-bold"
                  style={{
                    color:
                      m.value >= 0.75
                        ? 'var(--accent-forest)'
                        : 'var(--accent-burgundy)',
                  }}
                >
                  {(m.value * 100).toFixed(1)}%
                </div>
                <div
                  className="text-[10px]"
                  style={{ color: 'var(--ink-muted)' }}
                >
                  {m.label}
                </div>
              </div>
            ))}
          </div>

          {/* Pass Rate + Avg Latency Summary */}
          <div
            className="rounded-lg border px-3 py-2 flex items-center justify-between text-[11px] font-mono-code"
            style={{
              backgroundColor: 'var(--accent-forest-soft)',
              borderColor: 'var(--accent-forest-border)',
              color: 'var(--accent-forest)',
            }}
          >
            <span className="font-semibold">
              {t.passRateLabel}: {evalReport.passedQueries}/
              {evalReport.totalQueries} (
              {Math.round(evalReport.passRate * 100)}%)
            </span>
            <span>
              {t.avgLatencyLabel}: {evalReport.avgLatencyMs.toFixed(2)} ms
            </span>
          </div>

          {/* Per-Query Benchmark Ledger */}
          <div className="space-y-1.5">
            {evalReport.results.map((row) => (
              <div
                key={row.id}
                className="rounded-lg border p-2.5 space-y-1 text-[11px]"
                style={{
                  backgroundColor: 'var(--bg-sheet)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <div className="flex items-center justify-between gap-2 font-mono-code text-[10px]">
                  <span className="font-semibold">
                    {row.id} · {row.expectedDocCode}
                  </span>
                  <span
                    className="px-1.5 py-0.5 rounded font-bold"
                    style={{
                      backgroundColor: row.passed
                        ? 'var(--accent-forest-soft)'
                        : 'var(--accent-burgundy-soft)',
                      color: row.passed
                        ? 'var(--accent-forest)'
                        : 'var(--accent-burgundy)',
                    }}
                  >
                    {row.passed ? 'PASS' : 'FAIL'}
                  </span>
                </div>
                <p
                  className="leading-snug line-clamp-2"
                  style={{ color: 'var(--ink-secondary)' }}
                >
                  {row.query}
                </p>
                <div
                  className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 font-mono-code text-[10px]"
                  style={{ color: 'var(--ink-muted)' }}
                >
                  <span>P@3:{row.precisionAt3.toFixed(2)}</span>
                  <span>R@5:{row.recallAt5.toFixed(2)}</span>
                  <span>MRR:{row.reciprocalRank.toFixed(2)}</span>
                  <span>NDCG:{row.ndcgAt5.toFixed(2)}</span>
                  <span>{row.latencyMs.toFixed(1)}ms</span>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};

export default EvalSuitePanel;
