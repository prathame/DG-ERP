import React, { useState, useEffect, useCallback, useRef } from 'react';
import { exportToCsv, formatDate, getTabLabel } from '../../lib/utils';
import { api } from '../../api';
import type { Warranty } from '../../types';
import { useToast, LoadingSpinner, DateRangeFilter, PaginationControls, AppModal } from '../../components/ui';
import { useDebounce } from '../../hooks/useDebounce';
import { CustomerCareSurface } from '../customer-care/CustomerCareSurface';
import { ReportLedger, ReportMetrics } from '../../../packages/design/reports';

export function WarrantyView({ user }: { user: { id: string; role?: string; vendorId?: string } | null }) {
  const { toast } = useToast();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [detailsWarranty, setDetailsWarranty] = useState<Warranty | null>(null);
  const [detailsForm, setDetailsForm] = useState({
    customerName: '',
    customerPhone: '',
    status: '' as string,
    replacedBarcode: '',
  });
  const [detailsSubmitting, setDetailsSubmitting] = useState(false);
  const [warranties, setWarranties] = useState<Warranty[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);
  const [statusFilter, setStatusFilter] = useState('All Status');
  const [formData, setFormData] = useState({ barcode: '', customerName: '', customerPhone: '' });
  const [submitting, setSubmitting] = useState(false);

  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const requestVersion = useRef(0);
  const pending = useRef(false);

  const vendorId = user?.role === 'Vendor' ? user?.vendorId : undefined;
  const [warrantyPage, setWarrantyPage] = useState(1);
  const [warrantyTotalPages, setWarrantyTotalPages] = useState(1);
  const [warrantyTotal, setWarrantyTotal] = useState(0);
  const [warrantyDateFilter, setWarrantyDateFilter] = useState({ range: 'all', from: '', to: '' });

  const loadWarranties = useCallback(
    (page = 1) => {
      const version = ++requestVersion.current;
      setLoading(true);
      setLoadError(null);
      return api.warranties
        .list({
          search: debouncedSearch || undefined,
          status: statusFilter !== 'All Status' ? statusFilter : undefined,
          vendorId,
          page,
          dateRange:
            warrantyDateFilter.range !== 'all' && warrantyDateFilter.range !== 'custom'
              ? warrantyDateFilter.range
              : undefined,
          dateFrom: warrantyDateFilter.range === 'custom' ? warrantyDateFilter.from : undefined,
          dateTo: warrantyDateFilter.range === 'custom' ? warrantyDateFilter.to : undefined,
        })
        .then(r => {
          if (version !== requestVersion.current) return;
          setWarranties(r.data);
          setWarrantyPage(r.page);
          setWarrantyTotalPages(r.totalPages);
          setWarrantyTotal(r.total);
        })
        .catch(error => {
          if (version === requestVersion.current)
            setLoadError(error instanceof Error ? error.message : 'Warranties could not load');
        })
        .finally(() => {
          if (version === requestVersion.current) setLoading(false);
        });
    },
    [debouncedSearch, statusFilter, vendorId, warrantyDateFilter],
  );
  useEffect(() => {
    void loadWarranties(1);
    return () => {
      requestVersion.current += 1;
    };
  }, [loadWarranties]);

  const refreshWarranties = () => loadWarranties(warrantyPage);

  const handleActivateWarranty = (e: React.FormEvent) => {
    e.preventDefault();
    if (pending.current || loading || loadError) return;
    pending.current = true;
    setSaveError(null);
    setSubmitting(true);
    api.warranties
      .create(formData)
      .then(() => {
        setIsModalOpen(false);
        setFormData({ barcode: '', customerName: '', customerPhone: '' });
        refreshWarranties();
        toast('Warranty activated successfully', 'success');
      })
      .catch(err => setSaveError(err.message || 'Activation failed'))
      .finally(() => {
        pending.current = false;
        setSubmitting(false);
      });
  };

  const openDetails = (w: Warranty) => {
    setSaveError(null);
    setDetailsWarranty(w);
    setDetailsForm({
      customerName: w.customerName || '',
      customerPhone: w.customerPhone || '',
      status: w.status,
      replacedBarcode: w.replacedBarcode ?? '',
    });
  };

  const handleDetailsSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailsWarranty || pending.current || loading || loadError) return;
    if (!detailsForm.customerName.trim()) {
      toast('Customer name is required', 'error');
      return;
    }
    if (!detailsForm.customerPhone.trim()) {
      toast('Customer phone is required', 'error');
      return;
    }
    pending.current = true;
    setSaveError(null);
    setDetailsSubmitting(true);
    api.warranties
      .update(detailsWarranty.id, {
        customerName: detailsForm.customerName.trim(),
        customerPhone: detailsForm.customerPhone.trim(),
        status: detailsForm.status,
        replacedBarcode: detailsForm.replacedBarcode || null,
      })
      .then(updated => {
        setDetailsWarranty(updated);
        setDetailsForm({
          customerName: updated.customerName || '',
          customerPhone: updated.customerPhone || '',
          status: updated.status,
          replacedBarcode: updated.replacedBarcode ?? '',
        });
        refreshWarranties();
        toast('Warranty updated', 'success');
      })
      .catch(err => setSaveError(err.message || 'Warranty update failed'))
      .finally(() => {
        pending.current = false;
        setDetailsSubmitting(false);
      });
  };

  const saving = submitting || detailsSubmitting;
  const unavailable = loading || !!loadError;
  const retry = (
    <div className="business-sheet accounts-register-controls" role="alert">
      <p className="record-field-error">{loadError}</p>
      <div className="business-actions">
        <button type="button" disabled={loading || saving} onClick={() => void refreshWarranties()}>
          Retry loading
        </button>
      </div>
    </div>
  );
  return (
    <>
      <CustomerCareSurface
        title={getTabLabel('warranty', 'Warranty')}
        description="Track product coverage, customer details and claims."
        summary={
          <>
            <section className="business-sheet care-balance">
              <p>Matching warranties</p>
              <strong>{loading ? 'Loading…' : loadError ? 'Unavailable' : warrantyTotal}</strong>
              <p className="record-field-hint">Warranties are also created when sales are recorded.</p>
              <div className="business-actions">
                <button
                  type="button"
                  className="business-primary"
                  disabled={unavailable || saving}
                  onClick={() => {
                    setSaveError(null);
                    setIsModalOpen(true);
                  }}
                >
                  Activate new warranty
                </button>
              </div>
            </section>
          </>
        }
        controls={
          <fieldset disabled={saving} className="voucher-editor-fields">
            <div className="catalog-toolbar">
              <label className="business-field">
                <span>Search warranties</span>
                <input
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Barcode or customer name"
                />
              </label>
              <label className="business-field">
                <span>Status</span>
                <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
                  <option>All Status</option>
                  <option>Active</option>
                  <option>Expired</option>
                  <option>Under Claim</option>
                </select>
              </label>
              <div className="business-actions">
                <button
                  type="button"
                  disabled={unavailable || !warranties.length}
                  onClick={() =>
                    exportToCsv(
                      warranties.map(w => ({
                        id: w.id,
                        barcode: w.barcode ?? w.id,
                        productName: w.productName ?? '',
                        customerName: w.customerName,
                        customerPhone: w.customerPhone,
                        activationDate: w.activationDate,
                        expiryDate: w.expiryDate,
                        status: w.status,
                      })),
                      'warranties',
                    )
                  }
                >
                  Export CSV
                </button>
              </div>
            </div>
            <DateRangeFilter
              className="care-date-filter"
              value={warrantyDateFilter}
              onChange={value => {
                setWarrantyDateFilter(value);
                setWarrantyPage(1);
              }}
            />
          </fieldset>
        }
      >
        {loading ? (
          <div className="business-empty" role="status">
            <LoadingSpinner /> Loading warranties…
          </div>
        ) : loadError ? (
          retry
        ) : (
          <ReportLedger
            title="Warranty register"
            columns={[
              { key: 'barcode', label: 'Barcode' },
              { key: 'customer', label: 'Customer' },
              { key: 'activation', label: 'Activation date' },
              { key: 'expiry', label: 'Expiry date' },
              { key: 'status', label: 'Status' },
              { key: 'actions', label: 'Actions' },
            ]}
            rows={warranties.map(w => ({
              id: w.id,
              cells: {
                barcode: w.barcode || w.id,
                customer: (
                  <>
                    {w.customerName}
                    <p className="record-field-hint">{w.customerPhone}</p>
                  </>
                ),
                activation: formatDate(w.activationDate),
                expiry: formatDate(w.expiryDate),
                status: w.status,
                actions: (
                  <div className="business-actions">
                    <button type="button" disabled={saving} onClick={() => openDetails(w)}>
                      View details
                    </button>
                  </div>
                ),
              },
            }))}
            empty="No warranties found for these filters."
          />
        )}
        {!loadError && (
          <fieldset disabled={loading || saving} className="voucher-editor-fields">
            <PaginationControls
              page={warrantyPage}
              totalPages={warrantyTotalPages}
              total={warrantyTotal}
              onPageChange={loadWarranties}
            />
          </fieldset>
        )}
      </CustomerCareSurface>
      {isModalOpen && (
        <AppModal
          title="Activate warranty"
          onClose={() => {
            if (!pending.current) setIsModalOpen(false);
          }}
          closeDisabled={saving}
          footer={
            <div className="business-actions">
              <button type="button" disabled={saving} onClick={() => setIsModalOpen(false)}>
                Cancel
              </button>
              <button type="submit" form="activate-warranty" disabled={saving || unavailable}>
                {submitting ? 'Activating…' : 'Activate warranty'}
              </button>
            </div>
          }
        >
          <form id="activate-warranty" onSubmit={handleActivateWarranty}>
            {saveError && (
              <p className="record-field-error" role="alert">
                {saveError}
              </p>
            )}
            {loadError && retry}
            <fieldset disabled={saving || unavailable} className="voucher-editor-fields record-editor-grid">
              <label className="business-field">
                <span>Barcode (scan or enter)</span>
                <input
                  value={formData.barcode}
                  autoComplete="off"
                  onChange={e => setFormData({ ...formData, barcode: e.target.value })}
                />
              </label>
              <label className="business-field">
                <span>Customer name</span>
                <input
                  required
                  value={formData.customerName}
                  onChange={e => setFormData({ ...formData, customerName: e.target.value })}
                />
              </label>
              <label className="business-field">
                <span>Phone number</span>
                <input
                  required
                  type="tel"
                  value={formData.customerPhone}
                  onChange={e => setFormData({ ...formData, customerPhone: e.target.value })}
                />
              </label>
            </fieldset>
          </form>
        </AppModal>
      )}
      {detailsWarranty && (
        <AppModal
          title="Warranty details"
          onClose={() => {
            if (!pending.current) setDetailsWarranty(null);
          }}
          closeDisabled={saving}
          footer={
            <div className="business-actions">
              <button type="button" disabled={saving} onClick={() => setDetailsWarranty(null)}>
                Close
              </button>
              <button type="submit" form="update-warranty" disabled={saving || unavailable}>
                {detailsSubmitting ? 'Saving…' : 'Save changes'}
              </button>
            </div>
          }
        >
          <div className="report-body">
            <ReportMetrics
              items={[
                { label: 'Product', value: detailsWarranty.productName || '—' },
                { label: 'Barcode', value: detailsWarranty.barcode || '—' },
                { label: 'Activation', value: formatDate(detailsWarranty.activationDate) },
                { label: 'Expiry', value: formatDate(detailsWarranty.expiryDate) },
              ]}
            />
            {detailsWarranty.replacedBarcode && <p>Current replacement: {detailsWarranty.replacedBarcode}</p>}
            <form id="update-warranty" onSubmit={handleDetailsSave}>
              {saveError && (
                <p className="record-field-error" role="alert">
                  {saveError}
                </p>
              )}
              {loadError && retry}
              <fieldset disabled={saving || unavailable} className="voucher-editor-fields record-editor-grid">
                <label className="business-field">
                  <span>Customer</span>
                  <input
                    required
                    value={detailsForm.customerName}
                    onChange={e => setDetailsForm({ ...detailsForm, customerName: e.target.value })}
                  />
                </label>
                <label className="business-field">
                  <span>Phone</span>
                  <input
                    required
                    value={detailsForm.customerPhone}
                    onChange={e => setDetailsForm({ ...detailsForm, customerPhone: e.target.value })}
                  />
                </label>
                <label className="business-field">
                  <span>Status</span>
                  <select
                    value={detailsForm.status}
                    onChange={e => setDetailsForm({ ...detailsForm, status: e.target.value })}
                  >
                    {!['Active', 'Under Claim'].includes(detailsForm.status) && (
                      <option value={detailsForm.status}>{detailsForm.status}</option>
                    )}
                    <option value="Active">Active</option>
                    <option value="Under Claim">Under Claim (Under Repair)</option>
                  </select>
                </label>
                <label className="business-field">
                  <span>Replaced barcode</span>
                  <input
                    value={detailsForm.replacedBarcode}
                    onChange={e => setDetailsForm({ ...detailsForm, replacedBarcode: e.target.value })}
                    placeholder="New barcode if item replaced"
                  />
                </label>
              </fieldset>
            </form>
          </div>
        </AppModal>
      )}
    </>
  );
}
