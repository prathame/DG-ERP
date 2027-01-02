# Dhandho redesign checkpoint

> Current plan: [REDESIGN-REMAINING.md](REDESIGN-REMAINING.md). This supersedes older “next” instructions below. Deliver complete workflow batches, not small styling PRs.

Current checkpoint: `codex/mobile-dialog-navigation-fix`, based on merged cloud-seat PR #595 (`63cc63c3`). User-reported mobile bottom-bar/form overlap takes priority over the next administration batch. Shared modal portals, visible-viewport sizing and native navigation clearance are implemented; native rebuild/device verification remains required. See REDESIGN-REMAINING.md.

Durable continuation checkout: `/Users/apple/personal/DG-ERP/.worktrees/redesign`. The former `/private/tmp/dhandho-redesign-pr` was cleared between sessions; the unfinished accounts/finance batch was reconstructed here. The original `/Users/apple/personal/DG-ERP` checkout contains other work, including macOS packaging changes: preserve its branch and edits. The `.worktrees` directory is excluded through local Git metadata, not a tracked ignore-file change. Always inspect `git status --short --branch`, recent commits and the current PR before editing.

## Prompt to paste into the next AI

> Continue from main if the mobile-dialog-navigation-fix PR is merged; otherwise inspect that branch first. Read REDESIGN-REMAINING.md as the authoritative backlog. Preserve the original checkout, use the durable redesign worktree, and deliver larger coherent workflow batches with focused tests and explicit verification limits.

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

## Previous dialog and Orders checkpoint (merged in #534)

- Branch: `codex/platform-dialogs-orders`, based on main `f89ea8ea`. `AppModal` preserves its public API and shared behavior while selecting `WebDialog`, `DesktopDialog` or `MobileDialog` from the respective app folders. Web uses a centered dialog, desktop a compact tool window, and native mobile a full-screen editor or short bottom sheet. Existing reduced-motion preference and safe-area values are respected.
- Invoice detail and order creation now use that facade. Order browsing uses web ledgers, desktop selection/inspector and mobile cards. Required dates are labelled “Required by”; orders do not show invoice balances. Creation actions stay in the footer. Status/fulfillment/import and monetary logic remain in the original controller.
- Focus trapping excludes hidden controls and defers to the foreground dialog, including print previews. Nested managed dialogs consume Escape individually, restore trigger focus, and preserve the parent scroll lock. Legacy unmanaged Escape behavior is retained. Shared native input labels and hints are associated; custom SearchSelect supports an explicit ID.
- Verification: 15 workspace UI checks cover the platform lists and dialogs, nested Escape/focus/scroll, labels, reduced-motion platform selection and the actual Orders controller with mocked reads. Three offline smoke checks cover onboarding, restoration and GST-off invoice creation → HTML preview → partial payment → reload → final payment → quotation entry. Type checking and all three production builds (web, unified phone, offline mobile) pass. Focused lint has no errors; two pre-existing invoice effect-dependency warnings remain. Builds still report large chunks; no performance budget or physical-device claim is made.
- Browser mocks select mobile/desktop frames; Electron, iOS and Android binaries were not rerun for this batch. Native hardware back, keyboard resizing, printing, release packaging, cloud persistence and GST-on workflows still need verification.
- Local evidence: `/private/tmp/dhandho-dialog-{types,web,phone,mobile,ui,offline}.log`. UI screenshots are ignored under `test-results/`. Do not commit the `node_modules` symlink.
- Remaining: billing form internals and headers/filters, order detail internals, accounts/finance, individual master records, distribution/purchases/verification, analytics, books and hospitality. The full redesign is not complete.

## Latest Accounts and vendor-finance checkpoint

- Browser Accounts now lives in `apps/web/features/accounts/WebAccountsPanel.tsx`. Searchable Accounts/Compliance navigation sits beside report parameters and output. Existing date/period/FY, ledger type, GST month/year, ITC year, export gating, guide and self-contained books behavior stay wired to AccountsView. Report body internals are still shared.
- Browser vendor finance now lives in `apps/web/features/finance/WebVendorFinance.tsx`: full-width searchable balance ledger, settled/credit filter, reminder eligibility, statement page with payment references/notes and distributions, print, bank import and payment callbacks. Vendor self-view omits the list and admin payment controls. Electron keeps its existing list/inspector; native mobile keeps its card workflow. Existing service-specific flows remain unchanged.
- Shared presentation props moved to `packages/design/accounts.ts` and `vendorFinance.ts`; browser code does not depend on desktop view files. Existing money rules, report APIs and reminder policy are reused.
- Fixed vendor selection races in VendorFinanceView: selection invalidates old detail requests, clears stale data, and ignores late detail/allocation responses. Desktop quick Pay now uses the existing vendor-specific payment loader instead of a 200ms callback that could retain the previous vendor closure. No payment arithmetic or persistence format changed.
- Verification for this checkpoint is recorded in `docs/BUSINESS-SCREEN-REDESIGN.md`. Browser mocks exercise controller behavior without real financial writes or external reminders. Physical devices, real cloud persistence, signed releases, complete access-policy review and full form redesign remain outside this checkpoint.
- Dependency link remains local: do not commit `node_modules`. Temporary logs use `/private/tmp/dhandho-finance-*.log`; these may disappear. Durable evidence is the committed tests, code and this checkpoint description.

Latest verification: 22 UI tests and three offline smoke tests passed; typecheck, scoped lint (zero errors/four existing warnings) and all three frontend builds passed. Large-chunk warnings remain. See the business-screen document for test scope and limitations.

## Latest master-record checkpoint

- Branch `codex/master-records` starts at merged finance-dialog main `c5659a51`. Finance payment, reminder and bank preview editors now use AppModal; their extracted components and typed state were merged in #536. This batch does not redo that work.
- CustomerMasterView and VendorMasterView now supply display records and already-authorized callbacks to platform-owned record directories. Web uses a table, Electron a selection list with inspector, and native mobile touch cards. Contact person, phone/email, GSTIN, linked parties, addresses and vendor sales/rewards remain available as applicable. Search still uses the existing debounced API controllers.
- `packages/design/recordDirectory.tsx` shares presentation contracts/header/actions. `PartyEditorDialog` shares field structure, labelled controls and platform-specific AppModal frames. Credit input constraints, phone validation, blank-to-null payload rules and GST normalization are retained. Submitting forms cannot be dismissed and repeated submits are ignored.
- Customer purchase history uses AppModal; record deletion uses the common confirmation dialog. Vendor CSV imports/exports, bulk-delete confirmation and post-save credential handling are preserved. Bulk deletion remains hidden below 640px, as before. Credential-creation notification is shown before save; actual credentials still come from the existing saved-record flow.
- Verification: TypeScript passed; scoped lint passed with zero errors and three existing effect-dependency warnings in the two controllers. No browser tests, builds or physical-device checks were run for this batch, following the user's instruction to move ahead without retesting the completed work. The new presentation still needs interactive review.
- Next: staff/bank/price-list record screens, vendor credential and invoice-hub/payment presentation, billing internals, remaining reports and operational modules. Keep the redesign marked incomplete.

## Staff, bank and pricing checkpoint

- Branch: `codex/staff-bank-pricing`, from main `c1ff19a7` / merged #537. The preceding customer/vendor PR merged during this turn; this batch belongs in a separate PR.
- Bank accounts, staff directories, staff payment history and pricing now reuse the app-owned web ledger, desktop inspector and mobile cards. Directory props support optional context/filters, row summaries and workflow-specific search/back labels. Existing party screens retain their defaults.
- `RecordEditorDialog` provides labelled fields and optional selects for bank, staff and payroll entry. `PriceRuleEditorDialog` retains product/party locking, service-item creation, quantity ranges and validity fields. Both use the platform AppModal frames and disable editing/closing during saving.
- Existing APIs, CSV mappings, payroll types, sharing confirmation and price-rule payloads are retained. Staff joining date is read-only when editing because the existing update API does not send it. Bank account numbers remain text, including leading zeros.
- Read-only price import and payroll deletion controls are hidden. Payment-history requests ignore stale responses after switching/back/unmount; save buttons guard repeat submissions. This is UI enforcement, not a claim of audited server authorization or server-side idempotency.
- Pricing adds local search and explicit scope buttons. Service catalog base prices remain visible alongside quantity rules, including items without rules. CSV/PDF/sharing retain whole-scope behavior, now explained in the UI. No real payments, imports or external messages were sent.
- Verification: TypeScript passed; scoped ESLint passed with one pre-existing bank effect-dependency warning. No browser suites, production build matrix or native-device checks were run for this batch, per user direction.
- Remaining: pricing base-price edit/delete and share prompts still use browser prompt/confirm; vendor credential/invoice hub/payment detail; billing form internals/filters, order detail and reports/operational modules. Native and visual verification remains outstanding. This is an incremental checkpoint, not completion of the overall redesign.

## Record details and dialog checkpoint

- Branch `codex/record-detail-dialogs`, based on merged #538 (`7ae7f522`).
- Price base-edit, catalog/rule deletion and recipient entry now use platform AppModal frames. Deletion requires confirmation; pending changes block duplicate submission and dismissal. Errors retain the active dialog. Base-price input validates a complete finite nonnegative number (instead of accepting a numeric prefix).
- Price sharing snapshots the chosen scope text when the recipient dialog opens. Email opens a draft; WhatsApp invokes the existing connected-account send helper. Labels distinguish these behaviors. No real sends were performed.
- Non-service vendor detail now uses the existing app-owned web table, desktop list/inspector and mobile card compositions. Invoices/payments are separate searchable views. Summaries, credit/advance breakdown, paid status, invoice print/share/pay, payment deletion, retry and access gating are preserved. Payment references and notes are now visible.
- Vendor detail requests ignore stale responses after switching, backing out or unmounting. New record-action disabled support preserves WhatsApp busy state. Service Masters stays profile-only and continues using Collections for invoice workflows.
- Vendor payment entry uses RecordEditorDialog with existing invoice-balance validation and payload. Generated credentials use VendorCredentialsDialog: password masked by default, labelled read-only fields, reveal toggle, original explicit sharing callbacks. Credential generation/import behavior is unchanged; no actual credentials were read or logged during this work.
- Verification: TypeScript and scoped lint passed; lint retains two existing VendorMasterView effect-dependency warnings. Formatting and diff whitespace checks passed. Browser suites/build matrix/native-device checks were not run, following the user's instruction not to repeat completed suites. Interactive review remains pending.
- Next: billing form internals and filter controls, order detail content, remaining reports/operations. Full redesign and production readiness remain incomplete. Historical “next” lists above are superseded by this checkpoint.

