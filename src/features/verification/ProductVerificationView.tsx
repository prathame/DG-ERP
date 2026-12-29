import React, { useState, useEffect, useRef } from 'react';
import { formatDate, openPrintWindow, printBillInWindow, PRINT_POPUP_BLOCKED } from '../../lib/utils';
import { api } from '../../api';
import { useToast } from '../../components/ui';
import { BarcodeScanner } from '../../components/ui/BarcodeScanner';
import { useDebounce } from '../../hooks/useDebounce';
import { session } from '../../lib/session';
import { useBusinessConfig } from '../../lib/businessTypeConfig';
import { isMobileAppShell, isElectronAppShell } from '../../lib/mobileAppShell';
import { useTranslation } from '../../i18n';
import { tb } from '../../i18n/businessLabels';
import { DesktopSearchVerifyPanel } from '../../../apps/desktop/src/features/verification/DesktopSearchVerifyPanel';
import { WebSearchVerifyPanel } from '../../../apps/web/features/verification/WebSearchVerifyPanel';
import { MobileSearchVerifyPanel } from '../../../apps/mobile/src/features/verification/MobileSearchVerifyPanel';
import type {
  VerificationResult,
  VerificationSearchResults,
  VerificationPartyDetail,
  VerificationStaffDetail,
  VerificationPanelProps,
} from '../../../packages/design/verification';

