import { Router } from 'express';
import bcrypt from 'bcrypt';
import crypto from 'crypto';
import { pool, setTenantContext, withTenantClient } from '../pg-db';
import { hashResetToken, uid, logAudit } from '../utils/helpers';
import { handleApiError, logAuthEvent } from '../utils/http-error';
import { logger } from '../utils/logger';
import { generateToken, authMiddleware, AuthRequest } from '../middleware/auth';
import { clearUserSession, replaceUserSession, SESSION_REPLACED_BODY, touchUserSession } from '../utils/userSessions';
import { ACTIVE_USER_SQL, isSoftDeletedEmail } from '../utils/activeUsers';
import { normalizeMobileFeatures } from '../../../shared/mobileFeatures';
import { fillMissingTabPresetKeys, isStaleHotelQuotationsOff } from '../../../shared/tabPresets';
import { getTransporter } from './email';

const router = Router();

/** Resolve display plan name from tenants.plan_id (+ status fallback). Not hardcoded in the UI. */
async function resolveTenantPlanName(
  planId: string | null | undefined,
  tenantStatus: string | null | undefined,
): Promise<string> {
  const pid = planId || null;
  if (!pid) return tenantStatus === 'trial' ? 'Trial' : 'Standard';
  const planRow = (await pool.query('SELECT name FROM plans WHERE id = $1', [pid])).rows[0] as
    { name: string } | undefined;
  if (planRow?.name) return planRow.name;
  if (pid === 'TRIAL' || tenantStatus === 'trial') return 'Trial';
  return pid.charAt(0).toUpperCase() + pid.slice(1).toLowerCase();
}

// Signup removed — provisionTenant creates Admin on provisioning; all user
// creation goes through POST /api/admin/users (admin) or /api/super-admin/tenants.
router.post('/api/auth/signup', (_req, res) => res.status(410).json({ error: 'Signup disabled. Contact your admin.' }));