## Invoice controls and order detail checkpoint

- Branch `codex/billing-controls-order-details`, from merged #539 (`86981cb0`).
- App-owned `WebInvoiceControls`, `DesktopInvoiceControls` and `MobileInvoiceControls` use `packages/design/invoiceControls.tsx` for typed display props and small labelled controls. Web presents metrics and a wide filter row; desktop groups filters beside metrics/status controls; native mobile puts date/template controls in a disclosure with the active date range in its summary.
- Original controller owns query debounce, date-range resolution, status/overdue calculations, CSV shape, creation permissions and template persistence. Export/refresh/new invoice/new purchase callbacks remain. New purchase is visible on smaller layouts when its callback is supplied. Status filters are native pressed buttons rather than incomplete ARIA tabs; date inputs have explicit labels and controls use the existing theme/touch tokens.
- Order detail uses the web ledger, desktop item inspector and mobile cards. Items retain order position, quantity, price, discount, GST flag and line total. Context shows totals, required date, contact/GSTIN, notes and fulfilled batch.
- Order loading/retry is explicit. Effect cleanup discards late detail responses. Status/fulfillment/delete actions block repeat interaction while pending; fulfillment refreshes details so status and batch update. Existing confirmation messages, stock/distribution endpoint behavior and API payloads are unchanged. No new server authorization or idempotency guarantees are implied.
- Checks: TypeScript, scoped ESLint (zero errors; two existing invoice effect-dependency warnings), formatting and diff whitespace. No browser suites/build matrix/native-device verification was run, following prior user direction. No real financial or inventory mutations were executed.
- Next: billing editor internals, quotation header/filter/detail presentation, order creation form internals, remaining operational/report modules. This batch does not redesign the invoice entry fields or finish the overall project.

## Billing editor and quotations checkpoint

- Branch `codex/billing-editor-quotations`, baseline merged #540 (`8db3ea4b`).
- `packages/design/invoiceEditor.tsx` defines presentational party/items/review slots. App-owned WebInvoiceEditor lays out a browser form (stepped on narrow browsers), DesktopInvoiceEditor adds a review column, and MobileInvoiceEditor keeps a step-by-step layout on native phones/tablets. Hidden steps remain mounted to retain input state. Footer visibility follows the platform; narrow web keeps the original validation-driven Next/Back behavior.
- Existing party/date fields, line editors, scanner/product selection, catalog rate locks, quantity/unit/discount/tax handling, totals, notes and submit payloads remain in the invoice controller. Saving blocks repeat submission, input editing and dismissal. This separates section composition, not every leaf input into separate platform implementations.
- Quotations now use web tables, desktop list/inspector and mobile cards for both directory and item detail. Added local customer/number search, item search and explicit Rejected/Expired filters. Original edit/status/print/PDF/WhatsApp/delete/conversion callbacks and conversion quantity breakdown remain; quantity units, net/GST/total and validity are preserved.
- Quotation details show loading/retry rather than falling back to the list. Request generations ignore late responses after back/navigation/unmount. Status responses update only the matching selection; status/delete actions block repeated interaction. Shared record-directory Back is now optional for top-level directories.
- Checks: TypeScript, formatting and scoped lint (zero errors; three existing invoice/quotation hook warnings), plus whitespace check. No browser suites/build matrix/native tests rerun per user direction; no real invoices/conversions/shares were executed. Interactive validation of the new compositions remains pending.
- Next: quotation creation/conversion dialogs, order creation fields, further billing field extraction, reporting and operational modules. The whole redesign and production-readiness work remain incomplete.

## Quotation and order editor checkpoint

- Branch `codex/quote-order-editors`, baseline merged #541 (`dd8c57ae`).
- `packages/design/documentEditor.ts` defines details/items/review slots. App-owned WebDocumentEditor puts details above items/review; DesktopDocumentEditor uses a details column; MobileDocumentEditor stacks touch-oriented sections. Controllers retain field nodes, validation, financial calculations and mutation payloads.
- Quotation create/edit uses those compositions, an explicitly associated customer SearchSelect label, fixed platform footer and guarded close/save. Native mobile keeps its existing line cards even at tablet widths; browser/desktop retains the responsive table/cards behavior. Price resolution, custom hotel/service lines, units, GST toggles and notes policy are unchanged.
- Order creation uses MobileOrderItems on native mobile and narrow web, retaining the same integer quantity, custom-price, discount and GST state handling as the existing table. Wider browser/desktop keeps the table with explicit control/remove labels. Summary and notes use the review slot. Saving disables editing/dismissal and repeat submission.
- QuotationConversionDialog replaces the unmanaged overlay with AppModal, associated labels and remaining-quantity descriptions, fractional input support and visible footer actions. Existing quantity parser/clamp, full-versus-partial payload, conversion target, stock semantics and confirmation text remain in the controller. Pending confirmation/conversion disables editing/closing/repeat interaction; cancellation/failure clears busy state and leaves quantities available to retry.
- Checks: TypeScript, scoped ESLint (zero errors; one existing quotation effect-dependency warning), formatting and whitespace checks. No completed browser suites, build matrix or native-device tests were rerun, per prior user direction. No real invoices, conversions, stock changes or messages were executed.
- Next: purchases and distribution interfaces, report internals and remaining operational modules; finer field extraction and interactive/native review remain. Full redesign and production-readiness work are not complete.

## Browser purchases and distribution checkpoint

- Branch `codex/purchases-distribution`, baseline merged #542 (`59e054c3`).
- `packages/design/purchases.ts` and `distribution.ts` now own display contracts; desktop components import them and re-export the previous row aliases for compatibility. Browser routing uses `isElectronAppShell()` within the existing wide-workspace branch, so native/service-phone routing is unchanged.
- WebPurchasesModule provides supplier balances/history/actions and a searchable expense ledger with full and matching expense totals. The controller still filters suppliers by payment status and supplier/bill search. Books expense hints and Accounts links are retained. Editing, imports, supplier CSV and bill scanning remain under the supplied canEdit flag; file pickers are keyboard-operable buttons and scanning is disabled while pending.
- WebDistributionPanel provides party/document ledgers, unpaid/paid filters, name/quantity/value/balance/status sorting and original detail/print/create/export/remind callbacks. Financial values and eligibility remain controller-supplied. The browser uses a ledger rather than the previous desktop card/table toggle. Direct-sale customer labels and distribution vendor labels are kept distinct.
- WebRecordDirectory accepts an optional leading-column label for Supplier/Category/Document. All previous callers retain Name by default.
- Checks: TypeScript, scoped ESLint (zero errors; four pre-existing warnings in PurchasesView/DistributionView), formatting and whitespace. No browser suites, build matrix or native checks were run per prior user direction. No reminders, real financial writes, scans/imports or stock changes were performed.
- Scope remains incremental: supplier/batch details, distribution drill-downs and their dialogs still use existing presentation. Native/mobile and service-specific layouts are not redesigned by this checkpoint. Continue those before claiming these modules or the overall redesign complete.

## Purchase history and distribution details checkpoint

- Branch `codex/purchase-distribution-details`, baseline merged #543 (`1f015042`).
- WebVendorSummary, WebBatchDetail and WebProductBarcodes live in the browser app. Controllers choose these only where the prior desktop-glass detail route was used in the browser; Electron keeps its own components, and native/service-specific routing stays intact.
- Shared detail props and document/dispatch display helpers live in `packages/design/distributionDetails.ts`. Existing desktop row type aliases remain exported. Browser details retain vendor contact/stats/outstanding, batch document/date/quantity/payment/dispatch information, GST/non-GST split controls, document and full-delivery totals, stock statuses and barcode tracking. Supplied header/dispatch controls preserve edit/payment/print/share/returns/compliance behavior and reminder permission/cadence gates.
- WebSupplierHistory adds bill/product search with date, quantity, value, paid/balance, RCM and paid status, supplier contact and existing edit/delete callbacks. The existing one-bill auto-open shortcut is retained. Purchase batch bodies/actions are not redesigned here.
- Purchase selection now owns initial batch fetching in an effect with cleanup. Explicit loading, error/retry and loaded-ID matching prevent late responses or old detail content replacing the current selection. Back from a one-bill loading/error state exits to suppliers instead of auto-opening repeatedly. Post-mutation refreshes in the existing batch dialogs remain unchanged.
- Checks: TypeScript, scoped ESLint (zero errors; four existing purchase/distribution warnings), formatting and whitespace checks. No browser/build/native suites rerun per user direction; no real financial writes, reminders, stock changes or compliance submissions were executed. Interactive review of the new layouts remains pending.
- Next: purchase batch-detail presentation, purchase/distribution dialogs and native/mobile separation, then reports/operations. Overall redesign remains incomplete.

## Purchase finance dialogs checkpoint

- Baseline #544 (`381580ad`); branch `codex/purchase-finance-dialogs`.
- Supplier editor, expense entry and purchase/distribution batch payments use RecordEditorDialog and existing web/desktop/mobile AppModal frames. Fields have explicit accessible labels, responsive layouts and persistent footer actions. Optional zIndex preserves nested supplier/payment layering.
- Saving disables fields, close controls and repeat submission. Expense submission now has pending state and finite-amount validation; existing create payload and category/method choices remain. Expense entry supports decimal amounts; supplier payments expose the existing notes payload field.
- Supplier and vendor payment endpoints, batch association, payment options and balances are retained. Purchase-payment refresh now uses the effect-based batch reload with loading/error/retry and late-response guards instead of a detached detail fetch. Expense list refresh failures are surfaced.
- Validation: TypeScript and whitespace checks passed; scoped lint has four existing controller warnings and no errors. Changed TypeScript files formatted with Prettier. No browser/build/native suites repeated per prior user direction, and no real financial writes executed. Interactive keyboard/touch, nested modal and save/error flows remain to verify.
- Next: purchase batch body/actions, purchase creation/returns, remaining distribution edit/split/compliance dialogs, native/mobile presentation and reporting/operations. Overall redesign remains incomplete.

