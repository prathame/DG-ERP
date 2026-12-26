import { Router } from 'express';
import { blockVendors, requireAdmin, AuthRequest } from '../middleware/auth';
import { pool, setTenantContext } from '../pg-db';
import { handleApiError } from '../utils/http-error';
import { uid, logAudit } from '../utils/helpers';

const router = Router();

/** Branches of the tenant. All authed users can list (staff need their branch name);
 *  create/update/delete are admin-only. */
router.get('/api/branches', async (req: AuthRequest, res) => {
  try {
    const tenantId = req.headers['x-tenant-id'] as string;
    if (!tenantId) return res.status(401).json({ error: 'Tenant ID required' });
    const { rows } = await pool.query('SELECT id, name, created_at FROM branches WHERE tenant_id = $1 ORDER BY name', [
      tenantId,
    ]);
    res.json(rows.map(r => ({ id: r.id, name: r.name, createdAt: r.created_at })));
  } catch (err) {
    return handleApiError(req, res, err);
  }
});

router.post('/api/branches', blockVendors, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const tenantId = req.headers['x-tenant-id'] as string;
    if (!tenantId) return res.status(401).json({ error: 'Tenant ID required' });
    const { name } = req.body;
    if (!name?.trim()) return res.status(400).json({ error: 'Branch name is required' });
    const id = uid('BR');
    await pool.query('INSERT INTO branches (id, tenant_id, name) VALUES ($1, $2, $3)', [id, tenantId, name.trim()]);
    await logAudit(pool, tenantId, 'CREATE', 'branch', id, `Branch created: ${name.trim()}`);
    res.status(201).json({ id, name: name.trim() });
  } catch (err) {
    return handleApiError(req, res, err);
  }
});

router.put('/api/branches/:id', blockVendors, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const tenantId = req.headers['x-tenant-id'] as string;
    if (!tenantId) return res.status(401).json({ error: 'Tenant ID required' });
    const { id } = req.params;
    const { name } = req.body;
    if (!name?.trim()) return res.status(400).json({ error: 'Branch name is required' });
    const client = await pool.connect();
    let rowCount: number;
    try {
      await setTenantContext(client, tenantId);
      rowCount = (
        await client.query('UPDATE branches SET name = $1 WHERE id = $2 AND tenant_id = $3', [
          name.trim(),
          id,
          tenantId,
        ])
      ).rowCount as number;
    } finally {
      client.release();
    }
    if (!rowCount) return res.status(404).json({ error: 'Branch not found' });
    await logAudit(pool, tenantId, 'UPDATE', 'branch', id, `Branch renamed: ${name.trim()}`);
    res.json({ id, name: name.trim() });
  } catch (err) {
    return handleApiError(req, res, err);
  }
});

router.delete('/api/branches/:id', blockVendors, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const tenantId = req.headers['x-tenant-id'] as string;
    if (!tenantId) return res.status(401).json({ error: 'Tenant ID required' });
    const { id } = req.params;
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await setTenantContext(client, tenantId);
      const inUse = (
        await client.query('SELECT 1 FROM expenses WHERE branch_id = $1 AND tenant_id = $2 LIMIT 1', [id, tenantId])
      ).rows[0];
      if (inUse) {
        await client.query('ROLLBACK');
        return res
          .status(400)
          .json({ error: 'Branch has entries. Delete or reassign them before removing the branch.' });
      }
      // Detach any users before removing (FK is RESTRICT on expenses only, users has no FK)
      await client.query('UPDATE users SET branch_id = NULL WHERE branch_id = $1 AND tenant_id = $2', [id, tenantId]);
      const { rowCount } = await client.query('DELETE FROM branches WHERE id = $1 AND tenant_id = $2', [id, tenantId]);
      if (!rowCount) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'Branch not found' });
      }
      await client.query('COMMIT');
      await logAudit(pool, tenantId, 'DELETE', 'branch', id, 'Branch deleted');
      res.json({ ok: true });
    } catch (err) {
      try {
        await client.query('ROLLBACK');
      } catch {
        /* ignore */
      }
      throw err;
    } finally {
      client.release();
    }
  } catch (err) {
    return handleApiError(req, res, err);
  }
});

export default router;
