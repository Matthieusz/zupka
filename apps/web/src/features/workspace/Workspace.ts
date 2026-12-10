import * as stylex from "@stylexjs/stylex";
import { Command, Head, Router, UiSchema } from "@effect/ui";
import { Html, HtmlCommand } from "@effect/ui/html";
import { AdminEntry } from "@zupka/contracts";
import { ContentTypeDefinition } from "@zupka/shared";
import { Cause, Option, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { sx } from "../../design/sx.ts";
import {
  colors,
  fonts,
  fontSizes,
  lineHeights,
  measure,
  radii,
  space,
} from "../../design/tokens.stylex.ts";
import { ContentTypesQuery } from "../../queries/ContentTypesQuery.ts";
import { AppRoute, type AppRouteValue } from "../../routing/routes.ts";
import { adminReadMessages, type AdminReadError } from "../../services/AdminApiService.ts";
import { FeedbackBanner, ImagesIcon } from "../../ui/index.ts";
import { EntryList } from "../entries/EntryList.ts";
import { ImageLibrary } from "../images/ImageLibrary.ts";
import { Sidebar } from "../navigation/Sidebar.ts";
import { ContentSearch } from "../search/ContentSearch.ts";
import { ThemePreference } from "../theme/theme.ts";

const NARROW = "@media (max-width: 47.999rem)" as const;

const MainContentRef = Html.ref("WorkspaceMainContent", "main");

const ContentHeadingRef = Html.ref("WorkspaceContentHeading", "h1");

const RefreshContentTypesCommand = Command.make("workspace/RefreshContentTypes", {}, () =>
  ContentTypesQuery.invalidate(),
);

const styles = stylex.create({
  shell: {
    display: "grid",
    gridTemplateColumns: {
      default: `${measure.sidebar} minmax(0, 1fr)`,
      [NARROW]: "minmax(0, 1fr)",
    },
    minBlockSize: "100svh",
    backgroundColor: colors.bg,
    color: colors.fg,
  },
  content: {
    minInlineSize: 0,
    paddingBlock: space["6"],
    paddingInline: "clamp(1.25rem, 3.5vw, 2.75rem)",
    containerType: "inline-size",
    ":focus-visible": {
      outline: "none",
    },
  },
  inner: {
    display: "grid",
    gap: space["6"],
    inlineSize: "100%",
  },
  contextBar: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space["3"],
    minBlockSize: "2.5rem",
    paddingBlockEnd: space["4"],
    borderBlockEndWidth: "1px",
    borderBlockEndStyle: "solid",
    borderBlockEndColor: colors.rule,
    fontFamily: fonts.ui,
    fontSize: fontSizes.xs,
    color: colors.fgSubtle,
  },
  sectionHeader: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space["4"],
  },
  headingGroup: {
    display: "flex",
    alignItems: "center",
    gap: space["3"],
    minInlineSize: 0,
  },
  sectionIcon: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    inlineSize: "2.25rem",
    blockSize: "2.25rem",
    borderRadius: radii.md,
    backgroundColor: colors.accentSubtle,
    color: colors.accent,
    flexShrink: 0,
  },
  heading: {
    margin: 0,
    fontFamily: fonts.editorial,
    fontSize: fontSizes["2xl"],
    fontWeight: 500,
    lineHeight: lineHeights.tight,
    letterSpacing: "-0.015em",
    color: colors.fg,
    ":focus-visible": {
      outline: `2px solid ${colors.focusRing}`,
      outlineOffset: "4px",
      borderRadius: radii.sm,
    },
  },
  statusText: {
    margin: 0,
    fontFamily: fonts.ui,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.normal,
    color: colors.fgMuted,
  },
});

const resolveSelectedType = (
  route: AppRouteValue,
  types: ReadonlyArray<ContentTypeDefinition>,
): ContentTypeDefinition | undefined =>
  AppRoute.match(route, {
    Home: () => types[0],
    ContentType: ({ params }) => types.find((type) => type.id === params.typeId),
    Images: () => undefined,
    NotFound: () => undefined,
  });

const resolveSelectedNavKey = (
  route: AppRouteValue,
  types: ReadonlyArray<ContentTypeDefinition>,
): string | null =>
  AppRoute.match(route, {
    Home: () => types[0]?.id ?? null,
    ContentType: ({ params }) => types.find((type) => type.id === params.typeId)?.id ?? null,
    Images: () => "images",
    NotFound: () => null,
  });