## Purchase detail and returns checkpoint

- Baseline #545 (`45fb6e32`); branch `codex/purchase-detail-workspace`.
- App-owned WebPurchaseDetail, DesktopPurchaseDetail and MobilePurchaseDetail consume a typed presentation contract in `packages/design/purchaseDetail.tsx`. Browser uses a searchable product ledger; desktop separates ledger and summary/actions sidebar; native/service mobile uses product cards with touch-sized actions. Shared primitives use workspace theme tokens. Browser table supports narrow-screen horizontal scrolling; desktop sidebar stacks at narrow widths.
- Bill/date/supplier, RCM, paid status, whole-bill quantity/value/paid/balance, product quantities/unit costs and GST flags remain visible. Product filtering does not change bill totals. Existing self-invoice/purchase printing, permission-gated returns and payment callbacks remain in the controller, with original payloads and tax calculations.
- PurchaseReturnDialog uses the platform frame, labelled quantities and hints, selected-unit count and persistent actions. Saving disables fields/dismissal/repeat submission. Integer parsing and purchased-quantity clamps are retained. Successful returns refresh via the guarded batch-loading effect instead of a detached request.
- Validation: TypeScript, Prettier and whitespace checks passed. Scoped ESLint has no errors and one pre-existing purchases unused-import warning. No browser/build/native suites rerun per prior user direction; no real stock/financial writes or printing executed. Interactive layout, keyboard/touch, return error/retry and native verification remain pending.
- Next: purchase creation editor; remaining distribution edit/split/compliance dialogs; native supplier/history and distribution presentation; reporting/operations. Overall redesign remains incomplete.

## Purchase creation editor checkpoint

- Baseline #546 (`2b4005de`); branch `codex/purchase-creation-editor`.
- Purchase creation uses the existing app-owned DocumentEditor compositions: browser details above line entry/review, desktop details sidebar, native mobile stacked sections. Native/service mobile keeps product cards at tablet widths; narrow browser cards and wider table remain. Review shows received units, gross/GST and supplier bill with RCM wording.
- Supplier picker and product pickers have associated labels; quantity/pack/loose/cost/GST/lot/expiry inputs and remove actions have accessible names. Desktop table region supports keyboard scrolling. Uses the existing platform dialog sizing instead of overriding phone fullscreen width.
- Purchase and inline supplier creation now guard repeat submission and dismissal. Pending state disables fields, picker triggers and footer actions. Successful purchase closes explicitly, while errors retain the editor. Original pack arithmetic, tax/RCM logic, validation, supplier/product creation, lot/expiry fields and API payloads remain in the controller.
- Validation: TypeScript, Prettier and whitespace checks passed. Scoped ESLint has no errors and one pre-existing purchases unused-import warning. No browser/build/native suites rerun per prior user direction; no real supplier/product/stock/financial writes executed. Interactive platform layouts, nested product creation, pending/error/retry and RCM/pack flows remain to verify.
- Next: distribution creation/edit/split/compliance dialogs, native supplier/history and distribution presentation, reports/operations. Finer field extraction and full production verification remain; overall redesign is incomplete.

## Distribution batch editor checkpoint

- Baseline #547 (`4ac6f8c1`); branch `codex/distribution-batch-editor`.
- Distribution edit uses AppModal and existing app-owned DocumentEditor compositions for party/date, products and totals. Native/service mobile and narrow browser layouts arrange the single set of controlled product fields as cards; wider browser/desktop retain a ledger. GST-all control stays visible above both layouts.
- Party/date, product, quantity, price and discount inputs have accessible names; product removal buttons have descriptive labels. Existing product filtering, integer/decimal sanitizers, GST price-toggle math, minimum quantities, totals and update payload remain in the controller.
- Saving/deleting disables fields, dismissal and conflicting actions. Delete and product-remove confirmations use managed AppModal frames above the editor. Deletion stays pending in its confirmation and failures allow retry; removal copy clarifies inventory changes occur when saving.
- Validation: TypeScript, Prettier and whitespace checks passed. Scoped ESLint has no errors and three pre-existing distribution controller warnings. Browser/build/native suites not repeated per prior user direction; no real stock/financial/delete writes executed. Interactive responsive layouts, nested dialog focus, GST toggles and save/delete error/retry remain to verify.
- Next: distribution creation, split-bill/compliance dialogs, native supplier/history and distribution presentation, reports/operations. Overall redesign remains incomplete.

## Distribution document dialogs checkpoint

- Baseline #548 (`e767441f`); branch `codex/distribution-document-dialogs`.
- GST split uses the shared platform AppModal with persistent Save/Close actions. The slider has an associated label and announced GST/non-GST unit values; document preview panels stack on narrow screens. Pending state covers amount-change confirmation through save/refresh, disabling edits, print/share and dismissal during that period.
- Existing split preview arithmetic, saved GST flags, applyBilling payload, fresh print-document requests and WhatsApp callbacks remain. No tax rules or document generation changed.
- E-Way Bill export uses a platform dialog, associated field labels, required-field form validation and fixed download/cancel actions. Pending export disables fields/dismissal/repeat submission. Unsuccessful HTTP responses are surfaced instead of downloaded as JSON. Existing transport/ship-to fields, normalization, lookup callback, tenant/auth headers, endpoint and download filename remain.
- Validation: TypeScript, Prettier and whitespace checks passed; scoped ESLint has no errors and three pre-existing distribution controller warnings. Browser/build/native suites not repeated per prior user direction. No actual financial/compliance writes, exports, printing or sharing executed; interactive confirmation, error/retry, keyboard/touch and native download flows remain pending.
- Next: distribution creation, native supplier/history and distribution presentation, reporting/operations. Overall redesign and production verification remain incomplete.

## Distribution creation checkpoint

- Baseline main through #555 (`76869449`); branch `codex/distribution-creation-editor`. Preserves newer Cash Book/branch and Mac signing changes.
- CreateDistributionModal uses AppModal and app-owned DocumentEditor compositions for party/date, product entry and payment review. Native/service mobile and narrow browser use the existing responsive product-card styles; wide browser/desktop retain a ledger. Bulk GST remains visible above both layouts.
- Supplier/customer and product pickers have explicit label associations; quantity, price, discount and GST fields have accessible names. Cash/debit controls expose selected state. Persistent footer provides Save/Cancel or post-save Done. Existing CSV parsing, pack display, rate lookup, stock filters, GST calculations and create payload are retained.
- Saving, cash-account preparation, inline party creation and post-save print/share pending state guard dismissal and conflicting actions. Inline customer/vendor creation uses RecordEditorDialog. Existing print/share handlers and quick-product creation are retained.
- Validation: TypeScript, scoped ESLint (zero warnings/errors), Prettier and whitespace checks passed. No browser/build/native suites repeated per prior user direction; no actual financial/stock/customer creation, imports, printing or sharing executed. Interactive flows and post-save error recovery remain pending.
- Updated the main progress table to reflect merged purchase/distribution dialogs and added Cash Book review. Next: native supplier/history and distribution presentation; account/report/analytics interiors; remaining operations and full production verification. Overall redesign is incomplete.

## Native purchase directory and supplier history checkpoint

- Baseline #556 (`07ce7100`); branch `codex/native-purchase-directory`.
- Native/service mobile purchases and expenses use MobileRecordDirectory cards with search, payment filters, record actions and existing import/scan callbacks. Desktop purchase directory remains its existing module; browser keeps its ledger.
- Supplier history now uses WebRecordDirectory, DesktopRecordDirectory and MobileRecordDirectory. Date, products, quantities, bill value, paid/balance, tax treatment/status and supplier contact details remain visible. Desktop selection gets meaningful date/value context. Existing single-bill shortcut and guarded batch loading remain.
- PurchaseWorkspaceContent and SupplierHistoryContent share display mapping, filters and callbacks while app-owned wrappers choose platform layouts. No accounting, stock, mutation, permission or import handlers changed. Native mobile supplier/expense menus retain edit gates, Accounts hints and scan pending state.
- Validation: TypeScript, formatting and whitespace checks passed. Scoped ESLint has no errors and one pre-existing purchases unused-import warning. Browser/build/native suites not repeated per prior user direction; no real financial writes/imports/scans executed. Device layout, directory actions, desktop selection, permissions and file-picker flows remain to verify.
- Next: native distribution list/detail presentation, accounts/report/analytics interiors, remaining operational modules and full production verification. Overall redesign remains incomplete.

## Native goods-distribution workspace checkpoint

- Baseline #557 (`bc2fe810`); branch `codex/native-distribution-workspace`.
- MobileDistributionPanel and MobileDistributionDetails use MobileRecordDirectory cards for goods-business party/document lists, vendor batches, batch products and barcode status details. Browser keeps WebRecordDirectory; desktop keeps existing panels. Service-business navigation/panels remain unchanged.
- Shared DistributionWorkspaceContent and DistributionDetailContent supply display mapping, search/sort, counts and callback wiring to app-owned layouts. Native goods routing now uses existing platform drill-down controllers, including document-half selection, dispatch/compliance toolbar and permission-gated print/payment/edit actions. Vendor-address loading now covers this native route with the existing vendor-user exclusion.
- Existing financial/stock calculations, API mutation payloads, reminder policy, tenant/vendor scoping and service navigation are retained. No new dependencies or business rules.
- Validation: TypeScript, Prettier and whitespace checks passed. Scoped ESLint has no errors and three pre-existing distribution controller warnings. Browser/build/native suites not repeated per prior user direction; no real writes, reminders, compliance actions, printing or sharing executed. Native back navigation, vendor-role permissions, mixed GST halves, menus, dispatch and barcode flows remain to verify interactively.
- Next: account report interiors, browser analytics, product verification and remaining operations. Service-specific presentation and full production verification remain; overall redesign is incomplete.

