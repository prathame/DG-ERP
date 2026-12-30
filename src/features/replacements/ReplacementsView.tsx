import React, { useState, useEffect, useCallback, useRef } from 'react';
import { exportToCsv, formatDate, getTabLabel } from '../../lib/utils';
import { api, ReplacementRecord } from '../../api';
import { useToast, LoadingSpinner, AppModal } from '../../components/ui';

import { CustomerCareSurface } from '../customer-care/CustomerCareSurface';
import { ReportLedger } from '../../../packages/design/reports';

export function ReplacementsView({ user }: { user: { id: string; role?: string; vendorId?: string } | null }) {
  const { toast } = useToast();
  const userVendorId = user?.role === 'Vendor' ? user?.vendorId : undefined;
  const [replacements, setReplacements] = useState<ReplacementRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    oldBarcode: '',
    newBarcode: '',
    customerName: '',
    customerPhone: '',
    replacedDate: new Date().toISOString().slice(0, 10),
    reason: '',
  });
  const [oldBarcodeValidation, setOldBarcodeValidation] = useState<{
    valid: boolean;
    vendorId?: string;
    vendorName?: string;
    productName?: string | null;
    error?: string;
    customerName?: string;
    customerPhone?: string;
  } | null>(null);
  const [newBarcodeValidation, setNewBarcodeValidation] = useState<{ valid: boolean; error?: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [search, setSearch] = useState('');

  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [checkingOld, setCheckingOld] = useState(false);
  const [checkingNew, setCheckingNew] = useState(false);
  const requestVersion = useRef(0);
  const oldVersion = useRef(0);
  const newVersion = useRef(0);
  const pending = useRef(false);
  const invalidateChecks = () => {
    oldVersion.current += 1;
    newVersion.current += 1;
    setOldBarcodeValidation(null);
    setNewBarcodeValidation(null);
    setCheckingOld(false);
    setCheckingNew(false);
  };
  const close = () => {
    if (pending.current) return;
    invalidateChecks();
    setModalOpen(false);
  };
  const load = useCallback(() => {
    const version = ++requestVersion.current;
    setLoading(true);
    setLoadError(null);
    return api.replacements
      .list(userVendorId)
      .then(rows => {
        if (version === requestVersion.current) setReplacements(rows);
      })
      .catch(error => {
        if (version === requestVersion.current)
          setLoadError(error instanceof Error ? error.message : 'Replacements could not load');
      })
      .finally(() => {
        if (version === requestVersion.current) setLoading(false);
      });
  }, [userVendorId]);
  useEffect(() => {
    void load();
    invalidateChecks();
    return () => {
      requestVersion.current += 1;
      oldVersion.current += 1;
      newVersion.current += 1;
    };
  }, [load]);

  const handleValidateOld = () => {
    if (pending.current) return;
    invalidateChecks();
    const code = form.oldBarcode.trim();
    if (!code) return;
    const version = oldVersion.current;
    setCheckingOld(true);
    api.replacements
      .validateOld(code, userVendorId)
      .then(result => {
        if (version !== oldVersion.current) return;
        setOldBarcodeValidation(result);
        if (result.valid)
          setForm(current => ({
            ...current,
            customerName:
              current.customerName === form.customerName
                ? (result.customerName ?? current.customerName)
                : current.customerName,
            customerPhone:
              current.customerPhone === form.customerPhone
                ? (result.customerPhone ?? current.customerPhone)
                : current.customerPhone,
          }));
      })
      .catch(() => {
        if (version === oldVersion.current) setOldBarcodeValidation({ valid: false, error: 'Validation failed' });
      })
      .finally(() => {
        if (version === oldVersion.current) setCheckingOld(false);
      });
  };
  const handleValidateNew = () => {
    if (pending.current) return;
    const version = ++newVersion.current;
    setNewBarcodeValidation(null);
    setCheckingNew(false);
    const code = form.newBarcode.trim();
    if (!code) return;
    const vendorIdToCheck = oldBarcodeValidation?.valid ? oldBarcodeValidation.vendorId : userVendorId;
    if (!vendorIdToCheck) {
      setNewBarcodeValidation({ valid: false, error: 'Verify old barcode first to get vendor' });
      return;
    }
    setCheckingNew(true);
    api.replacements
      .validateNew(code, vendorIdToCheck)
      .then(result => {
        if (version === newVersion.current) setNewBarcodeValidation({ valid: result.valid, error: result.error });
      })
      .catch(() => {
        if (version === newVersion.current) setNewBarcodeValidation({ valid: false, error: 'Validation failed' });
      })
      .finally(() => {
        if (version === newVersion.current) setCheckingNew(false);
      });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pending.current || checkingOld || checkingNew || loading || loadError) return;
    if (!form.oldBarcode.trim() || !form.newBarcode.trim() || !form.customerName.trim() || !form.customerPhone.trim()) {
      toast('Old barcode, new barcode, customer name and phone are required', 'error');
      return;
    }
    if (!oldBarcodeValidation?.valid) {
      toast('Please verify old barcode first', 'error');
      return;
    }
    if (!newBarcodeValidation?.valid) {
      toast('Please verify new barcode is allocated to the vendor', 'error');
      return;
    }
    pending.current = true;
    setSaveError(null);
    setSubmitting(true);
    api.replacements
      .create({
        oldBarcode: form.oldBarcode.trim(),
        newBarcode: form.newBarcode.trim(),
        customerName: form.customerName.trim(),
        customerPhone: form.customerPhone.trim(),
        replacedDate: form.replacedDate,
        reason: form.reason.trim() || undefined,
        vendorId: oldBarcodeValidation.vendorId,
      })
      .then(() => {
        setModalOpen(false);
        setForm({
          oldBarcode: '',
          newBarcode: '',
          customerName: '',
          customerPhone: '',
          replacedDate: new Date().toISOString().slice(0, 10),
          reason: '',
        });
        setOldBarcodeValidation(null);
        setNewBarcodeValidation(null);
        load();
        toast('Replacement recorded successfully', 'success');
      })
      .catch(err => setSaveError(err.message || 'Replacement failed'))
      .finally(() => {
        pending.current = false;
        setSubmitting(false);
      });
  };

  const filtered = search.trim()
    ? replacements.filter(
        r =>
          r.oldBarcode.toLowerCase().includes(search.toLowerCase()) ||
          r.newBarcode.toLowerCase().includes(search.toLowerCase()) ||
          (r.productName ?? '').toLowerCase().includes(search.toLowerCase()) ||
          (r.vendorName ?? '').toLowerCase().includes(search.toLowerCase()) ||
          r.customerName.toLowerCase().includes(search.toLowerCase()),
      )
    : replacements;

  const unavailable = loading || !!loadError;
  return (
    <>
      <CustomerCareSurface
        title={getTabLabel('replacements', 'Replacements')}
        description="Track damaged items and the replacement units given to customers."
        summary={
          <section className="business-sheet care-balance">
            <p>Matching replacements</p>
            <strong>{loading ? 'Loading…' : loadError ? 'Unavailable' : filtered.length}</strong>
            <p className="record-field-hint">
              Verify the damaged barcode and the new unit's vendor allocation before recording a replacement.
            </p>
            <div className="business-actions">
              <button
                type="button"
                className="business-primary"
                disabled={unavailable || submitting}
                onClick={() => {
                  invalidateChecks();
                  setSaveError(null);
                  setModalOpen(true);
                }}
              >
                Record replacement
              </button>
            </div>
          </section>
        }
        controls={
          <div className="catalog-toolbar">
            <label className="business-field">
              <span>Search replacements</span>
              <input
                value={search}
                onChange={event => setSearch(event.target.value)}
                placeholder="Barcode, product, vendor or customer"
              />
            </label>
            <div className="business-actions">
              <button
                type="button"
                disabled={unavailable || submitting || !filtered.length}
                onClick={() =>
                  exportToCsv(
                    filtered.map(row => ({
                      id: row.id,
                      oldBarcode: row.oldBarcode,
                      newBarcode: row.newBarcode,
                      vendorName: row.vendorName ?? '',
                      productName: row.productName ?? '',
                      customerName: row.customerName,
                      customerPhone: row.customerPhone,
                      replacedDate: row.replacedDate,
                      reason: row.reason ?? '',
                    })),
                    'replacements',
                  )
                }
              >
                Export CSV
              </button>
            </div>
          </div>
        }
      >
        {loading ? (
          <div className="business-empty" role="status">
            <LoadingSpinner /> Loading replacements…
          </div>
        ) : loadError ? (
          <div className="business-sheet accounts-register-controls" role="alert">
            <p className="record-field-error">{loadError}</p>
            <div className="business-actions">
              <button type="button" onClick={() => void load()}>
                Retry loading
              </button>
            </div>
          </div>
        ) : (
          <ReportLedger
            title="Replacement register"
            columns={[
              { key: 'old', label: 'Old barcode' },
              { key: 'new', label: 'New barcode' },
              { key: 'vendor', label: 'Vendor' },
              { key: 'product', label: 'Product' },
              { key: 'customer', label: 'Customer' },
              { key: 'date', label: 'Replaced date' },
              { key: 'reason', label: 'Reason' },
            ]}
            rows={filtered.map(row => ({
              id: row.id,
              cells: {
                old: (
                  <>
                    <s>{row.oldBarcode}</s>
                    <p className="record-field-hint">Replaced</p>
                  </>
                ),
                new: row.newBarcode,
                vendor: row.vendorName || '—',
                product: row.productName || '—',
                customer: (
                  <>
                    {row.customerName}
                    <p className="record-field-hint">{row.customerPhone}</p>
                  </>
                ),
                date: formatDate(row.replacedDate),
                reason: row.reason || '—',
              },
            }))}
            empty={search.trim() ? 'No replacements match this search.' : 'No replacements recorded yet.'}
          />
        )}
      </CustomerCareSurface>
      {modalOpen && (
        <AppModal
          title="Record replacement"
          subtitle="Verify both barcodes before saving."
          onClose={close}
          closeDisabled={submitting}
          footer={
            <div className="business-actions">
              <button type="button" disabled={submitting} onClick={close}>
                Cancel
              </button>
              <button
                type="submit"
                form="record-replacement"
                disabled={submitting || checkingOld || checkingNew || unavailable}
              >
                {submitting ? 'Saving…' : 'Save replacement'}
              </button>
            </div>
          }
        >
          <form id="record-replacement" onSubmit={handleSubmit}>
            {saveError && (
              <p className="record-field-error" role="alert">
                {saveError}
              </p>
            )}
            <fieldset disabled={submitting} className="voucher-editor-fields record-editor-grid">
              <div>
                <label className="business-field">
                  <span>Old barcode (damaged)</span>
                  <input
                    required
                    value={form.oldBarcode}
                    onChange={event => {
                      invalidateChecks();
                      setForm({ ...form, oldBarcode: event.target.value });
                    }}
                  />
                </label>
                <div className="business-actions">
                  <button type="button" disabled={checkingOld} onClick={handleValidateOld}>
                    {checkingOld ? 'Checking old barcode…' : 'Verify old barcode'}
                  </button>
                </div>
                {oldBarcodeValidation &&
                  (oldBarcodeValidation.valid ? (
                    <div role="status">
                      <p>Verified vendor: {oldBarcodeValidation.vendorName}</p>
                      {oldBarcodeValidation.productName && <p>{oldBarcodeValidation.productName}</p>}
                      {oldBarcodeValidation.customerName && (
                        <p>
                          Customer found: {oldBarcodeValidation.customerName} · {oldBarcodeValidation.customerPhone}
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="record-field-error" role="alert">
                      {oldBarcodeValidation.error}
                    </p>
                  ))}
              </div>
              <div>
                <label className="business-field">
                  <span>New barcode (replacement)</span>
                  <input
                    required
                    value={form.newBarcode}
                    onChange={event => {
                      newVersion.current += 1;
                      setCheckingNew(false);
                      setNewBarcodeValidation(null);
                      setForm({ ...form, newBarcode: event.target.value });
                    }}
                  />
                </label>
                <div className="business-actions">
                  <button type="button" disabled={checkingNew || checkingOld} onClick={handleValidateNew}>
                    {checkingNew ? 'Checking new barcode…' : 'Verify new barcode'}
                  </button>
                </div>
                {newBarcodeValidation && (
                  <p
                    role={newBarcodeValidation.valid ? 'status' : 'alert'}
                    className={newBarcodeValidation.valid ? 'record-field-hint' : 'record-field-error'}
                  >
                    {newBarcodeValidation.valid ? 'New barcode is allocated to vendor' : newBarcodeValidation.error}
                  </p>
                )}
              </div>
              <label className="business-field">
                <span>Customer name</span>
                <input
                  required
                  value={form.customerName}
                  onChange={event => setForm({ ...form, customerName: event.target.value })}
                />
              </label>
              <label className="business-field">
                <span>Customer phone</span>
                <input
                  required
                  value={form.customerPhone}
                  onChange={event => setForm({ ...form, customerPhone: event.target.value })}
                />
              </label>
              <label className="business-field">
                <span>Replaced date</span>
                <input
                  type="date"
                  required
                  value={form.replacedDate}
                  onChange={event => setForm({ ...form, replacedDate: event.target.value })}
                />
              </label>
              <label className="business-field">
                <span>Reason (optional)</span>
                <input value={form.reason} onChange={event => setForm({ ...form, reason: event.target.value })} />
              </label>
            </fieldset>
          </form>
        </AppModal>
      )}
    </>
  );
}