router.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: 'Email and password required' });

    // Cloud ERP: desktop, Cap mobile, browser tab, or installed PWA (single-session still applies)
    const loginPlatform = req.body?.platform;
    if (loginPlatform !== 'desktop' && loginPlatform !== 'mobile' && loginPlatform !== 'web') {
      return res.status(403).json({
        error: 'Sign in requires a supported Dhandho client (app, PWA, or browser).',
        code: 'APP_ONLY',
      });
    }

    // Login searches across all tenants using JOIN
    // H3 fix: scope login to the tenant's slug when provided, preventing cross-tenant
    // email collision (two tenants sharing an email address get deterministic routing).
    const { slug } = req.body;
    const loginParams: string[] = [email.trim()];
    const slugClause =
      typeof slug === 'string' && slug
        ? (loginParams.push(slug.toLowerCase()), `AND t.slug = $${loginParams.length}`)
        : '';

    // FORCE RLS: resolve tenant from `tenants` (not forced), then query `users` with app.tenant_id.
    let loginTenantId: string | undefined;
    if (typeof slug === 'string' && slug) {
      loginTenantId = (await pool.query(`SELECT id FROM tenants WHERE LOWER(slug) = LOWER($1)`, [slug])).rows[0]?.id as
        string | undefined;
      if (!loginTenantId) {
        logAuthEvent('Login failed', req, { reason: 'unknown_user', slug }, 'warn');
        return res.status(401).json({ error: 'Invalid email or password' });
      }
    }

    const runLoginQuery = (sql: string, params: string[]) =>
      loginTenantId ? withTenantClient(loginTenantId, client => client.query(sql, params)) : pool.query(sql, params);

    // M2: without slug, refuse ambiguous multi-tenant email matches
    if (!slugClause) {
      const cnt = Number(
        (
          await runLoginQuery(
            `SELECT COUNT(*) AS c FROM users u JOIN tenants t ON u.tenant_id = t.id
             WHERE LOWER(u.email) = LOWER($1) AND u.${ACTIVE_USER_SQL}`,
            [email.trim()],
          )
        ).rows[0]?.c ?? 0,
      );
      if (cnt > 1) {
        return res.status(400).json({
          error: 'Multiple accounts found for this email. Open your company login link (slug) and try again.',
        });
      }
    }

    const row = (
      await runLoginQuery(
        `
      SELECT u.id, u.email, u.name, u.phone, u.address, u.role, u.company_name,
             u.permissions, u.vendor_id, u.branch_id, u.auto_whatsapp, u.wa_auto_settings, u.default_gst_rate, COALESCE(u.gst_number, t.gst_number) as gst_number,
             u.password_hash, u.tenant_id, u.whatsapp_api_allowed,
             t.id as t_tenant_id, t.company_name as tenant_company_name, t.slug as tenant_slug, t.status as tenant_status,
             t.vendor_portal_enabled, t.barcode_system_enabled, t.multi_language_enabled, t.inventory_tracking_enabled,
             t.trial_ends_at, t.subscription_ends_at, t.tab_config, t.business_type,
             t.client_access_mode, t.mobile_features, t.plan_id,
             t.whatsapp_business_enabled, t.whatsapp_send_mode, t.whatsapp_display_phone, t.einvoice_enabled, t.einvoice_mode
      FROM users u
      JOIN tenants t ON u.tenant_id = t.id
      WHERE LOWER(u.email) = LOWER($1) AND u.${ACTIVE_USER_SQL} ${slugClause} LIMIT 1
    `,
        loginParams,
      )
    ).rows[0] as Record<string, unknown> | undefined;

    if (!row || isSoftDeletedEmail(row.email as string)) {
      logAuthEvent(
        'Login failed',
        req,
        { reason: 'unknown_user', slug: typeof slug === 'string' ? slug : undefined },
        'warn',
      );
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    // Validate password using bcrypt
    if (!bcrypt.compareSync(password, row.password_hash as string)) {
      logAuthEvent(
        'Login failed',
        req,
        {
          reason: 'bad_password',
          tenantId: row.tenant_id as string,
          userId: row.id as string,
          slug: typeof slug === 'string' ? slug : (row.tenant_slug as string | undefined),
        },
        'warn',
      );
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    // Validate tenant status
    const tenantStatus = row.tenant_status as string;
    if (tenantStatus !== 'active' && tenantStatus !== 'trial') {
      logAuthEvent(
        'Login denied',
        req,
        {
          reason: 'tenant_inactive',
          tenantStatus,
          tenantId: row.tenant_id as string,
          userId: row.id as string,
        },
        'warn',
      );
      return res.status(403).json({ error: 'Your account is not active. Please contact support.' });
    }

    // Check subscription/trial expiry
    const now = new Date();
    const trialEnds = row.trial_ends_at ? new Date(row.trial_ends_at as string) : null;
    const subEnds = row.subscription_ends_at ? new Date(row.subscription_ends_at as string) : null;
    if (tenantStatus === 'trial' && trialEnds && trialEnds < now) {
      return res.status(403).json({ error: 'Your trial has expired. Please contact Dhandho to subscribe.' });
    }
    if (tenantStatus === 'active' && subEnds && subEnds < now) {
      return res.status(403).json({ error: 'Your subscription has expired. Please contact Dhandho to renew.' });
    }

    // Block vendor login if vendor portal disabled
    if (row.role === 'Vendor' && row.vendor_portal_enabled === false) {
      return res
        .status(403)
        .json({ error: 'Vendor portal is not enabled for this company. Contact your administrator.' });
    }

    // Single-device session — new login replaces any prior device
    const sessionId = await replaceUserSession({
      userId: row.id as string,
      tenantId: row.tenant_id as string,
      deviceId: typeof req.body?.deviceId === 'string' ? req.body.deviceId : null,
      platform: req.body?.platform,
      userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : null,
    });

    const token = generateToken({
      userId: row.id as string,
      email: row.email as string,
      role: row.role as string,
      name: row.name as string,
      tenantId: row.tenant_id as string,
      vendorId: (row.vendor_id as string | null) ?? null, // needed for server-side vendor scoping
      sessionId,
    });

    await logAudit(
      pool,
      row.tenant_id as string,
      'LOGIN',
      'user',
      row.id as string,
      'User logged in',
      row.id as string,
      row.name as string,
    );
    logger.info('Login success', {
      userId: row.id,
      tenantId: row.tenant_id,
      role: row.role,
      slug: row.tenant_slug,
    });

    // PII minimization: phone/address/gst come from GET /api/settings/profile after login
    res.json({
      token,
      tenantId: row.tenant_id,
      companyName: row.tenant_company_name,
      tenantSlug: row.tenant_slug,
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role,
      permissions: (() => {
        const raw = typeof row.permissions === 'string' ? JSON.parse(row.permissions) : row.permissions;
        if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw;
        if (Array.isArray(raw)) {
          const ALL = [
            'dashboard',
            'sales',
            'distribution',
            'inventory',
            'purchases',
            'quotations',
            'orders',
            'finance',
            'accounts',
            'settings',
          ];
          return Object.fromEntries(ALL.map(m => [m, raw.includes(m) ? 'full' : 'hidden']));
        }
        return null;
      })(),
      vendorId: row.vendor_id ?? null,
      branchId: row.branch_id ?? null,
      autoWhatsapp: !!row.auto_whatsapp,
      waAutoSettings: row.wa_auto_settings ?? { sale: true, salary: false, payment: false },
      defaultGstRate: Number(row.default_gst_rate) || 18,
      vendorPortalEnabled: row.vendor_portal_enabled !== false,
      barcodeSystemEnabled: row.barcode_system_enabled !== false,
      multiLanguageEnabled: row.multi_language_enabled !== false,
      inventoryTrackingEnabled: row.inventory_tracking_enabled !== false,
      whatsappBusinessEnabled: !!row.whatsapp_business_enabled,
      einvoiceEnabled: !!row.einvoice_enabled,
      einvoiceMode: (row.einvoice_mode as string) || 'manual',
      whatsappSendMode: (row.whatsapp_send_mode as string) || null,
      whatsappApiAllowed: !!row.whatsapp_api_allowed,
      whatsappDisplayPhone: (row.whatsapp_display_phone as string) || null,
      planName: await resolveTenantPlanName(row.plan_id as string | null, row.tenant_status as string | null),
      businessType: (row.business_type as string) || 'manufacturer',
      clientAccessMode: (row.client_access_mode as string) || null,
      mobileFeatures: normalizeMobileFeatures(
        typeof row.mobile_features === 'string'
          ? (() => {
              try {
                return JSON.parse(row.mobile_features as string);
              } catch {
                return null;
              }
            })()
          : row.mobile_features,
        (row.business_type as string) || 'manufacturer',
      ),
      subscriptionEndsAt: row.subscription_ends_at ?? null,
      trialEndsAt: row.trial_ends_at ?? null,
      tabConfig: await (async () => {
        const businessType = (row.business_type as string) || 'manufacturer';
        const rawTc = (() => {
          const tc = typeof row.tab_config === 'string' ? JSON.parse(row.tab_config) : row.tab_config;
          return tc && typeof tc === 'object' ? (tc as Record<string, { label?: string; visible?: boolean }>) : null;
        })();
        const effective = fillMissingTabPresetKeys(rawTc, businessType);
        // Persist one-time Party Quotes migration for old hotel presets (SA Party Quotes off kept).
        if (
          businessType === 'hotel_restaurant' &&
          (!rawTc?.quotations || isStaleHotelQuotationsOff(rawTc.quotations))
        ) {
          try {
            await pool.query(`UPDATE tenants SET tab_config = $1::jsonb WHERE id = $2`, [
              JSON.stringify(effective),
              row.tenant_id,
            ]);
          } catch {
            /* read-path still returns effective */
          }
        }
        return effective;
      })(),
    });
  } catch (err) {
    return handleApiError(req, res, err);
  }
});