## Accounts reports and browser analytics checkpoint

- Baseline main through #558 (`169b16c5`); branch `codex/accounts-report-layouts`.
- Browser Analytics now uses app-owned `apps/web/features/analytics/WebAnalyticsDashboard.tsx`: brand hero with pressed-state period buttons, KPI strip with metric info tips, transaction calendar, ranked outstanding-party and recent-activity ledgers, payroll summary/staff table and master-record shortcuts. Electron keeps DesktopAnalyticsDashboard; native mobile keeps MobileAnalyticsDashboard. The dead `.web-overview` overrides that restyled the desktop dashboard in browsers were removed.
- `packages/design/analytics.ts` owns the analytics display contract, magnitude money formatter and outflow rule; the desktop dashboard imports them instead of private copies. AnalyticsView still owns fetching, FY/custom period persistence, net-in arithmetic, service/dealer tile visibility and deep links.
- `packages/design/reports.tsx` adds a report kit (metrics, two-sided statements, outcome band, ledger, type chip) with a layout context: browser tables, compact desktop tables, native mobile cards. Profit & Loss, Balance Sheet, Cash Flow (including monthly breakdown), Ledger, Day Book and Fine Metal Ledger use it with workspace tokens, so they follow light/dark themes instead of fixed white/gray Tailwind. New `--workspace-positive/negative` tokens replace emerald/rose/blue literals.
- Values, labels, non-zero optional-line rules, totals, sign colouring, the Distribution→Sale relabel for direct-sale businesses, CSV and generation paths are unchanged. Day Book now leads with Party (then Type) so mobile cards have a meaningful title. Ledger type badges are a neutral chip instead of per-type colours. The print window gained minimal CSS for the kit's definition lists.
- Not converted yet: Credit/Debit Notes, register/outstanding/stock/GST tables (`ReportTable`), GSTR-2B, GSTR-3B, ITC ledger and Books self-contained panels.
- Validation: TypeScript, Prettier and whitespace checks passed. Scoped ESLint has no errors and one pre-existing AccountsView unused-argument warning. Browser/build/native suites not repeated per prior user direction; no report was generated against real data, and no printing, export or mutation was executed. Visual review of both themes, narrow browser, Electron density, native cards and print output remains pending.
- Next: convert `ReportTable`, NotesView and GSTR-3B/ITC/2B bodies to the report kit, then product verification/scanner presentation. Overall redesign remains incomplete.

### PR #559 review fixes

- Report bodies select mobile layout using `isMobileAppShell()`, including service-phone workflows independently of navigation chrome.
- Browser analytics outstanding-party, recent-activity and payroll tables now sit in labelled, keyboard-focusable scroll regions. Their containing sections allow shrinking within the dashboard grid.
- TypeScript, scoped lint (one existing unused `ds` warning), formatting and whitespace checks passed. Interactive/native and print verification remains pending.

## Accounts register layouts checkpoint

- Baseline #559 (`585eb180`); branch `codex/accounts-register-layouts`.
- Sales, distribution, payment, stock and outstanding registers now use ReportLedger: browser tables, compact desktop tables and native mobile cards (including service phones). Existing columns, date/currency display, bill-wise calculations and footer totals are retained.
- Outstanding grouping controls have selected state and touch-sized actions; invoice-finance explanations and conditional Bill due/Advance/Net fields remain. Empty-state copy now matches non-outstanding registers.
- Corrected a display-only issue: stock quantities (InStock, With vendors, Sold, Closing) and their totals no longer receive a rupee currency prefix. Monetary stock prices/value and financial balances still use currency formatting. No data/calculation changes.
- GST routing remains Gstr1Sections. Report generation, export and print controller paths are unchanged.
- Validation: TypeScript, scoped ESLint (one existing unused ds warning), Prettier and whitespace passed. Browser/build/native suites not repeated per prior user direction; no actual report generation/export/printing or financial writes executed. Native layouts, both outstanding modes, stock units and print output still require interactive verification.
- Next: Notes, GSTR-2B/3B/ITC and Books presentation; product verification and remaining operational modules. Overall redesign and production verification remain incomplete.

## Credit/debit notes checkpoint

- Baseline #560 (`1257af0f`); branch `codex/account-notes-editor`.
- Notes use ReportLedger for browser/desktop tables and native mobile cards. Search covers number/type, party, reason and references. Original note number/type, party/date, reason, reference and amount remain visible.
- Creation uses AppModal and the existing platform DocumentEditor sections for party/reference, items and review. Fields have associated labels or per-item accessible names; mobile item rows wrap. Credit/debit choice exposes selected state. Review shows party, type, valid-line count and configured unit without introducing client-side tax arithmetic.
- Pending save disables fields, dismissal and repeat actions. An empty valid-item set now displays feedback instead of silently returning. Existing item filtering, quantity/price parsing, unit normalization, reference fields, POST payload and refresh remain unchanged.
- Validation: TypeScript, scoped ESLint (one existing unused ds warning), Prettier and whitespace checks passed. Browser/build/native suites not repeated per prior user direction; no actual notes/financial writes or report printing/export executed. Interactive mobile input, links, save/error/retry and print output remain pending.
- Next: GSTR-2B/3B/ITC report presentation, Books and product verification, then remaining operations and full production verification. Overall redesign remains incomplete.

## GSTR-3B and ITC checkpoint

- Baseline #561 (`9eac8367`); branch `codex/gst-summary-itc-layouts`.
- GSTR-3B output, reverse-charge, ITC-source and net-payable sections use ReportLedger with supplied values, totals and existing source arithmetic. Copy payload remains unchanged; clipboard success/failure now gives feedback.
- ITC ledger uses platform tables/cards, metric summaries, existing period amounts/statuses and footer calculations. Claim editing uses RecordEditorDialog with associated labels and pending-save guards; existing amount conversion, reason/status fields, endpoint and refresh remain unchanged.
- Standalone GST report bodies now receive the report layout context, including service-mobile shells. GSTR-2B presentation itself remains unchanged for the next batch; GSTR-1 retains its existing component.
- Validation: TypeScript, scoped ESLint (one existing unused ds warning), Prettier and whitespace checks passed. Browser/build/native suites not repeated per prior user direction. No actual claims, portal submissions, clipboard operations or financial writes executed. Native cards, ITC save/error/retry and source/tax/total parity still require interactive verification.
- Next: GSTR-2B reconciliation, Books, product verification and remaining operational modules. Overall redesign and production verification remain incomplete.

## GSTR-2B reconciliation checkpoint

- Baseline #562 (`8b6737ae`); branch `codex/gstr2b-reconciliation-layouts`.
- GSTR-2B uses ReportLedger tables for web/desktop and invoice-led native mobile cards (including service-mobile). Supplier/GSTIN, date, source, status, amounts, difference, ITC eligibility and IMS decision remain available. CSV fields/filtering and API matching logic are unchanged.
- Keyboard-accessible labelled file input replaces the hidden upload input. Status filters expose pressed state; ITC eligibility uses Yes/No text; selects have invoice-specific accessible names. Initial, imported-empty and filtered-empty states are distinct; successful imports reset the status filter.
- Imports and review saves share a synchronous request guard. Pending requests disable upload, review decisions, export and clear, preventing a stale response from modifying a replacement result set. Failure keeps previous results/decision; completion releases the guard. Clearing only resets visible results, not persisted decisions.
- Copy correctly states application-only decisions, not device-only storage. Existing endpoints and action/null payloads are unchanged; no GST portal sync added. Missing return period explains why review controls are disabled.
- Validation: TypeScript, scoped ESLint (one existing unused ds warning), Prettier and whitespace checks passed. Browser/build/native suites not repeated. No real JSON imports, financial writes, CSV exports or portal operations performed. Interactive keyboard/mobile layout, import failure/retry, pending-request guards and IMS save/error/retry still need verification with disposable data.
- Next: Books presentation, product verification and remaining operational modules. Overall redesign and production verification remain incomplete.

## Books workspace and registers checkpoint

- Baseline #563 (`1022f96f`); branch `codex/books-workspace-layouts`.
- Platform-owned BooksWorkspace components provide web navigation, a desktop sidebar and a labelled mobile section picker. Embedded Books continues to omit duplicate navigation. Shared typed presentation props live in packages/design/books.ts; fetching/actions remain in BooksView.
- Overview counts use ReportMetrics. Accounting workflow links and recent import summaries/status/errors use existing design tokens. Period-lock and financial-year components remain connected and visually unchanged for a later batch.
- Product and voucher registers use ReportLedger tables on web/desktop and cards in native mobile, including service-mobile. Explicit labelled buttons replace pointer-only row navigation. Product quantity precision, stock lookup, sale rates, voucher amount/date/party fallback and existing detail/create callbacks are preserved. Voucher narration is no longer truncated.
- Load errors have a retry action; errors are cleared when moving to independently loaded child panels. Removed the unused search dependency from the parent loading effect; ledger search still passes to its existing controller.
- Validation: TypeScript, scoped ESLint, Prettier and whitespace passed. Browser/build/native suites not repeated. No accounting entries, imports, period locks or financial-year operations performed. Interactive standalone/embedded navigation, item/voucher details, refresh/error/retry and mobile card layouts still require verification.
- Next: Books ledger master and statements, day book/reports, voucher forms/details, period-lock/financial-year controls, import and remaining Books panels; then product verification and other operations. This batch does not complete Books or the overall redesign.

## Books ledgers and statements checkpoint

