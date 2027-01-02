import { Router } from 'express';
import bcrypt from 'bcrypt';
import crypto from 'crypto';
import { pool } from '../pg-db';
import { uid, logAudit } from '../utils/helpers';
import { handleApiError } from '../utils/http-error';
import { checkPlanLimit } from '../utils/planLimits';
import { clearUserSession } from '../utils/userSessions';
import { invalidateAuthCache } from '../utils/authCache';
import { ACTIVE_USER_SQL } from '../utils/activeUsers';

const router = Router();

const ADMIN_ROLES = ['Admin', 'Super Admin'];

function isAdmin(role: string | undefined) {
  return role && ADMIN_ROLES.includes(role);
}

type AccessLevel = 'hidden' | 'view' | 'print' | 'full';
const ALL_MODULES = [
  'dashboard',
  'sales',
  'distribution',
  'inventory',
  'purchases',
  'quotations',
  'orders',
  'finance',
  'accounts',
  'warranty',
  'replacements',
  'rewards',
  'settings',
  'hospitality',
];

/** Hotel floor roles: API hospitality full; nav tabs narrowed in resolveTabAccess. */
const HOTEL_FLOOR_PRESET: Record<string, AccessLevel> = Object.fromEntries(
  ALL_MODULES.map(m => [m, m === 'hospitality' ? 'full' : 'hidden']),
);

const ROLE_PRESETS: Record<string, Record<string, AccessLevel>> = {
  Admin: Object.fromEntries(ALL_MODULES.map(m => [m, 'full'])),
  Manager: Object.fromEntries(ALL_MODULES.map(m => [m, m === 'settings' ? 'view' : 'full'])),
  Staff: Object.fromEntries(ALL_MODULES.map(m => [m, m === 'hospitality' ? 'full' : 'view'])),
  Waiter: { ...HOTEL_FLOOR_PRESET },
  Host: { ...HOTEL_FLOOR_PRESET },
  Kitchen: { ...HOTEL_FLOOR_PRESET },
  Warehouse: {
    dashboard: 'view',
    sales: 'hidden',
    distribution: 'print',
    inventory: 'view',
    purchases: 'hidden',
    quotations: 'hidden',
    orders: 'hidden',
    finance: 'hidden',
    accounts: 'hidden',
    warranty: 'hidden',
    replacements: 'hidden',
    rewards: 'hidden',
    settings: 'hidden',
    hospitality: 'hidden',
  },
  Vendor: {
    dashboard: 'view',
    sales: 'hidden',
    distribution: 'view',
    inventory: 'hidden',
    purchases: 'hidden',
    quotations: 'hidden',
    orders: 'hidden',
    finance: 'view',
    accounts: 'hidden',
    warranty: 'hidden',
    replacements: 'hidden',
    rewards: 'hidden',
    settings: 'hidden',
    hospitality: 'hidden',
  },
};

function normalizePermissions(perms: unknown, role?: string): Record<string, AccessLevel> {
  if (perms && typeof perms === 'object' && !Array.isArray(perms)) return perms as Record<string, AccessLevel>;
  if (Array.isArray(perms))
    return Object.fromEntries(ALL_MODULES.map(m => [m, (perms as string[]).includes(m) ? 'full' : 'hidden']));
  return ROLE_PRESETS[role || 'Staff'] || ROLE_PRESETS.Staff;
}

