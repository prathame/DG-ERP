import React, { useEffect, useRef, useState } from 'react';
import { FileUp } from 'lucide-react';
import { session } from '../../lib/session';
import { resolveApiUrl } from '../../platforms/shared';
import { ensureCorrelationId } from '../../lib/logger';
import { appClientHeader } from '../../lib/deviceId';
import { serviceCloudClientHeader } from '../../platforms/service-cloud/mode';
import { useTranslation } from '../../i18n';
import { fetchApi } from '../../api';
import { BooksReportSurface } from './BooksReportSurface';
import { ReportLedger } from '../../../packages/design/reports';
import { BooksPeriodLockPanel } from './BooksPeriodLockPanel';

export interface MiracleImportIssue {
  stage: string;
  message: string;
  externalRef?: string;
  row?: number;
}

export interface MiracleImportCoverageBucket {
  source: number;
  imported: number;
  skipped: number;
  skipReason?: string;
}

export interface MiracleImportCoverage {
  parties: MiracleImportCoverageBucket;
  products: MiracleImportCoverageBucket;
  salesInvoices: MiracleImportCoverageBucket;
  cashIncomeInvoices: MiracleImportCoverageBucket;
  partyCash: MiracleImportCoverageBucket;
  creditNotes: MiracleImportCoverageBucket;
  debitNotes: MiracleImportCoverageBucket;
  nonPartyCashSkipped: number;
  journalsBooksOnly: number;
  /** @deprecated prefer quotations — kept for older import payloads */
  estimatesBooksOnly?: number;
  quotations: MiracleImportCoverageBucket;
  purchases: MiracleImportCoverageBucket;
  /** @deprecated prefer purchases.skipped — kept for older import payloads */
  purchasesBooksOnly?: number;
  purchaseReturns: MiracleImportCoverageBucket;
  /** @deprecated prefer purchaseReturns.skipped — kept for older import payloads */
  purchaseReturnsSkipped?: number;
  contraBooksOnly: number;
  unsupportedVouchersBooksOnly: number;
  unallocatedAdvances: number;
  billMatchedPayments: number;
}

export interface MiracleImportUploadResult {
  jobId: string;
  summary: Record<string, unknown>;
  errors: MiracleImportIssue[];
  warnings: MiracleImportIssue[];
}

export function summaryCount(s: Record<string, unknown> | undefined, key: string): number {
  const v = s?.[key];
  return typeof v === 'number' ? v : Number(v) || 0;
}

export function parseCoverage(s: Record<string, unknown> | undefined): MiracleImportCoverage | null {
  const raw = s?.coverage;
  if (!raw || typeof raw !== 'object') return null;
  const c = raw as Partial<MiracleImportCoverage>;
  const bucket = (b: MiracleImportCoverageBucket | undefined): MiracleImportCoverageBucket => ({
    source: Number(b?.source) || 0,
    imported: Number(b?.imported) || 0,
    skipped: Number(b?.skipped) || 0,
    skipReason: b?.skipReason,
  });
  return {
    parties: bucket(c.parties),
    products: bucket(c.products),
    salesInvoices: bucket(c.salesInvoices),
    cashIncomeInvoices: bucket(c.cashIncomeInvoices),
    partyCash: bucket(c.partyCash),
    creditNotes: bucket(c.creditNotes),
    debitNotes: bucket(c.debitNotes),
    nonPartyCashSkipped: Number(c.nonPartyCashSkipped) || 0,
    journalsBooksOnly: Number(c.journalsBooksOnly) || 0,
    quotations: c.quotations
      ? bucket(c.quotations)
      : {
          source: Number(c.estimatesBooksOnly) || 0,
          imported: 0,
          skipped: Number(c.estimatesBooksOnly) || 0,
        },
    estimatesBooksOnly: Number(c.estimatesBooksOnly) || Number(c.quotations?.skipped) || 0,
    purchases: c.purchases
      ? bucket(c.purchases)
      : { source: 0, imported: 0, skipped: Number(c.purchasesBooksOnly) || 0 },
    purchaseReturns: c.purchaseReturns
      ? bucket(c.purchaseReturns)
      : { source: 0, imported: 0, skipped: Number(c.purchaseReturnsSkipped) || 0 },
    purchaseReturnsSkipped: Number((c.purchaseReturns ? c.purchaseReturns.skipped : c.purchaseReturnsSkipped) || 0),
    contraBooksOnly: Number(c.contraBooksOnly) || 0,
    unsupportedVouchersBooksOnly: Number(c.unsupportedVouchersBooksOnly) || 0,
    unallocatedAdvances: Number(c.unallocatedAdvances) || 0,
    billMatchedPayments: Number(c.billMatchedPayments) || 0,
  };
}

