import { Router } from 'express';
import { blockVendors, AuthRequest } from '../middleware/auth';
import { pool, setTenantContext } from '../pg-db';
import { uid, logAudit } from '../utils/helpers';
import { handleApiError } from '../utils/http-error';
import { parsePagination } from '../utils/pagination';
import { postExpenseToBooks } from '../services/opsToBooks';
import { withBooks } from '../utils/booksStrict';
import { assertBooksDatesUnlocked } from '../services/bookPeriodLock';
import { deleteBookVoucher, BookVoucherNotFoundError, BookVoucherValidationError } from '../services/bookVouchers';
import {
  BOOKS_EXPENSE_SQL,
  booksDeskHasData,
  EXCLUDE_STAFF_PAYROLL_EXPENSE_CATEGORY_SQL,
  isStaffPayrollExpenseCategory,
} from '../services/booksExpenses';

const router = Router();

/**
 * Cash-book branch scoping: a user with users.branch_id is locked to that branch —
 * the API forces it on every read/write. NULL branch_id = head office, sees all
 * branches (can still filter with ?branchId=). This is the single choke point for
 * cross-branch isolation on expenses; routes must call it before using branchId.
 * Also carries the tenant business_type — cashbook tenants are write-locked to
 * branch users (head office is view-only).
 */
type UserScope = { branchId: string | null; businessType: string; visibleBranchIds: string[] | null };

async function resolveUserScope(req: AuthRequest, tenantId: string): Promise<UserScope> {
  const userId = req.user?.userId;
  if (!userId) return { branchId: null, businessType: 'manufacturer', visibleBranchIds: null };
  const row = (
    await pool.query(
      `SELECT u.branch_id, u.visible_branch_ids, COALESCE(t.business_type, 'manufacturer') AS business_type
       FROM users u JOIN tenants t ON u.tenant_id = t.id
       WHERE u.id = $1 AND u.tenant_id = $2`,
      [userId, tenantId],
    )
  ).rows[0] as { branch_id: string | null; visible_branch_ids: string[] | null; business_type: string } | undefined;
  const vids = row?.visible_branch_ids as string[] | null;
  return {
    branchId: row?.branch_id ?? null,
    businessType: row?.business_type || 'manufacturer',
    visibleBranchIds: vids?.length ? vids : null,
  };
}

function visibleBranchSet(scope: UserScope): string[] | null {
  if (!scope.branchId) return null; // head office: unrestricted
  if (!scope.visibleBranchIds?.length) return [scope.branchId]; // own branch only
  const set = new Set([scope.branchId, ...scope.visibleBranchIds]);
  return [...set];
}

function buildBranchFilter(
  scope: UserScope,
  queryBranchId: string | null | undefined,
): { filter: string[] | null; error?: string } {
  const visible = visibleBranchSet(scope);
  if (visible === null) return { filter: queryBranchId ? [queryBranchId] : null }; // head office
  if (queryBranchId) {
    if (!visible.includes(queryBranchId)) return { filter: null, error: 'Branch not accessible' };
    return { filter: [queryBranchId] };
  }
  return { filter: visible };
}

type ExpenseRowOut = {
  id: string;
  category: string;
  description: string | null;
  amount: number;
  expenseDate: string | Date;
  paymentMethod: string;
  referenceNumber: string | null;
  notes: string | null;
  source: 'ops' | 'books';
  booksVoucherId: string | null;
};

function mapBooksExpense(r: Record<string, unknown>): ExpenseRowOut {
  const ext = String(r.external_ref || '');
  const opsId = ext.startsWith('ops:ex:') ? ext.slice('ops:ex:'.length) : null;
  return {
    id: opsId || String(r.voucher_id),
    category: String(r.category || 'Expense'),
    description: (r.narration as string) || null,
    amount: Number(r.amount) || 0,
    expenseDate: r.voucher_date as string | Date,
    paymentMethod: String(r.payment_method || 'Cash'),
    referenceNumber: (r.voucher_number as string) || null,
    notes: opsId ? null : ext.startsWith('miracle:') ? 'Imported from Miracle' : null,
    source: 'books',
    booksVoucherId: String(r.voucher_id),
  };
}