function esc(t: unknown): string {
  return String(t ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function ProductVerificationView() {
  const { toast } = useToast();
  const { t } = useTranslation();
  const cfg = useBusinessConfig();
  const partyPlural = tb(cfg.labels.vendors || 'Vendors', t);
  const partySingular = partyPlural.replace(/s$/i, '');
  const [barcode, setBarcode] = useState('');
  const [loading, setLoading] = useState(false);
  const [searching, setSearching] = useState(false);
  const [result, setResult] = useState<VerificationResult | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [searchResults, setSearchResults] = useState<VerificationSearchResults | null>(null);
  const [vendorDetail, setVendorDetail] = useState<VerificationPartyDetail | null>(null);
  const [staffDetail, setStaffDetail] = useState<VerificationStaffDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [searchRetry, setSearchRetry] = useState(0);
  const detailVersion = useRef(0);
  const searchVersion = useRef(0);
  const selected = useRef(false);
  const retry = useRef<() => void>(() => {});
  const debouncedBarcode = useDebounce(barcode, 200);
  const barcodeSystem = (() => {
    try {
      return (session.getUser() || {}).barcodeSystemEnabled !== false;
    } catch {
      return true;
    }
  })();

  useEffect(() => {
    const version = ++searchVersion.current;
    if (!debouncedBarcode.trim() || debouncedBarcode !== barcode || selected.current) return;
    setSearching(true);
    setError(null);
    api.search
      .global(debouncedBarcode)
      .then(data => {
        if (version === searchVersion.current) setSearchResults(data);
      })
      .catch(e => {
        if (version !== searchVersion.current) return;
        setError(e instanceof Error ? e.message : 'Search could not load. Try again.');
        retry.current = () => setSearchRetry(value => value + 1);
      })
      .finally(() => {
        if (version === searchVersion.current) setSearching(false);
      });
    return () => {
      searchVersion.current += 1;
    };
  }, [debouncedBarcode, barcode, searchRetry]);

  useEffect(
    () => () => {
      detailVersion.current += 1;
      searchVersion.current += 1;
    },
    [],
  );

  const clearDetails = () => {
    setResult(null);
    setNotFound(false);
    setVendorDetail(null);
    setStaffDetail(null);
  };
  const onQueryChange = (value: string) => {
    detailVersion.current += 1;
    searchVersion.current += 1;
    selected.current = false;
    setBarcode(value);
    clearDetails();
    setSearchResults(null);
    setLoading(false);
    setSearching(false);
    setError(null);
    setSearchRetry(value => value + 1);
  };
  const beginDetail = () => {
    selected.current = true;
    searchVersion.current += 1;
    setSearching(false);
    clearDetails();
    setError(null);
    setLoading(true);
    return ++detailVersion.current;
  };
  const handleVerify = (code?: string) => {
    const bc = (code || barcode).trim();
    if (!bc) {
      toast('Enter barcode or SKU', 'error');
      return;
    }
    const version = beginDetail();
    setBarcode(bc);
    retry.current = () => handleVerify(bc);
    api.products
      .verify(bc)
      .then(data => {
        if (version !== detailVersion.current) return;
        if (data.found) {
          setResult(data as unknown as VerificationResult);
          toast('Product found', 'success');
        } else setNotFound(true);
      })
      .catch(e => {
        if (version === detailVersion.current)
          setError(e instanceof Error ? e.message : 'Verification could not load. Try again.');
      })
      .finally(() => {
        if (version === detailVersion.current) setLoading(false);
      });
  };
  const selectVendor = (id: string) => {
    const version = beginDetail();
    retry.current = () => selectVendor(id);
    api.vendorFinance
      .detail(id)
      .then(data => {
        if (version === detailVersion.current) setVendorDetail(data as unknown as VerificationPartyDetail);
      })
      .catch(e => {
        if (version === detailVersion.current)
          setError(e instanceof Error ? e.message : 'Party details could not load.');
      })
      .finally(() => {
        if (version === detailVersion.current) setLoading(false);
      });
  };
  const selectStaff = (name: string) => {
    const version = beginDetail();
    retry.current = () => selectStaff(name);
    api.payroll
      .list({ staffName: name })
      .then(payments => {
        if (version === detailVersion.current) setStaffDetail({ name, payments });
      })
      .catch(e => {
        if (version === detailVersion.current)
          setError(e instanceof Error ? e.message : 'Staff payments could not load.');
      })
      .finally(() => {
        if (version === detailVersion.current) setLoading(false);
      });
  };
  const printPartyReport = () => {
    if (!vendorDetail) return;
    const d = vendorDetail;
    const companyName = (() => {
      try {
        return (session.getUser() || ({} as Record<string, unknown>)).companyName || 'Dhandho';
      } catch {
        return 'Dhandho';
      }
    })();
    const w = openPrintWindow();
    if (!w) {
      toast(PRINT_POPUP_BLOCKED, 'error');
      return;
    }
    printBillInWindow(
      w,
      `<!DOCTYPE html><html><head><title>${esc(d.vendor?.name)} — Report</title><style>
                body{font-family:Inter,sans-serif;margin:0;padding:40px;color:#1a1a1a}
                .header{border-bottom:3px solid #F27D26;padding-bottom:16px;margin-bottom:24px}
                .company{font-size:18px;font-weight:700}.sub{font-size:13px;color:#666;margin-top:4px}
                .stats{display:flex;gap:16px;margin-bottom:24px}.stat{flex:1;padding:12px;background:#f9fafb;border-radius:8px}
                .stat-label{font-size:10px;text-transform:uppercase;color:#999;font-weight:700}.stat-value{font-size:18px;font-weight:700;margin-top:4px}
                h4{font-size:12px;text-transform:uppercase;color:#666;margin:20px 0 8px;letter-spacing:0.5px}
                table{width:100%;border-collapse:collapse}th{text-align:left;padding:8px 10px;font-size:10px;text-transform:uppercase;color:#666;border-bottom:2px solid #e5e7eb;background:#f3f4f6}
                td{padding:8px 10px;border-bottom:1px solid #f3f4f6;font-size:12px}.r{text-align:right}
                .footer{margin-top:30px;text-align:center;font-size:10px;color:#999}
                @media print{body{padding:20px}}
              </style></head><body>
              <div class="header"><div class="company">${esc(companyName)}</div><div class="sub">${esc(d.vendor?.name || '')}${d.vendor?.phone ? ` • ${esc(d.vendor.phone)}` : ''}</div></div>
              <div class="stats">
                <div class="stat"><div class="stat-label">Billed</div><div class="stat-value" style="color:#2563eb">₹${(d.totalDistributedValue ?? 0).toLocaleString('en-IN')}</div></div>
                <div class="stat"><div class="stat-label">Paid</div><div class="stat-value" style="color:#059669">₹${(d.totalPaid ?? 0).toLocaleString('en-IN')}</div></div>
                <div class="stat"><div class="stat-label">Balance</div><div class="stat-value" style="color:${(d.balance ?? 0) > 0 ? '#dc2626' : '#059669'}">₹${Math.abs(d.balance ?? 0).toLocaleString('en-IN')}</div></div>
              </div>
              ${d.payments?.length ? `<h4>Payments</h4><table><thead><tr><th>Date</th><th>Method</th><th class="r">Amount</th></tr></thead><tbody>${d.payments.map(p => `<tr><td>${esc(formatDate(p.paymentDate))}</td><td>${esc(p.paymentMethod)}</td><td class="r" style="font-weight:600">₹${Number(p.amount).toLocaleString('en-IN')}</td></tr>`).join('')}</tbody></table>` : ''}
              ${d.distributions?.length ? `<h4>Distributions</h4><table><thead><tr><th>Date</th><th>Product</th><th class="r">Qty</th><th class="r">Total</th></tr></thead><tbody>${d.distributions.map(x => `<tr><td>${esc(formatDate(x.date))}</td><td>${esc(x.productName)}</td><td class="r">${x.quantity}</td><td class="r" style="font-weight:600">₹${Number(x.total).toLocaleString('en-IN')}</td></tr>`).join('')}</tbody></table>` : ''}
              <div class="footer">Generated on ${new Date().toLocaleDateString('en-IN')} • ${esc(companyName)}</div>
              </body></html>`,
      `${d.vendor?.name || 'Vendor'}-Report`,
    );
  };

  const Panel = isMobileAppShell()
    ? MobileSearchVerifyPanel
    : isElectronAppShell()
      ? DesktopSearchVerifyPanel
      : WebSearchVerifyPanel;
  const props: VerificationPanelProps = {
    partyPlural,
    partySingular,
    distributionLabel: tb(cfg.labels.distribution || 'Distribution', t),
    query: barcode,
    onQueryChange,
    loading,
    showScan: barcodeSystem,
    onScan: () => setScannerOpen(true),
    searchResults,
    result,
    notFound,
    partyDetail: vendorDetail,
    staffDetail,
    onVerifyBarcode: handleVerify,
    onSelectVendor: selectVendor,
    onSelectStaff: selectStaff,
    onClearParty: () => onQueryChange(barcode),
    onClearStaff: () => onQueryChange(barcode),
    onPrintParty: printPartyReport,
  };
  return (
    <div className="verification-workspace">
      {(loading || searching) && <p role="status">{loading ? 'Loading record…' : 'Searching…'}</p>}
      {error && (
        <div className="business-sheet accounts-register-controls" role="alert">
          <p className="record-field-error">{error}</p>
          <div className="business-actions">
            <button type="button" disabled={loading || searching} onClick={() => retry.current()}>
              Retry
            </button>
          </div>
        </div>
      )}
      <Panel {...props} />
      {scannerOpen && (
        <BarcodeScanner
          onScan={code => {
            setScannerOpen(false);
            handleVerify(code);
          }}
          onClose={() => setScannerOpen(false)}
        />
      )}
    </div>
  );
}
