# Frontend Migration Plan: Svelte 5 → `@effect/ui` + `@effect/ui-kit` + StyleX

This document tracks the in-place migration of `apps/web` from Svelte 5, Bits UI, TanStack Query, and Tailwind CSS to **Effect UI** (`@effect/ui`, `@effect/ui-kit`, dev-only `@effect/ui-devtools`) and **StyleX**, paired with a **refined editorial studio** light/dark redesign.

## Architecture & Pinned Stack

- **Effect UI preview packages (`Effect-TS/ui` commit `9a74c8278e18ceea2ef0aa153d1b78fb69a8694a`, short `9a74c82`):**
  - `@effect/ui` → `https://pkg.pr.new/Effect-TS/ui/@effect/ui@9a74c82`
  - `@effect/ui-kit` → `https://pkg.pr.new/Effect-TS/ui/@effect/ui-kit@9a74c82`
  - `@effect/ui-devtools` → `https://pkg.pr.new/Effect-TS/ui/@effect/ui-devtools@9a74c82` (dev-only)
- **Workspace Effect alignment:** `effect@4.2.1`, `@effect/platform-node@4.2.1`, `@effect/sql-sqlite-node@4.2.1`, and `@yielded/auth@0.1.0-beta.50` / `@yielded/auth-persistence@0.1.0-beta.50` (using `@yielded/auth/PasswordScrypt` and `Password.KdfAdmission`).
- **Styling & typography:** `@stylexjs/stylex@0.19.2` + `@stylexjs/unplugin@0.19.2` (`useCSSLayers: true`), applied through the curried `.pipe(sx(stylex.attrs(...)))` combinator in [`apps/web/src/design/sx.ts`](../apps/web/src/design/sx.ts). Self-hosted variable fonts bundled via `@fontsource-variable/newsreader` (editorial serif), `@fontsource-variable/inter` (UI sans), and `@fontsource-variable/jetbrains-mono` (Markdown source, slugs, snapshots).
- **Routing:** History API paths (`/`, `/content/:typeId`, `/images`) via `@effect/ui` `Route` + `BrowserRouter`, backed by [`apps/api/src/admin-http.ts`](../apps/api/src/admin-http.ts)'s SPA fallback. The entry editor remains in-app state so unsaved edits survive session expiry and re-authentication.
- **Data & Effect Layers:** `@effect/ui` `Query` for cached reads, `Command.Service` for mutations, `Subscription` for 60s/focus/reconnect session checks and keyboard shortcuts, backed by shared frontend Effect Service Layers (`AuthService`, `AdminApiService`, `BrowserService`). Confirmed `401` or logout immediately cancels and evicts all protected admin queries.
- **Icons & confirmations:** Zero-dependency hand-curated inline SVG module (`src/ui/icons.ts`) + adapted Zupka soup-bowl Wordmark SVG. All blocking `window.confirm()` prompts are replaced by accessible `@effect/ui-kit` confirmation `Dialog`s.
- **Testing & tooling:** `effect-tsgo` + `vp check` (including `anti-slop` and `anti-slop-effect` oxlint rules), `@effect/ui/testing` (`Story`, `HtmlScene`, `Play`, `TestHost`, `TestQuery`) backed by fake Effect Layers, pure unit tests in [`apps/web/src/lib/editor-model.test.ts`](../apps/web/src/lib/editor-model.test.ts), and [`apps/web/e2e/cms.spec.ts`](../apps/web/e2e/cms.spec.ts) against the real Effect + SQLite server.

---

## Status Overview

