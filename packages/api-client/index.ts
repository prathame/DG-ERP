import { session } from '../../src/lib/session';
import { resolveApiUrl } from '../../src/platforms/shared';
import { clientLogger, ensureCorrelationId } from '../../src/lib/logger';
import { isServiceMobileMode } from '../../src/platforms/service-mobile/mode';
import { serviceCloudClientHeader } from '../../src/platforms/service-cloud/mode';
import { appClientHeader } from '../../src/lib/deviceId';
import { defaultDateRangeFromReportingPeriod } from '../../src/lib/reportingPeriod';

export interface DistributionRecord {
  id: string;
  batchId?: string;
  productId: string;
  productName: string;
  barcode: string;
  vendorId: string;
  vendorName: string;
  distributionDate: string;
  status: string;
  discountPercent?: number;
  netPrice?: number | null;
  gstApplied?: boolean;
  billedPrice?: number | null;
}

function globalReportingRange(): { from: string; to: string } {
  return defaultDateRangeFromReportingPeriod();
}

function reportingRangeQuery(from?: string, to?: string): string {
  const qp = new URLSearchParams();
  const range = globalReportingRange();
  if (from || range.from) qp.set('from', from || range.from);
  if (to || range.to) qp.set('to', to || range.to);
  const qs = qp.toString();
  return qs ? `?${qs}` : '';
}

export interface DistributionBatch {
  batchId: string;
  vendorId: string;
  vendorName: string;
  distributionDate: string;
  productNames: string[];
  total: number;
  sold: number;
  replaced: number;
  damaged: number;
  availableWithVendor: number;
  billValue: number;
  discountPercent: number;
  /** True if any unit has gst_applied (legacy). Prefer gstUnits / deliverySet. */
  gstApplied: boolean;
  /** Unit counts for Tax Invoice vs Bill of Supply (#144 delivery set). */
  gstUnits?: number;
  nonGstUnits?: number;
  deliverySet?: {
    isDualDocs: boolean;
    outstandingScope: 'batch';
    gstDocNo: string | null;
    nonGstDocNo: string | null;
    gstDocKind: 'tax_invoice';
    nonGstDocKind: 'bill_of_supply';
  };
  amountPaid: number;
  balanceRemaining: number;
  ewbNumber?: string | null;
  irn?: string | null;
  irnQr?: string | null;
  dispatchStatus?: string;
}

export interface DistributionBatchItem {
  productId: string;
  productName: string;
  quantity: number;
  minQuantity: number;
  sold: number;
  replaced: number;
  damaged: number;
  discountPercent: number;
  withGst: boolean;
  /** Pre-discount unit price shown/edited in Record Sale / Edit Distribution. */
  unitPrice?: number;
  billedPrice?: number;
  netPrice?: number;
  priceIncludesGst?: boolean;
  gstRate?: number | null;
  availableStock: number;
}

export interface DistributionBatchDetail extends DistributionBatch {
  canDelete: boolean;
  items: DistributionBatchItem[];
}

export interface SaleRecord {
  id: string;
  barcode: string;
  productId: string;
  productName: string;
  vendorId: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  purchaseDate: string;
  rewardPointsEarned: number;
  salePrice?: number | null;
}

export interface ReplacementRecord {
  id: string;
  oldBarcode: string;
  newBarcode: string;
  warrantyId?: string | null;
  productId?: string | null;
  productName?: string | null;
  vendorId?: string | null;
  vendorName?: string | null;
  customerName: string;
  customerPhone: string;
  replacedDate: string;
  reason?: string | null;
  createdAt?: string;
}

export interface RewardRule {
  id: string;
  productsSoldThreshold: number;
  rewardPoints: number;
  description?: string | null;
}

export interface SaleBillData {
  id: string;
  barcode: string;
  productName: string;
  productDescription?: string | null;
  batchNumber?: string | null;
  productPrice: number;
  salePrice: number;
  warrantyMonths: number;
  customerName: string;
  customerPhone: string;
  customerEmail?: string | null;
  purchaseDate: string;
  rewardPointsEarned: number;
  vendor: {
    name: string;
    contactPerson?: string | null;
    phone?: string | null;
    email?: string | null;
    address?: string | null;
  };
  warranty?: { activationDate: string; expiryDate: string; status: string } | null;
  hsnCode?: string | null;
  gstRate: number;
  company: {
    name: string;
    contactName?: string | null;
    phone?: string | null;
    address?: string | null;
    gstNumber?: string | null;
  };
  vendorFinance?: { totalDistributedValue: number; totalPaid: number; balance: number } | null;
}

export interface DistributionBillData {
  challanId: string;
  batchId?: string | null;
  distributionDate: string;
  vendor: {
    name: string;
    contactPerson?: string | null;
    phone?: string | null;
    email?: string | null;
    address?: string | null;
    gstNumber?: string | null;
  };
  company: {
    name: string;
    contactName?: string | null;
    phone?: string | null;
    address?: string | null;
    gstNumber?: string | null;
  };
  gstRate: number;
  ewbNumber?: string | null;
  irn?: string | null;
  irnQr?: string | null;
  irnAckNo?: string | null;
  irnAckDt?: string | null;
  /** Linked Delivery Set metadata (non-service dual-doc Direction A) */
  deliverySet?: {
    isDualDocs: boolean;
    outstandingScope: 'batch';
    gstDocNo: string | null;
    nonGstDocNo: string | null;
    gstDocKind: 'tax_invoice';
    nonGstDocKind: 'bill_of_supply';
  };
  items: {
    sno: number;
    barcode: string;
    productName: string;
    batchNumber?: string | null;
    originalPrice: number;
    discountPercent: number;
    price: number;
    status: string;
    /** Per-unit source of truth for GST vs non-GST print/share */
    gstApplied?: boolean;
    billedPrice?: number;
  }[];
  groupedItems: {
    sno: number;
    productName: string;
    barcodeRange: string;
    quantity: number;
    originalPrice: number;
    discountPercent: number;
    netPrice: number;
    lineTotal: number;
  }[];
  totalQuantity: number;
  savedGstUnits: number;
  grossValue: number;
  totalDiscount: number;
  totalValue: number;
  totalBilled?: number;
  payment?: { totalDistributedValue: number; totalPaid: number; balance: number };
}

const getCache = new Map<string, { data: unknown; ts: number }>();
const GET_CACHE_TTL = 3000; // M6 fix: 3s (was 15s) — reduces stale UI after mutations

export function invalidateCache(prefix?: string) {
  if (!prefix) {
    getCache.clear();
    return;
  }
  for (const key of getCache.keys()) {
    if (key.includes(prefix)) getCache.delete(key);
  }
}

export async function fetchApi<T>(path: string, options?: RequestInit): Promise<T> {
  const token = session.getToken();
  const tenantId = session.getTenantId();
  const method = options?.method?.toUpperCase() || 'GET';

  // Cache GET requests for 3s to prevent duplicate calls on tab switch
  if (method === 'GET') {
    const cacheKey = `${tenantId}:${path}`;
    const cached = getCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < GET_CACHE_TTL) return cached.data as T;
  }

  // Invalidate in-memory GET cache on mutations
  if (method !== 'GET') {
    const segment = path.split('/')[1] || '';
    invalidateCache(segment);
    if (segment === 'invoice-finance') invalidateCache('invoices');
  }

  const authHeaders: Record<string, string> = {};
  if (token) authHeaders['Authorization'] = `Bearer ${token}`;
  if (tenantId) authHeaders['X-Tenant-ID'] = tenantId;
  const scClient = serviceCloudClientHeader();
  // Cap Online header wins when set; otherwise Electron / PWA / browser (`web`)
  authHeaders['X-DG-Client'] = scClient || appClientHeader();
  const correlationId = ensureCorrelationId();
  authHeaders['X-Correlation-ID'] = correlationId;

  // App paths are like `/products` — always resolve via `/api/...`
  const requestUrl = resolveApiUrl(`/api${path.startsWith('/') ? path : `/${path}`}`);
  const started = Date.now();

  // Offline stack only: ERP → on-device PGlite (never when Online latch is set)
  if (isServiceMobileMode()) {
    const { handleLocalApiRequest } = await import('../../src/platforms/service-mobile/local/router');
    const headers = { 'Content-Type': 'application/json', ...authHeaders, ...options?.headers };
    const bodyText =
      options?.body == null ? null : typeof options.body === 'string' ? options.body : JSON.stringify(options.body);
    const localRes = await handleLocalApiRequest(method, requestUrl, headers, bodyText);
    if (localRes) {
      return await handleResponse<T>(localRes, path, method, tenantId, correlationId, started);
    }
    // null → cloud path (should not happen for /api ERP); fall through to fetch
  }

  // Retry network blips only (TypeError). Never retry on 4xx/5xx.
  // GETs: up to 3 attempts (safe). Mutations: 1 retry only — reduces duplicate
  // create risk if the server saved but the response never reached the client.
  const isSafeRetry = method === 'GET' || method === 'HEAD';
  const MAX_RETRIES = isSafeRetry ? 3 : 2; // mutations: initial + 1 retry
  const RETRY_DELAY_MS = isSafeRetry ? [800, 1600, 3000] : [800];
  let lastError: unknown;

  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    try {
      const res = await fetch(requestUrl, {
        ...options,
        headers: { 'Content-Type': 'application/json', ...authHeaders, ...options?.headers },
      });

      // Server responded (even 4xx/5xx) — don't retry, fall through to handle below
      return await handleResponse<T>(res, path, method, tenantId, correlationId, started);
    } catch (err) {
      // Only retry on network failures (TypeError: Failed to fetch)
      if (!(err instanceof TypeError)) throw err;
      lastError = err;
      clientLogger.warn('API network retry', {
        path,
        method,
        attempt: attempt + 1,
        maxRetries: MAX_RETRIES,
        correlationId,
        error: err instanceof Error ? err.message : String(err),
      });
      if (attempt < MAX_RETRIES - 1) {
        await new Promise(r => setTimeout(r, RETRY_DELAY_MS[attempt] ?? 800));
      }
    }
  }
  clientLogger.exception('API network failure', lastError, {
    path,
    method,
    correlationId,
    durationMs: Date.now() - started,
  });

  throw new Error('Connection lost. Please check your internet and try again.');
}