router.get('/api/admin/users', async (req, res) => {
  try {
    const tenantId = req.headers['x-tenant-id'] as string;
    if (!tenantId) return res.status(401).json({ error: 'Tenant ID required' });

    const jwtUser = (req as unknown as Record<string, unknown>).user as { userId?: string; role?: string } | undefined;
    if (!jwtUser?.userId) return res.status(401).json({ error: 'Authentication required' });

    const admin = (
      await pool.query('SELECT role FROM users WHERE id = $1 AND tenant_id = $2', [jwtUser.userId, tenantId])
    ).rows[0] as { role: string } | undefined;
    if (!admin || !isAdmin(admin.role)) return res.status(403).json({ error: 'Admin access required' });

    // Minimal fields for user management UI — no phone/address in list
    const rows = (
      await pool.query(
        `SELECT id, email, name, role, company_name, permissions, vendor_id, branch_id, visible_branch_ids FROM users
         WHERE tenant_id = $1 AND ${ACTIVE_USER_SQL}
         ORDER BY name`,
        [tenantId],
      )
    ).rows as Record<string, unknown>[];
    const planRow = (
      await pool.query(`SELECT p.max_users AS lim FROM plans p JOIN tenants t ON t.plan_id = p.id WHERE t.id = $1`, [
        tenantId,
      ])
    ).rows[0] as { lim: number } | undefined;
    const planMaxUsers = planRow ? Number(planRow.lim) : -1;
    res.json({
      planMaxUsers: Number.isFinite(planMaxUsers) ? planMaxUsers : -1,
      users: rows.map(r => ({
        id: r.id,
        email: r.email,
        name: r.name,
        role: r.role,
        companyName: r.company_name,
        permissions: normalizePermissions(r.permissions ?? null, r.role as string),
        vendorId: r.vendor_id ?? null,
        branchId: r.branch_id ?? null,
        visibleBranchIds: (r.visible_branch_ids as string[] | null) ?? null,
      })),
    });
  } catch (err) {
    return handleApiError(req, res, err);
  }
});

