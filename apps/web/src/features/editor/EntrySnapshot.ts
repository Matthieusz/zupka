import * as stylex from "@stylexjs/stylex";
import { UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { AdminEntry } from "@zupka/contracts";
import { ContentTypeDefinition, ImageReference, managedImageUrl } from "@zupka/shared";
import { Schema } from "effect";
import { sx } from "../../design/sx.ts";
import { colors, fonts, fontSizes, lineHeights, radii, space } from "../../design/tokens.stylex.ts";
import { Disclosure } from "../../ui/index.ts";
import { MarkdownPreview } from "./MarkdownPreview.ts";

const styles = stylex.create({
  snapshot: {
    display: "grid",
    gap: space["6"],
    overflowWrap: "anywhere",
  },
  field: {
    display: "grid",
    gap: space["2"],
  },
  fieldHeader: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: space["2"],
    margin: 0,
    fontFamily: fonts.ui,
    fontSize: fontSizes.xs,
    fontWeight: 500,
    color: colors.fgMuted,
  },
  changedBadge: {
    display: "inline-flex",
    alignItems: "center",
    paddingBlock: "0.125rem",
    paddingInline: "0.45rem",
    borderRadius: radii.sm,
    backgroundColor: colors.changedSubtle,
    color: colors.changed,
    fontFamily: fonts.ui,
    fontSize: "0.6875rem",
    fontWeight: 600,
    lineHeight: 1.2,
  },
  title: {
    margin: 0,
    fontFamily: fonts.editorial,
    fontSize: fontSizes.xl,
    fontWeight: 600,
    lineHeight: lineHeights.tight,
    letterSpacing: "-0.02em",
    color: colors.fg,
  },
  slug: {
    margin: 0,
    fontFamily: fonts.mono,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.normal,
    color: colors.fg,
    whiteSpace: "pre-wrap",
  },
  plain: {
    margin: 0,
    fontFamily: fonts.ui,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.normal,
    color: colors.fg,
    whiteSpace: "pre-wrap",
  },
  absent: {
    margin: 0,
    fontFamily: fonts.ui,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.normal,
    color: colors.fgMuted,
    fontStyle: "italic",
  },
  image: {
    maxInlineSize: "100%",
    maxBlockSize: "18rem",
    objectFit: "contain",
    justifySelf: "start",
    borderRadius: radii.md,
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: colors.rule,
    backgroundColor: colors.bgSubtle,
  },
  list: {
    margin: 0,
    paddingInlineStart: space["5"],
    listStyleType: "disc",
    display: "grid",
    gap: space["1"],
    fontFamily: fonts.ui,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.normal,
    color: colors.fg,
  },
  listItem: {
    whiteSpace: "pre-wrap",
  },
  jsonSection: {
    paddingBlockStart: space["4"],
    borderBlockStartWidth: "1px",
    borderBlockStartStyle: "solid",
    borderBlockStartColor: colors.rule,
  },
  jsonPre: {
    margin: 0,
    fontFamily: fonts.mono,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.normal,
    color: colors.fg,
    whiteSpace: "pre-wrap",
    overflowWrap: "anywhere",
  },
});

const StringListSchema = Schema.Array(Schema.String);

export const EntrySnapshotProps = Schema.Struct({
  content: AdminEntry.fields.draft,
  type: ContentTypeDefinition,
  changed: Schema.optional(Schema.Array(Schema.String)),
});

export const EntrySnapshotModel = Schema.Struct({
  jsonOpen: Schema.Boolean,
});

export const EntrySnapshotMessage = UiSchema.TaggedEnum({
  ToggledJson: { open: Schema.Boolean },
});

/**
 * Readable configured-field comparison view for saved draft, published, and latest server snapshots.
 *
 * Highlights differing fields with `Changed` badges, renders Markdown through `MarkdownPreview`,
 * shows managed images with explicit alt text, preserves truthful absence states (`Not included`,
 * `Empty`, `Empty list`), and exposes raw snapshot JSON via `@effect/ui-kit` `Collapsible`.
 */
