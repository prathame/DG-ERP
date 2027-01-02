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

| Batch                          | Scope                                                                                                                                                                                                                                                                    | Completion evidence                                                                             |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| Hospitality workflows          | Queue, floor/order dialogs, kitchen/table service and parcel counter adapted; menu and memberships merged; reports and floor bulk-management adapted in the current batch; authenticated/native integration and remaining floor presentation ownership still need review | Order lifecycle, role restrictions, keyboard/touch and printer checks with disposable data      |
| Service and administration     | Service-specific distribution and remaining super-admin/tenant screens; Cash Book merged, cloud seat panel adapted in current batch                                                                                                                                      | Tenant/branch boundaries, role matrix and workflow checks                                       |
| Platform completion            | Desktop/mobile analytics, remaining order headers and shared form presentation, consistency audit                                                                                                                                                                        | Screen inventory reviewed across web, Electron and native phone; documented intentional sharing |
| Durable communication recovery | Tenant-scoped submission idempotency and recovery after reload; retain current UI safeguards                                                                                                                                                                             | Lost-response/retry/reload/concurrency tests proving no duplicate campaign creation             |

The current uncertain-campaign UI guard only lasts while its panel is mounted. It is not durable duplicate prevention. Cloud automatic-backup settings remain preferences only; there is no scheduled cloud job implemented by these UI changes.

## Verification and release batches

| Batch                            | Scope                                                                                                                                                    | Completion evidence                                                                   |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Financial and operational parity | Invoice/quotation GST-on and non-GST, payment/returns, accounting, stock/pack/metal, imports/exports, reports and print output                           | End-to-end checks against disposable cloud/offline data; compare values and artifacts |
| Platform and accessibility       | Both themes, narrow/wide screens, touch/keyboard, reduced motion, scanner/camera, native printing, offline synchronization                               | Authenticated browser and physical-device review, failure/reconnect checks            |
| Release readiness                | Windows/macOS packaging and signing, iOS/Android release builds, startup/resource measurements, authentication/authorization and tenant-isolation review | Reproducible builds and documented device/performance/security results                |

## Completed presentation foundation

Landing/login branding, platform shells, major business ledgers and dialogs, Books reports/registers, customer care, user access, communications, identity/tax, appearance, billing and data-management controls have received redesign work. Some platform panels and shared form internals still use existing presentations. Recent settings styling PRs were not full authenticated/native validation.

Do not assign a completion percentage from PR count. Track the unchecked work and completion evidence above.

## Settings batch verification

Six checks passed with `PLAYWRIGHT_CHANNEL=chrome npx playwright test -c playwright.workspace.config.ts --grep 'settings reliability batch'`. TypeScript, scoped ESLint (only three existing SettingsView warnings), Prettier and whitespace checks passed. Narrow backup form screenshot reviewed. Browser fixtures use mocked APIs and simulated offline preferences, not native persistence or actual backups.

## Queue batch verification

Six focused mocked browser checks cover issue/call/seat/no-show/leave, initial and post-write refresh failures, draft retention, pending-dialog protection and stale availability. Web/desktop/light and mobile/dark screenshots reviewed. The fixtures simulate platform shells; no live guests/tables were changed. Parent application permission gates and backend policies were not modified. Ambiguous failed mutations are surfaced for review, not automatically repeated; durable idempotency and backend concurrent seating behavior are not established by these UI checks.

Floor/table-order work merged in #588; kitchen/table service merged in #589. Keep the queue integration/native checks above on the verification backlog.

## Previous batch: floor and table-order workflow (merged #588)

Managed platform dialogs now cover table editing and order entry. Wide web/desktop order content is arranged in two columns; mobile remains stacked. Existing floor shell/zone ordering, import/export and admin management remain. Menu load failure can retry without repeating the table-open mutation. Direct item/bill/payment/cancel actions guard pending requests and expose errors; membership work locks the parent dialog while pending. Modifier deselection preserves other selections. Billed orders no longer offer menu additions. Parent available-state detection closes billed orders only on an observed status transition. Floor reads no longer overlap and ignore results after unmount.

