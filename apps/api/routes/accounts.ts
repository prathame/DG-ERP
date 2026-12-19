import { Router } from 'express';
import { blockVendors, requireAdmin, AuthRequest } from '../middleware/auth';
import { pool } from '../pg-db';
import {
  uid,
  DISTRIBUTION_BILL_UNIT_SQL,
  DISTRIBUTION_TAXABLE_SQL,
  DISTRIBUTION_TAX_SQL,
  PURCHASE_TAXABLE_SQL,
  PURCHASE_TAX_SQL,
  PURCHASE_RCM_TAX_SQL,
  PURCHASE_RCM_TAXABLE_SQL,
  applyRcmToGstr3b,
  INVOICE_IS_GST_SQL,
  INVOICE_TAXABLE_GST_SQL,
  INVOICE_TAX_GST_SQL,
  logAudit,
  splitGst,
} from '../utils/helpers';
import { handleApiError } from '../utils/http-error';
import { DEFAULT_BILL_UNIT, normalizeLineUnit, parseBillQty } from '../../../shared/billUnits';
import { round2 } from '../../../shared/gstRound';
import { reconcileGstr2b } from '../services/gstr2bReconcile';
import {
  extractGstr2bRtnprd,
  isGstr2bImsAction,
  listGstr2bImsActions,
  loadGstr2bImsActionMap,
  mergeImsActionsIntoRows,
  upsertGstr2bImsAction,
} from '../services/gstr2bIms';
import { sumTenantExpenses, tenantExpensesByMonth } from '../services/booksExpenses';

const router = Router();

// Tenant ledgers/registers are staff-only — Vendors must not see full-tenant accounts
router.use(blockVendors);

