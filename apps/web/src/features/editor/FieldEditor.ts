import * as stylex from "@stylexjs/stylex";
import { Html } from "@effect/ui/html";
import { Field, Fieldset, Input, Tabs, Toolbar } from "@effect/ui-kit";
import { ImageId, managedImageUrl, type FieldDefinition } from "@zupka/shared";
import { Result, Schema } from "effect";
import { sx } from "../../design/sx.ts";
import {
  colors,
  controls,
  fonts,
  fontSizes,
  lineHeights,
  radii,
  space,
} from "../../design/tokens.stylex.ts";
import type { FieldInput } from "../../lib/editor-model.ts";
import {
  Button,
  CloseIcon,
  CodeIcon,
  EyeIcon,
  ImagePlusIcon,
  PlusIcon,
  SelectControl,
} from "../../ui/index.ts";
import { MarkdownPreview } from "./MarkdownPreview.ts";

const NARROW_MARKDOWN = "@container (max-width: 37.999rem)" as const;

const COARSE_POINTER = "@media (pointer: coarse)" as const;

/** Typed refs shared between `FieldEditor` and `EntryEditor` for focus & caret restoration. */
export const FieldAddButtonRef = Html.ref("EditorFieldAdd", "button");

export const FieldMarkdownRef = Html.ref("EditorFieldMarkdown", "textarea");

export const FieldTextRef = Html.ref("EditorFieldText", "textarea");

export const FieldInputRef = Html.ref("EditorFieldInput", "input");

export const FieldButtonRef = Html.ref("EditorFieldButton", "button");

export const FieldMarkdownImageTriggerRef = Html.ref("EditorFieldMarkdownImage", "button");

export type MarkdownCompactPane = "write" | "preview";

export interface FieldEditorOptions<Msg> {
  readonly field: FieldDefinition;
  readonly input: FieldInput;
  readonly error: string | undefined;
  readonly creationDefault: boolean;
  readonly disabled: boolean;
  readonly previewOpen: boolean;
  readonly compactPane: MarkdownCompactPane;
  readonly selectOpen: boolean;
  readonly onEnable: NoInfer<Msg>;
  readonly onOmit: NoInfer<Msg>;
  readonly onUpdateText: (value: string) => NoInfer<Msg>;
  readonly onUpdateMarkdown: (value: string) => NoInfer<Msg>;
  readonly onFocusMarkdown?: NoInfer<Msg> | undefined;
  readonly onUpdateAlt: (value: string) => NoInfer<Msg>;
  readonly onAddListItem: NoInfer<Msg>;
  readonly onUpdateListItem: (index: number, value: string) => NoInfer<Msg>;
  readonly onRemoveListItem: (index: number) => NoInfer<Msg>;
  readonly onTogglePreview: NoInfer<Msg>;
  readonly onSelectCompactPane: (pane: MarkdownCompactPane) => NoInfer<Msg>;
  readonly onRequestChooseImage: NoInfer<Msg>;
  readonly onSelectOpenChange: (open: boolean) => NoInfer<Msg>;
  readonly onSelectPick: (value: string) => NoInfer<Msg>;
}

const previewImageSrc = (rawId: string): string => {
  const parsed = Schema.decodeResult(ImageId)(rawId);

  return Result.isSuccess(parsed)
    ? managedImageUrl(parsed.success)
    : `/api/images/${encodeURIComponent(rawId)}`;
};