- Baseline #564 (`e6ea4d02`); branch `codex/books-ledgers-statements`.
- Ledger/group directories use ReportLedger tables for web/desktop and native mobile cards through the Books context. Statement/edit/delete buttons have descriptive accessible names; groups/ledgers selection exposes pressed state. Search remains mounted while loading; request version guards discard late search responses. Load errors expose retry and hide stale rows.
- Ledger/group editors use RecordEditorDialog with labelled fields, persistent actions and pending-save dismissal/input guards. Original form values, payload conversion, parent-group exclusion and save endpoints remain. Opening balances accept signed decimal values as the previous click-based save did; no new tax/balance arithmetic. Delete uses AppModal instead of window.confirm, preserves system-ledger protection and DELETE endpoints, blocks duplicate mutations, and remains open on failure.
- Ledger and product statements use ReportLedger with voucher links, date filters, original precision, source-provided balances and totals. Opening rows remain present even without movements so closing totals still render. Account narration and product party names are no longer truncated. Quantities remain quantities, not currency.
- Statements clear old data on reload and hide it after errors; retry and existing cancelled-request handling are preserved. No new exports or accounting/stock rules introduced.
- Validation: TypeScript, scoped ESLint, Prettier and whitespace checks passed. Browser/build/native suites not repeated. No real ledger/group mutations, deletes, accounting entries or exports performed. Interactive search ordering, save/delete failure/retry, focus restoration, date changes, empty statements, native cards and source balance/quantity parity still require disposable-data verification.
- Next: Books day book/reports, voucher forms/details, period-lock/financial-year controls, import and remaining Books panels, then product verification and other operations. Overall redesign and production verification remain incomplete.

## Books day book and financial reports checkpoint

- Baseline #565 (`0bb7e494`); branch `codex/books-daybook-reports`.
- Day book and trial balance use ReportLedger tables on web/desktop and cards on native mobile. Day book retains all voucher-line fields, original date/amount formatting, debit/credit totals and voucher links; narration is no longer truncated. Trial balance preserves group labels, all six monetary columns, zero-display semantics and supplied totals. Empty trial balances still show totals separately.
- Trading, P&L and balance sheet use ReportStatements and ReportOutcome. Existing source totals, signed/absolute display choices, gross/net labels, balance flags/difference and last-FY net comparison remain unchanged. Empty sections retain messages and totals. Date/FY/preset controls and balance-sheet as-of behavior remain.
- BooksReportsPanel provides its own report layout context for direct Accounts entry points, including service-mobile. lockedKind drives the active report immediately while still hiding its internal switcher. No backend or financial arithmetic changes.
- Failed reloads hide previous report data and provide retry. Existing cancellation guards remain. CSV endpoints, query parameters and filenames are unchanged; exports are disabled while loading/error/missing data or already exporting, with a duplicate-request guard and existing error feedback.
- Validation: TypeScript, scoped ESLint, Prettier and whitespace checks passed. Browser/build/native suites not repeated. No actual report queries against financial data, downloads, entries or portal operations performed. Interactive platform layouts, date/locked-report switching, empty totals, source parity, last-FY comparison and CSV failure/retry remain to verify with disposable data.
- Next: Books voucher forms/details, period locks/financial years, import and remaining operational Books panels. Product verification and other app operations remain; overall redesign and production verification are incomplete.

## Books voucher editors and details checkpoint

- Baseline #566 (`acf2c31d`); branch `codex/books-voucher-editors`.
- BooksVoucherEditor selects existing app-owned web/desktop/mobile DocumentEditor compositions. CreateVoucherModal and VoucherDeskForm use details/items/review sections, themed fields, selected voucher-type states and labelled custom ledger/product selectors. All existing types, journal/memorandum behavior, stock-line math/filtering, invoice allocations, account option filters and POST payloads remain.
- Voucher detail uses AppModal with persistent actions, ReportMetrics and ReportLedger entries/items. Editing preserves editableBody restrictions and PUT fields; delete uses a nested managed confirmation. Request-version guards discard stale detail responses; detail/ledger lookup failures provide retry. Pending saves disable fields, custom selectors, close and repeat submissions.
- Successful create/delete followed by refresh failure now retries only refresh, not the mutation. Desk resets the posted entry and offers refresh recovery before another post; next-entry focus is restored after pending state ends. This protects acknowledged successes; it is not backend idempotency for ambiguous network failures.
- BooksView keeps the voucher desk and create dialog mounted while the voucher list refreshes, retaining mode and mutation guards. Other parent loading routes remain unchanged.
- Four new Playwright regressions with mocked API responses passed in Chrome: create then failed refresh sends one POST, delete then failed refresh sends one DELETE, Save & next refresh recovery/focus, and BooksView keeping desk mode through refresh. Run `PLAYWRIGHT_CHANNEL=chrome npx playwright test -c playwright.workspace.config.ts --grep 'books voucher'`. Fixture: tests/e2e/fixtures/vouchers.html and vouchers.tsx. No real financial writes.
- TypeScript, scoped ESLint, Prettier and whitespace checks passed. Existing full browser/build/native suites not repeated. Full visual review, all voucher modes/account filters, stock/against-bill rules, native dialogs/scanners, offline/cloud and permission verification remain outstanding. No production data was mutated or deleted.
- Next: period-lock/financial-year controls, import and remaining Books operational panels; product verification and other app modules remain. Overall redesign and production verification are incomplete.

## Books financial-year and period-lock checkpoint

- Baseline #567 (`e0531592`); branch `codex/books-year-period-controls`.
- Financial years use ReportLedger tables/cards with active/closed status, date fields and existing admin action gates. Creation uses RecordEditorDialog; date ordering validation matches the existing backend (start strictly before end). Closing uses AppModal with the original carry-forward/reset/lock/next-year consequences and irreversible warning. Original POST endpoints and request bodies remain.
- Year loading has visible loading/error/retry and request-version guards. Creation/closing share a synchronous mutation guard. After an acknowledged success, further mutations stay blocked until the year list and parent summary refresh; retry refresh never repeats the mutation. Close failures keep the confirmation open with an error.
- BooksView passes its stable loadSummary callback so a successful year change refreshes the visible period lock. Period lock distinguishes the persisted date from the draft date, disables inputs/actions while saving, and retains PUT {lockDate: date|null}, parent update and admin-only editing. Unlock remains available for an applied lock even when its draft input was cleared.
- Four new Chrome Playwright tests using mocked responses passed: close-year pending/Escape guards and failed-refresh recovery (one close POST), read-only mobile cards/action visibility, lock saving and null unlock payload, and financial-year date validation/create payload. Run `PLAYWRIGHT_CHANNEL=chrome npx playwright test -c playwright.workspace.config.ts --grep 'books year controls'`. Fixture: tests/e2e/fixtures/book-years.html and book-years.tsx.
- TypeScript, scoped ESLint, Prettier and whitespace checks passed. No real financial year was created/closed, period lock changed, or balances carried forward. Full browser/build/native suites not repeated. Backend carry-forward, role enforcement, native date/dialog behavior, visual and offline/cloud verification remain outstanding.
- Next: Books outstanding, funds, bank reconciliation, daily status, trade register, PDC, notes and import presentation; product verification and other operations remain. Overall redesign and production verification are incomplete.

## Books operational registers checkpoint

- Baseline #568 (`ffecc6e1`); branch `codex/books-operational-registers`.
- Outstanding parties, party bill details and all-bills views use ReportLedger and ReportMetrics, preserving due/advance/net semantics, party filtering, amount precision, aging helpers and bill/collective FIFO targets. Search and view selectors are labelled; party drill-down is a keyboard-accessible button. Collection uses RecordEditorDialog with disabled pending fields and a synchronous duplicate guard. Payment payload, reference trimming, methods, amount limits and existing API idempotency behavior remain unchanged.
- Outstanding loads discard late responses. Refreshing disables collections; a failed reload hides stale balances/actions and offers retry. An acknowledged successful payment closes its editor; retrying failed balance refresh does not repost it. No backend allocation or financial arithmetic changes.
- Daily status uses metrics and a type ledger, retaining count-vs-money formatting, null balance display, PDC alert and all shortcut destinations. Trade registers preserve conditional GST columns, signed purchase returns, source totals and voucher links. Books notes retain merged descending date/number order, totals, creation types and explicit voucher detail actions. Full party/narration text replaces truncation.
- BooksReportSurface provides shell-specific report context for these panels, including direct Accounts mounts and service-mobile. Daily/trade errors clear/hide stale data and expose retry. Notes loads use request-version guards and keep the creation dialog mounted across refresh.
- Four focused Chrome Playwright checks passed with mocked responses: pending collection and failed balance refresh (one payment POST), signed purchase return tax columns/voucher link, note ordering/detail links, and daily counts/PDC navigation. Run `PLAYWRIGHT_CHANNEL=chrome npx playwright test -c playwright.workspace.config.ts --grep 'books operational registers'`. Fixture: tests/e2e/fixtures/book-registers.html and book-registers.tsx.
- TypeScript, scoped ESLint, Prettier and whitespace checks passed. No real payments, entries or financial exports were performed. Full suites not repeated. Native/visual review, collective FIFO/advance reconciliation, permissions, offline/cloud and all filter/date states still require verification.
- Next: FundBookPanel/QuickFundEntryModal, BankReconPanel, BooksPdcPanel and MiracleImportPanel, then product verification and remaining app operations. Overall redesign and production verification are incomplete.

## Books funds and reconciliation checkpoint