router.get('/api/accounts/ledger', async (req, res) => {
  try {
    const tenantId = req.headers['x-tenant-id'] as string;
    if (!tenantId) return res.status(401).json({ error: 'Tenant ID required' });
    const { from, to, type } = req.query;
    const dateFrom = typeof from === 'string' ? from : '2000-01-01';
    const dateTo = typeof to === 'string' ? to : '2099-12-31';
    // `all` / default = cash book (money in/out). Sales & purchases are separate filters —
    // mixing them with payments was double-counting (invoice + payment both as debit).
    const filter = typeof type === 'string' && type ? type : 'all';
    const wantSales = filter === 'sales';
    const wantPurchases = filter === 'purchases';
    const wantCash = filter === 'all' || filter === 'payments';

    const entries: { date: string; type: string; particulars: string; refId: string; debit: number; credit: number }[] =
      [];

    if (wantSales) {
      // Billing journal (not cash) — party invoices excl. cash-income; use grand total (matches Collections)
      const invLedgerRows = (
        await pool.query(
          `
        SELECT id as ref_id, invoice_date as dt, customer_name, grand_total as amount, invoice_number
        FROM standalone_invoices WHERE tenant_id = $1 AND invoice_date >= $2 AND invoice_date <= $3
          AND status NOT IN ('cancelled','draft')
          AND COALESCE(invoice_kind, 'sale') <> 'cash_income'
        ORDER BY invoice_date
      `,
          [tenantId, dateFrom, dateTo],
        )
      ).rows as Record<string, unknown>[];
      for (const r of invLedgerRows) {
        entries.push({
          date: r.dt as string,
          type: 'Invoice',
          particulars: `Invoice ${r.invoice_number} — ${r.customer_name}`,
          refId: r.ref_id as string,
          debit: Number(r.amount) || 0,
          credit: 0,
        });
      }

      // Distribution revenue (taxable excl. GST)
      const distRows = (
        await pool.query(
          `
        SELECT COALESCE(pd.batch_id, pd.id) as ref_id, MIN(pd.distribution_date) as dt, v.name as vendor_name,
          SUM(${DISTRIBUTION_TAXABLE_SQL}) as amount, COUNT(*) as qty
        FROM product_distribution pd
        JOIN products p ON pd.product_id = p.id AND p.tenant_id = $1
        JOIN vendors v ON pd.vendor_id = v.id AND v.tenant_id = $1
        WHERE pd.tenant_id = $1 AND pd.distribution_date >= $2 AND pd.distribution_date <= $3
        GROUP BY COALESCE(pd.batch_id, pd.id), v.name
        ORDER BY MIN(pd.distribution_date)
      `,
          [tenantId, dateFrom, dateTo],
        )
      ).rows as Record<string, unknown>[];
      for (const r of distRows) {
        entries.push({
          date: r.dt as string,
          type: 'Distribution',
          particulars: `Distribution to ${r.vendor_name} (${r.qty} items)`,
          refId: r.ref_id as string,
          debit: Number(r.amount) || 0,
          credit: 0,
        });
      }

      // OWNER warehouse sales only (avoid double-count with distribution)
      const salesRows = (
        await pool.query(
          `
        SELECT ps.id as ref_id, ps.purchase_date as dt, ps.customer_name, COALESCE(ps.sale_price, p.price) as amount, p.name as product_name
        FROM product_sales ps JOIN products p ON ps.product_id = p.id AND p.tenant_id = $1
        WHERE ps.tenant_id = $1 AND ps.purchase_date >= $2 AND ps.purchase_date <= $3 AND ps.vendor_id = 'OWNER'
        ORDER BY ps.purchase_date
      `,
          [tenantId, dateFrom, dateTo],
        )
      ).rows as Record<string, unknown>[];
      for (const r of salesRows) {
        entries.push({
          date: r.dt as string,
          type: 'Sale',
          particulars: `Sale to ${r.customer_name} — ${r.product_name}`,
          refId: r.ref_id as string,
          debit: Number(r.amount) || 0,
          credit: 0,
        });
      }
    }

    if (wantPurchases) {
      // Purchase at cost (excl. GST)
      const purchRows = (
        await pool.query(
          `
        SELECT pp.batch_id as ref_id, MIN(pp.purchase_date) as dt, s.name as supplier_name,
          SUM(${PURCHASE_TAXABLE_SQL}) as amount, COUNT(*) as qty
        FROM product_purchases pp
        JOIN suppliers s ON pp.supplier_id = s.id AND s.tenant_id = $1
        WHERE pp.tenant_id = $1 AND pp.purchase_date >= $2 AND pp.purchase_date <= $3
        GROUP BY pp.batch_id, s.name ORDER BY MIN(pp.purchase_date)
      `,
          [tenantId, dateFrom, dateTo],
        )
      ).rows as Record<string, unknown>[];
      for (const r of purchRows) {
        entries.push({
          date: r.dt as string,
          type: 'Purchase',
          particulars: `Purchase from ${r.supplier_name} (${r.qty} items)`,
          refId: r.ref_id as string,
          debit: 0,
          credit: Number(r.amount) || 0,
        });
      }
    }

    if (wantCash) {
      // Cash book: receipts = Debit, outflows = Credit (do not mix with sales/purchase journals)
      const cashIncomeRows = (
        await pool.query(
          `
        SELECT id as ref_id, invoice_date as dt, customer_name, grand_total as amount, invoice_number
        FROM standalone_invoices
        WHERE tenant_id = $1 AND invoice_date >= $2 AND invoice_date <= $3
          AND status NOT IN ('cancelled','draft')
          AND COALESCE(invoice_kind, 'sale') = 'cash_income'
        ORDER BY invoice_date
      `,
          [tenantId, dateFrom, dateTo],
        )
      ).rows as Record<string, unknown>[];
      for (const r of cashIncomeRows) {
        entries.push({
          date: r.dt as string,
          type: 'Cash Income',
          particulars: `Cash income ${r.invoice_number} — ${r.customer_name}`,
          refId: r.ref_id as string,
          debit: Number(r.amount) || 0,
          credit: 0,
        });
      }

      const vpRows = (
        await pool.query(
          `
        SELECT vp.id as ref_id, vp.payment_date as dt, v.name as vendor_name, vp.amount, vp.payment_method
        FROM vendor_payments vp JOIN vendors v ON vp.vendor_id = v.id AND v.tenant_id = $1
        WHERE vp.tenant_id = $1 AND vp.payment_date >= $2 AND vp.payment_date <= $3
        ORDER BY vp.payment_date
      `,
          [tenantId, dateFrom, dateTo],
        )
      ).rows as Record<string, unknown>[];
      for (const r of vpRows) {
        entries.push({
          date: r.dt as string,
          type: 'Payment Received',
          particulars: `Payment from ${r.vendor_name} (${r.payment_method})`,
          refId: r.ref_id as string,
          debit: Number(r.amount) || 0,
          credit: 0,
        });
      }

      const spRows = (
        await pool.query(
          `
        SELECT sp.id as ref_id, sp.payment_date as dt, s.name as supplier_name, sp.amount, sp.payment_method
        FROM supplier_payments sp JOIN suppliers s ON sp.supplier_id = s.id AND s.tenant_id = $1
        WHERE sp.tenant_id = $1 AND sp.payment_date >= $2 AND sp.payment_date <= $3
        ORDER BY sp.payment_date
      `,
          [tenantId, dateFrom, dateTo],
        )
      ).rows as Record<string, unknown>[];
      for (const r of spRows) {
        entries.push({
          date: r.dt as string,
          type: 'Payment Made',
          particulars: `Payment to ${r.supplier_name} (${r.payment_method})`,
          refId: r.ref_id as string,
          debit: 0,
          credit: Number(r.amount) || 0,
        });
      }

      // Invoice receipts — skip cash_income (already posted above; those also write invoice_payments)
      const invPayRows = (
        await pool.query(
          `
        SELECT ip.id as ref_id, ip.payment_date as dt, si.customer_name, ip.amount, ip.payment_method
        FROM invoice_payments ip
        JOIN standalone_invoices si ON si.id = ip.invoice_id AND si.tenant_id = $1
        WHERE ip.tenant_id = $1 AND ip.payment_date >= $2 AND ip.payment_date <= $3
          AND COALESCE(si.invoice_kind, 'sale') <> 'cash_income'
        ORDER BY ip.payment_date
      `,
          [tenantId, dateFrom, dateTo],
        )
      ).rows as Record<string, unknown>[];
      for (const r of invPayRows) {
        entries.push({
          date: r.dt as string,
          type: 'Invoice Payment',
          particulars: `Invoice payment from ${r.customer_name} (${r.payment_method})`,
          refId: r.ref_id as string,
          debit: Number(r.amount) || 0,
          credit: 0,
        });
      }

      // Operating cash outflows (cash book must match Cash Flow / Books Cash)
      const expenseRows = (
        await pool.query(
          `
        SELECT id as ref_id, expense_date as dt, category, description, amount, payment_method
        FROM expenses
        WHERE tenant_id = $1 AND expense_date >= $2 AND expense_date <= $3
        ORDER BY expense_date
      `,
          [tenantId, dateFrom, dateTo],
        )
      ).rows as Record<string, unknown>[];
      for (const r of expenseRows) {
        const desc = String(r.description || '').trim();
        entries.push({
          date: r.dt as string,
          type: 'Expense',
          particulars: desc
            ? `Expense: ${r.category} — ${desc} (${r.payment_method || 'Cash'})`
            : `Expense: ${r.category} (${r.payment_method || 'Cash'})`,
          refId: r.ref_id as string,
          debit: 0,
          credit: Number(r.amount) || 0,
        });
      }
    }

    entries.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    let balance = 0;
    const withBalance = entries.map(e => {
      balance += e.debit - e.credit;
      return { ...e, balance };
    });

    const totals = {
      debit: entries.reduce((s, e) => s + e.debit, 0),
      credit: entries.reduce((s, e) => s + e.credit, 0),
    };
    if (req.query.format === 'csv') {
      const csv = (
        entries as { date: string; type: string; particulars: string; refId: string; debit: number; credit: number }[]
      ).map(e => [
        e.date,
        e.type,
        e.particulars,
        e.debit > 0 ? e.debit.toFixed(2) : '',
        e.credit > 0 ? e.credit.toFixed(2) : '',
      ]);
      const csvStr = [
        'Date,Type,Particulars,Debit,Credit',
        ...csv.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')),
      ].join('\r\n');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="ledger-${req.query.type || 'all'}-${req.query.from || 'all'}.csv"`,
      );
      return res.send('﻿' + csvStr);
    }
    res.json({ entries: withBalance, totals, count: entries.length });
  } catch (err) {
    return handleApiError(req, res, err);
  }
});

router.get('/api/accounts/profit-loss', async (req, res) => {
  try {
    const tenantId = req.headers['x-tenant-id'] as string;
    if (!tenantId) return res.status(401).json({ error: 'Tenant ID required' });
    const from = (req.query.from as string) || `${new Date().getFullYear()}-04-01`;
    const to = (req.query.to as string) || new Date().toISOString().slice(0, 10);

    // Revenue EXCL. GST (CA convention)
    const distRevenue =
      Number(
        (
          await pool.query(
            `
      SELECT COALESCE(SUM(${DISTRIBUTION_TAXABLE_SQL}), 0) as t
      FROM product_distribution pd JOIN products p ON pd.product_id = p.id AND p.tenant_id = $1
      WHERE pd.tenant_id = $1 AND pd.distribution_date >= $2 AND pd.distribution_date <= $3
    `,
            [tenantId, from, to],
          )
        ).rows[0]?.t ?? 0,
      ) || 0;

    const salesRevenue =
      Number(
        (
          await pool.query(
            "SELECT COALESCE(SUM(COALESCE(sale_price, 0)), 0) as t FROM product_sales WHERE tenant_id = $1 AND purchase_date >= $2 AND purchase_date <= $3 AND vendor_id = 'OWNER'",
            [tenantId, from, to],
          )
        ).rows[0]?.t ?? 0,
      ) || 0;

    // Issued invoices only — use subtotal (taxable), not grand_total; bifurcate party sales vs cash income
    const invKindRows = (
      await pool.query(
        `SELECT COALESCE(invoice_kind, 'sale') AS invoice_kind, COALESCE(SUM(subtotal), 0) AS t
         FROM standalone_invoices
         WHERE tenant_id = $1 AND invoice_date >= $2 AND invoice_date <= $3
           AND status NOT IN ('cancelled','draft')
         GROUP BY 1`,
        [tenantId, from, to],
      )
    ).rows as { invoice_kind: string; t: number }[];
    let partyInvoiceRevenue = 0;
    let cashIncomeRevenue = 0;
    for (const r of invKindRows) {
      const amt = Number(r.t) || 0;
      if (r.invoice_kind === 'cash_income') cashIncomeRevenue = amt;
      else partyInvoiceRevenue += amt;
    }
    const invoiceRevenue = partyInvoiceRevenue + cashIncomeRevenue;

    // Credit notes reduce revenue (subtotal); debit notes increase purchase/expense side
    const [cnRes, dnRes] = await Promise.all([
      pool.query(
        "SELECT COALESCE(SUM(subtotal), 0) as t FROM credit_debit_notes WHERE tenant_id = $1 AND note_date >= $2 AND note_date <= $3 AND note_type = 'credit'",
        [tenantId, from, to],
      ),
      pool.query(
        "SELECT COALESCE(SUM(subtotal), 0) as t FROM credit_debit_notes WHERE tenant_id = $1 AND note_date >= $2 AND note_date <= $3 AND note_type = 'debit'",
        [tenantId, from, to],
      ),
    ]);
    const creditNotes = Number(cnRes.rows[0]?.t ?? 0) || 0;
    const debitNotes = Number(dnRes.rows[0]?.t ?? 0) || 0;

    // COGS ≈ cost of units distributed in period + OWNER sales cost (avg purchase cost)
    // minus cost of units on sales-return credit notes (distribution rows are not deleted)
    const [cogsDistRes, cogsSaleRes, cogsReturnRes, purchExclRes, staffRes, tenantExpenseTotal] = await Promise.all([
      pool.query(
        `
        SELECT COALESCE(SUM(COALESCE(
          (SELECT AVG(pp.cost_price) FROM product_purchases pp WHERE pp.product_id = pd.product_id AND pp.tenant_id = $1 AND pp.cost_price > 0),
          NULLIF(p.cost_price, 0)
        )), 0) as t
        FROM product_distribution pd
        JOIN products p ON pd.product_id = p.id AND p.tenant_id = $1
        WHERE pd.tenant_id = $1 AND pd.distribution_date >= $2 AND pd.distribution_date <= $3
      `,
        [tenantId, from, to],
      ),
      pool.query(
        `
        SELECT COALESCE(SUM(COALESCE(
          (SELECT AVG(pp.cost_price) FROM product_purchases pp WHERE pp.product_id = ps.product_id AND pp.tenant_id = $1 AND pp.cost_price > 0),
          NULLIF(p.cost_price, 0)
        )), 0) as t
        FROM product_sales ps
        JOIN products p ON ps.product_id = p.id AND p.tenant_id = $1
        WHERE ps.tenant_id = $1 AND ps.purchase_date >= $2 AND ps.purchase_date <= $3 AND ps.vendor_id = 'OWNER'
      `,
        [tenantId, from, to],
      ),
      pool.query(
        `
        SELECT COALESCE(SUM(
          GREATEST(0, COALESCE((elem->>'quantity')::numeric, 0)) * COALESCE(
            (SELECT AVG(pp.cost_price) FROM product_purchases pp
              WHERE pp.product_id = elem->>'productId' AND pp.tenant_id = $1 AND pp.cost_price > 0),
            NULLIF(p.cost_price, 0),
            0
          )
        ), 0) as t
        FROM credit_debit_notes n
        CROSS JOIN LATERAL jsonb_array_elements(
          CASE
            WHEN n.items IS NULL THEN '[]'::jsonb
            WHEN jsonb_typeof(n.items::jsonb) = 'array' THEN n.items::jsonb
            ELSE '[]'::jsonb
          END
        ) AS elem
        LEFT JOIN products p ON p.id = elem->>'productId' AND p.tenant_id = n.tenant_id
        WHERE n.tenant_id = $1
          AND n.note_date >= $2 AND n.note_date <= $3
          AND n.note_type = 'credit'
          AND COALESCE(n.status, 'Active') <> 'Cancelled'
      `,
        [tenantId, from, to],
      ),
      pool.query(
        `SELECT COALESCE(SUM(${PURCHASE_TAXABLE_SQL}), 0) as t FROM product_purchases pp WHERE pp.tenant_id = $1 AND pp.purchase_date >= $2 AND pp.purchase_date <= $3`,
        [tenantId, from, to],
      ),
      pool.query(
        "SELECT COALESCE(SUM(amount), 0) as t FROM staff_payments WHERE tenant_id = $1 AND payment_date >= $2 AND payment_date <= $3 AND payment_type IN ('salary','bonus')",
        [tenantId, from, to],
      ),
      sumTenantExpenses(pool, tenantId, from, to),
    ]);

    const cogsSold = (Number(cogsDistRes.rows[0]?.t ?? 0) || 0) + (Number(cogsSaleRes.rows[0]?.t ?? 0) || 0);
    const cogsReturned = Number(cogsReturnRes.rows[0]?.t ?? 0) || 0;
    const cogs = Math.max(0, cogsSold - cogsReturned);
    const purchasesExclGst = Number(purchExclRes.rows[0]?.t ?? 0) || 0;
    const staffCost = Number(staffRes.rows[0]?.t ?? 0) || 0;
    const expenseCost = tenantExpenseTotal + debitNotes;

    const grossRevenue = distRevenue + salesRevenue + invoiceRevenue;
    const netRevenue = Math.max(0, grossRevenue - creditNotes);
    // Keep key purchaseCost = COGS for UI; expose purchasesExclGst separately
    const purchaseCost = cogs;
    const totalExpenses = purchaseCost + staffCost + expenseCost;
    const grossProfit = netRevenue - purchaseCost;
    const netProfit = netRevenue - totalExpenses;

    if (req.query.format === 'csv') {
      const r2 = (n: number) => n.toFixed(2);
      const rows = [
        ['Revenue', 'Distribution Revenue', r2(distRevenue)],
        ['Revenue', 'Sales Revenue', r2(salesRevenue)],
        ['Revenue', 'Invoice Revenue', r2(invoiceRevenue)],
        ['Revenue', 'Credit Notes (deducted)', r2(-creditNotes)],
        ['Revenue', 'Net Revenue', r2(netRevenue)],
        ['Expenses', 'Cost of Goods Sold', r2(purchaseCost)],
        ['Expenses', 'Staff Payments', r2(staffCost)],
        ['Expenses', 'Other Expenses', r2(expenseCost)],
        ['Expenses', 'Total Expenses', r2(totalExpenses)],
        ['Profit', 'Gross Profit', r2(grossProfit)],
        ['Profit', 'Net Profit', r2(netProfit)],
      ];
      const csvStr = ['Category,Description,Amount (₹)', ...rows.map(r => r.map(v => `"${v}"`).join(','))].join('\r\n');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="profit-loss-${from}-to-${to}.csv"`);
      return res.send('﻿' + csvStr);
    }
    res.json({
      period: { from, to },
      basis: 'tax_exclusive',
      revenue: {
        distributionRevenue: distRevenue,
        salesRevenue,
        invoiceRevenue,
        partyInvoiceRevenue,
        cashIncomeRevenue,
        creditNotes,
        total: netRevenue,
      },
      expenses: {
        purchaseCost,
        cogs,
        purchasesExclGst,
        staffPayments: staffCost,
        otherExpenses: expenseCost,
        debitNotes,
        total: totalExpenses,
      },
      grossProfit,
      netProfit,
      profitMargin: netRevenue > 0 ? Math.round((grossProfit / netRevenue) * 100) : 0,
    });
  } catch (err) {
    return handleApiError(req, res, err);
  }
});

