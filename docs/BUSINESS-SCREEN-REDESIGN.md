# Business-screen redesign progress

> Current plan: [REDESIGN-REMAINING.md](REDESIGN-REMAINING.md). This supersedes older “next” instructions below. Deliver complete workflow batches, not small styling PRs.

Current checkpoint: `codex/hospitality-menu`, based on merged parcel PR #590 (`64c9d443`). Menu/category/modifier management, catalog filters, guarded editors/deletion and import uncertainty handling are grouped in this batch. See REDESIGN-REMAINING.md for verification limits.

This is an incremental redesign, not a claim that every business screen is finished. The approved landing page, login film and warm-paper/charcoal brand remain the reference.

## Ownership and shared code

- `apps/web/features`: browser-specific catalog, master directory and settings navigation.
- `apps/desktop/src/features`: desktop accounts, distribution list/details, finance, inventory, masters, purchases, settings and verification panels.
- `apps/mobile/src/features`: mobile accounts, finance, inventory, masters and settings panels.
- Existing platform analytics panels remain in their app folders.
- `src/features`: shared workflow controllers, loading, permissions, mutations, dialogs and the screens not yet separated. Moving those controllers into platform folders would duplicate business logic; extract presentation through typed props instead.
- `packages/design/inventory.ts`: shared inventory props and existing display calculations. Stock pack conversions and GST price displays must stay consistent across platforms.
- `packages/design/settings.ts` and `vendorFinance.ts`: shared presentation types and finance-row visibility helper; mobile no longer imports the desktop finance module.

Fourteen existing desktop/mobile panels were relocated, with their relative imports updated. The relocation itself does not constitute a new visual design for those panels.

## Screen status

| Area | Current state | Remaining work |
| --- | --- | --- |
| Inventory | Independent web ledger, existing desktop panel and native mobile cards; controller preserved | Real-company web/desktop review, metal/pack edge cases and device interaction |
| Master directory | Independent web hub; customer/vendor, bank, staff/payment history and price lists use web tables, desktop inspectors and mobile cards; platform editor frames | Interactive/native review; vendor invoice/payment hub and remaining pricing/credential dialogs now adapted in the latest checkpoint |
| Settings | Independent web topic strip, desktop sidebar and mobile sheets | Presentation adapted through identity, appearance, billing and data management; consolidated billing/backup reliability batch implemented. Authenticated/native, permissions and end-to-end backup/restore review remain; see REDESIGN-REMAINING.md |
| Accounts | Independent browser report directory and parameters; separate desktop/mobile panels; P&L, Balance Sheet, Cash Flow, Ledger, Day Book and Fine Metal use the themed report kit (tables on web/desktop, cards on mobile) | Registers, Notes and GSTR-2B/3B/ITC adapted through #563; remaining Books panels and real report/export/printing/device review |
| Vendor finance | Browser ledger and full-page statement; existing desktop inspector/mobile cards; stale selection/allocation protection | Payment/reminder/bank-preview dialogs extracted in #536; real payment, print and device review |
| Distribution | Browser ledgers/details, desktop panels and native goods-distribution cards; platform creation/edit/payment/split/export dialogs | Service-business-specific presentation; interactive delivery, vendor-role, returns, document halves and compliance review |
| Purchases | Browser supplier/expense ledger, native mobile cards, desktop directory; supplier history now uses all three record layouts; platform creation/detail/payment/return dialogs | Interactive purchase/return, pack/RCM, native import/scanner and permission review |
| Product verification | Dedicated web results/inspector workspace and mobile drill-down; existing Electron panel; shared controller/types with request guards | Native camera/scanner, full feature/role matrix, printing and visual review |
| Analytics | Independent browser layout (KPI strip, calendar, ranked ledgers, payroll, masters); existing desktop and mobile panels | Interactive review in both themes and narrow browsers; desktop/mobile visual refresh |
| Invoices / quotations | Independent web ledger, desktop selection/inspector and mobile cards; common display-only contract | Platform dialog frames and invoice-detail shell implemented; invoice controls/editor section composition and quotation list/detail now platform-adapted; quotation creation/conversion dialogs now adapted; shared leaf field components and interactive review remain; GST-on and cloud/native workflow review pending |
| Sales | Web entry/history flow, desktop side-by-side panes, mobile entry/history tabs; entered values survive tab changes | Form internals, transaction controller and sale-sharing actions still shared; real vendor/metal workflows need review |
| Orders | Platform document lists and create-dialog frame; labelled fields and persistent creation footer; shared controller retained | Platform detail uses item ledger/inspector/cards with guarded loading/actions; creation forms now use platform sections and mobile item cards; adapt list headers; verify transitions, fulfillment and imports against disposable data |
| Books | Platform workspace, overview and product/voucher lists merged in #564; ledger/group directories and editors plus account/product statements merged in #565; day book and core financial reports merged in #566; voucher editors/details merged in #567; year/period controls merged in #568; outstanding, daily status, trade registers and Books notes merged in #569; cash/bank books, quick entries and reconciliation merged in #570; PDC and Miracle import adapted in this checkpoint | Full interactive/native, permissions, accounting parity, export and import verification |
| Rewards / warranty / replacements | Rewards, warranty and replacements use app-owned web overview, desktop sidebar and mobile cards; managed dialogs, save guards and barcode-check invalidation | Reward-rule/redemption settings now adapted; full role/threshold/date/pagination/native verification remains |
| Cash Book | Multi-branch workflow and branch fixes merged in #550–552, #554–555 | Design consistency, platform parity and branch-role review; retain latest backend scoping |
| Hospitality | Existing floor, waiter, kitchen, queue, parcels, menu, members and reports retained | Role-appropriate tablet/desktop/mobile layouts and operational testing |
| Super-admin | Existing workflows retained | Separate administrative screen review; preserve tenant boundaries |

