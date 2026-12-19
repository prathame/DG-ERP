import { WebMastersHub } from '../../../apps/web/features/masters/WebMastersHub';
import { isElectronAppShell } from '../../lib/mobileAppShell';
import React, { useState, useEffect, lazy, Suspense, Fragment } from 'react';
import { motion } from 'motion/react';
import {
  Users,
  ShoppingCart,
  ShoppingBag,
  Gift,
  Package,
  CreditCard,
  Link2,
  Plus,
  Tag,
  Wallet,
  Truck,
  IndianRupee,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { useBusinessConfig } from '../../lib/businessTypeConfig';
import { api } from '../../api';
import { isServicePhoneUx, isServiceProductUx } from '../../platforms/service-cloud/mode';
import { isDesktopGlassUi } from '../../lib/desktopGlass';
import { isMobileAppShell } from '../../lib/mobileAppShell';
import { isGstBillingEnabled } from '../../lib/billSettingsFlags';
import { useTranslation } from '../../i18n';
import { tb } from '../../i18n/businessLabels';
import type { Tab, Vendor, Customer, Bank, Product } from '../../types';
import { LoadingSpinner, MobilePillTabs, MobileListRow, MobileFab, MobileEmptyState } from '../../components/ui';
import { useEscapeKey } from '../../lib/useEscapeKey';
import { asMasterCount } from '../../lib/masterCount';
import { DesktopMastersHub } from '../../../apps/desktop/src/features/masters/DesktopMastersHub';
import { MobileMastersHub } from '../../../apps/mobile/src/features/masters/MobileMastersHub';
import {
  filterMastersForBusinessType,
  isHotelRestaurantBusiness,
  isMasterAllowedForHotel,
} from '../../../shared/hotelMasters';
import type { AccessLevel } from '../../lib/tabAccess';

const CustomerMasterView = lazy(() => import('./CustomerMasterView').then(m => ({ default: m.CustomerMasterView })));
const VendorMasterView = lazy(() => import('./VendorMasterView').then(m => ({ default: m.VendorMasterView })));
const BankMasterView = lazy(() => import('./BankMasterView').then(m => ({ default: m.BankMasterView })));
const VendorCustomerMappingView = lazy(() =>
  import('./VendorCustomerMappingView').then(m => ({ default: m.VendorCustomerMappingView })),
);
const RewardRulesView = lazy(() => import('./RewardRulesView').then(m => ({ default: m.RewardRulesView })));
const PriceListView = lazy(() => import('./PriceListView').then(m => ({ default: m.PriceListView })));
const StaffMasterView = lazy(() => import('./StaffMasterView').then(m => ({ default: m.StaffMasterView })));

/** Hub ids — `item` / `expenses` / `collections` are shortcuts to other tabs. */
export type MasterType =
  | 'customer'
  | 'vendor'
  | 'item'
  | 'bank'
  | 'mapping'
  | 'rewardRules'
  | 'priceList'
  | 'staff'
  | 'expenses'
  | 'collections'
  /** @deprecated Prefer Accounts → Data import (`book_import`). Kept for old deep links. */
  | 'importData';

type StaffRow = { id: string; name: string; phone?: string; role?: string };

const MasterFallback = () => (
  <div className="flex items-center justify-center py-16">
    <LoadingSpinner size="lg" />
  </div>
);

export function MastersView({
  setActiveTab,
  user,
  businessType = 'manufacturer',
  launch,
  onLaunchConsumed,
  accessLevel = 'full',
}: {
  setActiveTab: (tab: Tab) => void;
  user?: Record<string, unknown> | null;
  businessType?: string;
  /** Optional deep-link from global top search (⌘K). */
  launch?: {
    master?: MasterType;
    vendorId?: string;
    staffId?: string;
    staffName?: string;
    name?: string;
  } | null;
  onLaunchConsumed?: () => void;
  accessLevel?: AccessLevel;
}) {
  const { t } = useTranslation();
  const cfg = useBusinessConfig();
  const bizType = businessType ?? cfg.type;
  const servicePhoneUx = isServicePhoneUx(bizType);
  /** Service business type only (desktop + Cap) — manufacturer/dealer Masters unchanged. */
  const serviceCatalogUx = isServiceProductUx(bizType);
  const desktopGlass = isDesktopGlassUi(bizType);
  /** Cap non-service tile hub — service keeps pill+list */
  const capMobileHub = isMobileAppShell() && !servicePhoneUx;
  /** Short pill labels for phone hub (Emergent-style). Vendor/Client uses `m.name` from cfg.labels.vendors. */
  const pillLabel = (id: MasterType): string => {
    const map: Partial<Record<MasterType, string>> = {
      item: t('masters.products'),
      customer: t('masters.customers'),
      bank: t('masters.banks'),
      staff: t('masters.staff'),
      priceList: t('masters.prices'),
      expenses: t('masters.expenses'),
      collections: tabConfig['finance']?.label || t('nav.collections'),
      mapping: t('masters.mapping'),
      rewardRules: t('nav.rewards'),
    };
    return map[id] || '';
  };
  const isVendor = user?.role === 'Vendor' && user?.vendorId;
  const isDirectSell = cfg.type === 'dealer' || cfg.type === 'retail' || cfg.type === 'silver_casting';
  const tabConfig = (user?.tabConfig ?? {}) as Record<string, { label?: string; visible?: boolean }>;
  const tv = (key: string) => tabConfig[key]?.visible !== false;
  const hasCustomerTracking = tv('sales') && cfg.features.customerTracking;

  const [masterCounts, setMasterCounts] = useState({ customer: 0, vendor: 0, item: 0, bank: 0, staff: 0 });
  /** Full-screen detail (desktop flow + phone “open manage”). */
  const [selectedMaster, setSelectedMaster] = useState<MasterType | null>(null);
  /** When opening Staff manage from a hub row, jump into that person’s payments. */
  const [focusStaffId, setFocusStaffId] = useState<string | null>(null);
  const [focusStaffName, setFocusStaffName] = useState<string | null>(null);
  /** Optional vendor id deep-link (non-service invoice hub; service Directory is create-only). */
  const [focusVendorId, setFocusVendorId] = useState<string | null>(null);
  /** Phone hub selected pill. */
  const [hubTab, setHubTab] = useState<MasterType | null>(null);
  const [hubLoading, setHubLoading] = useState(false);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [banks, setBanks] = useState<Bank[]>([]);
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [showHsnSac, setShowHsnSac] = useState(() => isGstBillingEnabled(null));

  const refreshCounts = () => {
    api.masters
      .counts()
      .then(c => {
        setMasterCounts({
          customer: asMasterCount(c.customerMaster),
          vendor: asMasterCount(c.vendorMaster),
          item: asMasterCount(c.itemMaster),
          bank: asMasterCount(c.bankMaster),
          staff: asMasterCount(c.staffCount),
        });
      })
      .catch(() => {});
  };

  useEffect(() => {
    if (selectedMaster) return;
    refreshCounts();
  }, [selectedMaster]);

  useEffect(() => {
    api.settings
      .getBillSettings()
      .then(s => setShowHsnSac(isGstBillingEnabled(s)))
      .catch(() => {});
  }, []);

  // Global top search → open the matching Masters section (no verify).
  useEffect(() => {
    if (!launch?.master) return;
    const master = launch.master;
    const biz = businessType ?? cfg.type;
    // Hotel: only bank / staff are safe; everything else → Settings (Users / bill setup).
    if (isHotelRestaurantBusiness(biz) && !isMasterAllowedForHotel(master)) {
      setActiveTab('settings');
      onLaunchConsumed?.();
      return;
    }
    // Service: no Inventory Products — Price List is the catalog (same as Cap service).
    if (master === 'item' && serviceCatalogUx) {
      setSelectedMaster('priceList');
      onLaunchConsumed?.();
      return;
    }
    if (master === 'item' && !serviceCatalogUx) {
      setActiveTab('inventory');
      onLaunchConsumed?.();
      return;
    }
    if (master === 'expenses') {
      setActiveTab('purchases');
      onLaunchConsumed?.();
      return;
    }
    if (master === 'collections') {
      setActiveTab('finance');
      onLaunchConsumed?.();
      return;
    }
    // Data import lives under Accounts (single home).
    if (master === 'importData') {
      setActiveTab('book_import');
      onLaunchConsumed?.();
      return;
    }
    if (master === 'staff') {
      setFocusStaffId(launch.staffId ?? null);
      setFocusStaffName(launch.staffName ?? null);
      setFocusVendorId(null);
      setSelectedMaster('staff');
    } else if (master === 'vendor') {
      setFocusVendorId(launch.vendorId ?? null);
      setFocusStaffId(null);
      setFocusStaffName(null);
      setSelectedMaster('vendor');
    } else {
      setFocusStaffId(null);
      setFocusStaffName(null);
      setFocusVendorId(null);
      setSelectedMaster(master);
    }
    onLaunchConsumed?.();
  }, [launch, serviceCatalogUx, setActiveTab, onLaunchConsumed, businessType, cfg.type]);

  // Service (phone + desktop): no stock Products — Price List (Catalog + Clients) is the sellable catalog.
  const productsMaster = !serviceCatalogUx
    ? [
        {
          id: 'item' as const,
          name: tabConfig['inventory']?.label || t('masters.products'),
          count: masterCounts.item as number | string,
          icon: Package,
          color: 'text-orange-600',
          bg: 'bg-orange-50',
        },
      ]
    : [];
  const priceListMaster = {
    id: 'priceList' as const,
    name: serviceCatalogUx ? t('masters.prices') : 'Price List',
    count: '' as number | string,
    icon: Tag,
    color: 'text-rose-600',
    bg: 'bg-rose-50',
  };
  const allMasters = [
    ...productsMaster,
    {
      id: 'vendor' as const,
      name: tb(cfg.labels.vendors, t),
      count: masterCounts.vendor as number | string,
      icon: Truck,
      color: 'text-brand',
      bg: 'bg-orange-50',
    },
    // Service: Prices next to Clients — Catalog/Clients scope tabs live inside Price ListView.
    ...(serviceCatalogUx ? [priceListMaster] : []),
    // End-customer master is manufacturer/dealer — not used on service (Clients cover parties).
    ...(hasCustomerTracking && !isDirectSell && !serviceCatalogUx
      ? [
          {
            id: 'customer' as const,
            name: t('masters.customers'),
            count: masterCounts.customer as number | string,
            icon: Users,
            color: 'text-blue-600',
            bg: 'bg-blue-50',
          },
        ]
      : []),
    {
      id: 'bank' as const,
      name: t('masters.banks'),
      count: masterCounts.bank as number | string,
      icon: CreditCard,
      color: 'text-emerald-600',
      bg: 'bg-emerald-50',
    },
    {
      id: 'staff' as const,
      name: t('masters.staff'),
      count: masterCounts.staff as number | string,
      icon: Wallet,
      color: 'text-indigo-600',
      bg: 'bg-indigo-50',
    },
    // Service: Collections shortcut (also under Transactions) — money due / receive payments.
    ...(serviceCatalogUx && tv('finance')
      ? [
          {
            id: 'collections' as const,
            name: tabConfig['finance']?.label || t('nav.collections'),
            count: '' as number | string,
            icon: IndianRupee,
            color: 'text-emerald-700',
            bg: 'bg-emerald-50',
          },
        ]
      : []),
    // Shortcut to existing Purchases/Expenses screen (More → Expenses) — not a nested copy.
    ...(tv('purchases')
      ? [
          {
            id: 'expenses' as const,
            name: tabConfig['purchases']?.label || t('masters.expenses'),
            count: '' as number | string,
            icon: ShoppingBag,
            color: 'text-violet-600',
            bg: 'bg-violet-50',
          },
        ]
      : []),
    ...(!serviceCatalogUx ? [priceListMaster] : []),
    ...(tv('rewards')
      ? [
          {
            id: 'rewardRules' as const,
            name: 'Reward Rules',
            count: '' as number | string,
            icon: Gift,
            color: 'text-amber-600',
            bg: 'bg-amber-50',
          },
        ]
      : []),
    // Service has no vendor↔customer mapping — hide (manufacturer cloud keeps it).
    ...(hasCustomerTracking && !serviceCatalogUx
      ? [
          {
            id: 'mapping' as const,
            name: 'Vendor-Customer Map',
            count: '' as number | string,
            icon: Link2,
            color: 'text-cyan-600',
            bg: 'bg-cyan-50',
          },
        ]
      : []),
  ];
  const roleFiltered = isVendor ? allMasters.filter(m => m.id === 'customer') : allMasters;
  const masters = filterMastersForBusinessType(roleFiltered, bizType);
  const masterIdsKey = masters.map(m => m.id).join(',');

  // Hotel deep-link / stale state: close disallowed detail panes.
  useEffect(() => {
    if (!selectedMaster) return;
    if (!isHotelRestaurantBusiness(businessType ?? cfg.type)) return;
    if (!isMasterAllowedForHotel(selectedMaster)) {
      setSelectedMaster(null);
      setFocusStaffId(null);
      setFocusStaffName(null);
      setFocusVendorId(null);
    }
  }, [selectedMaster, businessType, cfg.type]);

  // Sync: never treat a removed pill (e.g. Products Offline) as active — avoids first-paint crash
  // before the repair effect runs (HMR / preserved state after af26121).
  const active: MasterType | undefined = hubTab && masters.some(m => m.id === hubTab) ? hubTab : masters[0]?.id;

  // Default / repair phone hub tab when the active pill was filtered out (e.g. Products Offline)
  useEffect(() => {
    const first = masters[0]?.id ?? null;
    if (hubTab && !masters.some(m => m.id === hubTab)) {
      setHubTab(first);
      return;
    }
    if (!hubTab && first) setHubTab(first);
    // masterIdsKey — stable when category set unchanged (avoids effect churn / update loops)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- masters identity changes every render
  }, [masterIdsKey, hubTab]);

  // Non-service: Products opens Inventory. Service never shows Products (Price List is catalog).
  useEffect(() => {
    if (selectedMaster === 'item' && serviceCatalogUx) {
      setSelectedMaster('priceList');
      return;
    }
    if (selectedMaster === 'item' && !serviceCatalogUx) {
      setSelectedMaster(null);
      setActiveTab('inventory');
    }
  }, [selectedMaster, serviceCatalogUx, setActiveTab]);

  // Load list for active hub pill (use resolved `active`, not stale hubTab)
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    setHubLoading(true);
    const done = () => {
      if (!cancelled) setHubLoading(false);
    };
    const asArray = <T,>(rows: unknown): T[] => (Array.isArray(rows) ? rows : []);
    if (active === 'vendor') {
      api.vendors
        .list()
        .then(rows => {
          if (!cancelled) setVendors(asArray(rows));
        })
        .catch(() => {
          if (!cancelled) setVendors([]);
        })
        .finally(done);
    } else if (active === 'customer') {
      api.customers
        .list()
        .then(rows => {
          if (!cancelled) setCustomers(asArray(rows));
        })
        .catch(() => {
          if (!cancelled) setCustomers([]);
        })
        .finally(done);
    } else if (active === 'item') {
      api.products
        .list()
        .then(rows => {
          if (!cancelled) setProducts(asArray(rows));
        })
        .catch(() => {
          if (!cancelled) setProducts([]);
        })
        .finally(done);
    } else if (active === 'bank') {
      api.banks
        .list()
        .then(rows => {
          if (!cancelled) setBanks(asArray(rows));
        })
        .catch(() => {
          if (!cancelled) setBanks([]);
        })
        .finally(done);
    } else if (active === 'staff') {
      api.staff
        .list()
        .then(rows => {
          if (!cancelled) setStaff(asArray<StaffRow>(rows));
        })
        .catch(() => {
          if (!cancelled) setStaff([]);
        })
        .finally(done);
    } else {
      done();
    }
    return () => {
      cancelled = true;
    };
  }, [active, servicePhoneUx]);

  const openFull = (id: MasterType, opts?: { staffId?: string; vendorId?: string }) => {
    if (id === 'item') {
      // Cloud manufacturer only — Offline never lists this pill.
      setActiveTab('inventory');
      return;
    }
    if (id === 'expenses') {
      setActiveTab('purchases');
      return;
    }
    if (id === 'collections') {
      setActiveTab('finance');
      return;
    }
    if (id === 'staff') setFocusStaffId(opts?.staffId ?? null);
    else setFocusStaffId(null);
    if (id === 'vendor') setFocusVendorId(opts?.vendorId ?? null);
    else setFocusVendorId(null);
    setSelectedMaster(id);
  };

  const handleMasterClick = (id: MasterType) => {
    openFull(id);
  };

  const closeSelectedMaster = () => {
    if (selectedMaster === 'staff' && (focusStaffId || focusStaffName)) setHubTab('staff');
    setSelectedMaster(null);
    setFocusStaffId(null);
    setFocusStaffName(null);
    setFocusVendorId(null);
  };

  useEscapeKey(() => {
    if (!selectedMaster) return false;
    closeSelectedMaster();
    return true;
  });

  if (selectedMaster === 'customer')
    return (
      <Suspense fallback={<MasterFallback />}>
        <CustomerMasterView
          onBack={closeSelectedMaster}
          onRefresh={refreshCounts}
          user={user}
          accessLevel={accessLevel}
        />
      </Suspense>
    );
  if (selectedMaster === 'vendor')
    return (
      <Suspense fallback={<MasterFallback />}>
        <VendorMasterView
          onBack={closeSelectedMaster}
          onRefresh={refreshCounts}
          businessType={cfg.type}
          initialVendorId={focusVendorId ?? undefined}
          accessLevel={accessLevel}
        />
      </Suspense>
    );
  if (selectedMaster === 'bank')
    return (
      <Suspense fallback={<MasterFallback />}>
        <BankMasterView onBack={closeSelectedMaster} onRefresh={refreshCounts} accessLevel={accessLevel} />
      </Suspense>
    );
  if (selectedMaster === 'mapping')
    return (
      <Suspense fallback={<MasterFallback />}>
        <VendorCustomerMappingView onBack={closeSelectedMaster} accessLevel={accessLevel} />
      </Suspense>
    );
  if (selectedMaster === 'rewardRules')
    return (
      <Suspense fallback={<MasterFallback />}>
        <RewardRulesView onBack={closeSelectedMaster} accessLevel={accessLevel} />
      </Suspense>
    );
  if (selectedMaster === 'priceList')
    return (
      <Suspense fallback={<MasterFallback />}>
        <PriceListView onBack={closeSelectedMaster} accessLevel={accessLevel} />
      </Suspense>
    );
  if (selectedMaster === 'staff')
    return (
      <Suspense fallback={<MasterFallback />}>
        <StaffMasterView
          onBack={closeSelectedMaster}
          onRefresh={refreshCounts}
          initialStaffId={focusStaffId ?? undefined}
          initialStaffName={focusStaffName ?? undefined}
          accessLevel={accessLevel}
        />
      </Suspense>
    );
  if (desktopGlass) {
    const MastersHub = isElectronAppShell() ? DesktopMastersHub : WebMastersHub;
    return (
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
        <MastersHub masters={masters} onOpen={handleMasterClick} />
      </motion.div>
    );
  }

  if (capMobileHub) {
    return (
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
        <MobileMastersHub masters={masters} onOpen={handleMasterClick} subtitle={t('masters.catalogPartners')} />
        {/* Tablet/desktop cards when Cap web is wide */}
        <div className="hidden sm:grid grid-cols-1 md:grid-cols-2 gap-6">
          {masters.map(m => {
            const Icon = m.icon;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => handleMasterClick(m.id)}
                className="w-full text-left bg-white p-6 rounded-2xl border border-gray-100 shadow-sm hover:shadow-md transition-all cursor-pointer group"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-4 min-w-0">
                    <div className={cn('p-4 rounded-2xl transition-transform group-hover:scale-110 shrink-0', m.bg)}>
                      {Icon ? <Icon className={m.color} size={22} /> : null}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-bold text-lg truncate">{m.name}</h3>
                      <p className="text-sm text-gray-500 truncate">
                        {m.count !== '' && m.count != null
                          ? `${asMasterCount(m.count)} records found`
                          : m.count || 'View & manage mapping'}
                      </p>
                    </div>
                  </div>
                  <div className="w-10 h-10 rounded-full bg-gray-50 flex items-center justify-center group-hover:bg-brand group-hover:text-white transition-colors shrink-0">
                    <Plus size={18} />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </motion.div>
    );
  }

  const activeMeta = masters.find(m => m.id === active);
  const ActiveIcon = activeMeta?.icon;
  const listHubTabs = new Set<MasterType>(['vendor', 'customer', 'item', 'bank', 'staff']);
  const showList = Boolean(active && listHubTabs.has(active));
  const partyLabel = tb(cfg.labels.vendors, t) || t('masters.clients');

  const fabLabel =
    active === 'vendor'
      ? partyLabel.replace(/s$/, '')
      : active === 'customer'
        ? t('masters.customer')
        : active === 'item'
          ? t('masters.product')
          : active === 'bank'
            ? t('masters.bank')
            : active === 'staff'
              ? t('masters.staff')
              : t('common.add');

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-3 sm:space-y-4 pb-14 sm:pb-0"
    >
      {/* Phone hub — Emergent-style: pills + list + FAB */}
      <div className="sm:hidden space-y-3">
        <p className="text-[11px] text-gray-500 px-0.5">
          {serviceCatalogUx ? t('masters.clientsRates') : t('masters.catalogPartners')}
        </p>
        <MobilePillTabs
          items={masters.map(m => {
            const Icon = m.icon;
            return {
              id: m.id,
              label: pillLabel(m.id) || m.name,
              icon: m.id === 'vendor' ? <Truck /> : Icon ? <Icon /> : undefined,
            };
          })}
          value={active || ''}
          onChange={id => {
            const next = id as MasterType;
            if (
              next === 'priceList' ||
              next === 'mapping' ||
              next === 'rewardRules' ||
              next === 'expenses' ||
              next === 'collections'
            ) {
              openFull(next);
              return;
            }
            setHubTab(next);
          }}
        />

        {hubLoading ? (
          <div className="py-12">
            <LoadingSpinner />
          </div>
        ) : showList && active === 'vendor' ? (
          vendors.length === 0 ? (
            <MobileEmptyState
              icon={<Truck />}
              title={t('masters.noClientsYet')}
              subtitle={serviceCatalogUx ? t('masters.addClientsMiracleHint') : t('masters.addFirstPartner')}
              actionLabel={`${t('common.add')} ${fabLabel}`}
              onAction={() => openFull('vendor')}
            />
          ) : (
            <div className="space-y-1.5">
              {vendors.map(v => (
                <Fragment key={v.id}>
                  <MobileListRow
                    icon={<Truck className="text-brand" />}
                    title={v.name}
                    subtitle={v.gstNumber ? `GSTIN: ${v.gstNumber}` : v.phone || v.contactPerson || '—'}
                    trailing={
                      !serviceCatalogUx && typeof v.totalSales === 'number' && v.totalSales > 0
                        ? `₹${v.totalSales.toLocaleString('en-IN')}`
                        : undefined
                    }
                    meta={
                      !serviceCatalogUx && typeof v.totalSales === 'number' && v.totalSales > 0 ? 'Sales' : undefined
                    }
                    onClick={() => openFull('vendor')}
                  />
                </Fragment>
              ))}
            </div>
          )
        ) : showList && active === 'customer' ? (
          customers.length === 0 ? (
            <MobileEmptyState
              icon={<Users />}
              title={t('masters.noCustomersYet')}
              actionLabel={t('masters.addCustomer')}
              onAction={() => openFull('customer')}
            />
          ) : (
            <div className="space-y-1.5">
              {customers.map(c => (
                <Fragment key={c.id}>
                  <MobileListRow
                    icon={<Users className="text-blue-600" />}
                    title={c.name}
                    subtitle={c.phone || c.email || '—'}
                    onClick={() => openFull('customer')}
                  />
                </Fragment>
              ))}
            </div>
          )
        ) : showList && active === 'item' ? (
          products.length === 0 ? (
            <MobileEmptyState
              icon={<Package />}
              title={t('masters.noProductsYet')}
              actionLabel={t('masters.openProducts')}
              onAction={() => openFull('item')}
            />
          ) : (
            <div className="space-y-1.5">
              {products.map(p => (
                <Fragment key={p.id}>
                  <MobileListRow
                    icon={<Package className="text-orange-600" />}
                    title={p.name}
                    subtitle={(showHsnSac && p.hsnCode) || p.barcode || `Stock ${p.stock ?? 0}`}
                    trailing={typeof p.price === 'number' ? `₹${p.price.toLocaleString('en-IN')}` : undefined}
                    onClick={() => openFull('item')}
                  />
                </Fragment>
              ))}
            </div>
          )
        ) : showList && active === 'bank' ? (
          banks.length === 0 ? (
            <MobileEmptyState
              icon={<CreditCard />}
              title={t('masters.noBanksYet')}
              actionLabel={t('masters.addBank')}
              onAction={() => openFull('bank')}
            />
          ) : (
            <div className="space-y-1.5">
              {banks.map(b => (
                <Fragment key={b.id}>
                  <MobileListRow
                    icon={<CreditCard className="text-emerald-600" />}
                    title={b.name}
                    subtitle={b.bankName || b.accountNumber || '—'}
                    onClick={() => openFull('bank')}
                  />
                </Fragment>
              ))}
            </div>
          )
        ) : showList && active === 'staff' ? (
          staff.length === 0 ? (
            <MobileEmptyState
              icon={<Wallet />}
              title={t('masters.noStaffYet')}
              actionLabel={t('masters.addStaff')}
              onAction={() => openFull('staff')}
            />
          ) : (
            <div className="space-y-1.5">
              {staff.map(s => (
                <Fragment key={s.id}>
                  <MobileListRow
                    icon={<Wallet className="text-indigo-600" />}
                    title={s.name}
                    subtitle={s.role || s.phone || '—'}
                    onClick={() => openFull('staff', { staffId: s.id })}
                  />
                </Fragment>
              ))}
            </div>
          )
        ) : (
          <MobileEmptyState
            icon={ActiveIcon ? <ActiveIcon /> : <ShoppingCart />}
            title={activeMeta?.name || 'Masters'}
            subtitle="Open to manage records"
            actionLabel="Open"
            onAction={() => active && openFull(active)}
          />
        )}

        {showList && <MobileFab label={fabLabel} iconOnly onClick={() => active && openFull(active)} />}
      </div>

      {/* Desktop / tablet cards */}
      <div className="hidden sm:grid grid-cols-1 md:grid-cols-2 gap-6">
        {masters.map(m => {
          const Icon = m.icon;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => handleMasterClick(m.id)}
              className="w-full text-left bg-white p-6 rounded-2xl border border-gray-100 shadow-sm hover:shadow-md transition-all cursor-pointer group"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-4 min-w-0">
                  <div className={cn('p-4 rounded-2xl transition-transform group-hover:scale-110 shrink-0', m.bg)}>
                    {Icon ? <Icon className={m.color} size={22} /> : null}
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-bold text-lg truncate">{m.name}</h3>
                    <p className="text-sm text-gray-500 truncate">
                      {typeof m.count === 'number' ? `${m.count} records found` : m.count || 'View & manage mapping'}
                    </p>
                  </div>
                </div>
                <div className="w-10 h-10 rounded-full bg-gray-50 flex items-center justify-center group-hover:bg-brand group-hover:text-white transition-colors shrink-0">
                  <Plus size={18} />
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </motion.div>
  );
}