- Baseline #569 (`226de1fb`); branch `codex/books-funds-reconciliation`.
- Cash/bank books and reconciliation use BooksReportSurface and ReportLedger: browser tables, compact desktop tables and native mobile cards. Opening balances and totals remain visible without movements; voucher links, source amounts, precision and balance labels remain. Switching fund kind resets the selected ledger so a cash ledger is never requested from the bank-book endpoint.
- Quick entry uses existing platform document-editor compositions with labelled party selectors and persistent actions. Ledger lookup has retry. Pending posts freeze fields and close actions; acknowledged success followed by a rejected onSaved callback retries only that callback. Save-and-next retains the party and restores amount focus. Existing receipt/payment filters, POST fields and trimming remain. FundBookPanel retains the modal across its asynchronous effect-based report refresh; its callback schedules that refresh rather than awaiting it. Report fetch errors are recovered through the book's Retry loading action. This is not backend idempotency for ambiguous network outcomes.
- Reconciliation guards duplicate mutations and freezes account/date while saving. Request versions discard late report responses. Mark refresh preserves a draft statement balance; statement PUT and mark POST bodies, finite-number validation and server-calculated differences remain unchanged. Loading failures hide stale report actions and offer retry; mutation failures retain editable controls. No accounting algorithms or backend contracts changed.
- Three focused Chrome Playwright regressions passed with mocked responses: empty fund totals/account reset, quick-entry pending guards and refresh-only recovery (one POST), and reconciliation draft preservation/account freeze/statement payload/filtering. Run `PLAYWRIGHT_CHANNEL=chrome npx playwright test -c playwright.workspace.config.ts --grep 'books funds'`. Fixture: tests/e2e/fixtures/book-funds.html and book-funds.tsx.
- TypeScript, scoped ESLint, Prettier and whitespace checks passed. No real entries, marks or statement balances were written. Existing broad/build/native suites were not repeated. Native visual interaction, all account/date states, permission enforcement, source parity and offline/cloud recovery remain to verify.
- Next: BooksPdcPanel and MiracleImportPanel, then product verification/scanner and remaining operations. The overall redesign and production verification remain incomplete.

## Books post-dated cheques and Miracle import checkpoint

- Baseline #570 (`c21d3600`); branch `codex/books-pdc-import`.
- PDC register uses shared report tables/cards with count/amount metrics, keyboard-accessible voucher links, existing status filtering and posted-voucher navigation. Creation uses platform document-editor sections and labelled selectors; existing ledger/bank fallback filters, dates, trimming and POST payloads remain. No posting or memorandum accounting rules changed.
- PDC loads discard late responses, hide stale actions on failure and offer retry. Realise/cancel share a synchronous mutation guard and freeze status/other row actions while pending. Cancellation uses AppModal with cheque context and guarded Escape/close. Creation freezes fields and closing while posting; ledger lookup failures have retry. Successful creation/cancellation closes the editor before refreshing; failed register refresh is retried without repeating the acknowledged mutation.
- Miracle upload, coverage and issue surfaces use shared theme/report layouts, including native mobile coverage cards. Existing translations, counts, legacy coverage fallbacks, skip notes, errors and warnings remain. File input is keyboard-accessible and resets after selection so the same file can be chosen after an upload failure. Multipart transport, archive types, tenant/auth headers and import logic are unchanged.
- Uploads are guarded against overlap. After acknowledged upload success, a failed onComplete callback shows refresh-only recovery and disables another upload until recovered; result coverage/issues remain visible. This protects acknowledged success, not ambiguous network failures or navigation away during upload. Period-lock loading now shows failure/retry instead of presenting an unknown lock as unlocked, and reloads after completion.
- Four focused Chrome Playwright tests passed using mocked APIs: realise followed by failed register refresh (one POST), PDC create payload/pending fields/Escape, cancellation confirmation pending guards, and successful import followed by failed workspace refresh (one multipart upload, coverage/issues retained). Run `PLAYWRIGHT_CHANNEL=chrome npx playwright test -c playwright.workspace.config.ts --grep 'books PDC import'`. Fixtures: tests/e2e/fixtures/book-pdc-import.html and book-pdc-import.tsx.
- TypeScript, scoped ESLint, Prettier and whitespace checks passed. No real cheque was created/realised/cancelled and no real archive was uploaded. Broad/build/native suites were not repeated. Archive extraction/data parity, backend permissions, all status/filter states, native file pickers/dialogs, visual review and offline/cloud workflows remain pending.
- Next: dedicated product verification/scanner web/mobile presentation, then rewards/warranty/replacements, hospitality, remaining settings/admin/service-specific screens and cross-platform verification. Books presentation coverage has advanced; the overall redesign and production verification are still incomplete.

## Product verification layouts checkpoint

- Baseline #571 (`13c69e92`); branch `codex/product-verification-layouts`.
- WebSearchVerifyPanel owns the browser results/selected-record columns (stacked in narrow browsers); MobileSearchVerifyPanel owns touch-first search and detail drill-down with Back to search and Scan another barcode. Electron retains DesktopSearchVerifyPanel. Shell selection uses isMobileAppShell/isElectronAppShell rather than treating browser desktops as Electron.
- packages/design/verification.ts owns shared result/search/party/staff/props types. Shared VerificationContent renders themed records and feature-gated product history with report tables/cards; shared fetching, print generation and camera scanner integration remain in ProductVerificationView. No platform imports another platform's presentation types.
- Existing product/party/customer/challan/staff search information, party print/PDF action, recent payment/distribution records, signed party balance, staff salary/bonus total and clamped advance-due calculation remain. Web/mobile recent lists show up to eight entries. Product warranty/vendor/customer/reward/replacement visibility follows existing result feature flags. Zero price and GST values are now explicitly visible; replacement status is displayed alongside existing history.
- Query changes invalidate pending search/detail requests and clear both party and staff selection. New verification/party/staff selections discard late prior responses. Manual Enter verification works across all three layouts; web/mobile also provide a Verify barcode button. Request failures have a distinct error/retry path instead of becoming Not Found; found:false still shows Product not found. Scanner feature visibility and its existing onScan/onClose lifecycle remain unchanged.
- Five focused Chrome Playwright checks passed with mocked data: stale search response, verification error versus not-found/retry, late verification invalidated by typing, mobile drill-down/feature gates/zero values/scan callback/no overflow, and staff totals/query reset. Run `PLAYWRIGHT_CHANNEL=chrome npx playwright test -c playwright.workspace.config.ts --grep 'verification layouts'`. Fixtures: tests/e2e/fixtures/verification.html and verification.tsx. Mobile fixture exercises the presentation component, not a native camera.
- TypeScript, scoped ESLint, Prettier and whitespace checks passed. Broad/build/native suites were not repeated. No real company records, camera streams or print jobs were accessed. Real device scanning/camera permission/cancellation, keyboard scanner input, feature/role matrices, cross-tenant API enforcement, print parity, both themes and offline/cloud workflows remain to verify.
- Next: rewards, warranty and replacement presentation; then remaining hospitality, settings/admin/service-specific screens and desktop/mobile analytics polish. Overall redesign and production verification remain incomplete.

## Rewards and customer-care layouts checkpoint

- Baseline #572 (`0e1dcda1`); branch `codex/customer-care-layouts`. This batch covers rewards only; warranty and replacements were inspected and remain next.
- CustomerCareSurface selects app-owned web/desktop/mobile layouts through shared presentation slots. Browser places balance and vendor summary above the history ledger; desktop uses a balance/summary sidebar; mobile stacks touch-sized actions and report cards. Workspace tokens replace fixed white/gray surfaces. CSV fields/filename, signed points, filters and vendor summary values remain.
- Rewards loading uses request versions and visible error/retry. Failed loads hide stale history and mark balance unavailable; stale filter responses cannot replace current results. Redemption and export stay disabled while balances load or are unavailable. Vendor list/dashboard scoping and existing redemption payload (including userId D1), parseInt/minimum/balance rules remain unchanged; backend permissions are not modified.
- Redemption settings failures now show retry and block redemption instead of silently substituting default thresholds. AppModal manages focus, Escape and mobile back; pending redemption guards close, fields, filters and duplicate submissions. Acknowledged success closes/resets the editor before refreshing; failed refresh is recovered through Retry loading without another POST. The optional non-vendor summary remains best-effort as before.
- A focused mobile test exposed stale vendor balance after redemption: rewards writes invalidated rewards cache but not dashboard/vendor. Successful redemption now invalidates that vendor dashboard cache before refreshing the balance. No points arithmetic or server mutations changed.
- Four focused Chrome Playwright checks passed with mocked APIs: pending redemption plus failed balance refresh (one POST), settings failure/retry and configured minimum, stale filtered history, and mobile vendor scoping/cards/payload/fresh balance. Run `PLAYWRIGHT_CHANNEL=chrome npx playwright test -c playwright.workspace.config.ts --grep 'rewards layouts'`. Fixtures: tests/e2e/fixtures/rewards.html and rewards.tsx. Reviewed the mobile screenshot; this emulates shell selection, not a native binary.
- TypeScript, scoped ESLint, Prettier and whitespace checks passed. No real points were redeemed or exports generated. Broad/build/native suites were not repeated. Full role/tenant enforcement, threshold edges, CSV output, desktop visual review, both themes, native modal behavior and offline/cloud workflows remain pending.
- Next: WarrantyView and ReplacementsView. Preserve activation/update payloads, vendor/status/date filters, pagination, barcode allocation checks and replacement rules; guard stale validation responses and pending saves. Overall redesign and production verification remain incomplete.

## Warranty and replacement layouts checkpoint

