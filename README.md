# Dhandho — Business Management Software

Made in India, for Indian businesses. Multi-tenant cloud SaaS (+ on-prem desktop) covering inventory, purchases, distribution, billing, GST, accounts, and payroll. Multilingual: English, Hindi, Gujarati.

**Live**: [dhandho.app](https://dhandho.app)

---

## Business Types

Each tenant is provisioned as one of five types. The type controls which tabs are visible and how the UI labels them.

| Type | Who it's for |
|---|---|
| **Manufacturer** | Factories — full inventory + distribution + accounts |
| **Dealer / Wholesaler** | Wholesale traders — distribution-heavy, finance tracking |
| **Retail Shop** | Point-of-sale retail — sales, warranty, rewards |
| **Service / Consulting** | Service businesses — invoices, quotations, payroll |
| **Custom** | Tenant-specific setup, shown as "Custom (CompanyName)" |

---

## Features

| Module | What it does |
|---|---|
| **Inventory** | Products with auto-barcode, box/piece tracking, batch printing, CSV import/export, stock alerts, HSN auto-suggest, per-product GST inclusive/exclusive |
| **Purchases** | Supplier management, purchase batches, cost tracking, supplier payments, invoice number for GSTR-2B matching |
| **Distribution** | Distribute to vendors, batch-level payment, custom pricing, E-Invoice & E-Way Bill JSON, CSV import |
| **Standalone Invoices** | Non-inventory billing (services/jobs), 3 PDF presets, auto-numbering, status flow Draft→Sent→Paid |
| **Invoice Finance** | Partial payment tracking for standalone invoices — due/paid/balance per invoice |
| **Quotes & Orders** | Create quotations → WhatsApp share → take orders → fulfill to distribution |
| **Finance** | Vendor receivables, batch-level payments, age-wise outstanding, bulk WhatsApp reminders, payment PDF |
| **Accounts** | P&L, Balance Sheet, Cash Flow, Ledger, Day Book, Credit/Debit Notes — auto-generated |
| **Payroll** | Staff directory, salary/advance/bonus payments, WhatsApp notifications, CSV import |
| **Expenses** | 12 categories, P&L integration, ITC-eligible expense tracking |
| **Price Lists** | Vendor-wise + quantity slab pricing — auto-applied in distribution |
| **Reports** | Sales register, distribution register, outstanding, payment register, stock summary, GSTR-2B/3B |
| **Rewards** | Customer reward points — earn on sale, redeem with QR scan |
| **Warranty** | Serial-linked warranty tracking with expiry alerts |
| **Verification** | Barcode scan → product + warranty + customer history |
| **Bank Statements** | Upload ICICI/HDFC/SBI XLS or XLSX → auto-parse transactions, match UPI to vendors |
| **Analytics** | Revenue, collections, distribution, expenses, vendor balances — date-range filtered |

---

## Tech Stack

- **Frontend**: React 19, Vite 6, Tailwind CSS, Motion
- **Backend**: Node.js, Express 4, PostgreSQL 16
- **Multi-tenancy**: FORCE ROW LEVEL SECURITY on all 31 tenant tables; 4-layer isolation (JWT → pool.query override → setTenantContext → FORCE RLS)
- **Auth**: JWT (HS256, 24h), bcrypt
- **Desktop**: Electron (cloud wrapper + on-prem with embedded PostgreSQL)
- **Clients**: Responsive web + unified Desktop Electron (Online/Offline) + unified Cap phone (Online/Offline)
- **Hosting**: Render (cloud), self-hosted (on-prem)

---

## Run Locally

### Prerequisites
- Node.js 20+
- PostgreSQL 16

### Setup

```bash
git clone <repo>
cd DG-ERP
npm install

# Create database
createdb dhandho

# Secrets: copy the template and fill in your own values (never commit .env)
cp .env.example .env
# Edit .env — set DATABASE_URL, JWT_SECRET (≥32 chars), SUPER_ADMIN_EMAIL, SUPER_ADMIN_PASSWORD

# Start (server + frontend hot-reload)
npm run dev:all
```

Open `http://localhost:3000` — super admin at `/super-admin`.

### Security — secrets & rotation

- **Never commit** `.env`, `.env.local`, `.env.mobile`, or any file with real credentials. Only `.env.example` / `.env.mobile.example` (placeholders) belong in git.
- **Client bundle (`VITE_*`)**: only public-safe values (API origin, store URLs, app version). Never put `JWT_SECRET`, database URLs, GST passwords, or Logtail tokens in `VITE_*` vars — Vite embeds them in the browser.
- **No Supabase / Stripe / Mongo secrets** in this codebase today; if you add them later, service-role / secret keys stay server-side only.
- **If a secret was ever hardcoded or committed**, assume it is compromised: **rotate it immediately** (new `JWT_SECRET`, DB password, SA password, API keys). Old values can remain recoverable from git history even after the file is deleted.

### Production Build

```bash
npm run build   # builds frontend into dist/
npm start       # serves both API + static from port 3001
```

---

## Desktop Apps

One Electron installer (~180 MB). First launch picks **Online** (cloud) or **Offline** (on-prem). See [`electron/README.md`](electron/README.md).

```bash
npm run electron:desktop:dev
npm run build:electron:desktop:win   # → dhandho-desktop-win-x64.exe
npm run build:electron:desktop:mac   # → dhandho-desktop-mac-*.dmg
```

- **Online** — hosted ERP in a native window (company login / seats).
- **Offline** — embedded PostgreSQL + Express; license wizard; works offline after activation.

---


## Downloads page

Public URL: **`/download`**

| Section | What |
|---------|------|
| Phone | Unified Cap — Online/Offline picker; Offline uses `DG-SM-` |
| Desktop | Unified Electron Mac + Windows — Online/Offline picker |

---

## Super Admin

Accessible at `/admin` (or `/super-admin` depending on deploy) with the platform admin account.

| Section | What it manages |
|---|---|
| **Tenants** | Create / manage cloud tenants, business type, tabs |
| **On-Prem** | Issue license keys, track installations, push settings |
| **Analytics** | Revenue, tenant growth, plan distribution |
| **Guide** | In-app operator documentation |

---

## Documentation

| Doc | Contents |
|-----|----------|
| [`DEVELOPER.md`](DEVELOPER.md) | Architecture, routes, Electron, platforms |
| [`src/platforms/README.md`](src/platforms/README.md) | Shared, Electron, Service Mobile |
| [`electron/README.md`](electron/README.md) | Unified Desktop Electron |
| [`docs/PRODUCTION_ARCHITECTURE.md`](docs/PRODUCTION_ARCHITECTURE.md) | System diagram, scaling, infrastructure |
| [`docs/PRODUCTION_READINESS_2026.md`](docs/PRODUCTION_READINESS_2026.md) | Launch checklist, RPO/RTO, known gaps |
| [`docs/RUNBOOK.md`](docs/RUNBOOK.md) | On-call runbook — incidents, rollback, DB recovery |
| [`docs/FINAL_PRE_LAUNCH_AUDIT_2026.md`](docs/FINAL_PRE_LAUNCH_AUDIT_2026.md) | 30-section master audit — all findings and verdicts |
| [`engineering-academy/`](engineering-academy/) | Internal onboarding portal (Docusaurus) |
| Super Admin → **Guide** | Operator how-tos inside the product |

---

## Project Structure

```
apps/
  web/              — browser navigation and public landing page
  mobile/
    src/            — touch navigation and mobile analytics
    android/        — Gradle project and native tab bar
    ios/            — Xcode project and native tab bar
  desktop/
    src/            — module filter and desktop analytics
    macos/          — DMG packaging
    windows/        — Windows installer packaging
  api/              — Express routes, authorization, migrations and database

packages/
  design/           — workspace themes, navigation types and post-login video player
  domain/           — GST rounding and price calculations
  contracts/        — shared business record types
  api-client/       — HTTP requests and offline transport selection
  sync/             — synchronization status and subscriptions

src/features/       — business workflows shared by the platform interfaces
src/platforms/      — cloud and offline adapters, local database and synchronization
shared/             — additional domain rules used by the client and server
electron/           — Electron host, cloud connection and on-prem database
public/brand/       — offline-capable portrait and landscape sign-in films

docs/

tests/
  e2e_by_type.py
  cases/            — manual specs (e.g. super-admin.md)
```

---

## Database (38 tables)

**Tenant core**: `tenants`, `users`, `vendors`, `customers`, `categories`, `products`

**Inventory**: `product_inventory`, `product_purchases`, `product_sales`, `product_distribution`, `product_replacements`

**Finance**: `vendor_payments`, `supplier_payments`, `invoice_payments`, `standalone_invoices`, `expenses`, `banks`

**Supporting**: `warranties`, `rewards`, `reward_rules`, `redemption_settings`, `quotations`, `orders`, `price_lists`, `credit_debit_notes`, `staff_members`, `staff_payments`

**Platform**: `plans`, `super_admins`, `tenant_invoices`, `tenant_stats`, `audit_log`, `bill_settings`, `vendor_reminder_settings`, `password_reset_tokens`, `onprem_licenses`, `platform_config`


---

## License

Proprietary. All rights reserved.