## Interaction improvements

- Browser inventory provides search, availability, column selection, export/import, barcode details, stock entry, editing/deletion, GST inclusion and metal intake using existing controller callbacks and permission flags.
- Wide inventory tables scroll within their own region on narrow browsers. Native inventory continues to use its existing mobile presentation.
- The column picker has an accessible name, expanded state, a larger hit target and Escape-to-close with focus restoration.
- Shared mobile filter pills, empty-state actions and labelled floating actions have 44px minimum height; mobile list labels use larger text.
- New web styles use the existing light/dark workspace tokens. No animation or additional runtime library was added.

## Verification

- `npm run test:e2e:workspace` uses a Vite development fixture with synthetic records. It verifies stock-pack and GST display, filtering, row actions, read-only controls, column selection/Escape focus, hidden settings sections, keyboard activation, master-directory search/navigation, narrow-screen overflow and a 44px mobile action.
- Use `PLAYWRIGHT_CHANNEL=chrome npm run test:e2e:workspace` when Chrome is installed and the Playwright Chromium binary is unavailable. Normal runs use Chromium.
- The fixture lives under `tests/e2e/fixtures` and is not a production build entry. It checks presentation contracts, not real backend authorization.
- Expanded offline smoke covers onboarding, client creation, invoice creation, print-preview content, partial payment, reload and final payment. Run `npm run build:service-mobile` before `npm run test:e2e:service-mobile`.
- Type checking and focused lint passed (zero lint errors; 15 existing warnings in migrated/legacy modules at the last full lint run). Five UI fixture tests and all three offline smoke tests passed. Web, offline-mobile and unified-phone production builds all passed. Existing warnings are not resolved by this UI migration.
- Physical devices, native printing, signed installers, cloud billing workflows, contrast audit and full accessibility review are still pending.

## Next implementation batch