const contentTypesErrorMessage = (error: Option.Option<AdminReadError>): string =>
  Option.match(error, {
    onNone: () => "Unable to load content types. Check your connection and try again.",
    onSome: (readError) =>
      readError.reason === "forbidden"
        ? adminReadMessages.forbidden
        : "Unable to load content types. Check your connection and try again.",
  });

export const WorkspaceProps = Schema.Struct({
  route: AppRoute,
  themePreference: ThemePreference,
  signingOut: Schema.Boolean,
  logoutFailed: Schema.Boolean,
  focusHeadingOnMount: Schema.optional(Schema.Boolean),
});

export const WorkspaceModel = Schema.Struct({
  focusEntryHeading: Schema.Boolean,
});

export const WorkspaceMessage = UiSchema.TaggedEnum({
  ClickedSkipToContent: {},
  Navigated: { route: AppRoute },
  CompletedFocus: {},
  SelectedTheme: { preference: ThemePreference },
  RequestedSignOut: {},
  ClickedRetryContentTypes: {},
  OpenedEntry: {
    type: ContentTypeDefinition,
    entry: Schema.NullOr(AdminEntry),
  },
});

export const WorkspaceEvents = UiSchema.TaggedEnum({
  SelectedTheme: { preference: ThemePreference },
  RequestedSignOut: {},
  OpenedEntry: {
    type: ContentTypeDefinition,
    entry: Schema.NullOr(AdminEntry),
  },
});

/**
 * Authenticated workspace shell composing `Sidebar`, `ContentSearch`, `EntryList`,
 * and `ImageLibrary` around the routed main content landmark.
 *
 * Manages skip-to-content focus (`#main-content`), heading focus (`#content-heading`)
 * on route transitions and return from the editor, and safe loading/error/empty states
 * for `ContentTypesQuery`.
 */