Four focused mocked browser checks cover table editing, menu recovery, modifier/quantity/note payloads, pending Escape protection, billing/payment, waiter restrictions, failed billing, queued item removal and cancellation. TypeScript, scoped lint, formatting and whitespace pass. No real financial/table changes performed. Native/printing, backend role/concurrency, CSV import, bulk management and full membership/discount integration remain unverified. Existing bulk operations have not received a complete pending/error audit.

Floor presentation still uses existing shell adaptations; complete app-folder ownership, bulk-management reliability and physical-device validation remain on the backlog.

## Previous batch: kitchen and table service (merged #589)

App-owned web kitchen lanes, desktop dispatch controls and mobile preparation-stage navigation share the existing ticket controller and API statuses. Table service uses app-owned layouts, search, cleaning filters and guarded bulk cancellation with an explicit table snapshot. Sequential reads, pending-write protection, visible failures and refresh recovery are in place. Four mocked checks passed before merge. This parcel batch corrects desktop toolbar overlap found in visual review and adds kitchen heading typography; the desktop service check passed again.

## Previous batch: parcel pickup counter (merged #590)

Dedicated web split view, desktop order ledger and mobile list/detail navigation wrap the shared parcel controller. Creation and item-entry dialogs now use AppModal, labelled fields, pending-close guards and retained failed drafts. Order/menu reads ignore superseded results and offer retry. List polling uses the shared sequential feed; direct writes use a synchronous pending guard, surface errors and refresh the list. Failed writes on a selected order also reload its detail before retry. Quantity validation and required modifiers are preserved. Queued-item removal, billing, payment, single cancellation and admin bulk cancellation retain existing API contracts and role conditions. Confirmation captures bulk IDs, checks their current availability and reports partial failures. Membership work locks parent interaction while pending.

Four focused mocked parcel checks cover failed creation/draft retention, item payloads, pending Escape, billing/payment, mobile detail retry/navigation/search, waiter restrictions, admin partial bulk cancellation, failed-billing detail recovery, queued removal and empty-order cancellation. The desktop service regression check also passes. TypeScript, scoped lint, formatting and whitespace checks pass. Web/light and mobile/dark parcel screenshots and corrected desktop service screenshot reviewed; all API operations were mocked.

Limits: these are browser fixtures simulating platform shells, not authenticated Electron/Capacitor runs. Full membership/discount integration, native printing, backend permissions/concurrent updates and offline synchronization remain unverified. Failed mutations are never automatically replayed; a failed create may have reached the server, so operators must review the refreshed list before retrying. Durable server idempotency is not added. Parcel detail is refreshed on selection/retry and after failed mutations, not continuously synchronized from other operators.

Menu/catalog management follows below. Keep service/admin, platform completion and the verification/release batches above on the backlog.

## Previous batch: hospitality menu management (merged #591)

App-owned category/catalog layouts provide a web category rail, denser desktop catalog and mobile expandable categories with single-column dishes. Shared modifier-group content retains existing API behavior. Added dish name/description search, availability filtering, labelled icon actions and selected category states. Deleting the selected category resets to All dishes after a successful refresh.

Dish/category/group/option editors and delete confirmations now use managed platform dialogs. A synchronous pending guard prevents duplicate writes, locks pending dialog dismissal and retains failed drafts with inline errors. Reads ignore unmounted results; load failures block editing and offer retry. Blank dish prices are rejected while explicit zero prices remain valid. Optional member prices remain nullable; sort order and selection limits validate whole numbers, and signed option price adjustments remain supported.

CSV schemas and exports are retained. Menu/modifier imports guard pending submission and closing. Transport failures return an explicit uncertain outcome; CsvImport supports this opt-in result without claiming that no records were saved, and directs users to close and review the refreshed catalog before importing again. Other import result behavior is unchanged.

