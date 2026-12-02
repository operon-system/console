import { downloadFileFromBlob } from '@operon-core/shared/utils';

export type CsvCellValue = boolean | null | number | string | undefined;

export interface CsvColumn<T> {
  format?: (value: T[keyof T], row: T) => CsvCellValue;
  header?: string;
  key: keyof T & string;
}

export interface CsvImportError {
  reason: string;
  row: number;
}

export interface CsvImportResult {
  errors: CsvImportError[];
  imported: number;
  skipped: number;
}

export interface CsvPreview {
  error?: string;
  headers: string[];
  previewRows: string[][];
  totalRows: number;
}

export interface DownloadCsvOptions<T> {
  bom?: boolean;
  columns: readonly CsvColumn<T>[];
  filename: string;
  rows: readonly T[];
}

/** Escape a scalar value for RFC-4180 CSV output. */
export function escapeCsvCell(value: CsvCellValue): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

/** Serialize typed rows into an RFC-4180 CSV string using explicit column definitions. */
export function toCsvString<T>(
  rows: readonly T[],
  columns: readonly CsvColumn<T>[],
): string {
  const headerLine = columns
    .map((col) => escapeCsvCell(col.header ?? col.key))
    .join(',');
  const dataLines = rows.map((row) =>
    columns
      .map((col) => {
        const raw = col.format ? col.format(row[col.key], row) : row[col.key];
        return escapeCsvCell(raw as CsvCellValue);
      })
      .join(','),
  );
  return [headerLine, ...dataLines].join('\n');
}

/** Trigger immediate browser download of an RFC-4180 CSV file (with UTF-8 BOM by default for Excel). */
export function downloadCsv<T>({
  bom = true,
  columns,
  filename,
  rows,
}: DownloadCsvOptions<T>): void {
  const csv = toCsvString(rows, columns);
  const payload = bom ? `\uFEFF${csv}` : csv;
  downloadFileFromBlob({
    fileName: filename,
    source: new Blob([payload], { type: 'text/csv;charset=utf-8;' }),
  });
}

/** Trigger immediate browser download of formatted JSON data. */
export function downloadJson(filename: string, data: unknown): void {
  downloadFileFromBlob({
    fileName: filename,
    source: new Blob([JSON.stringify(data, null, 2)], {
      type: 'application/json;charset=utf-8;',
    }),
  });
}

function parseCsvRecords(rawText: string): {
  error?: string;
  records: string[][];
} {
  const text = rawText.replace(/^\uFEFF/, '');
  const records: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text.charAt(i);
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"' && cell.trim() === '') {
      cell = '';
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') {
        i += 1;
      }
      row.push(cell.trim());
      if (row.some((col) => col.length > 0)) {
        records.push(row);
      }
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (inQuotes) {
    return { error: 'Unterminated quoted CSV field', records };
  }

  row.push(cell.trim());
  if (row.some((col) => col.length > 0)) {
    records.push(row);
  }
  return { records };
}

/** Parse CSV text to inspect headers, row count, and the first few preview rows. */
export function parseCsvPreview(
  csvText: string,
  maxPreviewRows = 5,
): CsvPreview {
  if (!csvText.trim()) {
    return { headers: [], previewRows: [], totalRows: 0 };
  }
  const { error, records } = parseCsvRecords(csvText);
  const [headerRow = [], ...bodyRows] = records;
  return {
    error,
    headers: headerRow.filter((h) => h.length > 0),
    previewRows: bodyRows.slice(0, maxPreviewRows),
    totalRows: bodyRows.length,
  };
}
