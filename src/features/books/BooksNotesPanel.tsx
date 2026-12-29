import { BooksReportSurface } from './BooksReportSurface';
import { ReportLedger } from '../../../packages/design/reports';
import React, { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { fetchApi } from '../../api';
import { LoadingSpinner } from '../../components/ui';
import { CreateVoucherModal } from './CreateVoucherModal';

function money(n: number) {
  return n.toLocaleString('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: 2 });
}

interface NoteRow {
  id: string;
  voucherType: string;
  voucherDate: string;
  voucherNumber?: string | null;
  partyName?: string | null;
  contraName?: string | null;
  amount: number;
  narration?: string | null;
}

function typeLabel(t: string) {
  if (t === 'credit_note') return 'Credit note';
  if (t === 'debit_note') return 'Debit note';
  return t;
}

export function BooksNotesPanel({ onOpenVoucher }: { onOpenVoucher: (voucherId: string) => void }) {
  const [rows, setRows] = useState<NoteRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const requestVersion = React.useRef(0);
  const [initialType, setInitialType] = useState<'credit_note' | 'debit_note'>('credit_note');

  const load = useCallback(async () => {
    const version = ++requestVersion.current;
    setLoading(true);
    setError(null);
    try {
      const [cn, dn] = await Promise.all([
        fetchApi<NoteRow[]>('/books/vouchers?type=credit_note'),
        fetchApi<NoteRow[]>('/books/vouchers?type=debit_note'),
      ]);
      const merged = [...(Array.isArray(cn) ? cn : []), ...(Array.isArray(dn) ? dn : [])].sort((a, b) => {
        const d = String(b.voucherDate).localeCompare(String(a.voucherDate));
        if (d !== 0) return d;
        return String(b.voucherNumber || '').localeCompare(String(a.voucherNumber || ''));
      });
      if (version === requestVersion.current) setRows(merged);
    } catch (e) {
      if (version === requestVersion.current)
        setError(e instanceof Error ? e.message : 'Failed to load credit/debit notes');
    } finally {
      if (version === requestVersion.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    return () => {
      requestVersion.current += 1;
    };
  }, [load]);

  const total = rows.reduce((s, r) => s + (r.amount || 0), 0);

  return (
    <BooksReportSurface>
      <header className="business-sheet accounts-register-controls">
        <h3>Books credit and debit notes</h3>
        <p className="record-field-hint">Sales returns and extra charges posted to party and sales ledgers.</p>
        <div className="business-actions">
          <button
            type="button"
            onClick={() => {
              setInitialType('credit_note');
              setCreateOpen(true);
            }}
          >
            <Plus size={16} aria-hidden="true" />
            Credit note
          </button>
          <button
            type="button"
            onClick={() => {
              setInitialType('debit_note');
              setCreateOpen(true);
            }}
          >
            <Plus size={16} aria-hidden="true" />
            Debit note
          </button>
        </div>
      </header>
      {error && (
        <div className="business-sheet accounts-register-controls" role="alert">
          <p className="record-field-error">{error}</p>
          <div className="business-actions">
            <button type="button" onClick={() => void load()}>
              Retry loading
            </button>
          </div>
        </div>
      )}
      {loading ? (
        <div className="business-empty" role="status">
          <LoadingSpinner />
          <span>Loading notes…</span>
        </div>
      ) : (
        !error && (
          <ReportLedger
            title="Credit / debit notes"
            empty="No credit or debit notes yet"
            columns={[
              { key: 'number', label: 'Note' },
              { key: 'date', label: 'Date' },
              { key: 'type', label: 'Type' },
              { key: 'party', label: 'Party' },
              { key: 'contra', label: 'Contra' },
              { key: 'amount', label: 'Amount', numeric: true },
              { key: 'narration', label: 'Narration' },
            ]}
            rows={rows.map(row => ({
              id: row.id,
              cells: {
                number: (
                  <div className="business-actions">
                    <button
                      type="button"
                      onClick={() => onOpenVoucher(row.id)}
                      aria-label={`Open ${typeLabel(row.voucherType)} ${row.voucherNumber || ''}`}
                    >
                      {row.voucherNumber || 'View note'}
                    </button>
                  </div>
                ),
                date: row.voucherDate,
                type: typeLabel(row.voucherType),
                party: row.partyName || '—',
                contra: row.contraName || '—',
                amount: money(row.amount),
                narration: row.narration || '—',
              },
            }))}
            footer={{ number: `${rows.length} note${rows.length === 1 ? '' : 's'}`, amount: money(total) }}
          />
        )
      )}
      {createOpen && (
        <CreateVoucherModal initialType={initialType} onClose={() => setCreateOpen(false)} onCreated={load} />
      )}
    </BooksReportSurface>
  );
}
