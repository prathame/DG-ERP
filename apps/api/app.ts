import express from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import helmet from 'helmet';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import * as Sentry from '@sentry/node';

import { pool } from './pg-db';
import {
  DEFAULT_SERVICE_MOBILE_APP_URL,
  DEFAULT_SERVICE_MOBILE_IOS_URL,
  DEFAULT_DESKTOP_MAC_ARM64_URL,
  DEFAULT_DESKTOP_MAC_X64_URL,
  DEFAULT_DESKTOP_WIN_URL,
  DEFAULT_SERVICE_MOBILE_TESTFLIGHT_URL,
} from './download-defaults';
import { enforceModulePermissions, normalizePermissions } from './middleware/permissions';

import superAdminRouter from './routes/super-admin';
import productsRouter from './routes/products';
import salesRouter from './routes/sales';
import distributionRouter from './routes/distribution';
import opsReturnsRouter from './routes/opsReturns';
import warrantiesRouter from './routes/warranties';
import replacementsRouter from './routes/replacements';
import rewardsRouter from './routes/rewards';
import customersRouter from './routes/customers';
import vendorsRouter from './routes/vendors';
import banksRouter from './routes/banks';
import financeRouter from './routes/finance';
import invoiceFinanceRouter from './routes/invoice-finance';
import onpremRouter from './routes/onprem';
import serviceMobileRouter from './routes/service-mobile';
import serviceCloudRouter from './routes/service-cloud';
import authRouter from './routes/auth';
import adminRouter from './routes/admin';
import dashboardRouter from './routes/dashboard';
import searchRouter from './routes/search';
import reportsRouter from './routes/reports';
import purchasesRouter from './routes/purchases';
import quotationsRouter from './routes/quotations';
import ordersRouter from './routes/orders';
import priceListsRouter from './routes/price-lists';
import accountsRouter from './routes/accounts';
import metalRouter from './routes/metal';
import hospitalityRouter from './routes/hospitality';
import hospitalityCatalogRouter from './routes/hospitalityCatalog';
import hospitalityMembersRouter from './routes/hospitalityMembers';
import booksRouter from './routes/books';
import mastersRouter from './routes/masters';
import mappingRouter from './routes/mapping';
import auditRouter from './routes/audit';
import chatbotRouter from './routes/chatbot';
import billSettingsRouter from './routes/bill-settings';
import barcodeLabelTemplatesRouter from './routes/barcode-label-templates';
import payrollRouter from './routes/payroll';
import expensesRouter from './routes/expenses';
import branchesRouter from './routes/branches';
import gstApiRouter from './routes/gst-api';
import invoicesRouter from './routes/invoices';
import notificationsRouter from './routes/notifications';
import whatsappRouter from './routes/whatsapp';
import whatsappWebRouter from './routes/whatsapp-web';
import whatsappBroadcastRouter from './routes/whatsapp-broadcast';
import emailRouter from './routes/email';
import jobWorkRouter from './routes/job-work';
import { logger, requestContext, type RequestLogContext } from './utils/logger';
import { logAuthEvent } from './utils/http-error';
import { getCachedAuth, setCachedAuth } from './utils/authCache';
import { ACTIVE_USER_SQL } from './utils/activeUsers';
import { SESSION_REPLACED_BODY } from './utils/userSessions';

const SLOW_API_MS = Number(process.env.SLOW_API_MS || 500);

const PUBLIC_PATHS = [
  '/api/auth/login',
  '/api/auth/forgot-password',
  '/api/auth/reset-password',
  '/api/super-admin/login',
  '/api/tenant/by-slug/',
  '/api/health',
  '/api/hello',
  '/api/live',
  '/api/ready',
  '/manifest.json',
  '/api/onprem/activate',
  '/api/onprem/heartbeat',
  '/api/onprem/deactivate',
  '/api/onprem/provision',
  '/api/onprem/apply-settings',
  '/api/onprem/apply-notifications',
  '/api/onprem/mark-applied',
  '/api/onprem/mark-notifications-delivered',
  '/api/service-mobile/activate',
  '/api/service-mobile/heartbeat',
  '/api/service-mobile/deactivate',
  '/api/service-mobile/mark-applied',
  '/api/service-mobile/mark-notifications-delivered',
  '/api/service-mobile/backup',
  '/api/download-links',
];

