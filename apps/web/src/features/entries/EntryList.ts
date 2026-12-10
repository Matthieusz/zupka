import * as stylex from "@stylexjs/stylex";
import { Command, UiSchema } from "@effect/ui";
import { Html, HtmlCommand } from "@effect/ui/html";
import { AdminEntry, type PublicationState } from "@zupka/contracts";
import {
  ContentTypeDefinition,
  ContentTypeId,
  ImageReference,
  managedImageUrl,
} from "@zupka/shared";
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
import { EntriesQuery } from "../../queries/EntriesQuery.ts";
import {
  ENTRY_PAGE_SIZE,
  EntryStateFilter,
  adminReadMessages,
  type AdminReadError,
} from "../../services/AdminApiService.ts";
import {
  Button,
  ChevronLeftIcon,
  ChevronRightIcon,
  FeedbackBanner,
  FileTextIcon,
  FolderIcon,
  PlusIcon,
  SelectControl,
  StatusBadge,
  type SelectOption,
  type StatusBadgeOptions,
} from "../../ui/index.ts";

const NARROW_CONTAINER = "@container (max-width: 55.999rem)" as const;

const MAX_ENTRY_OFFSET = 1_000_000;

const EntryHeadingRef = Html.ref("EntryListHeading", "h1");

const utcDates = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" });

const formatUtcDate = (iso: string): string => {
  const parsed = new Date(iso);

  return Number.isNaN(parsed.getTime()) ? iso : utcDates.format(parsed);
};

const isImageReference = Schema.is(ImageReference);

const STATE_OPTIONS: ReadonlyArray<SelectOption<EntryStateFilter>> = [
  { value: "all", label: "All states" },
  { value: "unpublished", label: "Unpublished" },
  { value: "published", label: "Published" },
  { value: "published-with-draft-changes", label: "Published with draft changes" },
];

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

const entriesErrorMessage = (error: Option.Option<AdminReadError>): string =>
  Option.match(error, {
    onNone: () => "Check your connection and try again. Your publication filter is still here.",
    onSome: (readError) =>
      readError.reason === "forbidden"
        ? adminReadMessages.forbidden
        : "Check your connection and try again. Your publication filter is still here.",
  });

const RetryEntriesCommand = Command.make(
  "entries/RetryEntries",
  {
    args: {
      typeId: ContentTypeId,
      search: Schema.String,
      state: EntryStateFilter,
      offset: Schema.Int,
    },
  },
  (args) => EntriesQuery.invalidate(args),
);