Verification: three mocked browser checks passed for catalog retry/search/filtering, exact dish payloads/failed draft retention/pending Escape, mobile category create/delete recovery, and desktop group/option numeric validation. Screenshots reviewed for web/light, mobile/dark and desktop modifier management. A fourth focused check passed for pending import dismissal and uncertain-result handling. TypeScript, scoped ESLint, formatting and whitespace checks passed. No real catalog writes were performed.

Limits: native file pickers, actual downloaded export contents, XLS/XLSX formats, authenticated role/tenant enforcement, backend deletion cascades, concurrent operators and real pricing/membership integration remain unverified. Failed writes are not automatically replayed; durable server idempotency is not introduced. Shared CsvImport retains its existing general presentation and accessibility limitations beyond the named close control and uncertainty message added here.

Memberships follow below; keep financial/native/accessibility/release verification as separate completion requirements.

## Previous batch: membership plans and directory (merged #592)

App-owned layouts provide a web directory grid, desktop controls/sidebar with member rows, and a mobile card directory. Summary counts and status filters use server-provided currently_active; no client date/eligibility or renewal calculation was introduced. Name/phone/plan search is labelled, inactive plan choices are identified, and existing selection/permission/API rules are preserved.

Plan and member editors use managed dialogs with labelled fields, validation, inline errors, retained failed drafts and pending-close/write protection. Blank fees/discounts no longer silently become zero; explicit zero remains allowed. Enrollment and member editing keep their existing payloads and status semantics. Renewals now require confirmation showing the member, current plan and validity end. Failed renewal/delete confirmations block immediate retry until closed; closing refreshes the registry for review. Plan deletion retains backend enforcement that no members may use the plan, and switches from editor to confirmation without nested focus traps. Plan import uses the existing CSV schema with pending guards and opt-in uncertain-result reporting.

Five focused mocked browser checks passed: plan load recovery/numeric validation/failed drafts/pending Escape; mobile enrollment and status payloads/server-validity filters; renewal confirmation and uncertain-response protection; plan deletion rejection with a single managed dialog; and guarded plan import with uncertainty reporting. Mobile enrollment timed out once and passed on its focused rerun. TypeScript and scoped lint passed; formatting and whitespace checks passed. Web/light, desktop and mobile/dark screenshots reviewed. Native file pickers/export artifacts, authenticated role/tenant checks, real order-time membership pricing, backend date arithmetic/concurrency, and physical-device behavior remain unverified. No durable server idempotency added; operators must review refreshed data after uncertain writes. The general CSV import presentation remains shared.

Operational reports and floor bulk-management follow below. Service/admin/Cash Book, platform completion and verification/release requirements remain.

## Previous batch: operational reports and floor management (merged #593)

Hospitality analytics now separates selected-period sales from live service counts, including waiting parties and cleaning tables. Accounts summary uses shared report metrics/ledgers with app-owned web, desktop sidebar and mobile card layouts. Currency displays preserve paise; no server totals, tax rules or backend query definitions changed. Daily sales CSV export uses the current snapshot and is disabled without valid report data. Superseded period responses are ignored; switching periods hides stale figures instead of relabelling them. Sequential analytics refresh retains the last successful live snapshot with a visible error if polling fails; initial failures show no fabricated zero totals. Accounts failures offer retry.

Floor reads use the shared sequential feed. Admin single/bulk deletion and bulk cancellation now use managed confirmations with the exact table names/zones captured at opening, synchronous pending-write protection, pending-close guards, current availability validation and partial-result notices. Table editing retains drafts and reports failed saves inline. Table imports have pending guards and uncertain-result reporting; backend skips/restrictions remain authoritative. Existing waiter restrictions/order entry/modifiers/billing/payment flows are preserved.

Verification: nine focused mocked browser checks passed, including all four existing floor-order regressions plus report period races, paise/ledger rendering, mobile failed-load recovery, export initiation, desktop live metrics, guarded bulk cancellation/partial outcomes and bulk-delete failure/refresh recovery. TypeScript, scoped ESLint, formatting and whitespace passed. Web/light, desktop and mobile/dark screenshots reviewed. No live table or financial mutations performed.