router.get('/api/accounts/balance-sheet', async (req, res) => {
  try {
    const tenantId = req.headers['x-tenant-id'] as string;
    if (!tenantId) return res.status(401).json({ error: 'Tenant ID required' });
    const asOf = (req.query.asOf as string) || new Date().toISOString().slice(0, 10);

    const [assetRes, liabilityRes, staffRes, invoiceRes, gstRes] = await Promise.all([
      // Inventory at avg purchase cost (fallback list price); AR at billed totals
      pool.query(
        `SELECT
        COALESCE((SELECT SUM(COALESCE(
          (SELECT AVG(pp.cost_price) FROM product_purchases pp WHERE pp.product_id = pi.product_id AND pp.tenant_id = $1 AND pp.cost_price > 0),
          p.price
        )) FROM product_inventory pi JOIN products p ON pi.product_id=p.id AND p.tenant_id=$1
          WHERE pi.tenant_id=$1 AND pi.status='InStock'),0) as inventory,
        COALESCE((SELECT SUM(${DISTRIBUTION_BILL_UNIT_SQL}) FROM product_distribution pd JOIN products p ON pd.product_id=p.id AND p.tenant_id=$1
          WHERE pd.tenant_id=$1 AND pd.distribution_date <= $2),0) as distributed,
        COALESCE((SELECT SUM(amount) FROM vendor_payments WHERE tenant_id=$1 AND payment_date <= $2),0) as vendor_paid,
        COALESCE((SELECT SUM(amount) FROM expenses WHERE tenant_id=$1 AND expense_date <= $2),0) as expenses`,
        [tenantId, asOf],
      ),
      pool.query(
        `SELECT
        COALESCE((SELECT SUM(COALESCE(billed_price,cost_price,0)) FROM product_purchases WHERE tenant_id=$1 AND purchase_date <= $2),0) as purchased,
        COALESCE((SELECT SUM(amount) FROM supplier_payments WHERE tenant_id=$1 AND payment_date <= $2),0) as supplier_paid`,
        [tenantId, asOf],
      ),
      pool.query(
        `SELECT
        COALESCE(SUM(CASE WHEN payment_type='advance' THEN amount ELSE 0 END),0)-COALESCE(SUM(CASE WHEN payment_type='advance_repay' THEN amount ELSE 0 END),0) as advance_balance,
        COALESCE(SUM(CASE WHEN payment_type IN ('salary','bonus','advance') THEN amount ELSE 0 END),0) as all_paid
        FROM staff_payments WHERE tenant_id=$1 AND payment_date <= $2`,
        [tenantId, asOf],
      ),
      // Invoice AR = party bills only (exclude cash_income); cash = party bill payments
      pool.query(
        `SELECT
        COALESCE(SUM(CASE WHEN si.status NOT IN ('paid','cancelled','draft') THEN GREATEST(0, si.grand_total - COALESCE((SELECT SUM(ip.amount) FROM invoice_payments ip WHERE ip.invoice_id = si.id AND ip.tenant_id = $1 AND ip.payment_date <= $2),0)) ELSE 0 END),0) as unpaid,
        COALESCE((
          SELECT SUM(ip.amount) FROM invoice_payments ip
          JOIN standalone_invoices si2 ON si2.id = ip.invoice_id AND si2.tenant_id = ip.tenant_id
          WHERE ip.tenant_id=$1 AND ip.payment_date <= $2
            AND COALESCE(si2.invoice_kind, 'sale') = 'sale'
        ),0) as paid_cash
        FROM standalone_invoices si
        WHERE si.tenant_id=$1 AND si.invoice_date <= $2
          AND COALESCE(si.invoice_kind, 'sale') = 'sale'`,
        [tenantId, asOf],
      ),
      pool.query(
        `SELECT
        COALESCE((SELECT SUM(${DISTRIBUTION_TAX_SQL}) FROM product_distribution pd JOIN products p ON pd.product_id=p.id AND p.tenant_id=$1 WHERE pd.tenant_id=$1 AND pd.distribution_date <= $2),0) as dist_tax,
        COALESCE((SELECT SUM(${INVOICE_TAX_GST_SQL}) FROM standalone_invoices si WHERE si.tenant_id=$1 AND si.invoice_date <= $2 AND si.status NOT IN ('cancelled','draft')),0) as inv_tax,
        COALESCE((SELECT SUM(${PURCHASE_TAX_SQL}) FROM product_purchases pp WHERE pp.tenant_id=$1 AND pp.purchase_date <= $2),0) as purch_itc,
        COALESCE((SELECT SUM(CASE WHEN note_type='credit' THEN gst_amount ELSE 0 END) FROM credit_debit_notes WHERE tenant_id=$1 AND note_date <= $2),0) as cn_tax,
        COALESCE((SELECT SUM(CASE WHEN note_type='debit' THEN gst_amount ELSE 0 END) FROM credit_debit_notes WHERE tenant_id=$1 AND note_date <= $2),0) as dn_tax
      `,
        [tenantId, asOf],
      ),
    ]);

    const a = assetRes.rows[0] as Record<string, string>;
    const l = liabilityRes.rows[0] as Record<string, string>;
    const st = staffRes.rows[0] as Record<string, string>;
    const inv = invoiceRes.rows[0] as Record<string, string>;
    const g = gstRes.rows[0] as Record<string, string>;

    const inventoryValue = Number(a.inventory) || 0;
    const distributionReceivables = (Number(a.distributed) || 0) - (Number(a.vendor_paid) || 0);
    const invoiceReceivables = Number(inv.unpaid) || 0;
    const invoiceCashReceived = Number(inv.paid_cash) || 0;
    const totalVendorPayments = Number(a.vendor_paid) || 0;
    const totalSupplierPayments = Number(l.supplier_paid) || 0;
    const staffAdvanceBalance = Math.max(0, Number(st.advance_balance) || 0);
    const staffAllPaid = Number(st.all_paid) || 0;
    const totalExpenses = Number(a.expenses) || 0;
    const totalPurchased = Number(l.purchased) || 0;
    const cashBank = totalVendorPayments + invoiceCashReceived - totalSupplierPayments - staffAllPaid - totalExpenses;
    const receivables = Math.max(0, distributionReceivables) + Math.max(0, invoiceReceivables);
    const payables = totalPurchased - totalSupplierPayments;

    const outputTax = (Number(g.dist_tax) || 0) + (Number(g.inv_tax) || 0) - (Number(g.cn_tax) || 0);
    const itc = (Number(g.purch_itc) || 0) + (Number(g.dn_tax) || 0);
    const gstNet = outputTax - itc;
    const gstPayable = Math.max(0, gstNet);
    const gstCredit = Math.max(0, -gstNet);

    const totalAssets = inventoryValue + receivables + Math.max(0, cashBank) + staffAdvanceBalance + gstCredit;
    const totalLiabilities = Math.max(0, payables) + gstPayable;
    const netWorth = totalAssets - totalLiabilities;

    if (req.query.format === 'csv') {
      const r2 = (n: number) => n.toFixed(2);
      const rows = [
        ['Assets', 'Inventory (at cost)', r2(inventoryValue)],
        ['Assets', 'Distribution Receivables', r2(Math.max(0, distributionReceivables))],
        ['Assets', 'Invoice Receivables', r2(Math.max(0, invoiceReceivables))],
        ['Assets', 'Staff Advances', r2(staffAdvanceBalance)],
        ['Assets', 'Cash & Bank', r2(Math.max(0, cashBank))],
        ['Assets', 'GST Credit', r2(gstCredit)],
        ['Assets', 'Total Assets', r2(totalAssets)],
        ['Liabilities', 'Payables to Vendors', r2(Math.max(0, payables))],
        ['Liabilities', 'GST Payable', r2(gstPayable)],
        ['Liabilities', 'Total Liabilities', r2(totalLiabilities)],
        ['Net Worth', 'Net Worth', r2(netWorth)],
      ];
      const csvStr = ['Category,Description,Amount (₹)', ...rows.map(r => r.map(v => `"${v}"`).join(','))].join('\r\n');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="balance-sheet-${asOf}.csv"`);
      return res.send('﻿' + csvStr);
    }
    res.json({
      asOf,
      valuation: 'inventory_at_avg_cost',
      assets: {
        inventory: inventoryValue,
        receivables,
        distributionReceivables: Math.max(0, distributionReceivables),
        invoiceReceivables: Math.max(0, invoiceReceivables),
        staffAdvances: staffAdvanceBalance,
        cashBank: Math.max(0, cashBank),
        gstCredit,
        total: totalAssets,
      },
      liabilities: {
        payables: Math.max(0, payables),
        gstPayable,
        total: totalLiabilities,
      },
      netWorth,
    });
  } catch (err) {
    return handleApiError(req, res, err);
  }
});

router.get('/api/accounts/cash-flow', async (req, res) => {
  try {
    const tenantId = req.headers['x-tenant-id'] as string;
    if (!tenantId) return res.status(401).json({ error: 'Tenant ID required' });
    const from = (req.query.from as string) || `${new Date().getFullYear()}-04-01`;
    const to = (req.query.to as string) || new Date().toISOString().slice(0, 10);

    const [
      vpRes,
      spRes,
      staffRes,
      tenantExpenseTotal,
      monthlyInRes,
      monthlyInvRes,
      monthlyOutRes,
      monthlyStaffRes,
      monthlyExpRows,
      invPaidCfRes,
      ownerSalesCashRes,
      monthlyOwnerSalesRes,
    ] = await Promise.all([
      pool.query(
        'SELECT COALESCE(SUM(amount), 0) as t FROM vendor_payments WHERE tenant_id = $1 AND payment_date >= $2 AND payment_date <= $3',
        [tenantId, from, to],
      ),
      pool.query(
        'SELECT COALESCE(SUM(amount), 0) as t FROM supplier_payments WHERE tenant_id = $1 AND payment_date >= $2 AND payment_date <= $3',
        [tenantId, from, to],
      ),
      pool.query(
        "SELECT COALESCE(SUM(amount), 0) as t FROM staff_payments WHERE tenant_id = $1 AND payment_date >= $2 AND payment_date <= $3 AND payment_type IN ('salary','bonus','advance')",
        [tenantId, from, to],
      ),
      sumTenantExpenses(pool, tenantId, from, to),
      pool.query(
        "SELECT to_char(payment_date, 'YYYY-MM') as month, SUM(amount) as total FROM vendor_payments WHERE tenant_id = $1 AND payment_date >= $2 AND payment_date <= $3 GROUP BY to_char(payment_date, 'YYYY-MM') ORDER BY month",
        [tenantId, from, to],
      ),
      // Invoice cash by payment date (not invoice date)
      pool.query(
        "SELECT to_char(payment_date, 'YYYY-MM') as month, SUM(amount) as total FROM invoice_payments WHERE tenant_id = $1 AND payment_date >= $2 AND payment_date <= $3 GROUP BY to_char(payment_date, 'YYYY-MM') ORDER BY month",
        [tenantId, from, to],
      ),
      pool.query(
        "SELECT to_char(payment_date, 'YYYY-MM') as month, SUM(amount) as total FROM supplier_payments WHERE tenant_id = $1 AND payment_date >= $2 AND payment_date <= $3 GROUP BY to_char(payment_date, 'YYYY-MM') ORDER BY month",
        [tenantId, from, to],
      ),
      pool.query(
        "SELECT to_char(payment_date, 'YYYY-MM') as month, SUM(amount) as total FROM staff_payments WHERE tenant_id = $1 AND payment_date >= $2 AND payment_date <= $3 AND payment_type IN ('salary','bonus','advance') GROUP BY to_char(payment_date, 'YYYY-MM') ORDER BY month",
        [tenantId, from, to],
      ),
      tenantExpensesByMonth(pool, tenantId, from, to),
      pool.query(
        'SELECT COALESCE(SUM(amount), 0) as t FROM invoice_payments WHERE tenant_id = $1 AND payment_date >= $2 AND payment_date <= $3',
        [tenantId, from, to],
      ),
      // OWNER retail cash sales (sale date ≈ cash for walk-in)
      pool.query(
        "SELECT COALESCE(SUM(COALESCE(sale_price,0)), 0) as t FROM product_sales WHERE tenant_id = $1 AND purchase_date >= $2 AND purchase_date <= $3 AND vendor_id = 'OWNER'",
        [tenantId, from, to],
      ),
      pool.query(
        "SELECT to_char(purchase_date, 'YYYY-MM') as month, SUM(COALESCE(sale_price,0)) as total FROM product_sales WHERE tenant_id = $1 AND purchase_date >= $2 AND purchase_date <= $3 AND vendor_id = 'OWNER' GROUP BY to_char(purchase_date, 'YYYY-MM') ORDER BY month",
        [tenantId, from, to],
      ),
    ]);
    const vendorPayments = Number(vpRes.rows[0]?.t ?? 0) || 0;
    const invoicePaid = Number(invPaidCfRes.rows[0]?.t ?? 0) || 0;
    const ownerSalesCash = Number(ownerSalesCashRes.rows[0]?.t ?? 0) || 0;
    const supplierPayments = Number(spRes.rows[0]?.t ?? 0) || 0;
    const staffPayments = Number(staffRes.rows[0]?.t ?? 0) || 0;
    const expenseTotal = tenantExpenseTotal;
    const monthlyIn = monthlyInRes.rows as { month: string; total: string }[];
    const monthlyInv = monthlyInvRes.rows as { month: string; total: string }[];
    const monthlyOwner = monthlyOwnerSalesRes.rows as { month: string; total: string }[];
    const monthlyOut = monthlyOutRes.rows as { month: string; total: string }[];
    const monthlyStaff = monthlyStaffRes.rows as { month: string; total: string }[];
    const monthlyExp = monthlyExpRows.map(r => ({ month: r.month, total: String(r.total) }));

    const months = new Set([
      ...monthlyIn.map(r => r.month),
      ...monthlyInv.map(r => r.month),
      ...monthlyOwner.map(r => r.month),
      ...monthlyOut.map(r => r.month),
      ...monthlyStaff.map(r => r.month),
      ...monthlyExp.map(r => r.month),
    ]);
    const inMap: Record<string, number> = {};
    for (const r of monthlyIn) inMap[r.month] = Number(r.total) || 0;
    const invMap: Record<string, number> = {};
    for (const r of monthlyInv) invMap[r.month] = Number(r.total) || 0;
    const ownerMap: Record<string, number> = {};
    for (const r of monthlyOwner) ownerMap[r.month] = Number(r.total) || 0;
    const outMap: Record<string, number> = {};
    for (const r of monthlyOut) outMap[r.month] = Number(r.total) || 0;
    const staffMap: Record<string, number> = {};
    for (const r of monthlyStaff) staffMap[r.month] = Number(r.total) || 0;
    const expMap: Record<string, number> = {};
    for (const r of monthlyExp) expMap[r.month] = Number(r.total) || 0;
    const totalInflow = vendorPayments + invoicePaid + ownerSalesCash;
    const totalOutflow = supplierPayments + staffPayments + expenseTotal;
    const monthly = [...months].sort().map(m => ({
      month: m,
      inflow: (inMap[m] || 0) + (invMap[m] || 0) + (ownerMap[m] || 0),
      vendorPayments: inMap[m] || 0,
      invoicePayments: invMap[m] || 0,
      retailSales: ownerMap[m] || 0,
      outflow: (outMap[m] || 0) + (staffMap[m] || 0) + (expMap[m] || 0),
      supplierPayments: outMap[m] || 0,
      staffPayments: staffMap[m] || 0,
      expenses: expMap[m] || 0,
      net:
        (inMap[m] || 0) +
        (invMap[m] || 0) +
        (ownerMap[m] || 0) -
        (outMap[m] || 0) -
        (staffMap[m] || 0) -
        (expMap[m] || 0),
    }));

    if (req.query.format === 'csv') {
      const r2 = (n: number) => n.toFixed(2);
      const csvStr = [
        'Month,Vendor Payments In,Invoice Payments In,Retail Sales In,Total Inflow,Supplier Payments Out,Staff Payments Out,Expenses Out,Total Outflow,Net',
        ...monthly.map(m =>
          [
            m.month,
            r2(m.vendorPayments),
            r2(m.invoicePayments),
            r2(m.retailSales),
            r2(m.inflow),
            r2(m.supplierPayments),
            r2(m.staffPayments),
            r2(m.expenses),
            r2(m.outflow),
            r2(m.net),
          ]
            .map(v => `"${v}"`)
            .join(','),
        ),
        `"TOTAL","${r2(vendorPayments)}","${r2(invoicePaid)}","${r2(ownerSalesCash)}","${r2(totalInflow)}","${r2(supplierPayments)}","${r2(staffPayments)}","${r2(expenseTotal)}","${r2(totalOutflow)}","${r2(totalInflow - totalOutflow)}"`,
      ].join('\r\n');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="cash-flow-${from}-to-${to}.csv"`);
      return res.send('﻿' + csvStr);
    }
    res.json({
      period: { from, to },
      inflows: { vendorPayments, invoicePayments: invoicePaid, retailSales: ownerSalesCash, total: totalInflow },
      outflows: { supplierPayments, staffPayments, expenses: expenseTotal, total: totalOutflow },
      netCashFlow: totalInflow - totalOutflow,
      monthly,
    });
  } catch (err) {
    return handleApiError(req, res, err);
  }
});