router.post('/api/admin/users', async (req, res) => {
  try {
    const tenantId = req.headers['x-tenant-id'] as string;
    if (!tenantId) return res.status(401).json({ error: 'Tenant ID required' });

    const userLimitErr = await checkPlanLimit(tenantId, 'users');
    if (userLimitErr) return res.status(403).json(userLimitErr);

    const jwtUser = (req as unknown as Record<string, unknown>).user as { userId?: string; role?: string } | undefined;
    if (!jwtUser?.userId) return res.status(401).json({ error: 'Authentication required' });
    const {
      email,
      password,
      name,
      phone,
      address,
      role,
      companyName,
      permissions,
      vendorId,
      branchId,
      visibleBranchIds,
    } = req.body;

    const admin = (
      await pool.query('SELECT role FROM users WHERE id = $1 AND tenant_id = $2', [jwtUser.userId, tenantId])
    ).rows[0] as { role: string } | undefined;
    if (!admin || !isAdmin(admin.role)) return res.status(403).json({ error: 'Admin access required' });
    if (!email || !password || !name) return res.status(400).json({ error: 'Email, password and name are required' });
    if (typeof password === 'string' && password.length < 8)
      return res.status(400).json({ error: 'Password must be at least 8 characters' });
    if (role && role.toLowerCase().includes('super'))
      return res.status(400).json({ error: 'Cannot create Super Admin from tenant settings' });
    if (role === 'Vendor' && !vendorId) return res.status(400).json({ error: 'Vendor role requires vendorId' });
    if (branchId) {
      const branchExists = (
        await pool.query('SELECT 1 FROM branches WHERE id = $1 AND tenant_id = $2', [branchId, tenantId])
      ).rows[0];
      if (!branchExists) return res.status(400).json({ error: 'Branch not found' });
    }
    let sanitizedVisible: string[] | null = null;
    if (Array.isArray(visibleBranchIds) && branchId) {
      const uniq = [
        ...new Set(
          (visibleBranchIds as unknown[]).filter((v): v is string => typeof v === 'string' && !!v && v !== branchId),
        ),
      ];
      if (uniq.length) {
        const branchRows = (
          await pool.query('SELECT id FROM branches WHERE tenant_id = $1 AND id = ANY($2)', [tenantId, uniq])
        ).rows as { id: string }[];
        const validSet = new Set(branchRows.map(r => r.id));
        sanitizedVisible = uniq.filter(id => validSet.has(id));
        if (sanitizedVisible.length === 0) sanitizedVisible = null;
      }
    }
    if (vendorId) {
      const vendorExists = (
        await pool.query('SELECT 1 FROM vendors WHERE id = $1 AND tenant_id = $2', [vendorId, tenantId])
      ).rows[0];
      if (!vendorExists) return res.status(400).json({ error: 'Linked vendor not found' });
    }

    const existing = (
      await pool.query('SELECT id FROM users WHERE LOWER(email) = LOWER($1) AND tenant_id = $2', [email, tenantId])
    ).rows[0];
    if (existing) return res.status(400).json({ error: 'Email already registered' });

    const id = uid('U');
    const finalPerms = permissions
      ? normalizePermissions(permissions, role)
      : ROLE_PRESETS[role || 'Staff'] || ROLE_PRESETS.Staff;
    // A branch login exists to write cash-book entries — /expenses is gated on accounts:full.
    if (branchId) finalPerms.accounts = 'full';
    const permsJson = JSON.stringify(finalPerms);
    const passwordHash = bcrypt.hashSync(password, 12);

    await pool.query(
      `
      INSERT INTO users (id, email, password_hash, name, phone, address, role, company_name, permissions, vendor_id, branch_id, visible_branch_ids, tenant_id)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
    `,
      [
        id,
        email,
        passwordHash,
        name ?? '',
        phone ?? null,
        address ?? null,
        role ?? 'Staff',
        companyName ?? null,
        permsJson,
        role === 'Vendor' ? vendorId : null,
        branchId || null,
        sanitizedVisible,
        tenantId,
      ],
    );

    // Cloud Cap / Electron: Settings → Users create does not go through seats panel.
    // Seed unbound slots from tenant access mode so new admins can claim-device on login.
    const accessMode = (await pool.query(`SELECT client_access_mode FROM tenants WHERE id = $1`, [tenantId]))
      .rows[0] as { client_access_mode: string | null } | undefined;
    const mode = accessMode?.client_access_mode;
    if (mode === 'mobile' || mode === 'both' || mode === 'desktop') {
      if (mode === 'mobile' || mode === 'both') {
        await pool.query(
          `INSERT INTO service_cloud_device_slots (id, tenant_id, user_id, device_kind)
           VALUES ($1,$2,$3,'mobile')`,
          [uid('SCS'), tenantId, id],
        );
      }
      if (mode === 'desktop' || mode === 'both') {
        await pool.query(
          `INSERT INTO service_cloud_device_slots (id, tenant_id, user_id, device_kind)
           VALUES ($1,$2,$3,'desktop')`,
          [uid('SCS'), tenantId, id],
        );
      }
    }

    await logAudit(pool, tenantId, 'CREATE', 'user', id, `role=${role ?? 'Staff'}`, jwtUser.userId, undefined);
    const row = (
      await pool.query(
        'SELECT id, email, name, phone, address, role, company_name, permissions, vendor_id, branch_id, visible_branch_ids FROM users WHERE id = $1 AND tenant_id = $2',
        [id, tenantId],
      )
    ).rows[0] as Record<string, unknown>;
    res.status(201).json({
      id: row.id,
      email: row.email,
      name: row.name,
      phone: row.phone,
      address: row.address,
      role: row.role,
      companyName: row.company_name,
      permissions: normalizePermissions(row.permissions ?? null, row.role as string),
      vendorId: row.vendor_id ?? null,
      branchId: row.branch_id ?? null,
      visibleBranchIds: (row.visible_branch_ids as string[] | null) ?? null,
    });
  } catch (err) {
    return handleApiError(req, res, err);
  }
});

router.get('/api/admin/role-presets', async (_req, res) => {
  res.json({ presets: ROLE_PRESETS, modules: ALL_MODULES });
});