Continue with Books cash/bank fund books and quick entries, bank reconciliation, PDC and import, then product verification and other modules. Voucher creation, desk and detail/edit/delete are adapted in the latest checkpoint. Accounts registers, Notes and GSTR-2B/3B/ITC now use the report kit. Service-business-specific distribution presentation is still retained. Remaining operational areas include product verification, Books, rewards, warranty/replacements, hospitality and super-admin. Review the new Cash Book alongside these screens. Existing platform shells are not evidence that every retained panel has been redesigned. Keep financial, stock, permission and sync controllers shared. Interactive, native-device, cloud/offline, accessibility, performance and signed-release verification remain a separate completion stage.

## Billing continuation checkpoint

- `packages/design/billingDocuments.tsx` contains a display-only row/action contract. It does not fetch data or calculate tax/outstanding balances. Controllers provide formatted values and already-authorized callbacks.
- `apps/*/features/billing` (under `src` for desktop/mobile) owns the three document-list compositions. Quotations show validity, not invoice balances. Web now exposes the same print/share actions available on mobile.
- Desktop selection is keyed by record ID and falls back to a surviving row when filtering/removal hides the selected document. Mobile has direct print/payment actions and an expandable secondary-action group.
- Sales compositions live in platform `features/sales` folders. Mobile tab switching keeps form DOM mounted, supports keyboard arrow/Home/End navigation, and preserves entered customer details. The existing camera scanner and sale mutation/sharing behavior remain in `SalesEntryView`.
- Ten UI fixture tests passed, including all three billing layouts, selection recovery, disabled actions, quotation validity and mobile sales draft preservation. Three offline smoke tests passed, extended to verify first-quotation creation remains reachable from an empty mobile list. These fixtures are not proof of native-device or cloud backend behavior.
- Invoice/quotation headers, filters and form internals still need platform adaptation; the following checkpoint adds the platform dialog frames and invoice-detail shell. This checkpoint does not finish the full redesign.

## Dialog and Orders continuation checkpoint

- App-owned `components/{Web,Desktop,Mobile}Dialog.tsx` frames consume the shared `packages/design/dialog.tsx` contract. `AppModal` owns focus, Escape, reduced-motion preference and reference-counted body scroll locks; accounting controllers are unchanged.
- Native mobile uses full-screen large editors and bottom sheets for short dialogs. Desktop uses a compact window; browser dialogs remain centered and constrain body scrolling. Footer actions remain visible.
- `activeDialog` recognizes visible dialog layers using the app's numeric ancestor z-index conventions. It is not a general stacking-context implementation; review this helper if overlays introduce different stacking contexts. Unmanaged print preview remains outside the parent focus trap.
- FormField associates direct native controls with labels and hint descriptions; nested/custom controls still need explicit IDs. Invoice customer selection now has an explicit association.
- Orders shares only the display contract: web ledger, desktop inspector and mobile cards. Existing order detail, status/fulfillment/delete/import operations remain in the controller. No new financial mutations or calculations were introduced.
- Final checks: 15 UI tests, three disposable offline smoke tests, typecheck, web/unified-phone/offline builds. Focused lint: zero errors and two existing invoice hook warnings. Large-bundle build warnings remain. UI screenshots were inspected for mobile full-screen and desktop window layout; these use synthetic fixture content.
- Continue with billing form internals and controls, order detail content, accounts/finance and master record screens. Native-device, cloud, GST-on and complete accessibility/performance verification remain outstanding.

## Accounts and vendor-finance continuation checkpoint