const styles = stylex.create({
  root: {
    display: "grid",
    gap: space["5"],
  },
  header: {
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
    flexGrow: 1,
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
  controls: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: space["3"],
  },
  tableFrame: {
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: colors.rule,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
    overflow: "hidden",
  },
  columnHeader: {
    display: {
      default: "grid",
      [NARROW_CONTAINER]: "none",
    },
    gridTemplateColumns:
      "minmax(0, 2.5fr) minmax(0, 1.15fr) minmax(0, 1.35fr) minmax(0, 0.85fr) minmax(0, 0.85fr)",
    columnGap: space["4"],
    alignItems: "center",
    paddingBlock: space["3"],
    paddingInline: space["4"],
    backgroundColor: colors.bgSubtle,
    borderBlockEndWidth: "1px",
    borderBlockEndStyle: "solid",
    borderBlockEndColor: colors.rule,
    fontFamily: fonts.ui,
    fontSize: fontSizes.xs,
    fontWeight: 500,
    letterSpacing: "0.02em",
    color: colors.fgSubtle,
  },
  list: {
    listStyle: "none",
    margin: 0,
    padding: 0,
  },
  row: {
    display: "grid",
    gridTemplateColumns: {
      default:
        "minmax(0, 2.5fr) minmax(0, 1.15fr) minmax(0, 1.35fr) minmax(0, 0.85fr) minmax(0, 0.85fr)",
      [NARROW_CONTAINER]: "minmax(0, 1fr)",
    },
    columnGap: space["4"],
    rowGap: {
      default: 0,
      [NARROW_CONTAINER]: space["2"],
    },
    alignItems: "center",
    paddingBlock: space["3"],
    paddingInline: space["4"],
    borderBlockEndWidth: "1px",
    borderBlockEndStyle: "solid",
    borderBlockEndColor: colors.rule,
    backgroundColor: {
      default: "transparent",
      "@media (hover: hover)": {
        default: "transparent",
        ":hover": colors.bgSubtle,
      },
    },
    transitionProperty: "background-color",
    transitionDuration: "100ms",
    transitionTimingFunction: "ease",
  },
  identity: {
    display: "flex",
    alignItems: "center",
    gap: space["3"],
    minInlineSize: 0,
  },
  thumbnail: {
    inlineSize: "2.5rem",
    blockSize: "2.5rem",
    objectFit: "cover",
    borderRadius: radii.md,
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: colors.rule,
    backgroundColor: colors.bgSubtle,
    flexShrink: 0,
  },
  placeholder: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    inlineSize: "2.5rem",
    blockSize: "2.5rem",
    borderRadius: radii.md,
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: colors.rule,
    backgroundColor: colors.bgSubtle,
    color: colors.fgSubtle,
    flexShrink: 0,
  },
  titleBlock: {
    display: "grid",
    gap: "0.15rem",
    minInlineSize: 0,
  },
  titleHeading: {
    margin: 0,
    fontFamily: fonts.ui,
    fontSize: fontSizes.sm,
    fontWeight: 500,
    lineHeight: lineHeights.snug,
    overflowWrap: "anywhere",
  },
  titleButton: {
    padding: 0,
    borderWidth: 0,
    backgroundColor: "transparent",
    color: {
      default: colors.fg,
      "@media (hover: hover)": {
        default: colors.fg,
        ":hover": colors.accent,
      },
    },
    fontFamily: "inherit",
    fontSize: "inherit",
    fontWeight: "inherit",
    lineHeight: "inherit",
    textAlign: "start",
    overflowWrap: "anywhere",
    cursor: "pointer",
    borderRadius: radii.sm,
    ":focus-visible": {
      outline: `2px solid ${colors.focusRing}`,
      outlineOffset: "2px",
    },
  },
  slug: {
    fontFamily: fonts.mono,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.normal,
    color: colors.fgMuted,
    overflowWrap: "anywhere",
  },
  tags: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: space["1"],
    minInlineSize: 0,
  },
  tagsEmpty: {
    display: {
      default: "flex",
      [NARROW_CONTAINER]: "none",
    },
    alignItems: "center",
    fontFamily: fonts.ui,
    fontSize: fontSizes.xs,
    color: colors.fgSubtle,
  },
  tagChip: {
    display: "inline-block",
    paddingBlock: "0.15rem",
    paddingInline: "0.45rem",
    borderRadius: radii.pill,
    backgroundColor: colors.bgSubtle,
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: colors.rule,
    fontFamily: fonts.ui,
    fontSize: fontSizes.xs,
    lineHeight: 1.3,
    color: colors.fgMuted,
    maxInlineSize: "100%",
    overflowWrap: "anywhere",
  },
  statusCell: {
    justifySelf: "start",
  },
  dateCell: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "baseline",
    gap: space["2"],
    fontFamily: fonts.ui,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.normal,
    color: colors.fgMuted,
    fontVariantNumeric: "tabular-nums",
  },
  dateLabel: {
    display: {
      default: "none",
      [NARROW_CONTAINER]: "inline",
    },
    color: colors.fgSubtle,
  },
  pagination: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: space["3"],
    paddingBlock: space["3"],
    paddingInline: space["4"],
    backgroundColor: colors.bgSubtle,
    fontFamily: fonts.ui,
    fontSize: fontSizes.xs,
  },
  paginationSummary: {
    margin: 0,
    marginInlineEnd: "auto",
    color: colors.fgMuted,
    fontVariantNumeric: "tabular-nums",
  },
  paginationActions: {
    display: "flex",
    alignItems: "center",
    gap: space["2"],
  },
  feedbackPanel: {
    display: "grid",
    gap: space["3"],
    paddingBlock: space["8"],
    paddingInline: space["6"],
  },
  feedbackHeading: {
    margin: 0,
    fontFamily: fonts.editorial,
    fontSize: fontSizes.lg,
    fontWeight: 500,
    lineHeight: lineHeights.snug,
    color: colors.fg,
  },
  feedbackBody: {
    margin: 0,
    maxInlineSize: measure.narrow,
    fontFamily: fonts.ui,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.normal,
    color: colors.fgMuted,
  },
  feedbackAction: {
    justifySelf: "start",
    paddingBlockStart: space["1"],
  },
});