// Credit/Debit Notes
router.get('/api/accounts/notes', async (req, res) => {
  try {
    const tenantId = req.headers['x-tenant-id'] as string;
    if (!tenantId) return res.status(401).json({ error: 'Tenant ID required' });
    const { type } = req.query;
    let sql = 'SELECT * FROM credit_debit_notes WHERE tenant_id = $1';
    const params: unknown[] = [tenantId];
    if (type === 'credit' || type === 'debit') {
      sql += ' AND note_type = $2';
      params.push(type);
    }
    sql += ' ORDER BY created_at DESC';
    const { rows } = await pool.query(sql, params);
    res.json(
      rows.map((r: Record<string, unknown>) => ({
        id: r.id,
        noteNumber: r.note_number,
        noteType: r.note_type,
        vendorId: r.vendor_id,
        vendorName: r.vendor_name,
        customerName: r.customer_name,
        noteDate: r.note_date,
        reason: r.reason,
        items: typeof r.items === 'string' ? JSON.parse(r.items) : r.items,
        subtotal: Number(r.subtotal) || 0,
        gstRate: Number(r.gst_rate) || 18,
        gstAmount: Number(r.gst_amount) || 0,
        total: Number(r.total) || 0,
        referenceInvoice: r.reference_invoice,
        referenceType: (r.reference_type as string) || null,
        referenceId: (r.reference_id as string) || null,
        status: r.status,
      })),
    );
  } catch (err) {
    return handleApiError(req, res, err);
  }
});