- Baseline #573 (`af69b26e`); branch `codex/warranty-replacement-layouts`.
- Warranty and replacement registers use CustomerCareSurface with the existing app-owned web/desktop/mobile compositions and shared ReportLedger tables/cards. Warranty retains vendor/search/status/date filtering, pagination, dates and current-page CSV fields. Replacement retains local search fields, vendor scope, full reason/customer information and filtered CSV fields. Empty filtered exports are disabled.
- Activation, warranty details and replacement creation now use AppModal platform frames, labelled fields and persistent footer actions. Pending saves synchronously block repeat submissions, field editing and Escape/back/close. Existing create/update payloads, trimming, validation, date values and notifications remain. Details show the existing status even when it is outside the editable Active/Under Claim choices (e.g. Expired), preventing a misleading blank selector.
- List loads have request-version guards, visible errors/retry and stale-data action protection. Acknowledged activation/replacement success closes the editor before refreshing; refresh failures retry GET only. Warranty updates retain the editor with returned values, and block further saving until a failed list refresh is recovered. No warranty expiry, replacement stock or backend authorization rules changed.
- Replacement validation responses are discarded after barcode edits, dependent old-barcode changes, closing the editor, vendor-scope change or unmount. Old-barcode rechecks clear both validations; new edits clear the new check. Validation-triggered customer prefill preserves fields edited while the request was pending. Save still requires both existing valid checks and uses the old barcode's vendor ID.
- Four focused Chrome Playwright checks passed with mocked APIs: activation pending/failed-refresh recovery (one POST), vendor-scoped mobile details preserving Expired and update payload, old/new validation responses arriving after edits, and replacement payload/pending/failed-refresh recovery (one POST). Run `PLAYWRIGHT_CHANNEL=chrome npx playwright test -c playwright.workspace.config.ts --grep 'warranty replacement layouts'`. Fixtures: tests/e2e/fixtures/warranty-replacements.html and warranty-replacements.tsx. Mobile shell detection is simulated after native module imports; no native binary is exercised.
- TypeScript, scoped ESLint, Prettier and whitespace checks passed. No real warranties were activated/edited, barcodes validated, replacements recorded or CSVs downloaded. Broad/build/native suites were not repeated. Real expiry/stock allocation/role enforcement, date/pagination combinations, CSV parity, native hardware input/back behavior, both themes and offline/cloud verification remain pending.
- Next: individual settings sections and permission-driven controls (including reward rules), then hospitality, remaining service-specific/admin presentation and desktop/mobile analytics polish. Overall redesign and production verification remain incomplete.

## Reward-rule settings checkpoint

- Baseline #574 (`44015276`); branch `codex/reward-rules-settings`.
- RewardRulesView uses CustomerCareSurface's app-owned web/desktop/mobile layouts: redemption settings and milestone count overview, report tables/cards and labelled actions. Existing rule fields, export columns/filename, rule defaults, API endpoints and canWriteAccess gate remain. Numeric zero values display explicitly rather than as blank fields.
- Read-only settings inputs are disabled, mutation actions/dialogs are hidden and handlers still check write access. Full-access create/edit/delete use AppModal with rule context, inline errors, pending field/close/Escape guards and a synchronous shared write guard. Back navigation and other writes are disabled while a request is pending. Backend permissions and rule-award arithmetic are unchanged.
- Rule and redemption-setting loads are independent, version guarded and have separate failure/retry states. Failed loads no longer silently expose fallback settings or stale rule actions. Rule refreshes do not overwrite unsaved redemption-setting drafts. A successful settings PUT updates fields from its returned values and shows confirmation. Acknowledged rule create/update/delete closes its editor before list refresh; failed refresh retries GET without repeating the write. Failed deletion retains the confirmation for correction/retry.
- Four focused Chrome Playwright checks passed with mocked APIs: mobile read-only fields/actions and zero values, pending settings PUT/server-returned values, create then failed rules refresh with a preserved settings draft (one POST), and deletion failure/retry with pending confirmation guards. Run `PLAYWRIGHT_CHANNEL=chrome npx playwright test -c playwright.workspace.config.ts --grep 'reward rules layouts'`. Fixtures: tests/e2e/fixtures/reward-rules.html and reward-rules.tsx.
- TypeScript, scoped ESLint, Prettier and whitespace checks passed. No real settings, rules or reward points were changed and no CSV was downloaded. Broad/build/native suites were not repeated. Server access enforcement, rule-award behavior, all threshold edge cases, edit path, exports, native interaction, both themes and offline/cloud workflows remain to verify.
- Next: SettingsView user/access-management presentation and dialogs, then communications and other settings details; hospitality, remaining service/admin presentation and desktop/mobile analytics polish also remain. Overall redesign and production verification remain incomplete.

## Settings user/access-management checkpoint

- Baseline #575 (`7122968c`); branch `codex/settings-user-access`. User confirmed they created the preceding reward-rule PR; GitHub verified it was already merged.
- UserAccessPanel extracts the directory, forms, lookup/loading and user mutations from SettingsView. It uses CustomerCareSurface's app-owned web/desktop/mobile compositions and ReportLedger tables/cards. Create/edit/delete use managed platform dialogs; module permissions are labelled radio groups with touch-sized targets instead of a fixed-width table.
- userAccessPolicy.ts moves existing presets and helpers without changing their policy: Admin/Super Admin gate, offline-mobile exclusion, soft-deleted-row filtering, legacy print shown as Read, hidden-module relevance, settings Write restricted to Admin roles, hospitality presets and default role fallbacks remain. Self-edit/delete actions stay unavailable; handler guards also reject self targets. Existing vendor requirement, branch omission/clear behavior and create/update/delete payloads remain.
- List failures now show error/retry and unknown capacity rather than resetting to an unlimited plan. Late list/lookup responses are discarded. Vendor/branch lookup failures show retry and block saves so an incomplete choice list cannot silently drop an assignment. All writes share a synchronous guard; fields, dialog close/Escape and other directory writes are disabled while pending. Successful writes close/reset forms before refresh; failed refresh retries reads only. Delete confirmation retains the anonymization/no-login consequence; failed mutations keep the relevant dialog open.
- Five focused Chrome Playwright checks passed with mocked APIs: non-admin visibility/no fetch, list failure/plan/self/deleted guards, vendor creation/branch/pending payload, mobile legacy print permissions/branch clearing/hidden module, and lookup failure plus delete/refresh recovery (one DELETE). Run `PLAYWRIGHT_CHANNEL=chrome npx playwright test -c playwright.workspace.config.ts --grep 'user access layouts'`. Fixtures: tests/e2e/fixtures/user-access.html and user-access.tsx. The mobile shell is simulated; no real user was created, edited or deleted.
- TypeScript, Prettier and whitespace checks passed. Scoped ESLint has no errors; SettingsView retains three pre-existing warnings (unused Palette and two effect-dependency warnings). New panel/policy/fixture code has no lint warnings. Broad/build/native suites were not repeated. Backend role/tenant enforcement, complete role/hospitality/vendor/branch matrix, enclosing SettingsView navigation, native back/keyboard, both themes and offline/cloud integration remain pending.
- Next: EmailSettingsPanel and WhatsApp communications presentation, then remaining identity/bill/data settings, hospitality and service/admin screens. Overall redesign and production verification remain incomplete.

## Communications settings checkpoint

