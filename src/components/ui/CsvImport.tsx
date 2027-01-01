import React, { useState, useRef } from 'react';
import { Upload, Download, X, Check, AlertCircle, AlertTriangle } from 'lucide-react';
import { cn } from '../../lib/utils';
import { reportActionFailed } from '../../lib/reportActionFailure';

export interface CsvImportProps {
  onImport: (
    rows: Record<string, string>[],
  ) => Promise<{ success: number; errors: string[]; createdModifierGroups?: string[]; [key: string]: unknown }>;
  onClose: () => void;
  columns: { key: string; label: string; required?: boolean }[];
  templateName: string;
  itemLabel?: string;
  existingNames?: string[];
  /** Soft requirement: at least one column from each group must be present in the file headers. */
  requireAnyOf?: string[][];
  /** Optional note shown above the drop zone (e.g. import behavior). */
  hint?: string;
}

function parseCsv(text: string): { headers: string[]; rows: Record<string, string>[] } {
  const lines = text.split(/\r?\n/).filter(l => l.trim());
  if (lines.length < 2) return { headers: [], rows: [] };
  const headers = lines[0].split(',').map(h =>
    h
      .trim()
      .replace(/^\uFEFF/, '')
      .replace(/^"|"$/g, ''),
  );
  const rows = lines.slice(1).map(line => {
    const values = line.split(',').map(v => v.trim().replace(/^"|"$/g, ''));
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => {
      obj[h] = values[i] || '';
    });
    return obj;
  });
  return { headers, rows };
}

function sheetToRows(raw: Record<string, unknown>[]): { headers: string[]; rows: Record<string, string>[] } {
  if (raw.length === 0) return { headers: [], rows: [] };
  const headers = Object.keys(raw[0]).map(h => h.replace(/^\uFEFF/, ''));
  const rows = raw.map(r => {
    const obj: Record<string, string> = {};
    for (const h of Object.keys(raw[0])) {
      const key = h.replace(/^\uFEFF/, '');
      obj[key] = String(r[h] ?? '').trim();
    }
    return obj;
  });
  return { headers, rows };
}

async function parseSpreadsheet(file: File): Promise<{ headers: string[]; rows: Record<string, string>[] }> {
  const name = file.name.toLowerCase();
  const isExcel = name.endsWith('.xlsx') || name.endsWith('.xls');
  if (isExcel) {
    const buf = await file.arrayBuffer();
    const XLSX = await import('xlsx');
    const wb = XLSX.read(buf, { type: 'array', cellDates: true });
    const ws = wb.Sheets[wb.SheetNames[0]];
    if (!ws) return { headers: [], rows: [] };
    const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '', raw: false });
    return sheetToRows(raw);
  }
  const text = await file.text();
  return parseCsv(text);
}

function normHeader(h: string): string {
  return h
    .replace(/^\uFEFF/, '')
    .toLowerCase()
    .replace(/[\s_-]+/g, '');
}

function hasHeader(headers: string[], key: string): boolean {
  const n = normHeader(key);
  return headers.some(h => normHeader(h) === n);
}

/** Remap spreadsheet headers to the canonical `columns[].key` values (case/spacing insensitive). */
function canonicalizeRows(
  parsed: { headers: string[]; rows: Record<string, string>[] },
  columns: { key: string }[],
): { headers: string[]; rows: Record<string, string>[] } {
  const canonByNorm = new Map(columns.map(c => [normHeader(c.key), c.key]));
  const mappedHeaders = parsed.headers.map(h => canonByNorm.get(normHeader(h)) || h.replace(/^\uFEFF/, ''));
  const rows = parsed.rows.map(row => {
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(row)) {
      const canon = canonByNorm.get(normHeader(k)) || k.replace(/^\uFEFF/, '');
      out[canon] = v;
    }
    return out;
  });
  return { headers: mappedHeaders, rows };
}