- Web owns a searchable Accounts/Compliance directory and report workspace. Only the controller-supplied report categories are listed. Date/FY/period parameters, GST/ITC selectors, export availability, guide and self-contained books behavior are preserved. Input labels are explicitly associated with select controls.
- Vendor finance uses a browser ledger and separate full-page statement. Zero-history vendors remain hidden; credits remain visible under Settled / credit. Reminder buttons use the existing minimum/cadence policy. The web statement preserves payment references, notes and distribution quantities. No real reminders were sent during verification.
- Electron retains its inspector layout and uses the vendor-specific quick-payment handler. The controller invalidates prior selection requests and protects detail and unpaid-batch state from late responses. Mobile uses its existing card layout and benefits from the shared request guards. Service-specific layouts remain unchanged.
- Shared prop contracts live in `packages/design/accounts.ts` and `vendorFinance.ts`. Report content and financial mutations remain in existing controllers. These changes do not complete accounts report internals, finance dialogs or the entire platform separation.
- Next: finance dialogs, billing form internals/headers, master record screens, remaining distribution/purchase/reporting modules. Preserve all access restrictions and financial behavior. Test actual native devices, cloud persistence and GST-on workflows before a production-readiness claim.

### Verification of the Accounts/finance checkpoint

- 22 workspace Playwright tests passed. New checks exercise report parameters and navigation, export gating, self-contained books, credit balances, reminder eligibility, payment/distribution history, vendor self-view, keyboard row activation, narrow dark overflow, delayed vendor details, delayed payment batches and desktop quick Pay.
- Three disposable offline Chrome smoke tests passed (onboarding, restore step, invoice creation → HTML preview → partial payment → reload → full payment → quotation entry).
- Typecheck and web, unified-phone and offline-mobile builds passed. Scoped lint had zero errors and four pre-existing warnings in the shared Accounts/VendorFinance controllers. Builds retain large-chunk warnings.
- Screenshots were inspected for browser Accounts, browser finance and narrow dark finance. Finance snapshots wait for the entry fade to finish. These are fixtures with mocked data, not production-company screenshots.
- No real financial mutations, customer messages or reminders were sent. Electron selection is browser-mocked; actual native shells, printer dialogs, bank file reconciliation and cloud backend authorization were not verified in this batch.

## Master-record continuation checkpoint

- Merged baseline: PR #536 / `c5659a51`. New branch: `codex/master-records`.
- `WebRecordDirectory`, `DesktopRecordDirectory` and `MobileRecordDirectory` live under the respective app folders. Shared props model visible fields and authorized actions without fetching or mutating data. Desktop selection falls back to a surviving record after filtering/removal. Mobile actions have 44px minimum targets; web tables scroll inside their region.
- Customer/vendor controllers keep their API queries, access checks, vendor scoping, exports/imports, credit payload conversion, phone/GST validation and credential-creation response handling. Purchase history and deletion remain reachable through labelled actions. Existing narrow-screen restriction on bulk deletion is preserved.
- `PartyEditorDialog` provides labelled contact/credit fields and uses the distinct platform dialog frames. The customer relationship selector is supplied only where it was previously allowed. Vendor GST normalization and validation hint remain. Customer purchase history uses the shared dialog behavior.
- Checks: typecheck passed; scoped lint has zero errors and three existing effect-dependency warnings. Per user direction, no browser suites, build matrix or device tests were run for this checkpoint. Do not carry forward historical test counts as verification of these new screens.
- Next: staff, bank and price-list forms/lists; vendor credential/detail screens; billing editor internals and remaining business modules. Full redesign and production-readiness work remain incomplete.


## Staff, bank and pricing continuation checkpoint

- Baseline: merged customer/vendor records #537 (`c1ff19a7`). Branch: `codex/staff-bank-pricing`.
- Bank and staff lists and payroll history use the existing separate platform directories. New record summaries support non-contact records in the desktop list. Staff context displays salary, paid amount, advance balance and payment count; history exposes dates, methods, references and notes. Staff deep links and back behavior remain supported.
- Bank/staff/payroll entry uses `RecordEditorDialog`; price-rule entry uses `PriceRuleEditorDialog`. Forms have associated labels, fixed footer actions, saving states and the platform dialog behavior. Bank account numbers remain strings. Joining date is read-only for existing staff, matching the existing update payload.
- Pricing includes scope filters and local search, base catalog items plus rules, and original edit/delete/import/export/PDF/share callbacks. Search does not narrow whole-scope exports/sharing. Service products without rules remain editable and deletable. Product lookup uses a map and rule membership uses a set.
- Read-only users no longer see pricing import or payroll delete controls. Staff history discards late responses after navigation; create/update handlers guard repeat submission. Backend authorization and idempotency are not changed or audited by this batch.
- Checks: typecheck passed; scoped ESLint zero errors / one existing BankMasterView effect-dependency warning. No browser suites or build matrix were rerun, per user direction. No real financial writes or messages were sent. Visual/native verification is pending.
- Next: remaining pricing prompt dialogs and vendor credential/detail flows, billing forms/filters, order details and remaining reporting/operational screens. Older checkpoint “next” lists are historical; use this section and the top-level coverage table for current scope. The full redesign remains incomplete.


