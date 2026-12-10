import * as stylex from "@stylexjs/stylex";
import { Command, Head, Router, UiSchema } from "@effect/ui";
import { Html, HtmlCommand, HtmlSubscription } from "@effect/ui/html";
import { AdminEntry } from "@zupka/contracts";
import { ContentTypeDefinition } from "@zupka/shared";
import { Match, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { sx } from "./design/sx.ts";
import {
  colors,
  fonts,
  fontSizes,
  lineHeights,
  radii,
  shadows,
  space,
} from "./design/tokens.stylex.ts";
import { OwnerLogin } from "./features/auth/OwnerLogin.ts";
import { EntryEditor } from "./features/editor/EntryEditor.ts";
import {
  SyncTheme,
  ThemePreference,
  ThemeState,
  resolveTheme,
  themeHeadEntries,
  themeStyles,
  watchSystemTheme,
} from "./features/theme/theme.ts";
import { Workspace } from "./features/workspace/Workspace.ts";
import { OwnerSessionQuery } from "./queries/OwnerSessionQuery.ts";
import { ProtectedRevocationReason, watchProtectedRevocations } from "./queries/protected-cache.ts";
import { ReportSessionExpiredCommand, SignOutCommand } from "./queries/session-commands.ts";
import { AppRoute } from "./routing/routes.ts";
import { Button, FeedbackBanner, Wordmark } from "./ui/index.ts";

const AuthMainRef = Html.ref("AppAuthMain", "main");

const RefreshSessionCommand = Command.make("app/RefreshSession", {}, () =>
  OwnerSessionQuery.invalidate(),
);

const styles = stylex.create({
  root: {
    minBlockSize: "100svh",
    backgroundColor: colors.bg,
    color: colors.fg,
    fontFamily: fonts.ui,
  },
  authScreen: {
    display: "grid",
    placeItems: "center",
    alignContent: "center",
    minBlockSize: "100svh",
    paddingBlock: space["8"],
    paddingInline: "clamp(1rem, 4vw, 2rem)",
    backgroundColor: colors.bg,
    ":focus-visible": {
      outline: "none",
    },
  },
  checking: {
    display: "grid",
    justifyItems: "center",
    gap: space["4"],
  },
  statusText: {
    margin: 0,
    fontFamily: fonts.ui,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.normal,
    color: colors.fgMuted,
  },
  sessionError: {
    display: "grid",
    gap: space["4"],
    inlineSize: "min(100%, 34rem)",
    paddingBlock: space["6"],
    paddingInline: space["6"],
    backgroundColor: colors.surface,
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: colors.rule,
    borderRadius: radii.lg,
    boxShadow: shadows.md,
  },
  errorHeading: {
    margin: 0,
    fontFamily: fonts.editorial,
    fontSize: fontSizes.xl,
    fontWeight: 500,
    lineHeight: lineHeights.tight,
    color: colors.fg,
  },
  errorActions: {
    display: "flex",
    alignItems: "center",
  },
});

export const EditorSession = Schema.Struct({
  type: ContentTypeDefinition,
  entry: Schema.NullOr(AdminEntry),
  sessionKey: Schema.String,
});

export type EditorSession = typeof EditorSession.Type;

export const AppProps = Schema.Struct({
  route: AppRoute,
  initialTheme: Schema.optional(ThemeState),
});

export const AppModel = Schema.Struct({
  route: AppRoute,
  theme: ThemeState,
  hadSession: Schema.Boolean,
  expired: Schema.Boolean,
  signingOut: Schema.Boolean,
  logoutFailed: Schema.Boolean,
  online: Schema.Boolean,
  editor: Schema.NullOr(EditorSession),
  editorCounter: Schema.Int,
  focusHeadingOnWorkspaceMount: Schema.Boolean,
});

export const AppMessage = UiSchema.TaggedEnum({
  Navigated: { route: AppRoute },
  ObservedSession: { authenticated: Schema.Boolean },
  ProtectedRevoked: { reason: ProtectedRevocationReason },
  WindowFocused: {},
  ChangedConnectivity: { online: Schema.Boolean },
  ClickedRetrySession: {},
  SignedIn: {},
  RequestedSignOut: {},
  SucceededSignOut: {},
  FailedSignOut: {},
  SelectedTheme: { preference: ThemePreference },
  ChangedSystemDark: { systemDark: Schema.Boolean },
  OpenedEntry: {
    type: ContentTypeDefinition,
    entry: Schema.NullOr(AdminEntry),
  },
  ClosedEditor: {},
  ClickedSkipToContent: {},
  CompletedFocus: {},
});

type AuthGate = "checking" | "error" | "unauthenticated" | "authenticated";

const resolveAuthGate = (
  session: AsyncResult.AsyncResult<unknown, unknown>,
  expired: boolean,
): AuthGate => {
  if (AsyncResult.isInitial(session)) return "checking";

  if (AsyncResult.isFailure(session)) return "error";

  if (session.value !== null && !expired) return "authenticated";

  return "unauthenticated";
};

/**
 * Root Zupka admin application shell.
 *
 * Coordinates the owner authentication gate, History API route state, live theme
 * preference and OS scheme subscriptions, focus/reconnect session revalidation,
 * confirmed-401 cache revocation, and an `h.keepAlive` editor boundary so unsaved
 * editor input survives session expiry and re-authentication.
 */
export const App = Html.component({
  name: "App",
  props: AppProps,
  model: AppModel,
  message: AppMessage,
  queries: {
    session: {
      query: OwnerSessionQuery,
      args: () => ({}),
      onChange: (result) => {
        if (AsyncResult.isSuccess(result)) {
          return AppMessage.ObservedSession({ authenticated: result.value !== null });
        }

        return undefined;
      },
    },
  },
}).make({
  init: ($) => {
    const theme = $.props.initialTheme ?? { preference: "system" as const, systemDark: false };

    return $.set({
      route: $.props.route,
      theme,
      hadSession: false,
      expired: false,
      signingOut: false,
      logoutFailed: false,
      online: true,
      editor: null,
      editorCounter: 0,
      focusHeadingOnWorkspaceMount: false,
    }).run(SyncTheme.make(theme).pipe(Command.asNoop));
  },
  subscriptions: ({ model }) => [
    Router.subscription(AppRoute, model.route, (route) => AppMessage.Navigated({ route })),
    watchSystemTheme((systemDark) => AppMessage.ChangedSystemDark({ systemDark })),
    watchProtectedRevocations((reason) => AppMessage.ProtectedRevoked({ reason })),
    HtmlSubscription.onWindow("focus", AppMessage.WindowFocused()),
    HtmlSubscription.onConnectivity((online) => AppMessage.ChangedConnectivity({ online })),
  ],
  head: ({ model, queries }) => {
    const resolved = resolveTheme(model.theme.preference, model.theme.systemDark);
    const gate = resolveAuthGate(queries.session, model.expired);

    const title = Match.value(gate).pipe(
      Match.when("checking", () => "Zupka"),
      Match.when("error", () => "Session error · Zupka"),
      Match.when("unauthenticated", () => "Sign in · Zupka"),
      Match.when("authenticated", () => "Zupka"),
      Match.exhaustive,
    );

    return [...themeHeadEntries(model.theme.preference, resolved), Head.title(title)];
  },
  update: {
    Navigated: ($, { route }) =>
      $.evolve({
        route,
        editor: null,
        focusHeadingOnWorkspaceMount: $.model.editor !== null,
      }),
    ObservedSession: ($, { authenticated }) => {
      if (authenticated) {
        return $.evolve({ hadSession: true, expired: false });
      }

      if ($.model.signingOut) {
        return $.model;
      }

      return $.evolve({
        expired: $.model.hadSession ? true : $.model.expired,
      });
    },
    ProtectedRevoked: ($, { reason }) => {
      if (reason !== "session-expired") return $.model;

      return $.evolve({ expired: true }).run(
        ReportSessionExpiredCommand.make().pipe(Command.asNoop),
      );
    },
    WindowFocused: ($) =>
      $.model.signingOut ? $.model : $.run(RefreshSessionCommand.make().pipe(Command.asNoop)),
    ChangedConnectivity: ($, { online }) => {
      if (online && !$.model.online) {
        return $.evolve({ online: true }).run(RefreshSessionCommand.make().pipe(Command.asNoop));
      }

      if (online !== $.model.online) {
        return $.evolve({ online });
      }

      return $.model;
    },
    ClickedRetrySession: ($) => $.run(RefreshSessionCommand.make().pipe(Command.asNoop)),
    SignedIn: ($) => $.evolve({ expired: false, logoutFailed: false }),
    RequestedSignOut: ($) => {
      if ($.model.signingOut) return $.model;

      return $.evolve({ signingOut: true, logoutFailed: false }).run(
        SignOutCommand.make().pipe(
          Command.match({
            onSuccess: () => AppMessage.SucceededSignOut(),
            onFailure: () => AppMessage.FailedSignOut(),
          }),
        ),
      );
    },
    SucceededSignOut: ($) =>
      $.evolve({
        signingOut: false,
        logoutFailed: false,
        hadSession: false,
        expired: false,
        editor: null,
        focusHeadingOnWorkspaceMount: false,
      }),
    FailedSignOut: ($) => $.evolve({ signingOut: false, logoutFailed: true }),
    SelectedTheme: ($, { preference }) => {
      const nextTheme = { preference, systemDark: $.model.theme.systemDark };

      return $.evolve({ theme: nextTheme }).run(SyncTheme.make(nextTheme).pipe(Command.asNoop));
    },
    ChangedSystemDark: ($, { systemDark }) => {
      const nextTheme = { preference: $.model.theme.preference, systemDark };

      return $.evolve({ theme: nextTheme }).run(SyncTheme.make(nextTheme).pipe(Command.asNoop));
    },
    OpenedEntry: ($, { type, entry }) => {
      const editorCounter = $.model.editorCounter + 1;

      const sessionKey =
        entry !== null ? `${type.id}:${entry.id}` : `${type.id}:new:${editorCounter}`;

      return $.evolve({
        editor: { type, entry, sessionKey },
        editorCounter,
        focusHeadingOnWorkspaceMount: false,
      });
    },
    ClosedEditor: ($) =>
      $.evolve({
        editor: null,
        focusHeadingOnWorkspaceMount: true,
      }),
    ClickedSkipToContent: ($) =>
      $.run(HtmlCommand.focus(AuthMainRef, () => AppMessage.CompletedFocus())),
    CompletedFocus: ($) => $.model,
  },
  view: (h, model) => {
    const resolved = resolveTheme(model.theme.preference, model.theme.systemDark);
    const gate = resolveAuthGate(h.queries.session, model.expired);
    const authenticated = gate === "authenticated";
    const activeEditor = model.editor;

    return h.div.pipe(sx(stylex.attrs(themeStyles(resolved), styles.root))).children(
      Match.value(gate).pipe(
        Match.when("checking", () => [
          renderAuthSkipLink(h),
          h.main
            .ref(AuthMainRef)
            .pipe(sx(stylex.attrs(styles.authScreen)))
            .attrs({ id: "main-content", tabindex: "-1" })
            .children(
              h.div.pipe(sx(stylex.attrs(styles.checking))).children(
                Wordmark(h, { size: "md" }),
                h.p
                  .pipe(sx(stylex.attrs(styles.statusText)))
                  .attr("role", "status")
                  .children("Checking your session…"),
              ),
            ),
        ]),
        Match.when("error", () => [
          renderAuthSkipLink(h),
          h.main
            .ref(AuthMainRef)
            .pipe(sx(stylex.attrs(styles.authScreen)))
            .attrs({ id: "main-content", tabindex: "-1" })
            .children(
              h.section.pipe(sx(stylex.attrs(styles.sessionError))).children(
                h.h1
                  .pipe(sx(stylex.attrs(styles.errorHeading)))
                  .children("Unable to check your session"),
                FeedbackBanner(h, {
                  tone: "danger",
                  role: "alert",
                  message:
                    "Check your connection and try again. Protected content is hidden until your session can be verified.",
                }),
                h.div.pipe(sx(stylex.attrs(styles.errorActions))).children(
                  Button(h, {
                    variant: "secondary",
                    size: "md",
                    onPress: AppMessage.ClickedRetrySession(),
                  }).children("Try again"),
                ),
              ),
            ),
        ]),
        Match.when("unauthenticated", () => [
          renderAuthSkipLink(h),
          h.main
            .ref(AuthMainRef)
            .pipe(sx(stylex.attrs(styles.authScreen)))
            .attrs({ id: "main-content", tabindex: "-1" })
            .children(
              OwnerLogin(h, {
                props: { expired: model.expired },
                onEmit: {
                  SignedIn: () => AppMessage.SignedIn(),
                },
              }),
            ),
        ]),
        Match.when("authenticated", () =>
          activeEditor === null
            ? Workspace(h, {
                props: {
                  route: model.route,
                  themePreference: model.theme.preference,
                  signingOut: model.signingOut,
                  logoutFailed: model.logoutFailed,
                  focusHeadingOnMount: model.focusHeadingOnWorkspaceMount,
                },
                onEmit: {
                  SelectedTheme: ({ preference }) => AppMessage.SelectedTheme({ preference }),
                  RequestedSignOut: () => AppMessage.RequestedSignOut(),
                  OpenedEntry: ({ type, entry }) => AppMessage.OpenedEntry({ type, entry }),
                },
              })
            : undefined,
        ),
        Match.exhaustive,
      ),
      h.keepAlive(
        ({ key, model: current }) => current.editor !== null && key === current.editor.sessionKey,
        (s) =>
          authenticated && activeEditor !== null
            ? EntryEditor(s, {
                key: activeEditor.sessionKey,
                props: {
                  type: activeEditor.type,
                  entry: activeEditor.entry,
                  themePreference: model.theme.preference,
                  signingOut: model.signingOut,
                  logoutFailed: model.logoutFailed,
                },
                onEmit: {
                  Closed: () => AppMessage.ClosedEditor(),
                  SelectedTheme: ({ preference }) => AppMessage.SelectedTheme({ preference }),
                  RequestedSignOut: () => AppMessage.RequestedSignOut(),
                },
              })
            : undefined,
      ),
    );
  },
});

const renderAuthSkipLink = (h: Html.H<typeof AppMessage.Type>) =>
  h.a
    .class("skip-link")
    .attr("href", "#main-content")
    .on("click", AppMessage.ClickedSkipToContent(), { preventDefault: true })
    .children("Skip to content");
