# Dhandho redesign checkpoint

Resume on `codex/billing-redesign`. Find this checkpoint with `git log -1 -- docs/REDESIGN-HANDOFF.md`. The user requested a pause during build verification. This is work in progress.

## Implemented

- The public web entry opens the approved motion landing page. Its sign-in link leads to the existing company selector. The standalone reference is in `samples/dhandho-motion/index.html`.
- The authenticated application uses local portrait and landscape encodes of the approved Dhandho films. Successful sign-in starts playback. Skip, reduced motion, playback errors and a timeout all lead into the workspace.
- Web has grouped navigation, desktop has a module filter, and mobile has a touch directory and native tabs. Module availability comes from the existing permission and business configuration. Shared surface, form, table and dialog styles are in `packages/design`.
- Express and migrations live in `apps/api`. The Xcode and Gradle projects live in `apps/mobile`. Desktop platform packaging lives under `apps/desktop`. Shared record types, API transport, GST rounding and sync state live under `packages`. Other workflows, domain modules and platform adapters still live in `src`, `shared` and `electron`.
- The checkpoint includes the native tab and API work that was already in the working tree when migration began. Unrelated research notes were left in the working tree.

## Resume verification here

1. Fix the frontend module resolution regression first. The initial web, phone and offline Vite builds passed. After Electron compilation, an offline rebuild selected generated CommonJS `shared/invoiceEdit.js` instead of TypeScript and lost the named export `invoiceEditBlockedReason`. Inspect Vite resolution for all shared TypeScript modules, including the new domain package. Verify in this order: `npm run tsc:electron`, `npm run build`, `npm run build:service-phone`, `npm run build:service-mobile`. Keep the generated JavaScript in place for this check.
2. Fix both native compilation errors. In Android's `DhandhoNativeTabsPlugin.java`, `items.getJSONObject(index)` returns a JSONObject but the code assigns it to a JSObject. In iOS's `NativeTabsBridgeViewController.swift`, Xcode rejects an open override in a final class. Capacitor sync passed for both projects. Repeat sync and build Android debug and the unsigned iOS simulator target. This machine also reported a CoreSimulator version mismatch.
3. Rerun `npm run test:e2e:service-mobile` against the rebuilt offline bundle. The cold start and activation tests passed. The provision → sign-in → client → invoice test timed out looking for Masters in the Primary navigation. The latest source includes a web tab-bar fallback when native tab setup fails, but the rebuild in step 1 failed before it could be exercised. The pinned Playwright Chromium executable was missing locally. The smoke suite ran using installed Chrome with a temporary Playwright config.
4. TypeScript and Electron compiler checks completed during migration. Repeat them against the final source. Run existing accounting, access-control and sync tests with a disposable test database. Verify tenant and super-admin sign-in, restored sessions, offline entry, and each business type's workflows in both themes. Validate the public homepage, enquiry and PWA install flow in the production build.
5. Finish the screen-by-screen redesign review across shared features, desktop, web and native phone layouts. Check keyboard navigation, reduced motion, small touch screens, bill printing, offline recovery and release packaging for macOS and Windows. Measure login and dashboard startup before calling the redesign production-ready.

Keep React, Electron, Capacitor and the existing API unless a concrete performance, security or maintenance benefit justifies a change. Preserve financial calculations, tenant authorization and offline behaviour. No deployment is part of this checkpoint.