## Record details and dialog continuation checkpoint

- Baseline #538 (`7ae7f522`); branch `codex/record-detail-dialogs`.
- Price catalog editing, rule/catalog deletion and recipient entry replace browser prompts with platform dialogs. Delete is confirmed; save/delete requests guard repeat submission and closing. Price sharing snapshots the current scope, preserves the existing helpers, and explicitly distinguishes WhatsApp sending from email draft creation.
- Non-service vendor invoice/payment hub now uses web tables, desktop inspector and mobile cards, with scope/search, summaries, advance/credit/paid breakdowns, print/share/pay/delete actions and load retry. Payment references/notes are shown. No changes to service profile-only routing or accounting calculations.
- Shared record actions accept disabled state for in-flight WhatsApp preparation. Vendor detail request generations prevent late responses overwriting another selection. Vendor payment editor retains payment methods, invoice limits and original payloads; credential dialog masks the generated password until revealed and keeps existing explicit sharing callbacks.
- Checks: TypeScript, scoped ESLint (zero errors, two existing vendor effect-dependency warnings), formatting and diff whitespace checks. No browser suites/build matrix/device verification in this checkpoint, per user direction; no real sends or financial mutations.
- Next: billing editor fields and header/filter controls, order detail content and remaining reporting/operational modules. Verify platform interactions and real native behavior before claiming completion.


## Invoice controls and order details checkpoint

- Baseline #539 / `86981cb0`; branch `codex/billing-controls-order-details`.
- Invoice header, summary metrics, search, date range, template and status controls have app-owned platform compositions. Shared controls are typed and presentational. Existing debounce, date semantics, monetary calculations, exports and template persistence stay in InvoicesView. Mobile advanced filters use a native disclosure; desktop uses compact filter/summary columns.
- Order detail now uses each platform's record composition, including numbered line items and preserved total/GST/discount display, plus required date/contact/GSTIN and fulfillment context. Explicit loading/retry states replace falling through to the list. Late responses are discarded, pending mutations disable repeated actions, and fulfillment refreshes detail.
- Validation: TypeScript, scoped lint with two pre-existing invoice hook warnings, formatting and whitespace checks. No browser suites, builds or native tests were run for this batch per prior user direction. No actual order/financial writes were made.
- Next: invoice form internals, quotation header/filter/detail, order creation form internals and remaining operational/reporting modules. Full redesign remains incomplete.


## Billing editor and quotations checkpoint

- Baseline #540 (`8db3ea4b`); branch `codex/billing-editor-quotations`.
- App-owned invoice editor compositions consume shared party/item/review nodes: web full form/narrow steps, desktop main form plus review column, mobile persistent step sections. Native mobile stepping no longer switches to the desktop flow solely at a wider viewport. Existing fields, scanner, rate/tax rules, payloads and validation remain in the controller. Saving disables editor fields and dismissal.
- Quotation directory and item detail now use platform record layouts. Search, status counts and Rejected/Expired filters supplement existing actions. Item quantities/units, converted/remaining counts, net/GST/totals, customer, validity, notes and converted distribution reference remain visible. Print/PDF/share and edit/conversion mutations keep existing handlers.
- Detail loading/error/retry and late-response guards added; status updates apply to the matching selected quotation, and pending status/delete disables repeated actions. RecordDirectoryHeader supports omitting Back for a top-level directory without changing existing callers.
- Validation: TypeScript, scoped lint with three existing hook warnings, formatting and whitespace checks. Browser/build/native verification was not repeated per prior user direction; real financial writes and sharing were not executed.
- Next: quotation create/conversion dialogs and order create fields, finer billing field extraction, reports and operational modules. This is not completion of the full redesign.