| Phase       | Scope                                                                                                                              | Status        |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| **Phase 0** | Effect 4.2.1 + `@yielded/auth` alignment, Effect UI & StyleX install, Svelte removal, Vite+/StyleX smoke spike                     | **Completed** |
| **Phase 1** | Editorial studio design system, light/dark themes, inline SVG icons, Wordmark, styled `@effect/ui-kit` primitives                  | **Completed** |
| **Phase 2** | Frontend Effect Service Layers (`AuthService`, `AdminApiService`, `BrowserService`), domain errors & `@effect/ui` `Query` services | **Completed** |
| **Phase 3** | Root `App`, auth gate, History API router, `OwnerLogin`, `Sidebar`, `Workspace`, dev-only `@effect/ui-devtools`                    | **Completed** |
| **Phase 4** | `EntryList`, `ContentSearch` (`Ctrl/Cmd+K` palette), `ImageLibrary` (`FileDrop` + `ConfirmDialog`)                                 | **Completed** |
| **Phase 5** | `EntryEditor`, `FieldEditor`, `MarkdownPreview`, `EntrySnapshot`, `ImagePicker`, caret restoration, `ConfirmDialog` flows          | **Completed** |
| **Phase 6** | `@effect/ui/testing` suites, Playwright E2E updates & run, production/container build verification, docs updates                   | **Completed** |

---

## Phase 0 — Dependency Alignment, Package Installation & StyleX Spike (Completed)

- Upgraded `effect`, `@effect/platform-node`, and `@effect/sql-sqlite-node` to `4.2.1` across [`pnpm-workspace.yaml`](../pnpm-workspace.yaml), [`apps/api/package.json`](../apps/api/package.json), [`apps/web/package.json`](../apps/web/package.json), [`packages/contracts/package.json`](../packages/contracts/package.json), and [`packages/shared/package.json`](../packages/shared/package.json).
- Upgraded `@yielded/auth` and `@yielded/auth-persistence` to `0.1.0-beta.50`, replacing `@yielded/crypto` with `@yielded/auth/PasswordScrypt` and `Password.KdfAdmission` in [`apps/api/src/auth.ts`](../apps/api/src/auth.ts) and [`apps/api/src/auth-sqlite.test.ts`](../apps/api/src/auth-sqlite.test.ts).
- Installed `@effect/ui`, `@effect/ui-kit`, dev-only `@effect/ui-devtools` (`@9a74c82`), `@stylexjs/stylex@0.19.2`, `@stylexjs/unplugin@0.19.2`, and self-hosted `@fontsource-variable/*` fonts; removed Svelte, Bits UI, TanStack Query, Lucide Svelte, Tailwind, `svelte-check`, and all `.svelte` files/tests.
- Configured [`apps/web/vite.config.ts`](../apps/web/vite.config.ts) with `@stylexjs/unplugin/vite` (`useCSSLayers: true`) and [`apps/web/tsconfig.json`](../apps/web/tsconfig.json) with `allowedExperimentalApis` for `@effect/ui*`.
- Verified the StyleX + `@effect/ui` spike (`SmokeApp.ts` + `SmokeApp.test.ts`) across all four gates:
  - `vp check` (format + oxlint + `anti-slop` / `anti-slop-effect`) — 0 warnings, 0 errors.
  - `pnpm typecheck` (`effect-tsgo`) — 0 errors.
  - `vp test run --project web` — `Story` + `HtmlScene` + `editor-model.test.ts` passed (6/6).
  - `pnpm build` — emitted atomic StyleX `@layer` CSS + self-hosted WOFF2 fonts into `apps/web/dist/assets` and copied cleanly to `apps/api/dist/public`.

---

## Phase 1 — Editorial Studio Design System, Theme Engine, Icons & UI Kit Primitives (Completed)