- Baseline: main `d8f98a16` (merged #576). Branch: `codex/communications-settings`.
- EmailSettingsPanel and WhatsAppWebPanel now use the existing app-owned CustomerCareSurface layouts: web overview, desktop summary rail and mobile stacked controls with delivery-history cards. SettingsView keeps its Admin and tab visibility gates; duplicate legacy card headers are removed. Shared workspace tokens, labelled inputs and 44px controls are used, including a scoped dark-mode selected-control contrast fix.
- Email setup retains SMTP presets, SSL, sender, optional password replacement, subject/template placeholders and the existing API payload. Blank password still preserves credentials; successful save clears the password input. Save/test actions share a synchronous pending guard, disable edits and navigation while pending, and retain drafts on failure. Sending a test requires saved settings and explains that delivery goes to the saved sender address. Loading/history failures show retry instead of permanent loading or a false empty result. Server errors from credential operations are not echoed into the UI.
- WhatsApp retains connect/disconnect, linking QR, invoice template save/reset, broadcast access and reminder history. Pending sessions now resume polling on mount. Recursive polling avoids overlapping reads, ignores stale responses after connection mutations/unmount, and offers status retry on failure. Mutation completion refreshes status, including ambiguous failures, without automatic mutation retries. Template load failure cannot overwrite a stored template with defaults; failed saves retain the draft. Template editor uses a local ref and unique label ID, and placeholder insertion respects its existing 1024-character limit. Invoice rendering helper and API/backend behavior are unchanged.
- Six focused Chrome checks use mocked APIs: email load retry, credential-preserving save and test gating, pending controls, mobile history retry/cards, template/password failure recovery, resumed WhatsApp polling and post-disconnect status retry, WhatsApp template/reminder retries, and guarded connect/QR flow. Command: `PLAYWRIGHT_CHANNEL=chrome npx playwright test -c playwright.workspace.config.ts --grep 'communications settings'`. Mobile light template and dark history screenshots reviewed. TypeScript, scoped lint (zero errors, three pre-existing SettingsView warnings), format and whitespace checks pass.
- No real email, WhatsApp message, campaign or account change was sent. Browser fixtures simulate desktop/mobile shells; native devices, complete SettingsView integration, tenant/backend permission enforcement and live provider interoperability remain unverified. Broad/build/native suites were not repeated.
- Next: **WhatsAppBroadcastPanel**. Preserve recipient modes, selection, attachments, campaign progress and recipient history while adding platform presentation, explicit loading/retry states, accessible controls, pending guards and reliable polling. Then remaining identity/bill/data settings, hospitality, service/admin screens and desktop/mobile analytics polish. Overall redesign and production verification remain incomplete.

## Broadcast composer checkpoint

Branch `codex/broadcast-settings` starts from merged #577 (`e993af27`). Campaign composition now has a workspace surface, touch-sized controls, labelled message/search inputs and selected audience state. Search-result bulk selection preserves selections outside the filter. Recipient load failures offer retry and block sends, stale list responses are ignored, and a native disabled fieldset plus synchronous pending guard protects sends and edits. Disconnected sessions cannot submit through the handler. Existing recipient modes, API payloads and attachments remain.

Validation: TypeScript and scoped ESLint pass; focused mocked browser coverage exercises failed recipient loading, filtered selection preservation and pending send protection. No actual campaign was sent. Full native/integration review remains pending.

Next: broadcast connection/history load errors, campaign polling recovery and resumption, recipient delivery-history presentation, attachment validation and visual review. This is the composer checkpoint, not completion of the entire broadcast redesign. Continue in the durable redesign worktree and preserve the original checkout.

## Broadcast history checkpoint

Latest branch: `codex/broadcast-history`, based on merged #578 (`28a6e8b1`). Campaign and recipient history now use ReportLedger tables/cards via the existing platform layout context. Overview failures and recipient failures expose retries. Pending recipient states are displayed accurately instead of being marked failed. Running campaigns resume polling on mount; recursive requests avoid overlap, ignore stale results after cleanup, stop on failure and offer read-only retry. No automatic campaign resubmission occurs. Audience selection now exposes aria-pressed.

TypeScript and scoped lint pass. Focused mocked composer and history/recovery browser checks pass; no real messages sent. Native and visual verification remain pending. Next: attachment validation/read lifecycle, ambiguous send-failure recovery and multi-running-campaign review, then remaining identity/bill/data settings. The broadcast redesign and full production verification remain incomplete. Resume this checkpoint instead of older branch instructions above.

## Broadcast attachment and uncertain-send checkpoint

Latest branch `codex/broadcast-send-recovery`, based on merged #579 (`60bf8bfe`). Image inputs validate non-empty JPEG/PNG/WebP files up to 5 MB; object URL previews are revoked on replacement/removal/unmount. Attachment read errors and aborts fail before submission. Successful sends reset the file input. Placeholder insertion respects the message length limit.

Unconfirmed POST outcomes retain the draft and block another send in the mounted panel. Users can refresh history (GET only), review it and explicitly acknowledge duplication risk before enabling a new send. This is not backend idempotency: the guard does not survive remount/reload, and history can be delayed. Backend idempotency and durable recovery remain future work.

TypeScript and scoped lint pass; focused mocked checks cover invalid/valid attachment selection and removal, uncertain submission lock, history refresh, acknowledgment and existing composer/history flows. No real messages sent. Native/visual and real attachment interoperability remain pending. Next: multi-running-campaign review and durable submission recovery, then remaining identity/bill/data settings. Preserve the original checkout; continue in the redesign worktree.

## Multiple-campaign monitoring checkpoint

Latest: `codex/broadcast-campaign-monitor`, based on merged #580 (`99c95fd4`). All running campaigns returned by overview are now polled sequentially. A failed status read does not prevent other campaigns in that round from updating; a visible read-only retry resumes updates. History preserves its row order and displays all API-returned rows rather than silently truncating to five. The progress summary identifies its campaign.

TypeScript/scoped lint and focused mocked broadcast checks pass, including two concurrent running campaigns, one failing status request and six history rows. No real messages sent. Native and visual review remain outstanding. Durable uncertain-send recovery/backend idempotency remain unresolved; the current acknowledgment guard still lasts only for the mounted panel. Next: evaluate tenant-scoped backend idempotency before claiming reliable resend protection, or continue the remaining identity/bill/data presentation work with this limitation documented.

## Business identity / tax presentation checkpoint

Latest branch `codex/business-identity-settings`, based on merged #581 (`73893f0f`). Company identity and desktop GST forms now use workspace form spacing and pending-save disabled fieldsets. Duplicate GST controls are extracted into BusinessTaxFields with unique labels, aria-pressed presets, a visible zero custom rate, and narrow-screen stacking. Existing preset values, Admin gates, company/GST tab placement and profile save implementation are unchanged. No tax-rate correctness or compliance claim is made.

TypeScript, formatting, whitespace checks and scoped lint pass (three existing SettingsView warnings). No new browser or native tests run for this presentation extraction; authenticated visual/keyboard and profile-save integration review remain pending. No real profile data changed. Next: remaining company appearance and billing/data settings presentation. Durable campaign duplicate-send prevention remains a separate backend reliability task.

## Appearance settings checkpoint

Latest branch `codex/appearance-settings`, based on merged #582 (`71c9e161`). Appearance controls use scoped workspace styles, responsive option grids and at least 44px control heights. Language/navigation choices have labelled groups and aria-pressed selection; language options identify their language. Navigation visibility labels wrap, switches retain their existing accessible names/states, and reduced motion disables their transitions. Preference storage, role-derived tab availability, voice selection and handlers remain unchanged.

TypeScript, formatting and whitespace checks pass. Scoped lint reports only the same three SettingsView warnings. No new browser/native tests or authenticated visual checks performed for this presentation-only batch. Next: billing preferences and data-management presentation; full theme/keyboard/native review remains pending. Durable campaign idempotency remains a separate unresolved backend task.

## Billing preferences presentation checkpoint

Latest branch `codex/billing-preferences`, based on merged #583 (`9873afb2`). Billing preferences use scoped workspace form spacing, section separators, touch-sized controls and reduced-motion handling. GST/barcode/warranty/reward toggles expose labelled switch states; hospitality price choices expose selected state. Custom units, footer and FSSAI inputs have accessible names. A disabled fieldset prevents edits while saving. Existing API payload, GST/HSN coupling, platform/business feature gates, invoice preview and normalization remain unchanged.

TypeScript, formatting and whitespace checks pass; scoped lint has the same three SettingsView warnings. No browser/native test or real settings write performed. Authenticated visual/save integration review remains pending. Next: data-management presentation, plus separate billing reliability work for failed initial loads and asynchronous logo/signature read lifecycle. Durable broadcast idempotency remains unresolved.

## Data-management presentation checkpoint

Latest branch `codex/data-management-settings`, based on merged #584 (`d9b86397`). Data-management actions have responsive grouping, workspace spacing, larger controls and labelled backup preference fields. Restore file selection is now visually hidden but keyboard-focusable, with a visible focus outline on its label. PercentProgressBar exposes its existing stage label as its accessible name. Existing Admin/platform gates, export/restore handlers, destructive confirmation and scheduling behavior are unchanged. Cloud automatic backup remains a preference only as already explained in the UI.

TypeScript, formatting and whitespace checks pass; scoped lint has the same three SettingsView warnings. No actual backup/export/restore or browser/native check performed. Next: billing settings load/file-read reliability, backup preference save/error handling and authenticated keyboard/visual review. Durable campaign idempotency and broader platform verification remain unresolved.

## Consolidated settings reliability checkpoint

Billing loads now distinguish failure from defaults and provide retry. Bank lookup recovery is separate from the form draft. A synchronous save guard protects pending writes; image reads block editing/preview/save, expose errors, support same-file retry and are cancelled on cleanup. Failed saves retain drafts; optional local style caching cannot turn a successful server save into an apparent failure. Existing payload normalization and GST/HSN coupling remain.

BackupPreferences replaces four overlapping auto-save handlers with one explicit validated save. Initial failures expose retry; write failures retain drafts and display errors; controls lock while pending. Empty email is explicitly cleared, offline frequencies normalize to supported choices, and parent last-backup timestamps survive preference updates. Parent Admin/platform gates and export/restore handlers remain.

Focused mocked browser coverage verifies load/save failure recovery, GST coupling, pending controls, bank retry, image read failure/success, explicit backup saves, offline frequency normalization and custom interval validation. No real company settings, backups, restores or messages were changed. Full authenticated/native integration remains unverified.

## Hospitality guest-queue workflow checkpoint

Web uses an intake column and stacked ledgers, desktop uses reception controls beside a two-lane board, and mobile uses called/waiting cards with expandable intake. App-owned layout files share a presentation-only slot contract. The queue controller retains server ordering, API paths/payloads and parent application permission gates. No capacity restriction was added beyond displaying existing seat counts.

Issue token, call-next, call, seat, no-show and leave all use a synchronous pending guard and visible errors. Polling waits for the previous refresh and stops on failure; read-only refresh recovers without repeating an acknowledged mutation. Failed mutation results prompt queue review. Drafts survive failures; successful token creation clears intake before refresh. AppModal supplies platform presentation/focus handling; closing is blocked during a seating request. Refreshes remove unavailable tables and invalidate guests no longer called.

Six focused mocked workflow checks pass; TypeScript, scoped lint, formatting and whitespace checks pass. Web, desktop and mobile screenshots reviewed. No live guest/table writes performed. Full authenticated role/backend-race and physical-device review remain pending. Next: complete floor/table-order workflow as one coherent batch.

## Floor / table-order checkpoint

Table editing and order entry use AppModal with guarded close behavior. Wide dialogs use order/menu columns; mobile remains stacked. Failed menu reads retry independently from table opening; direct order mutations have pending guards and visible errors. Modifier deselection preserves other group choices; billed orders hide menu entry. Membership pending work locks parent controls/closing. Table-save drafts survive failure, fields disable while pending, and floor GETs avoid overlap.

Four mocked workflow checks, TypeScript, scoped lint, format and whitespace checks pass. No real records/payments changed. Native printing, backend races, full membership, CSV and bulk-management verification remain pending; see the consolidated tracker. Next: kitchen/waiter workflow batch.

## Kitchen / waiter ticket checkpoint

The kitchen uses queued, preparing and ready lanes with parcel handover, search and platform-specific layouts. A shared feed serializes reads and mutations, stops polling on read failure, guards repeated actions and refreshes after writes. Waiter service adds search, status filters and guarded admin bulk cancellation with an exact-table confirmation. Existing API paths and role gates remain in place.

Four focused mocked Chrome checks and TypeScript pass. The checks cover kitchen transitions and failed writes/refreshes, mobile parcel handover and layout, exact-table bulk cancellation, and waiter search/restrictions. Scoped lint was reported passing by the prior session. Full authenticated role/backend race, native printing and physical-device verification remain pending; no live hospitality records were changed.

## Cash Book workflow checkpoint

Cash Book now has separate web, desktop and mobile layouts with guarded entry and branch dialogs. Branch-assigned users can record entries; head-office entry access stays read-only. Date defaults use the local calendar date, and net movement is labelled as money in less money out for the period rather than a cash balance. Filtered reads discard superseded results; failed loads and writes expose recovery without false zero totals or duplicate pending writes.

Five focused mocked Chrome workflow checks pass, covering role presentation, superseded filters, failed drafts and duplicate saves, deletion confirmation, branch management and load retry. Web, desktop and mobile fixture screenshots were reviewed. TypeScript, scoped Prettier and whitespace checks pass; scoped ESLint has no errors and one pre-existing prefer-const warning in the workspace test file. No live records were changed. Authenticated role/backend race testing, broad regression/build coverage and native physical-device verification remain pending. Next: service and administration workflows.

Web, service-mobile and service-phone Vite builds pass with PGlite and chunk-size warnings; native package builds were not run.
