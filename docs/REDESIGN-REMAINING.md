# Remaining redesign work

This is the current planning checklist. Older checkpoints in REDESIGN-HANDOFF.md and BUSINESS-SCREEN-REDESIGN.md describe history, not an ordered backlog. A merged PR does not establish native or production readiness.

Work in `/Users/apple/personal/DG-ERP/.worktrees/redesign`. Preserve the original checkout and never commit the local node_modules symlink. Check main and PR status before starting.

## Delivery rule

Deliver a coherent workflow per PR: implementation, relevant failure handling, focused tests, visual review where practical, and updated notes. Do not split small styling changes across separate PRs. Keep destructive operations and real messages out of development verification; use mocked APIs or disposable companies.

## Previous batch: settings reliability (merged #586)

- [x] Prevent failed billing loads from exposing writable defaults; provide retry.
- [x] Preserve drafts on failed billing saves; guard concurrent saves and pending image reads.
- [x] Handle logo/signature read errors, cancellation and cleanup; permit selecting the same file again.
- [x] Separate bank-choice retry from the billing draft.
- [x] Extract backup preferences into a focused component with explicit save, pending protection, retained drafts, load retry and visible errors.
- [x] Preserve offline frequency constraints, optional email clearing and parent backup timestamps.
- [ ] Authenticated SettingsView integration, both themes and native file picker/preview review.
- [ ] Real backup/restore recovery on disposable data and physical devices.

## Previous batch: hospitality guest queue (merged #587)

- [x] Dedicated web reception workspace, desktop queue board and mobile list navigation with expandable arrival entry.
- [x] Token issue, call-next, direct call, seating, no-show and departure use the existing API contracts and server ordering.
- [x] Sequential refresh, stale-response cleanup, visible load/mutation errors and global pending-action protection.
- [x] Managed platform seating dialog, latest called-guest/table availability, keyboard dismissal and pending-close guard.
- [ ] Authenticated Host/Waiter/Admin role review, backend race validation and physical-device interaction.

## Remaining implementation batches

| Batch | Scope | Completion evidence |
| --- | --- | --- |
| Hospitality workflows | Guest queue adapted in current batch; floor/order entry, waiter, kitchen, parcels, menu, members and reports remain | Order lifecycle, role restrictions, keyboard/touch and printer checks with disposable data |
| Service and administration | Service-specific distribution, super-admin and tenant screens, Cash Book consistency | Tenant/branch boundaries, role matrix and workflow checks |
| Platform completion | Desktop/mobile analytics, remaining order headers and shared form presentation, consistency audit | Screen inventory reviewed across web, Electron and native phone; documented intentional sharing |
| Durable communication recovery | Tenant-scoped submission idempotency and recovery after reload; retain current UI safeguards | Lost-response/retry/reload/concurrency tests proving no duplicate campaign creation |

The current uncertain-campaign UI guard only lasts while its panel is mounted. It is not durable duplicate prevention. Cloud automatic-backup settings remain preferences only; there is no scheduled cloud job implemented by these UI changes.

## Verification and release batches

| Batch | Scope | Completion evidence |
| --- | --- | --- |
| Financial and operational parity | Invoice/quotation GST-on and non-GST, payment/returns, accounting, stock/pack/metal, imports/exports, reports and print output | End-to-end checks against disposable cloud/offline data; compare values and artifacts |
| Platform and accessibility | Both themes, narrow/wide screens, touch/keyboard, reduced motion, scanner/camera, native printing, offline synchronization | Authenticated browser and physical-device review, failure/reconnect checks |
| Release readiness | Windows/macOS packaging and signing, iOS/Android release builds, startup/resource measurements, authentication/authorization and tenant-isolation review | Reproducible builds and documented device/performance/security results |

## Completed presentation foundation

Landing/login branding, platform shells, major business ledgers and dialogs, Books reports/registers, customer care, user access, communications, identity/tax, appearance, billing and data-management controls have received redesign work. Some platform panels and shared form internals still use existing presentations. Recent settings styling PRs were not full authenticated/native validation.

Do not assign a completion percentage from PR count. Track the unchecked work and completion evidence above.

## Settings batch verification

Six checks passed with `PLAYWRIGHT_CHANNEL=chrome npx playwright test -c playwright.workspace.config.ts --grep 'settings reliability batch'`. TypeScript, scoped ESLint (only three existing SettingsView warnings), Prettier and whitespace checks passed. Narrow backup form screenshot reviewed. Browser fixtures use mocked APIs and simulated offline preferences, not native persistence or actual backups.

## Queue batch verification

Six focused mocked browser checks cover issue/call/seat/no-show/leave, initial and post-write refresh failures, draft retention, pending-dialog protection and stale availability. Web/desktop/light and mobile/dark screenshots reviewed. The fixtures simulate platform shells; no live guests/tables were changed. Parent application permission gates and backend policies were not modified. Ambiguous failed mutations are surfaced for review, not automatically repeated; durable idempotency and backend concurrent seating behavior are not established by these UI checks.

Next coherent implementation batch: hospitality floor and table-order workflow, including its related dialogs and failure handling. Keep the queue integration/native checks above on the verification backlog.

## Current batch: floor and table-order workflow

Managed platform dialogs now cover table editing and order entry. Wide web/desktop order content is arranged in two columns; mobile remains stacked. Existing floor shell/zone ordering, import/export and admin management remain. Menu load failure can retry without repeating the table-open mutation. Direct item/bill/payment/cancel actions guard pending requests and expose errors; membership work locks the parent dialog while pending. Modifier deselection preserves other selections. Billed orders no longer offer menu additions. Parent available-state detection closes billed orders only on an observed status transition. Floor reads no longer overlap and ignore results after unmount.

Four focused mocked browser checks cover table editing, menu recovery, modifier/quantity/note payloads, pending Escape protection, billing/payment, waiter restrictions, failed billing, queued item removal and cancellation. TypeScript, scoped lint, formatting and whitespace pass. No real financial/table changes performed. Native/printing, backend role/concurrency, CSV import, bulk management and full membership/discount integration remain unverified. Existing bulk operations have not received a complete pending/error audit.

Next coherent batch: kitchen and waiter ticket handling, keeping floor bulk-management and physical-device validation on the backlog. Floor presentation still uses the existing shell adaptations; complete app-folder ownership remains a platform-completion task.