export const Workspace = Html.component({
  name: "Workspace",
  props: WorkspaceProps,
  model: WorkspaceModel,
  message: WorkspaceMessage,
  events: WorkspaceEvents,
  queries: {
    types: { query: ContentTypesQuery, args: () => ({}) },
  },
}).make({
  init: ($) => {
    const focusHeading = $.props.focusHeadingOnMount === true;

    return focusHeading
      ? $.set({ focusEntryHeading: true }).run(
          HtmlCommand.focus(ContentHeadingRef, () => WorkspaceMessage.CompletedFocus()),
        )
      : { focusEntryHeading: false };
  },
  subscriptions: ({ props }) => [
    Router.subscription(AppRoute, props.route, (route) => WorkspaceMessage.Navigated({ route })),
  ],
  head: ({ props, queries }) => {
    const types = AsyncResult.isSuccess(queries.types) ? queries.types.value : [];

    const title = AppRoute.match(props.route, {
      Images: () => "Images · Zupka",
      Home: () => {
        const first = types[0];

        return first !== undefined ? `${first.label} · Zupka` : "Your content · Zupka";
      },
      ContentType: ({ params }) => {
        const matched = types.find((type) => type.id === params.typeId);

        return matched !== undefined
          ? `${matched.label} · Zupka`
          : "Content type not found · Zupka";
      },
      NotFound: () => "Content type not found · Zupka",
    });

    return [Head.title(title)];
  },
  update: {
    ClickedSkipToContent: ($) =>
      $.run(HtmlCommand.focus(MainContentRef, () => WorkspaceMessage.CompletedFocus())),
    Navigated: ($) =>
      $.evolve({ focusEntryHeading: true }).run(
        HtmlCommand.focus(ContentHeadingRef, () => WorkspaceMessage.CompletedFocus()),
      ),
    CompletedFocus: ($) => $.model,
    SelectedTheme: ($, { preference }) => $.emit(WorkspaceEvents.SelectedTheme({ preference })),
    RequestedSignOut: ($) => $.emit(WorkspaceEvents.RequestedSignOut()),
    ClickedRetryContentTypes: ($) => $.run(RefreshContentTypesCommand.make().pipe(Command.asNoop)),
    OpenedEntry: ($, { type, entry }) => $.emit(WorkspaceEvents.OpenedEntry({ type, entry })),
  },
  view: (h, model) => {
    const typesQuery = h.queries.types;
    const types = AsyncResult.isSuccess(typesQuery) ? typesQuery.value : [];
    const route = h.props.route;
    const selected = resolveSelectedType(route, types);
    const navKey = resolveSelectedNavKey(route, types);

    const renderBody = () => {
      if (AsyncResult.isInitial(typesQuery)) {
        return [
          h.h1
            .ref(ContentHeadingRef)
            .pipe(sx(stylex.attrs(styles.heading)))
            .attrs({ id: "content-heading", tabindex: "-1" })
            .children("Your content"),
          h.p
            .pipe(sx(stylex.attrs(styles.statusText)))
            .attr("role", "status")
            .children("Loading content types…"),
        ];
      }

      if (AsyncResult.isFailure(typesQuery)) {
        const error = Cause.findErrorOption(typesQuery.cause);

        return [
          h.h1
            .ref(ContentHeadingRef)
            .pipe(sx(stylex.attrs(styles.heading)))
            .attrs({ id: "content-heading", tabindex: "-1" })
            .children("Your content"),
          FeedbackBanner(h, {
            tone: "danger",
            role: "alert",
            message: contentTypesErrorMessage(error),
            retryLabel: "Try again",
            onRetry: WorkspaceMessage.ClickedRetryContentTypes(),
          }),
        ];
      }

      if (types.length === 0) {
        return [
          h.h1
            .ref(ContentHeadingRef)
            .pipe(sx(stylex.attrs(styles.heading)))
            .attrs({ id: "content-heading", tabindex: "-1" })
            .children("No content types configured"),
          h.p
            .pipe(sx(stylex.attrs(styles.statusText)))
            .children("Add a content type in the server configuration, then restart the service."),
        ];
      }

      return AppRoute.match(route, {
        Images: () => [
          h.div.pipe(sx(stylex.attrs(styles.sectionHeader))).children(
            h.div.pipe(sx(stylex.attrs(styles.headingGroup))).children(
              h.span
                .pipe(sx(stylex.attrs(styles.sectionIcon)))
                .children(ImagesIcon(h, { size: 18 })),
              h.h1
                .ref(ContentHeadingRef)
                .pipe(sx(stylex.attrs(styles.heading)))
                .attrs({ id: "content-heading", tabindex: "-1" })
                .children("Images"),
            ),
          ),
          ImageLibrary(h, {}),
        ],
        Home: () => renderTypeSection(h, selected, model.focusEntryHeading),
        ContentType: () => renderTypeSection(h, selected, model.focusEntryHeading),
        NotFound: () => renderNotFound(h),
      });
    };

    return h.div(
      h.a
        .class("skip-link")
        .attr("href", "#main-content")
        .on("click", WorkspaceMessage.ClickedSkipToContent(), { preventDefault: true })
        .children("Skip to content"),
      h.div.pipe(sx(stylex.attrs(styles.shell))).children(
        Sidebar(h, {
          props: {
            selected: navKey,
            themePreference: h.props.themePreference,
            signingOut: h.props.signingOut,
            logoutFailed: h.props.logoutFailed,
          },
          onEmit: {
            SelectedTheme: ({ preference }) => WorkspaceMessage.SelectedTheme({ preference }),
            RequestedSignOut: () => WorkspaceMessage.RequestedSignOut(),
          },
        }),
        h.main
          .ref(MainContentRef)
          .pipe(sx(stylex.attrs(styles.content)))
          .attrs({ id: "main-content", tabindex: "-1" })
          .children(
            h.div.pipe(sx(stylex.attrs(styles.inner))).children(
              h.div.pipe(sx(stylex.attrs(styles.contextBar))).children(
                types.length > 0
                  ? ContentSearch(h, {
                      props: { types },
                      onEmit: {
                        OpenedEntry: ({ type, entry }) =>
                          WorkspaceMessage.OpenedEntry({ type, entry }),
                      },
                    })
                  : h.span("Editorial studio"),
              ),
              renderBody(),
            ),
          ),
      ),
    );
  },
});

const renderNotFound = (h: Html.H<typeof WorkspaceMessage.Type>) => [
  h.h1
    .ref(ContentHeadingRef)
    .pipe(sx(stylex.attrs(styles.heading)))
    .attrs({ id: "content-heading", tabindex: "-1" })
    .children("Content type not found"),
  h.p
    .pipe(sx(stylex.attrs(styles.statusText)))
    .children("Choose a configured content type from the navigation."),
];

const renderTypeSection = (
  h: Html.H<typeof WorkspaceMessage.Type>,
  selected: ContentTypeDefinition | undefined,
  focusEntryHeading: boolean,
) => {
  if (selected === undefined) {
    return renderNotFound(h);
  }

  return EntryList(h, {
    key: selected.id,
    props: {
      type: selected,
      focusHeadingOnMount: focusEntryHeading,
    },
    onEmit: {
      OpenedEntry: ({ type, entry }) => WorkspaceMessage.OpenedEntry({ type, entry }),
    },
  });
};