## Quotation and order editor checkpoint

- Baseline #541 (`dd8c57ae`); branch `codex/quote-order-editors`.
- Web/desktop/mobile DocumentEditor compositions separate details, line items and review sections. Quotation/order creation uses these with existing fields and business controllers. Saving disables fields, dismissal and repeat submit.
- MobileOrderItems replaces sideways order-table entry on native mobile/narrow browsers, retaining existing input sanitizers and mutations. Desktop/browser table inputs now have explicit accessible names. Quotation line cards remain active on native tablets as well as phones; the customer picker has an associated label.
- Quotation conversion uses a platform AppModal with labelled quantity inputs, remaining hints and persistent actions. The controller retains quantity limits/parsing, full/partial payloads, target routing, stock effects and confirmation. Pending conversion is guarded across confirmation and network completion.
- Checks: TypeScript, scoped lint (one existing quotation hook warning), formatting and whitespace. No browser/build/native suites rerun, and no real financial or stock writes were made. Interactive validation is pending.
- Next: purchase/distribution presentation, report internals, remaining operations and finer-grained field extraction. Overall redesign remains incomplete.


## Browser purchases/distribution checkpoint

- Baseline #542 (`59e054c3`); branch `codex/purchases-distribution`.
- Browser-specific purchase/expense and distribution ledgers consume neutral contracts in `packages/design/purchases.ts` and `distribution.ts`; desktop modules retain existing compositions. Controllers choose Electron versus browser within their existing wide-workspace branch; native/service routes remain unchanged.
- Purchase supplier filters/search, balances, history/edit/delete, new purchase, imports, supplier CSV and bill scan callbacks are retained. Expenses add local search and full/matching totals, preserving Books hints, Accounts links and permission-gated mutations.
- Distribution preserves party/document modes, payment filters, sorts, supplied balances and quantities, gated printing/creation, export and reminder callbacks. Browser uses a ledger instead of the desktop view toggle. No accounting or stock mutations/calculations changed.
- Validation: TypeScript, formatting and whitespace passed; scoped lint has four existing controller warnings, zero errors. No browser/build/native suites rerun per user direction; no real writes/reminders/scans/imports executed.
- Next: purchase supplier/batch details and distribution vendor/batch/barcode drill-downs, native presentation and dialogs, then reports/operations. These modules and the overall redesign remain incomplete.


## Purchase history and distribution details checkpoint

- Baseline #543 (`1f015042`); branch `codex/purchase-distribution-details`.
- Browser distribution vendor/batch/product-barcode drill-downs consume shared detail props and existing display helpers. Search and ledgers replace desktop-only compositions while preserving GST halves, full-delivery balances, quantities/statuses, reminder gates and supplied action toolbars. Electron/native/service routes are retained.
- Browser supplier purchase history shows searchable bills/products, quantities/value/paid/balance, RCM and contact details with existing mutation callbacks. The single-bill shortcut remains.
- Initial purchase-batch requests have loading/retry, effect cleanup and loaded-ID matching. Back navigation from single-bill pending/error state leaves the shortcut. Existing batch-body/dialog post-mutation refreshes are unchanged.
- Validation: TypeScript, formatting, whitespace, scoped lint with four pre-existing controller warnings and zero errors. No browser/build/native verification repeated per user direction; no actual financial/stock/reminder/compliance writes.
- Next: purchase batch body/actions, purchase/distribution dialogs and native/mobile separation, followed by reporting/operational modules. Overall redesign remains incomplete.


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
