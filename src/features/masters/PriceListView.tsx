import { AppModal } from '../../components/ui/AppModal';
import { RecordEditorDialog } from './components/RecordEditorDialog';
import { WebRecordDirectory } from '../../../apps/web/features/masters/WebRecordDirectory';
import { DesktopRecordDirectory } from '../../../apps/desktop/src/features/masters/DesktopRecordDirectory';
import { MobileRecordDirectory } from '../../../apps/mobile/src/features/masters/MobileRecordDirectory';
import type { DirectoryRecord } from '../../../packages/design/recordDirectory';
import { isMobileAppShell, isElectronAppShell } from '../../lib/mobileAppShell';
import { PriceRuleEditorDialog } from './components/PriceRuleEditorDialog';
import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Plus, Pencil, Trash2, MessageCircle, Mail, Download, Upload, FileDown } from 'lucide-react';
import {
  openPrintWindow,
  printBillInWindow,
  shareViaWhatsApp,
  shareViaEmail,
  PRINT_POPUP_BLOCKED,
  exportToCsv,
} from '../../lib/utils';
import { api, fetchApi } from '../../api';
import type { BillSettings, Product, Vendor } from '../../types';
import { useToast, LoadingSpinner } from '../../components/ui';
import { CsvImport } from '../../components/ui/CsvImport';
import { session } from '../../lib/session';
import { useBusinessConfig } from '../../lib/businessTypeConfig';
import { isServiceProductUx } from '../../platforms/service-cloud/mode';
import { useTranslation } from '../../i18n';
import { tb } from '../../i18n/businessLabels';
import { canWriteAccess, type AccessLevel } from '../../lib/tabAccess';

type PriceTab = 'generic' | 'vendor';
/** Offline: create sellable item from Price List (no separate Masters Catalog pill). */
const NEW_ITEM = '__new__';