1. **Design Tokens & Dual Themes (`apps/web/src/design/`)**
   - Expanded [`tokens.stylex.ts`](../apps/web/src/design/tokens.stylex.ts) (`stylex.defineVars`) with full OKLCH surfaces (`bg`, `bgSubtle`, `surface`, `surfaceRaised`, `selection`, `overlay`), ink (`fg`, `fgMuted`, `fgSubtle`), hairlines (`rule`, `ruleStrong`), semantic status (`accent`, `accentHover`, `accentSubtle`, `accentInk`, `success`, `changed`, `danger`, `focusRing`), shadows, editorial/UI/mono font variables, type scale, line heights, reading measure (`70ch`), spacing, radii, and control heights (`44px` coarse-pointer targets).
   - Completed `lightTheme` ("Studio Paper") and `darkTheme` ("Studio Graphite") in [`themes.stylex.ts`](../apps/web/src/design/themes.stylex.ts) via `stylex.createTheme`.
   - Finished [`base.css`](../apps/web/src/design/base.css) with minimal reset, `:focus-visible`, `::selection`, `.skip-link`, coarse-pointer `44px` touch targets, reduced-motion handling, and FOUC-free boot palette tokens.
   - Updated [`apps/web/index.html`](../apps/web/index.html) with `<meta name="color-scheme" content="light dark" />` and a minimal pre-paint theme boot script reading `zupka.theme`.

2. **Theme Preference State (`apps/web/src/features/theme/`)**
   - Implemented [`theme.ts`](../apps/web/src/features/theme/theme.ts) supporting `"system" | "light" | "dark"` persisted in `localStorage`, live `matchMedia("(prefers-color-scheme: dark)")` `Subscription` (`watchSystemTheme`), `SyncTheme` `Command.Service`, `ThemeEnvironment` Effect Service (`browserLayer`), `HtmlHead` entries, and document theme/class/`<meta name="color-scheme">` sync.

3. **Zero-Dependency Editorial Icons & Wordmark (`apps/web/src/ui/`)**
   - [`icons.ts`](../apps/web/src/ui/icons.ts): hand-curated inline SVG helpers built with `@effect/ui/html` `h.svg`/`h.path` (`1.6` stroke weight, `aria-hidden="true"` by default, `currentColor`) covering navigation, theme, search, list, image, and editor actions.
   - [`Wordmark.ts`](../apps/web/src/ui/Wordmark.ts): ported the Zupka soup-bowl SVG wordmark adapted to both light and dark editorial themes (`sm` / `md` / `lg`).

4. **Styled `@effect/ui-kit` Primitives (`apps/web/src/ui/`)**
   - [`Button.ts`](../apps/web/src/ui/Button.ts) (`primary`, `secondary`, `ghost`, `danger`; wrapping `@effect/ui-kit` `Button`)
   - [`ConfirmDialog.ts`](../apps/web/src/ui/ConfirmDialog.ts) (wrapping `@effect/ui-kit` `AlertDialog` — replaces every `window.confirm()`, focuses Cancel by default, locks dismissal while busy)
   - [`SelectControl.ts`](../apps/web/src/ui/SelectControl.ts) (`@effect/ui-kit` `Select`)
   - [`TabsControl.ts`](../apps/web/src/ui/TabsControl.ts) (`@effect/ui-kit` `Tabs`)
   - [`FileDropzone.ts`](../apps/web/src/ui/FileDropzone.ts) (`@effect/ui-kit` `FileDrop`)
   - [`Disclosure.ts`](../apps/web/src/ui/Disclosure.ts) (`@effect/ui-kit` `Collapsible`)
   - [`StatusBadge.ts`](../apps/web/src/ui/StatusBadge.ts) (textual + subtle dot indicator for publication states)
   - [`FeedbackBanner.ts`](../apps/web/src/ui/FeedbackBanner.ts) (`role="status"` / `role="alert"` with optional detail and retry button)
   - Verified with [`theme.test.ts`](../apps/web/src/features/theme/theme.test.ts) and [`primitives.test.ts`](../apps/web/src/ui/primitives.test.ts) (`HtmlScene` / `HtmlPlay` on `TestHost`) alongside `vp check`, `pnpm typecheck`, and `pnpm build`.

---

## Phase 2 — Frontend Effect Service Layers, Domain Errors & Queries (Completed)

