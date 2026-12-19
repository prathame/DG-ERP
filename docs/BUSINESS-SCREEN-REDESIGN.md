# Business-screen redesign progress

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
| Master directory | Independent searchable web directory; existing desktop tiles and mobile directory | Redesign individual customer/vendor/staff/bank/price-list forms and lists |
| Settings | Independent web topic strip, desktop sidebar and mobile sheets | Review individual settings sections and all permission combinations |
| Accounts | Desktop/mobile panels moved to their app folders | Dedicated web presentation and workflow review |
| Vendor finance | Desktop/mobile panels moved; shared view types and empty-row predicate extracted | Dedicated web presentation; payment/reminder interaction review |
| Distribution | Desktop list/details moved | Separate web/mobile presentations while retaining delivery and return operations |
| Purchases | Desktop module moved | Separate web/mobile presentations and purchase/return review |
| Product verification | Desktop panel moved | Dedicated web/mobile presentations and scanner review |
| Analytics | Existing separate mobile panel; web still uses desktop presentation | Independent web reporting layout |
| Invoices / quotations / sales / orders | Existing shared workflows retained | Extract platform views without changing tax, stock, price-lock or payment rules |
| Books / rewards / warranty / replacements | Existing workflows retained | Redesign and separate presentation |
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

Start with invoice, quotation and sales presentation because they share billing interactions. Extract explicit view models and callbacks from the existing controllers, then give web, Electron and native phone separate compositions. Keep scanner integration, fixed catalog rates, tax mode, due-date handling, payment cache invalidation and access checks unchanged. Extend the invoice regression rather than duplicating accounting calculations in new views. Continue the table above; do not call the whole redesign complete until each workflow has been implemented and reviewed.