router.get('/api/settings/profile', authMiddleware, async (req: AuthRequest, res) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Tenant ID required' });
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ error: 'Authentication required' });

    const row = (
      await pool.query(
        `SELECT u.id, u.email, u.name, u.phone, u.address, u.role, u.company_name, u.permissions, u.vendor_id, u.branch_id,
                u.auto_whatsapp, u.wa_auto_settings, u.default_gst_rate, COALESCE(u.gst_number, t.gst_number) as gst_number,
                u.whatsapp_api_allowed,
                t.vendor_portal_enabled, t.barcode_system_enabled, t.multi_language_enabled, t.inventory_tracking_enabled,
                t.tab_config, t.business_type, t.client_access_mode, t.mobile_features,
                t.whatsapp_business_enabled, t.whatsapp_send_mode, t.whatsapp_display_phone, t.einvoice_enabled, t.einvoice_mode,
                t.plan_id, t.status AS tenant_status, t.trial_ends_at, t.subscription_ends_at
         FROM users u JOIN tenants t ON u.tenant_id = t.id
         WHERE u.id = $1 AND u.tenant_id = $2`,
        [userId, tenantId],
      )
    ).rows[0] as Record<string, unknown> | undefined;
    if (!row) return res.status(404).json({ error: 'User not found' });
    if (isSoftDeletedEmail(row.email as string)) {
      return res.status(401).json({ error: 'Account deleted', code: 'ACCOUNT_DELETED' });
    }

    const rawPerms = typeof row.permissions === 'string' ? JSON.parse(row.permissions) : row.permissions;
    const normalizedPerms = (() => {
      if (rawPerms && typeof rawPerms === 'object' && !Array.isArray(rawPerms)) return rawPerms;
      if (Array.isArray(rawPerms)) {
        const ALL = [
          'dashboard',
          'sales',
          'distribution',
          'inventory',
          'purchases',
          'quotations',
          'orders',
          'finance',
          'accounts',
          'settings',
        ];
        return Object.fromEntries(ALL.map(m => [m, rawPerms.includes(m) ? 'full' : 'hidden']));
      }
      return null;
    })();
    res.json({
      id: row.id,
      email: row.email,
      name: row.name,
      phone: row.phone,
      address: row.address,
      role: row.role,
      companyName: row.company_name,
      permissions: normalizedPerms,
      vendorId: row.vendor_id ?? null,
      branchId: row.branch_id ?? null,
      autoWhatsapp: !!row.auto_whatsapp,
      waAutoSettings: row.wa_auto_settings ?? { sale: true, salary: false, payment: false },
      defaultGstRate: Number(row.default_gst_rate) || 18,
      gstNumber: row.gst_number ?? null,
      businessType: (row.business_type as string) || 'manufacturer',
      clientAccessMode: (row.client_access_mode as string) || null,
      mobileFeatures: normalizeMobileFeatures(
        typeof row.mobile_features === 'string'
          ? (() => {
              try {
                return JSON.parse(row.mobile_features as string);
              } catch {
                return null;
              }
            })()
          : row.mobile_features,
        (row.business_type as string) || 'manufacturer',
      ),
      vendorPortalEnabled: row.vendor_portal_enabled !== false,
      barcodeSystemEnabled: row.barcode_system_enabled !== false,
      multiLanguageEnabled: row.multi_language_enabled !== false,
      inventoryTrackingEnabled: row.inventory_tracking_enabled !== false,
      whatsappBusinessEnabled: !!row.whatsapp_business_enabled,
      einvoiceEnabled: !!row.einvoice_enabled,
      einvoiceMode: (row.einvoice_mode as string) || 'manual',
      whatsappSendMode: (row.whatsapp_send_mode as string) || null,
      whatsappApiAllowed: !!row.whatsapp_api_allowed,
      whatsappDisplayPhone: (row.whatsapp_display_phone as string) || null,
      // Refresh plan badge after SA Change Plan (login session used to keep stale planName).
      planName: await resolveTenantPlanName(row.plan_id as string | null, row.tenant_status as string | null),
      trialEndsAt: row.trial_ends_at ?? null,
      subscriptionEndsAt: row.subscription_ends_at ?? null,
      tabConfig: fillMissingTabPresetKeys(
        typeof row.tab_config === 'string' ? JSON.parse(row.tab_config) : (row.tab_config ?? null),
        (row.business_type as string) || 'manufacturer',
      ),
    });
  } catch (err) {
    return handleApiError(req, res, err);
  }
});

