# Remaining redesign work

This is the current planning checklist. Older checkpoints in REDESIGN-HANDOFF.md and BUSINESS-SCREEN-REDESIGN.md describe history, not an ordered backlog. A merged PR does not establish native or production readiness.

Work in `/Users/apple/personal/DG-ERP/.worktrees/redesign`. Preserve the original checkout and never commit the local node_modules symlink. Check main and PR status before starting.

## Delivery rule

Deliver a coherent workflow per PR: implementation, relevant failure handling, focused tests, visual review where practical, and updated notes. Do not split small styling changes across separate PRs. Keep destructive operations and real messages out of development verification; use mocked APIs or disposable companies.

## Current batch: settings reliability

- [x] Prevent failed billing loads from exposing writable defaults; provide retry.
- [x] Preserve drafts on failed billing saves; guard concurrent saves and pending image reads.
- [x] Handle logo/signature read errors, cancellation and cleanup; permit selecting the same file again.
- [x] Separate bank-choice retry from the billing draft.
- [x] Extract backup preferences into a focused component with explicit save, pending protection, retained drafts, load retry and visible errors.
- [x] Preserve offline frequency constraints, optional email clearing and parent backup timestamps.
- [ ] Authenticated SettingsView integration, both themes and native file picker/preview review.
- [ ] Real backup/restore recovery on disposable data and physical devices.

## Remaining implementation batches

| Batch | Scope | Completion evidence |
| --- | --- | --- |
| Hospitality workflows | Floor, waiter, kitchen, queue, parcels, menu, members and reports; role-specific tablet/phone/desktop layouts | Order lifecycle, role restrictions, keyboard/touch and printer checks with disposable data |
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