1. **Frontend Effect Services (`apps/web/src/services/`)**
   - [`AuthService.ts`](../apps/web/src/services/AuthService.ts): wraps `@yielded/auth` `Client.make(OwnerAuth)` (`getSession`, `signIn` with `Redacted` passwords, `signOut`), exports `OwnerSessionSchema`, `NullableOwnerSessionSchema`, `OwnerSignInResultSchema`, safe `AuthError` + `classifyAuthError`, `fromHttpClient`, `Live` layer, and `testLayer` constructor.
   - [`AdminApiService.ts`](../apps/web/src/services/AdminApiService.ts): wraps `HttpApiClient.make(EntriesApi)` and `ImagesApi` with `x-effect-auth-csrf: 1`, single-boundary error classification (`AdminReadError`, `EditorError`, `adminReadMessages`, `editorMessages`, `classifyAdminReadError`, `classifyEditorError`), `fromHttpClient`, `Live` layer, and `testLayer` constructor; supersedes legacy `lib/admin.ts`, `lib/auth.ts`, and `lib/editing.ts`.
   - [`BrowserService.ts`](../apps/web/src/services/BrowserService.ts): thin Effect service for `localStorage`, document theme/color-scheme sync + `themeEnvironmentLayer` adapter, scoped `beforeunload` guard (`watchBeforeUnloadGuard` `Subscription`), and textarea selection/caret reading (`ReadTextSelection` `Command.Service`) with `Live` and in-memory `testLayer`.
   - Retained [`apps/web/src/lib/editor-model.ts`](../apps/web/src/lib/editor-model.ts) (`fieldInputs`, `parseControls`) as pure shared domain logic.

2. **`@effect/ui` Queries & Cache Eviction (`apps/web/src/queries/`)**
   - Defined `Query.Service`s with explicit invalidation tags in [`tags.ts`](../apps/web/src/queries/tags.ts) (`OwnerSessionTag`, `ProtectedAdminTag`, `ContentTypesTag`, `EntriesTag`, `CrossTypeSearchTag`, `ImagesTag`): [`OwnerSessionQuery.ts`](../apps/web/src/queries/OwnerSessionQuery.ts), [`ContentTypesQuery.ts`](../apps/web/src/queries/ContentTypesQuery.ts), [`EntriesQuery.ts`](../apps/web/src/queries/EntriesQuery.ts), [`CrossTypeSearchQuery.ts`](../apps/web/src/queries/CrossTypeSearchQuery.ts), and [`ImagesQuery.ts`](../apps/web/src/queries/ImagesQuery.ts).
   - Implemented [`protected-cache.ts`](../apps/web/src/queries/protected-cache.ts) (`ProtectedCache` + `watchProtectedRevocations`) and [`session-commands.ts`](../apps/web/src/queries/session-commands.ts) (`SignInCommand`, `SignOutCommand`, `ReportSessionExpiredCommand`) paired with `idleTimeToLive: 0` on all protected queries to enforce immediate in-flight fetch cancellation and cache eviction on sign-out, 60s null session poll, or confirmed `401` (`session-expired`), while preserving mounted `EntryEditor` state in memory.
   - Verified with [`services.test.ts`](../apps/web/src/services/services.test.ts) and [`queries.test.ts`](../apps/web/src/queries/queries.test.ts) (`TestHost` / `HtmlPlay` / `TestQuery` / `TestClock`) alongside `vp check`, `pnpm typecheck`, `pnpm test`, and `pnpm build`.

---

## Phase 3 — Root Shell, Auth Gate, History Router & Navigation (Completed)

