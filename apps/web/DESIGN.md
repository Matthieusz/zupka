# Zupka admin design

## Direction

**Refined editorial studio** with paired light and dark palettes — **Studio Paper** (warm stone paper, espresso ink, deep terracotta accent) and **Studio Graphite** (deep charcoal, warm parchment ink, luminous terracotta accent) — controlled by a 3-way `System` / `Light` / `Dark` preference persisted in `localStorage` (`zupka.theme`) with FOUC-free pre-paint boot sync and live `matchMedia("(prefers-color-scheme: dark)")` tracking.

Mode: Operate. Preserve configured content types, explicit draft/publication semantics, omitted optional fields, image privacy, confirmation safeguards, and session handling.

## Stack & Tokens

Built with **`@effect/ui`**, **`@effect/ui-kit`**, and **StyleX** (`@stylexjs/stylex` + `@stylexjs/unplugin`, `useCSSLayers: true`), applied through the immutable `.pipe(sx(stylex.attrs(...)))` combinator in `src/design/sx.ts`.

Tokens are defined in `src/design/tokens.stylex.ts` (`stylex.defineVars`) and themed in `src/design/themes.stylex.ts` (`stylex.createTheme`), in OKLCH:

- **Studio Paper (light):** Background `oklch(97.8% 0.006 82)`, sidebar/subtle `oklch(95.2% 0.008 80)`, raised surface `oklch(100% 0 0)`, ink `oklch(19% 0.012 65)`, muted `oklch(45% 0.012 65)`, accent `oklch(53% 0.165 40)`.
- **Studio Graphite (dark):** Background `oklch(18.5% 0.004 68)`, sidebar/subtle `oklch(16% 0.004 68)`, raised surface `oklch(21.5% 0.005 68)`, ink `oklch(95.5% 0.006 78)`, muted `oklch(74% 0.008 72)`, accent `oklch(76% 0.15 55)`.
- Green published (`success`), amber changed (`changed`), and red destructive/error (`danger`) states, always accompanied by words and subtle status dots.
- Accent-derived selection fill, ink-derived hairlines (`rule`, `ruleStrong`), and consistent control heights (`44px` minimum target on coarse pointers).
- Self-hosted variable typography via `@fontsource-variable/*`: **Newsreader Variable** (editorial serif for headings, entry titles, and Markdown preview prose), **Inter Variable** (UI sans), and **JetBrains Mono Variable** (Markdown source, slugs, image IDs, and JSON snapshots).

## Composition

Navigation uses canonical History API paths (`/`, `/content/:typeId`, `/images`) via `@effect/ui` `Route` + `BrowserRouter`, backed by the API server's SPA fallback.

A shared `16.25rem` sidebar (`Sidebar.ts`) carries the adapted Zupka soup-bowl SVG `Wordmark`, configured content-type links and `Images` via `@effect/ui-kit` `NavigationLinks`, a 3-way `ToggleGroup` theme switcher (`System` / `Light` / `Dark`), and the sign-out control. Active navigation has an accent-tinted fill. On narrow viewports the sidebar collapses into wrapping navigation above the workspace.

Lists (`EntryList.ts`) have a top cross-type command search trigger (`ContentSearch.ts`), icon-led editorial heading and `New entry` CTA, `@effect/ui-kit` `Select` publication-state filter, and a bordered index table. `Ctrl/Cmd+K` or the trigger opens an `@effect/ui-kit` `Dialog` + inline `Combobox` with 200ms debounced, server-backed title search across configured content types, arrow-key navigation, `Enter` to open, and `Escape` to close. Search shows at most the first 20 matches per content type, with a refinement hint when more exist. Loading, empty, and retry states remain explicit. Rows show complete titles, monospace `/slug`, managed-image thumbnails (or a document fallback), up to 2 tags + overflow badge, `StatusBadge`, and UTC Published/Updated dates with `tabular-nums`. Missing metadata stays truthful. Pagination remains server-backed (`20` per page). Narrow content containers stack row metadata via `@container` rules without horizontal overflow.

