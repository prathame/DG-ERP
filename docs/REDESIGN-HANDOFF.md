# Dhandho redesign checkpoint

Resume on `codex/billing-redesign`. Find this checkpoint with `git log -1 -- docs/REDESIGN-HANDOFF.md`. The user requested a pause during build verification. This is work in progress.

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

Keep React, Electron, Capacitor and the existing API unless a concrete performance, security or maintenance benefit justifies a change. Preserve financial calculations, tenant authorization and offline behaviour. No deployment is part of this checkpoint.
