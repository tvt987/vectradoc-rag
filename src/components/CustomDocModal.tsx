import React, { useState } from 'react';
import type { Translations } from '../i18n/translations';
import type { CorpusDocument, DocumentCategory } from '../types/rag';
import { CloseIcon } from './Icons';

interface CustomDocModalProps {
  t: Translations;
  open: boolean;
  onClose: () => void;
  onIngest: (doc: CorpusDocument) => void;
}

export const CustomDocModal: React.FC<CustomDocModalProps> = ({
  t,
  open,
  onClose,
  onIngest,
}) => {
  const [title, setTitle] = useState('');
  const [code, setCode] = useState('');
  const [category, setCategory] = useState<DocumentCategory>('custom');
  const [content, setContent] = useState('');

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedContent = content.trim();
    if (!trimmedContent) return;

    const cleanTitle =
      title.trim() || `Custom Research Note ${new Date().toLocaleTimeString()}`;
    const cleanCode =
      code.trim().toUpperCase() || `DOC-${Math.floor(100 + Math.random() * 900)}`;

    const newDoc: CorpusDocument = {
      id: `doc-custom-${Date.now()}`,
      title: cleanTitle,
      code: cleanCode,
      category,
      sourceFile: `${cleanCode.toLowerCase()}.md`,
      updatedAt: new Date().toISOString().slice(0, 10),
      author: 'Workspace Ingestion',
      content: trimmedContent,
      enabled: true,
      isBuiltIn: false,
    };

    onIngest(newDoc);
    setTitle('');
    setCode('');
    setContent('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(28, 25, 23, 0.55)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="custom-doc-modal-title"
    >
      <div
        className="w-full max-w-xl rounded-xl border shadow-xl overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-sheet)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div
          className="flex items-center justify-between px-5 py-3.5 border-b"
          style={{
            backgroundColor: 'var(--bg-paper)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <h2
            id="custom-doc-modal-title"
            className="font-editorial text-lg font-semibold"
          >
            {t.modalTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.modalCancel}
            className="p-1 rounded hover:opacity-80 cursor-pointer"
            style={{ color: 'var(--ink-muted)' }}
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label
                htmlFor="custom-doc-title"
                className="block text-xs font-medium mb-1"
                style={{ color: 'var(--ink-secondary)' }}
              >
                {t.modalDocTitle}
              </label>
              <input
                id="custom-doc-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Q1 Vendor SLA Addendum"
                className="w-full px-3 py-2 rounded-md border text-sm focus:outline-none"
                style={{
                  backgroundColor: 'var(--bg-paper)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--ink-primary)',
                }}
              />
            </div>

            <div>
              <label
                htmlFor="custom-doc-code"
                className="block text-xs font-medium mb-1"
                style={{ color: 'var(--ink-secondary)' }}
              >
                {t.modalDocCode}
              </label>
              <input
                id="custom-doc-code"
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="SLA-2026"
                className="w-full px-3 py-2 rounded-md border text-sm font-mono-code focus:outline-none"
                style={{
                  backgroundColor: 'var(--bg-paper)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--ink-primary)',
                }}
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="custom-doc-category"
              className="block text-xs font-medium mb-1"
              style={{ color: 'var(--ink-secondary)' }}
            >
              {t.modalCategory}
            </label>
            <select
              id="custom-doc-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as DocumentCategory)}
              className="w-full px-3 py-2 rounded-md border text-sm focus:outline-none"
              style={{
                backgroundColor: 'var(--bg-paper)',
                borderColor: 'var(--border-strong)',
                color: 'var(--ink-primary)',
              }}
            >
              <option value="custom">Custom / Uploaded</option>
              <option value="architecture">Architecture RFC</option>
              <option value="compliance">Compliance &amp; Legal</option>
              <option value="security">Cloud Security</option>
              <option value="finance">Financial Report</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="custom-doc-content"
              className="block text-xs font-medium mb-1"
              style={{ color: 'var(--ink-secondary)' }}
            >
              {t.modalContentLabel}
            </label>
            <textarea
              id="custom-doc-content"
              rows={8}
              required
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder={t.modalContentPlaceholder}
              className="w-full px-3 py-2 rounded-md border text-xs font-mono-code leading-relaxed focus:outline-none resize-y"
              style={{
                backgroundColor: 'var(--bg-paper)',
                borderColor: 'var(--border-strong)',
                color: 'var(--ink-primary)',
              }}
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-md border text-xs font-medium cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-paper)',
                borderColor: 'var(--border-strong)',
                color: 'var(--ink-secondary)',
              }}
            >
              {t.modalCancel}
            </button>
            <button
              type="submit"
              disabled={!content.trim()}
              className="px-4 py-2 rounded-md text-xs font-semibold text-white transition-opacity disabled:opacity-40 cursor-pointer"
              style={{ backgroundColor: 'var(--accent-burgundy)' }}
            >
              {t.modalIngest}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CustomDocModal;