Limits: export download initiation/filename tested, not parsed file contents or native sharing. Floor CSV imports/single-delete integration, authenticated role/tenant/backend concurrency, actual report query reconciliation, device polling/offline synchronization and native printing remain unverified. Table IDs do not identify an immutable order revision: the server must enforce concurrent order changes. No durable mutation idempotency added. Floor still uses shared shell adaptations; remaining app-folder ownership is in platform completion.

Cash Book follows below. Hospitality UI implementation has progressed through its major workflows; this does not close the integration/native/financial verification backlog.

## Previous batch: Cash Book workflow (merged #594)

App-owned web ledger, desktop filter/summary sidebar and mobile entry cards share the existing Cash Book controller and contracts. Head office remains read-only for entries; branch staff are scoped to their assigned branch, and only the existing admin roles manage branches. Entries and summary are loaded as a matching snapshot; superseded date/branch results cannot replace current data. Invalid date ranges block fetching. Failed loads show recovery controls instead of zero totals. Branch-name failures have independent retry.

Entry creation, entry deletion and branch management now use managed dialogs, synchronous pending guards, blocked pending dismissal, visible errors and retained failed drafts. Delete confirmation identifies the entry amount/date or warns about branch-user unassignment. Branch deletion switches between management and confirmation without nested dialogs; server restrictions remain unchanged. Amounts preserve paise. The former Balance label is now Net movement because it represents selected-period inflow minus outflow, without opening balances. Date defaults now consistently use the local calendar rather than mixing UTC today with local month start.

Verification: five mocked workflow checks passed for head-office read-only access and branch-response races, branch-scoped create payloads/failed drafts/pending Escape, guarded entry deletion, branch load/create/delete recovery and empty/error handling. Web/light, desktop and mobile/dark screenshots reviewed. A fixed-clock Asia/Kolkata boundary check verifies local dates for report and entry defaults. TypeScript, scoped ESLint, formatting and whitespace checks passed. No real cash entries or branches changed.

Limits: authenticated backend branch/tenant/role enforcement, financial reconciliation against real report queries, concurrent branch reassignment/deletion, native interaction and offline synchronization remain unverified. The user/session remains the authority for branch assignment; no authentication or accounting rules were changed. No durable server idempotency added, so uncertain saves require reviewing refreshed records before retrying.

Cloud seat administration follows below. Platform completion and financial/native/release verification remain open.

## Previous batch: cloud user/device-seat administration (merged #595)

ServiceCloudSeatsPanel now uses workspace surfaces, user search, labelled create/reset/notification controls, selected access-mode semantics and touch-sized actions. The administrative panel remains a shared responsive presentation; dedicated app-folder ownership is not claimed. Tenant changes remount the workspace so old user drafts, reset links and results cannot be displayed under another tenant. Load failures block actions and offer retry instead of exposing writable defaults. Refreshes preserve unsaved slot and WhatsApp drafts; successful targeted saves clear only that user's draft.

All mutation paths have a synchronous pending guard and disabled controls. Slot counts validate integers in the existing 0–20 range. User deletion and device unbinding use managed confirmations with pending-close protection and failed-attempt review. Reset-link and notification dialogs are managed; notification errors retain drafts, and clipboard success is reported only after a successful copy. Stored WhatsApp access tokens are no longer placed into editable fields or resent when only the phone ID/permission changes. Existing API contracts, plan caps, mobile-feature policy and parent permission gates remain unchanged.

Five focused mocked checks cover load retry/access changes/dirty-draft preservation, numeric slot validation and WhatsApp payloads, guarded device/user removal, notification failure retention, tenant switching, reset-link copy failure, user caps and user-creation recovery. Wide/narrow screenshots reviewed. TypeScript, scoped lint, formatting and whitespace pass. No live users/devices were modified; reset/notification endpoints and clipboard failures were mocked. The additional Cash Book fixed-clock Asia/Kolkata check passed and is included here because #594 had already merged.

