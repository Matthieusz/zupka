import * as stylex from "@stylexjs/stylex";
import { Command, UiSchema } from "@effect/ui";
import { Html, HtmlSubscription } from "@effect/ui/html";
import { Combobox, Dialog } from "@effect/ui-kit";
import { AdminEntry, type PublicationState } from "@zupka/contracts";
import { ContentTypeDefinition, ContentTypeId } from "@zupka/shared";
import { Cause, Option, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { sx } from "../../design/sx.ts";
import {
  colors,
  controls,
  fonts,
  fontSizes,
  lineHeights,
  radii,
  shadows,
  space,
} from "../../design/tokens.stylex.ts";
import { CrossTypeSearchQuery } from "../../queries/CrossTypeSearchQuery.ts";
import { adminReadMessages, type AdminReadError } from "../../services/AdminApiService.ts";
import {
  CloseIcon,
  FeedbackBanner,
  FileTextIcon,
  FolderIcon,
  SearchIcon,
  StatusBadge,
  type StatusBadgeOptions,
} from "../../ui/index.ts";

const RetrySearchCommand = Command.make(
  "search/RetryCrossTypeSearch",
  {
    args: {
      typeIds: Schema.Array(ContentTypeId),
      query: Schema.String,
    },
  },
  ({ typeIds, query }) => CrossTypeSearchQuery.invalidate({ typeIds, query }),
);

const searchErrorMessage = (error: Option.Option<AdminReadError>): string =>
  Option.match(error, {
    onNone: () => "Unable to search. Check your connection and try again.",
    onSome: (readError) =>
      readError.reason === "forbidden"
        ? adminReadMessages.forbidden
        : "Unable to search. Check your connection and try again.",
  });

const statusBadgeFor = (state: typeof PublicationState.Type): StatusBadgeOptions => {
  switch (state) {
    case "unpublished":
      return { tone: "draft", label: "Unpublished" };
    case "published":
      return { tone: "published", label: "Published" };
    case "published-with-draft-changes":
      return { tone: "changed", label: "Published with draft changes" };
  }
};

const styles = stylex.create({
  wrapper: {
    flexGrow: 1,
    minInlineSize: 0,
    maxInlineSize: "34rem",
  },
  trigger: {
    display: "flex",
    alignItems: "center",
    gap: space["2"],
    inlineSize: "100%",
    minBlockSize: controls.heightMd,
    paddingBlock: space["1"],
    paddingInline: space["3"],
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: {
      default: colors.rule,
      "@media (hover: hover)": {
        default: colors.rule,
        ":hover": colors.ruleStrong,
      },
    },
    borderRadius: radii.md,
    backgroundColor: {
      default: colors.surface,
      "@media (hover: hover)": {
        default: colors.surface,
        ":hover": colors.surfaceRaised,
      },
    },
    color: colors.fgMuted,
    fontFamily: fonts.ui,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.normal,
    textAlign: "start",
    cursor: "pointer",
    transitionProperty: "border-color, background-color, color",
    transitionDuration: "120ms",
    transitionTimingFunction: "ease",
    ":focus-visible": {
      outline: `2px solid ${colors.focusRing}`,
      outlineOffset: "2px",
    },
  },
  triggerIcon: {
    display: "inline-flex",
    color: colors.fgSubtle,
    flexShrink: 0,
  },
  triggerPlaceholder: {
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  shortcut: {
    marginInlineStart: "auto",
    paddingBlock: "0.1rem",
    paddingInline: "0.4rem",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: colors.rule,
    borderRadius: radii.sm,
    backgroundColor: colors.bgSubtle,
    color: colors.fgSubtle,
    fontFamily: fonts.mono,
    fontSize: fontSizes.xs,
    lineHeight: 1.3,
    flexShrink: 0,
  },
  portal: {
    margin: 0,
    padding: 0,
    borderWidth: 0,
    backgroundColor: "transparent",
    color: colors.fg,
    overflow: "visible",
  },
  backdrop: {
    position: "fixed",
    inset: 0,
    backgroundColor: colors.overlay,
  },
  viewport: {
    position: "fixed",
    inset: 0,
    display: "grid",
    justifyItems: "center",
    alignItems: "start",
    paddingBlockStart: "min(12dvh, 6rem)",
    paddingBlockEnd: space["6"],
    paddingInline: space["4"],
    overflowY: "auto",
  },
  popup: {
    position: "relative",
    display: "grid",
    inlineSize: "100%",
    maxInlineSize: "40rem",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: colors.ruleStrong,
    borderRadius: radii.lg,
    backgroundColor: colors.surfaceRaised,
    color: colors.fg,
    boxShadow: shadows.lg,
    overflow: "hidden",
  },
  header: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space["3"],
    paddingBlockStart: space["4"],
    paddingBlockEnd: space["1"],
    paddingInline: space["4"],
  },
  title: {
    margin: 0,
    fontFamily: fonts.editorial,
    fontSize: fontSizes.lg,
    fontWeight: 500,
    lineHeight: lineHeights.snug,
    color: colors.fg,
  },
  closeButton: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    inlineSize: controls.heightSm,
    blockSize: controls.heightSm,
    padding: 0,
    borderWidth: 0,
    borderRadius: radii.sm,
    backgroundColor: {
      default: "transparent",
      "@media (hover: hover)": {
        default: "transparent",
        ":hover": colors.selection,
      },
    },
    color: colors.fgMuted,
    cursor: "pointer",
    ":focus-visible": {
      outline: `2px solid ${colors.focusRing}`,
      outlineOffset: "2px",
    },
  },
  description: {
    margin: 0,
    paddingInline: space["4"],
    fontFamily: fonts.ui,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.normal,
    color: colors.fgMuted,
  },
  inputRow: {
    display: "flex",
    alignItems: "center",
    gap: space["3"],
    marginBlock: space["3"],
    marginInline: space["4"],
    paddingInline: space["3"],
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: {
      default: colors.ruleStrong,
      ":focus-within": colors.accent,
    },
    borderRadius: radii.md,
    backgroundColor: colors.bg,
    boxShadow: {
      default: "none",
      ":focus-within": `0 0 0 2px ${colors.accentSubtle}`,
    },
    transitionProperty: "border-color, box-shadow",
    transitionDuration: "120ms",
    transitionTimingFunction: "ease",
  },
  inputIcon: {
    display: "inline-flex",
    color: colors.accent,
    flexShrink: 0,
  },
  input: {
    inlineSize: "100%",
    minBlockSize: controls.heightMd,
    paddingBlock: space["2"],
    paddingInline: 0,
    borderWidth: 0,
    backgroundColor: "transparent",
    color: colors.fg,
    fontFamily: fonts.ui,
    fontSize: fontSizes.base,
    lineHeight: lineHeights.normal,
    outline: "none",
    ":focus": {
      outline: "none",
    },
    ":focus-visible": {
      outline: "none",
    },
  },
  results: {
    maxBlockSize: "48dvh",
    overflowY: "auto",
    overscrollBehavior: "contain",
    paddingBlock: space["2"],
    paddingInline: space["2"],
    borderBlockStartWidth: "1px",
    borderBlockStartStyle: "solid",
    borderBlockStartColor: colors.rule,
  },
  group: {
    display: "grid",
    gap: space["1"],
    paddingBlockEnd: space["2"],
  },
  groupLabel: {
    paddingBlock: space["1"],
    paddingInline: space["3"],
    fontFamily: fonts.ui,
    fontSize: fontSizes.xs,
    fontWeight: 600,
    letterSpacing: "0.03em",
    textTransform: "uppercase",
    color: colors.fgSubtle,
  },
  item: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space["3"],
    paddingBlock: space["2"],
    paddingInline: space["3"],
    borderRadius: radii.md,
    cursor: "pointer",
    userSelect: "none",
    transitionProperty: "background-color",
    transitionDuration: "90ms",
    transitionTimingFunction: "ease",
  },
  itemHighlighted: {
    backgroundColor: colors.selection,
  },
  itemMain: {
    display: "flex",
    alignItems: "flex-start",
    gap: space["3"],
    minInlineSize: 0,
  },
  itemIcon: {
    display: "inline-flex",
    marginBlockStart: "0.15rem",
    color: colors.accent,
    flexShrink: 0,
  },
  itemText: {
    display: "grid",
    gap: "0.15rem",
    minInlineSize: 0,
  },
  itemTitle: {
    fontFamily: fonts.ui,
    fontSize: fontSizes.sm,
    fontWeight: 500,
    lineHeight: lineHeights.snug,
    color: colors.fg,
    overflowWrap: "anywhere",
  },
  itemSlug: {
    fontFamily: fonts.mono,
    fontSize: fontSizes.xs,
    color: colors.fgMuted,
    overflowWrap: "anywhere",
  },
  itemStatus: {
    flexShrink: 0,
  },
  feedback: {
    margin: 0,
    paddingBlock: space["5"],
    paddingInline: space["4"],
    fontFamily: fonts.ui,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.normal,
    color: colors.fgMuted,
  },
  errorWrap: {
    padding: space["2"],
  },
  refinement: {
    margin: 0,
    paddingBlock: space["2"],
    paddingInline: space["3"],
    fontFamily: fonts.ui,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.normal,
    color: colors.fgSubtle,
  },
  footer: {
    margin: 0,
    paddingBlock: space["2"],
    paddingInline: space["4"],
    borderBlockStartWidth: "1px",
    borderBlockStartStyle: "solid",
    borderBlockStartColor: colors.rule,
    backgroundColor: colors.bgSubtle,
    fontFamily: fonts.ui,
    fontSize: fontSizes.xs,
    color: colors.fgSubtle,
  },
});