export const EntryListProps = Schema.Struct({
  type: ContentTypeDefinition,
  focusHeadingOnMount: Schema.optional(Schema.Boolean),
});

export const EntryListModel = Schema.Struct({
  state: EntryStateFilter,
  offset: Schema.Int,
  filterOpen: Schema.Boolean,
});

export const EntryListMessage = UiSchema.TaggedEnum({
  CompletedFocus: {},
  RequestedOpenFilter: {},
  RequestedCloseFilter: {},
  PickedStateFilter: { state: EntryStateFilter },
  ClickedClearFilters: {},
  ClickedNewEntry: {},
  ClickedEntry: { entry: AdminEntry },
  ClickedPreviousPage: {},
  ClickedNextPage: {},
  ClickedReturnToFirstPage: {},
  ClickedRetry: {},
});

export const EntryListEvents = UiSchema.TaggedEnum({
  OpenedEntry: {
    type: ContentTypeDefinition,
    entry: Schema.NullOr(AdminEntry),
  },
});

/**
 * Editorial entry index for one configured content type.
 *
 * Displays the section heading, `@effect/ui-kit` `Select` publication-state filter,
 * `New entry` action, responsive entry rows (thumbnail, title, monospace `/slug`,
 * tags, `StatusBadge`, UTC dates), server-backed pagination, and explicit empty/error states.
 */
