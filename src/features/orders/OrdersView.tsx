import { WebDocumentEditor } from '../../../apps/web/features/billing/WebDocumentEditor';
import { DesktopDocumentEditor } from '../../../apps/desktop/src/features/billing/DesktopDocumentEditor';
import { MobileDocumentEditor } from '../../../apps/mobile/src/features/billing/MobileDocumentEditor';
import { MobileOrderItems } from '../../../apps/mobile/src/features/orders/MobileOrderItems';
import { WebRecordDirectory } from '../../../apps/web/features/masters/WebRecordDirectory';
import { DesktopRecordDirectory } from '../../../apps/desktop/src/features/masters/DesktopRecordDirectory';
import { MobileRecordDirectory } from '../../../apps/mobile/src/features/masters/MobileRecordDirectory';
import { WebBillingDocumentList } from '../../../apps/web/features/billing/WebBillingDocumentList';
import { DesktopBillingDocumentList } from '../../../apps/desktop/src/features/billing/DesktopBillingDocumentList';
import { MobileBillingDocumentList } from '../../../apps/mobile/src/features/billing/MobileBillingDocumentList';
import { isMobileAppShell, isElectronAppShell } from '../../lib/mobileAppShell';
import type { BillingDocumentRow } from '../../../packages/design/billingDocuments';
import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Plus, Check, X, Truck, Trash2, Search, Upload } from 'lucide-react';
import { cn, formatDate } from '../../lib/utils';
import { api, fetchApi } from '../../api';
import type { Product, Vendor } from '../../types';
import { useToast, LoadingSpinner, MobilePillTabs, MobileFab, AppModal } from '../../components/ui';
import { useEscapeKey } from '../../lib/useEscapeKey';
import { useConfirm } from '../../hooks/useConfirm';
import { reportActionFailed } from '../../lib/reportActionFailure';
import { CsvImport } from '../../components/ui/CsvImport';
import { importOrdersFromRows, ORDER_IMPORT_COLUMNS } from '../../lib/documentImport';

interface Order {
  id: string;
  orderNumber: string;
  vendorId?: string;
  vendorName?: string;
  customerName?: string;
  customerPhone?: string;
  customerGstNumber?: string;
  orderDate: string;
  requiredDate?: string;
  status: string;
  items: {
    productId: string;
    productName: string;
    quantity: number;
    price: number;
    discountPercent: number;
    withGst: boolean;
    lineNet: number;
    lineGst: number;
    lineTotal: number;
  }[];
  subtotal: number;
  gstRate: number;
  gstAmount: number;
  total: number;
  notes?: string;
  fulfilledBatchId?: string;
}