router.put('/api/admin/users/:id', async (req, res) => {
  try {
    const tenantId = req.headers['x-tenant-id'] as string;
    if (!tenantId) return res.status(401).json({ error: 'Tenant ID required' });

    const { id } = req.params;
    const jwtUser = (req as unknown as Record<string, unknown>).user as { userId?: string; role?: string } | undefined;
    if (!jwtUser?.userId) return res.status(401).json({ error: 'Authentication required' });
    const { role, permissions, vendorId, branchId, visibleBranchIds } = req.body;

    const admin = (
      await pool.query('SELECT role FROM users WHERE id = $1 AND tenant_id = $2', [jwtUser.userId, tenantId])
    ).rows[0] as { role: string } | undefined;
    if (!admin || !isAdmin(admin.role)) return res.status(403).json({ error: 'Admin access required' });
    if (id === jwtUser.userId) return res.status(400).json({ error: 'Cannot edit your own permissions' });
    if (role && role.toLowerCase().includes('super'))
      return res.status(400).json({ error: 'Cannot assign Super Admin role' });

    const updates: string[] = [];
    const params: unknown[] = [];
    let paramIndex = 1;

    const existing = (
      await pool.query('SELECT role, vendor_id FROM users WHERE id = $1 AND tenant_id = $2', [id, tenantId])
    ).rows[0] as { role: string; vendor_id: string | null } | undefined;
    if (!existing) return res.status(404).json({ error: 'User not found' });

    const nextRole = role !== undefined ? role : existing.role;
    const nextVendorId = vendorId !== undefined ? vendorId || null : existing.vendor_id;
    if (nextRole === 'Vendor' && !nextVendorId) {
      return res.status(400).json({ error: 'Vendor role requires a linked vendorId' });
    }
    if (nextVendorId) {
      const vendorExists = (
        await pool.query('SELECT 1 FROM vendors WHERE id = $1 AND tenant_id = $2', [nextVendorId, tenantId])
      ).rows[0];
      if (!vendorExists) return res.status(400).json({ error: 'Linked vendor not found' });
    }

    if (role !== undefined) {
      updates.push(`role = $${paramIndex++}`);
      params.push(role);
    }
    if (permissions !== undefined) {
      updates.push(`permissions = $${paramIndex++}`);
      const normalized = normalizePermissions(permissions, role);
      params.push(JSON.stringify(normalized));
    }
    if (vendorId !== undefined) {
      updates.push(`vendor_id = $${paramIndex++}`);
      params.push(vendorId || null);
    }
    if (branchId !== undefined) {
      if (branchId) {
        const branchExists = (
          await pool.query('SELECT 1 FROM branches WHERE id = $1 AND tenant_id = $2', [branchId, tenantId])
        ).rows[0];
        if (!branchExists) return res.status(400).json({ error: 'Branch not found' });
      }
      updates.push(`branch_id = $${paramIndex++}`);
      params.push(branchId || null);
      // When moving to head office, clear cross-branch grant
      if (!branchId) {
        updates.push(`visible_branch_ids = $${paramIndex++}`);
        params.push(null);
      }
    }
    if (visibleBranchIds !== undefined) {
      const effectiveBranch =
        branchId !== undefined ? branchId : ((existing as { branch_id?: string | null })?.branch_id ?? null);
      if (!effectiveBranch) {
        // Head office users have no branch restriction — flag is meaningless
      } else if (!Array.isArray(visibleBranchIds) || visibleBranchIds.length === 0) {
        updates.push(`visible_branch_ids = $${paramIndex++}`);
        params.push(null);
      } else {
        const uniq = [
          ...new Set(
            (visibleBranchIds as unknown[]).filter(
              (v): v is string => typeof v === 'string' && !!v && v !== effectiveBranch,
            ),
          ),
        ];
        if (uniq.length === 0) {
          updates.push(`visible_branch_ids = $${paramIndex++}`);
          params.push(null);
        } else {
          const branchRows = (
            await pool.query('SELECT id FROM branches WHERE tenant_id = $1 AND id = ANY($2)', [tenantId, uniq])
          ).rows as { id: string }[];
          const validSet = new Set(branchRows.map(r => r.id));
          const sanitized = uniq.filter(id => validSet.has(id));
          updates.push(`visible_branch_ids = $${paramIndex++}`);
          params.push(sanitized.length ? sanitized : null);
        }
      }
    }
    if (updates.length === 0) return res.status(400).json({ error: 'No updates provided' });

    params.push(id);
    params.push(tenantId);
    await pool.query(
      `UPDATE users SET ${updates.join(', ')} WHERE id = $${paramIndex++} AND tenant_id = $${paramIndex}`,
      params,
    );
    // Assigning a branch ⇒ this login's job is writing cash-book entries (accounts:full).
    if (branchId) {
      await pool.query(
        `UPDATE users SET permissions = COALESCE(permissions, '{}'::jsonb) || '{"accounts":"full"}'::jsonb
         WHERE id = $1 AND tenant_id = $2`,
        [id, tenantId],
      );
    }
    // Drop stale JWT role/permissions cache immediately on demotion / permission edits
    invalidateAuthCache(id, tenantId);
    const changes = [role !== undefined ? `role→${role}` : '', permissions !== undefined ? 'permissions changed' : '']
      .filter(Boolean)
      .join(', ');
    await logAudit(pool, tenantId, 'UPDATE', 'user', id, changes, jwtUser.userId, undefined);

    const row = (
      await pool.query(
        'SELECT id, email, name, phone, address, role, company_name, permissions, vendor_id, branch_id FROM users WHERE id = $1 AND tenant_id = $2',
        [id, tenantId],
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
      permissions: normalizePermissions(row.permissions ?? null, row.role as string),
      vendorId: row.vendor_id ?? null,
      branchId: row.branch_id ?? null,
    });
  } catch (err) {
    return handleApiError(req, res, err);
  }
});