export const ContentSearchProps = Schema.Struct({
  types: Schema.Array(ContentTypeDefinition),
});

export const ContentSearchModel = Schema.Struct({
  open: Schema.Boolean,
  search: Schema.String,
  openingEntry: Schema.Boolean,
});

export const ContentSearchMessage = UiSchema.TaggedEnum({
  Opened: {},
  Closed: {},
  ToggledShortcut: {},
  UpdatedSearch: { value: Schema.String },
  PickedResult: { key: Schema.String },
  ClickedRetry: {},
});

export const ContentSearchEvents = UiSchema.TaggedEnum({
  OpenedEntry: {
    type: ContentTypeDefinition,
    entry: AdminEntry,
  },
});

/**
 * Cross-type editorial command palette (`Ctrl/Cmd+K`).
 *
 * Wraps `@effect/ui-kit` `Dialog` and inline `Combobox`, driving a 200ms debounced
 * `CrossTypeSearchQuery` grouped by content type with a 20-match cap, keyboard
 * navigation, and explicit empty/loading/error/retry states.
 */
export const ContentSearch = Html.component({
  name: "ContentSearch",
  props: ContentSearchProps,
  model: ContentSearchModel,
  message: ContentSearchMessage,
  events: ContentSearchEvents,
  restore: false,
  queries: {
    results: {
      query: CrossTypeSearchQuery,
      debounce: "200 millis",
      dropPrevious: true,
      restore: false,
      args: ({ model, props }) => {
        const trimmed = model.search.trim();

        if (!model.open || trimmed.length === 0) {
          return undefined;
        }

        return {
          typeIds: props.types.map((type) => type.id),
          query: trimmed,
        };
      },
    },
  },
}).make({
  init: () => ({
    open: false,
    search: "",
    openingEntry: false,
  }),
  subscriptions: ({ model }) => [
    HtmlSubscription.shortcuts([
      {
        key: "k",
        mod: true,
        whileTyping: true,
        whileModal: model.open,
        message: ContentSearchMessage.ToggledShortcut(),
      },
      {
        key: "K",
        mod: true,
        whileTyping: true,
        whileModal: model.open,
        message: ContentSearchMessage.ToggledShortcut(),
      },
    ]),
  ],
  update: {
    Opened: ($) => $.evolve({ open: true, openingEntry: false }),
    Closed: ($) => $.evolve({ open: false, search: "" }),
    ToggledShortcut: ($) =>
      $.model.open
        ? $.evolve({ open: false, search: "" })
        : $.evolve({ open: true, openingEntry: false }),
    UpdatedSearch: ($, { value }) => $.evolve({ search: value }),
    PickedResult: ($, { key }) => {
      const results = $.queries.results;

      if (!AsyncResult.isSuccess(results)) {
        return $.model;
      }

      for (const group of results.value) {
        const matchedEntry = group.page.items.find(
          (entry) => `${group.typeId}/${entry.id}` === key,
        );

        if (matchedEntry !== undefined) {
          const matchedType = $.props.types.find((type) => type.id === group.typeId);

          if (matchedType === undefined) {
            return $.model;
          }

          return $.evolve({ open: false, search: "", openingEntry: true }).emit(
            ContentSearchEvents.OpenedEntry({ type: matchedType, entry: matchedEntry }),
          );
        }
      }

      return $.model;
    },
    ClickedRetry: ($) => {
      const trimmed = $.model.search.trim();

      if (trimmed.length === 0) {
        return $.model;
      }

      return $.run(
        RetrySearchCommand.make({
          typeIds: $.props.types.map((type) => type.id),
          query: trimmed,
        }).pipe(Command.asNoop),
      );
    },
  },
  view: (h, model) => {
    const trimmed = model.search.trim();
    const results = h.queries.results;

    const isSearching =
      model.open &&
      trimmed.length > 0 &&
      (AsyncResult.isInitial(results) || AsyncResult.isWaiting(results));

    const groups =
      model.open && trimmed.length > 0 && AsyncResult.isSuccess(results) && !isSearching
        ? results.value
        : [];

    const comboboxItems = groups.flatMap((group) =>
      group.page.items.map((entry) => ({
        value: `${group.typeId}/${entry.id}`,
        label: entry.draft.title,
        group: group.typeId,
      })),
    );

    const typeById = new Map(h.props.types.map((type) => [type.id, type]));

    return h.div.pipe(sx(stylex.attrs(styles.wrapper))).children(
      Dialog(h, {
        props: {
          open: model.open,
          finalFocus: !model.openingEntry,
        },
        onEmit: {
          RequestedOpen: () => ContentSearchMessage.Opened(),
          RequestedClose: () => ContentSearchMessage.Closed(),
          Settled: () => undefined,
        },
        view: (dialog) =>
          h.div(
            dialog
              .trigger(h.button.pipe(sx(stylex.attrs(styles.trigger))))
              .children(
                h.span
                  .pipe(sx(stylex.attrs(styles.triggerIcon)))
                  .children(SearchIcon(h, { size: 15 })),
                h.span
                  .pipe(sx(stylex.attrs(styles.triggerPlaceholder)))
                  .children("Search your content…"),
                h.kbd.pipe(sx(stylex.attrs(styles.shortcut))).children("Ctrl K"),
              ),
            dialog.portal(h.div.pipe(sx(stylex.attrs(styles.portal))))?.children(
              dialog.backdrop(h.div.pipe(sx(stylex.attrs(styles.backdrop)))),
              dialog.viewport(h.div.pipe(sx(stylex.attrs(styles.viewport)))).children(
                dialog.popup(h.div.pipe(sx(stylex.attrs(styles.popup)))).children(
                  h.div
                    .pipe(sx(stylex.attrs(styles.header)))
                    .children(
                      dialog
                        .title(h.h2.pipe(sx(stylex.attrs(styles.title))))
                        .children("Search content"),
                      dialog
                        .close(
                          h.button
                            .pipe(sx(stylex.attrs(styles.closeButton)))
                            .attr("aria-label", "Close search"),
                        )
                        .children(CloseIcon(h, { size: 16 })),
                    ),
                  dialog
                    .description(h.p.pipe(sx(stylex.attrs(styles.description))))
                    .children("Find entries by title across your content types."),
                  Combobox(h, {
                    props: {
                      open: true,
                      inline: true,
                      filter: "none",
                      autoHighlight: true,
                      loopFocus: true,
                      inputValue: model.search,
                      value: null,
                      items: comboboxItems,
                    },
                    onEmit: {
                      RequestedInputValue: ({ inputValue }) =>
                        ContentSearchMessage.UpdatedSearch({ value: inputValue }),
                      Picked: ({ value }) =>
                        Schema.is(Schema.String)(value)
                          ? ContentSearchMessage.PickedResult({ key: value })
                          : undefined,
                      RequestedClose: ({ reason }) =>
                        reason === "escape-key" ? ContentSearchMessage.Closed() : undefined,
                      RequestedOpen: () => undefined,
                      Highlighted: () => undefined,
                      Settled: () => undefined,
                    },
                    view: (combobox) =>
                      h.div(
                        h.div.pipe(sx(stylex.attrs(styles.inputRow))).children(
                          h.span
                            .pipe(sx(stylex.attrs(styles.inputIcon)))
                            .children(SearchIcon(h, { size: 16 })),
                          dialog
                            .initialFocus(
                              combobox.input(h.input.pipe(sx(stylex.attrs(styles.input)))),
                            )
                            .attrs({
                              id: "command-search-input",
                              "aria-label": "Search entries",
                              placeholder: "Search by title…",
                              maxlength: "200",
                            }),
                        ),
                        combobox
                          .list(
                            h.div.pipe(sx(stylex.attrs(styles.results))).attrs({
                              "aria-label": "Search results",
                              "aria-busy": isSearching ? "true" : "false",
                            }),
                          )
                          .children(
                            trimmed.length === 0
                              ? h.p
                                  .pipe(sx(stylex.attrs(styles.feedback)))
                                  .children("Start typing to find an entry.")
                              : isSearching
                                ? h.p
                                    .pipe(sx(stylex.attrs(styles.feedback)))
                                    .attr("role", "status")
                                    .children("Searching…")
                                : AsyncResult.isFailure(results)
                                  ? h.div.pipe(sx(stylex.attrs(styles.errorWrap))).children(
                                      FeedbackBanner(h, {
                                        tone: "danger",
                                        role: "alert",
                                        message: searchErrorMessage(
                                          Cause.findErrorOption(results.cause),
                                        ),
                                        retryLabel: "Try again",
                                        onRetry: ContentSearchMessage.ClickedRetry(),
                                      }),
                                    )
                                  : groups.every((group) => group.page.items.length === 0)
                                    ? h.p
                                        .pipe(sx(stylex.attrs(styles.feedback)))
                                        .attr("role", "status")
                                        .children("No matching entries.")
                                    : groups.flatMap((group) => {
                                        if (group.page.items.length === 0) {
                                          return [];
                                        }

                                        const type = typeById.get(group.typeId);
                                        const label = type?.label ?? group.typeId;

                                        return [
                                          combobox
                                            .group({
                                              element: h.div
                                                .key(group.typeId)
                                                .pipe(sx(stylex.attrs(styles.group))),
                                              group: group.typeId,
                                            })
                                            .children(
                                              combobox
                                                .groupLabel({
                                                  element: h.div.pipe(
                                                    sx(stylex.attrs(styles.groupLabel)),
                                                  ),
                                                  group: group.typeId,
                                                })
                                                .children(label),
                                              ...group.page.items.map((entry) => {
                                                const itemKey = `${group.typeId}/${entry.id}`;

                                                const highlighted =
                                                  combobox.highlighted === itemKey;

                                                const badge = statusBadgeFor(entry.state);

                                                return combobox
                                                  .item({
                                                    element: h.div
                                                      .key(itemKey)
                                                      .pipe(
                                                        sx(
                                                          stylex.attrs(
                                                            styles.item,
                                                            highlighted && styles.itemHighlighted,
                                                          ),
                                                        ),
                                                      ),
                                                    value: itemKey,
                                                  })
                                                  .children(
                                                    h.div
                                                      .pipe(sx(stylex.attrs(styles.itemMain)))
                                                      .children(
                                                        h.span
                                                          .pipe(sx(stylex.attrs(styles.itemIcon)))
                                                          .children(
                                                            group.typeId === "projects"
                                                              ? FolderIcon(h, { size: 16 })
                                                              : FileTextIcon(h, { size: 16 }),
                                                          ),
                                                        h.div
                                                          .pipe(sx(stylex.attrs(styles.itemText)))
                                                          .children(
                                                            h.strong
                                                              .pipe(
                                                                sx(stylex.attrs(styles.itemTitle)),
                                                              )
                                                              .children(entry.draft.title),
                                                            h.span
                                                              .pipe(
                                                                sx(stylex.attrs(styles.itemSlug)),
                                                              )
                                                              .children(`/${entry.draft.slug}`),
                                                          ),
                                                      ),
                                                    h.span
                                                      .pipe(sx(stylex.attrs(styles.itemStatus)))
                                                      .children(StatusBadge(h, badge)),
                                                  );
                                              }),
                                              group.page.total > group.page.items.length &&
                                                h.p
                                                  .pipe(sx(stylex.attrs(styles.refinement)))
                                                  .children(
                                                    `Showing ${group.page.items.length} of ${group.page.total} matches. Refine your search to narrow the results.`,
                                                  ),
                                            ),
                                        ];
                                      }),
                          ),
                      ),
                  }),
                  h.p
                    .pipe(sx(stylex.attrs(styles.footer)))
                    .children("↑ ↓ to navigate · Enter to open · Esc to close"),
                ),
              ),
            ),
          ),
      }),
    );
  },
});