router.get('/api/expenses', async (req, res) => {
  try {
    const tenantId = req.headers['x-tenant-id'] as string;
    if (!tenantId) return res.status(401).json({ error: 'Tenant ID required' });
    const { category, from, to } = req.query;
    const userScope = await resolveUserScope(req as AuthRequest, tenantId);
    const queryBranchId = typeof req.query.branchId === 'string' && req.query.branchId ? req.query.branchId : null;
    const branchFilterResult = buildBranchFilter(userScope, queryBranchId);
    if (branchFilterResult.error) return res.status(403).json({ error: branchFilterResult.error });
    const branchFilter = branchFilterResult.filter; // null = all, string[] = allowed set

    // CSV export — direct ops query, no pagination
    if (req.query.format === 'csv') {
      let sql =
        'SELECT expense_date, category, description, amount, payment_method, reference_number, notes FROM expenses WHERE tenant_id = $1';
      const params: unknown[] = [tenantId];
      let idx = 2;
      if (typeof category === 'string' && category) {
        sql += ` AND category = $${idx++}`;
        params.push(category);
      }
      if (typeof from === 'string' && from) {
        sql += ` AND expense_date >= $${idx++}`;
        params.push(from);
      }
      if (typeof to === 'string' && to) {
        sql += ` AND expense_date <= $${idx++}`;
        params.push(to);
      }
      if (branchFilter) {
        sql += ` AND branch_id = ANY($${idx++})`;
        params.push(branchFilter);
      }
      sql += ' ORDER BY expense_date DESC';
      const { rows } = await pool.query(sql, params);
      const csvStr = [
        'Date,Category,Description,Amount,Method,Reference,Notes',
        ...rows.map((r: Record<string, unknown>) =>
          [
            r.expense_date,
            r.category,
            r.description,
            Number(r.amount).toFixed(2),
            r.payment_method,
            r.reference_number || '',
            r.notes || '',
          ]
            .map(v => `"${String(v ?? '').replace(/"/g, '""')}"`)
            .join(','),
        ),
      ].join('\r\n');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="expenses-${from || 'all'}.csv"`);
      return res.send('﻿' + csvStr);
    }

    const { page, limit, offset } = parsePagination(req.query as Record<string, unknown>);
    // Cash Book tenants never read from the Books desk — its CTE has no branch filter,
    // so a branch user would see other branches' entries. Ops path is branch-scoped.
    const useBooks = userScope.businessType !== 'cashbook' && (await booksDeskHasData(pool, tenantId));

    if (useBooks) {
      const cteParams: unknown[] = [tenantId];
      let cteIdx = 2;
      let cteWhere = '';
      if (typeof category === 'string' && category) {
        cteWhere += ` AND category = $${cteIdx++}`;
        cteParams.push(category);
      }
      if (typeof from === 'string' && from) {
        cteWhere += ` AND voucher_date >= $${cteIdx++}`;
        cteParams.push(from);
      }
      if (typeof to === 'string' && to) {
        cteWhere += ` AND voucher_date <= $${cteIdx++}`;
        cteParams.push(to);
      }

      const countRow = (
        await pool.query(
          `WITH books_exp AS (${BOOKS_EXPENSE_SQL}) SELECT COUNT(*)::int AS c FROM books_exp WHERE 1=1 ${cteWhere}`,
          cteParams,
        )
      ).rows[0] as { c: number };

      const listLimit = offset === 0 ? Math.max(limit, 500) : limit;
      const { rows } = await pool.query(
        `WITH books_exp AS (${BOOKS_EXPENSE_SQL})
         SELECT * FROM books_exp WHERE 1=1 ${cteWhere}
         ORDER BY voucher_date DESC
         LIMIT $${cteIdx++} OFFSET $${cteIdx}`,
        [...cteParams, listLimit, offset],
      );

      // Ops expenses that never dual-wrote to Books (rare). Exclude payroll sync rows —
      // those live under Staff → Staff Salary (Books salary vouchers are already filtered out).
      const orphanOps = (
        await pool.query(
          `SELECT e.* FROM expenses e
           WHERE e.tenant_id = $1
             AND NOT EXISTS (
               SELECT 1 FROM book_vouchers v
               WHERE v.tenant_id = e.tenant_id AND v.external_ref = 'ops:ex:' || e.id
             )
           ORDER BY e.expense_date DESC
           LIMIT 200`,
          [tenantId],
        )
      ).rows as Record<string, unknown>[];

      const booksMapped = rows.map((r: Record<string, unknown>) => mapBooksExpense(r));
      const orphanMapped: ExpenseRowOut[] = orphanOps
        .filter(r => !isStaffPayrollExpenseCategory(String(r.category || '')))
        .map(r => ({
          id: String(r.id),
          category: String(r.category),
          description: (r.description as string) || null,
          amount: Number(r.amount),
          expenseDate: r.expense_date as string | Date,
          paymentMethod: String(r.payment_method || 'Cash'),
          referenceNumber: (r.reference_number as string) || null,
          notes: (r.notes as string) || null,
          source: 'ops' as const,
          booksVoucherId: null,
        }));

      const seen = new Set(booksMapped.map(b => b.id));
      const merged = [...booksMapped, ...orphanMapped.filter(o => !seen.has(o.id))];
      const out = merged;

      res.setHeader('X-Total-Count', String(Number(countRow?.c || 0) + orphanMapped.length));
      res.setHeader('X-Page', String(page));
      res.setHeader('X-Limit', String(listLimit));
      res.setHeader('X-Expenses-Source', 'books');
      return res.json(out);
    }

    let where = 'WHERE e.tenant_id = $1';
    const params: unknown[] = [tenantId];
    let idx = 2;
    if (typeof category === 'string' && category) {
      where += ` AND e.category = $${idx++}`;
      params.push(category);
    }
    if (typeof from === 'string' && from) {
      where += ` AND e.expense_date >= $${idx++}`;
      params.push(from);
    }
    if (typeof to === 'string' && to) {
      where += ` AND e.expense_date <= $${idx++}`;
      params.push(to);
    }
    if (branchFilter) {
      where += ` AND e.branch_id = ANY($${idx++})`;
      params.push(branchFilter);
    }
    // Staff payroll rows are mirrored into expenses for audit; list them only under Staff.
    where += ` ${EXCLUDE_STAFF_PAYROLL_EXPENSE_CATEGORY_SQL}`;
    const total = Number((await pool.query(`SELECT COUNT(*)::int AS c FROM expenses e ${where}`, params)).rows[0].c);
    const { rows } = await pool.query(
      `SELECT e.*, u.name AS created_by_name FROM expenses e
       LEFT JOIN users u ON u.id = e.created_by AND u.tenant_id = e.tenant_id
       ${where} ORDER BY e.expense_date DESC LIMIT $${idx++} OFFSET $${idx}`,
      [...params, limit, offset],
    );
    res.setHeader('X-Total-Count', String(total));
    res.setHeader('X-Page', String(page));
    res.setHeader('X-Limit', String(limit));
    res.setHeader('X-Expenses-Source', 'ops');
    res.json(
      rows.map((r: Record<string, unknown>) => ({
        id: r.id,
        category: r.category,
        description: r.description,
        amount: Number(r.amount),
        expenseDate: r.expense_date,
        paymentMethod: r.payment_method,
        referenceNumber: r.reference_number,
        notes: r.notes,
        direction: (r.direction as string) || 'out',
        branchId: (r.branch_id as string) || null,
        createdBy: (r.created_by as string) || null,
        createdByName: (r.created_by_name as string) || null,
        source: 'ops' as const,
        booksVoucherId: null,
      })),
    );
  } catch (err) {
    return handleApiError(req, res, err);
  }
});

router.get('/api/expenses/summary', async (req, res) => {
  try {
    const tenantId = req.headers['x-tenant-id'] as string;
    if (!tenantId) return res.status(401).json({ error: 'Tenant ID required' });
    const year = parseInt(String(req.query.year), 10) || new Date().getFullYear();
    const useBooks = await booksDeskHasData(pool, tenantId);

    if (useBooks) {
      const byCategory = (
        await pool.query(
          `WITH books_exp AS (${BOOKS_EXPENSE_SQL})
           SELECT category, SUM(amount) AS total, COUNT(*)::int AS count
           FROM books_exp
           WHERE EXTRACT(YEAR FROM voucher_date) = $2
           GROUP BY category
           ORDER BY total DESC`,
          [tenantId, year],
        )
      ).rows as { category: string; total: number; count: number }[];
      const byMonth = (
        await pool.query(
          `WITH books_exp AS (${BOOKS_EXPENSE_SQL})
           SELECT to_char(voucher_date, 'YYYY-MM') AS month, SUM(amount) AS total
           FROM books_exp
           WHERE EXTRACT(YEAR FROM voucher_date) = $2
           GROUP BY to_char(voucher_date, 'YYYY-MM')
           ORDER BY month`,
          [tenantId, year],
        )
      ).rows as { month: string; total: number }[];
      const grand = byCategory.reduce((s, r) => s + Number(r.total), 0);
      return res.json({
        year,
        grandTotal: grand,
        byCategory: byCategory.map(r => ({ category: r.category, total: Number(r.total), count: Number(r.count) })),
        byMonth: byMonth.map(r => ({ month: r.month, total: Number(r.total) })),
        source: 'books',
      });
    }

    const byCategory = (
      await pool.query(
        `SELECT category, SUM(amount) as total, COUNT(*) as count FROM expenses
         WHERE tenant_id = $1 AND EXTRACT(YEAR FROM expense_date) = $2
           ${EXCLUDE_STAFF_PAYROLL_EXPENSE_CATEGORY_SQL}
         GROUP BY category ORDER BY total DESC`,
        [tenantId, year],
      )
    ).rows as { category: string; total: number; count: number }[];
    const byMonth = (
      await pool.query(
        `SELECT to_char(expense_date, 'YYYY-MM') as month, SUM(amount) as total FROM expenses
         WHERE tenant_id = $1 AND EXTRACT(YEAR FROM expense_date) = $2
           ${EXCLUDE_STAFF_PAYROLL_EXPENSE_CATEGORY_SQL}
         GROUP BY to_char(expense_date, 'YYYY-MM') ORDER BY month`,
        [tenantId, year],
      )
    ).rows as { month: string; total: number }[];
    const grand = byCategory.reduce((s, r) => s + Number(r.total), 0);
    res.json({
      year,
      grandTotal: grand,
      byCategory: byCategory.map(r => ({ category: r.category, total: Number(r.total), count: Number(r.count) })),
      byMonth: byMonth.map(r => ({ month: r.month, total: Number(r.total) })),
      source: 'ops',
    });
  } catch (err) {
    return handleApiError(req, res, err);
  }
});

/** Cash Book: in/out totals for a date range, split by branch (head office only). */
router.get('/api/expenses/cash-summary', async (req, res) => {
  try {
    const tenantId = req.headers['x-tenant-id'] as string;
    if (!tenantId) return res.status(401).json({ error: 'Tenant ID required' });
    const userScope = await resolveUserScope(req as AuthRequest, tenantId);
    const queryBranchId = typeof req.query.branchId === 'string' && req.query.branchId ? req.query.branchId : null;
    const bf = buildBranchFilter(userScope, queryBranchId);
    if (bf.error) return res.status(403).json({ error: bf.error });
    const branchFilter = bf.filter;
    const today = new Date().toISOString().slice(0, 10);
    const from = (typeof req.query.from === 'string' && req.query.from) || today;
    const to = (typeof req.query.to === 'string' && req.query.to) || today;

    const params: unknown[] = [tenantId, from, to];
    let where = 'WHERE tenant_id = $1 AND expense_date >= $2 AND expense_date <= $3';
    if (branchFilter) {
      where += ` AND branch_id = ANY($4)`;
      params.push(branchFilter);
    }
    const rows = (
      await pool.query(
        `SELECT branch_id,
                COALESCE(SUM(CASE WHEN direction = 'in' THEN amount ELSE 0 END), 0) AS money_in,
                COALESCE(SUM(CASE WHEN direction <> 'in' THEN amount ELSE 0 END), 0) AS money_out
         FROM expenses ${where} GROUP BY branch_id`,
        params,
      )
    ).rows as { branch_id: string | null; money_in: string; money_out: string }[];
    res.json({
      from,
      to,
      moneyIn: rows.reduce((s, r) => s + Number(r.money_in), 0),
      moneyOut: rows.reduce((s, r) => s + Number(r.money_out), 0),
      byBranch: rows.map(r => ({
        branchId: r.branch_id,
        moneyIn: Number(r.money_in),
        moneyOut: Number(r.money_out),
      })),
    });
  } catch (err) {
    return handleApiError(req, res, err);
  }
});

/** Home: cash-flow hero + quick-entry context for a single day (defaults to today). */
router.get('/api/expenses/home-summary', async (req, res) => {
  try {
    const tenantId = req.headers['x-tenant-id'] as string;
    if (!tenantId) return res.status(401).json({ error: 'Tenant ID required' });
    const userScope = await resolveUserScope(req as AuthRequest, tenantId);
    const queryBranchId = typeof req.query.branchId === 'string' && req.query.branchId ? req.query.branchId : null;
    const bf = buildBranchFilter(userScope, queryBranchId);
    if (bf.error) return res.status(403).json({ error: bf.error });
    const branchFilter = bf.filter;
    const today = (typeof req.query.date === 'string' && req.query.date) || new Date().toISOString().slice(0, 10);

    // Opening balance = cumulative net before today (branch-scoped)
    const openingParams: unknown[] = [tenantId, today];
    let openingWhere = 'WHERE tenant_id = $1 AND expense_date < $2';
    if (branchFilter) {
      openingWhere += ' AND branch_id = ANY($3)';
      openingParams.push(branchFilter);
    }
    const openingRow = (
      await pool.query(
        `SELECT COALESCE(SUM(CASE WHEN direction = 'in' THEN amount ELSE -amount END), 0) AS opening
         FROM expenses ${openingWhere}`,
        openingParams,
      )
    ).rows[0] as { opening: string };

    // Today's totals + counts
    const todayParams: unknown[] = [tenantId, today];
    let todayWhere = 'WHERE tenant_id = $1 AND expense_date = $2';
    if (branchFilter) {
      todayWhere += ' AND branch_id = ANY($3)';
      todayParams.push(branchFilter);
    }
    const todayRow = (
      await pool.query(
        `SELECT
           COALESCE(SUM(CASE WHEN direction = 'in' THEN amount ELSE 0 END), 0) AS money_in,
           COALESCE(SUM(CASE WHEN direction <> 'in' THEN amount ELSE 0 END), 0) AS money_out,
           COUNT(*)::int AS total_count,
           COUNT(*) FILTER (WHERE direction = 'in')::int AS in_count,
           COUNT(*) FILTER (WHERE direction <> 'in')::int AS out_count
         FROM expenses ${todayWhere}`,
        todayParams,
      )
    ).rows[0] as { money_in: string; money_out: string; total_count: number; in_count: number; out_count: number };

    // Hourly sparkline: group by hour of created_at (fallback to 0 if no timestamp)
    const hourlyRows = (
      await pool.query(
        `SELECT EXTRACT(HOUR FROM COALESCE(created_at, expense_date::timestamp))::int AS hr,
                SUM(CASE WHEN direction = 'in' THEN amount ELSE -amount END) AS net
         FROM expenses ${todayWhere}
         GROUP BY hr ORDER BY hr`,
        todayParams,
      )
    ).rows as { hr: number; net: string }[];

    // Recent transactions (latest 5 today)
    let recentBranch = '';
    if (branchFilter) {
      recentBranch = ' AND e.branch_id = $3';
    }
    const recentRows = (
      await pool.query(
        `SELECT e.id, e.category, e.description, e.amount, e.direction, e.payment_method,
                e.reference_number, e.branch_id, e.expense_date, e.created_at,
                b.name AS branch_name
         FROM expenses e
         LEFT JOIN branches b ON b.id = e.branch_id AND b.tenant_id = e.tenant_id
         ${todayWhere.replace('WHERE', 'WHERE e.')}
         ORDER BY e.created_at DESC NULLS LAST, e.expense_date DESC
         LIMIT 5`,
        todayParams,
      )
    ).rows as Record<string, unknown>[];

    // Build cumulative hourly points for sparkline
    const hourMap = new Map<number, number>();
    for (const r of hourlyRows) hourMap.set(Number(r.hr), Number(r.net));
    let cumulative = 0;
    const sparkline: { hour: number; cumulative: number }[] = [];
    for (let h = 0; h < 24; h++) {
      if (hourMap.has(h)) cumulative += hourMap.get(h)!;
      sparkline.push({ hour: h, cumulative });
    }
    // Only include hours that had activity (or compress to active hours for cleaner chart)
    const activeSparkline = hourlyRows.length
      ? hourlyRows
          .map(r => {
            cumulative = 0;
            return r;
          })
          .reduce(
            (acc, _, idx) => {
              if (idx === 0) acc.cum = 0;
              acc.cum += Number(hourlyRows[idx].net);
              acc.points.push({ hour: Number(hourlyRows[idx].hr), cumulative: acc.cum });
              return acc;
            },
            { cum: 0, points: [] as { hour: number; cumulative: number }[] },
          ).points
      : [];

    const opening = Number(openingRow.opening) || 0;
    const moneyIn = Number(todayRow.money_in) || 0;
    const moneyOut = Number(todayRow.money_out) || 0;
    const netMovement = moneyIn - moneyOut;
    const closing = opening + netMovement;

    res.json({
      date: today,
      branchId: branchFilter,
      opening,
      closing,
      netMovement,
      moneyIn,
      moneyOut,
      inCount: Number(todayRow.in_count) || 0,
      outCount: Number(todayRow.out_count) || 0,
      totalCount: Number(todayRow.total_count) || 0,
      sparkline: activeSparkline.length ? activeSparkline : sparkline.filter(p => p.cumulative !== 0),
      recent: recentRows.map(r => ({
        id: String(r.id),
        category: String(r.category || ''),
        description: r.description ? String(r.description) : null,
        amount: Number(r.amount) || 0,
        direction: String(r.direction || 'out') as 'in' | 'out',
        paymentMethod: String(r.payment_method || 'Cash'),
        referenceNumber: r.reference_number ? String(r.reference_number) : null,
        branchId: r.branch_id ? String(r.branch_id) : null,
        branchName: r.branch_name ? String(r.branch_name) : null,
        expenseDate: String(r.expense_date),
        createdAt: r.created_at ? String(r.created_at) : null,
      })),
    });
  } catch (err) {
    return handleApiError(req, res, err);
  }
});

router.post('/api/expenses', blockVendors, async (req: AuthRequest, res) => {
  try {
    const tenantId = req.headers['x-tenant-id'] as string;
    if (!tenantId) return res.status(401).json({ error: 'Tenant ID required' });
    const { category, description, amount, expenseDate, paymentMethod, referenceNumber, notes } = req.body;
    if (!category?.trim()) return res.status(400).json({ error: 'Category is required' });
    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0)
      return res.status(400).json({ error: 'Amount must be greater than 0' });
    if (parsedAmount > 100_000_000) return res.status(400).json({ error: 'Amount exceeds maximum limit' });
    const direction = req.body.direction === 'in' ? 'in' : 'out';
    // Branch: forced to the login's branch for branch staff; head office may pass one.
    const userScope = await resolveUserScope(req, tenantId);
    // Cash Book tenants: only branch users write; head office is view-only.
    if (userScope.businessType === 'cashbook' && !userScope.branchId) {
      return res.status(403).json({ error: 'Only branch users can add cash book entries' });
    }
    const branchId =
      userScope.branchId ?? (typeof req.body.branchId === 'string' && req.body.branchId ? req.body.branchId : null);
    if (branchId) {
      const branchExists = (
        await pool.query('SELECT 1 FROM branches WHERE id = $1 AND tenant_id = $2', [branchId, tenantId])
      ).rows[0];
      if (!branchExists) return res.status(400).json({ error: 'Branch not found' });
    }
    const id = uid('EXP');
    const date = expenseDate || new Date().toISOString().slice(0, 10);
    await assertBooksDatesUnlocked(pool, tenantId, [date]);
    let booksVoucherId: string | null = null;
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      await setTenantContext(client, tenantId);
      await client.query(
        'INSERT INTO expenses (id, tenant_id, category, description, amount, expense_date, payment_method, reference_number, notes, branch_id, direction, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)',
        [
          id,
          tenantId,
          category.trim(),
          description || null,
          parsedAmount,
          date,
          paymentMethod || 'Cash',
          referenceNumber || null,
          notes || null,
          branchId,
          direction,
          req.user?.userId ?? null,
        ],
      );
      if (userScope.businessType !== 'cashbook') {
        await withBooks(async () => {
          booksVoucherId = await postExpenseToBooks(client, tenantId, {
            id,
            amount: parsedAmount,
            expenseDate: date,
            category: category.trim(),
            description: description || notes || null,
            paymentMethod: paymentMethod || 'Cash',
          });
        }, 'expense-create');
      }
      await client.query('COMMIT');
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
    await logAudit(
      pool,
      tenantId,
      'Expense Recorded',
      'expense',
      id,
      `${category}: ₹${parsedAmount.toLocaleString('en-IN')}`,
    );
    res.status(201).json({
      id,
      category: category.trim(),
      description,
      amount: parsedAmount,
      expenseDate: date,
      paymentMethod: paymentMethod || 'Cash',
      referenceNumber,
      notes,
      direction,
      branchId,
      createdBy: req.user?.userId ?? null,
      source: booksVoucherId ? 'books' : 'ops',
      booksVoucherId,
    });
  } catch (err) {
    return handleApiError(req, res, err);
  }
});

router.delete('/api/expenses/:id', blockVendors, async (req: AuthRequest, res) => {
  try {
    const tenantId = req.headers['x-tenant-id'] as string;
    if (!tenantId) return res.status(401).json({ error: 'Tenant ID required' });
    const { id } = req.params;

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      await setTenantContext(client, tenantId);

      // Ops row (id = EXP…) and/or Books voucher (id = BV… or linked via ops:ex:)
      const ops = (
        await client.query(`SELECT id, expense_date, branch_id FROM expenses WHERE id = $1 AND tenant_id = $2`, [
          id,
          tenantId,
        ])
      ).rows[0] as { id: string; expense_date: string; branch_id: string | null } | undefined;
      if (ops) await assertBooksDatesUnlocked(client, tenantId, [ops.expense_date]);

      // Branch staff (non-admin) may delete only entries of their own branch.
      const userRole = req.user?.role as string | undefined;
      const isAdminUser = !!userRole && ['Admin', 'Super Admin', 'super_admin', 'owner'].includes(userRole);
      // Cash Book tenants: branch users manage their own entries; head office is view-only —
      // even admins go through the branch-scoped path below.
      const cashbookTenant = (await resolveUserScope(req, tenantId)).businessType === 'cashbook';
      if (!isAdminUser || cashbookTenant) {
        const userScope = await resolveUserScope(req, tenantId);
        if (!userScope.branchId) {
          await client.query('ROLLBACK');
          return res.status(403).json({ error: 'Admin access required' });
        }
        if (!ops || ops.branch_id !== userScope.branchId) {
          await client.query('ROLLBACK');
          return res.status(404).json({ error: 'Expense not found' });
        }
        // Branch-scoped deletes stay in ops only — never touch Books vouchers
        await client.query(`DELETE FROM expenses WHERE id = $1 AND tenant_id = $2`, [ops.id, tenantId]);
        await client.query('COMMIT');
        await logAudit(pool, tenantId, 'Expense Deleted', 'expense', id, `branch:${ops.branch_id}`);
        return res.json({ ok: true });
      }

      let voucherId: string | null = null;
      const byId = (await client.query(`SELECT id FROM book_vouchers WHERE id = $1 AND tenant_id = $2`, [id, tenantId]))
        .rows[0] as { id: string } | undefined;
      if (byId) voucherId = byId.id;
      if (!voucherId) {
        const byExt = (
          await client.query(`SELECT id FROM book_vouchers WHERE tenant_id = $1 AND external_ref = $2`, [
            tenantId,
            `ops:ex:${id}`,
          ])
        ).rows[0] as { id: string } | undefined;
        if (byExt) voucherId = byExt.id;
      }

      if (!ops && !voucherId) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'Expense not found' });
      }

      if (voucherId) {
        await deleteBookVoucher(client, tenantId, voucherId);
      }
      if (ops) {
        await client.query(`DELETE FROM expenses WHERE id = $1 AND tenant_id = $2`, [ops.id, tenantId]);
      } else if (voucherId) {
        // Books-only (Miracle): clear any ops twin that pointed at this voucher
        await client.query(`DELETE FROM expenses WHERE tenant_id = $1 AND id = $2`, [tenantId, id]);
      }

      await client.query('COMMIT');
      await logAudit(pool, tenantId, 'Expense Deleted', 'expense', id, voucherId ? `books:${voucherId}` : 'ops');
      res.json({ ok: true });
    } catch (err) {
      try {
        await client.query('ROLLBACK');
      } catch {
        /* ignore */
      }
      if (err instanceof BookVoucherNotFoundError || err instanceof BookVoucherValidationError) {
        return res.status(err.status).json({ error: err.message });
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