/** Admin anonymizes a user (keeps FK integrity on sales/audit). */
router.delete('/api/admin/users/:id', async (req, res) => {
  try {
    const tenantId = req.headers['x-tenant-id'] as string;
    if (!tenantId) return res.status(401).json({ error: 'Tenant ID required' });

    const { id } = req.params;
    const jwtUser = (req as unknown as Record<string, unknown>).user as
      { userId?: string; role?: string; name?: string } | undefined;
    if (!jwtUser?.userId) return res.status(401).json({ error: 'Authentication required' });
    if (id === jwtUser.userId)
      return res.status(400).json({ error: 'Use account settings to delete your own account' });

    const admin = (
      await pool.query('SELECT role FROM users WHERE id = $1 AND tenant_id = $2', [jwtUser.userId, tenantId])
    ).rows[0] as { role: string } | undefined;
    if (!admin || !isAdmin(admin.role)) return res.status(403).json({ error: 'Admin access required' });

    const target = (await pool.query('SELECT id, role FROM users WHERE id = $1 AND tenant_id = $2', [id, tenantId]))
      .rows[0] as { id: string; role: string } | undefined;
    if (!target) return res.status(404).json({ error: 'User not found' });

    if (target.role === 'Admin' || target.role === 'Super Admin') {
      const admins = (
        await pool.query(
          `SELECT COUNT(*)::int AS c FROM users
           WHERE tenant_id = $1 AND role IN ('Admin', 'Super Admin') AND id <> $2 AND ${ACTIVE_USER_SQL}`,
          [tenantId, id],
        )
      ).rows[0] as { c: number };
      if (admins.c < 1) {
        return res.status(400).json({ error: 'Cannot delete the last admin' });
      }
    }

    const anonEmail = `deleted-${id.toLowerCase()}@invalid.local`;
    await pool.query(
      `UPDATE users SET
         email = $1,
         name = 'Deleted User',
         phone = NULL,
         address = NULL,
         gst_number = NULL,
         password_hash = $2,
         password_changed_at = NOW(),
         vendor_id = NULL
       WHERE id = $3 AND tenant_id = $4`,
      [anonEmail, bcrypt.hashSync(crypto.randomBytes(32).toString('hex'), 12), id, tenantId],
    );
    await clearUserSession(id, tenantId);
    await logAudit(pool, tenantId, 'DELETE', 'user', id, 'Admin anonymized user', jwtUser.userId, jwtUser.name);
    res.json({ ok: true, message: 'User deleted' });
  } catch (err) {
    return handleApiError(req, res, err);
  }
});

export default router;