Limits: authenticated super-admin authorization/tenant isolation, actual password-reset redemption, notifications, device claims, company session locking, native shells and offline behavior remain unverified. Parent tenant screens, other admin workflows and service-specific distribution still need review. Failed requests are not auto-replayed; durable server idempotency is not introduced. Test placeholders are not real credentials.

Next coherent batch: tenant lifecycle and plan/subscription administration, or service-specific distribution after inspecting its existing platform-owned components. Keep remaining platform completion and release/security/financial verification separate from presentation progress.

## Previous priority: mobile navigation and form clearance (merged #596)

Branch `codex/mobile-dialog-navigation-fix`, based on merged #595 (`63cc63c3`). The user supplied an Android screenshot showing a category form hidden behind an oversized native bottom bar. Native navigation is a view above the WebView, so CSS z-index alone cannot solve that overlap.

- Android tab content now has a bounded 64dp height plus the navigation-system inset, replacing the 80dp-plus-inset minimum with wrap-content sizing. Browser navigation uses a 56px content height; native content clearance reserves 64px plus the safe inset.
- Native tab visibility follows visible dialogs (including nested and older role-labelled dialogs), and the visual viewport keyboard reduction. Closing the last dialog restores tabs when the keyboard is no longer reducing the viewport. Native setItems no longer makes hidden bars visible while updating items.
- AppModal renders through a body portal, escaping transformed/overflow-clipped page containers. All its platform frames use the visual viewport height/offset, so keyboard resizing constrains the scrollable form body and keeps footer actions accessible. Browser bottom navigation also hides while dialog markup is mounted.
- No business rules, form payloads or navigation destinations changed.

Verification: three focused browser checks passed with a mocked Capacitor tab bridge (nested visibility/restoration, long-form scrolling/footer at a simulated 360px keyboard viewport, compact browser navigation). Four existing Menu workflow checks passed, including mobile category creation/deletion. Existing focus trapping and mobile/desktop dialog-frame checks passed. TypeScript, scoped ESLint and whitespace checks passed. Short-form and simulated-keyboard screenshots reviewed. Two initial geometry assertions sampled the opening animation; changed these to wait for settled bounds and the final focused run passed.

Limits: browser tests cannot validate native bar rendering, actual keyboard/IME behavior, large text, Android gesture/three-button insets or iPhone safe areas. Android SDK is not installed at the standard local location; no Android/iOS native build or device run was performed. The native height/initial-visibility changes require rebuilding and installing the app; a web-only update is insufficient. Unmanaged overlays without dialog semantics are not covered by dialog detection. Confirm on an Android device and iPhone before release, then resume tenant lifecycle and plan/subscription administration.

## Current priority: Cash Book navigation and notification-only expiry reminders

Branch `codex/cashbook-navigation-notices`, based on #596 (`55ce6a9a`). Cash Book was missing from mobile_features keys and mobile primary destinations, leaving online phone users with only Settings/More. Added its preset-derived grant, checkbox option, label and native icon; existing payloads without the new key inherit the Cash Book preset. Explicit mobile false, user permission denial and tenant tab visibility restrictions remain authoritative. Accounts permission stays relevant in user administration when Cash Book is visible because its APIs use that permission.

Restored sessions and new logins select the business home (Cash Book for cashbook tenants, Analytics otherwise). Navigation fallback and mobile Back use the same destination. Removed the subscription/trial expiry banner from the shared shell across web/desktop/mobile; the existing role-gated server notification feed remains unchanged. Notifications now use the existing portal, with phone-width bounds to prevent clipping.

Verification: 70 focused pure unit checks passed (mobile features, workspace destinations, tab presets, access rules), using an isolated temporary Vitest configuration without database setup. Three mocked real-App shell checks passed in web, desktop and mobile modes: Cash Book opening, mobile primary destination, absence of the expiry banner, reminder in the notification panel and panel horizontal bounds. Initial shell fixture used the wrong cash-summary response; corrected it to the existing API contract. TypeScript passed; scoped lint has no errors and six existing App hook-dependency warnings. Screenshots reviewed; formatting/whitespace checked. No live tenants, subscriptions, device claims or financial data changed.