async function handleResponse<T>(
  res: Response,
  path: string,
  method: string,
  tenantId: string | null,
  correlationId: string,
  started: number,
): Promise<T> {
  const serverCorrelation = res.headers.get('X-Correlation-ID') || correlationId;
  const durationMs = Date.now() - started;

  if (res.status === 401) {
    const isAuthEndpoint =
      path.startsWith('/auth/login') ||
      path.startsWith('/auth/signup') ||
      path.startsWith('/auth/reset') ||
      path.startsWith('/auth/forgot') ||
      path.startsWith('/super-admin/login');
    if (!isAuthEndpoint && session.getToken()) {
      const errBody = await res
        .clone()
        .json()
        .catch(() => ({}) as { error?: string; code?: string });
      const replaced = (errBody as { code?: string }).code === 'SESSION_REPLACED';
      clientLogger.warn(replaced ? 'Session replaced on another device' : 'Session expired — redirecting to login', {
        path,
        method,
        statusCode: 401,
        correlationId: serverCorrelation,
        durationMs,
        code: (errBody as { code?: string }).code,
      });
      const slug = session.getSlug();
      const pathSlug = window.location.pathname.match(/^\/([a-z0-9][a-z0-9-]*)/i)?.[1];
      session.clearAll();
      const sessionMsg = replaced
        ? (errBody as { error?: string }).error || 'Your account was signed in on another device. Please log in again.'
        : 'Session expired. Please log in again.';
      if (replaced) {
        try {
          sessionStorage.setItem('dg_session_replaced_msg', sessionMsg);
        } catch {
          /* ignore */
        }
        alert(sessionMsg);
      }
      const redirectSlug = slug || pathSlug;
      window.location.href = redirectSlug ? `/${redirectSlug}` : '/';
      // Reject so callers' finally/catch run (never-resolving promises left Saving… stuck)
      throw new Error(sessionMsg);
    }
  }
  if (res.status === 403) {
    const err = await res.json().catch(() => ({}));
    const msg = (err as { error?: string }).error || 'Access denied';
    if (msg.includes('suspended') || msg.includes('deleted')) {
      clientLogger.warn('Account suspended/deleted — redirecting', {
        path,
        statusCode: 403,
        correlationId: serverCorrelation,
      });
      const slug = session.getSlug();
      session.clearAll();
      alert(msg);
      window.location.href = slug ? `/${slug}` : '/';
      throw new Error(msg);
    }
    clientLogger.warn('API forbidden', { path, method, statusCode: 403, correlationId: serverCorrelation, durationMs });
    throw new Error(msg);
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    const msg = (err as { error?: string }).error || res.statusText;
    const level = res.status >= 500 ? 'error' : 'warn';
    clientLogger[level]('API request failed', {
      path,
      method,
      statusCode: res.status,
      correlationId: serverCorrelation,
      durationMs,
      error: msg,
    });
    throw new Error(msg);
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json();
  if (method === 'GET') {
    const cacheKey = `${tenantId}:${path}`;
    getCache.set(cacheKey, { data, ts: Date.now() });
  }
  return data;
}

export const api = {
  products: {
    list: (search?: string) =>
      fetchApi<import('../contracts').Product[]>(`/products${search ? `?search=${encodeURIComponent(search)}` : ''}`),
    lowStockCount: (threshold = 10) =>
      fetchApi<{ count: number; threshold: number }>(`/products/low-stock-count?threshold=${threshold}`),
    getByBarcode: (barcode: string) =>
      fetchApi<import('../contracts').Product>(`/products/by-barcode/${encodeURIComponent(barcode)}`),
    barcodeDetails: (id: string) =>
      fetchApi<{ date: string; barcodeFirst: string; barcodeLast: string; count: number }[]>(
        `/products/${id}/barcode-details`,
      ),
    getBarcodes: (id: string) =>
      fetchApi<{
        product: { id: string; name: string; price: number };
        barcodes: {
          barcode: string;
          status: string;
          grossWeight?: number | null;
          netWeight?: number | null;
          purity?: number | null;
          fineWeight?: number | null;
          huid?: string | null;
          makingAmount?: number | null;
          metalRate?: number | null;
        }[];
      }>(`/products/${id}/barcodes`),
    verify: (barcode: string) => fetchApi<Record<string, unknown>>(`/products/verify/${encodeURIComponent(barcode)}`),
    create: (
      data: Partial<Omit<import('../contracts').Product, 'id'>> & {
        name: string;
        rangeStart?: string;
        rangeEnd?: string;
        barcodePrefix?: string;
        barcodeMode?: 'prefix' | 'range' | 'auto' | 'none';
        quantity?: number;
        barcodePerBox?: boolean;
        priceIncludesGst?: boolean;
        costPrice?: number;
      },
    ) => fetchApi<import('../contracts').Product>('/products', { method: 'POST', body: JSON.stringify(data) }),
    addStock: (
      id: string,
      data: {
        barcodePrefix?: string;
        rangeStart?: string;
        rangeEnd?: string;
        quantity: number;
        barcodeMode?: 'prefix' | 'range' | 'auto' | 'none';
        barcodePerBox?: boolean;
        packSize?: number;
      },
    ) =>
      fetchApi<import('../contracts').Product>(`/products/${id}/add-stock`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (id: string, data: Partial<import('../contracts').Product>) =>
      fetchApi<import('../contracts').Product>(`/products/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    delete: (id: string) => fetchApi<void>(`/products/${id}`, { method: 'DELETE' }),
  },
  metal: {
    intake: (data: {
      productId: string;
      grossWeight?: number;
      netWeight: number;
      purity: number;
      makingRate?: number;
      makingAmount?: number;
      huid?: string;
      metalRate?: number;
      barcodePrefix?: string;
      barcode?: string;
    }) =>
      fetchApi<{
        id: string;
        productId: string;
        productName: string;
        barcode: string;
        batchId: string;
        status: string;
        grossWeight: number;
        netWeight: number;
        purity: number;
        fineWeight: number;
        makingRate: number | null;
        makingAmount: number;
        huid: string | null;
        metalRate: number | null;
        suggestedPrice: number;
      }>('/metal/intake', { method: 'POST', body: JSON.stringify(data) }),
    fineLedger: (params?: { from?: string; to?: string }) => {
      const q = new URLSearchParams();
      if (params?.from) q.set('from', params.from);
      if (params?.to) q.set('to', params.to);
      const query = q.toString();
      return fetchApi<{
        from: string | null;
        to: string | null;
        intake: { purity: number; pieces: number; netWeight: number; fineWeight: number }[];
        sold: { purity: number; pieces: number; netWeight: number; fineWeight: number }[];
        inStock: { purity: number; pieces: number; netWeight: number; fineWeight: number }[];
        totals: { fineIn: number; fineOut: number; fineOnHand: number };
      }>(`/metal/fine-ledger${query ? `?${query}` : ''}`);
    },
  },
  warranties: {
    list: (params?: {
      search?: string;
      status?: string;
      vendorId?: string;
      page?: number;
      dateRange?: string;
      dateFrom?: string;
      dateTo?: string;
    }) => {
      const q = new URLSearchParams();
      if (params?.search) q.set('search', params.search);
      if (params?.status) q.set('status', params.status);
      if (params?.vendorId) q.set('vendorId', params.vendorId);
      if (params?.page) q.set('page', String(params.page));
      if (params?.dateRange) q.set('dateRange', params.dateRange);
      if (params?.dateFrom) q.set('dateFrom', params.dateFrom);
      if (params?.dateTo) q.set('dateTo', params.dateTo);
      const query = q.toString();
      return fetchApi<{ data: import('../contracts').Warranty[]; total: number; page: number; totalPages: number }>(
        `/warranties${query ? `?${query}` : ''}`,
      );
    },
    create: (data: { barcode: string; customerName: string; customerPhone: string }) =>
      fetchApi<import('../contracts').Warranty>('/warranties', { method: 'POST', body: JSON.stringify(data) }),
    update: (
      id: string,
      data: Partial<{ customerName: string; customerPhone: string; status: string; replacedBarcode: string | null }>,
    ) => fetchApi<import('../contracts').Warranty>(`/warranties/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    delete: (id: string) => fetchApi<void>(`/warranties/${id}`, { method: 'DELETE' }),
  },
  replacements: {
    list: (vendorId?: string) =>
      fetchApi<ReplacementRecord[]>(`/replacements${vendorId ? `?vendorId=${encodeURIComponent(vendorId)}` : ''}`),
    validateOld: (barcode: string, vendorId?: string) =>
      fetchApi<{
        valid: boolean;
        vendorId?: string;
        vendorName?: string;
        productId?: string;
        productName?: string | null;
        customerName?: string;
        customerPhone?: string;
        customerEmail?: string;
        error?: string;
      }>(
        `/replacements/validate-old/${encodeURIComponent(barcode)}${vendorId ? `?vendorId=${encodeURIComponent(vendorId)}` : ''}`,
      ),
    validateNew: (barcode: string, vendorId: string) =>
      fetchApi<{
        valid: boolean;
        vendorId?: string;
        vendorName?: string;
        productId?: string;
        productName?: string;
        error?: string;
      }>(`/replacements/validate-new/${encodeURIComponent(barcode)}?vendorId=${encodeURIComponent(vendorId)}`),
    create: (data: {
      oldBarcode: string;
      newBarcode: string;
      warrantyId?: string;
      customerName: string;
      customerPhone: string;
      replacedDate?: string;
      reason?: string;
      vendorId?: string;
    }) => fetchApi<ReplacementRecord>('/replacements', { method: 'POST', body: JSON.stringify(data) }),
  },
  redemptionSettings: {
    get: () => fetchApi<{ minBalance: number; minPoints: number }>('/redemption-settings'),
    update: (data: { minBalance: number; minPoints: number }) =>
      fetchApi<{ minBalance: number; minPoints: number }>('/redemption-settings', {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
  },
  rewards: {
    list: (type?: string, vendorId?: string) => {
      const q = new URLSearchParams();
      if (type && type !== 'All') q.set('type', type);
      if (vendorId) q.set('vendorId', vendorId);
      const query = q.toString();
      return fetchApi<import('../contracts').RewardPoint[]>(`/rewards${query ? `?${query}` : ''}`);
    },
    balance: () => fetchApi<{ balance: number }>('/rewards/balance'),
    create: (data: Omit<import('../contracts').RewardPoint, 'id' | 'date'> & { date?: string; vendorId?: string }) =>
      fetchApi<import('../contracts').RewardPoint>('/rewards', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: Partial<import('../contracts').RewardPoint>) =>
      fetchApi<import('../contracts').RewardPoint>(`/rewards/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    delete: (id: string) => fetchApi<void>(`/rewards/${id}`, { method: 'DELETE' }),
  },
  dashboard: {
    stats: () =>
      fetchApi<{
        totalRevenue: number;
        activeWarranties: number;
        pendingClaims: number;
        rewardPointsIssued: number;
        totalProducts?: number;
        productsDistributed?: number;
        productsSold?: number;
        vendorRewardPoints?: number;
        availableInInventory?: number;
        totalBeforeDistribution?: number;
      }>('/dashboard/stats'),
    rewardsSummary: () =>
      fetchApi<{
        vendorSummaries: { vendorId: string; vendorName: string; productsSold: number; totalRewardPoints: number }[];
      }>('/dashboard/rewards-summary'),
    recentActivity: (from?: string, to?: string, limit?: number) => {
      const qp = new URLSearchParams();
      const range = globalReportingRange();
      if (from || range.from) qp.set('from', from || range.from);
      if (to || range.to) qp.set('to', to || range.to);
      if (limit != null) qp.set('limit', String(limit));
      const qs = qp.toString();
      return fetchApi<{ type: string; id: string; label: string; amount: number; date: string }[]>(
        `/analytics/recent-activity${qs ? `?${qs}` : ''}`,
      );
    },
    /** Month activity for Analytics day calendar (high limit, explicit from/to). */
    calendarActivity: (from: string, to: string) => {
      const qp = new URLSearchParams({ from, to, limit: '500' });
      return fetchApi<{ type: string; id: string; label: string; amount: number; date: string }[]>(
        `/analytics/recent-activity?${qp}`,
      );
    },
    overview: (from?: string, to?: string) => {
      // M6 fix: use GET with query params instead of experimental QUERY method
      const qp = new URLSearchParams();
      if (from) qp.set('from', from);
      if (to) qp.set('to', to);
      const qs = qp.toString();
      return fetchApi<{
        money: {
          collections: number;
          revenue: number;
          /** Miracle cash-book income (rent/scrap/misc) — separate from party sales */
          cashIncome?: number;
          distribution: number;
          expenses: number;
          outstanding: number;
          invoiceOutstanding: number;
        };
        recentActivity: { type: string; id: string; label: string; amount: number; date: string }[];
        topVendors: { vendorId: string; vendorName: string; balance: number }[];
        counts: {
          customerMaster: number;
          vendorMaster: number;
          itemMaster: number;
          bankMaster: number;
          staffCount: number;
        };
      }>(`/analytics/overview${qs ? '?' + qs : ''}`, { method: 'GET' });
    },
    vendor: (vendorId: string) =>
      fetchApi<{
        vendor: { id: string; name: string; totalSales: number; totalRewardPoints: number };
        assignedProducts: { id: string; productName: string; barcode: string; rewardPointsValue: number }[];
        salesHistory: {
          id: string;
          productName: string;
          customerName: string;
          purchaseDate: string;
          rewardPointsEarned: number;
        }[];
      }>(`/dashboard/vendor/${vendorId}`),
  },
  distribution: {
    list: (vendorId?: string, batchId?: string, from?: string, to?: string) => {
      const q = new URLSearchParams();
      if (vendorId) q.set('vendorId', vendorId);
      if (batchId) q.set('batchId', batchId);
      const range = globalReportingRange();
      q.set('from', from || range.from);
      q.set('to', to || range.to);
      const qs = q.toString();
      return fetchApi<DistributionRecord[]>(`/distribution${qs ? `?${qs}` : ''}`);
    },
    batches: (vendorId?: string, from?: string, to?: string) => {
      const q = new URLSearchParams();
      if (vendorId) q.set('vendorId', vendorId);
      const range = globalReportingRange();
      q.set('from', from || range.from);
      q.set('to', to || range.to);
      return fetchApi<DistributionBatch[]>(`/distribution/batches?${q.toString()}`);
    },
    summary: (from?: string, to?: string) => {
      const q = new URLSearchParams();
      const range = globalReportingRange();
      q.set('from', from || range.from);
      q.set('to', to || range.to);
      return fetchApi<{
        totalBeforeDistribution: number;
        availableInInventory: number;
        totalDistributed: number;
        vendorStats: {
          vendorId: string;
          vendorName: string;
          distributed: number;
          sold: number;
          replaced: number;
          damaged: number;
          availableWithVendor: number;
        }[];
      }>(`/distribution/summary?${q.toString()}`);
    },
    createBatch: (data: {
      vendorId: string;
      distributionDate?: string;
      amountPaid?: number;
      gstRate?: number;
      items: {
        productId: string;
        quantity: number;
        discountPercent?: number;
        withGst?: boolean;
        customPrice?: number;
      }[];
    }) => fetchApi<DistributionBatch>('/distribution/batch', { method: 'POST', body: JSON.stringify(data) }),
    create: (data: {
      productId: string;
      vendorId: string;
      distributionDate?: string;
      quantity?: number;
      discountPercent?: number;
      amountPaid?: number;
      withGst?: boolean;
      gstRate?: number;
      batchId?: string;
    }) => fetchApi<DistributionRecord>('/distribution', { method: 'POST', body: JSON.stringify(data) }),
    updateBatch: (
      batchId: string,
      data: {
        distributionDate?: string;
        gstRate?: number;
        items?: {
          productId: string;
          quantity: number;
          discountPercent?: number;
          withGst?: boolean;
          customPrice?: number;
        }[];
      },
    ) =>
      fetchApi<DistributionBatch & { deleted?: boolean }>(`/distribution/batch/${encodeURIComponent(batchId)}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    getBatch: (batchId: string) =>
      fetchApi<DistributionBatchDetail>(`/distribution/batch/${encodeURIComponent(batchId)}`),
    deleteBatch: (batchId: string) =>
      fetchApi<{ ok: boolean; batchId: string; unitsReturned: number }>(
        `/distribution/batch/${encodeURIComponent(batchId)}`,
        { method: 'DELETE' },
      ),
    applyBilling: (data: {
      vendorId?: string;
      batchId?: string;
      gstUnits: number;
      nonGstUnits: number;
      gstRate: number;
    }) => fetchApi<{ ok: boolean }>('/distribution/apply-billing', { method: 'PUT', body: JSON.stringify(data) }),
    returnBatch: (batchId: string, items: { productId: string; quantity: number }[]) =>
      fetchApi<{ id: string; billed: number; taxable: number; tax: number }>(
        `/distribution/batch/${encodeURIComponent(batchId)}/return`,
        { method: 'POST', body: JSON.stringify({ items }) },
      ),
    getBill: (params: { vendorId?: string; batchId?: string; productId?: string; distributionDate?: string }) => {
      const q = new URLSearchParams();
      if (params.vendorId) q.set('vendorId', params.vendorId);
      if (params.batchId) q.set('batchId', params.batchId);
      if (params.productId) q.set('productId', params.productId);
      if (params.distributionDate) q.set('distributionDate', params.distributionDate);
      return fetchApi<DistributionBillData>(`/distribution/bill?${q.toString()}`);
    },
  },
  sales: {
    validate: (barcode: string, vendorId?: string) =>
      fetchApi<{
        valid: boolean;
        productId?: string;
        productName?: string;
        vendorId?: string;
        vendorName?: string;
        rewardPointsValue?: number;
        price?: number;
        error?: string;
      }>(
        `/sales/validate/${encodeURIComponent(barcode)}${vendorId ? `?vendorId=${encodeURIComponent(vendorId)}` : ''}`,
      ),
    create: (data: {
      barcode: string;
      customerName: string;
      customerPhone?: string;
      customerEmail?: string;
      purchaseDate?: string;
      salePrice?: number | string;
    }) => fetchApi<SaleRecord>('/sales', { method: 'POST', body: JSON.stringify(data) }),
    list: (params?: { vendorId?: string; page?: number; dateRange?: string; dateFrom?: string; dateTo?: string }) => {
      const q = new URLSearchParams();
      if (params?.vendorId) q.set('vendorId', params.vendorId);
      if (params?.page) q.set('page', String(params.page));
      if (params?.dateRange) q.set('dateRange', params.dateRange);
      const range = globalReportingRange();
      q.set('dateFrom', params?.dateFrom || range.from);
      q.set('dateTo', params?.dateTo || range.to);
      const qs = q.toString();
      return fetchApi<{ data: SaleRecord[]; total: number; page: number; totalPages: number }>(
        `/sales${qs ? `?${qs}` : ''}`,
      );
    },
    getBill: (saleId: string) => fetchApi<SaleBillData>(`/sales/${encodeURIComponent(saleId)}/bill`),
  },
  rewardRules: {
    list: () => fetchApi<RewardRule[]>('/reward-rules'),
    create: (data: { productsSoldThreshold: number; rewardPoints: number; description?: string }) =>
      fetchApi<RewardRule>('/reward-rules', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: Partial<RewardRule>) =>
      fetchApi<RewardRule>(`/reward-rules/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    delete: (id: string) => fetchApi<void>(`/reward-rules/${id}`, { method: 'DELETE' }),
  },
  masters: {
    counts: () =>
      fetchApi<{
        customerMaster: number;
        vendorMaster: number;
        itemMaster: number;
        bankMaster: number;
        staffCount?: number;
      }>('/masters/counts'),
  },
  customers: {
    list: (search?: string, vendorId?: string) => {
      const q = new URLSearchParams();
      if (search) q.set('search', search);
      if (vendorId) q.set('vendorId', vendorId);
      const query = q.toString();
      return fetchApi<import('../contracts').Customer[]>(`/customers${query ? `?${query}` : ''}`);
    },
    purchases: (id: string) =>
      fetchApi<
        {
          productName: string;
          productId: string;
          vendorName: string;
          vendorId: string;
          barcode: string;
          purchaseDate: string;
        }[]
      >(`/customers/${id}/purchases`),
    create: (data: Omit<import('../contracts').Customer, 'id'>) =>
      fetchApi<import('../contracts').Customer>('/customers', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: Partial<import('../contracts').Customer>) =>
      fetchApi<import('../contracts').Customer>(`/customers/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    delete: (id: string) => fetchApi<void>(`/customers/${id}`, { method: 'DELETE' }),
    setVendor: (id: string, vendorId: string | null) =>
      fetchApi<import('../contracts').Customer>(`/customers/${id}/vendor`, {
        method: 'PUT',
        body: JSON.stringify({ vendorId }),
      }),
  },
  mapping: {
    vendorsWithCustomers: () =>
      fetchApi<{
        vendors: {
          vendor: { id: string; name: string; contactPerson: string; phone: string };
          customers: { id: string; name: string; phone: string; email: string }[];
        }[];
        directCustomers: { id: string; name: string; phone: string; email: string }[];
      }>('/mapping/vendors-with-customers'),
  },
  vendors: {
    list: (search?: string) =>
      fetchApi<import('../contracts').Vendor[]>(`/vendors${search ? `?search=${encodeURIComponent(search)}` : ''}`),
    create: (data: Omit<import('../contracts').Vendor, 'id'>) =>
      fetchApi<import('../contracts').Vendor & { credentials?: { email: string; password: string } | null }>(
        '/vendors',
        {
          method: 'POST',
          body: JSON.stringify(data),
        },
      ),
    update: (id: string, data: Partial<import('../contracts').Vendor>) =>
      fetchApi<import('../contracts').Vendor>(`/vendors/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    delete: (id: string) => fetchApi<void>(`/vendors/${id}`, { method: 'DELETE' }),
    bulk: (vendors: { name: string; contactPerson?: string; phone?: string; email?: string; address?: string }[]) =>
      fetchApi<{
        success: number;
        errors: string[];
        credentials: { name: string; email: string; password: string; url: string }[];
      }>('/vendors/bulk', { method: 'POST', body: JSON.stringify({ vendors }) }),
    listShipTo: (vendorId: string) =>
      fetchApi<
        {
          id: string;
          vendorId: string;
          label: string | null;
          name: string;
          gstin: string | null;
          address: string | null;
          isDefault: boolean;
        }[]
      >(`/vendors/${vendorId}/ship-to`),
    createShipTo: (
      vendorId: string,
      data: { label?: string; name: string; gstin?: string; address?: string; isDefault?: boolean },
    ) =>
      fetchApi<{
        id: string;
        vendorId: string;
        label: string | null;
        name: string;
        gstin: string | null;
        address: string | null;
        isDefault: boolean;
      }>(`/vendors/${vendorId}/ship-to`, { method: 'POST', body: JSON.stringify(data) }),
    updateShipTo: (
      vendorId: string,
      shipToId: string,
      data: Partial<{ label: string; name: string; gstin: string; address: string; isDefault: boolean }>,
    ) =>
      fetchApi<{
        id: string;
        vendorId: string;
        label: string | null;
        name: string;
        gstin: string | null;
        address: string | null;
        isDefault: boolean;
      }>(`/vendors/${vendorId}/ship-to/${shipToId}`, { method: 'PUT', body: JSON.stringify(data) }),
    deleteShipTo: (vendorId: string, shipToId: string) =>
      fetchApi<void>(`/vendors/${vendorId}/ship-to/${shipToId}`, { method: 'DELETE' }),
  },
  banks: {
    list: (search?: string) =>
      fetchApi<import('../contracts').Bank[]>(`/banks${search ? `?search=${encodeURIComponent(search)}` : ''}`),
    create: (data: Omit<import('../contracts').Bank, 'id'>) =>
      fetchApi<import('../contracts').Bank>('/banks', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: Partial<import('../contracts').Bank>) =>
      fetchApi<import('../contracts').Bank>(`/banks/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    delete: (id: string) => fetchApi<void>(`/banks/${id}`, { method: 'DELETE' }),
  },
  invoiceFinance: {
    summary: (from?: string, to?: string) =>
      fetchApi<
        {
          partyKey: string;
          partyType: 'vendor' | 'customer' | null;
          partyId: string | null;
          clientName: string;
          clientPhone: string | null;
          invoiceCount: number;
          totalInvoiced: number;
          totalPaid: number;
          billDue?: number;
          advanceBalance?: number;
          balance: number;
        }[]
      >(`/invoice-finance/summary${reportingRangeQuery(from, to)}`),
    /** Party sales vs cash-income KPIs (same for imported and manually recorded). */
    breakdown: (from?: string, to?: string) =>
      fetchApi<{
        partyInvoiced: number;
        partyReceived: number;
        partyReceivedOnBills: number;
        partyAdvances: number;
        partyBillDue: number;
        partyOutstanding: number;
        partyInvoiceCount: number;
        cashIncome: number;
        cashIncomeReceived: number;
        cashIncomeCount: number;
      }>(`/invoice-finance/breakdown${reportingRangeQuery(from, to)}`),
    /** Cash-income invoices (rent/scrap/misc) — not party bills. */
    cashIncome: (from?: string, to?: string) =>
      fetchApi<
        {
          id: string;
          invoiceNumber: string;
          invoiceDate: string;
          incomeHead: string;
          grandTotal: number;
          paid: number;
          status: string;
          notes?: string | null;
        }[]
      >(`/invoice-finance/cash-income${reportingRangeQuery(from, to)}`),
    /** Record direct cash income (always paid; never party outstanding). */
    createCashIncome: (data: {
      incomeHead: string;
      amount: number;
      incomeDate: string;
      paymentMethod?: string;
      referenceNumber?: string;
      notes?: string;
    }) =>
      fetchApi<{
        id: string;
        invoiceNumber: string;
        invoiceDate: string;
        incomeHead: string;
        grandTotal: number;
        paid: number;
        status: string;
        notes?: string | null;
      }>('/invoice-finance/cash-income', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    /** Flat open bills (balance > 0) for Miracle-style bill-wise outstanding. */
    openBills: (from?: string, to?: string) =>
      fetchApi<
        {
          partyKey: string;
          partyType: 'vendor' | 'customer' | null;
          partyId: string | null;
          clientName: string;
          clientPhone: string | null;
          invoiceId: string;
          invoiceNumber: string;
          invoiceDate: string;
          dueDate?: string | null;
          grandTotal: number;
          paid: number;
          balance: number;
          status: string;
        }[]
      >(`/invoice-finance/open-bills${reportingRangeQuery(from, to)}`),
    /** partyKey: vendor:ID | customer:ID | name:DisplayName (or plain name for legacy) */
    client: (partyKey: string, from?: string, to?: string) =>
      fetchApi<{
        partyKey: string;
        partyType: 'vendor' | 'customer' | null;
        partyId: string | null;
        clientName: string;
        clientPhone: string | null;
        customerGstin?: string | null;
        customerAddress?: string | null;
        totalInvoiced: number;
        totalPaid: number;
        billDue?: number;
        advanceBalance?: number;
        balance: number;
        invoices: {
          id: string;
          invoiceNumber: string;
          invoiceDate: string;
          dueDate?: string;
          grandTotal: number;
          paid: number;
          advanceApplied?: number;
          balance: number;
          status: string;
          notes?: string;
        }[];
        payments: {
          id: string;
          invoiceId: string | null;
          invoiceNumber: string | null;
          amount: number;
          paymentDate: string;
          paymentMethod: string;
          referenceNumber?: string;
          notes?: string;
          isAdvance?: boolean;
        }[];
      }>(`/invoice-finance/client/${encodeURIComponent(partyKey)}${reportingRangeQuery(from, to)}`),
    /** Miracle-style party statement (opening / sales / receipts / closing) for PDF print. */
    partyStatement: (partyKey: string, from?: string, to?: string) =>
      fetchApi<{
        partyKey: string;
        companyName: string;
        partyName: string;
        partyPhone?: string | null;
        partyAddress?: string | null;
        from: string;
        to: string;
        openingSigned: number;
        closingSigned: number;
        opening: { amount: number; side: 'debit' | 'credit' | 'nil' };
        closing: { amount: number; side: 'debit' | 'credit' | 'nil' };
        debitLines: { date: string; particular: string; amount: number; billNo?: string | null }[];
        creditLines: { date: string; particular: string; amount: number; billNo?: string | null }[];
        debitColumn: { amount: number; label: string; date?: string; billNo?: string | null }[];
        creditColumn: { amount: number; label: string; date?: string; billNo?: string | null }[];
        debitTotal: number;
        creditTotal: number;
      }>(`/invoice-finance/client/${encodeURIComponent(partyKey)}/statement${reportingRangeQuery(from, to)}`),
    recordPayment: (data: {
      /** Apply to a specific invoice (must have remaining balance). */
      invoiceId?: string;
      /** Toward party total due (FIFO across open invoices), or advance when none outstanding (offline). */
      partyKey?: string;
      /** Explicit bill-wise splits (amount optional on body — summed from allocations). */
      allocations?: { invoiceId: string; amount: number }[];
      amount?: number;
      paymentDate: string;
      paymentMethod: string;
      referenceNumber?: string;
      notes?: string;
    }) => {
      const idempotencyKey = crypto.randomUUID();
      return fetchApi<{ id: string }>('/invoice-finance/payments', {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify({ ...data, idempotencyKey }),
      });
    },
    deletePayment: (id: string) => fetchApi<void>(`/invoice-finance/payments/${id}`, { method: 'DELETE' }),
  },
  vendorFinance: {
    summary: () =>
      fetchApi<
        {
          vendorId: string;
          vendorName: string;
          vendorPhone: string;
          totalDistributedValue: number;
          totalPaid: number;
          balance: number;
          unitsDistributed: number;
          reminder: { enabled: boolean; days: number; lastSent: string | null };
        }[]
      >('/vendor-finance/summary'),
    detail: (vendorId: string) =>
      fetchApi<{
        vendor: { id: string; name: string; phone?: string; email?: string; address?: string; contactPerson?: string };
        totalDistributedValue: number;
        totalPaid: number;
        balance: number;
        payments: {
          id: string;
          amount: number;
          paymentDate: string;
          paymentMethod: string;
          referenceNumber?: string;
          notes?: string;
        }[];
        distributions: { date: string; productName: string; unitPrice: number; quantity: number; total: number }[];
        reminder: { enabled: boolean; days: number; lastSent: string | null };
      }>(`/vendor-finance/${vendorId}`),
    recordPayment: (
      vendorId: string,
      data: {
        amount: number;
        paymentDate?: string;
        paymentMethod?: string;
        referenceNumber?: string;
        notes?: string;
        batchId?: string;
      },
    ) => {
      const idempotencyKey = crypto.randomUUID();
      return fetchApi<{ id: string; amount: number; paymentDate: string }>(`/vendor-finance/${vendorId}/payments`, {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify({ ...data, idempotencyKey }),
      });
    },
    updateReminder: (vendorId: string, data: { enabled: boolean; reminderDays: number }) =>
      fetchApi<{ enabled: boolean; days: number; lastSent: string | null }>(`/vendor-finance/${vendorId}/reminder`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    remindersDue: () =>
      fetchApi<
        {
          vendorId: string;
          vendorName: string;
          vendorPhone: string;
          balance: number;
          totalValue: number;
          totalPaid: number;
          reminderDays: number;
          lastSent: string | null;
        }[]
      >('/vendor-finance/reminders-due'),
    remindersRun: (opts?: { limit?: number }) =>
      fetchApi<{
        ok: boolean;
        sent: number;
        skipped: number;
        failed: { vendorId: string; reason: string }[];
        blockedReason?: string;
      }>('/vendor-finance/reminders-run', {
        method: 'POST',
        body: JSON.stringify(opts?.limit != null ? { limit: opts.limit } : {}),
      }),
    markReminderSent: (vendorId: string) =>
      fetchApi<{ ok: boolean }>(`/vendor-finance/${vendorId}/reminder-sent`, { method: 'POST' }),
  },
  search: {
    global: (q: string) =>
      fetchApi<{
        products: { id: string; name: string; price: number; stock: number; type: 'product' }[];
        customers: { id: string; name: string; phone: string; email: string; type: 'customer' }[];
        vendors: { id: string; name: string; contact: string; phone: string; type: 'vendor' }[];
        barcodes: { barcode: string; productName: string; productId: string; status: string; type: 'barcode' }[];
        challans?: { batchId: string; vendorName: string; date: string; units: number; type: 'challan' }[];
        staff?: { name: string; totalPaid: number; payments: number; lastPayment: string; type: 'staff' }[];
      }>(`/search?q=${encodeURIComponent(q)}`),
  },
  chatbot: {
    send: (message: string) =>
      fetchApi<{ text: string }>('/chatbot', { method: 'POST', body: JSON.stringify({ message }) }),
    quickActions: () =>
      fetchApi<string[]>('/chatbot/quick-actions').then(r => (r as unknown as { actions: string[] }).actions),
    assistant: (message: string, history?: { role: 'user' | 'assistant'; text: string }[]) =>
      fetchApi<{
        text: string;
        action?: { type: string; params: Record<string, string> };
        pendingAction?: {
          id: string;
          type: 'create_invoice';
          preview: {
            kind: string;
            stockNote: string;
            customerName: string;
            items: Array<{
              description: string;
              qty: number;
              unit: string;
              rate: number;
              gstPercent: number;
              taxable: number;
              tax: number;
              total: number;
              stock: number;
              stockWarning: string | null;
            }>;
            subtotal: number;
            taxTotal: number;
            grandTotal: number;
          };
          expiresAt: string;
        };
        toolsUsed?: string[];
      }>('/ai/assistant', {
        method: 'POST',
        body: JSON.stringify({ message, history }),
      }),
    confirmAction: (actionId: string) =>
      fetchApi<{
        text: string;
        invoice?: { invoiceNumber: string; grandTotal: number; id: string };
        created?: boolean;
      }>(`/ai/actions/${encodeURIComponent(actionId)}/confirm`, { method: 'POST' }),
    cancelAction: (actionId: string) =>
      fetchApi<{ text: string; cancelled?: boolean }>(`/ai/actions/${encodeURIComponent(actionId)}/cancel`, {
        method: 'POST',
      }),
  },
  auditLog: {
    list: (params?: { page?: number; dateRange?: string; dateFrom?: string; dateTo?: string; entityType?: string }) => {
      const q = new URLSearchParams();
      if (params?.page) q.set('page', String(params.page));
      if (params?.dateRange) q.set('dateRange', params.dateRange);
      if (params?.dateFrom) q.set('dateFrom', params.dateFrom);
      if (params?.dateTo) q.set('dateTo', params.dateTo);
      if (params?.entityType) q.set('entityType', params.entityType);
      const qs = q.toString();
      return fetchApi<{
        data: {
          id: number;
          userId: string;
          userName: string;
          action: string;
          entityType: string;
          entityId: string;
          details: string;
          createdAt: string;
        }[];
        total: number;
        page: number;
        totalPages: number;
      }>(`/audit-log${qs ? `?${qs}` : ''}`);
    },
  },
  gst: {
    getSettings: () =>
      fetchApi<{
        mode: string;
        gstin: string;
        username: string;
        clientId: string;
        sellerPin: string;
        einvoiceEnabled: boolean;
        einvoiceMode: string;
        ewbWithEinvoice: boolean;
      }>('/gst/settings'),
    saveSettings: (d: {
      mode?: string;
      gstin?: string;
      username?: string;
      password?: string;
      clientId?: string;
      clientSecret?: string;
      sellerPin?: string;
      einvoiceEnabled?: boolean;
      einvoiceMode?: 'portal' | 'api' | 'manual' | 'auto';
      ewbWithEinvoice?: boolean;
    }) => fetchApi<{ ok: boolean }>('/gst/settings', { method: 'PUT', body: JSON.stringify(d) }),
    checkEligibility: (gstin?: string) =>
      fetchApi<{
        gstin: string;
        tradeName: string;
        enabled: boolean;
        status: string;
        message: string;
        enabledFrom?: string | null;
      }>(`/gst/eligibility${gstin ? `?gstin=${encodeURIComponent(gstin)}` : ''}`),
    lookupDistance: (q: { fromPin?: string; toPin?: string; fromAddress?: string; toAddress?: string }) => {
      const params = new URLSearchParams();
      if (q.fromPin) params.set('fromPin', q.fromPin);
      if (q.toPin) params.set('toPin', q.toPin);
      if (q.fromAddress) params.set('fromAddress', q.fromAddress);
      if (q.toAddress) params.set('toAddress', q.toAddress);
      return fetchApi<{
        fromPin: string;
        toPin: string;
        distanceKm: number;
        source: string;
        portalUrl: string;
      }>(`/gst/distance?${params}`);
    },
    generateIrn: (batchId: string) =>
      fetchApi<{
        ok: boolean;
        irn: string;
        ackNo: string;
        ackDt: string;
        qrCode: string;
        signedQrCode?: string;
        ewbNo?: string;
        mode: string;
      }>('/gst/irn/generate', { method: 'POST', body: JSON.stringify({ batchId }) }),
    generateInvoiceIrn: (invoiceId: string) =>
      fetchApi<{
        ok: boolean;
        irn: string;
        ackNo: string;
        ackDt: string;
        qrCode: string;
        signedQrCode?: string;
        ewbNo?: string;
        mode: string;
        invoiceId: string;
      }>('/gst/irn/generate-invoice', { method: 'POST', body: JSON.stringify({ invoiceId }) }),
    generateInvoiceIrnAndEwb: (data: {
      invoiceId: string;
      vehicleNo: string;
      distance: number;
      transportMode?: string;
      transporterName?: string;
      transporterId?: string;
    }) =>
      fetchApi<{
        ok: boolean;
        irn: string;
        ackNo: string;
        ackDt: string;
        qrCode: string;
        signedQrCode?: string;
        ewbNo: string;
        ewbDt: string;
        ewbValidTill: string;
        mode: string;
        invoiceId: string;
      }>('/gst/irn-and-ewb/generate-invoice', { method: 'POST', body: JSON.stringify(data) }),
    generateInvoiceEwbByIrn: (data: {
      invoiceId: string;
      vehicleNo: string;
      distance: number;
      transportMode?: string;
      transporterName?: string;
      transporterId?: string;
    }) =>
      fetchApi<{
        ok: boolean;
        ewbNo: string;
        ewbDt: string;
        ewbValidTill: string;
        mode: string;
        invoiceId: string;
      }>('/gst/ewb/generate-invoice-by-irn', { method: 'POST', body: JSON.stringify(data) }),
    generateEwb: (data: {
      batchId: string;
      vehicleNo: string;
      distance: number;
      transportMode?: string;
      transporterName?: string;
      transporterId?: string;
    }) =>
      fetchApi<{ ok: boolean; ewbNo: string; ewbDt: string; ewbValidTill: string; mode: string }>('/gst/ewb/generate', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    generateInvoiceEwb: (data: {
      invoiceId: string;
      vehicleNo: string;
      distance: number;
      transportMode?: string;
      transporterName?: string;
      transporterId?: string;
    }) =>
      fetchApi<{
        ok: boolean;
        ewbNo: string;
        ewbDt: string;
        ewbValidTill: string;
        mode: string;
        invoiceId: string;
      }>('/gst/ewb/generate-invoice', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    /** Portal workflow — download NIC JSON (manual / portal mode). */
    downloadInvoiceEinvoiceJson: (
      invoiceId: string,
      transport?: {
        vehicleNo: string;
        distance: number;
        transportMode?: string;
        transporterName?: string;
        transporterId?: string;
        transDocNo?: string;
        transDocDate?: string;
        vehicleType?: string;
      },
    ) => {
      const params = new URLSearchParams({ invoiceId });
      if (transport?.transporterName) {
        params.set('transporterName', transport.transporterName);
        params.set('vehicleNo', transport.vehicleNo);
        params.set('distance', String(transport.distance));
        if (transport.transportMode) params.set('transportMode', transport.transportMode);
        if (transport.transporterId) params.set('transporterId', transport.transporterId);
        if (transport.transDocNo) params.set('transDocNo', transport.transDocNo);
        if (transport.transDocDate) params.set('transDocDate', transport.transDocDate);
        if (transport.vehicleType) params.set('vehicleType', transport.vehicleType);
      }
      return fetchApi<Record<string, unknown>>(`/gst/einvoice-json/invoice?${params}`);
    },
    downloadInvoiceEwaybillJson: (q: {
      invoiceId: string;
      vehicleNo: string;
      distance: number;
      transportMode?: string;
      transporterName?: string;
      transporterId?: string;
      transDocNo?: string;
      transDocDate?: string;
      subSupplyType?: string;
      docType?: string;
      vehicleType?: string;
      dispatchMasterRequired?: boolean;
      dispatchFromState?: string;
    }) => {
      const params = new URLSearchParams({
        invoiceId: q.invoiceId,
        vehicleNo: q.vehicleNo,
        distance: String(q.distance),
      });
      if (q.transportMode) params.set('transportMode', q.transportMode);
      if (q.transporterName) params.set('transporterName', q.transporterName);
      if (q.transporterId) params.set('transporterId', q.transporterId);
      if (q.transDocNo) params.set('transDocNo', q.transDocNo);
      if (q.transDocDate) params.set('transDocDate', q.transDocDate);
      if (q.subSupplyType) params.set('subSupplyType', q.subSupplyType);
      if (q.docType) params.set('docType', q.docType);
      if (q.vehicleType) params.set('vehicleType', q.vehicleType);
      if (q.dispatchMasterRequired) params.set('dispatchMasterRequired', 'true');
      if (q.dispatchFromState) params.set('dispatchFromState', q.dispatchFromState);
      return fetchApi<Record<string, unknown>>(`/gst/ewaybill-json/invoice?${params}`);
    },
    downloadBatchEinvoiceJson: (batchId: string) =>
      fetchApi<Record<string, unknown>>(`/distribution/einvoice?batchId=${encodeURIComponent(batchId)}`),
    downloadBatchEwaybillJson: (q: {
      batchId: string;
      vehicleNo: string;
      distance: number;
      transportMode?: string;
      transporterName?: string;
      transporterId?: string;
      transDocNo?: string;
      transDocDate?: string;
      subSupplyType?: string;
      docType?: string;
      vehicleType?: string;
      dispatchMasterRequired?: boolean;
      dispatchFromState?: string;
      shipToGstin?: string;
    }) => {
      const params = new URLSearchParams({
        batchId: q.batchId,
        vehicleNo: q.vehicleNo,
        distance: String(q.distance),
      });
      if (q.transportMode) params.set('transportMode', q.transportMode);
      if (q.transporterName) params.set('transporterName', q.transporterName);
      if (q.transporterId) params.set('transporterId', q.transporterId);
      if (q.transDocNo) params.set('transDocNo', q.transDocNo);
      if (q.transDocDate) params.set('transDocDate', q.transDocDate);
      if (q.subSupplyType) params.set('subSupplyType', q.subSupplyType);
      if (q.docType) params.set('docType', q.docType);
      if (q.vehicleType) params.set('vehicleType', q.vehicleType);
      if (q.dispatchMasterRequired) params.set('dispatchMasterRequired', 'true');
      if (q.dispatchFromState) params.set('dispatchFromState', q.dispatchFromState);
      if (q.shipToGstin) params.set('shipToGstin', q.shipToGstin);
      return fetchApi<Record<string, unknown>>(`/distribution/ewaybill?${params}`);
    },
    importInvoiceIrn: (data: { invoiceId: string; irn: string; ackNo?: string; ackDt?: string; irnQr?: string }) =>
      fetchApi<{ ok: boolean; irn: string }>('/gst/irn/import-invoice', { method: 'POST', body: JSON.stringify(data) }),
    importInvoiceEwb: (data: { invoiceId: string; ewbNumber: string }) =>
      fetchApi<{ ok: boolean; ewbNumber: string }>('/gst/ewb/import-invoice', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    importBatchIrn: (data: { batchId: string; irn: string; ackNo?: string; ackDt?: string; irnQr?: string }) =>
      fetchApi<{ ok: boolean; irn: string }>('/gst/irn/import-batch', { method: 'POST', body: JSON.stringify(data) }),
    importBatchEwb: (data: { batchId: string; ewbNumber: string }) =>
      fetchApi<{ ok: boolean; ewbNumber: string }>('/gst/ewb/import-batch', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    importInvoicePortalResponse: (data: { invoiceId: string; response: unknown }) =>
      fetchApi<{ ok: boolean; irn?: string; irnQr?: string; ewbNumber?: string; ackNo?: string; ackDt?: string }>(
        '/gst/portal-response/import-invoice',
        { method: 'POST', body: JSON.stringify(data) },
      ),
    importBatchPortalResponse: (data: { batchId: string; response: unknown }) =>
      fetchApi<{ ok: boolean; irn?: string; ewbNumber?: string }>('/gst/portal-response/import-batch', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    cancelIrn: (irn: string, reason: number, remark?: string) =>
      fetchApi<{ ok: boolean }>('/gst/irn/cancel', { method: 'POST', body: JSON.stringify({ irn, reason, remark }) }),
    cancelEwb: (data: { ewbNumber: string; reason: number; remark?: string; invoiceId?: string; batchId?: string }) =>
      fetchApi<{ ok: boolean }>('/gst/ewb/cancel', { method: 'POST', body: JSON.stringify(data) }),
    clearInvoiceGstFiling: (data: { invoiceId: string; scope?: 'irn' | 'ewb' | 'all' }) =>
      fetchApi<{ ok: boolean }>('/gst/filing/clear-invoice', { method: 'POST', body: JSON.stringify(data) }),
    clearBatchGstFiling: (data: { batchId: string; scope?: 'irn' | 'ewb' | 'all' }) =>
      fetchApi<{ ok: boolean }>('/gst/filing/clear-batch', { method: 'POST', body: JSON.stringify(data) }),
  },
  auth: {
    signup: (data: {
      email: string;
      password: string;
      name: string;
      phone?: string;
      address?: string;
      role?: string;
      companyName?: string;
    }) =>
      fetchApi<{
        token: string;
        tenantId: string;
        user: {
          id: string;
          email: string;
          name: string;
          phone?: string;
          address?: string;
          role?: string;
          companyName?: string;
        };
      }>('/auth/signup', { method: 'POST', body: JSON.stringify(data) }),
    login: async (email: string, password: string, slug?: string) => {
      const { detectClientPlatform, getOrCreateDeviceId } = await import('../../src/lib/deviceId');
      const deviceId = await getOrCreateDeviceId();
      const platform = detectClientPlatform();
      return fetchApi<{
        token: string;
        tenantId: string;
        tenantSlug?: string;
        id: string;
        email: string;
        name: string;
        phone?: string;
        address?: string;
        role?: string;
        companyName?: string;
        permissions?: Record<string, string> | string[] | null;
        vendorId?: string | null;
        branchId?: string | null;
        autoWhatsapp?: boolean;
        defaultGstRate?: number;
        gstNumber?: string | null;
        warrantyEnabled?: boolean;
        replacementEnabled?: boolean;
        rewardsEnabled?: boolean;
        financeEnabled?: boolean;
        chatbotEnabled?: boolean;
        billCustomizationEnabled?: boolean;
        multiLanguageEnabled?: boolean;
        vendorPortalEnabled?: boolean;
        whatsappBusinessEnabled?: boolean;
        whatsappSendMode?: string | null;
        whatsappApiAllowed?: boolean;
        whatsappDisplayPhone?: string | null;
      }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email,
          password,
          deviceId,
          platform,
          ...(slug ? { slug } : {}),
        }),
      });
    },
    logout: () => fetchApi<{ ok: boolean }>('/auth/logout', { method: 'POST', body: '{}' }),
    sessionHeartbeat: () => fetchApi<{ ok: boolean }>('/auth/session/heartbeat', { method: 'POST', body: '{}' }),
    forgotPassword: (email: string) =>
      fetchApi<{ ok: boolean; message: string; token?: string }>('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      }),
    resetPassword: (token: string, newPassword: string) =>
      fetchApi<{ ok: boolean; message: string }>('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, newPassword }),
      }),
  },
  tenantBySlug: (slug: string) =>
    fetchApi<{
      tenantId: string;
      companyName: string;
      slug: string;
      businessType?: string;
      clientAccessMode?: string | null;
      logoBase64: string | null;
      primaryColor: string;
      tagline: string | null;
    }>(`/tenant/by-slug/${encodeURIComponent(slug)}`),
  backup: {
    settings: () =>
      fetchApi<{
        enabled: boolean;
        frequency: string;
        intervalDays: number;
        lastBackupAt: string | null;
        email: string | null;
      }>('/backup/settings'),
    updateSettings: (data: { enabled: boolean; frequency: string; intervalDays?: number; email?: string }) =>
      fetchApi<{ ok: boolean; enabled: boolean; frequency: string; intervalDays: number; email: string | null }>(
        '/backup/settings',
        { method: 'PUT', body: JSON.stringify(data) },
      ),
  },
  /** Company payment-reminder policy (non-service Distribution / Vendor Finance). */
  reminderSettings: {
    get: () => fetchApi<{ enabled: boolean; cadenceDays: number; minDueAmount: number }>('/settings/reminders'),
    update: (data: { enabled: boolean; cadenceDays: number; minDueAmount: number }) =>
      fetchApi<{ ok: boolean; enabled: boolean; cadenceDays: number; minDueAmount: number }>('/settings/reminders', {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
  },
  expenses: {
    list: (filters?: { category?: string; from?: string; to?: string; branchId?: string }) => {
      const q = new URLSearchParams();
      if (filters?.category) q.set('category', filters.category);
      const range = globalReportingRange();
      q.set('from', filters?.from || range.from);
      q.set('to', filters?.to || range.to);
      if (filters?.branchId) q.set('branchId', filters.branchId);
      return fetchApi<
        {
          id: string;
          category: string;
          description?: string;
          amount: number;
          expenseDate: string;
          paymentMethod: string;
          referenceNumber?: string;
          notes?: string;
          direction?: 'in' | 'out';
          branchId?: string | null;
          createdBy?: string | null;
          createdByName?: string | null;
        }[]
      >(`/expenses?${q}`);
    },
    cashSummary: (from: string, to: string, branchId?: string) => {
      const q = new URLSearchParams({ from, to });
      if (branchId) q.set('branchId', branchId);
      return fetchApi<{
        from: string;
        to: string;
        moneyIn: number;
        moneyOut: number;
        byBranch: { branchId: string | null; moneyIn: number; moneyOut: number }[];
      }>(`/expenses/cash-summary?${q}`);
    },
    homeSummary: (date?: string, branchId?: string) => {
      const q = new URLSearchParams();
      if (date) q.set('date', date);
      if (branchId) q.set('branchId', branchId);
      const qs = q.toString();
      return fetchApi<{
        date: string;
        branchId: string | null;
        opening: number;
        closing: number;
        netMovement: number;
        moneyIn: number;
        moneyOut: number;
        inCount: number;
        outCount: number;
        totalCount: number;
        sparkline: { hour: number; cumulative: number }[];
        recent: {
          id: string;
          category: string;
          description: string | null;
          amount: number;
          direction: 'in' | 'out';
          paymentMethod: string;
          referenceNumber: string | null;
          branchId: string | null;
          branchName: string | null;
          expenseDate: string;
          createdAt: string | null;
        }[];
      }>(`/expenses/home-summary${qs ? `?${qs}` : ''}`);
    },
    summary: (year?: number) =>
      fetchApi<{
        year: number;
        grandTotal: number;
        byCategory: { category: string; total: number; count: number }[];
        byMonth: { month: string; total: number }[];
      }>(`/expenses/summary?year=${year || new Date().getFullYear()}`),
    create: (data: {
      category: string;
      description?: string;
      amount: number;
      expenseDate?: string;
      paymentMethod?: string;
      referenceNumber?: string;
      notes?: string;
      direction?: 'in' | 'out';
      branchId?: string;
    }) =>
      fetchApi<{ id: string; category: string; amount: number }>('/expenses', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    delete: (id: string) => fetchApi<{ ok: boolean }>(`/expenses/${id}`, { method: 'DELETE' }),
  },
  branches: {
    list: () => fetchApi<{ id: string; name: string; createdAt?: string }[]>('/branches'),
    create: (name: string) =>
      fetchApi<{ id: string; name: string }>('/branches', { method: 'POST', body: JSON.stringify({ name }) }),
    rename: (id: string, name: string) =>
      fetchApi<{ id: string; name: string }>(`/branches/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify({ name }),
      }),
    remove: (id: string) => fetchApi<{ ok: boolean }>(`/branches/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  },
  staff: {
    list: (search?: string, from?: string, to?: string) => {
      const q = new URLSearchParams();
      if (search) q.set('search', search);
      const range = globalReportingRange();
      q.set('from', from || range.from);
      q.set('to', to || range.to);
      return fetchApi<
        {
          id: string;
          name: string;
          phone?: string;
          role?: string;
          address?: string;
          salary: number;
          joiningDate?: string;
          status: string;
          totalPaid: number;
          totalAdvance: number;
          totalRepaid: number;
          advanceBalance: number;
          paymentCount: number;
          lastPayment?: string;
        }[]
      >(`/staff?${q.toString()}`);
    },
    create: (data: {
      name: string;
      phone?: string;
      role?: string;
      address?: string;
      salary?: number;
      joiningDate?: string;
    }) => fetchApi<{ id: string; name: string }>('/staff', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: Record<string, unknown>) =>
      fetchApi<{ ok: boolean }>(`/staff/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    delete: (id: string) => fetchApi<{ ok: boolean }>(`/staff/${id}`, { method: 'DELETE' }),
  },
  payroll: {
    staff: (search?: string) =>
      fetchApi<{ name: string; totalPaid: number; paymentCount: number; lastPayment: string; firstPayment: string }[]>(
        `/payroll/staff${search ? `?search=${encodeURIComponent(search)}` : ''}`,
      ),
    list: (filters?: { month?: string; year?: number; staffName?: string; from?: string; to?: string }) => {
      const q = new URLSearchParams();
      if (filters?.month) q.set('month', filters.month);
      if (filters?.year) q.set('year', String(filters.year));
      if (filters?.staffName) q.set('staffName', filters.staffName);
      const range = globalReportingRange();
      q.set('from', filters?.from || range.from);
      q.set('to', filters?.to || range.to);
      return fetchApi<
        {
          id: string;
          staffName: string;
          amount: number;
          paymentDate: string;
          paymentType: string;
          paymentMethod: string;
          referenceNumber?: string;
          notes?: string;
          month: string;
          year: number;
        }[]
      >(`/payroll?${q}`);
    },
    summary: (year?: number, from?: string, to?: string) => {
      const q = new URLSearchParams();
      const range = globalReportingRange();
      q.set('from', from || range.from);
      q.set('to', to || range.to);
      if (year) q.set('year', String(year));
      return fetchApi<{
        year: number;
        grandTotal: number;
        advanceOutstanding: number;
        byStaff: { name: string; total: number; payments: number }[];
        byMonth: { month: string; total: number; payments: number }[];
      }>(`/payroll/summary?${q.toString()}`);
    },
    create: (data: {
      staffName: string;
      amount: number;
      paymentDate?: string;
      paymentType?: string;
      paymentMethod?: string;
      referenceNumber?: string;
      notes?: string;
    }) =>
      fetchApi<{ id: string; staffName: string; amount: number; paymentDate: string; paymentType: string }>(
        '/payroll',
        { method: 'POST', body: JSON.stringify(data) },
      ),
    delete: (id: string) => fetchApi<{ ok: boolean }>(`/payroll/${id}`, { method: 'DELETE' }),
  },
  settings: {
    getProfile: (userId: string) =>
      fetchApi<{
        id: string;
        email: string;
        name: string;
        phone?: string;
        address?: string;
        role?: string;
        companyName?: string;
        permissions?: Record<string, string> | string[] | null;
        vendorId?: string | null;
        branchId?: string | null;
        gstNumber?: string | null;
        defaultGstRate?: number;
        businessType?: string;
        clientAccessMode?: string | null;
        mobileFeatures?: Record<string, boolean>;
        tabConfig?: Record<string, { label?: string; visible?: boolean }> | null;
        vendorPortalEnabled?: boolean;
        barcodeSystemEnabled?: boolean;
        multiLanguageEnabled?: boolean;
        inventoryTrackingEnabled?: boolean;
        whatsappBusinessEnabled?: boolean;
        whatsappSendMode?: string | null;
        whatsappApiAllowed?: boolean;
        whatsappDisplayPhone?: string | null;
        planName?: string;
        trialEndsAt?: string | null;
        subscriptionEndsAt?: string | null;
      }>(`/settings/profile?userId=${encodeURIComponent(userId)}`),
    changePassword: (userId: string, currentPassword: string, newPassword: string) =>
      fetchApi<{ ok: boolean }>('/settings/change-password', {
        method: 'PUT',
        body: JSON.stringify({ userId, currentPassword, newPassword }),
      }),
    updateProfile: (userId: string, data: Record<string, unknown>) =>
      fetchApi<{
        id: string;
        email: string;
        name: string;
        phone?: string;
        address?: string;
        role?: string;
        companyName?: string;
        autoWhatsapp?: boolean;
      }>('/settings/profile', { method: 'PUT', body: JSON.stringify({ userId, ...data }) }),
    deleteAccount: (password: string) =>
      fetchApi<{ ok: boolean; message: string }>('/auth/me', { method: 'DELETE', body: JSON.stringify({ password }) }),
    getBillSettings: () => fetchApi<import('../contracts').BillSettings>('/settings/bill'),
    updateBillSettings: (data: Partial<import('../contracts').BillSettings>) =>
      fetchApi<import('../contracts').BillSettings>('/settings/bill', { method: 'PUT', body: JSON.stringify(data) }),
  },
  barcodeLabelTemplates: {
    list: (includeArchived?: boolean) =>
      fetchApi<import('../../shared/barcodeLabelTemplate').BarcodeLabelTemplate[]>(
        `/barcode-label-templates${includeArchived ? '?includeArchived=true' : ''}`,
      ),
    get: (id: string) =>
      fetchApi<import('../../shared/barcodeLabelTemplate').BarcodeLabelTemplate>(
        `/barcode-label-templates/${encodeURIComponent(id)}`,
      ),
    getDefault: () =>
      fetchApi<import('../../shared/barcodeLabelTemplate').BarcodeLabelTemplate>('/barcode-label-templates/default'),
    create: (data: Record<string, unknown>) =>
      fetchApi<import('../../shared/barcodeLabelTemplate').BarcodeLabelTemplate>('/barcode-label-templates', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (id: string, data: Record<string, unknown>) =>
      fetchApi<import('../../shared/barcodeLabelTemplate').BarcodeLabelTemplate>(
        `/barcode-label-templates/${encodeURIComponent(id)}`,
        { method: 'PUT', body: JSON.stringify(data) },
      ),
    duplicate: (id: string) =>
      fetchApi<import('../../shared/barcodeLabelTemplate').BarcodeLabelTemplate>(
        `/barcode-label-templates/${encodeURIComponent(id)}/duplicate`,
        { method: 'POST' },
      ),
    setDefault: (id: string) =>
      fetchApi<import('../../shared/barcodeLabelTemplate').BarcodeLabelTemplate>(
        `/barcode-label-templates/${encodeURIComponent(id)}/default`,
        { method: 'PUT' },
      ),
    archive: (id: string) =>
      fetchApi<{ ok: boolean }>(`/barcode-label-templates/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  },
  admin: {
    listUsers: (adminUserId: string) =>
      fetchApi<{
        planMaxUsers: number;
        users: {
          id: string;
          email: string;
          name: string;
          phone?: string;
          address?: string;
          role?: string;
          companyName?: string;
          permissions?: string[] | null;
          vendorId?: string | null;
        }[];
      }>(`/admin/users?adminUserId=${encodeURIComponent(adminUserId)}`),
    createUser: (
      adminUserId: string,
      data: {
        email: string;
        password: string;
        name: string;
        phone?: string;
        address?: string;
        role?: string;
        companyName?: string;
        permissions?: string[];
        vendorId?: string;
        branchId?: string;
        visibleBranchIds?: string[];
      },
    ) =>
      fetchApi<{
        id: string;
        email: string;
        name: string;
        phone?: string;
        address?: string;
        role?: string;
        companyName?: string;
        permissions?: string[] | null;
        vendorId?: string | null;
        visibleBranchIds?: string[] | null;
      }>('/admin/users', { method: 'POST', body: JSON.stringify({ adminUserId, ...data }) }),
    updateUser: (
      adminUserId: string,
      userId: string,
      data: {
        role?: string;
        permissions?: Record<string, string> | string[];
        vendorId?: string;
        branchId?: string;
        visibleBranchIds?: string[];
      },
    ) =>
      fetchApi<{
        id: string;
        email: string;
        name: string;
        phone?: string;
        address?: string;
        role?: string;
        companyName?: string;
        permissions?: Record<string, string> | null;
        visibleBranchIds?: string[] | null;
      }>(`/admin/users/${userId}`, { method: 'PUT', body: JSON.stringify({ adminUserId, ...data }) }),
    deleteUser: (userId: string) =>
      fetchApi<{ ok: boolean; message: string }>(`/admin/users/${userId}`, { method: 'DELETE' }),
  },
};