router.put('/api/settings/profile', authMiddleware, async (req: AuthRequest, res) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Tenant ID required' });
    const { userId, name, phone, address, companyName, autoWhatsapp, gstNumber, waAutoSettings } = req.body;
    if (!userId || userId !== req.user?.userId) return res.status(403).json({ error: 'Access denied' });

    await pool.query(
      `
      UPDATE users SET name = COALESCE($1, name), phone = COALESCE($2, phone), address = COALESCE($3, address), company_name = COALESCE($4, company_name) WHERE id = $5 AND tenant_id = $6
    `,
      [name, phone, address, companyName, userId, tenantId],
    );

    if (gstNumber !== undefined) {
      await pool.query('UPDATE users SET gst_number = $1 WHERE id = $2 AND tenant_id = $3', [
        gstNumber || null,
        userId,
        tenantId,
      ]);
    }
    if (autoWhatsapp !== undefined) {
      await pool.query('UPDATE users SET auto_whatsapp = $1 WHERE id = $2 AND tenant_id = $3', [
        autoWhatsapp ? true : false,
        userId,
        tenantId,
      ]);
    }
    if (waAutoSettings !== undefined && typeof waAutoSettings === 'object') {
      await pool.query('UPDATE users SET wa_auto_settings = $1::jsonb WHERE id = $2 AND tenant_id = $3', [
        JSON.stringify(waAutoSettings),
        userId,
        tenantId,
      ]);
    }
    const { defaultGstRate } = req.body;
    if (defaultGstRate !== undefined) {
      await pool.query('UPDATE users SET default_gst_rate = $1 WHERE id = $2 AND tenant_id = $3', [
        Number(defaultGstRate) || 18,
        userId,
        tenantId,
      ]);
    }

    const row = (
      await pool.query(
        'SELECT u.id, u.email, u.name, u.phone, u.address, u.role, u.company_name, u.auto_whatsapp, u.wa_auto_settings, u.default_gst_rate, COALESCE(u.gst_number, t.gst_number) as gst_number, t.vendor_portal_enabled, t.barcode_system_enabled, t.multi_language_enabled FROM users u JOIN tenants t ON u.tenant_id = t.id WHERE u.id = $1 AND u.tenant_id = $2',
        [userId, tenantId],
      )
    ).rows[0] as Record<string, unknown> | undefined;
    if (!row) return res.status(404).json({ error: 'User not found' });

    res.json({
      id: row.id,
      email: row.email,
      name: row.name,
      phone: row.phone,
      address: row.address,
      role: row.role,
      companyName: row.company_name,
      autoWhatsapp: !!row.auto_whatsapp,
      waAutoSettings: row.wa_auto_settings ?? { sale: true, salary: false, payment: false },
      defaultGstRate: Number(row.default_gst_rate) || 18,
      gstNumber: row.gst_number ?? null,
      vendorPortalEnabled: row.vendor_portal_enabled !== false,
      barcodeSystemEnabled: row.barcode_system_enabled !== false,
      multiLanguageEnabled: row.multi_language_enabled !== false,
    });
  } catch (err) {
    return handleApiError(req, res, err);
  }
});

