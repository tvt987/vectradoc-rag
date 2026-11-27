export const UTF8_BOM = '\uFEFF';

/**
 * Neutralizes CSV formula injection (Excel / LibreOffice DDE / formula cells)
 * by prefixing leading =, +, -, @, tab, or carriage-return characters with a single quote,
 * then applies RFC 4180 CSV field escaping.
 */
export function sanitizeCsvCell(value: string | number | boolean | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value);
  const formulaUnsafe = /^[=+\-@\t\r]/.test(str);
  const safe = formulaUnsafe ? `'${str}` : str;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/**
 * Serializes tabular rows into an RFC 4180 UTF-8 BOM CSV string with formula injection protection.
 */
export function buildSafeCsv(
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>
): string {
  const lines = [
    headers.map(sanitizeCsvCell).join(','),
    ...rows.map((row) => row.map(sanitizeCsvCell).join(',')),
  ];
  return UTF8_BOM + lines.join('\r\n');
}

/**
 * Triggers a clean browser file download with UTF-8 BOM support for CSV/JSON exports.
 */
export function triggerTextDownload(
  filename: string,
  content: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