export const EntryList = Html.component({
  name: "EntryList",
  props: EntryListProps,
  model: EntryListModel,
  message: EntryListMessage,
  events: EntryListEvents,
  queries: {
    entries: {
      query: EntriesQuery,
      restore: false,
      args: ({ model, props }) => ({
        typeId: props.type.id,
        search: "",
        state: model.state,
        offset: model.offset,
      }),
    },
  },
}).make({
  init: ($) => {
    const initial = {
      state: "all" as const,
      offset: 0,
      filterOpen: false,
    };

    return $.props.focusHeadingOnMount === true
      ? $.set(initial).run(
          HtmlCommand.focus(EntryHeadingRef, () => EntryListMessage.CompletedFocus()),
        )
      : initial;
  },
  update: {
    CompletedFocus: ($) => $.model,
    RequestedOpenFilter: ($) => $.evolve({ filterOpen: true }),
    RequestedCloseFilter: ($) => $.evolve({ filterOpen: false }),
    PickedStateFilter: ($, { state }) => $.evolve({ state, offset: 0, filterOpen: false }),
    ClickedClearFilters: ($) => $.evolve({ state: "all", offset: 0, filterOpen: false }),
    ClickedNewEntry: ($) =>
      $.emit(EntryListEvents.OpenedEntry({ type: $.props.type, entry: null })),
    ClickedEntry: ($, { entry }) =>
      $.emit(EntryListEvents.OpenedEntry({ type: $.props.type, entry })),
    ClickedPreviousPage: ($) => $.evolve({ offset: Math.max(0, $.model.offset - ENTRY_PAGE_SIZE) }),
    ClickedNextPage: ($) => {
      const nextOffset = $.model.offset + ENTRY_PAGE_SIZE;

      if (nextOffset > MAX_ENTRY_OFFSET) {
        return $.model;
      }

      return $.evolve({ offset: nextOffset });
    },
    ClickedReturnToFirstPage: ($) => $.evolve({ offset: 0 }),
    ClickedRetry: ($) =>
      $.run(
        RetryEntriesCommand.make({
          typeId: $.props.type.id,
          search: "",
          state: $.model.state,
          offset: $.model.offset,
        }).pipe(Command.asNoop),
      ),
  },
  view: (h, model) => {
    const type = h.props.type;
    const entriesQuery = h.queries.entries;
    const isWaiting = AsyncResult.isWaiting(entriesQuery);
    const coverField = type.fields.find((field) => field.kind === "image");
    const tagsField = type.fields.find((field) => field.kind === "text-list");

    return h.div.pipe(sx(stylex.attrs(styles.root))).children(
      h.header.pipe(sx(stylex.attrs(styles.header))).children(
        h.div.pipe(sx(stylex.attrs(styles.headingGroup))).children(
          h.span
            .pipe(sx(stylex.attrs(styles.sectionIcon)))
            .children(
              type.id === "projects" ? FolderIcon(h, { size: 18 }) : FileTextIcon(h, { size: 18 }),
            ),
          h.h1
            .ref(EntryHeadingRef)
            .pipe(sx(stylex.attrs(styles.heading)))
            .attrs({ id: "content-heading", tabindex: "-1" })
            .children(type.label),
        ),
        h.div.pipe(sx(stylex.attrs(styles.controls))).children(
          SelectControl(h, {
            key: `state-filter-${type.id}`,
            ariaLabel: "Publication state",
            open: model.filterOpen,
            value: model.state,
            options: STATE_OPTIONS,
            onRequestOpen: EntryListMessage.RequestedOpenFilter(),
            onRequestClose: EntryListMessage.RequestedCloseFilter(),
            onPick: (state) => EntryListMessage.PickedStateFilter({ state }),
          }),
          Button(h, {
            variant: "primary",
            size: "md",
            onPress: EntryListMessage.ClickedNewEntry(),
          }).children(PlusIcon(h, { size: 16 }), "New entry"),
        ),
      ),
      h.section
        .pipe(sx(stylex.attrs(styles.tableFrame)))
        .attrs({
          "aria-label": "Entries",
          "aria-busy": isWaiting ? "true" : "false",
        })
        .children(
          AsyncResult.isInitial(entriesQuery)
            ? h.div.pipe(sx(stylex.attrs(styles.feedbackPanel))).children(
                h.p
                  .pipe(sx(stylex.attrs(styles.feedbackBody)))
                  .attr("role", "status")
                  .children("Loading entries…"),
              )
            : AsyncResult.isFailure(entriesQuery)
              ? h.div.pipe(sx(stylex.attrs(styles.feedbackPanel))).children(
                  h.h2
                    .pipe(sx(stylex.attrs(styles.feedbackHeading)))
                    .children("Unable to load entries"),
                  FeedbackBanner(h, {
                    tone: "danger",
                    role: "alert",
                    message: entriesErrorMessage(Cause.findErrorOption(entriesQuery.cause)),
                    retryLabel: "Try again",
                    onRetry: EntryListMessage.ClickedRetry(),
                  }),
                )
              : entriesQuery.value.items.length === 0
                ? h.div.pipe(sx(stylex.attrs(styles.feedbackPanel))).children(
                    h.h2
                      .pipe(sx(stylex.attrs(styles.feedbackHeading)))
                      .children(
                        model.offset > 0
                          ? "This page is empty"
                          : model.state !== "all"
                            ? "No matching entries"
                            : "No entries yet",
                      ),
                    h.p
                      .pipe(sx(stylex.attrs(styles.feedbackBody)))
                      .children(
                        model.offset > 0
                          ? "The list may have changed since your last request."
                          : model.state !== "all"
                            ? "Choose another publication state or show all entries."
                            : `There are no saved entries in ${type.label}.`,
                      ),
                    model.offset > 0
                      ? h.div.pipe(sx(stylex.attrs(styles.feedbackAction))).children(
                          Button(h, {
                            variant: "secondary",
                            size: "sm",
                            onPress: EntryListMessage.ClickedReturnToFirstPage(),
                          }).children("Return to first page"),
                        )
                      : model.state !== "all"
                        ? h.div.pipe(sx(stylex.attrs(styles.feedbackAction))).children(
                            Button(h, {
                              variant: "secondary",
                              size: "sm",
                              onPress: EntryListMessage.ClickedClearFilters(),
                            }).children("Show all entries"),
                          )
                        : undefined,
                  )
                : [
                    h.div
                      .pipe(sx(stylex.attrs(styles.columnHeader)))
                      .attr("aria-hidden", "true")
                      .children(
                        h.span("Title"),
                        h.span("Tags"),
                        h.span("Publication state"),
                        h.span("Published (UTC)"),
                        h.span("Updated (UTC)"),
                      ),
                    h.ul.pipe(sx(stylex.attrs(styles.list))).children(
                      entriesQuery.value.items.map((entry) => {
                        const rawCover =
                          coverField !== undefined ? entry.draft.fields[coverField.id] : undefined;

                        const cover = isImageReference(rawCover) ? rawCover : undefined;

                        const rawTags =
                          tagsField !== undefined ? entry.draft.fields[tagsField.id] : undefined;

                        const tags: ReadonlyArray<string> = Array.isArray(rawTags) ? rawTags : [];
                        const badge = statusBadgeFor(entry.state);

                        return h.li
                          .key(entry.id)
                          .pipe(sx(stylex.attrs(styles.row)))
                          .children(
                            h.div.pipe(sx(stylex.attrs(styles.identity))).children(
                              cover !== undefined
                                ? h.img.pipe(sx(stylex.attrs(styles.thumbnail))).attrs({
                                    src: managedImageUrl(cover.imageId),
                                    alt: "",
                                    loading: "lazy",
                                  })
                                : h.span
                                    .pipe(sx(stylex.attrs(styles.placeholder)))
                                    .children(FileTextIcon(h, { size: 18 })),
                              h.div.pipe(sx(stylex.attrs(styles.titleBlock))).children(
                                h.h2.pipe(sx(stylex.attrs(styles.titleHeading))).children(
                                  h.button
                                    .pipe(sx(stylex.attrs(styles.titleButton)))
                                    .attr("type", "button")
                                    .on("click", EntryListMessage.ClickedEntry({ entry }))
                                    .children(entry.draft.title),
                                ),
                                h.span
                                  .pipe(sx(stylex.attrs(styles.slug)))
                                  .children(`/${entry.draft.slug}`),
                              ),
                            ),
                            tags.length > 0
                              ? h.div.pipe(sx(stylex.attrs(styles.tags))).children(
                                  tags.slice(0, 2).map((tag, index) =>
                                    h.span
                                      .key(`${entry.id}-tag-${index}`)
                                      .pipe(sx(stylex.attrs(styles.tagChip)))
                                      .children(tag),
                                  ),
                                  tags.length > 2 &&
                                    h.span
                                      .pipe(sx(stylex.attrs(styles.tagChip)))
                                      .children(`+${tags.length - 2}`),
                                )
                              : h.div.pipe(sx(stylex.attrs(styles.tagsEmpty))).children("—"),
                            h.div
                              .pipe(sx(stylex.attrs(styles.statusCell)))
                              .children(StatusBadge(h, badge)),
                            h.span.pipe(sx(stylex.attrs(styles.dateCell))).children(
                              h.span
                                .pipe(sx(stylex.attrs(styles.dateLabel)))
                                .children("Published (UTC)"),
                              entry.published !== null
                                ? h.time
                                    .attrs({
                                      datetime: entry.published.publishedAt,
                                      title: entry.published.publishedAt,
                                    })
                                    .children(formatUtcDate(entry.published.publishedAt))
                                : "—",
                            ),
                            h.span.pipe(sx(stylex.attrs(styles.dateCell))).children(
                              h.span
                                .pipe(sx(stylex.attrs(styles.dateLabel)))
                                .children("Updated (UTC)"),
                              h.time
                                .attrs({
                                  datetime: entry.updatedAt,
                                  title: entry.updatedAt,
                                })
                                .children(formatUtcDate(entry.updatedAt)),
                            ),
                          );
                      }),
                    ),
                    h.nav
                      .pipe(sx(stylex.attrs(styles.pagination)))
                      .attr("aria-label", "Entry pages")
                      .children(
                        h.p
                          .pipe(sx(stylex.attrs(styles.paginationSummary)))
                          .attr("role", "status")
                          .children(
                            `${entriesQuery.value.offset + 1}–${entriesQuery.value.offset + entriesQuery.value.items.length} of ${entriesQuery.value.total} entries${isWaiting ? " · Refreshing…" : ""}`,
                          ),
                        h.div.pipe(sx(stylex.attrs(styles.paginationActions))).children(
                          Button(h, {
                            variant: "secondary",
                            size: "sm",
                            props: {
                              disabled: model.offset === 0 || isWaiting,
                              focusableWhenDisabled: true,
                            },
                            onPress: EntryListMessage.ClickedPreviousPage(),
                          }).children(ChevronLeftIcon(h, { size: 14 }), "Previous"),
                          Button(h, {
                            variant: "secondary",
                            size: "sm",
                            props: {
                              disabled:
                                model.offset + ENTRY_PAGE_SIZE >= entriesQuery.value.total ||
                                model.offset + ENTRY_PAGE_SIZE > MAX_ENTRY_OFFSET ||
                                isWaiting,
                              focusableWhenDisabled: true,
                            },
                            onPress: EntryListMessage.ClickedNextPage(),
                          }).children("Next", ChevronRightIcon(h, { size: 14 })),
                        ),
                      ),
                  ],
        ),
    );
  },
});