router.put('/api/settings/change-password', authMiddleware, async (req: AuthRequest, res) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Tenant ID required' });
    const { userId, currentPassword, newPassword } = req.body;
    if (!userId || userId !== req.user?.userId) return res.status(403).json({ error: 'Access denied' });
    if (!currentPassword || !newPassword) return res.status(400).json({ error: 'All fields required' });
    if (newPassword.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });

    const user = (
      await pool.query('SELECT id, password_hash FROM users WHERE id = $1 AND tenant_id = $2', [userId, tenantId])
    ).rows[0] as { id: string; password_hash: string } | undefined;
    if (!user) return res.status(404).json({ error: 'User not found' });

    if (!bcrypt.compareSync(currentPassword, user.password_hash)) {
      return res.status(401).json({ error: 'Current password is incorrect' });
    }

    const newHash = bcrypt.hashSync(newPassword, 12);
    await pool.query(
      'UPDATE users SET password_hash = $1, password_changed_at = NOW() WHERE id = $2 AND tenant_id = $3',
      [newHash, userId, tenantId],
    );
    await clearUserSession(userId, tenantId);
    await logAudit(
      pool,
      tenantId!,
      'PASSWORD_CHANGE',
      'user',
      userId,
      'Password changed — all sessions invalidated',
      userId,
      req.user?.name,
    );
    res.json({ ok: true, message: 'Password changed. Please log in again.' });
  } catch (err) {
    return handleApiError(req, res, err);
  }
});

