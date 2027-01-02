/**
 * Migration registry — all schema changes after v2.2.0 go here.
 *
 * Naming convention: NNNN_short_description (zero-padded, chronological).
 * Each migration runs exactly once and is recorded in schema_migrations.
 * initSchema() covers everything up to and including the entries below,
 * so only add migrations for changes not yet in initSchema.
 *
 * Example:
 *   { id: '0001_products_add_sku', up: `ALTER TABLE products ADD COLUMN IF NOT EXISTS sku TEXT` },
 */
import type { Migration } from './runner';

export const migrations: Migration[] = [
  /**
   * 0001 — standalone_invoices tenant safety (Phase 2 pre-tenant fix)
   *
   * Problems found:
   *   1. standalone_invoices.tenant_id is nullable — any insert without a tenant
   *      creates a floating invoice no tenant owns.
   *   2. invoice_payments FK references standalone_invoices(id) only — no tenant_id
   *      in the constraint, so a payment could be linked to another tenant's invoice.
   *
   * Fix:
   *   1. Enforce NOT NULL on standalone_invoices.tenant_id.
   *   2. Add UNIQUE(id, tenant_id) so a composite FK can reference it.
   *   3. Drop the old single-column FK and replace with a composite FK that
   *      enforces invoice_payments.tenant_id == standalone_invoices.tenant_id.
   */
  {
    id: '0001_standalone_invoices_tenant_safety',
    up: `
      -- Step 1: backfill any NULLs (should be zero rows in practice)
      -- Skip rows that can't be resolved; they'll fail the NOT NULL constraint below
      -- if any exist (indicating data corruption).

      -- Step 2: enforce NOT NULL
      ALTER TABLE standalone_invoices ALTER COLUMN tenant_id SET NOT NULL;

      -- Step 3: composite unique index (idempotent)
      CREATE UNIQUE INDEX IF NOT EXISTS uq_standalone_invoices_id_tenant
        ON standalone_invoices(id, tenant_id);

      -- Step 4: drop the old single-column FK (ignore if already removed)
      DO $$ BEGIN
        ALTER TABLE invoice_payments DROP CONSTRAINT IF EXISTS invoice_payments_invoice_fk;
      EXCEPTION WHEN undefined_object THEN NULL;
      END $$;

      -- Step 5: add composite FK — enforces cross-tenant payment safety at DB level
      DO $$ BEGIN
        ALTER TABLE invoice_payments
          ADD CONSTRAINT invoice_payments_invoice_tenant_fk
          FOREIGN KEY (invoice_id, tenant_id)
          REFERENCES standalone_invoices(id, tenant_id)
          ON DELETE RESTRICT;
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$;
    `,
  },

  /**
   * 0002 — book_voucher_entries/items orphan protection (Phase 2 pre-tenant fix)
   *
   * book_voucher_entries and book_voucher_items have no FK to book_vouchers.
   * A partial delete or direct DB manipulation could leave orphaned entries.
   * Adding ON DELETE CASCADE ensures entries/items are always cleaned up
   * when a voucher is deleted.
   */
  {
    id: '0002_book_voucher_entries_fk',
    up: `
      -- Clean up orphaned entries before adding FK — production Neon DB had orphaned
      -- book_voucher_entries rows (voucher_id references non-existent book_vouchers).
      -- This caused the original migration to fail at boot with FK violation.
      DELETE FROM book_voucher_entries
      WHERE voucher_id IS NOT NULL
        AND voucher_id NOT IN (SELECT id FROM book_vouchers);

      DELETE FROM book_voucher_items
      WHERE voucher_id IS NOT NULL
        AND voucher_id NOT IN (SELECT id FROM book_vouchers);

      -- book_voucher_entries → book_vouchers cascade
      DO $$ BEGIN
        ALTER TABLE book_voucher_entries
          ADD CONSTRAINT bve_voucher_fk
          FOREIGN KEY (voucher_id) REFERENCES book_vouchers(id) ON DELETE CASCADE;
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$;

      -- book_voucher_items → book_vouchers cascade
      DO $$ BEGIN
        ALTER TABLE book_voucher_items
          ADD CONSTRAINT bvi_voucher_fk
          FOREIGN KEY (voucher_id) REFERENCES book_vouchers(id) ON DELETE CASCADE;
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$;
    `,
  },

  /**
   * 0003 — Performance indexes for notification digest queries (Phase 2)
   *
   * buildDigests() runs 6 sequential pool.query() calls per /api/notifications
   * request. Without compound indexes, each fires a full tenant partition scan.
   */
  {
    id: '0003_notification_digest_indexes',
    up: `
      CREATE INDEX IF NOT EXISTS idx_pl_tenant_valid_to
        ON price_lists(tenant_id, valid_to) WHERE is_active = true;

      CREATE INDEX IF NOT EXISTS idx_quotations_tenant_valid_until
        ON quotations(tenant_id, status, valid_until);

      CREATE INDEX IF NOT EXISTS idx_warranties_tenant_status_expiry
        ON warranties(tenant_id, status, expiry_date);

      CREATE INDEX IF NOT EXISTS idx_vendor_payments_date
        ON vendor_payments(tenant_id, payment_date);
    `,
  },

  {
    id: '0004_whatsapp_web_sessions',
    up: `
      CREATE TABLE IF NOT EXISTS whatsapp_web_sessions (
        tenant_id TEXT PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
        auth_state JSONB NOT NULL DEFAULT '{}',
        phone_number TEXT,
        connected_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `,
  },

  {
    id: '0005_job_orders',
    up: `
      CREATE TABLE IF NOT EXISTS job_orders (
        id TEXT NOT NULL,
        tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        job_number TEXT NOT NULL,
        client_name TEXT NOT NULL,
        client_phone TEXT,
        client_id TEXT,
        description TEXT NOT NULL,
        material TEXT,
        material_qty NUMERIC(10,2) DEFAULT 1,
        material_unit TEXT DEFAULT 'pcs',
        status TEXT NOT NULL DEFAULT 'received',
        received_date DATE NOT NULL DEFAULT CURRENT_DATE,
        promised_date DATE,
        completed_date DATE,
        delivered_date DATE,
        estimated_amount NUMERIC(12,2),
        final_amount NUMERIC(12,2),
        gst_rate NUMERIC(5,2) DEFAULT 18,
        invoice_id TEXT,
        notes TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW(),
        PRIMARY KEY (id, tenant_id)
      );
      CREATE INDEX IF NOT EXISTS idx_job_orders_tenant ON job_orders(tenant_id, status);
      CREATE INDEX IF NOT EXISTS idx_job_orders_client ON job_orders(tenant_id, client_name);
    `,
  },

  {
    id: '0006_payroll_expense_source',
    up: `
      ALTER TABLE expenses ADD COLUMN IF NOT EXISTS source_type TEXT;
      ALTER TABLE expenses ADD COLUMN IF NOT EXISTS source_id TEXT;
      CREATE UNIQUE INDEX IF NOT EXISTS uq_expenses_tenant_source
        ON expenses (tenant_id, source_type, source_id)
        WHERE source_type IS NOT NULL AND source_id IS NOT NULL;
    `,
  },

  {
    id: '0007_job_orders_rls',
    up: `
      ALTER TABLE job_orders ENABLE ROW LEVEL SECURITY;
      ALTER TABLE job_orders FORCE ROW LEVEL SECURITY;
      DO $$ BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_policies
          WHERE tablename = 'job_orders' AND policyname = 'job_orders_tenant_isolation'
        ) THEN
          CREATE POLICY job_orders_tenant_isolation ON job_orders
            USING (tenant_id = current_setting('app.tenant_id', true))
            WITH CHECK (tenant_id = current_setting('app.tenant_id', true));
        END IF;
      END $$;
    `,
  },

  /**
   * 0008 — Cash Book vertical: multi-branch daily in/out ledger.
   *
   * branches: one row per branch inside a tenant. users.branch_id scopes a staff
   * login to one branch (NULL = head office, sees all). expenses gains branch_id
   * and direction ('in' = money earned, 'out' = expense) so income and expense
   * entries share one table and the existing list/filter UI.
   */
  {
    id: '0008_cashbook_branches',
    up: `
      CREATE TABLE IF NOT EXISTS branches (
        id TEXT NOT NULL,
        tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        PRIMARY KEY (id, tenant_id)
      );
      CREATE INDEX IF NOT EXISTS idx_branches_tenant ON branches(tenant_id);

      ALTER TABLE users ADD COLUMN IF NOT EXISTS branch_id TEXT;

      ALTER TABLE expenses ADD COLUMN IF NOT EXISTS branch_id TEXT;
      ALTER TABLE expenses ADD COLUMN IF NOT EXISTS direction TEXT NOT NULL DEFAULT 'out';
      CREATE INDEX IF NOT EXISTS idx_expenses_tenant_branch_date ON expenses(tenant_id, branch_id, expense_date);

      -- Composite FK: an expense can only point at a branch in the same tenant.
      DO $$ BEGIN
        ALTER TABLE expenses
          ADD CONSTRAINT expenses_branch_tenant_fk
          FOREIGN KEY (branch_id, tenant_id)
          REFERENCES branches(id, tenant_id)
          ON DELETE RESTRICT;
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$;

      ALTER TABLE branches ENABLE ROW LEVEL SECURITY;
      ALTER TABLE branches FORCE ROW LEVEL SECURITY;
      DO $$ BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_policies
          WHERE tablename = 'branches' AND policyname = 'branches_tenant_isolation'
        ) THEN
          CREATE POLICY branches_tenant_isolation ON branches
            USING (tenant_id = current_setting('app.tenant_id', true))
            WITH CHECK (tenant_id = current_setting('app.tenant_id', true));
        END IF;
      END $$;
    `,
  },

  /**
   * 0009 — Cash Book: who entered each entry. expenses.created_by → users(id, tenant_id)
   * (composite FK; users are anonymized on delete, never removed, so RESTRICT is safe).
   */
  {
    id: '0009_expenses_created_by',
    up: `
      ALTER TABLE expenses ADD COLUMN IF NOT EXISTS created_by TEXT;
      CREATE INDEX IF NOT EXISTS idx_expenses_tenant_created_by ON expenses(tenant_id, created_by);
      DO $$ BEGIN
        ALTER TABLE expenses
          ADD CONSTRAINT expenses_created_by_tenant_fk
          FOREIGN KEY (created_by, tenant_id)
          REFERENCES users(id, tenant_id)
          ON DELETE RESTRICT;
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$;
    `,
  },

  /**
   * 0010 — Cross-branch view: branch users may be granted visibility into specific other branches.
   * visible_branch_ids is a TEXT[] of branch IDs (excluding own branch). NULL/empty = own branch only.
   * Writes stay locked to users.branch_id; only reads widen via ANY(visible_branch_ids).
   */
  {
    id: '0010_visible_branch_ids',
    up: `
      ALTER TABLE users ADD COLUMN IF NOT EXISTS visible_branch_ids TEXT[] DEFAULT NULL;
      CREATE INDEX IF NOT EXISTS idx_users_visible_branch_ids ON users USING GIN (visible_branch_ids);
    `,
  },
];