router.post('/api/accounts/notes', blockVendors, async (req: AuthRequest, res) => {
  try {
    const tenantId = req.headers['x-tenant-id'] as string;
    if (!tenantId) return res.status(401).json({ error: 'Tenant ID required' });
    const {
      noteType,
      vendorId,
      vendorName,
      customerName,
      noteDate,
      reason,
      items,
      gstRate,
      referenceInvoice,
      referenceType,
      referenceId,
    } = req.body;
    if (!noteType || !['credit', 'debit'].includes(noteType))
      return res.status(400).json({ error: 'noteType must be credit or debit' });
    if (!items || !Array.isArray(items) || items.length === 0)
      return res.status(400).json({ error: 'At least one item required' });

    let resolvedRefType: string | null = null;
    if (referenceType != null && referenceType !== '') {
      if (!['invoice', 'distribution', 'quotation'].includes(referenceType)) {
        return res.status(400).json({ error: "referenceType must be 'invoice', 'distribution', or 'quotation'" });
      }
      resolvedRefType = referenceType;
    }
    const resolvedRefId = referenceId || null;

    const id = uid(noteType === 'credit' ? 'CN' : 'DN');
    const prefix = noteType === 'credit' ? 'CN' : 'DN';
    const count = (
      await pool.query('SELECT COUNT(*) as c FROM credit_debit_notes WHERE tenant_id = $1 AND note_type = $2', [
        tenantId,
        noteType,
      ])
    ).rows[0] as { c: number };
    const noteNum = `${prefix}-${String(Number(count.c) + 1).padStart(4, '0')}`;
    const rate = Number(gstRate) || 18;

    let subtotal = 0;
    let gstAmount = 0;
    const resolvedItems: {
      description: string;
      quantity: number;
      unit: string;
      price: number;
      withGst: boolean;
      lineNet: number;
      lineGst: number;
      lineTotal: number;
    }[] = [];
    for (const item of items) {
      const qty = parseBillQty(item.quantity, 1);
      const price = Number(item.price) || 0;
      const net = qty * price;
      const gst = item.withGst !== false ? Math.round(((net * rate) / 100) * 100) / 100 : 0;
      resolvedItems.push({
        description: item.description || '',
        quantity: qty,
        unit: normalizeLineUnit(item.unit, DEFAULT_BILL_UNIT),
        price,
        withGst: item.withGst !== false,
        lineNet: net,
        lineGst: gst,
        lineTotal: net + gst,
      });
      subtotal += net;
      gstAmount += gst;
    }
    const total = subtotal + gstAmount;

    let vName = vendorName || '';
    if (vendorId && !vName) {
      const v = (await pool.query('SELECT name FROM vendors WHERE id = $1 AND tenant_id = $2', [vendorId, tenantId]))
        .rows[0] as { name: string } | undefined;
      vName = v?.name ?? '';
    }

    await pool.query(
      `INSERT INTO credit_debit_notes (id, tenant_id, note_number, note_type, vendor_id, vendor_name, customer_name, note_date, reason, items, subtotal, gst_rate, gst_amount, total, reference_invoice, reference_type, reference_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
      [
        id,
        tenantId,
        noteNum,
        noteType,
        vendorId || null,
        vName,
        customerName || vName,
        noteDate || new Date().toISOString().slice(0, 10),
        reason || null,
        JSON.stringify(resolvedItems),
        subtotal,
        rate,
        gstAmount,
        total,
        referenceInvoice || null,
        resolvedRefType,
        resolvedRefId,
      ],
    );

    await logAudit(
      pool,
      tenantId,
      `${noteType === 'credit' ? 'Credit' : 'Debit'} Note Created`,
      'note',
      id,
      `${noteNum} — ₹${total} for ${vName || customerName || 'N/A'}`,
    );
    res.status(201).json({
      id,
      noteNumber: noteNum,
      noteType,
      vendorName: vName,
      customerName: customerName || vName,
      total,
      status: 'Active',
    });
  } catch (err) {
    return handleApiError(req, res, err);
  }
});

router.delete('/api/accounts/notes/:id', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const tenantId = req.headers['x-tenant-id'] as string;
    if (!tenantId) return res.status(401).json({ error: 'Tenant ID required' });
    const existing = (
      await pool.query(
        'SELECT id, note_number, note_type, total FROM credit_debit_notes WHERE id = $1 AND tenant_id = $2',
        [req.params.id, tenantId],
      )
    ).rows[0] as { id: string; note_number: string; note_type: string; total: number } | undefined;
    if (!existing) return res.status(404).json({ error: 'Note not found' });
    await pool.query('DELETE FROM credit_debit_notes WHERE id = $1 AND tenant_id = $2', [req.params.id, tenantId]);
    const kind = existing.note_type === 'credit' ? 'Credit' : 'Debit';
    await logAudit(
      pool,
      tenantId,
      `${kind} Note Deleted`,
      'note',
      req.params.id as string,
      `${existing.note_number} — ₹${existing.total}`,
      req.user?.userId,
      req.user?.name,
    );
    res.status(204).send();
  } catch (err) {
    return handleApiError(req, res, err);
  }
});

// Day Book — all transactions for a specific date
router.get('/api/accounts/day-book', async (req, res) => {
  try {
    const tenantId = req.headers['x-tenant-id'] as string;
    if (!tenantId) return res.status(401).json({ error: 'Tenant ID required' });
    const date = (req.query.date as string) || new Date().toISOString().slice(0, 10);

    const [sales, invoices, distributions, purchases, vendorPayments, supplierPayments, staffPays, expenseRows] =
      await Promise.all([
        pool.query(
          `SELECT ps.id, ps.purchase_date as date, ps.customer_name, COALESCE(ps.sale_price, p.price) as amount, p.name as product_name, 'Sale' as type
        FROM product_sales ps JOIN products p ON ps.product_id = p.id AND p.tenant_id = $1
        WHERE ps.tenant_id = $1 AND ps.purchase_date = $2 AND ps.vendor_id = 'OWNER'`,
          [tenantId, date],
        ),
        pool.query(
          `SELECT id, invoice_date as date, customer_name, subtotal as amount, invoice_number, status,
                  COALESCE(invoice_kind, 'sale') AS invoice_kind
           FROM standalone_invoices
           WHERE tenant_id = $1 AND invoice_date = $2 AND status NOT IN ('cancelled','draft')`,
          [tenantId, date],
        ),
        pool.query(
          `SELECT pd.batch_id as id, pd.distribution_date as date, v.name as party_name,
        ${DISTRIBUTION_TAXABLE_SQL} as amount, p.name as product_name, 'Distribution' as type
        FROM product_distribution pd
        JOIN products p ON pd.product_id = p.id AND p.tenant_id = $1
        JOIN vendors v ON pd.vendor_id = v.id AND v.tenant_id = $1
        WHERE pd.tenant_id = $1 AND pd.distribution_date = $2`,
          [tenantId, date],
        ),
        pool.query(
          `SELECT pp.batch_id as id, pp.purchase_date as date, s.name as party_name,
        ${PURCHASE_TAXABLE_SQL} as amount, p.name as product_name, 'Purchase' as type
        FROM product_purchases pp
        JOIN products p ON pp.product_id = p.id AND p.tenant_id = $1
        JOIN suppliers s ON pp.supplier_id = s.id AND s.tenant_id = $1
        WHERE pp.tenant_id = $1 AND pp.purchase_date = $2`,
          [tenantId, date],
        ),
        pool.query(
          `SELECT vp.id, vp.payment_date as date, v.name as party_name, vp.amount, vp.payment_method, 'Payment Received' as type
        FROM vendor_payments vp JOIN vendors v ON vp.vendor_id = v.id AND v.tenant_id = $1
        WHERE vp.tenant_id = $1 AND vp.payment_date = $2`,
          [tenantId, date],
        ),
        pool.query(
          `SELECT sp.id, sp.payment_date as date, s.name as party_name, sp.amount, sp.payment_method, 'Payment Made' as type
        FROM supplier_payments sp JOIN suppliers s ON sp.supplier_id = s.id AND s.tenant_id = $1
        WHERE sp.tenant_id = $1 AND sp.payment_date = $2`,
          [tenantId, date],
        ),
        pool.query(
          `SELECT id, payment_date as date, staff_name, amount, payment_type, payment_method
        FROM staff_payments WHERE tenant_id = $1 AND payment_date = $2`,
          [tenantId, date],
        ),
        pool.query(
          `SELECT id, expense_date as date, category, description, amount, payment_method
        FROM expenses WHERE tenant_id = $1 AND expense_date = $2`,
          [tenantId, date],
        ),
      ]);

    const entries: {
      id: string;
      date: string;
      type: string;
      party: string;
      product?: string;
      debit: number;
      credit: number;
      method?: string;
    }[] = [];

    for (const r of sales.rows as Record<string, unknown>[]) {
      entries.push({
        id: r.id as string,
        date: r.date as string,
        type: 'Sale',
        party: (r.customer_name as string) || 'Walk-in',
        product: r.product_name as string,
        debit: Number(r.amount) || 0,
        credit: 0,
      });
    }
    for (const r of invoices.rows as Record<string, unknown>[]) {
      const isCash = r.invoice_kind === 'cash_income';
      entries.push({
        id: r.id as string,
        date: r.date as string,
        type: isCash ? 'Cash Income' : `Invoice${r.status === 'paid' ? ' (Paid)' : ''}`,
        party: (r.customer_name as string) || (isCash ? 'Cash income' : 'Customer'),
        product: r.invoice_number as string,
        debit: Number(r.amount) || 0,
        credit: 0,
      });
    }
    for (const r of distributions.rows as Record<string, unknown>[]) {
      entries.push({
        id: r.id as string,
        date: r.date as string,
        type: 'Distribution',
        party: r.party_name as string,
        product: r.product_name as string,
        debit: Number(r.amount) || 0,
        credit: 0,
      });
    }
    for (const r of purchases.rows as Record<string, unknown>[]) {
      entries.push({
        id: r.id as string,
        date: r.date as string,
        type: 'Purchase',
        party: r.party_name as string,
        product: r.product_name as string,
        debit: 0,
        credit: Number(r.amount) || 0,
      });
    }
    for (const r of vendorPayments.rows as Record<string, unknown>[]) {
      entries.push({
        id: r.id as string,
        date: r.date as string,
        type: 'Payment Received',
        party: r.party_name as string,
        debit: Number(r.amount) || 0,
        credit: 0,
        method: r.payment_method as string,
      });
    }
    for (const r of supplierPayments.rows as Record<string, unknown>[]) {
      entries.push({
        id: r.id as string,
        date: r.date as string,
        type: 'Payment Made',
        party: r.party_name as string,
        debit: 0,
        credit: Number(r.amount) || 0,
        method: r.payment_method as string,
      });
    }
    const typeLabels: Record<string, string> = {
      salary: 'Staff Salary',
      advance: 'Staff Advance',
      advance_repay: 'Advance Repaid',
      bonus: 'Staff Bonus',
      deduction: 'Staff Deduction',
    };
    for (const r of staffPays.rows as Record<string, unknown>[]) {
      const pType = r.payment_type as string;
      const isOutflow = ['salary', 'bonus', 'advance'].includes(pType);
      entries.push({
        id: r.id as string,
        date: r.date as string,
        type: typeLabels[pType] || 'Staff Payment',
        party: r.staff_name as string,
        debit: isOutflow ? 0 : Number(r.amount) || 0,
        credit: isOutflow ? Number(r.amount) || 0 : 0,
        method: r.payment_method as string,
      });
    }

    for (const r of expenseRows.rows as Record<string, unknown>[]) {
      entries.push({
        id: r.id as string,
        date: r.date as string,
        type: `Expense: ${r.category}`,
        party: (r.description as string) || (r.category as string),
        debit: 0,
        credit: Number(r.amount) || 0,
        method: r.payment_method as string,
      });
    }

    const totalDebit = entries.reduce((s, e) => s + e.debit, 0);
    const totalCredit = entries.reduce((s, e) => s + e.credit, 0);

    if (req.query.format === 'csv') {
      const csvStr = [
        'Type,Particulars,Debit,Credit',
        ...(entries as unknown as { type: string; particulars: string; debit: number; credit: number }[]).map(e =>
          [
            `"${e.type}"`,
            `"${(e.particulars || '').replace(/"/g, '""')}"`,
            `"${e.debit > 0 ? e.debit.toFixed(2) : ''}"`,
            `"${e.credit > 0 ? e.credit.toFixed(2) : ''}"`,
          ].join(','),
        ),
        `"TOTAL","",` + `"${totalDebit.toFixed(2)}","${totalCredit.toFixed(2)}"`,
      ].join('\r\n');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="day-book-${date}.csv"`);
      return res.send('﻿' + csvStr);
    }
    res.json({ date, entries, totalDebit, totalCredit, netFlow: totalDebit - totalCredit });
  } catch (err) {
    return handleApiError(req, res, err);
  }
});

// GSTR-3B Computation — output tax, ITC, net payable (estimate — not portal JSON)
router.get('/api/gstr3b/compute', async (req, res) => {
  try {
    const tenantId = req.headers['x-tenant-id'] as string;
    if (!tenantId) return res.status(401).json({ error: 'Tenant ID required' });
    const { month, year } = req.query;
    const m = Number(month) || new Date().getMonth() + 1;
    const y = Number(year) || new Date().getFullYear();
    const startDate = `${y}-${String(m).padStart(2, '0')}-01`;
    const endDate = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`;

    const sellerGstin =
      (
        (await pool.query('SELECT gst_number FROM tenants WHERE id = $1', [tenantId])).rows[0] as
          { gst_number?: string } | undefined
      )?.gst_number ||
      (
        (
          await pool.query(
            "SELECT gst_number FROM users WHERE tenant_id = $1 AND role IN ('Admin','Super Admin') LIMIT 1",
            [tenantId],
          )
        ).rows[0] as { gst_number?: string } | undefined
      )?.gst_number ||
      '';

    // Output — distribution (only gst_applied rows for taxable)
    const distRows = (
      await pool.query(
        `SELECT
         COALESCE(SUM(CASE WHEN COALESCE(pd.gst_applied,false) THEN ${DISTRIBUTION_TAX_SQL} ELSE 0 END),0) as total_tax,
         COALESCE(SUM(CASE WHEN COALESCE(pd.gst_applied,false) THEN ${DISTRIBUTION_TAXABLE_SQL} ELSE 0 END),0) as taxable_value,
         v.gst_number as buyer_gstin
       FROM product_distribution pd
       JOIN products p ON pd.product_id = p.id AND p.tenant_id = $1
       LEFT JOIN vendors v ON pd.vendor_id = v.id AND v.tenant_id = $1
       WHERE pd.tenant_id = $1 AND pd.distribution_date >= $2 AND pd.distribution_date < $3
       GROUP BY v.gst_number`,
        [tenantId, startDate, endDate],
      )
    ).rows as { total_tax: string; taxable_value: string; buyer_gstin: string | null }[];

    let distTax = 0,
      distTaxable = 0,
      distCgst = 0,
      distSgst = 0,
      distIgst = 0;
    for (const r of distRows) {
      const tax = Number(r.total_tax) || 0;
      const taxable = Number(r.taxable_value) || 0;
      distTax += tax;
      distTaxable += taxable;
      const split = splitGst(tax, sellerGstin, r.buyer_gstin);
      distCgst += split.cgst;
      distSgst += split.sgst;
      distIgst += split.igst;
    }

    // Output — GST-enabled standalone invoices only (non-GST bills stay in P&L, not taxable outward)
    const invRows = (
      await pool.query(
        `SELECT
           COALESCE(SUM(${INVOICE_TAXABLE_GST_SQL}), 0) as taxable,
           COALESCE(SUM(${INVOICE_TAX_GST_SQL}), 0) as tax,
           si.customer_gstin
         FROM standalone_invoices si
         WHERE si.tenant_id = $1 AND si.invoice_date >= $2 AND si.invoice_date < $3
           AND si.status NOT IN ('cancelled','draft')
           AND ${INVOICE_IS_GST_SQL}
         GROUP BY si.customer_gstin`,
        [tenantId, startDate, endDate],
      )
    ).rows as { taxable: string; tax: string; customer_gstin: string | null }[];

    let invTax = 0,
      invTaxable = 0,
      invCgst = 0,
      invSgst = 0,
      invIgst = 0;
    for (const r of invRows) {
      const tax = Number(r.tax) || 0;
      const taxable = Number(r.taxable) || 0;
      invTax += tax;
      invTaxable += taxable;
      const split = splitGst(tax, sellerGstin, r.customer_gstin);
      invCgst += split.cgst;
      invSgst += split.sgst;
      invIgst += split.igst;
    }

    // OWNER retail sales (sale_price treated exclusive — matches print)
    const salesRows = (
      await pool.query(
        `SELECT COALESCE(ps.sale_price, p.price) as sale_price, COALESCE(p.gst_rate, 18) as gst_rate
       FROM product_sales ps JOIN products p ON ps.product_id = p.id AND p.tenant_id = $1
       WHERE ps.tenant_id = $1 AND ps.purchase_date >= $2 AND ps.purchase_date < $3 AND ps.vendor_id = 'OWNER'`,
        [tenantId, startDate, endDate],
      )
    ).rows as { sale_price: number; gst_rate: number }[];
    let saleTax = 0,
      saleTaxable = 0;
    for (const r of salesRows) {
      const taxable = Number(r.sale_price) || 0;
      const tax = round2((taxable * (Number(r.gst_rate) || 18)) / 100);
      saleTaxable += taxable;
      saleTax += tax;
    }
    const saleSplit = splitGst(saleTax, sellerGstin, sellerGstin);

    // Credit notes reduce output; debit notes increase ITC-side adjustment (as additional tax liability on purchases)
    const cnRows = (
      await pool.query(
        `SELECT COALESCE(SUM(n.gst_amount),0) AS tax, v.gst_number
         FROM credit_debit_notes n
         LEFT JOIN vendors v ON v.id = n.vendor_id AND v.tenant_id = n.tenant_id
         WHERE n.tenant_id = $1 AND n.note_date >= $2 AND n.note_date < $3 AND n.note_type = 'credit'
         GROUP BY v.gst_number`,
        [tenantId, startDate, endDate],
      )
    ).rows as { tax: string; gst_number: string | null }[];
    let cnTax = 0,
      cnCgst = 0,
      cnSgst = 0,
      cnIgst = 0;
    for (const r of cnRows) {
      const tax = Number(r.tax) || 0;
      const split = splitGst(tax, sellerGstin, r.gst_number);
      cnTax += tax;
      cnCgst += split.cgst;
      cnSgst += split.sgst;
      cnIgst += split.igst;
    }
    const dnTax =
      Number(
        (
          await pool.query(
            "SELECT COALESCE(SUM(gst_amount),0) as t FROM credit_debit_notes WHERE tenant_id=$1 AND note_date >= $2 AND note_date < $3 AND note_type='debit'",
            [tenantId, startDate, endDate],
          )
        ).rows[0]?.t ?? 0,
      ) || 0;

    // ITC — forward-charge purchases only (RCM excluded from PURCHASE_TAX_SQL)
    const purchaseRows = (
      await pool.query(
        `SELECT COALESCE(SUM(${PURCHASE_TAX_SQL}),0) as total_itc,
              COALESCE(SUM(CASE WHEN COALESCE(pp.gst_applied,false) AND NOT COALESCE(pp.is_rcm,false) THEN ${PURCHASE_TAXABLE_SQL} ELSE 0 END),0) as taxable_value
       FROM product_purchases pp WHERE pp.tenant_id = $1 AND pp.purchase_date >= $2 AND pp.purchase_date < $3`,
        [tenantId, startDate, endDate],
      )
    ).rows[0] as { total_itc: string; taxable_value: string };

    // Reverse charge (3.1d) — liability + matching ITC when claimable
    const rcmRows = (
      await pool.query(
        `SELECT
           COALESCE(SUM(${PURCHASE_RCM_TAX_SQL}),0) as tax,
           COALESCE(SUM(${PURCHASE_RCM_TAXABLE_SQL}),0) as taxable,
           s.gst_number as supplier_gstin
         FROM product_purchases pp
         LEFT JOIN suppliers s ON pp.supplier_id = s.id AND s.tenant_id = $1
         WHERE pp.tenant_id = $1 AND pp.purchase_date >= $2 AND pp.purchase_date < $3
           AND COALESCE(pp.is_rcm, false) = true
         GROUP BY s.gst_number`,
        [tenantId, startDate, endDate],
      )
    ).rows as { tax: string; taxable: string; supplier_gstin: string | null }[];

    let rcmTax = 0,
      rcmTaxable = 0,
      rcmCgst = 0,
      rcmSgst = 0,
      rcmIgst = 0;
    for (const r of rcmRows) {
      const tax = Number(r.tax) || 0;
      const taxable = Number(r.taxable) || 0;
      rcmTax += tax;
      rcmTaxable += taxable;
      const split = splitGst(tax, sellerGstin, r.supplier_gstin);
      rcmCgst += split.cgst;
      rcmSgst += split.sgst;
      rcmIgst += split.igst;
    }

    const baseOutputTax = Math.max(0, distTax + invTax + saleTax - cnTax);
    const baseOutputTaxable = Math.max(0, distTaxable + invTaxable + saleTaxable);
    const baseItcPurchases = Number(purchaseRows.total_itc || 0);
    const folded = applyRcmToGstr3b({
      outputTax: baseOutputTax,
      outputTaxable: baseOutputTaxable,
      itcPurchases: baseItcPurchases,
      rcmTax,
      rcmTaxable,
    });
    const itcPurchases = folded.itcPurchases + dnTax;
    const totalItc = itcPurchases;
    // Liability for net = outward + reverse charge; keep output.* as outward-only for the 3.1 table
    const liabilityTax = folded.outputTax;
    const outputTax = baseOutputTax;
    const outputTaxable = baseOutputTaxable;
    const netPayable = Math.max(0, liabilityTax - totalItc);

    const outCgst = Math.max(0, distCgst + invCgst + saleSplit.cgst - cnCgst);
    const outSgst = Math.max(0, distSgst + invSgst + saleSplit.sgst - cnSgst);
    const outIgst = Math.max(0, distIgst + invIgst + saleSplit.igst - cnIgst);
    const itcCgst = Math.round((totalItc / 2) * 100) / 100;
    const itcSgst = Math.round((totalItc - itcCgst) * 100) / 100;
    const liabilityCgst = outCgst + rcmCgst;
    const liabilitySgst = outSgst + rcmSgst;
    const liabilityIgst = outIgst + rcmIgst;

    const gstr3bPayload = {
      period: { month: m, year: y },
      disclaimer: 'Internal estimate only — verify against books and GST portal before filing.',
      output: {
        taxableValue: Math.round(outputTaxable * 100) / 100,
        cgst: Math.round(outCgst * 100) / 100,
        sgst: Math.round(outSgst * 100) / 100,
        igst: Math.round(outIgst * 100) / 100,
        cess: 0,
        total: Math.round(outputTax * 100) / 100,
        creditNotesAdjusted: Math.round(cnTax * 100) / 100,
      },
      reverseCharge: {
        taxableValue: Math.round(folded.reverseChargeTaxable * 100) / 100,
        cgst: Math.round(rcmCgst * 100) / 100,
        sgst: Math.round(rcmSgst * 100) / 100,
        igst: Math.round(rcmIgst * 100) / 100,
        total: Math.round(folded.reverseChargeTax * 100) / 100,
      },
      itc: {
        cgst: itcCgst,
        sgst: itcSgst,
        igst: 0,
        total: Math.round(totalItc * 100) / 100,
        fromPurchases: Math.round(baseItcPurchases * 100) / 100,
        fromReverseCharge: Math.round(folded.reverseChargeTax * 100) / 100,
        fromExpenses: 0,
        debitNotesAdjusted: Math.round(dnTax * 100) / 100,
      },
      netPayable: {
        cgst: Math.round(Math.max(0, liabilityCgst - itcCgst) * 100) / 100,
        sgst: Math.round(Math.max(0, liabilitySgst - itcSgst) * 100) / 100,
        igst: Math.round(liabilityIgst * 100) / 100,
        total: Math.round(netPayable * 100) / 100,
      },
    };

    if (req.query.format === 'csv') {
      const p = gstr3bPayload;
      const r2 = (n: number) => (Math.round(n * 100) / 100).toFixed(2);
      const rows: (string | number)[][] = [
        ['Table', 'Description', 'Taxable Value', 'IGST', 'CGST', 'SGST', 'CESS'],
        [
          '3.1(a)',
          'Outward taxable supplies (other than zero rated, nil and exempted)',
          r2(p.output.taxableValue),
          r2(p.output.igst),
          r2(p.output.cgst),
          r2(p.output.sgst),
          '0.00',
        ],
        ['3.1(c)', 'Other outward supplies (nil rated, exempted)', '0.00', '0.00', '0.00', '0.00', '0.00'],
        [
          '3.1(d)',
          'Inward supplies (liable to reverse charge)',
          r2(p.reverseCharge.taxableValue),
          r2(p.reverseCharge.igst),
          r2(p.reverseCharge.cgst),
          r2(p.reverseCharge.sgst),
          '0.00',
        ],
        [
          '4(A)(5)',
          'All other ITC (inputs, input services, capital goods)',
          r2(p.itc.total),
          r2(p.itc.igst),
          r2(p.itc.cgst),
          r2(p.itc.sgst),
          '0.00',
        ],
        ['6.1', 'Net GST Payable', '', r2(p.netPayable.igst), r2(p.netPayable.cgst), r2(p.netPayable.sgst), '0.00'],
        ['', 'Total Net Payable', '', '', '', '', r2(p.netPayable.total)],
      ];
      const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\r\n');
      const filename = `GSTR3B-${m < 10 ? '0' : ''}${m}${y}.csv`;
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      return res.send('﻿' + csv);
    }

    res.json(gstr3bPayload);
  } catch (err) {
    return handleApiError(req, res, err);
  }
});