/** Best-effort logout — clears this device's single-device session when it still matches. */
router.post('/api/auth/logout', authMiddleware, async (req: AuthRequest, res) => {
  try {
    const userId = req.user?.userId;
    const tenantId = req.tenantId;
    if (userId && tenantId) {
      await clearUserSession(userId, tenantId, req.user?.sessionId);
    }
    res.json({ ok: true });
  } catch (err) {
    return handleApiError(req, res, err);
  }
});

/** Keep session alive; returns SESSION_REPLACED when another device took over. */
router.post('/api/auth/session/heartbeat', authMiddleware, async (req: AuthRequest, res) => {
  try {
    const userId = req.user?.userId;
    const tenantId = req.tenantId;
    if (!userId || !tenantId) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    // Impersonation JWTs have no sessionId — do not force-logout the SA
    if (req.user?.impersonatedBy) {
      return res.json({ ok: true, impersonation: true });
    }
    const sessionId = req.user?.sessionId;
    if (!sessionId) {
      // Legacy / test tokens without single-device session — no-op
      return res.json({ ok: true, legacy: true });
    }
    const ok = await touchUserSession(userId, tenantId, sessionId);
    if (!ok) return res.status(401).json(SESSION_REPLACED_BODY);
    res.json({ ok: true });
  } catch (err) {
    return handleApiError(req, res, err);
  }
});

// Forgot password — generate reset token and email it when tenant SMTP is configured.
router.post('/api/auth/forgot-password', async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ error: 'Email is required' });

    const { slug: resetSlug } = req.body;
    const resetParams: string[] = [email];
    const resetSlugClause =
      typeof resetSlug === 'string' && resetSlug
        ? (resetParams.push(resetSlug.toLowerCase()), `AND t.slug = $${resetParams.length}`)
        : '';
    let resetTenantId: string | undefined;
    if (typeof resetSlug === 'string' && resetSlug) {
      resetTenantId = (await pool.query(`SELECT id FROM tenants WHERE LOWER(slug) = LOWER($1)`, [resetSlug])).rows[0]
        ?.id as string | undefined;
      if (!resetTenantId) {
        return res.json({ ok: true, message: 'If this email exists, a reset link has been generated' });
      }
    }
    const user = (
      await (resetTenantId
        ? withTenantClient(resetTenantId, client =>
            client.query(
              `SELECT u.id, u.email, u.name, u.tenant_id FROM users u JOIN tenants t ON t.id = u.tenant_id
         WHERE LOWER(u.email) = LOWER($1) AND u.${ACTIVE_USER_SQL} ${resetSlugClause} LIMIT 1`,
              resetParams,
            ),
          )
        : pool.query(
            `SELECT u.id, u.email, u.name, u.tenant_id FROM users u JOIN tenants t ON t.id = u.tenant_id
         WHERE LOWER(u.email) = LOWER($1) AND u.${ACTIVE_USER_SQL} ${resetSlugClause} LIMIT 1`,
            resetParams,
          ))
    ).rows[0] as { id: string; email: string; name: string; tenant_id: string } | undefined;
    // Always return success to prevent email enumeration (includes soft-deleted)
    if (!user || isSoftDeletedEmail(user.email))
      return res.json({ ok: true, message: 'If this email exists, a reset link has been generated' });

    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashResetToken(token);
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString(); // 30 minutes

    await pool.query('DELETE FROM password_reset_tokens WHERE tenant_id = $1 AND LOWER(email) = LOWER($2)', [
      user.tenant_id,
      user.email,
    ]);
    await pool.query(
      'INSERT INTO password_reset_tokens (id, email, tenant_id, token, expires_at) VALUES ($1, $2, $3, $4, $5)',
      [uid('PRT'), user.email, user.tenant_id, tokenHash, expiresAt],
    );

    await logAudit(
      pool,
      user.tenant_id,
      'PASSWORD_RESET_REQUEST',
      'user',
      user.id,
      'Password reset requested',
      user.id,
      user.name,
    );

    const tenant = (await pool.query('SELECT slug, company_name FROM tenants WHERE id = $1', [user.tenant_id]))
      .rows[0] as { slug?: string; company_name?: string } | undefined;
    const resetLink = `${req.protocol}://${req.get('host')}/${tenant?.slug ?? ''}/reset-password?token=${token}`;
    try {
      const settings = (
        await pool.query('SELECT from_email, from_name FROM email_settings WHERE tenant_id = $1', [user.tenant_id])
      ).rows[0] as { from_email?: string; from_name?: string } | undefined;
      if (settings?.from_email) {
        const transporter = await getTransporter(user.tenant_id);
        await transporter.sendMail({
          from: settings.from_name ? `"${settings.from_name}" <${settings.from_email}>` : settings.from_email,
          to: user.email,
          subject: `Reset your Dhandho password — ${tenant?.company_name || 'Dhandho'}`,
          text: `Hello ${user.name},\n\nReset your password using this link (valid for 30 minutes):\n${resetLink}\n\nIf you did not request this, you can ignore this email.`,
        });
      }
    } catch (emailError) {
      logger.warn('Password reset email could not be sent', {
        tenantId: user.tenant_id,
        error: emailError instanceof Error ? emailError.message : String(emailError),
      });
    }

    // Token remains retrievable by an authenticated admin if SMTP is not configured.
    res.json({ ok: true, message: 'If this email exists, a reset link has been generated' });
  } catch (err) {
    return handleApiError(req, res, err);
  }
});