1. **Typed History API Routes (`apps/web/src/routing/routes.ts`)**
   - Implemented [`routes.ts`](../apps/web/src/routing/routes.ts) (`AppRoute` + `AppNavigation`) with `Home` (`/` + canonical redirect from `/content`), `ContentType` (`/content/:typeId` validated with `ContentTypeId`), `Images` (`/images`), and `NotFound` (`/*`) via `@effect/ui` `Route` + `Router`.
   - Printed paths remain canonical and unencoded to match [`apps/api/src/admin-http.ts`](../apps/api/src/admin-http.ts#L79-L86).

2. **Root `App` Component (`apps/web/src/App.ts`)**
   - Implemented [`App.ts`](../apps/web/src/App.ts) managing the auth gate (`checking` | `error` | `unauthenticated(expired)` | `authenticated`), `hadSession`, live theme preference + OS scheme sync, sign-out status, and an `h.keepAlive` editor boundary (initially backed by a temporary `EditorShell.ts` shell before Phase 5) so unsaved editor input survives session expiry and re-authentication while unauthenticated DOM hides protected content.
   - Wired 60s session polling (`OwnerSessionQuery`), `window` `focus` and connectivity return revalidation (`HtmlSubscription`), confirmed `401` cache revocation (`watchProtectedRevocations` + `ReportSessionExpiredCommand`), live system color-scheme updates (`watchSystemTheme`), and skip-to-content (`#main-content`) / heading focus (`#content-heading`) via `HtmlCommand.focus`.

3. **`OwnerLogin`, `Sidebar`, `Workspace` & `main.ts`**
   - Implemented [`OwnerLogin.ts`](../apps/web/src/features/auth/OwnerLogin.ts): editorial sign-in card using `@effect/ui-kit` `Field` + `Input` with `Schema.Redacted(Schema.String)` password handling in both model and messages, `restore` stripping secrets and transient state from `history.state`, duplicate-submit lock, and password clearing on both success and failure.
   - Implemented [`Sidebar.ts`](../apps/web/src/features/navigation/Sidebar.ts): Zupka `Wordmark`, `@effect/ui-kit` `NavigationLinks`, 3-way `ToggleGroup` theme switcher (`System` / `Light` / `Dark`), owner indicator, and Sign out control collapsing cleanly on narrow viewports.
   - Implemented [`Workspace.ts`](../apps/web/src/features/workspace/Workspace.ts): routed authenticated workspace shell with skip link, `#content-heading` focus on route transitions and editor return, and `ContentTypesQuery` loading/error/retry/empty states.
   - Updated [`main.ts`](../apps/web/src/main.ts) to mount `App` via `BrowserHost.mount` with `BrowserRouter`, `BrowserService.Live`, `AuthService.Live`, `AdminApiService.Live`, `adminQueriesLayer`, and dev-only `@effect/ui-devtools` (`import.meta.env.DEV`), removing temporary `SmokeApp.ts` / `SmokeApp.test.ts`.
   - Verified with [`routes.test.ts`](../apps/web/src/routing/routes.test.ts), [`OwnerLogin.test.ts`](../apps/web/src/features/auth/OwnerLogin.test.ts), and [`App.test.ts`](../apps/web/src/App.test.ts) (`HtmlPlay` / `TestHost` / `TestGlobalEvents` / `Router.memory`) alongside `vp check`, `pnpm typecheck`, `pnpm test`, and `pnpm build`.

---

## Phase 4 — Entry List, Command Search & Image Library (Completed)

1. **Image Mutation Commands (`apps/web/src/queries/image-commands.ts`)**
   - Added [`image-commands.ts`](../apps/web/src/queries/image-commands.ts) with `UploadImageCommand` and `DeleteImageCommand` (`Command.Service`s invalidating `ImagesTag`, guarded by `ProtectedCache` so confirmed `401` responses revoke protected state immediately), wired into `adminQueriesLayer` in [`queries/index.ts`](../apps/web/src/queries/index.ts).

2. **`ContentSearch` (`apps/web/src/features/search/ContentSearch.ts`)**
   - Implemented [`ContentSearch.ts`](../apps/web/src/features/search/ContentSearch.ts): global `Ctrl/Cmd+K` `HtmlSubscription.shortcuts` + top-bar trigger button, `@effect/ui-kit` `Dialog` + inline `Combobox` with 200ms debounced `CrossTypeSearchQuery` (`dropPrevious: true`, `restore: false`), grouped by content type with publication `StatusBadge`, 20-match cap refinement hint, keyboard navigation (`↑`/`↓`/`Enter`/`Esc`), and explicit empty/loading/error/retry states.

3. **`EntryList` (`apps/web/src/features/entries/EntryList.ts`)**
   - Implemented [`EntryList.ts`](../apps/web/src/features/entries/EntryList.ts): content-type header (`#content-heading` with focus-on-navigation support), `@effect/ui-kit` `Select` (`SelectControl`) publication-state filter, `New entry` CTA, editorial index table (managed cover thumbnail or fallback placeholder, title button, monospace `/slug`, up to 2 tags + `+N`, `StatusBadge`, UTC Published/Updated dates with `tabular-nums`), server-backed pagination (`ENTRY_PAGE_SIZE = 20`, offset `<= 1_000_000`), empty/error/clear-filter recovery states, and `@container` narrow-viewport stacked layout.

4. **`ImageLibrary` (`apps/web/src/features/images/ImageLibrary.ts`) & `Workspace` Integration**
   - Implemented [`ImageLibrary.ts`](../apps/web/src/features/images/ImageLibrary.ts): `@effect/ui-kit` `FileDrop` (`FileDropzone`) + accessible `<input type="file">` (JPEG/PNG/WebP/GIF, 10 MiB client check via `MaximumImageBytes` + server validation), privacy notice, responsive thumbnail grid, `Retry deletion` tombstone state, `ConfirmDialog` for permanent deletion, actionable `image-in-use` feedback, and pagination (`IMAGE_PAGE_SIZE = 20`).
   - Integrated `ContentSearch`, `EntryList`, and `ImageLibrary` into [`Workspace.ts`](../apps/web/src/features/workspace/Workspace.ts).
   - Verified with [`ContentSearch.test.ts`](../apps/web/src/features/search/ContentSearch.test.ts), [`EntryList.test.ts`](../apps/web/src/features/entries/EntryList.test.ts), [`ImageLibrary.test.ts`](../apps/web/src/features/images/ImageLibrary.test.ts), and [`App.test.ts`](../apps/web/src/App.test.ts) (`HtmlPlay` / `TestHost` / `TestGlobalEvents` / `TestClock`) alongside `vp check`, `pnpm typecheck`, `pnpm test`, and `pnpm build`.

---

## Phase 5 — Writing-First Entry Editor, Markdown Preview, Snapshots & Image Picker (Completed)

1. **Entry Mutation & Reload Commands (`apps/web/src/queries/entry-commands.ts`)**
   - Added [`entry-commands.ts`](../apps/web/src/queries/entry-commands.ts) (`EntryWriteRequest`, `WriteEntryCommand`, `LoadLatestEntryCommand`) guarded by `ProtectedCache`, invalidating `EntriesTag`, `CrossTypeSearchTag`, and `ImagesTag`, and wired into `adminQueriesLayer` in [`queries/index.ts`](../apps/web/src/queries/index.ts). Added editor icons in [`icons.ts`](../apps/web/src/ui/icons.ts), `.sr-only` in [`base.css`](../apps/web/src/design/base.css), `FieldInputSchema` in [`editor-model.ts`](../apps/web/src/lib/editor-model.ts), and `ReadTextSelection.layer` in [`main.ts`](../apps/web/src/main.ts).

2. **`MarkdownPreview` (`apps/web/src/features/editor/MarkdownPreview.ts`)**
   - Implemented [`MarkdownPreview.ts`](../apps/web/src/features/editor/MarkdownPreview.ts): pure `mdast-util-from-markdown` → `@effect/ui/html` VDOM renderer (zero `innerHTML`) enforcing `http:`/`https:`/`mailto:` link allowlists (`rel="noreferrer"`), `managedImageUrl(ImageId)` image allowlists, raw HTML as plain text, and normalized reference definitions (`micromark-util-normalize-identifier`) styled with editorial serif prose.

3. **`EntrySnapshot` (`apps/web/src/features/editor/EntrySnapshot.ts`)**
   - Implemented [`EntrySnapshot.ts`](../apps/web/src/features/editor/EntrySnapshot.ts): readable configured-field comparison view with `Changed` badges, `MarkdownPreview`, managed images + alt text, truthful absence labels (`Not included`, `Empty`, `Empty list`, `(empty)`), and `@effect/ui-kit` `Collapsible` (`Disclosure`) `View JSON`.

4. **`ImagePicker` (`apps/web/src/features/editor/ImagePicker.ts`)**
   - Implemented [`ImagePicker.ts`](../apps/web/src/features/editor/ImagePicker.ts): `@effect/ui-kit` `Dialog` + `Tabs` (`Library` / `Upload`) + `FileDrop` (`FileDropzone`) + accessible file input, uncropped preview, metadata, alt text or explicit `@effect/ui-kit` `Checkbox` decorative toggle, sticky confirmation footer, narrow-viewport choose/review flow (`Back to library`), dismissal lock during active upload, auto-select of newly uploaded images for review, and non-mutating cancel.

5. **`FieldEditor` (`apps/web/src/features/editor/FieldEditor.ts`)**
   - Implemented [`FieldEditor.ts`](../apps/web/src/features/editor/FieldEditor.ts): renders all 9 field kinds (`text`, `number`, `boolean`, `datetime`, `url`, `markdown`, `image`, `select`, `text-list`) using `@effect/ui-kit` `Fieldset`/`Field`/`Input`/`Select`/`Toolbar`/`Tabs`, preserving omitted-field semantics (`Add`/`Omit` retaining local values until save, `creationDefault` lock until first save, Markdown immediately writable and auto-enabled on input/image insert), side-by-side preview + narrow Write/Preview tabs, and inline `role="alert"` errors.

6. **`EntryEditor` (`apps/web/src/features/editor/EntryEditor.ts`) & `App` Integration**
   - Implemented [`EntryEditor.ts`](../apps/web/src/features/editor/EntryEditor.ts) replacing temporary `EditorShell.ts` under [`App.ts`](../apps/web/src/App.ts)'s `h.keepAlive` boundary: sticky header (`Back`, textual status badge, `Versions` toggle with changed count, `Save draft`, `Publish`), editorial serif multiline title + Markdown canvas, `Entry settings` inspector (`Slug` locked after first publication, metadata fields, `Unpublish`, `Delete entry`), `HtmlSubscription.shortcuts` (`Ctrl/Cmd+S`, `Ctrl/Cmd+Enter`, `Ctrl/Cmd+Shift+P`, `Ctrl/Cmd+Shift+I`), caret-preserving Markdown image insertion (`ReadTextSelection` + `HtmlCommand.focus` + `HtmlCommand.select`), non-modal `Versions` comparison panel + `Load latest saved version` conflict recovery (auto-revealed on `stale-revision`), and declarative `@effect/ui-kit` `ConfirmDialog` flows (`DiscardOnBack`, `DiscardOnNavigate` via `Router.blocked`/`Router.Retry`, `DiscardOnSignOut`, `ReplaceWithLatest`, `DeleteEntry`) plus `watchBeforeUnloadGuard`.
   - Verified with [`MarkdownPreview.test.ts`](../apps/web/src/features/editor/MarkdownPreview.test.ts), [`EntrySnapshot.test.ts`](../apps/web/src/features/editor/EntrySnapshot.test.ts), [`ImagePicker.test.ts`](../apps/web/src/features/editor/ImagePicker.test.ts), [`EntryEditor.test.ts`](../apps/web/src/features/editor/EntryEditor.test.ts), and [`App.test.ts`](../apps/web/src/App.test.ts) alongside `vp check`, `pnpm typecheck`, `pnpm test`, and `pnpm build`.

---

## Phase 6 — Testing Migration, E2E Verification & Documentation Updates (Completed)

1. **Frontend Test Layers & `@effect/ui/testing` Suites (`apps/web/src/`)**
   - Created [`src/testing/test-layers.ts`](../apps/web/src/testing/test-layers.ts) composing fake `AuthService`, `AdminApiService`, and `BrowserService` Layers alongside `adminQueriesLayer`, `TestHost`, `TestGlobalEvents`, `TestClock`, and `Router.memory` (zero `globalThis.fetch` monkey-patching, compliant with `anti-slop/no-module-mocking`).
   - Consolidated and expanded `Story`, `HtmlScene`, and `HtmlPlay` suites covering [`MarkdownPreview.test.ts`](../apps/web/src/features/editor/MarkdownPreview.test.ts), [`EntrySnapshot.test.ts`](../apps/web/src/features/editor/EntrySnapshot.test.ts), [`OwnerLogin.test.ts`](../apps/web/src/features/auth/OwnerLogin.test.ts), [`App.test.ts`](../apps/web/src/App.test.ts), [`EntryEditor.test.ts`](../apps/web/src/features/editor/EntryEditor.test.ts), [`ImageLibrary.test.ts`](../apps/web/src/features/images/ImageLibrary.test.ts), [`EntryList.test.ts`](../apps/web/src/features/entries/EntryList.test.ts), [`ContentSearch.test.ts`](../apps/web/src/features/search/ContentSearch.test.ts), [`ImagePicker.test.ts`](../apps/web/src/features/editor/ImagePicker.test.ts), and [`primitives.test.ts`](../apps/web/src/ui/primitives.test.ts), alongside [`editor-model.test.ts`](../apps/web/src/lib/editor-model.test.ts).

2. **Playwright E2E, Runtime Fix & Production Verification**
   - Updated [`apps/web/e2e/cms.spec.ts`](../apps/web/e2e/cms.spec.ts) for History API route reloads (`/content/posts`, `/images`), `@effect/ui-kit` `ConfirmDialog` (`role="alertdialog"`, replacing `page.on("dialog")`), `@effect/ui-kit` `Select` (`Recorded`, `Format`, `Publication state`), `ImagePicker` `Tabs`, and `ContentSearch` (`Combobox`) interactions.
   - Caught and fixed an immutability bug in [`apps/web/src/design/sx.ts`](../apps/web/src/design/sx.ts) during real-browser E2E visual inspection (`element.class(...)` / `element.attr(...)` return new `@effect/ui/html` builders and must be reassigned) and added a regression test in [`primitives.test.ts`](../apps/web/src/ui/primitives.test.ts).
   - Verified [`apps/web/e2e/cms.spec.ts`](../apps/web/e2e/cms.spec.ts) passing end-to-end against the real compiled Effect + SQLite server over local HTTPS (desktop `1440×900` and narrow `390×844` screenshots inspected with zero horizontal overflow).
   - Verified `pnpm check`, `pnpm build`, and `Dockerfile` (`pnpm install --frozen-lockfile` + `pnpm build` + production deploy stage) with the pinned `pkg.pr.new` tarballs.

3. **Documentation Updates**
   - Updated [`apps/web/DESIGN.md`](../apps/web/DESIGN.md), [`apps/web/PRODUCT.md`](../apps/web/PRODUCT.md), [`README.md`](../README.md), and [`docs/SPEC.md`](./SPEC.md) to reflect `@effect/ui`, `@effect/ui-kit`, StyleX, History API routing, and the refined editorial studio light/dark design.