const styles = stylex.create({
  fieldset: {
    display: "grid",
    gap: space["3"],
    borderWidth: 0,
    borderBlockStartWidth: "1px",
    borderBlockStartStyle: "solid",
    borderBlockStartColor: colors.rule,
    paddingBlockStart: space["5"],
    paddingBlockEnd: 0,
    paddingInline: 0,
    margin: 0,
  },
  markdownFieldset: {
    containerType: "inline-size",
    borderBlockStartWidth: 0,
    paddingBlockStart: 0,
    gap: space["2"],
    flexGrow: 1,
  },
  headingRow: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space["3"],
    minBlockSize: controls.heightSm,
  },
  markdownHeadingRow: {
    justifyContent: "flex-start",
  },
  labelGroup: {
    display: "grid",
    gap: "0.15rem",
    minInlineSize: 0,
  },
  fieldLabel: {
    fontFamily: fonts.ui,
    fontSize: fontSizes.sm,
    fontWeight: 500,
    color: colors.fg,
  },
  markdownFieldLabel: {
    color: colors.fgMuted,
    fontSize: fontSizes.xs,
    textTransform: "uppercase",
    letterSpacing: "0.04em",
  },
  requiredNote: {
    fontFamily: fonts.ui,
    fontSize: fontSizes.xs,
    fontWeight: 400,
    color: colors.fgMuted,
  },
  hint: {
    margin: 0,
    fontFamily: fonts.ui,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.normal,
    color: colors.fgMuted,
  },
  addButton: {
    display: "inline-flex",
    alignItems: "center",
    gap: space["1"],
    minBlockSize: controls.heightSm,
    paddingInline: space["2"],
    borderRadius: radii.sm,
    fontFamily: fonts.ui,
    fontSize: fontSizes.xs,
    fontWeight: 500,
    color: colors.accent,
    backgroundColor: {
      default: "transparent",
      "@media (hover: hover)": {
        default: "transparent",
        ":hover": colors.accentSubtle,
      },
    },
    cursor: "pointer",
    ":focus-visible": {
      outline: `2px solid ${colors.focusRing}`,
      outlineOffset: "2px",
    },
  },
  omitButton: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    minBlockSize: controls.heightSm,
    minInlineSize: {
      default: controls.heightSm,
      [COARSE_POINTER]: controls.minTouchTarget,
    },
    paddingInline: space["2"],
    borderRadius: radii.sm,
    color: {
      default: colors.fgMuted,
      "@media (hover: hover)": {
        default: colors.fgMuted,
        ":hover": colors.fg,
      },
    },
    backgroundColor: {
      default: "transparent",
      "@media (hover: hover)": {
        default: "transparent",
        ":hover": colors.bgSubtle,
      },
    },
    cursor: "pointer",
    ":focus-visible": {
      outline: `2px solid ${colors.focusRing}`,
      outlineOffset: "2px",
    },
  },
  markdownOmit: {
    marginInlineStart: "auto",
  },
  valueStack: {
    display: "grid",
    gap: space["3"],
    alignContent: "start",
  },
  markdownValueStack: {
    gap: space["4"],
  },
  input: {
    inlineSize: "100%",
    minBlockSize: controls.heightMd,
    paddingBlock: space["2"],
    paddingInline: space["3"],
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: colors.ruleStrong,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    color: colors.fg,
    fontFamily: fonts.ui,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.normal,
    ":focus-visible": {
      outline: `2px solid ${colors.focusRing}`,
      outlineOffset: "2px",
      borderColor: colors.accent,
    },
  },
  inputInvalid: {
    borderColor: colors.danger,
  },
  textarea: {
    inlineSize: "100%",
    minBlockSize: "5.25rem",
    maxBlockSize: "24rem",
    paddingBlock: space["2"],
    paddingInline: space["3"],
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: colors.ruleStrong,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    color: colors.fg,
    fontFamily: fonts.ui,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.normal,
    resize: "vertical",
    ":focus-visible": {
      outline: `2px solid ${colors.focusRing}`,
      outlineOffset: "2px",
      borderColor: colors.accent,
    },
  },
  listItem: {
    display: "flex",
    alignItems: "flex-start",
    gap: space["1"],
  },
  listItemLabel: {
    flexGrow: 1,
    display: "grid",
  },
  listTextarea: {
    inlineSize: "100%",
    minBlockSize: controls.heightMd,
    maxBlockSize: "14rem",
    paddingBlock: space["2"],
    paddingInline: space["3"],
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: colors.ruleStrong,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    color: colors.fg,
    fontFamily: fonts.ui,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.normal,
    resize: "vertical",
    ":focus-visible": {
      outline: `2px solid ${colors.focusRing}`,
      outlineOffset: "2px",
      borderColor: colors.accent,
    },
  },
  dashedButton: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: space["2"],
    inlineSize: "100%",
    minBlockSize: controls.heightLg,
    paddingBlock: space["2"],
    paddingInline: space["3"],
    borderWidth: "1px",
    borderStyle: "dashed",
    borderColor: {
      default: colors.ruleStrong,
      "@media (hover: hover)": {
        default: colors.ruleStrong,
        ":hover": colors.accent,
      },
    },
    borderRadius: radii.md,
    backgroundColor: {
      default: "transparent",
      "@media (hover: hover)": {
        default: "transparent",
        ":hover": colors.accentSubtle,
      },
    },
    color: colors.fg,
    fontFamily: fonts.ui,
    fontSize: fontSizes.sm,
    fontWeight: 500,
    cursor: "pointer",
    ":focus-visible": {
      outline: `2px solid ${colors.focusRing}`,
      outlineOffset: "2px",
    },
  },
  imagePreview: {
    inlineSize: "100%",
    blockSize: "auto",
    aspectRatio: "16 / 10",
    objectFit: "contain",
    borderRadius: radii.md,
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: colors.rule,
    backgroundColor: colors.bgSubtle,
  },
  subField: {
    display: "grid",
    gap: space["1"],
  },
  subLabel: {
    fontFamily: fonts.ui,
    fontSize: fontSizes.xs,
    fontWeight: 500,
    color: colors.fgMuted,
  },
  markdownToolbar: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: space["2"],
    paddingBlock: space["2"],
    borderBlockStartWidth: "1px",
    borderBlockStartStyle: "solid",
    borderBlockStartColor: colors.rule,
    borderBlockEndWidth: "1px",
    borderBlockEndStyle: "solid",
    borderBlockEndColor: colors.rule,
  },
  toolbarHeading: {
    display: "inline-flex",
    alignItems: "center",
    gap: space["1"],
    marginInlineEnd: "auto",
    fontFamily: fonts.ui,
    fontSize: fontSizes.xs,
    fontWeight: 500,
    color: colors.fgMuted,
  },
  toolbarButton: {
    display: "inline-flex",
    alignItems: "center",
    gap: space["1"],
    minBlockSize: controls.heightSm,
    paddingInline: space["2"],
    borderRadius: radii.sm,
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "transparent",
    backgroundColor: {
      default: "transparent",
      "@media (hover: hover)": {
        default: "transparent",
        ":hover": colors.bgSubtle,
      },
    },
    color: {
      default: colors.fgMuted,
      "@media (hover: hover)": {
        default: colors.fgMuted,
        ":hover": colors.fg,
      },
    },
    fontFamily: fonts.ui,
    fontSize: fontSizes.xs,
    fontWeight: 500,
    cursor: "pointer",
    ":focus-visible": {
      outline: `2px solid ${colors.focusRing}`,
      outlineOffset: "2px",
    },
  },
  toolbarButtonActive: {
    backgroundColor: colors.selection,
    color: colors.accent,
  },
  toolbarButtonDisabled: {
    opacity: 0.45,
    cursor: "not-allowed",
  },
  compactTabs: {
    display: {
      default: "none",
      [NARROW_MARKDOWN]: "flex",
    },
    gap: space["1"],
  },
  compactTab: {
    flexGrow: 1,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: space["2"],
    minBlockSize: controls.heightLg,
    paddingInline: space["3"],
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: colors.rule,
    borderRadius: radii.md,
    backgroundColor: "transparent",
    color: colors.fgMuted,
    fontFamily: fonts.ui,
    fontSize: fontSizes.sm,
    fontWeight: 500,
    cursor: "pointer",
    ":focus-visible": {
      outline: `2px solid ${colors.focusRing}`,
      outlineOffset: "2px",
    },
  },
  compactTabActive: {
    backgroundColor: colors.selection,
    borderColor: colors.accent,
    color: colors.accent,
  },
  markdownPanes: {
    display: "grid",
    alignItems: "start",
    gridTemplateColumns: "minmax(0, 1fr)",
  },
  markdownPanesSplit: {
    gridTemplateColumns: {
      default: "minmax(0, 1fr) minmax(0, 1fr)",
      [NARROW_MARKDOWN]: "minmax(0, 1fr)",
    },
    gap: space["6"],
  },
  markdownTextarea: {
    inlineSize: "100%",
    minBlockSize: "24rem",
    paddingBlock: space["2"],
    paddingInline: 0,
    borderWidth: 0,
    backgroundColor: "transparent",
    color: colors.fg,
    fontFamily: fonts.mono,
    fontSize: {
      default: fontSizes.base,
      [COARSE_POINTER]: "1rem",
    },
    lineHeight: "1.85",
    tabSize: 2,
    resize: "vertical",
    ":focus-visible": {
      outline: `2px solid ${colors.focusRing}`,
      outlineOffset: "4px",
      borderRadius: radii.sm,
    },
  },
  markdownTextareaSplit: {
    blockSize: "clamp(22rem, 55svh, 44rem)",
    minBlockSize: 0,
    overflowY: "auto",
    overscrollBehavior: "contain",
    resize: "none",
    paddingInlineEnd: space["2"],
  },
  hiddenInCompact: {
    display: {
      default: "block",
      [NARROW_MARKDOWN]: "none",
    },
  },
  previewPanel: {
    blockSize: "clamp(22rem, 55svh, 44rem)",
    minBlockSize: 0,
    overflowY: "auto",
    overscrollBehavior: "contain",
    borderInlineStartWidth: {
      default: "1px",
      [NARROW_MARKDOWN]: 0,
    },
    borderInlineStartStyle: "solid",
    borderInlineStartColor: colors.rule,
    paddingInlineStart: {
      default: space["6"],
      [NARROW_MARKDOWN]: 0,
    },
    overflowWrap: "anywhere",
    ":focus-visible": {
      outline: `2px solid ${colors.focusRing}`,
      outlineOffset: "2px",
      borderRadius: radii.sm,
    },
  },
  previewLabel: {
    display: "flex",
    alignItems: "center",
    gap: space["2"],
    marginBlockStart: 0,
    marginBlockEnd: space["4"],
    fontFamily: fonts.ui,
    fontSize: fontSizes.xs,
    fontWeight: 500,
    color: colors.fgMuted,
  },
  errorText: {
    margin: 0,
    fontFamily: fonts.ui,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.snug,
    color: colors.danger,
  },
});