export function OrdersView() {
  const { toast } = useToast();
  const { confirm, ConfirmRenderer } = useConfirm();
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Order | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailReload, setDetailReload] = useState(0);
  const [itemSearch, setItemSearch] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const backFromOrder = () => {
    if (actionBusy) return;
    setSelectedId(null);
    setSelected(null);
    setItemSearch('');
  };
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'all' | 'Pending' | 'Confirmed' | 'Fulfilled' | 'Cancelled'>('all');
  const [searchText, setSearchText] = useState('');
  const [csvImportOpen, setCsvImportOpen] = useState(false);

  const [form, setForm] = useState({
    vendorId: '',
    customerName: '',
    customerPhone: '',
    customerGstNumber: '',
    date: new Date().toISOString().slice(0, 10),
    requiredDate: '',
    notes: '',
  });
  const [rows, setRows] = useState<
    { productId: string; quantity: number; customPrice: string; discount: number; withGst: boolean }[]
  >([{ productId: '', quantity: 1, customPrice: '', discount: 0, withGst: true }]);

  useEscapeKey(() => {
    if (csvImportOpen) {
      setCsvImportOpen(false);
      return true;
    }
    if (modalOpen) {
      setModalOpen(false);
      return true;
    }
    if (selectedId) {
      backFromOrder();
      return true;
    }
    return false;
  });

  const load = () => {
    setLoadError(null);
    Promise.all([fetchApi<Order[]>('/orders'), api.products.list(), api.vendors.list()])
      .then(([o, p, v]) => {
        setOrders(o);
        setProducts(p);
        setVendors(v);
      })
      .catch(err => setLoadError(err.message || 'Failed to load'))
      .finally(() => setLoading(false));
  };
  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    let active = true;
    setDetailLoading(true);
    setDetailError(null);
    setSelected(null);
    fetchApi<Order>(`/orders/${selectedId}`)
      .then(order => {
        if (active) setSelected(order);
      })
      .catch(error => {
        if (active) setDetailError(error instanceof Error ? error.message : 'Unable to load this order');
      })
      .finally(() => {
        if (active) setDetailLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedId, detailReload]);

  const defaultGstRate = 18;
  const totals = rows.reduce(
    (acc, r) => {
      const p = products.find(x => x.id === r.productId);
      const price = r.customPrice ? parseFloat(r.customPrice) : (p?.price ?? 0);
      const gross = price * (r.quantity || 0);
      const disc = Math.round((gross * (r.discount || 0)) / 100);
      const net = gross - disc;
      const gst = r.withGst ? Math.round((net * defaultGstRate) / 100) : 0;
      acc.net += net;
      acc.gst += gst;
      acc.total += net + gst;
      acc.items += r.quantity || 0;
      return acc;
    },
    { net: 0, gst: 0, total: 0, items: 0 },
  );

  const handleCreate = async () => {
    if (submitting) return;
    const validRows = rows.filter(r => r.productId && r.quantity > 0);
    if (validRows.length === 0) {
      toast('Add at least one product', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await fetchApi('/orders', {
        method: 'POST',
        body: JSON.stringify({
          vendorId: form.vendorId || undefined,
          customerName: form.customerName || undefined,
          customerPhone: form.customerPhone || undefined,
          customerGstNumber: form.customerGstNumber || undefined,
          orderDate: form.date,
          requiredDate: form.requiredDate || undefined,
          gstRate: defaultGstRate,
          notes: form.notes || undefined,
          items: validRows.map(r => ({
            productId: r.productId,
            quantity: r.quantity,
            customPrice: r.customPrice ? parseFloat(r.customPrice) : undefined,
            discountPercent: r.discount > 0 ? r.discount : undefined,
            withGst: r.withGst,
          })),
        }),
      });
      setModalOpen(false);
      setForm({
        vendorId: '',
        customerName: '',
        customerPhone: '',
        customerGstNumber: '',
        date: new Date().toISOString().slice(0, 10),
        requiredDate: '',
        notes: '',
      });
      setRows([{ productId: '', quantity: 1, customPrice: '', discount: 0, withGst: true }]);
      load();
      toast('Order created', 'success');
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const updateStatus = async (id: string, status: string) => {
    if (actionBusy) return;
    setActionBusy(true);
    try {
      await fetchApi(`/orders/${id}/status`, { method: 'PUT', body: JSON.stringify({ status }) });
      load();
      if (selectedId === id) setDetailReload(value => value + 1);
      toast(`Order ${status.toLowerCase()}`, 'success');
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setActionBusy(false);
    }
  };

  const fulfillOrder = async (id: string) => {
    if (actionBusy) return;
    setActionBusy(true);
    try {
      if (
        !(await confirm({
          title: 'Fulfill Order',
          message: 'This will deduct stock and create a distribution batch.',
          confirmLabel: 'Fulfill',
          variant: 'warning',
        }))
      )
        return;
      const result = await fetchApi<{ batchId: string; total: number; billValue: number }>(`/orders/${id}/fulfill`, {
        method: 'POST',
      });
      load();
      if (selectedId === id) setDetailReload(value => value + 1);
      toast(`Order fulfilled — ${result.total} items distributed (Batch ${result.batchId})`, 'success');
    } catch (err) {
      toast((err as Error).message, 'error');
      void reportActionFailed('order.fulfill', err, { orderId: id });
    } finally {
      setActionBusy(false);
    }
  };

  const deleteOrder = async (id: string) => {
    if (actionBusy) return;
    setActionBusy(true);
    try {
      if (!(await confirm({ message: 'Delete this order? This cannot be undone.', confirmLabel: 'Delete' }))) return;
      await fetchApi(`/orders/${id}`, { method: 'DELETE' });
      setSelectedId(null);
      setSelected(null);
      load();
      toast('Order deleted', 'success');
    } catch (err) {
      toast((err as Error).message, 'error');
      void reportActionFailed('order.delete', err, { orderId: id });
    } finally {
      setActionBusy(false);
    }
  };

  const filtered = orders.filter(o => {
    if (statusFilter !== 'all' && o.status !== statusFilter) return false;
    if (searchText) {
      const s = searchText.toLowerCase();
      return (
        o.orderNumber?.toLowerCase().includes(s) ||
        o.vendorName?.toLowerCase().includes(s) ||
        o.customerName?.toLowerCase().includes(s)
      );
    }
    return true;
  });

  const statusColor = (s: string) => {
    switch (s) {
      case 'Pending':
        return 'bg-amber-100 text-amber-700';
      case 'Confirmed':
        return 'bg-blue-100 text-blue-700';
      case 'Fulfilled':
        return 'bg-emerald-100 text-emerald-700';
      case 'Cancelled':
        return 'bg-gray-100 text-gray-500';
      default:
        return 'bg-gray-100 text-gray-600';
    }
  };

  if (loading)
    return (
      <div className="flex items-center justify-center py-20">
        <LoadingSpinner />
      </div>
    );
  if (loadError)
    return (
      <div className="bg-white rounded-xl border border-rose-200 p-12 text-center">
        <p className="text-rose-600 font-medium mb-2">Failed to load orders</p>
        <p className="text-sm text-gray-500 mb-4">{loadError}</p>
        <button
          type="button"
          onClick={() => {
            setLoading(true);
            load();
          }}
          className="px-4 py-2 bg-brand text-white rounded-xl text-sm font-bold hover:bg-brand-dark"
        >
          Retry
        </button>
      </div>
    );

  // The controller keeps status transitions, fulfillment and amounts authoritative.
  if (selectedId) {
    const Detail = isMobileAppShell()
      ? MobileRecordDirectory
      : isElectronAppShell()
        ? DesktopRecordDirectory
        : WebRecordDirectory;
    const money = (amount: number) => `₹${amount.toLocaleString('en-IN')}`;
    const items = (selected?.items || []).map((item, index) => ({
      id: String(index),
      name: item.productName,
      summary: `Line ${index + 1} · Qty ${item.quantity}`,
      fields: {
        line: index + 1,
        quantity: item.quantity,
        price: money(item.price),
        discount: item.discountPercent > 0 ? `${item.discountPercent}%` : '—',
        gst: item.withGst ? 'Applied' : 'No GST',
        total: money(item.lineTotal),
      },
      actions: [],
    }));
    return (
      <>
        <Detail
          title={selected?.orderNumber || 'Order details'}
          subtitle={
            selected
              ? `${selected.vendorName || selected.customerName || 'Customer'} · ${formatDate(selected.orderDate)} · ${selected.status}`
              : 'Order items and fulfillment'
          }
          onBack={backFromOrder}
          backLabel="Back to orders"
          search={itemSearch}
          onSearch={setItemSearch}
          searchLabel="Search order items"
          searchPlaceholder="Product or quantity…"
          loading={detailLoading || (!selected && !detailError)}
          emptyTitle={detailError ? 'Unable to load order' : 'No matching items'}
          rows={items.filter(item =>
            [item.name, item.fields.quantity].join(' ').toLowerCase().includes(itemSearch.trim().toLowerCase()),
          )}
          columns={[
            { key: 'line', label: 'Line' },
            { key: 'quantity', label: 'Quantity' },
            { key: 'price', label: 'Unit price' },
            { key: 'discount', label: 'Discount' },
            { key: 'gst', label: 'GST' },
            { key: 'total', label: 'Line total' },
          ]}
          filters={
            <>
              {detailError && (
                <div className="business-sheet business-empty" role="alert">
                  <p>{detailError}</p>
                  <div className="business-actions">
                    <button type="button" onClick={() => setDetailReload(value => value + 1)}>
                      Retry loading order
                    </button>
                  </div>
                </div>
              )}
              {selected && (
                <dl className="business-sheet record-summary">
                  <div>
                    <dt>Subtotal</dt>
                    <dd>{money(selected.subtotal)}</dd>
                  </div>
                  <div>
                    <dt>GST ({selected.gstRate}%)</dt>
                    <dd>{money(selected.gstAmount)}</dd>
                  </div>
                  <div>
                    <dt>Total</dt>
                    <dd>{money(selected.total)}</dd>
                  </div>
                  {selected.requiredDate && (
                    <div>
                      <dt>Required by</dt>
                      <dd>{formatDate(selected.requiredDate)}</dd>
                    </div>
                  )}
                  {selected.customerPhone && (
                    <div>
                      <dt>Phone</dt>
                      <dd>{selected.customerPhone}</dd>
                    </div>
                  )}
                  {selected.customerGstNumber && (
                    <div>
                      <dt>GSTIN</dt>
                      <dd>{selected.customerGstNumber}</dd>
                    </div>
                  )}
                  {selected.notes && (
                    <div>
                      <dt>Notes</dt>
                      <dd className="whitespace-pre-wrap">{selected.notes}</dd>
                    </div>
                  )}
                  {selected.fulfilledBatchId && (
                    <div>
                      <dt>Distribution batch</dt>
                      <dd>{selected.fulfilledBatchId}</dd>
                    </div>
                  )}
                </dl>
              )}
            </>
          }
          tools={
            selected && (
              <>
                {selected.status === 'Pending' && (
                  <>
                    <button
                      type="button"
                      className="business-primary"
                      disabled={actionBusy}
                      onClick={() => updateStatus(selected.id, 'Confirmed')}
                    >
                      <Check size={16} />
                      Confirm
                    </button>
                    <button type="button" disabled={actionBusy} onClick={() => updateStatus(selected.id, 'Cancelled')}>
                      <X size={16} />
                      Cancel order
                    </button>
                  </>
                )}
                {selected.status === 'Confirmed' && (
                  <button
                    type="button"
                    className="business-primary"
                    disabled={actionBusy}
                    onClick={() => fulfillOrder(selected.id)}
                  >
                    <Truck size={16} />
                    Fulfill
                  </button>
                )}
                {(selected.status === 'Pending' || selected.status === 'Cancelled') && (
                  <button type="button" disabled={actionBusy} onClick={() => deleteOrder(selected.id)}>
                    <Trash2 size={16} />
                    Delete
                  </button>
                )}
                {actionBusy && <span role="status">Processing order…</span>}
              </>
            )
          }
        />
        {ConfirmRenderer}
      </>
    );
  }

  const OrderList = isMobileAppShell()
    ? MobileBillingDocumentList
    : isElectronAppShell()
      ? DesktopBillingDocumentList
      : WebBillingDocumentList;
  const orderRows: BillingDocumentRow[] = filtered.map(order => ({
    id: order.id,
    number: order.orderNumber,
    party: order.vendorName || order.customerName || 'Walk-in',
    date: formatDate(order.orderDate),
    dueDate: order.requiredDate ? formatDate(order.requiredDate) : undefined,
    total: `₹${order.total.toLocaleString('en-IN')}`,
    balance: '',
    showBalance: false,
    overdue: false,
    detail: `${order.items.length} item${order.items.length === 1 ? '' : 's'}`,
    status: (
      <span className={cn('px-2 py-0.5 rounded-full text-xs font-semibold', statusColor(order.status))}>
        {order.status}
      </span>
    ),
    onOpen: () => setSelectedId(order.id),
    actions: [],
  }));
  const Editor = isMobileAppShell()
    ? MobileDocumentEditor
    : isElectronAppShell()
      ? DesktopDocumentEditor
      : WebDocumentEditor;
  const orderDetails = (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="order-vendorId" className="text-xs font-bold text-gray-400 uppercase block mb-1">
            Vendor / Customer
          </label>
          <select
            id="order-vendorId"
            value={form.vendorId}
            onChange={e => setForm({ ...form, vendorId: e.target.value })}
            className="w-full px-4 py-2 border border-gray-200 rounded-xl text-sm"
          >
            <option value="">Select vendor (optional)</option>
            {vendors.map(v => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="order-customerName" className="text-xs font-bold text-gray-400 uppercase block mb-1">
            Customer Name
          </label>
          <input
            id="order-customerName"
            value={form.customerName}
            onChange={e => setForm({ ...form, customerName: e.target.value })}
            className="w-full px-4 py-2 border border-gray-200 rounded-xl text-sm"
            placeholder="Or enter customer name"
          />
        </div>
        <div>
          <label htmlFor="order-date" className="text-xs font-bold text-gray-400 uppercase block mb-1">
            Order Date
          </label>
          <input
            id="order-date"
            type="date"
            value={form.date}
            onChange={e => setForm({ ...form, date: e.target.value })}
            className="w-full px-4 py-2 border border-gray-200 rounded-xl text-sm"
          />
        </div>
        <div>
          <label htmlFor="order-requiredDate" className="text-xs font-bold text-gray-400 uppercase block mb-1">
            Required By
          </label>
          <input
            id="order-requiredDate"
            type="date"
            value={form.requiredDate}
            onChange={e => setForm({ ...form, requiredDate: e.target.value })}
            className="w-full px-4 py-2 border border-gray-200 rounded-xl text-sm"
          />
        </div>
      </div>
    </>
  );
  const orderItems = (
    <>
      <div className={isMobileAppShell() ? '' : 'sm:hidden'}>
        <MobileOrderItems
          rows={rows}
          products={products}
          onChange={(index, patch) =>
            setRows(current => current.map((row, i) => (i === index ? { ...row, ...patch } : row)))
          }
          onRemove={index => setRows(current => current.filter((_, i) => i !== index))}
          onAdd={() =>
            setRows(current => [
              ...current,
              { productId: '', quantity: 1, customPrice: '', discount: 0, withGst: true },
            ])
          }
        />
      </div>
      <div className={isMobileAppShell() ? 'hidden' : 'hidden sm:block'}>
        {' '}
        <div className="border border-gray-200 rounded-xl overflow-hidden overflow-x-auto">
          <table className="w-full text-left min-w-[640px]">
            <thead>
              <tr className="text-xs font-bold text-gray-400 uppercase bg-gray-50 border-b border-gray-200">
                <th className="px-3 py-2">#</th>
                <th className="px-3 py-2">Product</th>
                <th className="px-3 py-2 w-20">Qty</th>
                <th className="px-3 py-2 w-24">Price</th>
                <th className="px-3 py-2 w-20">Disc%</th>
                <th className="px-3 py-2 w-12">GST</th>
                <th className="px-3 py-2 w-8"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {rows.map((row, idx) => (
                <tr key={idx}>
                  <td className="px-3 py-2 text-xs text-gray-400">{idx + 1}</td>
                  <td className="px-3 py-2">
                    <select
                      aria-label={`Product for line ${idx + 1}`}
                      value={row.productId}
                      onChange={e => setRows(rows.map((r, i) => (i === idx ? { ...r, productId: e.target.value } : r)))}
                      className="w-full px-2 py-1.5 border border-gray-200 rounded-lg text-sm"
                    >
                      <option value="">Select</option>
                      {products.map(p => (
                        <option key={p.id} value={p.id}>
                          {p.name} (₹{Number(p.price).toLocaleString('en-IN')})
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      aria-label={`Quantity for line ${idx + 1}`}
                      value={row.quantity || ''}
                      onChange={e => {
                        const v = e.target.value.replace(/[^0-9]/g, '');
                        setRows(rows.map((r, i) => (i === idx ? { ...r, quantity: v ? parseInt(v) : 0 } : r)));
                      }}
                      className="w-full px-2 py-1.5 border border-gray-200 rounded-lg text-sm text-center"
                    />
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="text"
                      inputMode="decimal"
                      aria-label={`Unit price for line ${idx + 1}`}
                      value={row.customPrice}
                      onChange={e => {
                        const v = e.target.value.replace(/[^0-9.]/g, '');
                        setRows(rows.map((r, i) => (i === idx ? { ...r, customPrice: v } : r)));
                      }}
                      placeholder={products.find(p => p.id === row.productId)?.price?.toString() || '—'}
                      className="w-full px-2 py-1.5 border border-gray-200 rounded-lg text-sm text-center"
                    />
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="text"
                      inputMode="decimal"
                      aria-label={`Discount percent for line ${idx + 1}`}
                      value={row.discount || ''}
                      onChange={e => {
                        const v = e.target.value.replace(/[^0-9.]/g, '');
                        setRows(rows.map((r, i) => (i === idx ? { ...r, discount: v ? parseFloat(v) : 0 } : r)));
                      }}
                      placeholder="0"
                      className="w-full px-2 py-1.5 border border-gray-200 rounded-lg text-sm text-center"
                    />
                  </td>
                  <td className="px-3 py-2 text-center">
                    <input
                      type="checkbox"
                      aria-label={`GST for line ${idx + 1}`}
                      checked={row.withGst}
                      onChange={e => setRows(rows.map((r, i) => (i === idx ? { ...r, withGst: e.target.checked } : r)))}
                      className="rounded text-brand"
                    />
                  </td>
                  <td className="px-3 py-2">
                    {rows.length > 1 && (
                      <button
                        type="button"
                        aria-label={`Remove line ${idx + 1}`}
                        onClick={() => setRows(rows.filter((_, i) => i !== idx))}
                        className="text-rose-400 hover:text-rose-600"
                      >
                        ×
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <button
            type="button"
            onClick={() =>
              setRows([...rows, { productId: '', quantity: 1, customPrice: '', discount: 0, withGst: true }])
            }
            className="w-full py-2 text-sm font-bold text-brand hover:bg-gray-50 border-t border-gray-200"
          >
            + Add Product Row
          </button>
        </div>
      </div>
    </>
  );
  const orderReview = (
    <>
      <div className="bg-gray-50 rounded-xl p-4 space-y-1">
        <div className="flex justify-between text-sm">
          <span className="text-gray-500">Items</span>
          <span className="font-bold">{totals.items}</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-gray-500">Subtotal</span>
          <span className="font-bold">₹{totals.net.toLocaleString('en-IN')}</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-gray-500">GST ({defaultGstRate}%)</span>
          <span className="font-bold">₹{totals.gst.toLocaleString('en-IN')}</span>
        </div>
        <div className="flex justify-between text-sm border-t border-gray-200 pt-1">
          <span className="font-medium">Total</span>
          <span className="font-bold text-lg text-brand">₹{totals.total.toLocaleString('en-IN')}</span>
        </div>
      </div>

      <div>
        <label htmlFor="order-notes" className="text-xs font-bold text-gray-400 uppercase block mb-1">
          Notes
        </label>
        <textarea
          id="order-notes"
          rows={2}
          value={form.notes}
          onChange={e => setForm({ ...form, notes: e.target.value })}
          className="w-full px-4 py-2 border border-gray-200 rounded-xl text-sm resize-none"
          placeholder="Optional notes..."
        />
      </div>
    </>
  );
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-2 sm:space-y-6 pb-14 sm:pb-0">
      <div className="hidden sm:flex items-center justify-between flex-wrap gap-4">
        <div>
          <h2 className="text-xl font-bold">Orders</h2>
          <p className="text-sm text-gray-500">Manage customer and vendor orders</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setCsvImportOpen(true)}
            className="flex items-center gap-2 px-4 py-2 border border-gray-200 text-gray-600 rounded-xl text-sm font-bold hover:bg-gray-50"
          >
            <Upload size={18} /> Import
          </button>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="flex items-center gap-2 px-4 py-2 bg-brand text-white rounded-xl text-sm font-bold"
          >
            <Plus size={18} /> New Order
          </button>
        </div>
      </div>

      {/* Phone: status pills + Import on one row */}
      <div className="sm:hidden flex items-center gap-2">
        <MobilePillTabs
          className="min-w-0 flex-1"
          items={(['all', 'Pending', 'Confirmed', 'Fulfilled', 'Cancelled'] as const).map(s => ({
            id: s,
            label: s === 'all' ? 'All' : s,
          }))}
          value={statusFilter}
          onChange={id => setStatusFilter(id as typeof statusFilter)}
        />
        <button
          type="button"
          onClick={() => setCsvImportOpen(true)}
          className="dg-compact shrink-0 inline-flex items-center gap-1 h-8 min-h-8 max-h-8 !min-h-8 px-2.5 rounded-full border border-gray-200 bg-white text-gray-600 text-[11px] font-bold"
          title="Import orders"
        >
          <Upload size={12} /> Import
        </button>
      </div>

      <div className="hidden sm:flex items-center gap-3 flex-wrap">
        {(['all', 'Pending', 'Confirmed', 'Fulfilled', 'Cancelled'] as const).map(s => (
          <button
            key={s}
            type="button"
            onClick={() => setStatusFilter(s)}
            className={cn(
              'px-4 py-2 rounded-xl text-sm font-bold transition-all',
              statusFilter === s
                ? s === 'Pending'
                  ? 'bg-amber-500 text-white'
                  : s === 'Confirmed'
                    ? 'bg-blue-500 text-white'
                    : s === 'Fulfilled'
                      ? 'bg-emerald-500 text-white'
                      : s === 'Cancelled'
                        ? 'bg-gray-500 text-white'
                        : 'bg-brand text-white'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200',
            )}
          >
            {s === 'all' ? 'All' : s}
          </button>
        ))}
        <div className="relative flex-1 min-w-[150px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
          <input
            type="text"
            placeholder="Search orders..."
            value={searchText}
            onChange={e => setSearchText(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-white border border-gray-200 rounded-xl text-sm"
          />
        </div>
      </div>

      {/* Phone search */}
      <div className="sm:hidden relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={14} />
        <input
          type="text"
          placeholder="Search orders..."
          value={searchText}
          onChange={e => setSearchText(e.target.value)}
          className="w-full pl-8 pr-3 h-9 bg-white border border-gray-200 rounded-xl text-sm"
        />
      </div>

      <OrderList
        rows={orderRows}
        kind="order"
        emptyTitle={orders.length ? 'No matching orders' : 'No orders yet'}
        emptyDescription={
          orders.length ? 'Adjust your search or status filter.' : 'Create your first order to track customer requests.'
        }
      />

      <MobileFab label="Order" onClick={() => setModalOpen(true)} />

      {/* Create Order Modal */}
      <AnimatePresence>
        {modalOpen && (
          <AppModal
            title="New Order"
            closeDisabled={submitting}
            onClose={() => {
              if (!submitting) setModalOpen(false);
            }}
            size="2xl"
            zIndex={100}
            footer={
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  disabled={submitting}
                  className="flex-1 py-2.5 border rounded-xl font-medium"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleCreate}
                  disabled={submitting}
                  className="flex-1 py-2.5 bg-brand text-white rounded-xl font-bold disabled:opacity-60"
                >
                  {submitting ? 'Creating...' : 'Create Order'}
                </button>
              </div>
            }
          >
            <fieldset disabled={submitting} className="document-editor-fields">
              <Editor details={orderDetails} items={orderItems} review={orderReview} />
            </fieldset>
          </AppModal>
        )}
      </AnimatePresence>
      {csvImportOpen && (
        <CsvImport
          templateName="orders"
          itemLabel="orders"
          columns={[...ORDER_IMPORT_COLUMNS]}
          requireAnyOf={[['productName', 'barcode']]}
          onClose={() => setCsvImportOpen(false)}
          onImport={async rows => {
            const result = await importOrdersFromRows(rows, {
              products,
              vendors,
              requireProduct: true,
              gstRate: 18,
              post: body => fetchApi('/orders', { method: 'POST', body: JSON.stringify(body) }),
            });
            if (result.success > 0) load();
            return result;
          }}
        />
      )}
      {ConfirmRenderer}
    </motion.div>
  );
}