export function CsvImport({
  onImport,
  onClose,
  columns,
  templateName,
  itemLabel = 'items',
  existingNames,
  requireAnyOf,
  hint,
}: CsvImportProps) {
  const [rows, setRows] = useState<Record<string, string>[]>([]);
  const [headers, setHeaders] = useState<string[]>([]);
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<{ success: number; errors: string[] } | null>(null);
  const [error, setError] = useState('');
  const [errorRow, setErrorRow] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const applyParsed = (parsed: { headers: string[]; rows: Record<string, string>[] }) => {
    if (parsed.rows.length === 0) {
      setError('No data rows found in file');
      return;
    }
    const requiredCols = columns.filter(c => c.required).map(c => c.key);
    const missing = requiredCols.filter(k => !hasHeader(parsed.headers, k));
    if (missing.length > 0) {
      setError(`Missing required columns: ${missing.join(', ')}`);
      return;
    }
    if (requireAnyOf?.length) {
      for (const group of requireAnyOf) {
        if (!group.some(k => hasHeader(parsed.headers, k))) {
          setError(`Missing one of required columns: ${group.join(' or ')}`);
          return;
        }
      }
    }
    const canonical = canonicalizeRows(parsed, columns);
    setHeaders(canonical.headers);
    setRows(canonical.rows);
  };

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setResult(null);
    setErrorRow(null);
    setRows([]);
    setHeaders([]);
    void parseSpreadsheet(file)
      .then(applyParsed)
      .catch(err => {
        setError(err instanceof Error ? err.message : 'Failed to read file');
      });
    e.target.value = '';
  };

  const handleImport = async () => {
    setImporting(true);
    setError('');
    setErrorRow(null);
    try {
      const r = await onImport(rows);
      setResult(r);
      if (r.success === 0 && r.errors.length > 0) {
        const rowMatch = r.errors[0].match(/Row\s+(\d+)/i);
        if (rowMatch) setErrorRow(parseInt(rowMatch[1]) - 2);
        void reportActionFailed(`import.${templateName}`, r.errors[0] || 'Import failed', {
          errorCount: r.errors.length,
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Import failed';
      setError(msg);
      void reportActionFailed(`import.${templateName}`, err);
      const rowMatch = msg.match(/Row\s+(\d+)/i);
      if (rowMatch) setErrorRow(parseInt(rowMatch[1]) - 2);
      const nameMatch = msg.match(/"([^"]+)" already exists/);
      if (nameMatch && !rowMatch) {
        const idx = rows.findIndex(r =>
          Object.values(r).some(v => String(v).toLowerCase() === nameMatch[1].toLowerCase()),
        );
        if (idx >= 0) setErrorRow(idx);
      }
    } finally {
      setImporting(false);
    }
  };

  const downloadTemplate = () => {
    const csvContent =
      columns.map(c => c.key).join(',') + '\n' + columns.map(c => (c.required ? `Sample ${c.label}` : '')).join(',');
    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${templateName}_template.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const uncertain = result?.uncertain === true;
  const failed = result && result.success === 0 && result.errors.length > 0;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative bg-white w-full max-w-2xl rounded-2xl shadow-xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <h3 className="font-bold text-lg flex items-center gap-2">
            <Upload size={20} className="text-brand" /> Import {itemLabel} from CSV / Excel
          </h3>
          <button
            type="button"
            aria-label="Close import"
            onClick={onClose}
            className="p-1.5 hover:bg-gray-100 rounded-lg"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {result ? (
            <div className="space-y-4">
              {failed ? (
                <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 flex items-start gap-3">
                  <AlertTriangle size={24} className="text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold text-rose-800">
                      {uncertain
                        ? 'Import result could not be confirmed'
                        : `Import failed — no ${itemLabel} were added`}
                    </p>
                    <p className="text-sm text-rose-600 mt-1">
                      {uncertain
                        ? 'Close this window and review the refreshed catalog before importing again. Some changes may already have been saved.'
                        : 'Fix the error below and try again. All rows must be valid for the import to succeed.'}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex items-start gap-3">
                  <Check size={24} className="text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold text-emerald-800">
                      {result.success} {itemLabel} processed successfully
                    </p>
                    {(result as Record<string, unknown>).created != null && (
                      <div className="text-sm text-emerald-700 mt-1 space-y-0.5">
                        {Number((result as Record<string, unknown>).created) > 0 && (
                          <p>
                            + {(result as Record<string, unknown>).created} new {itemLabel} created
                          </p>
                        )}
                        {Number((result as Record<string, unknown>).stockAdded) > 0 && (
                          <p>
                            + {(result as Record<string, unknown>).stockAdded} existing {itemLabel} — stock added
                          </p>
                        )}
                      </div>
                    )}
                    {Array.isArray((result as Record<string, unknown>).createdModifierGroups) &&
                      ((result as Record<string, unknown>).createdModifierGroups as string[]).length > 0 && (
                        <p className="text-sm text-emerald-700 mt-1">
                          Created modifier groups:{' '}
                          {((result as Record<string, unknown>).createdModifierGroups as string[]).join(', ')}
                        </p>
                      )}
                    {Array.isArray((result as Record<string, unknown>).details) && (
                      <div className="mt-2 max-h-32 overflow-y-auto space-y-0.5">
                        {(
                          (result as Record<string, unknown>).details as {
                            name: string;
                            action: string;
                            quantity: number;
                          }[]
                        ).map((d, i) => (
                          <p key={i} className="text-xs flex items-center gap-1.5">
                            <span
                              className={cn(
                                'px-1.5 py-0.5 rounded-full text-[9px] font-bold',
                                d.action === 'created'
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : 'bg-blue-100 text-blue-700',
                              )}
                            >
                              {d.action === 'created' ? 'NEW' : '+STOCK'}
                            </span>
                            <span className="text-gray-700">{d.name}</span>
                            <span className="text-gray-400">({d.quantity} units)</span>
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
              {result.errors.length > 0 && (
                <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 max-h-40 overflow-y-auto">
                  <p className="text-xs font-bold text-rose-700 mb-2">Errors:</p>
                  {result.errors.map((err, i) => (
                    <p key={i} className="text-sm text-rose-600 flex items-start gap-1.5 mb-1">
                      <AlertCircle size={14} className="shrink-0 mt-0.5" /> {err}
                    </p>
                  ))}
                </div>
              )}
              {failed && rows.length > 0 && (
                <div className="border border-gray-200 rounded-xl overflow-hidden">
                  <div className="overflow-x-auto max-h-60">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="bg-gray-50 border-b border-gray-200">
                          <th className="px-3 py-2 text-left font-bold text-gray-500 w-8">#</th>
                          {headers.map(h => (
                            <th key={h} className="px-3 py-2 text-left font-bold text-gray-500">
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((row, i) => (
                          <tr
                            key={i}
                            className={cn(
                              'border-b border-gray-50',
                              errorRow === i ? 'bg-rose-50 border-rose-200' : '',
                            )}
                          >
                            <td
                              className={cn('px-3 py-2', errorRow === i ? 'text-rose-600 font-bold' : 'text-gray-400')}
                            >
                              {i + 2}
                              {errorRow === i && ' ⚠️'}
                            </td>
                            {headers.map(h => (
                              <td
                                key={h}
                                className={cn('px-3 py-2', errorRow === i ? 'text-rose-700 font-medium' : '')}
                              >
                                {row[h] || '-'}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
              <button
                type="button"
                onClick={
                  failed && !uncertain
                    ? () => {
                        setResult(null);
                        setError('');
                      }
                    : onClose
                }
                className={cn(
                  'w-full py-3 rounded-xl font-bold',
                  failed ? 'bg-gray-100 text-gray-700 hover:bg-gray-200' : 'bg-brand text-white',
                )}
              >
                {failed && !uncertain ? 'Try Again' : 'Done'}
              </button>
            </div>
          ) : (
            <>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={downloadTemplate}
                  className="flex items-center gap-2 px-4 py-2.5 border border-gray-200 rounded-xl text-sm font-medium hover:bg-gray-50"
                >
                  <Download size={16} /> Download Template
                </button>
                <label className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 border-2 border-dashed border-gray-300 rounded-xl text-sm font-medium cursor-pointer hover:border-brand hover:bg-brand/5 transition-colors">
                  <Upload size={16} /> {rows.length > 0 ? `${rows.length} rows loaded` : 'Choose CSV / Excel file'}
                  <input ref={fileRef} type="file" accept=".csv,.xls,.xlsx" className="hidden" onChange={handleFile} />
                </label>
              </div>

              {hint && <p className="text-sm text-gray-600">{hint}</p>}

              <div className="bg-gray-50 rounded-xl p-3">
                <p className="text-xs font-bold text-gray-500 mb-2">Expected columns:</p>
                <div className="flex flex-wrap gap-1.5">
                  {columns.map(c => (
                    <span
                      key={c.key}
                      className={cn(
                        'text-[10px] px-2 py-1 rounded-full font-medium',
                        c.required ? 'bg-brand/10 text-brand' : 'bg-gray-200 text-gray-500',
                      )}
                    >
                      {c.key} {c.required ? '*' : ''}
                    </span>
                  ))}
                </div>
              </div>

              {rows.length > 0 &&
                (() => {
                  const existingSet = new Set((existingNames || []).map(n => n.toLowerCase()));
                  const nameKey = headers.find(h => h.toLowerCase() === 'name') || headers[0];
                  const newCount = rows.filter(r => !existingSet.has((r[nameKey] || '').toLowerCase())).length;
                  const stockCount = rows.length - newCount;
                  return (
                    <>
                      {existingNames && stockCount > 0 && (
                        <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 flex items-center gap-2 text-sm">
                          <AlertCircle size={16} className="text-blue-600 shrink-0" />
                          <span className="text-blue-800">
                            <strong>{stockCount}</strong> {itemLabel} already exist — stock will be added.{' '}
                            <strong>{newCount}</strong> new will be created.
                          </span>
                        </div>
                      )}
                      <div className="border border-gray-200 rounded-xl overflow-hidden">
                        <div className="overflow-x-auto max-h-60">
                          <table className="w-full text-xs">
                            <thead>
                              <tr className="bg-gray-50 border-b border-gray-200">
                                <th className="px-3 py-2 text-left font-bold text-gray-500">#</th>
                                {existingNames && (
                                  <th className="px-3 py-2 text-left font-bold text-gray-500">Status</th>
                                )}
                                {headers.map(h => (
                                  <th key={h} className="px-3 py-2 text-left font-bold text-gray-500">
                                    {h}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {rows.slice(0, 10).map((row, i) => {
                                const isExisting = existingNames && existingSet.has((row[nameKey] || '').toLowerCase());
                                return (
                                  <tr
                                    key={i}
                                    className={cn(
                                      'border-b border-gray-50',
                                      errorRow === i ? 'bg-rose-50' : isExisting ? 'bg-blue-50/30' : '',
                                    )}
                                  >
                                    <td
                                      className={cn(
                                        'px-3 py-2',
                                        errorRow === i ? 'text-rose-600 font-bold' : 'text-gray-400',
                                      )}
                                    >
                                      {i + 2}
                                      {errorRow === i && ' ⚠️'}
                                    </td>
                                    {existingNames && (
                                      <td className="px-3 py-2">
                                        <span
                                          className={cn(
                                            'px-1.5 py-0.5 rounded-full text-[9px] font-bold',
                                            isExisting
                                              ? 'bg-blue-100 text-blue-700'
                                              : 'bg-emerald-100 text-emerald-700',
                                          )}
                                        >
                                          {isExisting ? '+STOCK' : 'NEW'}
                                        </span>
                                      </td>
                                    )}
                                    {headers.map(h => (
                                      <td
                                        key={h}
                                        className={cn('px-3 py-2', errorRow === i ? 'text-rose-700 font-medium' : '')}
                                      >
                                        {row[h] || '-'}
                                      </td>
                                    ))}
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                        {rows.length > 10 && (
                          <p className="text-xs text-gray-400 px-3 py-2 bg-gray-50 border-t">
                            ...and {rows.length - 10} more rows
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={handleImport}
                        disabled={importing}
                        className="w-full py-3 bg-brand text-white rounded-xl font-bold hover:bg-brand-dark disabled:opacity-60 flex items-center justify-center gap-2"
                      >
                        <Upload size={16} />{' '}
                        {importing
                          ? 'Importing...'
                          : `Import ${rows.length} ${itemLabel}${stockCount > 0 ? ` (${newCount} new, ${stockCount} restock)` : ''}`}
                      </button>
                    </>
                  );
                })()}

              {error && (
                <div className="bg-rose-50 border border-rose-200 rounded-xl p-3 flex items-start gap-2">
                  <AlertCircle size={16} className="text-rose-500 shrink-0 mt-0.5" />
                  <p className="text-sm text-rose-600">{error}</p>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
