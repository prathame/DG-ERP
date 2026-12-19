# Dhandho redesign checkpoint

The publication branch is `codex/platform-redesign`, based on main at `195d7885`. The redesign migration is `323cffb0` and its verified fixes are `f7ccb038`. The original implementation checkpoints remain on `codex/billing-redesign` as `c5b0b786` and `ce13cb7b`. The publication branch has the same implementation, with main's native tab additions consolidated into the migrated paths. Run `git log -5 --oneline` and `git status --short --branch` before editing.

## Prompt to paste into the next AI

> Continue the Dhandho billing app redesign from the latest commit on `codex/platform-redesign`. Read `docs/REDESIGN-HANDOFF.md`. The landing page and login film are approved. Start in an authenticated test company and follow one invoice through line entry, GST calculation, save, reload, print and payment. Compare amounts and outstanding balances at each step. Start with the web workflow, then check desktop and mobile, including offline recovery. Fix issues you reproduce, preserve tenant permissions and accounting rules, and record exactly which platforms and steps you verified. Continue the remaining screen reviews from there.

## Implemented

- The public web entry opens the approved motion landing page. Its sign-in link leads to the existing company selector. The standalone reference is in `samples/dhandho-motion/index.html`.
- The authenticated application uses local portrait and landscape encodes of the approved Dhandho films. Successful sign-in starts playback. Skip, reduced motion, playback errors and a timeout all lead into the workspace.
- Web has grouped navigation, desktop has a module filter, and mobile has a touch directory and native tabs. Module availability comes from the existing permission and business configuration. Shared surface, form, table and dialog styles are in `packages/design`.
- Express and migrations live in `apps/api`. The Xcode and Gradle projects live in `apps/mobile`. Desktop platform packaging lives under `apps/desktop`. Shared record types, API transport, GST rounding and sync state live under `packages`. Other workflows, domain modules and platform adapters still live in `src`, `shared` and `electron`.
- The checkpoint includes the native tab and API work that was already in the working tree when migration began. Unrelated research notes were left in the working tree.

## Verified after the checkpoint

- Electron TypeScript compilation followed by web, unified phone and offline builds passed with generated CommonJS files still present. The frontend resolver selects TypeScript in shared and domain modules. Type checking excludes generated bundles and native project output.
- Capacitor sync, Android debug APK assembly and unsigned iOS simulator compilation passed. Physical-device interaction and release signing remain pending. Xcode reported a local CoreSimulator service version mismatch.
- All three offline mobile Chrome smoke tests passed, including provisioning, sign-in, creating a client and opening the New Invoice dialog. The phone invoice screen now has one create action in its empty state.
- All 100 focused tests for GST rounding, access, bookkeeping, sync status and navigation preferences passed with a disposable PostgreSQL database.
- Browser checks of the production homepage and yearly quote selection passed at 390px and 1366px widths.

## Next verification

Start with an authenticated review of the invoice workflow, from line entry and tax calculation through saving, printing and payment. Cover web, desktop and native phone layouts, keyboard and touch, both themes and offline recovery. Then review the remaining business modules, tenant and super-admin sessions, PWA installation and release packaging for macOS and Windows. Measure sign-in and dashboard startup on representative devices.

The last mobile smoke assertion checks that the New Invoice dialog opens. Saving an invoice, generating its printout and applying a payment are the first outstanding checks. Use `src/features/invoices/InvoicesView.tsx` for the UI, `packages/api-client/index.ts` for transport, `apps/api/routes/invoices.ts` for cloud persistence, and `src/platforms/service-mobile/local/router.ts` for offline persistence. Use a disposable company and test database for financial writes.

## Reproducing the previous checks

- Run `npm run typecheck`. Then run `npm run tsc:electron`, `npm run build`, `npm run build:service-phone` and `npm run build:service-mobile` in that order. Leave the emitted JavaScript in place to exercise the Vite resolution regression fixed in `ce13cb7b`.
- After the offline build, run `npm run test:e2e:service-mobile`. See `tests/e2e/service-mobile-smoke.spec.ts` for the local provisioning flow. The previous run used installed Chrome because the pinned Playwright Chromium executable was missing on this Mac.
- With a disposable PostgreSQL database configured, run `npx vitest run tests/unit/gst-rounding.test.ts tests/unit/tabAccess.test.ts tests/unit/service-mobile-sync-state.test.ts tests/unit/opsToBooks.test.ts tests/unit/nav-position.test.ts` to repeat the 100 focused tests.
- Preserve the unrelated untracked root image and research notes reported by Git. The checkout already contained these at handoff.

Keep React, Electron, Capacitor and the existing API unless a concrete performance, security or maintenance benefit justifies a change. Preserve financial calculations, tenant authorization and offline behaviour.