export const EntrySnapshot = Html.component({
  name: "EntrySnapshot",
  props: EntrySnapshotProps,
  model: EntrySnapshotModel,
  message: EntrySnapshotMessage,
}).make({
  init: () => ({ jsonOpen: false }),
  update: {
    ToggledJson: ($, { open }) => $.evolve({ jsonOpen: open }),
  },
  view: (h, model) => {
    const content = h.props.content;
    const type = h.props.type;
    const changed = h.props.changed ?? [];
    const titleChanged = changed.includes("title");
    const slugChanged = changed.includes("slug");

    return h.div.pipe(sx(stylex.attrs(styles.snapshot))).children(
      h.div
        .pipe(sx(stylex.attrs(styles.field)))
        .attr("data-changed", titleChanged ? "true" : "false")
        .children(
          h.p
            .pipe(sx(stylex.attrs(styles.fieldHeader)))
            .children(
              "Title",
              titleChanged &&
                h.span.pipe(sx(stylex.attrs(styles.changedBadge))).children("Changed"),
            ),
          h.h3.pipe(sx(stylex.attrs(styles.title))).children(content.title),
        ),
      h.div
        .pipe(sx(stylex.attrs(styles.field)))
        .attr("data-changed", slugChanged ? "true" : "false")
        .children(
          h.p
            .pipe(sx(stylex.attrs(styles.fieldHeader)))
            .children(
              "Slug",
              slugChanged && h.span.pipe(sx(stylex.attrs(styles.changedBadge))).children("Changed"),
            ),
          h.p.pipe(sx(stylex.attrs(styles.slug))).children(`/${content.slug}`),
        ),
      type.fields.map((field) => {
        const value = content.fields[field.id];
        const isChanged = changed.includes(field.id);

        return h.div
          .key(field.id)
          .pipe(sx(stylex.attrs(styles.field)))
          .attr("data-changed", isChanged ? "true" : "false")
          .children(
            h.p
              .pipe(sx(stylex.attrs(styles.fieldHeader)))
              .children(
                field.label,
                isChanged && h.span.pipe(sx(stylex.attrs(styles.changedBadge))).children("Changed"),
              ),
            value === undefined
              ? h.p.pipe(sx(stylex.attrs(styles.absent))).children("Not included")
              : field.kind === "markdown" && Schema.is(Schema.String)(value)
                ? value.length > 0
                  ? MarkdownPreview(h, { key: `md-${field.id}`, props: { source: value } })
                  : h.p.pipe(sx(stylex.attrs(styles.absent))).children("Empty")
                : Schema.is(ImageReference)(value)
                  ? [
                      h.img.pipe(sx(stylex.attrs(styles.image))).attrs({
                        src: managedImageUrl(value.imageId),
                        alt: value.alt,
                      }),
                      h.p
                        .pipe(sx(stylex.attrs(styles.plain)))
                        .children(`Alt text: ${value.alt || "Empty"}`),
                    ]
                  : Schema.is(StringListSchema)(value)
                    ? value.length > 0
                      ? h.ul.pipe(sx(stylex.attrs(styles.list))).children(
                          value.map((item, index) =>
                            h.li
                              .key(`${field.id}-${index}`)
                              .pipe(sx(stylex.attrs(styles.listItem)))
                              .children(item || "(empty item)"),
                          ),
                        )
                      : h.p.pipe(sx(stylex.attrs(styles.absent))).children("Empty list")
                    : h.p
                        .pipe(sx(stylex.attrs(styles.plain)))
                        .children(
                          Schema.is(Schema.Boolean)(value)
                            ? value
                              ? "True"
                              : "False"
                            : value === ""
                              ? "(empty)"
                              : String(value),
                        ),
          );
      }),
      h.div.pipe(sx(stylex.attrs(styles.jsonSection))).children(
        Disclosure(h, {
          key: "snapshot-json",
          open: model.jsonOpen,
          label: "View JSON",
          onToggle: (open) => EntrySnapshotMessage.ToggledJson({ open }),
          children: h.pre
            .pipe(sx(stylex.attrs(styles.jsonPre)))
            .children(JSON.stringify(content, null, 2)),
        }),
      ),
    );
  },
});