// Reset password using token
router.post('/api/auth/reset-password', async (req, res) => {
  const client = await pool.connect();
  try {
    const { token, newPassword } = req.body;
    if (!token || !newPassword) return res.status(400).json({ error: 'Token and new password required' });
    if (newPassword.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });

    await client.query('BEGIN');
    const tokenHash = hashResetToken(token);
    const resetToken = (
      await client.query(
        `SELECT id, email, tenant_id FROM password_reset_tokens
         WHERE (token = $1 OR token = $2) AND used = false AND expires_at > NOW()
         FOR UPDATE`,
        [tokenHash, token],
      )
    ).rows[0] as { id: string; email: string; tenant_id: string } | undefined;

    if (!resetToken) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Invalid or expired reset token' });
    }
    await setTenantContext(client, resetToken.tenant_id);

    if (isSoftDeletedEmail(resetToken.email)) {
      await client.query('DELETE FROM password_reset_tokens WHERE id = $1', [resetToken.id]);
      await client.query('COMMIT');
      return res.status(400).json({ error: 'Invalid or expired reset token' });
    }

    const newHash = bcrypt.hashSync(newPassword, 12);
    const resetUser = (
      await client.query(
        `UPDATE users SET password_hash = $1, password_changed_at = NOW()
         WHERE LOWER(email) = LOWER($2) AND tenant_id = $3 AND ${ACTIVE_USER_SQL}
         RETURNING id`,
        [newHash, resetToken.email, resetToken.tenant_id],
      )
    ).rows[0] as { id: string } | undefined;
    if (!resetUser) {
      await client.query('DELETE FROM password_reset_tokens WHERE id = $1', [resetToken.id]);
      await client.query('COMMIT');
      return res.status(400).json({ error: 'Invalid or expired reset token' });
    }
    await client.query('DELETE FROM password_reset_tokens WHERE id = $1', [resetToken.id]);
    await client.query('DELETE FROM password_reset_tokens WHERE used = true OR expires_at < NOW()');
    await client.query('COMMIT');
    await clearUserSession(resetUser.id, resetToken.tenant_id as string);

    await logAudit(pool, resetToken.tenant_id, 'PASSWORD_RESET', 'user', undefined, 'Password reset completed');

    res.json({ ok: true, message: 'Password has been reset successfully' });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    return handleApiError(req, res, err);
  } finally {
    client.release();
  }
});