Editors (`EntryEditor.ts`, `FieldEditor.ts`) mount under an `h.keepAlive` boundary in `App.ts` so unsaved input survives session expiry and re-authentication while unauthenticated DOM hides protected content. A sticky header holds `Back`, textual `StatusBadge`, `Versions` toggle with changed count, `Save draft`, and primary `Publish`. A large, borderless Newsreader serif multiline title leads a spacious Markdown canvas (`70ch` reading measure); a subtle `Entry settings` inspector holds the slug and schema-configured metadata fields. Omitted metadata appears as compact `Add` rows, not disabled forms. `Add` and `Omit` preserve local values until saving; omitted values are never serialized. Markdown is writable immediately and becomes included when typed into, explicitly added, or used for image insertion. Safe `MarkdownPreview` (`mdast-util-from-markdown` → `@effect/ui/html` VDOM, zero `innerHTML`) and the managed-image picker are the only Markdown tools. Unpublish and confirmed deletion are separated in the inspector for saved entries. Keyboard shortcuts (`Ctrl/Cmd+S`, `Ctrl/Cmd+Enter`, `Ctrl/Cmd+Shift+P`, `Ctrl/Cmd+Shift+I`) stay wired via `HtmlSubscription.shortcuts`. `Preview Markdown` opens a live, bounded side-by-side source/preview workspace; narrow Markdown containers switch between `Write` and `Preview` `@effect/ui-kit` `Tabs` without losing input. The `Versions` panel opens a non-modal saved-draft/published comparison (`EntrySnapshot.ts`) with readable configured fields, safe Markdown, visibility labels, timestamps, textual `Changed` markers, and secondary `@effect/ui-kit` `Collapsible` `View JSON` disclosure. Latest-server loading never replaces editor input without confirmation; stale-revision conflicts reveal this recovery workspace.

Image insertion (`ImagePicker.ts`) uses a dedicated `@effect/ui-kit` `Dialog` + `Tabs` (`Library` / `Upload`) + `FileDrop`, not the standalone image-management screen. `Library` and `Upload` views lead to a single selected image, an uncropped preview, metadata, entry-specific alt text or an explicit `@effect/ui-kit` `Checkbox` decorative choice, and one sticky confirmation footer. Narrow dialogs use a full-screen choose/review sequence with `Back to library`. Dismissal locks during active upload; upload success selects the asset for review; cancellation leaves uploaded assets in the library without mutating entry fields. Markdown insertion uses remembered selection end (`ReadTextSelection`) without deleting selected writing, returns the caret after insertion (`HtmlCommand.select`), and reveals Write mode when necessary. Deletion remains on the standalone `Images` screen.

Images (`ImageLibrary.ts`) use the same palette, an `@effect/ui-kit` `FileDrop` zone, privacy notice, responsive thumbnail grid, `Retry deletion` tombstone handling, and `ConfirmDialog` for permanent deletion. Sign-in (`OwnerLogin.ts`) uses the shared `Wordmark` and compact editorial card with `Redacted` password handling.

## Interaction and accessibility

Use the zero-dependency hand-curated inline SVG icon module (`src/ui/icons.ts`, `1.6` stroke weight, `aria-hidden="true"` by default, `currentColor`) consistently; decorative icons are hidden from assistive technology. All destructive or discard confirmations use accessible `@effect/ui-kit` `AlertDialog` (`ConfirmDialog.ts`), replacing every blocking `window.confirm()`. Preserve visible labels, complete titles, keyboard focus outlines, skip navigation (`#main-content`), heading focus on route/editor return (`#content-heading` / `#editor-heading`), `focusableWhenDisabled` semantics, textual errors, request states, and `beforeunload` / `Router.blocked` guards before discarding work. Hover styling applies only to fine pointers (`@media (hover: hover)`). No ornamental motion, glow, analytics, dead menus, or selection checkboxes without a corresponding action.

## Verification

`pnpm check` (`vp check` + `effect-tsgo` + `@effect/ui/testing` `Story` / `HtmlScene` / `HtmlPlay` / `TestQuery` suites backed by fake Effect service Layers in `src/testing/test-layers.ts`), `pnpm build`, `Dockerfile` verification, and Playwright HTTPS E2E (`apps/web/e2e/cms.spec.ts`) against the real Effect + SQLite server are the engineering checks.