Limits: browser platform simulation does not verify installed native apps or real authentication/tenant permissions. Explicitly disabled Cash Book grants are not overridden. Subscription enforcement and feed role policy are unchanged; removing the banner does not extend subscription access. Rebuild/release the mobile/web assets and verify the affected Cash Book tenant. Then continue the mobile usability sweep before remaining tenant/plan administration.

### Follow-up in PR #597: branch administration belongs in Settings

Moved branch creation/deletion out of the Cash Book controller into Settings → Branches. The ledger keeps branch selection, names and entry/report behavior; it contains no branch mutation calls or administration launcher. Cash Book administrator roles retain access through the Settings module; staff do not get that section. Web has a dedicated tab, desktop uses its Settings navigation and mobile uses its Settings module sheet. Creation and deletion use managed dialogs with pending guards, failed-draft retention, load retry, and the existing deletion/unassignment warning. The mobile section reserves bottom-navigation clearance.

Nine focused mocked checks passed across Cash Book workflows and app shells, including Settings branch-load recovery, failed creation drafts, pending deletion/unassignment, all three platform Settings entry points, and staff exclusion. The staff scenario initially used the administrator click path; it now asserts that branch management is absent. TypeScript passes; scoped lint has no errors and three existing SettingsView warnings. No live branches changed; installed-device behavior and backend authorization still need release verification.

## Availability priority after merged #601

Branch `codex/render-availability` starts from `093f3768`. User reports Render sleeping after inactivity. Confirmed free-tier 15-minute idle sleep and found the existing ten-minute GitHub ping actually has hours-long run gaps, with timeout and HTTP 429 failures. Hardened that best-effort backup with bounded cold-start retries, JSON response validation and no token permissions; public ping sends no-store. See [RENDER-AVAILABILITY.md](RENDER-AVAILABILITY.md) for the observed evidence and exact external five-minute monitor configuration.

External scheduler activation remains pending: no account was connected/configured, and no paid compute was purchased. Merging this PR alone does not guarantee always-on hosting. Native/UI follow-up remains separate; main now includes mobile redesigns through #601.

## Current priority: separate Cash Book Home mobile grant

Branch `codex/cashbook-home-mobile-access`, based on main through #603 (`c6c02a32`). The newer `cashbook_home` route existed in tenant presets, role fallback and primary navigation, but was omitted from `MOBILE_FEATURE_KEYS`. The phone filter therefore rejected it and Super Admin had no checkbox for it, even when the tenant web tab was enabled.

Added the missing key/label to shared mobile grants. Missing keys inherit the existing Cash Book preset; explicit `cashbook_home: false` remains false and Home/ledger grants stay independent. Super Admin normalizes older payloads before displaying or saving toggles. Standardized the preset label to Cash Book Home; mobile navigation uses Home and a house symbol, with an Android vector mapping. No permission bypass, tenant configuration mutation, data migration or accounting change was introduced.

Verification: 71 pure unit tests passed for mobile grants, navigation, presets and access. Six focused mocked browser scenarios cover Home startup on web/desktop/mobile/staff, Super Admin saving independent Home/ledger grants, and explicit Home denial falling back to the ledger. The toggle test waits for server-confirmed checkbox state rather than an immediate optimistic change. TypeScript passes; scoped lint has zero errors and six existing App hook warnings. No real tenants or grants modified.

Deployment: deploy updated server/web assets and rebuild/update mobile. Existing tenants missing the key inherit enabled Home for cashbook; if explicitly disabled, enable Cash Book Home under Cloud user access → Cap / mobile tabs and refresh device configuration. Tenant tab visibility and Accounts user permissions must also allow Home. Native Android/iOS binaries were not built or device-tested here. Render external-monitor activation remains pending as documented separately.
