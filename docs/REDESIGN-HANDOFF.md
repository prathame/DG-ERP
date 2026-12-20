# Dhandho redesign checkpoint

The previous redesign batches are merged into `main` through PR #533 (`f89ea8ea`). The current continuation branch is `codex/platform-dialogs-orders`, created from that main commit. It adds platform-owned dialog frames, nested-dialog keyboard fixes, accessible field associations and platform-specific Orders lists. Do not resume from the older `codex/platform-redesign` or `codex/redesign-continuation` branches.
Local continuation checkout: `/private/tmp/dhandho-redesign-pr`. The original `/Users/apple/personal/DG-ERP` checkout is being used for other work; preserve its branch and changes. Run `git log -5 --oneline` and `git status --short --branch` before editing. Other AI tools have also updated this repository during this session, so always inspect live Git state before acting.
## Prompt to paste into the next AI

> Continue the Dhandho redesign from `codex/platform-dialogs-orders` (or current main if merged). Read this file and `docs/BUSINESS-SCREEN-REDESIGN.md`, inspect live Git status and the current PR before editing. Preserve the separate original checkout. Landing/login, platform lists and sales compositions are implemented; AppModal now selects independent web/desktop/mobile frames. Orders uses platform lists and a shared controller. Next adapt billing form internals and header/filter controls, then accounts/finance and master record screens. Keep accounting, permissions, scanners, fixed product rates and offline behavior unchanged. Extend the disposable offline regression with GST-on creation/edit/reload/print/payment and verify totals. Record exactly which platforms were checked; browser mocks do not establish native-device support. Update both handoff documents and create a reviewable checkpoint before stopping.

## Implemented

- The public web entry opens the approved motion landing page. Its sign-in link leads to the existing company selector. The standalone reference is in `samples/dhandho-motion/index.html`.
- The authenticated application uses local portrait and landscape encodes of the approved Dhandho films. Successful sign-in starts playback. Skip, reduced motion, playback errors and a timeout all lead into the workspace.
- Web has grouped navigation, desktop has a module filter, and mobile has a touch directory and native tabs. Module availability comes from the existing permission and business configuration. Shared surface, form, table and dialog styles are in `packages/design`.
- Express and migrations live in `apps/api`. The Xcode and Gradle projects live in `apps/mobile`. Desktop platform packaging lives under `apps/desktop`. Shared record types, API transport, GST rounding and sync state live under `packages`. Other workflows, domain modules and platform adapters still live in `src`, `shared` and `electron`.
- The checkpoint includes the native tab and API work that was already in the working tree when migration began. Unrelated research notes were left in the working tree.

## Verified after the checkpoint

- Electron TypeScript compilation followed by web, unified phone and offline builds passed with generated CommonJS files still present. The frontend resolver selects TypeScript in shared and domain modules. Type checking excludes generated bundles and native project output.
- Capacitor sync, Android debug APK assembly and unsigned iOS simulator compilation passed. Physical-device interaction and release signing remain pending. Xcode reported a local CoreSimulator service version mismatch.
- At the original checkpoint, three offline mobile Chrome smoke tests passed through opening the invoice dialog. See the continuation verification below for the expanded scenario. The phone invoice screen has one create action in its empty state.
- All 100 focused tests for GST rounding, access, bookkeeping, sync status and navigation preferences passed with a disposable PostgreSQL database.
- Browser checks of the production homepage and yearly quote selection passed at 390px and 1366px widths.

## Next verification

Start with an authenticated review of the invoice workflow, from line entry and tax calculation through saving, printing and payment. Cover web, desktop and native phone layouts, keyboard and touch, both themes and offline recovery. Then review the remaining business modules, tenant and super-admin sessions, PWA installation and release packaging for macOS and Windows. Measure sign-in and dashboard startup on representative devices.

The mobile smoke test now exercises an invoice through creation, HTML print preview, partial payment, reload, and final payment. It uses a disposable local PGlite company and mocked licensing; it does not send an invoice to a real customer. The scenario is GST-off: quantity 2 × rate ₹500 less 10% discount = ₹900, a ₹400 payment leaves ₹500, and the final ₹500 payment marks it paid. Native print dialogs, downloaded PDF contents, cloud persistence, GST-on scenarios and physical-device offline recovery remain outstanding. Use `src/features/invoices/InvoicesView.tsx` for the UI, `packages/api-client/index.ts` for transport, `apps/api/routes/invoices.ts` for cloud persistence, and `src/platforms/service-mobile/local/router.ts` for offline persistence. Use a disposable company and test database for financial writes.

## Reproducing the previous checks

- Run `npm run typecheck`. Then run `npm run tsc:electron`, `npm run build`, `npm run build:service-phone` and `npm run build:service-mobile` in that order. Leave the emitted JavaScript in place to exercise the Vite resolution regression fixed in `ce13cb7b`.
- After the offline build, run `npm run test:e2e:service-mobile`. See `tests/e2e/service-mobile-smoke.spec.ts` for the local provisioning flow. The previous run used installed Chrome because the pinned Playwright Chromium executable was missing on this Mac.
- With a disposable PostgreSQL database configured, run `npx vitest run tests/unit/gst-rounding.test.ts tests/unit/tabAccess.test.ts tests/unit/service-mobile-sync-state.test.ts tests/unit/opsToBooks.test.ts tests/unit/nav-position.test.ts` to repeat the 100 focused tests.
- Preserve the unrelated untracked root image and research notes reported by Git. The checkout already contained these at handoff.