// ITC Ledger — period-wise register computed from purchases + RCM, overlaid with claim/reversal status
router.get('/api/itc/ledger', blockVendors, async (req: AuthRequest, res) => {
  try {
    const tenantId = req.headers['x-tenant-id'] as string;
    if (!tenantId) return res.status(401).json({ error: 'Tenant ID required' });

    const fy = Number(req.query.fy) || new Date().getFullYear();
    // Indian FY: April fy to March fy+1
    const months: { m: number; y: number; period: string }[] = [];
    for (let i = 0; i < 12; i++) {
      const m = ((3 + i) % 12) + 1; // Apr=4 .. Mar=3
      const y = i < 9 ? fy : fy + 1;
      months.push({ m, y, period: `${String(m).padStart(2, '0')}${y}` });
    }

    const rows = [];
    for (const { m, y, period } of months) {
      const startDate = `${y}-${String(m).padStart(2, '0')}-01`;
      const endDate = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`;

      // Forward-charge purchase ITC
      const purchItc = Number(
        (
          await pool.query(
            `SELECT COALESCE(SUM(${PURCHASE_TAX_SQL}),0) as v
             FROM product_purchases pp WHERE pp.tenant_id = $1 AND pp.purchase_date >= $2 AND pp.purchase_date < $3`,
            [tenantId, startDate, endDate],
          )
        ).rows[0]?.v ?? 0,
      );

      // RCM ITC
      const rcmItc = Number(
        (
          await pool.query(
            `SELECT COALESCE(SUM(${PURCHASE_RCM_TAX_SQL}),0) as v
             FROM product_purchases pp WHERE pp.tenant_id = $1 AND pp.purchase_date >= $2 AND pp.purchase_date < $3`,
            [tenantId, startDate, endDate],
          )
        ).rows[0]?.v ?? 0,
      );

      // Debit notes (increase ITC)
      const dnItc = Number(
        (
          await pool.query(
            `SELECT COALESCE(SUM(gst_amount),0) as v FROM credit_debit_notes
             WHERE tenant_id=$1 AND note_date >= $2 AND note_date < $3 AND note_type='debit'`,
            [tenantId, startDate, endDate],
          )
        ).rows[0]?.v ?? 0,
      );

      const available = round2(purchItc + rcmItc + dnItc);
      rows.push({
        period,
        month: m,
        year: y,
        purchaseItc: round2(purchItc),
        rcmItc: round2(rcmItc),
        debitNoteItc: round2(dnItc),
        available,
      });
    }

    // Overlay claim/reversal data
    const { rows: claims } = await pool.query(
      `SELECT period, claimed_amount, reversal_amount, reversal_reason, status, notes, updated_at
       FROM itc_claims WHERE tenant_id = $1`,
      [tenantId],
    );
    const claimMap = new Map(claims.map((c: Record<string, unknown>) => [String(c.period), c]));

    let cumBalance = 0;
    const ledger = rows.map(r => {
      const claim = claimMap.get(r.period) as Record<string, unknown> | undefined;
      const claimed = Number(claim?.claimed_amount ?? 0);
      const reversed = Number(claim?.reversal_amount ?? 0);
      const status = String(claim?.status ?? 'draft');
      const net = round2(r.available - reversed);
      cumBalance = round2(cumBalance + net - claimed);
      return {
        ...r,
        claimed: round2(claimed),
        reversed: round2(reversed),
        reversalReason: claim?.reversal_reason ?? null,
        net: round2(net),
        balance: cumBalance,
        status,
        notes: claim?.notes ?? null,
      };
    });

    res.json({ fy, ledger });
  } catch (err) {
    return handleApiError(req, res, err);
  }
});

// ITC claim/reversal for a period — admin only
router.put('/api/itc/claims/:period', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const tenantId = req.headers['x-tenant-id'] as string;
    if (!tenantId) return res.status(401).json({ error: 'Tenant ID required' });
    const period = String(req.params.period)
      .trim()
      .replace(/[^0-9]/g, '')
      .slice(0, 6);
    if (period.length < 5) return res.status(400).json({ error: 'Invalid period (MMYYYY)' });

    const { claimedAmount, reversalAmount, reversalReason, status, notes } = req.body as {
      claimedAmount?: number;
      reversalAmount?: number;
      reversalReason?: string;
      status?: string;
      notes?: string;
    };

    const validStatuses = ['draft', 'filed', 'confirmed'];
    if (status && !validStatuses.includes(status))
      return res.status(400).json({ error: `status must be one of: ${validStatuses.join(', ')}` });

    const { rows } = await pool.query(
      `INSERT INTO itc_claims (tenant_id, period, claimed_amount, reversal_amount, reversal_reason, status, notes, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
       ON CONFLICT (tenant_id, period)
       DO UPDATE SET
         claimed_amount = COALESCE($3, itc_claims.claimed_amount),
         reversal_amount = COALESCE($4, itc_claims.reversal_amount),
         reversal_reason = COALESCE($5, itc_claims.reversal_reason),
         status = COALESCE($6, itc_claims.status),
         notes = COALESCE($7, itc_claims.notes),
         updated_at = NOW()
       RETURNING *`,
      [
        tenantId,
        period,
        claimedAmount ?? 0,
        reversalAmount ?? 0,
        reversalReason ?? null,
        status ?? 'draft',
        notes ?? null,
      ],
    );

    await logAudit(
      pool,
      tenantId,
      'ITC Claim Updated',
      'itc_claim',
      period,
      `status=${status ?? 'draft'}, claimed=${claimedAmount ?? 0}`,
    );
    res.json(rows[0]);
  } catch (err) {
    return handleApiError(req, res, err);
  }
});

// GSTR-2B Reconciliation — upload JSON → match ops + Books purchases (+ local IMS actions)
router.post('/api/gstr2b/reconcile', blockVendors, async (req: AuthRequest, res) => {
  try {
    const tenantId = req.headers['x-tenant-id'] as string;
    if (!tenantId) return res.status(401).json({ error: 'Tenant ID required' });

    const twoBData = req.body as Record<string, unknown>;
    if (!twoBData) return res.status(400).json({ error: 'Upload GSTR-2B JSON from GST portal' });

    try {
      const result = await reconcileGstr2b(pool, tenantId, twoBData);
      const rtnprd = extractGstr2bRtnprd(twoBData);
      const actionMap = rtnprd ? await loadGstr2bImsActionMap(pool, tenantId, rtnprd) : new Map();
      const rows = mergeImsActionsIntoRows(result.rows, actionMap);
      res.json({ ...result, rows, rtnprd: rtnprd || null });
    } catch (err) {
      const status = (err as { status?: number }).status;
      if (status === 400) return res.status(400).json({ error: (err as Error).message });
      throw err;
    }
  } catch (err) {
    return handleApiError(req, res, err);
  }
});

// Local IMS-lite — list Accept/Hold/Reject for a return period
router.get('/api/gstr2b/ims-actions', blockVendors, async (req: AuthRequest, res) => {
  try {
    const tenantId = req.headers['x-tenant-id'] as string;
    if (!tenantId) return res.status(401).json({ error: 'Tenant ID required' });
    const rtnprd = String(req.query.rtnprd || '')
      .trim()
      .toUpperCase();
    if (!rtnprd) return res.status(400).json({ error: 'rtnprd query param required (e.g. 062025)' });
    const actions = await listGstr2bImsActions(pool, tenantId, rtnprd);
    res.json({ rtnprd, actions });
  } catch (err) {
    return handleApiError(req, res, err);
  }
});

// Local IMS-lite — upsert or clear Accept/Hold/Reject (no GST portal push)
router.put('/api/gstr2b/ims-actions', blockVendors, async (req: AuthRequest, res) => {
  try {
    const tenantId = req.headers['x-tenant-id'] as string;
    if (!tenantId) return res.status(401).json({ error: 'Tenant ID required' });
    const body = req.body as {
      rtnprd?: string;
      ctin?: string;
      invoiceNumber?: string;
      action?: string | null;
      note?: string | null;
    };
    const actionRaw = body.action;
    const action =
      actionRaw === null || actionRaw === '' || actionRaw === undefined
        ? null
        : isGstr2bImsAction(actionRaw)
          ? actionRaw
          : null;
    if (actionRaw != null && actionRaw !== '' && action === null) {
      return res.status(400).json({ error: 'action must be accept, hold, reject, or empty to clear' });
    }
    try {
      const result = await upsertGstr2bImsAction(pool, tenantId, {
        rtnprd: String(body.rtnprd || ''),
        ctin: String(body.ctin || ''),
        invoiceNumber: String(body.invoiceNumber || ''),
        action,
        note: body.note,
      });
      res.json(result);
    } catch (err) {
      const status = (err as { status?: number }).status;
      if (status === 400) return res.status(400).json({ error: (err as Error).message });
      throw err;
    }
  } catch (err) {
    return handleApiError(req, res, err);
  }
});

export default router;