function isPublicApiPath(apiRelativePath: string): boolean {
  return PUBLIC_PATHS.some(p => apiRelativePath.startsWith(p.replace('/api', '')));
}

/** Build the Express app without listening — used by server entry and supertest. */
export function createApp(): express.Application {
  const app = express();
  const isProduction = process.env.NODE_ENV === 'production';
  const isTest = process.env.VITEST === 'true' || process.env.NODE_ENV === 'test';

  // Render / reverse proxies set X-Forwarded-For — required for express-rate-limit
  if (isProduction || process.env.TRUST_PROXY === '1') {
    app.set('trust proxy', 1);
  }

  // Correlation ID + AsyncLocalStorage request context on every request
  app.use((req, res, next) => {
    const incoming = req.headers['x-correlation-id'];
    const correlationId =
      typeof incoming === 'string' && incoming.trim() ? incoming.trim().slice(0, 64) : crypto.randomUUID();
    (req as express.Request & { correlationId?: string }).correlationId = correlationId;
    res.setHeader('X-Correlation-ID', correlationId);

    const ctx: RequestLogContext = {
      requestId: correlationId,
      correlationId,
      traceId: correlationId,
      method: req.method,
      path: req.path,
      url: req.originalUrl?.replace(/([?&](?:token|access_token|refresh_token|password|otp)=)[^&]+/gi, '$1[REDACTED]'),
      ip: req.ip || req.socket?.remoteAddress,
      userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'].slice(0, 200) : undefined,
      tenantId: typeof req.headers['x-tenant-id'] === 'string' ? req.headers['x-tenant-id'] : undefined,
    };

    // Sanitize 500 bodies so stack traces / SQL never reach clients.
    // Preserve a plain { error: string } public message from handleApiError; strip everything else.
    const origJson = res.json.bind(res);
    res.json = ((body: unknown) => {
      if (res.statusCode >= 500) {
        const errMsg =
          body &&
          typeof body === 'object' &&
          !Array.isArray(body) &&
          typeof (body as { error?: unknown }).error === 'string'
            ? String((body as { error: string }).error).slice(0, 300)
            : 'Internal server error';
        // Chatbot uses { text }; preserve that shape for the UI
        if (
          body &&
          typeof body === 'object' &&
          'text' in (body as object) &&
          typeof (body as { text?: unknown }).text === 'string'
        ) {
          return origJson({ text: (body as { text: string }).text, correlationId });
        }
        return origJson({ error: errMsg || 'Internal server error', correlationId });
      }
      return origJson(body as Parameters<typeof origJson>[0]);
    }) as typeof res.json;

    requestContext.run(ctx, () => next());
  });

  app.use(compression());
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          // Production builds load scripts from same origin only (no inline)
          scriptSrc: isProduction ? ["'self'"] : ["'self'", "'unsafe-inline'"],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com'],
          imgSrc: ["'self'", 'data:', 'https:'],
          connectSrc: [
            "'self'",
            'https://wa.me',
            'https://mail.google.com',
            'https://*.ingest.sentry.io',
            'https://*.ingest.us.sentry.io',
          ],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          frameAncestors: ["'none'"],
        },
      },
      crossOriginEmbedderPolicy: false,
      // JSON API is called from Capacitor (https://localhost) and Electron — not same-origin pages only
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      frameguard: { action: 'deny' },
      hsts: { maxAge: 31536000, includeSubDomains: true, preload: true },
      noSniff: true,
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    }),
  );

  const allowedOrigins = (
    process.env.ALLOWED_ORIGINS?.split(',') ||
    (isProduction
      ? [] // production must set ALLOWED_ORIGINS (assertCriticalEnv)
      : ['http://localhost:3000', 'http://localhost:3001', 'http://localhost:3002'])
  )
    .map(o => o.trim())
    .filter(Boolean);
  /** Capacitor WebView origins (Offline Mobile + Service Cloud APK/IPA) — fixed app shells, not arbitrary sites */
  const capacitorOrigins = new Set([
    'capacitor://localhost',
    'ionic://localhost',
    'http://localhost',
    'https://localhost',
  ]);
  /** Vite / browser QA on any local port (e.g. http://localhost:3010) */
  const isLoopbackOrigin = (origin: string) => {
    try {
      const u = new URL(origin);
      return (
        (u.protocol === 'http:' || u.protocol === 'https:') &&
        (u.hostname === 'localhost' || u.hostname === '127.0.0.1')
      );
    } catch {
      return false;
    }
  };
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    // Capacitor shells use fixed localhost origins; arbitrary loopback ports only in non-prod (Vite QA)
    if (
      origin &&
      (allowedOrigins.includes(origin) || capacitorOrigins.has(origin) || (!isProduction && isLoopbackOrigin(origin)))
    ) {
      res.header('Access-Control-Allow-Origin', origin);
    }
    // Never reflect * — unlisted origins get no Allow-Origin header
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    // Cap / Electron custom headers must be listed or WebView preflight fails with Failed to fetch
    // (vendor/invoice recordPayment sends Idempotency-Key; body.idempotencyKey is fallback only)
    res.header(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization, X-Tenant-ID, X-Correlation-ID, X-DG-Client, Idempotency-Key',
    );
    res.header('Access-Control-Allow-Credentials', 'true');
    if (req.method === 'OPTIONS') return res.sendStatus(200);
    next();
  });

  // Structured HTTP access log for every API request (prod + dev; skipped in tests)
  if (!isTest) {
    app.use((req, res, next) => {
      if (!req.originalUrl.startsWith('/api/')) return next();
      // Skip noisy probes at INFO; log only when unhealthy via handler
      if (
        req.path === '/health' ||
        req.path === '/api/health' ||
        req.path === '/hello' ||
        req.path === '/api/hello' ||
        req.path === '/live' ||
        req.path === '/api/live'
      ) {
        return next();
      }
      const start = Date.now();
      const startBytes = typeof res.getHeader === 'function' ? 0 : 0;
      void startBytes;
      res.on('finish', () => {
        const durationMs = Date.now() - start;
        const status = res.statusCode;
        const r = req as express.Request & { correlationId?: string; user?: { userId?: string }; tenantId?: string };
        const contentLength = res.getHeader('content-length');
        const responseSize =
          typeof contentLength === 'string' || typeof contentLength === 'number' ? Number(contentLength) : undefined;
        const store = requestContext.getStore();
        if (store) {
          store.userId = r.user?.userId ?? store.userId;
          store.tenantId =
            r.tenantId ||
            (typeof req.headers['x-tenant-id'] === 'string' ? req.headers['x-tenant-id'] : store.tenantId);
        }
        const payload = {
          method: req.method,
          url: req.originalUrl.replace(
            /([?&](?:token|access_token|refresh_token|password|otp)=)[^&]+/gi,
            '$1[REDACTED]',
          ),
          path: req.path,
          statusCode: status,
          durationMs,
          responseSize,
          requestId: r.correlationId,
          correlationId: r.correlationId,
          userId: r.user?.userId,
          tenantId: r.tenantId || (req.headers['x-tenant-id'] as string | undefined),
          ip: req.ip || req.socket?.remoteAddress,
          userAgent:
            typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'].slice(0, 200) : undefined,
          query: Object.keys(req.query || {}).length ? Object.keys(req.query) : undefined,
        };
        if (status >= 500) {
          logger.error('HTTP request', payload);
        } else if (status >= 400) {
          logger.warn('HTTP request', payload);
        } else if (durationMs >= SLOW_API_MS) {
          logger.warn('Slow HTTP request', { ...payload, thresholdMs: SLOW_API_MS });
        } else {
          logger.info('HTTP request', payload);
        }
      });
      next();
    });
  }

  app.use('/api/backup/restore', express.json({ limit: '50mb' }));
  app.use('/api/whatsapp-web/send-pdf', express.json({ limit: '20mb' }));
  app.use(express.json({ limit: '2mb' }));

  // Global API rate limit (authenticated + public) — auth endpoints have tighter limits below.
  // ⚠ express-rate-limit uses in-process MemoryStore by default. On multi-instance deployments,
  // each process has its own counter — effective limit = max × instance_count.
  // Fix before scaling: swap to rate-limit-redis store (drop-in, same options).
  if (!isTest) {
    app.use(
      '/api/',
      rateLimit({
        windowMs: 60 * 1000,
        max: 300,
        message: { error: 'Too many requests, please slow down' },
        standardHeaders: true,
        legacyHeaders: false,
        skip: req => req.path === '/health' || req.path === '/hello' || req.path === '/live' || req.path === '/ready',
      }),
    );
  }

  app.use('/api/', async (req, res, next) => {
    if (isPublicApiPath(req.path)) return next();
    const token = req.headers.authorization?.replace('Bearer ', '');
    if (!token) return res.status(401).json({ error: 'Authentication required' });
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET!, { algorithms: ['HS256'] }) as {
        tenantId?: string;
        userId?: string;
        role?: string;
        vendorId?: string | null;
        sessionId?: string;
        impersonatedBy?: string;
        iat?: number;
      };
      if (decoded.tenantId && decoded.userId) {
        req.headers['x-tenant-id'] = decoded.tenantId;
        // Seat heartbeat / claim omit X-Tenant-ID; FORCE RLS on `users` needs app.tenant_id
        // before this lookup or the row is invisible → "User no longer exists".
        const earlyStore = requestContext.getStore();
        if (earlyStore) earlyStore.tenantId = decoded.tenantId;

        // Tenant ERP: Cap / Electron / browser / PWA. Impersonation + tests exempt.
        // Single-session (user_sessions) still kicks every other device on new login.
        if (!decoded.impersonatedBy && !isTest) {
          const dgClient = String(req.headers['x-dg-client'] || '');
          const allowed = new Set([
            'electron-cloud',
            'electron-onprem',
            'capacitor',
            'capacitor-cloud',
            'pwa',
            'web',
            'browser',
          ]);
          if (!allowed.has(dgClient)) {
            return res.status(403).json({
              error: 'Dhandho ERP requires the desktop app, mobile app, PWA, or browser login.',
              code: 'APP_ONLY',
            });
          }
        }

        let row = getCachedAuth(decoded.userId, decoded.tenantId, decoded.iat);
        if (!row) {
          const userRow = await pool.query(
            `SELECT u.password_changed_at, u.role, u.vendor_id, u.permissions, t.status, t.subscription_ends_at, t.trial_ends_at,
                    s.session_id AS active_session_id
             FROM users u JOIN tenants t ON t.id = u.tenant_id
             LEFT JOIN user_sessions s ON s.user_id = u.id AND s.tenant_id = u.tenant_id
             WHERE u.id = $1 AND u.tenant_id = $2 AND u.${ACTIVE_USER_SQL}`,
            [decoded.userId, decoded.tenantId],
          );
          row = userRow.rows[0] as typeof row;
          if (row) {
            row.active_session_id = (row.active_session_id as string | null) ?? null;
            setCachedAuth(decoded.userId, decoded.tenantId, decoded.iat, row);
          }
        }

        if (!row) return res.status(401).json({ error: 'User no longer exists. Please log in again.' });

        decoded.role = row.role;
        decoded.vendorId = row.vendor_id ?? undefined;
        (decoded as { permissions?: Record<string, string> }).permissions = normalizePermissions(
          row.permissions,
          row.role,
        );

        if (row.status === 'suspended') return res.status(403).json({ error: 'Account suspended. Contact admin.' });
        const expiresAt =
          row.status === 'trial' ? row.trial_ends_at : row.status === 'active' ? row.subscription_ends_at : null;
        if (expiresAt && new Date(expiresAt).getTime() < Date.now())
          return res.status(403).json({ error: 'Subscription expired. Contact admin to renew.' });

        if (row.password_changed_at && decoded.iat && row.password_changed_at.getTime() / 1000 > decoded.iat) {
          return res.status(401).json({ error: 'Session expired after password change. Please log in again.' });
        }

        // Single-device: JWT sessionId must match the sole active session (impersonation skips)
        if (!decoded.impersonatedBy) {
          if (row.active_session_id) {
            if (decoded.sessionId !== row.active_session_id) {
              return res.status(401).json(SESSION_REPLACED_BODY);
            }
          } else if (decoded.sessionId) {
            // Session cleared (logout / password change) — reject this token
            return res.status(401).json(SESSION_REPLACED_BODY);
          }
        }
      } else if (decoded.tenantId) {
        req.headers['x-tenant-id'] = decoded.tenantId;
        const tenant = await pool.query('SELECT status FROM tenants WHERE id = $1', [decoded.tenantId]);
        if (tenant.rows[0]?.status === 'suspended') return res.status(403).json({ error: 'Account suspended.' });
      } else {
        delete req.headers['x-tenant-id'];
        if (req.path.startsWith('/super-admin/') || req.path.startsWith('/onprem/')) {
          // platform routes have their own auth
        } else {
          return res.status(403).json({ error: 'Platform token cannot access tenant APIs.' });
        }
      }
      (req as unknown as Record<string, unknown>).user = decoded;
      (req as unknown as Record<string, unknown>).tenantId = decoded.tenantId;
      const store = requestContext.getStore();
      if (store) {
        store.userId = decoded.userId;
        store.tenantId = decoded.tenantId ?? store.tenantId;
        if (decoded.impersonatedBy) store.impersonatedBy = decoded.impersonatedBy;
      }
    } catch (err) {
      const name = err instanceof Error ? err.name : 'Error';
      const reason =
        name === 'TokenExpiredError' ? 'expired_token' : name === 'JsonWebTokenError' ? 'invalid_token' : 'auth_failed';
      logAuthEvent('Authentication failed', req, { reason, errorName: name }, 'warn');
      return res.status(401).json({ error: 'Invalid or expired token' });
    }
    next();
  });

  app.use('/api/', enforceModulePermissions);

  // Auth rate limits: ≥5 login attempts / minute / IP; ≥3 password-reset requests / hour / IP
  const loginMax = isTest ? 1000 : 5;
  const loginLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: loginMax,
    message: { error: 'Too many login attempts, try again in 1 minute' },
    standardHeaders: true,
    legacyHeaders: false,
  });
  app.use('/api/auth/login', loginLimiter);
  app.use('/api/super-admin/login', loginLimiter);
  if (!isTest) {
    app.use(
      '/api/settings/change-password',
      rateLimit({
        windowMs: 15 * 60 * 1000,
        max: 20,
        message: { error: 'Too many password change attempts' },
        standardHeaders: true,
        legacyHeaders: false,
      }),
    );
    const resetRequestLimiter = rateLimit({
      windowMs: 60 * 60 * 1000,
      max: 3,
      message: { error: 'Too many reset requests, try again in 1 hour' },
      standardHeaders: true,
      legacyHeaders: false,
    });
    app.use('/api/auth/forgot-password', resetRequestLimiter);
    app.use(
      '/api/auth/reset-password',
      rateLimit({
        windowMs: 60 * 60 * 1000,
        max: 5,
        message: { error: 'Too many reset attempts, try again later' },
        standardHeaders: true,
        legacyHeaders: false,
      }),
    );
    app.use(
      '/api/auth/signup',
      rateLimit({
        windowMs: 60 * 60 * 1000,
        max: 3,
        message: { error: 'Too many signup attempts' },
        standardHeaders: true,
        legacyHeaders: false,
      }),
    );
    const chatAiLimiter = rateLimit({
      windowMs: 60 * 1000,
      max: 30,
      message: { error: 'Too many chatbot requests, try again shortly' },
      standardHeaders: true,
      legacyHeaders: false,
    });
    app.use('/api/chatbot', chatAiLimiter);
    app.use('/api/ai', chatAiLimiter);
  }

  app.get('/manifest.json', async (req, res) => {
    const slug = typeof req.query.slug === 'string' && req.query.slug ? req.query.slug.toLowerCase() : null;

    let name = 'Dhandho Management';
    let shortName = 'Dhandho';
    let startUrl = '/';

    if (slug && slug !== 'admin' && slug !== 'privacy' && slug !== 'terms') {
      try {
        const tenant = (await pool.query('SELECT company_name FROM tenants WHERE slug = $1', [slug])).rows[0] as
          { company_name: string } | undefined;
        if (tenant) {
          name = tenant.company_name;
          shortName = tenant.company_name.substring(0, 12);
          startUrl = `/${slug}`;
        }
      } catch (err) {
        logger.warn('Manifest tenant lookup failed', {
          slug,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    res.json({
      id: startUrl === '/' ? '/' : startUrl,
      name,
      short_name: shortName,
      description: 'ERP for Inventory, Sales, Distribution & Billing',
      start_url: startUrl,
      scope: startUrl === '/' ? '/' : `${startUrl}/`,
      display: 'standalone',
      display_override: ['standalone', 'minimal-ui'],
      background_color: '#151619',
      theme_color: '#F27D26',
      orientation: 'any',
      icons: [
        { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
        { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        { src: '/icons/icon-192.svg', sizes: '192x192', type: 'image/svg+xml', purpose: 'any' },
        { src: '/icons/icon-512.svg', sizes: '512x512', type: 'image/svg+xml', purpose: 'any' },
      ],
      categories: ['business', 'productivity'],
      lang: 'en',
      dir: 'ltr',
      prefer_related_applications: false,
    });
  });

  const distPath = fs.existsSync(path.join(__dirname, '../..', 'dist'))
    ? path.join(__dirname, '../..', 'dist')
    : path.join(process.cwd(), 'dist');
  if (fs.existsSync(distPath)) {
    app.use(
      express.static(distPath, {
        maxAge: isProduction ? '1y' : 0,
        immutable: isProduction,
        setHeaders(res, filePath) {
          if (filePath.endsWith('.html') || filePath.endsWith('sw.js') || filePath.endsWith('manifest.json')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      }),
    );
  }

  if (process.env.REQUIRE_ELECTRON === 'true') {
    app.use((req, res, next) => {
      const isApi = req.path.startsWith('/api/');
      const isAdmin = req.path.startsWith('/admin');
      const isElectron =
        req.headers['x-dg-client'] === 'electron-cloud' || req.headers['x-dg-client'] === 'electron-onprem';
      const isOnPremLocal = process.env.DEPLOYMENT_MODE === 'onprem';
      if (isApi || isAdmin || isElectron || isOnPremLocal) return next();
      res.send(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Dhandho — Download App</title>
    <style>*{margin:0;padding:0;box-sizing:border-box;}body{font-family:'Segoe UI',sans-serif;background:#f9fafb;display:flex;align-items:center;justify-content:center;min-height:100vh;color:#1a1a1a;}
    .card{background:white;border-radius:20px;padding:48px;max-width:480px;text-align:center;box-shadow:0 4px 24px rgba(0,0,0,0.08);}
    .icon{width:64px;height:64px;background:#F27D26;border-radius:16px;display:flex;align-items:center;justify-content:center;margin:0 auto 24px;color:white;font-weight:800;font-size:24px;}
    h1{font-size:24px;font-weight:800;margin-bottom:8px;}p{color:#6b7280;font-size:15px;line-height:1.6;margin-bottom:32px;}
    .btn{display:inline-block;padding:14px 32px;background:#F27D26;color:white;border-radius:12px;font-weight:700;text-decoration:none;font-size:15px;margin:6px;}
    .btn.sec{background:#f3f4f6;color:#374151;}</style></head>
    <body><div class="card"><div class="icon">DH</div>
    <h1>Dhandho requires the desktop app</h1>
    <p>Browser access is disabled. Download the Dhandho app for Windows or Mac to continue.</p>
    <a href="https://github.com/prathame/DG-ERP/releases/latest" class="btn">Download for Windows</a>
    <a href="https://github.com/prathame/DG-ERP/releases/latest" class="btn">Download for Mac</a>
    <br/><br/><a href="/admin" class="btn sec">Super Admin Login</a>
    </div></body></html>`);
    });
  }

  /** Liveness — process is up (no DB). Use for container kill/restart probes. */
  app.get('/api/live', (_req, res) => {
    res.json({ ok: true, message: 'alive' });
  });

  /** Tiny public ping (no DB) — keep-alive cron / manual click. */
  app.get('/api/hello', (_req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({ ok: true, message: 'hello', ts: new Date().toISOString() });
  });

  /** Readiness — DB reachable. Use for load-balancer / Render health. */
  app.get('/api/ready', async (req, res) => {
    try {
      await pool.query('SELECT 1');
      res.json({ ok: true, db: 'up', message: 'ready' });
    } catch (err) {
      logger.fatal('Readiness check database unavailable', {
        correlationId: (req as express.Request & { correlationId?: string }).correlationId,
        error: err instanceof Error ? err.message : String(err),
      });
      res.status(503).json({ ok: false, db: 'down', message: 'Database unavailable' });
    }
  });

  /** Deep health (alias of ready) — kept for Render healthCheckPath + existing monitors. */
  app.get('/api/health', async (req, res) => {
    try {
      await pool.query('SELECT 1');
      res.json({ ok: true, db: 'up', message: 'API is running' });
    } catch (err) {
      logger.fatal('Health check database unavailable', {
        correlationId: (req as express.Request & { correlationId?: string }).correlationId,
        error: err instanceof Error ? err.message : String(err),
        stack: err instanceof Error ? err.stack : undefined,
      });
      res.status(503).json({ ok: false, db: 'down', message: 'Database unavailable' });
    }
  });

  /** Public evergreen download links (testing — one URL per app, overwrite file on rebuild). */
  app.get('/api/download-links', async (_req, res) => {
    try {
      const rows = (
        await pool.query(
          `SELECT key, value FROM platform_config
           WHERE key IN (
             'service_cloud_app_url', 'service_cloud_ios_url',
             'service_mobile_app_url', 'service_mobile_ios_url',
             'service_mobile_testflight_url',
             'desktop_app_url', 'desktop_mac_arm64_url', 'desktop_mac_x64_url', 'desktop_win_url'
           )`,
        )
      ).rows as { key: string; value: string | null }[];
      const cfg: Record<string, string | null> = {};
      for (const r of rows) cfg[r.key] = r.value;
      // Prefer per-platform keys; fall back to legacy desktop_app_url before hard defaults.
      const legacyDesktop = cfg.desktop_app_url || null;
      const desktopMacArm64 = cfg.desktop_mac_arm64_url || legacyDesktop || DEFAULT_DESKTOP_MAC_ARM64_URL;
      const desktopMacX64 = cfg.desktop_mac_x64_url || legacyDesktop || DEFAULT_DESKTOP_MAC_X64_URL;
      const desktopWin = cfg.desktop_win_url || legacyDesktop || DEFAULT_DESKTOP_WIN_URL;
      res.json({
        serviceCloudAppUrl: cfg.service_cloud_app_url || DEFAULT_SERVICE_MOBILE_APP_URL,
        serviceCloudIosUrl: cfg.service_cloud_ios_url || DEFAULT_SERVICE_MOBILE_IOS_URL,
        serviceMobileAppUrl: cfg.service_mobile_app_url || DEFAULT_SERVICE_MOBILE_APP_URL,
        serviceMobileIosUrl: cfg.service_mobile_ios_url || DEFAULT_SERVICE_MOBILE_IOS_URL,
        serviceMobileTestflightUrl: cfg.service_mobile_testflight_url || DEFAULT_SERVICE_MOBILE_TESTFLIGHT_URL,
        desktopMacArm64Url: desktopMacArm64,
        desktopMacX64Url: desktopMacX64,
        desktopWinUrl: desktopWin,
        /** @deprecated Prefer desktopMacArm64Url — kept for older clients. */
        desktopAppUrl: legacyDesktop || desktopMacArm64 || DEFAULT_DESKTOP_MAC_ARM64_URL,
      });
    } catch (err) {
      logger.error('download-links failed', { error: err instanceof Error ? err.message : String(err) });
      res.status(500).json({ error: 'Failed to load download links' });
    }
  });

  app.use(superAdminRouter);
  app.use(productsRouter);
  app.use(salesRouter);
  app.use(distributionRouter);
  app.use(opsReturnsRouter);
  app.use(warrantiesRouter);
  app.use(replacementsRouter);
  app.use(rewardsRouter);
  app.use(customersRouter);
  app.use(vendorsRouter);
  app.use(banksRouter);
  app.use(financeRouter);
  app.use(invoiceFinanceRouter);
  app.use(onpremRouter);
  app.use(serviceMobileRouter);
  app.use(serviceCloudRouter);
  app.use(authRouter);
  app.use(adminRouter);
  app.use(dashboardRouter);
  app.use(searchRouter);
  app.use(mastersRouter);
  app.use(mappingRouter);
  app.use(auditRouter);
  app.use(payrollRouter);
  app.use(expensesRouter);
  app.use(branchesRouter);
  app.use(gstApiRouter);
  app.use(invoicesRouter);
  app.use(chatbotRouter);
  app.use(billSettingsRouter);
  app.use(barcodeLabelTemplatesRouter);
  // Before reports/accounts — those routers use router.use(blockVendors) and would
  // intercept /api/notifications for Vendor users before this router runs.
  app.use(notificationsRouter);
  app.use(whatsappRouter);
  app.use(whatsappWebRouter);
  app.use(whatsappBroadcastRouter);
  app.use(emailRouter);
  app.use(jobWorkRouter);
  app.use(reportsRouter);
  app.use(purchasesRouter);
  app.use(quotationsRouter);
  app.use(ordersRouter);
  app.use(priceListsRouter);
  app.use(accountsRouter);
  app.use(metalRouter);
  app.use(hospitalityRouter);
  app.use(hospitalityCatalogRouter);
  app.use(hospitalityMembersRouter);
  app.use(booksRouter);

  // Sentry must be registered before the custom error handler so it captures the raw error.
  // No-ops when Sentry is not initialized (no SENTRY_DSN).
  Sentry.setupExpressErrorHandler(app);

  app.use((err: Error, req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const correlationId =
      (req as express.Request & { correlationId?: string }).correlationId || res.getHeader('X-Correlation-ID');
    const user = (req as express.Request & { user?: { userId?: string }; tenantId?: string }).user;
    const tenantId = (req as express.Request & { tenantId?: string }).tenantId;
    logger.error('Unhandled error', {
      correlationId,
      requestId: correlationId,
      method: req.method,
      path: req.path,
      url: req.originalUrl,
      userId: user?.userId,
      tenantId,
      error: err.message,
      stack: err.stack,
      cause: 'cause' in err ? err.cause : undefined,
    });
    if (!res.headersSent) {
      // Preserve 4xx status codes from body-parser (SyntaxError on malformed JSON has status=400)
      const statusCode = (err as { status?: number }).status ?? 500;
      res
        .status(statusCode)
        .json({ error: statusCode === 400 ? 'Invalid request body' : 'Internal server error', correlationId });
    }
  });

  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    // Missing hashed bundles must 404 — never SPA-fallback HTML as JS (breaks tabs after deploy).
    if (
      req.path.startsWith('/assets/') ||
      /\.(?:js|mjs|cjs|css|map|woff2?|ttf|eot|png|jpe?g|gif|svg|webp|ico)$/i.test(req.path)
    ) {
      return res.status(404).type('text/plain').send('Not found');
    }
    const indexPath = path.join(distPath, 'index.html');
    if (fs.existsSync(indexPath)) {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(indexPath);
    } else {
      res
        .status(404)
        .send(`Frontend not built. Run "npm run dev" for the dev server (port 3000) or "npm run build" then restart.`);
    }
  });

  return app;
}