const BOOLEAN_OPTIONS = [
  { value: "false", label: "False" },
  { value: "true", label: "True" },
] as const;

/**
 * Renders one schema-configured entry field (all 9 Zupka field kinds) using `@effect/ui-kit`
 * `Fieldset`, `Field`, `Input`, `Select`, `Toolbar`, and `Tabs`.
 *
 * Preserves omitted-field semantics (`Add`/`Omit` retaining local input until save, `creationDefault`
 * lock until first save, Markdown immediately writable and auto-enabled on input or image insert),
 * side-by-side Markdown preview + narrow Write/Preview tabs, and inline `role="alert"` diagnostics.
 */
export const FieldEditor = <Msg>(h: Html.H<Msg>, options: FieldEditorOptions<Msg>) => {
  const { field, input, error, creationDefault, disabled, previewOpen, compactPane, selectOpen } =
    options;

  const isMarkdown = field.kind === "markdown";
  const errorId = `error-${field.id}`;
  const omittedId = `omitted-${field.id}`;
  const controlId = `field-${field.id}`;
  const addId = `add-field-${field.id}`;
  const invalid = error !== undefined;

  const renderControl = () => {
    switch (field.kind) {
      case "text-list":
        return [
          ...input.items.map((item, index) =>
            h.div
              .key(`${field.id}-item-${index}`)
              .pipe(sx(stylex.attrs(styles.listItem)))
              .children(
                h.label.pipe(sx(stylex.attrs(styles.listItemLabel))).children(
                  h.span.class("sr-only").children(`${field.label} item ${index + 1}`),
                  h.textarea
                    .pipe(sx(stylex.attrs(styles.listTextarea, invalid && styles.inputInvalid)))
                    .attrs({ rows: "1" })
                    .value(item)
                    .disabled(disabled)
                    .on("input", ({ value }) => options.onUpdateListItem(index, value)),
                ),
                h.button
                  .pipe(sx(stylex.attrs(styles.omitButton)))
                  .attrs({
                    type: "button",
                    "aria-label": `Remove ${field.label} item ${index + 1}`,
                  })
                  .disabled(disabled)
                  .on("click", options.onRemoveListItem(index))
                  .children(CloseIcon(h, { size: 14 })),
              ),
          ),
          h.button
            .ref(FieldButtonRef.at(field.id))
            .pipe(sx(stylex.attrs(styles.dashedButton)))
            .attrs({
              id: controlId,
              type: "button",
              "aria-describedby": invalid ? errorId : undefined,
            })
            .disabled(disabled)
            .on("click", options.onAddListItem)
            .children(PlusIcon(h, { size: 15 }), `Add ${field.label} item`),
          input.items.length > 0 &&
            h.p
              .pipe(sx(stylex.attrs(styles.hint)))
              .children("Empty items and line breaks within items are preserved."),
        ];

      case "markdown": {
        const previewDisabled = !input.enabled || disabled;

        return [
          Toolbar(h, {
            key: `toolbar-${field.id}`,
            props: {
              disabled,
              items: [
                { value: "preview", disabled: previewDisabled, focusableWhenDisabled: true },
                { value: "image", disabled, focusableWhenDisabled: true },
              ],
            },
            view: (toolbar) =>
              toolbar
                .root(
                  h.div
                    .pipe(sx(stylex.attrs(styles.markdownToolbar)))
                    .attr("aria-label", `${field.label} formatting and tools`),
                )
                .children(
                  h.span
                    .pipe(sx(stylex.attrs(styles.toolbarHeading)))
                    .children(CodeIcon(h, { size: 14 }), "Markdown"),
                  Button(h, {
                    element: toolbar.button({
                      element: h.button.key("preview"),
                      value: "preview",
                    }),
                    variant: "ghost",
                    size: "sm",
                    props: { disabled: previewDisabled, focusableWhenDisabled: true },
                    onPress: options.onTogglePreview,
                  })
                    .pipe(
                      sx(
                        stylex.attrs(
                          styles.toolbarButton,
                          previewOpen && styles.toolbarButtonActive,
                          previewDisabled && styles.toolbarButtonDisabled,
                        ),
                      ),
                    )
                    .attrs({
                      "aria-pressed": previewOpen ? "true" : "false",
                      "data-editor-shortcut": "preview",
                      "aria-keyshortcuts": "Control+Shift+p Meta+Shift+p",
                      title: "Toggle Markdown preview (Ctrl/Cmd+Shift+P)",
                    })
                    .children(
                      EyeIcon(h, { size: 14 }),
                      previewOpen ? "Hide preview" : "Preview Markdown",
                    ),
                  Button(h, {
                    element: toolbar.button({
                      element: h.button.key("image").ref(FieldMarkdownImageTriggerRef.at(field.id)),
                      value: "image",
                    }),
                    variant: "ghost",
                    size: "sm",
                    props: { disabled, focusableWhenDisabled: true },
                    onPress: options.onRequestChooseImage,
                  })
                    .pipe(
                      sx(
                        stylex.attrs(
                          styles.toolbarButton,
                          disabled && styles.toolbarButtonDisabled,
                        ),
                      ),
                    )
                    .attrs({
                      "data-editor-shortcut": "image",
                      "aria-keyshortcuts": "Control+Shift+i Meta+Shift+i",
                      title: "Insert managed image (Ctrl/Cmd+Shift+I)",
                    })
                    .children(ImagePlusIcon(h, { size: 14 }), "Insert managed image"),
                ),
          }),
          previewOpen &&
            Tabs(h, {
              key: `compact-tabs-${field.id}`,
              props: {
                value: compactPane,
                tabs: [{ value: "write" }, { value: "preview" }],
              },
              onEmit: {
                Selected: ({ value }) =>
                  value === "write" || value === "preview"
                    ? options.onSelectCompactPane(value)
                    : undefined,
              },
              view: (tabs) =>
                tabs.root(h.div).children(
                  tabs
                    .list(
                      h.div
                        .pipe(sx(stylex.attrs(styles.compactTabs)))
                        .attr("aria-label", `${field.label} view`),
                    )
                    .children(
                      tabs
                        .tab({
                          element: h.button.pipe(
                            sx(
                              stylex.attrs(
                                styles.compactTab,
                                compactPane === "write" && styles.compactTabActive,
                              ),
                            ),
                          ),
                          value: "write",
                        })
                        .children(CodeIcon(h, { size: 14 }), "Write"),
                      tabs
                        .tab({
                          element: h.button.pipe(
                            sx(
                              stylex.attrs(
                                styles.compactTab,
                                compactPane === "preview" && styles.compactTabActive,
                              ),
                            ),
                          ),
                          value: "preview",
                        })
                        .children(EyeIcon(h, { size: 14 }), "Preview"),
                    ),
                ),
            }),
          h.div
            .pipe(sx(stylex.attrs(styles.markdownPanes, previewOpen && styles.markdownPanesSplit)))
            .children(
              h.label.class("sr-only").attr("for", controlId).children(field.label),
              h.textarea
                .ref(FieldMarkdownRef.at(field.id))
                .pipe(
                  sx(
                    stylex.attrs(
                      styles.markdownTextarea,
                      previewOpen && styles.markdownTextareaSplit,
                      previewOpen && compactPane === "preview" && styles.hiddenInCompact,
                    ),
                  ),
                )
                .attrs({
                  id: controlId,
                  placeholder: "Start writing in Markdown…",
                  rows: "14",
                  "aria-invalid": invalid ? "true" : "false",
                  "aria-describedby": invalid ? errorId : !input.enabled ? omittedId : undefined,
                })
                .disabled(disabled)
                .value(input.enabled ? input.text : "")
                .on("input", ({ value }) => options.onUpdateMarkdown(value))
                .on("focus", () => options.onFocusMarkdown),
              previewOpen &&
                h.section
                  .pipe(
                    sx(
                      stylex.attrs(
                        styles.previewPanel,
                        compactPane === "write" && styles.hiddenInCompact,
                      ),
                    ),
                  )
                  .attrs({
                    "aria-label": `${field.label} preview`,
                    tabindex: "0",
                  })
                  .children(
                    h.p
                      .pipe(sx(stylex.attrs(styles.previewLabel)))
                      .children(EyeIcon(h, { size: 14 }), "Live preview"),
                    input.text.length > 0
                      ? MarkdownPreview(h, {
                          key: `live-md-${field.id}`,
                          props: { source: input.text },
                        })
                      : h.p
                          .pipe(sx(stylex.attrs(styles.hint)))
                          .children("Your Markdown preview will appear here as you write."),
                  ),
            ),
          !input.enabled &&
            h.p
              .attr("id", omittedId)
              .pipe(sx(stylex.attrs(styles.hint)))
              .children(
                `Not included in this draft. Start typing to add ${field.label.toLowerCase()}.`,
              ),
          previewOpen &&
            h.p
              .pipe(sx(stylex.attrs(styles.hint)))
              .children(
                "Raw HTML is shown as text. Only managed images load in this preview. Your site controls the final styling.",
              ),
        ];
      }

      case "text":
        return Field(h, {
          key: `field-wrap-${field.id}`,
          props: {
            id: controlId,
            disabled,
            invalid: invalid ? true : undefined,
            filled: input.text.length > 0,
          },
          view: (kitField) =>
            kitField.root(h.div).children(
              kitField.label(h.label.class("sr-only")).children(field.label),
              kitField
                .control(
                  h.textarea
                    .ref(FieldTextRef.at(field.id))
                    .pipe(sx(stylex.attrs(styles.textarea, invalid && styles.inputInvalid))),
                )
                .attrs({
                  rows: "3",
                  "aria-describedby": invalid ? errorId : undefined,
                })
                .value(input.text)
                .on("input", ({ value }) => options.onUpdateText(value)),
            ),
        });

      case "select":
        return SelectControl(h, {
          key: `select-${field.id}`,
          id: controlId,
          ariaLabel: field.label,
          placeholder: "Choose…",
          open: selectOpen,
          value: input.text.length > 0 ? input.text : null,
          options: field.choices.map((choice) => ({ value: choice, label: choice })),
          disabled,
          invalid,
          ariaDescribedBy: invalid ? errorId : undefined,
          fullWidth: true,
          triggerRef: FieldButtonRef.at(field.id),
          onRequestOpen: options.onSelectOpenChange(true),
          onRequestClose: options.onSelectOpenChange(false),
          onPick: options.onSelectPick,
        });

      case "boolean":
        return SelectControl(h, {
          key: `boolean-${field.id}`,
          id: controlId,
          ariaLabel: field.label,
          open: selectOpen,
          value: input.text === "true" ? "true" : "false",
          options: BOOLEAN_OPTIONS,
          disabled,
          invalid,
          ariaDescribedBy: invalid ? errorId : undefined,
          fullWidth: true,
          triggerRef: FieldButtonRef.at(field.id),
          onRequestOpen: options.onSelectOpenChange(true),
          onRequestClose: options.onSelectOpenChange(false),
          onPick: options.onSelectPick,
        });

      case "image":
        return [
          input.text.length > 0 &&
            h.img.pipe(sx(stylex.attrs(styles.imagePreview))).attrs({
              src: previewImageSrc(input.text),
              alt: input.alt,
            }),
          h.button
            .ref(FieldButtonRef.at(field.id))
            .pipe(sx(stylex.attrs(styles.dashedButton)))
            .attrs({
              id: controlId,
              type: "button",
              "aria-describedby": invalid ? errorId : undefined,
            })
            .disabled(disabled)
            .on("click", options.onRequestChooseImage)
            .children(
              ImagePlusIcon(h, { size: 15 }),
              input.text.length > 0 ? "Replace image" : `Choose ${field.label}`,
            ),
          Field(h, {
            key: `image-alt-${field.id}`,
            props: {
              id: `field-alt-${field.id}`,
              disabled,
              filled: input.alt.length > 0,
            },
            view: (altField) =>
              altField.root(h.div.pipe(sx(stylex.attrs(styles.subField)))).children(
                altField
                  .label(h.label.pipe(sx(stylex.attrs(styles.subLabel))))
                  .children("Alt text"),
                Input(h, {
                  element: altField.control(h.input.pipe(sx(stylex.attrs(styles.input)))),
                  props: { value: input.alt, disabled },
                  onUpdate: ({ value }) => options.onUpdateAlt(value),
                }),
              ),
          }),
        ];

      case "number":
      case "datetime":
      case "url":
        return Field(h, {
          key: `field-wrap-${field.id}`,
          props: {
            id: controlId,
            disabled,
            invalid: invalid ? true : undefined,
            described: field.kind === "datetime",
            filled: input.text.length > 0,
          },
          view: (kitField) =>
            kitField.root(h.div.pipe(sx(stylex.attrs(styles.subField)))).children(
              kitField.label(h.label.class("sr-only")).children(field.label),
              Input(h, {
                element: kitField.control(
                  h.input
                    .ref(FieldInputRef.at(field.id))
                    .pipe(sx(stylex.attrs(styles.input, invalid && styles.inputInvalid))),
                ),
                props: { value: input.text, disabled },
                onUpdate: ({ value }) => options.onUpdateText(value),
              }).attrs({
                type: field.kind === "url" ? "url" : "text",
                inputmode: field.kind === "number" ? "decimal" : undefined,
                "aria-describedby": invalid ? errorId : undefined,
              }),
              field.kind === "datetime" &&
                kitField
                  .description(h.p.pipe(sx(stylex.attrs(styles.hint))))
                  .children("ISO date/time with timezone, e.g. 2026-10-14T12:00:00Z."),
            ),
        });
    }
  };

  return Fieldset(h, {
    key: `fieldset-${field.id}`,
    props: { disabled },
    view: (fieldset) =>
      fieldset
        .root(
          h.fieldset
            .pipe(sx(stylex.attrs(styles.fieldset, isMarkdown && styles.markdownFieldset)))
            .attr("data-markdown-field", isMarkdown ? field.id : undefined),
        )
        .children(
          fieldset.legend(h.div.class("sr-only")).children(field.label),
          h.div
            .pipe(sx(stylex.attrs(styles.headingRow, isMarkdown && styles.markdownHeadingRow)))
            .children(
              h.div
                .pipe(sx(stylex.attrs(styles.labelGroup)))
                .children(
                  h.span
                    .pipe(
                      sx(stylex.attrs(styles.fieldLabel, isMarkdown && styles.markdownFieldLabel)),
                    )
                    .children(field.label),
                  field.required &&
                    h.span
                      .pipe(sx(stylex.attrs(styles.requiredNote)))
                      .children("Required to publish"),
                ),
              !input.enabled
                ? h.button
                    .ref(FieldAddButtonRef.at(field.id))
                    .pipe(sx(stylex.attrs(styles.addButton)))
                    .attrs({
                      id: addId,
                      type: "button",
                      "aria-label": `Add ${field.label}`,
                      "aria-describedby": invalid ? errorId : undefined,
                    })
                    .disabled(disabled)
                    .on("click", options.onEnable)
                    .children(PlusIcon(h, { size: 14 }), "Add")
                : !creationDefault
                  ? h.button
                      .pipe(sx(stylex.attrs(styles.omitButton, isMarkdown && styles.markdownOmit)))
                      .attrs({
                        type: "button",
                        "aria-label": `Omit ${field.label}`,
                      })
                      .disabled(disabled)
                      .on("click", options.onOmit)
                      .children(CloseIcon(h, { size: 14 }))
                  : h.span
                      .pipe(sx(stylex.attrs(styles.hint)))
                      .children(field.required ? "Required to publish" : "Optional"),
            ),
          creationDefault &&
            h.p
              .pipe(sx(stylex.attrs(styles.hint)))
              .children(
                "This default is applied on first save. You can omit the field after saving.",
              ),
          (input.enabled || isMarkdown) &&
            h.div
              .pipe(sx(stylex.attrs(styles.valueStack, isMarkdown && styles.markdownValueStack)))
              .children(renderControl()),
          error !== undefined &&
            h.p
              .attr("id", errorId)
              .attr("role", "alert")
              .pipe(sx(stylex.attrs(styles.errorText)))
              .children(error),
        ),
  });
};