// Admin reset any user's password
router.put('/api/admin/reset-user-password', authMiddleware, async (req: AuthRequest, res) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Tenant ID required' });

    const adminRole = req.user?.role;
    if (!adminRole || !['Admin', 'Super Admin'].includes(adminRole))
      return res.status(403).json({ error: 'Admin access required' });

    const { userId, newPassword } = req.body;
    if (!userId || !newPassword) return res.status(400).json({ error: 'userId and newPassword required' });
    if (newPassword.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });

    const user = (
      await pool.query(`SELECT id, email, name FROM users WHERE id = $1 AND tenant_id = $2 AND ${ACTIVE_USER_SQL}`, [
        userId,
        tenantId,
      ])
    ).rows[0] as { id: string; email: string; name: string } | undefined;
    if (!user) return res.status(404).json({ error: 'User not found' });

    const newHash = bcrypt.hashSync(newPassword, 12);
    await pool.query(
      `UPDATE users SET password_hash = $1, password_changed_at = NOW()
       WHERE id = $2 AND tenant_id = $3 AND ${ACTIVE_USER_SQL}`,
      [newHash, userId, tenantId],
    );
    await clearUserSession(userId, tenantId);

    await logAudit(
      pool,
      tenantId,
      'ADMIN_PASSWORD_RESET',
      'user',
      userId,
      'Admin reset password for user',
      req.user?.userId,
      req.user?.name,
    );

    res.json({ ok: true, message: 'Password has been reset' });
  } catch (err) {
    return handleApiError(req, res, err);
  }
});

/** Self-service account deletion — anonymizes the user row (keeps FK integrity). */
router.delete('/api/auth/me', authMiddleware, async (req: AuthRequest, res) => {
  try {
    const tenantId = req.tenantId;
    const userId = req.user?.userId;
    if (!tenantId || !userId) return res.status(401).json({ error: 'Authentication required' });
    const { password } = req.body || {};
    if (!password || typeof password !== 'string') {
      return res.status(400).json({ error: 'Password confirmation required' });
    }

    const row = (
      await pool.query('SELECT id, password_hash, role FROM users WHERE id = $1 AND tenant_id = $2', [userId, tenantId])
    ).rows[0] as { id: string; password_hash: string; role: string } | undefined;
    if (!row) return res.status(404).json({ error: 'User not found' });
    if (!bcrypt.compareSync(password, row.password_hash)) {
      return res.status(401).json({ error: 'Invalid password' });
    }
    if (row.role === 'Admin' || row.role === 'Super Admin') {
      const admins = (
        await pool.query(
          `SELECT COUNT(*)::int AS c FROM users
           WHERE tenant_id = $1 AND role IN ('Admin', 'Super Admin') AND id <> $2 AND ${ACTIVE_USER_SQL}`,
          [tenantId, userId],
        )
      ).rows[0] as { c: number };
      if (admins.c < 1) {
        return res
          .status(400)
          .json({ error: 'Cannot delete the last admin — transfer ownership or delete the company via Super Admin' });
      }
    }

    const anonEmail = `deleted-${userId.toLowerCase()}@invalid.local`;
    await pool.query(
      `UPDATE users SET
         email = $1,
         name = 'Deleted User',
         phone = NULL,
         address = NULL,
         gst_number = NULL,
         password_hash = $2,
         password_changed_at = NOW()
       WHERE id = $3 AND tenant_id = $4`,
      [anonEmail, bcrypt.hashSync(crypto.randomBytes(32).toString('hex'), 12), userId, tenantId],
    );
    await clearUserSession(userId, tenantId);
    await logAudit(pool, tenantId, 'DELETE', 'user', userId, 'User self-deleted / anonymized', userId, 'Deleted User');
    res.json({ ok: true, message: 'Account deleted' });
  } catch (err) {
    return handleApiError(req, res, err);
  }
});

export default router;