Keep React, Electron, Capacitor and the existing API unless a concrete performance, security or maintenance benefit justifies a change. Preserve financial calculations, tenant authorization and offline behaviour.

## Continuation changes already merged into main

- Optional blank invoice due dates are stored as NULL in the offline create/edit routes instead of failing PostgreSQL date parsing. API contract coverage includes creating and clearing dates.
- Offline mutations invalidate cached GET responses, allowing invoice payments to refresh outstanding amounts immediately.
- Mobile invoice line fields and payment inputs have associated labels for assistive technology and label-based browser testing.
- Vite's selected Capacitor build mode determines the startup shell without depending on an untracked `.env` file. Cloud API origin configuration is still needed for real connected builds; never copy private server secrets into Vite environment variables.

## Continuation verification and resumption

- Latest-main type checking and offline production build passed at baseline `189ee6ef`.
- All three expanded offline Chrome smoke tests passed in 35.5 seconds on `189ee6ef`: onboarding, activation, and provisioning → client → invoice saving → HTML print preview → partial payment → reload → final payment. Browser viewport was 390 × 844. This verifies the browser-hosted offline stack, not a physical native device.
- The most recent earlier PR check inspection showed core build, lint, unit tests, dependency audit, secret detection and XSS checks passing. Native packaging jobs were cancelled before execution; they were not compiler failures. Recheck CI for the next PR rather than assuming these historical results apply.
- Installed dependencies are temporarily linked from `/Users/apple/personal/DG-ERP/node_modules` in this worktree. Do not commit that symlink. On another machine use the lockfile installation workflow.
- The local Chrome runner is `/private/tmp/dhandho-mobile-preview.config.cjs`; it points at this worktree, uses port 4877 and previews `dist-service-mobile`. The tracked Playwright configuration uses Chromium on port 4173. Build first with `npm run build:service-mobile`, then use `npm run test:e2e:service-mobile` with the required browser installed.
- Temporary logs are `/private/tmp/dhandho-main-types.log`, `/private/tmp/dhandho-main-mobile-build.log`, and `/private/tmp/dhandho-mobile-preview-results/`. These are local evidence, not portable repository artifacts.
- Next: verify GST-on creation/editing and totals, then cloud web and Electron invoice flows. Review remaining business modules and finish separating platform presentation. Current shared workflows in `src/features` mean the full platform UI migration is not complete. Measure performance and test both themes, keyboard navigation, reduced motion, native printing, synchronization recovery and signed release packaging before calling the product production-ready.

## Business-screen continuation

The current branch now separates 14 existing platform panels into the app folders and adds independent web inventory, master-directory and settings navigation. Read `docs/BUSINESS-SCREEN-REDESIGN.md` for the exact ownership map, regression commands and per-module remaining work. Shared workflow controllers remain in `src/features`; the full all-screen redesign is still in progress. Invoice, quotation and sales compositions are now separated; see the latest checkpoint below for remaining form and workflow work.

## Previous billing checkpoint (merged in #533)

Invoice/quotation browsing now uses a web ledger, desktop list with an inspector, and mobile cards. Sales uses different platform workspace layouts. Ten UI tests and the expanded three-test offline smoke suite passed. Review `docs/BUSINESS-SCREEN-REDESIGN.md` before resuming; the full redesign remains incomplete, especially shared forms/detail dialogs and the remaining business modules.

## Latest dialog and Orders checkpoint

- Branch: `codex/platform-dialogs-orders`, based on main `f89ea8ea`. `AppModal` preserves its public API and shared behavior while selecting `WebDialog`, `DesktopDialog` or `MobileDialog` from the respective app folders. Web uses a centered dialog, desktop a compact tool window, and native mobile a full-screen editor or short bottom sheet. Existing reduced-motion preference and safe-area values are respected.
- Invoice detail and order creation now use that facade. Order browsing uses web ledgers, desktop selection/inspector and mobile cards. Required dates are labelled “Required by”; orders do not show invoice balances. Creation actions stay in the footer. Status/fulfillment/import and monetary logic remain in the original controller.
- Focus trapping excludes hidden controls and defers to the foreground dialog, including print previews. Nested managed dialogs consume Escape individually, restore trigger focus, and preserve the parent scroll lock. Legacy unmanaged Escape behavior is retained. Shared native input labels and hints are associated; custom SearchSelect supports an explicit ID.
- Verification: 15 workspace UI checks cover the platform lists and dialogs, nested Escape/focus/scroll, labels, reduced-motion platform selection and the actual Orders controller with mocked reads. Three offline smoke checks cover onboarding, restoration and GST-off invoice creation → HTML preview → partial payment → reload → final payment → quotation entry. Type checking and all three production builds (web, unified phone, offline mobile) pass. Focused lint has no errors; two pre-existing invoice effect-dependency warnings remain. Builds still report large chunks; no performance budget or physical-device claim is made.
- Browser mocks select mobile/desktop frames; Electron, iOS and Android binaries were not rerun for this batch. Native hardware back, keyboard resizing, printing, release packaging, cloud persistence and GST-on workflows still need verification.
- Local evidence: `/private/tmp/dhandho-dialog-{types,web,phone,mobile,ui,offline}.log`. UI screenshots are ignored under `test-results/`. Do not commit the `node_modules` symlink.
- Remaining: billing form internals and headers/filters, order detail internals, accounts/finance, individual master records, distribution/purchases/verification, analytics, books and hospitality. The full redesign is not complete.