function esc(t: unknown): string {
  return String(t ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

interface PriceRule {
  id: string;
  name: string;
  productId: string;
  productName: string;
  vendorId?: string;
  vendorName?: string;
  minQty: number;
  maxQty: number | null;
  price: number;
  isActive: boolean;
  validFrom?: string | null;
  validTo?: string | null;
}

function formatRuleDateRange(rule: Pick<PriceRule, 'validFrom' | 'validTo'>): string {
  const from = rule.validFrom ? String(rule.validFrom).slice(0, 10) : '';
  const to = rule.validTo ? String(rule.validTo).slice(0, 10) : '';
  if (!from && !to) return '';
  if (from && to) return `${from} → ${to}`;
  if (from) return `from ${from}`;
  return `to ${to}`;
}

type TenantHeader = {
  companyName: string;
  phone?: string | null;
  address?: string | null;
  gstNumber?: string | null;
  email?: string | null;
};

export function PriceListView({ onBack, accessLevel = 'full' }: { onBack: () => void; accessLevel?: AccessLevel }) {
  const canWrite = canWriteAccess(accessLevel);
  const { toast } = useToast();
  const { t } = useTranslation();
  const cfg = useBusinessConfig();
  const partyLabel = tb(cfg.labels.vendors, t); // Vendors | Customers | Clients
  const isService = cfg.type === 'service';
  /** Service business type only — + New item from Prices (no separate Products master). */
  const serviceCatalogUx = isServiceProductUx(cfg.type);
  const [tab, setTab] = useState<PriceTab>(isService ? 'generic' : 'vendor');
  const [rules, setRules] = useState<PriceRule[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [bill, setBill] = useState<BillSettings | null>(null);
  const [tenant, setTenant] = useState<TenantHeader>({ companyName: 'Dhandho' });
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [priceTarget, setPriceTarget] = useState<Product | null>(null);
  const [priceValue, setPriceValue] = useState('');
  const [actionSaving, setActionSaving] = useState(false);
  const [deleteItem, setDeleteItem] = useState<{ id: string; name: string; kind: 'product' | 'rule' } | null>(null);
  const [shareTarget, setShareTarget] = useState<{
    kind: 'whatsapp' | 'email';
    recipient: string;
    message: string;
    subject: string;
  } | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [csvImportOpen, setCsvImportOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const emptyForm = () => ({
    name: '',
    productId: serviceCatalogUx ? NEW_ITEM : '',
    newItemName: '',
    vendorId: '',
    minQty: '1',
    maxQty: '',
    price: '',
    validFrom: '',
    validTo: '',
  });
  const [form, setForm] = useState(emptyForm);

  const tabRules = useMemo(
    () => (tab === 'generic' ? rules.filter(r => !r.vendorId) : rules.filter(r => !!r.vendorId)),
    [rules, tab],
  );
  /** Service Catalog: show imported/base products (name + price) even when no slab rules exist yet. */
  const serviceCatalogProducts = useMemo(() => {
    if (!isService || tab !== 'generic') return [] as Product[];
    return [...products].sort((a, b) => a.name.localeCompare(b.name));
  }, [isService, tab, products]);
  /** Service Catalog tab counts sellable items (Miracle products), not only slab rules. */
  const genericCount = isService ? products.length : rules.filter(r => !r.vendorId).length;
  const vendorCount = rules.filter(r => !!r.vendorId).length;

  const closeModal = () => {
    setModalOpen(false);
    setEditingId(null);
    setForm(emptyForm());
  };

  const openCreate = () => {
    if (!canWrite) return;
    setEditingId(null);
    setForm(emptyForm());
    setModalOpen(true);
  };

  const openEdit = (rule: PriceRule) => {
    if (!canWrite) return;
    setEditingId(rule.id);
    const prod = products.find(p => p.id === rule.productId);
    setForm({
      name: rule.name || '',
      productId: rule.productId || '',
      newItemName: prod?.name || '',
      vendorId: rule.vendorId || '',
      minQty: String(rule.minQty ?? 1),
      maxQty: rule.maxQty != null ? String(rule.maxQty) : '',
      price: String(rule.price ?? ''),
      validFrom: rule.validFrom ? String(rule.validFrom).slice(0, 10) : '',
      validTo: rule.validTo ? String(rule.validTo).slice(0, 10) : '',
    });
    setModalOpen(true);
  };

  const load = () => {
    const userId = session.getUser()?.id;
    Promise.all([
      fetchApi<PriceRule[]>('/price-lists'),
      api.products.list(),
      api.vendors.list(),
      api.settings.getBillSettings().catch(() => null),
      userId ? api.settings.getProfile(userId).catch(() => null) : Promise.resolve(null),
    ])
      .then(([r, p, v, billSettings, profile]) => {
        setRules(Array.isArray(r) ? r : []);
        setProducts(Array.isArray(p) ? p : []);
        setVendors(Array.isArray(v) ? v : []);
        if (billSettings) setBill(billSettings);
        const fromSession = (() => {
          try {
            return session.getUser()?.companyName || 'Dhandho';
          } catch {
            return 'Dhandho';
          }
        })();
        setTenant({
          companyName: (profile as { companyName?: string } | null)?.companyName || fromSession,
          phone: (profile as { phone?: string } | null)?.phone || null,
          address: (profile as { address?: string } | null)?.address || null,
          gstNumber: (profile as { gstNumber?: string } | null)?.gstNumber || null,
          email: (profile as { email?: string } | null)?.email || null,
        });
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };
  useEffect(() => {
    load();
  }, []);

  const handleSave = async () => {
    if (!canWrite || submitting) return;
    if (!form.price) {
      toast('Price is required', 'error');
      return;
    }
    if (editingId) {
      setSubmitting(true);
      try {
        const prod = products.find(p => p.id === form.productId);
        const renames = serviceCatalogUx && form.newItemName.trim() && form.newItemName.trim() !== prod?.name;
        await Promise.all([
          fetchApi(`/price-lists/${editingId}`, {
            method: 'PUT',
            body: JSON.stringify({
              name: form.name || undefined,
              minQty: Number(form.minQty) || 1,
              maxQty: form.maxQty ? Number(form.maxQty) : null,
              price: Number(form.price),
              validFrom: form.validFrom || null,
              validTo: form.validTo || null,
            }),
          }),
          renames
            ? fetchApi(`/products/${form.productId}`, {
                method: 'PUT',
                body: JSON.stringify({ name: form.newItemName.trim() }),
              })
            : Promise.resolve(),
        ]);
        closeModal();
        load();
        toast('Price rule updated', 'success');
      } catch (err) {
        toast((err as Error).message, 'error');
      } finally {
        setSubmitting(false);
      }
      return;
    }
    if (tab === 'vendor' && !form.vendorId) {
      toast(`Select a ${partyLabel.replace(/s$/, '').toLowerCase()}`, 'error');
      return;
    }
    const creatingNew = serviceCatalogUx && (form.productId === NEW_ITEM || !form.productId);
    if (creatingNew && !form.newItemName.trim()) {
      toast('Item name is required', 'error');
      return;
    }
    if (!creatingNew && !form.productId) {
      toast('Select an item', 'error');
      return;
    }
    const vendorId = tab === 'generic' ? undefined : form.vendorId || undefined;
    setSubmitting(true);
    try {
      let productId = form.productId;
      if (creatingNew) {
        // Service catalog items are not barcode/stock SKUs — auto barcode avoids prefix requirement.
        const created = await api.products.create({
          name: form.newItemName.trim(),
          price: Number(form.price) || 0,
          gstRate: 18,
          stock: 0,
          warrantyMonths: 0,
          barcodeMode: 'auto',
          quantity: 1,
        });
        productId = created.id;
      }
      const body: Record<string, unknown> = {
        name: form.name || (vendorId ? `${partyLabel.replace(/s$/, '')} rate` : 'Catalog rate'),
        productId,
        vendorId,
        minQty: Number(form.minQty) || 1,
        maxQty: form.maxQty ? Number(form.maxQty) : undefined,
        price: Number(form.price),
      };
      if (form.validFrom) body.validFrom = form.validFrom;
      if (form.validTo) body.validTo = form.validTo;
      await fetchApi('/price-lists', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      closeModal();
      load();
      toast('Price rule added', 'success');
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = (id: string) => {
    if (!canWrite) return;
    const rule = rules.find(rule => rule.id === id);
    setDeleteItem({ id, name: rule?.name || rule?.productName || 'this price rule', kind: 'rule' });
  };
  const handleDeleteProduct = (id: string, name: string) => {
    if (canWrite) setDeleteItem({ id, name, kind: 'product' });
  };
  const confirmDelete = async () => {
    if (!canWrite || !deleteItem || actionSaving) return;
    setActionSaving(true);
    try {
      if (deleteItem.kind === 'product') await api.products.delete(deleteItem.id);
      else await fetchApi(`/price-lists/${deleteItem.id}`, { method: 'DELETE' });
      setDeleteItem(null);
      load();
      toast(
        deleteItem.kind === 'product' ? `"${deleteItem.name}" deleted from catalog` : 'Price rule deleted',
        'success',
      );
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setActionSaving(false);
    }
  };
  const handleEditProductPrice = (product: Product) => {
    if (!canWrite) return;
    setPriceTarget(product);
    setPriceValue(String(product.price ?? ''));
  };
  const saveProductPrice = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canWrite || !priceTarget || actionSaving) return;
    const price = Number(priceValue);
    if (!priceValue.trim() || !Number.isFinite(price) || price < 0) {
      toast('Invalid price', 'error');
      return;
    }
    setActionSaving(true);
    try {
      await api.products.update(priceTarget.id, { price });
      setPriceTarget(null);
      load();
      toast('Price updated', 'success');
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setActionSaving(false);
    }
  };

  const handleExportCsv = () => {
    if (!tabRules.length) {
      toast('No price rules on this tab to export', 'error');
      return;
    }
    exportToCsv(
      tabRules.map(r => ({
        productName: r.productName || '',
        vendorName: r.vendorName || '',
        minQty: r.minQty,
        maxQty: r.maxQty ?? '',
        price: r.price,
        name: r.name || '',
        validFrom: r.validFrom ? String(r.validFrom).slice(0, 10) : '',
        validTo: r.validTo ? String(r.validTo).slice(0, 10) : '',
      })),
      tab === 'generic' ? 'price-list-generic' : 'price-list-vendor',
    );
    toast('Price list CSV downloaded', 'success');
  };

  const companyName = tenant.companyName || 'Dhandho';
  const brand = bill?.primaryColor || '#F27D26';

  const generatePriceListText = (vendorFilter?: string) => {
    const source = tabRules;
    const filtered = vendorFilter ? source.filter(r => r.vendorId === vendorFilter || !r.vendorId) : source;
    const scopeLabel = tab === 'generic' ? 'Generic catalog' : `${partyLabel}-specific`;
    const vendorName = vendorFilter ? vendors.find(v => v.id === vendorFilter)?.name || '' : '';
    let text = `*${companyName} — Price List (${scopeLabel})*\n`;
    if (tenant.gstNumber) text += `GSTIN: ${tenant.gstNumber}\n`;
    if (tenant.phone) text += `Phone: ${tenant.phone}\n`;
    if (vendorName) text += `For: *${vendorName}*\n`;
    text += `Date: ${new Date().toLocaleDateString('en-IN')}\n\n`;

    const byProduct: Record<string, typeof filtered> = {};
    for (const r of filtered) {
      const key = r.productName || r.productId;
      if (!byProduct[key]) byProduct[key] = [];
      byProduct[key].push(r);
    }

    for (const [name, pRules] of Object.entries(byProduct)) {
      const base = products.find(p => p.name === name);
      text += `*${name}* (Base: ₹${base?.price?.toLocaleString('en-IN') || '—'})\n`;
      for (const r of pRules) {
        const vendorTag = r.vendorId ? `[${r.vendorName}]` : '[All]';
        const dates = formatRuleDateRange(r);
        text += `  ${vendorTag} Qty ${r.minQty}${r.maxQty ? `-${r.maxQty}` : '+'} → ₹${r.price.toLocaleString('en-IN')}${dates ? ` (${dates})` : ''}\n`;
      }
      text += '\n';
    }
    return text.trim();
  };

  const generatePriceListHtml = () => {
    const dateStr = new Date().toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    const logo = bill?.logoBase64
      ? `<img src="${esc(bill.logoBase64)}" alt="" style="max-height:64px;max-width:160px;object-fit:contain" />`
      : '';
    const contactBits = [
      tenant.address,
      tenant.phone ? `Ph: ${tenant.phone}` : null,
      tenant.email ? `Email: ${tenant.email}` : null,
      tenant.gstNumber ? `GSTIN: ${tenant.gstNumber}` : null,
    ]
      .filter(Boolean)
      .map(s => esc(s))
      .join(' · ');

    const scopeLabel =
      tab === 'generic' ? (isService ? 'Generic catalog' : `All ${partyLabel}`) : `${partyLabel}-specific`;
    let rowsHtml = '';
    for (const r of tabRules) {
      const base = products.find(p => p.id === r.productId);
      const dates = formatRuleDateRange(r);
      const ruleLabel = [r.name || '', dates].filter(Boolean).join(' · ') || '—';
      rowsHtml += `<tr>
        <td>${esc(r.productName)}</td>
        <td style="text-align:right">₹${(base?.price ?? 0).toLocaleString('en-IN')}</td>
        <td><span class="chip ${r.vendorId ? 'chip-vendor' : 'chip-all'}">${esc(r.vendorId ? r.vendorName : `All ${partyLabel}`)}</span></td>
        <td style="text-align:center">${r.minQty}${r.maxQty ? `–${r.maxQty}` : '+'}${dates ? `<div class="muted" style="font-size:10px">${esc(dates)}</div>` : ''}</td>
        <td class="price" style="text-align:right">₹${Number(r.price).toLocaleString('en-IN')}</td>
        <td class="muted">${esc(ruleLabel)}</td>
      </tr>`;
    }

    return `<!DOCTYPE html>
<html><head>
<meta charset="utf-8"/>
<title>Price List — ${esc(companyName)}</title>
<style>
  @page { margin: 12mm; size: A4; }
  * { box-sizing: border-box; }
  body { font-family: 'Segoe UI', system-ui, sans-serif; color: #1f2937; margin: 0; padding: 0; }
  .page { max-width: 900px; margin: 0 auto; padding: 28px 32px; }
  .header { display: flex; gap: 20px; align-items: flex-start; border-bottom: 3px solid ${esc(brand)}; padding-bottom: 16px; margin-bottom: 20px; }
  .header-text { flex: 1; min-width: 0; }
  .company { font-size: 22px; font-weight: 800; color: #111827; margin: 0 0 4px; letter-spacing: -0.02em; }
  .tagline { font-size: 12px; color: #6b7280; margin: 0 0 8px; }
  .meta { font-size: 11px; color: #4b5563; line-height: 1.5; }
  .doc-title { display: flex; justify-content: space-between; align-items: baseline; margin: 8px 0 16px; }
  .doc-title h2 { margin: 0; font-size: 16px; font-weight: 700; color: ${esc(brand)}; text-transform: uppercase; letter-spacing: 0.06em; }
  .doc-title .date { font-size: 12px; color: #6b7280; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  thead { display: table-header-group; }
  thead th { background: ${esc(brand)}; color: #fff; text-align: left; padding: 10px 12px; font-size: 10px; text-transform: uppercase; letter-spacing: 0.04em; font-weight: 700; }
  .repeat-banner th { background: #fff !important; color: #111827 !important; border-bottom: 2px solid ${esc(brand)}; text-transform: none; letter-spacing: 0; font-size: 11px; }
  tbody td { padding: 9px 12px; border-bottom: 1px solid #e5e7eb; vertical-align: middle; }
  tbody tr { break-inside: avoid; page-break-inside: avoid; }
  tbody tr:nth-child(even), tbody tr:nth-child(odd) { background: transparent; }
  .price { font-weight: 700; color: ${esc(brand)}; }
  .muted { color: #9ca3af; font-size: 11px; }
  .chip { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 10px; font-weight: 700; }
  .chip-vendor { background: #f3e8ff; color: #7c3aed; }
  .chip-all { background: #fef3c7; color: #d97706; }
  .footer { margin-top: 28px; padding-top: 14px; border-top: 1px solid #e5e7eb; font-size: 10px; color: #9ca3af; display: flex; justify-content: space-between; gap: 12px; }
  .bank { margin-top: 18px; padding: 12px 14px; background: #f9fafb; border-radius: 8px; font-size: 11px; color: #4b5563; }
  .bank strong { color: #111827; }
  @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } .page { padding: 0; } }
</style>
</head><body>
<div class="page">
  <div class="header avoid-break">
    ${logo ? `<div>${logo}</div>` : ''}
    <div class="header-text">
      <p class="company">${esc(companyName)}</p>
      ${bill?.tagline ? `<p class="tagline">${esc(bill.tagline)}</p>` : ''}
      ${contactBits ? `<p class="meta">${contactBits}</p>` : ''}
    </div>
  </div>
  <div class="doc-title avoid-break">
    <h2>Price List — ${esc(scopeLabel)}</h2>
    <span class="date">${esc(dateStr)}</span>
  </div>
  <table>
    <thead>
      <tr class="repeat-banner"><th colspan="6">
        <span style="font-weight:800;color:${esc(brand)};">${esc(companyName)}</span>
        <span style="float:right;font-weight:700;">Price List — ${esc(scopeLabel)}</span>
      </th></tr>
      <tr>
        <th>Product / Item</th>
        <th style="text-align:right">Base Price</th>
        <th>${esc(partyLabel)}</th>
        <th style="text-align:center">Qty Range</th>
        <th style="text-align:right">Special Price</th>
        <th>Rule</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml || `<tr><td colspan="6" style="text-align:center;color:#9ca3af;padding:24px">No price rules</td></tr>`}
    </tbody>
  </table>
  <div class="print-end avoid-break">
  ${
    bill?.bankName || bill?.bankAccountNumber || bill?.bankUpiId
      ? `<div class="bank">
          <strong>Bank details</strong><br/>
          ${bill.bankAccountName ? `${esc(bill.bankAccountName)} · ` : ''}
          ${bill.bankName ? esc(bill.bankName) : ''}
          ${bill.bankBranch ? ` (${esc(bill.bankBranch)})` : ''}<br/>
          ${bill.bankAccountNumber ? `A/c: ${esc(bill.bankAccountNumber)}` : ''}
          ${bill.bankIfsc ? ` · IFSC: ${esc(bill.bankIfsc)}` : ''}
          ${bill.bankUpiId ? ` · UPI: ${esc(bill.bankUpiId)}` : ''}
        </div>`
      : ''
  }
  <div class="footer">
    <span>${esc(bill?.footerText || 'Prices subject to change without prior notice.')}</span>
    <span>${esc(companyName)}</span>
  </div>
  </div>
</div>
</body></html>`;
  };

  const openPdf = () => {
    if (!tabRules.length) {
      toast('No price rules on this tab to print', 'error');
      return;
    }
    const w = openPrintWindow();
    if (!w) {
      toast(PRINT_POPUP_BLOCKED, 'error');
      return;
    }
    printBillInWindow(w, generatePriceListHtml(), `Price List — ${companyName}`);
  };

  if (loading)
    return (
      <div className="flex items-center justify-center py-20">
        <LoadingSpinner />
      </div>
    );

  const partySingular = partyLabel.replace(/s$/, '');
  const Directory = isMobileAppShell()
    ? MobileRecordDirectory
    : isElectronAppShell()
      ? DesktopRecordDirectory
      : WebRecordDirectory;
  const currency = (value: number) => `₹${Number(value || 0).toLocaleString('en-IN')}`;
  const productById = new Map<string, Product>(products.map(product => [product.id, product]));
  const productsWithRules = new Set(tabRules.map(rule => rule.productId));
  const rows: DirectoryRecord[] = tabRules.map(rule => ({
    id: `rule-${rule.id}`,
    name: rule.productName,
    summary: rule.name || rule.vendorName || `All ${partyLabel}`,
    fields: {
      scope: rule.vendorName || `All ${partyLabel}`,
      quantity: `${rule.minQty}${rule.maxQty ? `–${rule.maxQty}` : '+'}`,
      price: currency(rule.price),
      base: productById.has(rule.productId) ? currency(Number(productById.get(rule.productId)?.price || 0)) : '—',
      validity: formatRuleDateRange(rule) || 'No date limit',
      rule: rule.name || '—',
    },
    actions: canWrite
      ? [
          { label: 'Edit', icon: Pencil, onClick: () => openEdit(rule) },
          { label: 'Delete', icon: Trash2, danger: true, onClick: () => handleDelete(rule.id) },
        ]
      : [],
  }));
  if (isService && tab === 'generic') {
    for (const product of serviceCatalogProducts) {
      const hasRules = productsWithRules.has(product.id);
      rows.push({
        id: `product-${product.id}`,
        name: product.name,
        summary: 'Catalog base price',
        fields: {
          scope: 'Catalog base price',
          quantity: '—',
          price: currency(Number(product.price)),
          base: currency(Number(product.price)),
          validity: 'No date limit',
          rule: hasRules ? 'Quantity rates listed separately' : '—',
        },
        actions:
          canWrite && !hasRules
            ? [
                { label: 'Edit price', icon: Pencil, onClick: () => handleEditProductPrice(product) },
                {
                  label: 'Delete item',
                  icon: Trash2,
                  danger: true,
                  onClick: () => handleDeleteProduct(product.id, product.name),
                },
              ]
            : [],
      });
    }
  }
  const query = search.trim().toLocaleLowerCase();
  const visibleRows = rows.filter(row =>
    [row.name, row.summary, ...Object.values(row.fields)].join(' ').toLocaleLowerCase().includes(query),
  );
  const scopes = isService
    ? [
        { id: 'generic', label: 'Catalog', count: genericCount },
        { id: 'vendor', label: partyLabel, count: vendorCount },
      ]
    : [
        { id: 'vendor', label: `${partyLabel}-specific`, count: vendorCount },
        { id: 'generic', label: 'Generic (all)', count: genericCount },
      ];
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
      <Directory
        title="Price list"
        subtitle={`Catalog prices, quantity rates and ${partyLabel.toLowerCase()}-specific agreements.`}
        onBack={onBack}
        search={search}
        onSearch={setSearch}
        rows={visibleRows}
        loading={loading}
        emptyTitle="No matching prices"
        note="Export and sharing include all rules in the selected scope. Catalog base prices are listed separately from quantity rules."
        filters={
          <div className="business-actions record-scope-tabs" role="group" aria-label="Price scope">
            {scopes.map(scope => (
              <button
                type="button"
                key={scope.id}
                aria-pressed={tab === scope.id}
                className={tab === scope.id ? 'business-primary' : ''}
                onClick={() => setTab(scope.id as PriceTab)}
              >
                {scope.label} ({scope.count})
              </button>
            ))}
          </div>
        }
        columns={[
          { key: 'scope', label: 'Applies to' },
          { key: 'quantity', label: 'Quantity' },
          { key: 'price', label: 'Rate' },
          { key: 'base', label: 'Base price' },
          { key: 'validity', label: 'Validity' },
          { key: 'rule', label: 'Rule name' },
        ]}
        tools={
          <>
            {canWrite && (
              <button type="button" onClick={() => setCsvImportOpen(true)}>
                <Upload size={16} />
                Import CSV
              </button>
            )}
            <button type="button" onClick={handleExportCsv} disabled={!tabRules.length}>
              <Download size={16} />
              Export CSV
            </button>
            <button type="button" onClick={openPdf} disabled={!tabRules.length}>
              <FileDown size={16} />
              PDF
            </button>
            {tabRules.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setShareTarget({
                      kind: 'whatsapp',
                      recipient: '',
                      message: generatePriceListText(),
                      subject: `Price List — ${companyName}`,
                    });
                  }}
                >
                  <MessageCircle size={16} />
                  WhatsApp
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShareTarget({
                      kind: 'email',
                      recipient: '',
                      message: generatePriceListText(),
                      subject: `Price List — ${companyName}`,
                    });
                  }}
                >
                  <Mail size={16} />
                  Email
                </button>
              </>
            )}
            {canWrite && (
              <button type="button" className="business-primary" onClick={openCreate}>
                <Plus size={16} />
                Add rule
              </button>
            )}
          </>
        }
      />
      <AnimatePresence>
        {modalOpen && (
          <PriceRuleEditorDialog
            editing={!!editingId}
            generic={tab === 'generic'}
            serviceCatalogUx={serviceCatalogUx}
            partyLabel={partyLabel}
            partySingular={partySingular}
            products={products}
            vendors={vendors}
            form={form}
            onChange={setForm}
            saving={submitting}
            onClose={closeModal}
            onSave={handleSave}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {priceTarget && (
          <RecordEditorDialog
            title={`Edit price: ${priceTarget.name}`}
            subtitle="Update the catalog base price for this item."
            values={{ price: priceValue }}
            saving={actionSaving}
            onClose={() => setPriceTarget(null)}
            onChange={(_, value) => setPriceValue(value)}
            onSubmit={saveProductPrice}
            fields={[{ key: 'price', label: 'Price (₹)', type: 'number', min: 0, step: 'any', required: true }]}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {deleteItem && (
          <AppModal
            title={`Delete ${deleteItem.name}?`}
            subtitle={
              deleteItem.kind === 'product'
                ? 'Remove this item from the catalog.'
                : 'Remove this quantity or party-specific rate.'
            }
            size="sm"
            zIndex={100}
            closeDisabled={actionSaving}
            onClose={() => {
              if (!actionSaving) setDeleteItem(null);
            }}
            footer={
              <div className="business-actions">
                <button type="button" disabled={actionSaving} onClick={() => setDeleteItem(null)}>
                  Cancel
                </button>
                <button type="button" disabled={actionSaving} onClick={confirmDelete}>
                  {actionSaving ? 'Deleting…' : 'Delete'}
                </button>
              </div>
            }
          >
            <p>This cannot be undone.</p>
          </AppModal>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {shareTarget && (
          <RecordEditorDialog
            title={shareTarget.kind === 'email' ? 'Share price list by email' : 'Share price list on WhatsApp'}
            subtitle={
              shareTarget.kind === 'email'
                ? 'Open an email draft with all rules from the selected scope.'
                : 'Send all rules from the selected scope using your connected WhatsApp account.'
            }
            submitLabel={shareTarget.kind === 'email' ? 'Open draft' : 'Send on WhatsApp'}
            saving={false}
            values={{ recipient: shareTarget.recipient }}
            onClose={() => setShareTarget(null)}
            onChange={(_, value) => setShareTarget({ ...shareTarget, recipient: value })}
            fields={[
              {
                key: 'recipient',
                label: shareTarget.kind === 'email' ? 'Email address' : 'Phone number (with country code)',
                type: shareTarget.kind === 'email' ? 'email' : 'tel',
                required: true,
              },
            ]}
            onSubmit={event => {
              event.preventDefault();
              const recipient = shareTarget.recipient.trim();
              if (!recipient) return;
              if (shareTarget.kind === 'email') shareViaEmail(recipient, shareTarget.subject, shareTarget.message);
              else shareViaWhatsApp(recipient, shareTarget.message);
              setShareTarget(null);
            }}
          />
        )}
      </AnimatePresence>
      {canWrite && csvImportOpen && (
        <CsvImport
          templateName="price_list_template"
          itemLabel="price rules"
          hint={
            serviceCatalogUx
              ? 'Service catalog: missing items are created from this import (Prices is your inventory).'
              : undefined
          }
          columns={[
            {
              key: 'productName',
              label: serviceCatalogUx ? 'Item Name' : 'Product Name',
              required: true,
            },
            {
              key: 'vendorName',
              label: `${partySingular} Name (empty = generic / all)`,
            },
            { key: 'minQty', label: 'Min Qty' },
            { key: 'maxQty', label: 'Max Qty' },
            { key: 'price', label: 'Price', required: true },
            { key: 'name', label: 'Rule Name' },
            { key: 'validFrom', label: 'Valid From (YYYY-MM-DD)' },
            { key: 'validTo', label: 'Valid To (YYYY-MM-DD)' },
          ]}
          onClose={() => setCsvImportOpen(false)}
          onImport={async rows => {
            const mapped = rows.map(r => ({
              productName: r.productName || r.ProductName || r.product || '',
              vendorName: r.vendorName || r.VendorName || r.vendor || '',
              minQty: r.minQty || r.MinQty || '1',
              maxQty: r.maxQty || r.MaxQty || '',
              price: r.price || r.Price || '',
              name: r.name || r.ruleName || r.Name || '',
              validFrom: r.validFrom || r.ValidFrom || r.valid_from || '',
              validTo: r.validTo || r.ValidTo || r.valid_to || '',
            }));
            const result = await fetchApi<{ success: number; errors: string[] }>('/price-lists/bulk', {
              method: 'POST',
              body: JSON.stringify({ rules: mapped }),
            });
            load();
            if (result.success > 0) toast(`${result.success} price rule(s) imported`, 'success');
            return { success: result.success, errors: result.errors };
          }}
        />
      )}
    </motion.div>
  );
}