export function formatMiracleIssue(issue: MiracleImportIssue): string {
  const bits = [issue.message];
  if (issue.externalRef) bits.push(`(${issue.externalRef})`);
  if (issue.row != null) bits.push(`row ${issue.row}`);
  if (issue.stage) bits.push(`[${issue.stage}]`);
  return bits.join(' ');
}

export async function uploadMiracleFile(file: File): Promise<MiracleImportUploadResult> {
  const token = session.getToken();
  const tenantId = session.getTenantId();
  const form = new FormData();
  form.append('file', file);
  const headers: Record<string, string> = {
    'X-Correlation-ID': ensureCorrelationId(),
    'X-DG-Client': serviceCloudClientHeader() || appClientHeader(),
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (tenantId) headers['X-Tenant-ID'] = tenantId;

  const res = await fetch(resolveApiUrl('/api/books/import/miracle'), {
    method: 'POST',
    headers,
    body: form,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((body as { error?: string }).error || 'Import failed');
  const parsed = body as {
    jobId: string;
    summary: Record<string, unknown>;
    errors?: MiracleImportIssue[];
    warnings?: MiracleImportIssue[];
  };
  return {
    jobId: parsed.jobId,
    summary: parsed.summary || {},
    errors: Array.isArray(parsed.errors) ? parsed.errors : [],
    warnings: Array.isArray(parsed.warnings) ? parsed.warnings : [],
  };
}

export function MiracleImportIssues({
  errors,
  warnings,
}: {
  errors: MiracleImportIssue[];
  warnings: MiracleImportIssue[];
}) {
  const { t } = useTranslation();
  return (
    <>
      {errors.length > 0 && (
        <div className="business-sheet accounts-register-controls record-field-error" role="alert">
          <p className="font-semibold">
            {errors.length} {t('masters.importRowErrors')}
          </p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {errors.map((issue, i) => (
              <li key={`err-${i}`}>{formatMiracleIssue(issue)}</li>
            ))}
          </ul>
        </div>
      )}
      {warnings.length > 0 && (
        <div className="business-sheet accounts-register-controls" role="status">
          <p className="font-semibold">
            {warnings.length} {t('masters.importWarnings')}
          </p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {warnings.map((issue, i) => (
              <li key={`warn-${i}`}>{formatMiracleIssue(issue)}</li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

export function MiracleImportCoverageTable({ coverage }: { coverage: MiracleImportCoverage }) {
  const { t } = useTranslation();
  const rows: Array<{
    key: string;
    label: string;
    source: number;
    imported: number;
    skipped: number;
    note?: string;
  }> = [
    {
      key: 'parties',
      label: t('masters.importCoverageParties'),
      ...coverage.parties,
      note: coverage.parties.skipReason,
    },
    {
      key: 'products',
      label: t('masters.importCoverageProducts'),
      ...coverage.products,
      note: coverage.products.skipReason,
    },
    {
      key: 'sales',
      label: t('masters.importCoverageSales'),
      ...coverage.salesInvoices,
      note: coverage.salesInvoices.skipReason,
    },
    {
      key: 'quotations',
      label: t('masters.importCoverageQuotations'),
      ...coverage.quotations,
      note: coverage.quotations.skipReason,
    },
    {
      key: 'cashIncome',
      label: t('masters.importCoverageCashIncome'),
      ...coverage.cashIncomeInvoices,
      note: coverage.cashIncomeInvoices.skipReason,
    },
    {
      key: 'partyCash',
      label: t('masters.importCoveragePartyCash'),
      ...coverage.partyCash,
      note: coverage.partyCash.skipReason,
    },
    {
      key: 'creditNotes',
      label: t('masters.importCoverageCreditNotes'),
      ...coverage.creditNotes,
      note: coverage.creditNotes.skipReason,
    },
    {
      key: 'debitNotes',
      label: t('masters.importCoverageDebitNotes'),
      ...coverage.debitNotes,
      note: coverage.debitNotes.skipReason,
    },
    {
      key: 'purchases',
      label: t('masters.importCoveragePurchases'),
      ...coverage.purchases,
      note: coverage.purchases.skipReason,
    },
    {
      key: 'purchaseReturns',
      label: t('masters.importCoveragePurchaseReturnsStock'),
      ...coverage.purchaseReturns,
      note: coverage.purchaseReturns.skipReason,
    },
  ];

  return (
    <BooksReportSurface>
      <ReportLedger
        title={t('masters.importCoverageTitle')}
        summary={t('masters.importCoverageSubtitle')}
        columns={[
          { key: 'category', label: t('masters.importCoverageCol') },
          { key: 'source', label: t('masters.importCoverageSource'), numeric: true },
          { key: 'imported', label: t('masters.importCoverageImported'), numeric: true },
          { key: 'skipped', label: t('masters.importCoverageSkipped'), numeric: true },
        ]}
        rows={rows.map(row => ({
          id: row.key,
          cells: {
            category: (
              <>
                {row.label}
                {row.note && row.skipped > 0 ? <p className="record-field-hint">{row.note}</p> : null}
              </>
            ),
            source: row.source,
            imported: row.imported,
            skipped: row.skipped,
          },
        }))}
      />
      {(coverage.nonPartyCashSkipped > 0 ||
        coverage.journalsBooksOnly > 0 ||
        coverage.quotations.skipped > 0 ||
        coverage.purchases.skipped > 0 ||
        coverage.purchaseReturns.skipped > 0 ||
        coverage.contraBooksOnly > 0 ||
        coverage.unsupportedVouchersBooksOnly > 0 ||
        coverage.unallocatedAdvances > 0 ||
        coverage.billMatchedPayments > 0) && (
        <ul className="business-sheet accounts-register-controls record-field-hint">
          {coverage.purchaseReturns.skipped > 0 && (
            <li>
              {coverage.purchaseReturns.skipped} {t('masters.importCoveragePurchaseReturns')}
            </li>
          )}
          {coverage.purchases.skipped > 0 && (
            <li>
              {coverage.purchases.skipped} {t('masters.importCoveragePurchasesBooks')}
            </li>
          )}
          {coverage.quotations.skipped > 0 && (
            <li>
              {coverage.quotations.skipped} {t('masters.importCoverageEstimates')}
            </li>
          )}
          {coverage.journalsBooksOnly > 0 && (
            <li>
              {coverage.journalsBooksOnly} {t('masters.importCoverageJournals')}
            </li>
          )}
          {coverage.contraBooksOnly > 0 && (
            <li>
              {coverage.contraBooksOnly} {t('masters.importCoverageContraBooks')}
            </li>
          )}
          {coverage.unsupportedVouchersBooksOnly > 0 && (
            <li>
              {coverage.unsupportedVouchersBooksOnly} {t('masters.importCoverageUnsupported')}
            </li>
          )}
          {coverage.nonPartyCashSkipped > 0 && (
            <li>
              {coverage.nonPartyCashSkipped} {t('masters.importCoverageNonPartyCash')}
            </li>
          )}
          {coverage.unallocatedAdvances > 0 && (
            <li>
              {coverage.unallocatedAdvances} {t('masters.importCoverageAdvances')}
            </li>
          )}
          {coverage.billMatchedPayments > 0 && (
            <li>
              {coverage.billMatchedPayments} {t('masters.importCoverageBillMatched')}
            </li>
          )}
        </ul>
      )}
    </BooksReportSurface>
  );
}

function formatPaymentsByMethod(s: Record<string, unknown>): string {
  const raw = s.paymentsByMethod;
  if (!raw || typeof raw !== 'object') return '';
  const parts = Object.entries(raw as Record<string, unknown>)
    .filter(([, n]) => Number(n) > 0)
    .map(([method, n]) => `${method}: ${Number(n)}`)
    .sort();
  return parts.length ? ` · ${parts.join(', ')}` : '';
}

function buildSuccessMessage(s: Record<string, unknown>, warnings: MiracleImportIssue[]): string {
  const cov = parseCoverage(s);
  const expectedBooksOnly =
    (cov?.journalsBooksOnly || 0) +
    (cov?.contraBooksOnly || 0) +
    (cov?.nonPartyCashSkipped || 0) +
    (cov?.unallocatedAdvances || 0);
  const problemBooksOnly =
    (cov?.purchaseReturns.skipped || 0) +
    (cov?.purchases.skipped || 0) +
    (cov?.quotations.skipped || 0) +
    (cov?.unsupportedVouchersBooksOnly || 0);
  const base =
    `Imported ${String(s.companyName || 'company')} into Dhandho: ` +
    `${summaryCount(s, 'vendors')} parties, ${summaryCount(s, 'opsProducts')} products, ` +
    `${summaryCount(s, 'invoices')} invoices, ${summaryCount(s, 'quotations')} quotes, ` +
    `${summaryCount(s, 'vendorPayments') + summaryCount(s, 'invoicePayments')} payments` +
    formatPaymentsByMethod(s) +
    ` (Books: ${summaryCount(s, 'ledgers')} ledgers, ${summaryCount(s, 'vouchers')} vouchers).`;
  if (warnings.length > 0 || problemBooksOnly > 0) {
    return `${base} Some Miracle rows need attention — see coverage and warnings.`;
  }
  if (expectedBooksOnly > 0) {
    return `${base} See coverage for Books-only rows (expenses, journals, advances). Paid / remaining is on each invoice under Collections.`;
  }
  return `${base} Paid / remaining is on each invoice under Collections.`;
}

/** Shared Miracle CMP upload UI — used by Books and Masters → Import data. */
export function MiracleImportPanel({
  onComplete,
}: {
  onComplete?: (result: MiracleImportUploadResult) => void | Promise<void>;
}) {
  const { t } = useTranslation();
  const [importing, setImporting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<MiracleImportIssue[]>([]);
  const [warnings, setWarnings] = useState<MiracleImportIssue[]>([]);
  const [coverage, setCoverage] = useState<MiracleImportCoverage | null>(null);
  const [lockDate, setLockDate] = useState<string | null>(null);
  const [lockError, setLockError] = useState<string | null>(null);
  const [lockLoading, setLockLoading] = useState(true);
  const [lockRetry, setLockRetry] = useState(0);
  const [refreshPending, setRefreshPending] = useState(false);
  const pending = useRef(false);
  const completed = useRef<MiracleImportUploadResult | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLockLoading(true);
    setLockError(null);
    fetchApi<{ lockDate?: string | null }>('/books/summary')
      .then(s => {
        if (!cancelled) setLockDate(s.lockDate || null);
      })
      .catch(e => {
        if (!cancelled) setLockError(e instanceof Error ? e.message : 'Failed to load period lock');
      })
      .finally(() => {
        if (!cancelled) setLockLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [lockRetry]);

  const onFile = async (file: File | null) => {
    if (pending.current || (!file && !completed.current)) return;
    pending.current = true;
    setImporting(true);
    setError(null);
    try {
      if (!completed.current && file) {
        setMessage(null);
        setErrors([]);
        setWarnings([]);
        setCoverage(null);
        const result = await uploadMiracleFile(file);
        completed.current = result;
        setMessage(buildSuccessMessage(result.summary || {}, result.warnings));
        setErrors(result.errors);
        setWarnings(result.warnings);
        setCoverage(parseCoverage(result.summary));
      }
      await onComplete?.(completed.current!);
      completed.current = null;
      setRefreshPending(false);
      setLockRetry(value => value + 1);
    } catch (e) {
      setRefreshPending(!!completed.current);
      setError(
        completed.current
          ? 'Import completed, but the workspace could not refresh. Retry refresh without uploading the file again.'
          : e instanceof Error
            ? e.message
            : t('masters.importFailed'),
      );
    } finally {
      pending.current = false;
      setImporting(false);
    }
  };

  return (
    <BooksReportSurface>
      {lockLoading ? (
        <p role="status">Loading period lock…</p>
      ) : lockError ? (
        <div className="business-sheet accounts-register-controls" role="alert">
          <p className="record-field-error">{lockError}</p>
          <div className="business-actions">
            <button type="button" onClick={() => setLockRetry(value => value + 1)}>
              Retry period lock
            </button>
          </div>
        </div>
      ) : (
        <BooksPeriodLockPanel lockDate={lockDate} onChanged={setLockDate} />
      )}
      <section
        className="business-sheet accounts-register-controls"
        aria-label={t('masters.importMiracleTitle')}
        aria-busy={importing}
      >
        <FileUp size={28} aria-hidden="true" />
        <h2>{t('masters.importMiracleTitle')}</h2>
        <p className="record-field-hint">{t('masters.importMiracleBody')}</p>
        <label className="business-field">
          <span>{importing ? t('masters.importing') : t('masters.importChooseFile')}</span>
          <input
            type="file"
            accept=".rar,.zip,application/zip,application/x-rar-compressed"
            disabled={importing || refreshPending}
            onChange={e => {
              const file = e.target.files?.[0] || null;
              e.target.value = '';
              void onFile(file);
            }}
          />
        </label>
        {refreshPending && (
          <div className="business-actions">
            <button type="button" disabled={importing} onClick={() => void onFile(null)}>
              {importing ? 'Refreshing…' : 'Retry refresh'}
            </button>
          </div>
        )}
      </section>
      {message && (
        <p className="business-sheet accounts-register-controls" role="status">
          {message}
        </p>
      )}
      {error && (
        <p className="business-sheet accounts-register-controls record-field-error" role="alert">
          {error}
        </p>
      )}
      {coverage && <MiracleImportCoverageTable coverage={coverage} />}
      <MiracleImportIssues errors={errors} warnings={warnings} />
    </BooksReportSurface>
  );
}
