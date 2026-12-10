import * as stylex from "@stylexjs/stylex";
import { Command, UiSchema } from "@effect/ui";
import { Html, HtmlCommand } from "@effect/ui/html";
import { Checkbox, Dialog, FileDropRejectReason, Tabs } from "@effect/ui-kit";
import { ManagedImage } from "@zupka/contracts";
import { MaximumImageBytes } from "@zupka/shared";
import { ByteSize, Cause, Option, Schema } from "effect";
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
import { ImagesQuery } from "../../queries/ImagesQuery.ts";
import { ImageFileSchema, UploadImageCommand } from "../../queries/image-commands.ts";
import {
  EditorErrorReason,
  IMAGE_PAGE_SIZE,
  editorMessages,
  type EditorError,
} from "../../services/AdminApiService.ts";
import {
  ArrowLeftIcon,
  Button,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  FeedbackBanner,
  FileDropzone,
  ImagePlusIcon,
  ImagesIcon,
  UploadIcon,
} from "../../ui/index.ts";

const NARROW_VIEWPORT = "@media (max-width: 47.999rem)" as const;

const NARROW_CONTAINER = "@container (max-width: 41.999rem)" as const;

const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;

const MAX_IMAGE_OFFSET = 1_000_000;

const MAX_IMAGE_BYTE_SIZE = ByteSize.bytes(MaximumImageBytes);

const PickerAltRef = Html.ref("ImagePickerAlt", "textarea");

const PickerDecorativeRef = Html.ref("ImagePickerDecorative", "button");

const PickerLibraryTabRef = Html.ref("ImagePickerLibraryTab", "button");

const PickerThumbnailRef = Html.ref("ImagePickerThumbnail", "button");

const RetryImagesCommand = Command.make(
  "imagePicker/RetryImages",
  { args: { offset: Schema.Int } },
  ({ offset }) => ImagesQuery.invalidate({ offset }),
);

const PickerTab = Schema.Literals(["library", "upload"]);

const PickerAction = Schema.Literals(["Insert image", "Choose image", "Replace image"]);

const PickerFeedback = Schema.Struct({
  tone: Schema.Literals(["success", "danger"]),
  message: Schema.String,
});

const libraryErrorMessage = (error: Option.Option<EditorError>): string =>
  Option.match(error, {
    onNone: () => "Unable to load the image library.",
    onSome: (editorError) =>
      editorError.reason === "forbidden"
        ? editorMessages.forbidden
        : "Unable to load the image library.",
  });

const rejectionMessage = (reason: FileDropRejectReason): string => {
  switch (reason) {
    case "file-too-large":
      return editorMessages["image-too-large"];
    case "invalid-type":
      return editorMessages["image-invalid"];
    case "too-many-files":
      return "Choose one image at a time.";
  }
};

const formatFormatLabel = (mediaType: string): string =>
  mediaType.startsWith("image/") ? mediaType.slice("image/".length).toUpperCase() : mediaType;

const formatKb = (bytes: number): string => `${Math.max(1, Math.round(bytes / 1024))} KB`;

const styles = stylex.create({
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
    placeItems: "center",
    padding: {
      default: space["6"],
      [NARROW_VIEWPORT]: 0,
    },
    overflowY: "auto",
  },
  popup: {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    inlineSize: {
      default: "min(68rem, 100%)",
      [NARROW_VIEWPORT]: "100%",
    },
    blockSize: {
      default: "min(48rem, calc(100dvh - 3rem))",
      [NARROW_VIEWPORT]: "100dvh",
    },
    borderWidth: {
      default: "1px",
      [NARROW_VIEWPORT]: 0,
    },
    borderStyle: "solid",
    borderColor: colors.ruleStrong,
    borderRadius: {
      default: radii.lg,
      [NARROW_VIEWPORT]: 0,
    },
    backgroundColor: colors.surfaceRaised,
    color: colors.fg,
    boxShadow: shadows.lg,
    overflow: "hidden",
    containerType: "inline-size",
  },
  header: {
    display: "flex",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: space["4"],
    paddingBlock: {
      default: space["5"],
      [NARROW_CONTAINER]: space["4"],
    },
    paddingInline: {
      default: space["6"],
      [NARROW_CONTAINER]: space["4"],
    },
    borderBlockEndWidth: "1px",
    borderBlockEndStyle: "solid",
    borderBlockEndColor: colors.rule,
    flexShrink: 0,
  },
  headerText: {
    display: "grid",
    gap: space["1"],
    minInlineSize: 0,
  },
  title: {
    margin: 0,
    fontFamily: fonts.editorial,
    fontSize: fontSizes.xl,
    fontWeight: 500,
    lineHeight: lineHeights.tight,
    color: colors.fg,
    ":focus-visible": {
      outline: `2px solid ${colors.focusRing}`,
      outlineOffset: "3px",
      borderRadius: radii.sm,
    },
  },
  description: {
    margin: 0,
    fontFamily: fonts.ui,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.normal,
    color: colors.fgMuted,
  },
  closeButton: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    inlineSize: controls.heightSm,
    blockSize: controls.heightSm,
    borderRadius: radii.sm,
    borderWidth: 0,
    backgroundColor: {
      default: "transparent",
      "@media (hover: hover)": {
        default: "transparent",
        ":hover": colors.selection,
      },
    },
    color: colors.fgMuted,
    cursor: "pointer",
    flexShrink: 0,
    ":focus-visible": {
      outline: `2px solid ${colors.focusRing}`,
      outlineOffset: "2px",
    },
  },
  closeButtonDisabled: {
    opacity: 0.45,
    cursor: "not-allowed",
  },
  tabsRoot: {
    display: "flex",
    flexDirection: "column",
    flexGrow: 1,
    minBlockSize: 0,
  },
  tabList: {
    display: "flex",
    alignItems: "center",
    gap: space["2"],
    paddingInline: {
      default: space["6"],
      [NARROW_CONTAINER]: space["4"],
    },
    borderBlockEndWidth: "1px",
    borderBlockEndStyle: "solid",
    borderBlockEndColor: colors.rule,
    backgroundColor: colors.bgSubtle,
    flexShrink: 0,
  },
  tab: {
    display: "inline-flex",
    alignItems: "center",
    gap: space["2"],
    minBlockSize: controls.heightMd,
    paddingBlock: space["2"],
    paddingInline: space["3"],
    marginBlockEnd: "-1px",
    borderBlockEndWidth: "2px",
    borderBlockEndStyle: "solid",
    borderBlockEndColor: "transparent",
    fontFamily: fonts.ui,
    fontSize: fontSizes.sm,
    fontWeight: 500,
    color: {
      default: colors.fgMuted,
      "@media (hover: hover)": {
        default: colors.fgMuted,
        ":hover": colors.fg,
      },
    },
    cursor: "pointer",
    ":focus-visible": {
      outline: `2px solid ${colors.focusRing}`,
      outlineOffset: "-2px",
      borderRadius: radii.sm,
    },
  },
  tabActive: {
    color: colors.fg,
    borderBlockEndColor: colors.accent,
  },
  tabDisabled: {
    opacity: 0.45,
    cursor: "not-allowed",
  },
  feedbackWrap: {
    paddingBlock: space["3"],
    paddingInline: {
      default: space["6"],
      [NARROW_CONTAINER]: space["4"],
    },
    borderBlockEndWidth: "1px",
    borderBlockEndStyle: "solid",
    borderBlockEndColor: colors.rule,
    flexShrink: 0,
  },
  body: {
    display: "grid",
    gridTemplateColumns: {
      default: "minmax(0, 1.45fr) minmax(17rem, 1fr)",
      [NARROW_CONTAINER]: "minmax(0, 1fr)",
    },
    flexGrow: 1,
    minBlockSize: 0,
  },
  browser: {
    minBlockSize: 0,
    overflowY: "auto",
    overscrollBehavior: "contain",
    paddingBlock: {
      default: space["5"],
      [NARROW_CONTAINER]: space["4"],
    },
    paddingInline: {
      default: space["6"],
      [NARROW_CONTAINER]: space["4"],
    },
  },
  browserHiddenNarrow: {
    display: {
      default: "block",
      [NARROW_CONTAINER]: "none",
    },
  },
  details: {
    display: {
      default: "flex",
      [NARROW_CONTAINER]: "none",
    },
    flexDirection: "column",
    gap: space["3"],
    minBlockSize: 0,
    overflowY: "auto",
    overscrollBehavior: "contain",
    paddingBlock: {
      default: space["5"],
      [NARROW_CONTAINER]: space["4"],
    },
    paddingInline: {
      default: space["6"],
      [NARROW_CONTAINER]: space["4"],
    },
    borderInlineStartWidth: {
      default: "1px",
      [NARROW_CONTAINER]: 0,
    },
    borderInlineStartStyle: "solid",
    borderInlineStartColor: colors.rule,
    backgroundColor: colors.bg,
  },
  detailsVisibleNarrow: {
    display: "flex",
  },
  backToLibrary: {
    display: {
      default: "none",
      [NARROW_CONTAINER]: "inline-flex",
    },
    alignSelf: "flex-start",
  },
  grid: {
    listStyle: "none",
    margin: 0,
    padding: 0,
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 10.5rem), 1fr))",
    gap: space["3"],
  },
  thumbnailButton: {
    inlineSize: "100%",
    display: "grid",
    gridTemplateRows: "auto auto",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: {
      default: colors.rule,
      "@media (hover: hover)": {
        default: colors.rule,
        ":hover": colors.accent,
      },
    },
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    overflow: "hidden",
    cursor: "pointer",
    textAlign: "start",
    transitionProperty: "border-color, box-shadow",
    transitionDuration: "120ms",
    transitionTimingFunction: "ease",
    ":focus-visible": {
      outline: `2px solid ${colors.focusRing}`,
      outlineOffset: "2px",
    },
  },
  thumbnailButtonSelected: {
    borderColor: colors.accent,
    boxShadow: `0 0 0 1px ${colors.accent}`,
  },
  thumbnailButtonDisabled: {
    opacity: 0.5,
    cursor: "not-allowed",
  },
  thumbnailStage: {
    position: "relative",
    display: "grid",
    placeItems: "center",
    aspectRatio: "4 / 3",
    inlineSize: "100%",
    backgroundColor: colors.bgSubtle,
    padding: space["2"],
  },
  thumbnailImage: {
    inlineSize: "100%",
    blockSize: "100%",
    objectFit: "contain",
  },
  selectedCheck: {
    position: "absolute",
    insetBlockStart: space["2"],
    insetInlineEnd: space["2"],
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    inlineSize: "1.375rem",
    blockSize: "1.375rem",
    borderRadius: radii.pill,
    backgroundColor: colors.accent,
    color: colors.accentInk,
  },
  thumbnailMeta: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space["1"],
    paddingBlock: space["2"],
    paddingInline: space["2"],
    borderBlockStartWidth: "1px",
    borderBlockStartStyle: "solid",
    borderBlockStartColor: colors.rule,
    fontFamily: fonts.ui,
    fontSize: "0.6875rem",
    color: colors.fgMuted,
    fontVariantNumeric: "tabular-nums",
  },
  pagination: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space["3"],
    marginBlockStart: space["5"],
    paddingBlockStart: space["4"],
    borderBlockStartWidth: "1px",
    borderBlockStartStyle: "solid",
    borderBlockStartColor: colors.rule,
  },
  pageNumber: {
    fontFamily: fonts.ui,
    fontSize: fontSizes.xs,
    color: colors.fgMuted,
    fontVariantNumeric: "tabular-nums",
  },
  emptyState: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    textAlign: "center",
    gap: space["3"],
    minBlockSize: "15rem",
    padding: space["6"],
    color: colors.fgMuted,
  },
  emptyHeading: {
    margin: 0,
    fontFamily: fonts.editorial,
    fontSize: fontSizes.lg,
    fontWeight: 500,
    color: colors.fg,
  },
  emptyCopy: {
    margin: 0,
    fontFamily: fonts.ui,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.normal,
    color: colors.fgMuted,
  },
  uploadPanel: {
    display: "grid",
    gap: space["4"],
  },
  detailsHeading: {
    margin: 0,
    fontFamily: fonts.editorial,
    fontSize: fontSizes.lg,
    fontWeight: 500,
    color: colors.fg,
  },
  selectedPreview: {
    display: "grid",
    placeItems: "center",
    aspectRatio: "4 / 3",
    maxBlockSize: {
      default: "16rem",
      [NARROW_CONTAINER]: "12rem",
    },
    padding: space["3"],
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: colors.rule,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    overflow: "hidden",
  },
  selectedPreviewImg: {
    inlineSize: "100%",
    blockSize: "100%",
    objectFit: "contain",
  },
  selectedMeta: {
    margin: 0,
    fontFamily: fonts.ui,
    fontSize: fontSizes.xs,
    color: colors.fgMuted,
    fontVariantNumeric: "tabular-nums",
  },
  altField: {
    display: "grid",
    gap: space["2"],
  },
  altLabel: {
    fontFamily: fonts.ui,
    fontSize: fontSizes.xs,
    fontWeight: 500,
    color: colors.fg,
  },
  altTextarea: {
    inlineSize: "100%",
    minBlockSize: "4.5rem",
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
  altTextareaDisabled: {
    opacity: 0.55,
    cursor: "not-allowed",
  },
  helpText: {
    margin: 0,
    fontFamily: fonts.ui,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.normal,
    color: colors.fgMuted,
  },
  decorativeRow: {
    display: "flex",
    alignItems: "flex-start",
    gap: space["2"],
    fontFamily: fonts.ui,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.snug,
    color: colors.fg,
    cursor: "pointer",
  },
  checkboxBox: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    inlineSize: "1.125rem",
    blockSize: "1.125rem",
    marginBlockStart: "0.1rem",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: colors.ruleStrong,
    borderRadius: radii.sm,
    backgroundColor: colors.surface,
    color: colors.accentInk,
    cursor: "pointer",
    flexShrink: 0,
    ":focus-visible": {
      outline: `2px solid ${colors.focusRing}`,
      outlineOffset: "2px",
    },
  },
  checkboxBoxChecked: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  checkboxBoxDisabled: {
    opacity: 0.5,
    cursor: "not-allowed",
  },
  footer: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: space["3"],
    paddingBlock: {
      default: space["4"],
      [NARROW_CONTAINER]: space["3"],
    },
    paddingInline: {
      default: space["6"],
      [NARROW_CONTAINER]: space["4"],
    },
    borderBlockStartWidth: "1px",
    borderBlockStartStyle: "solid",
    borderBlockStartColor: colors.rule,
    backgroundColor: colors.surfaceRaised,
    flexShrink: 0,
  },
  footerStatus: {
    margin: 0,
    marginInlineEnd: "auto",
    fontFamily: fonts.ui,
    fontSize: fontSizes.xs,
    color: colors.fgMuted,
    display: {
      default: "block",
      [NARROW_CONTAINER]: "none",
    },
  },
  footerActions: {
    display: "flex",
    alignItems: "center",
    gap: space["2"],
    inlineSize: {
      default: "auto",
      [NARROW_CONTAINER]: "100%",
    },
  },
  footerButtonWrap: {
    display: "flex",
    flexGrow: {
      default: 0,
      [NARROW_CONTAINER]: 1,
    },
  },
});

export const ImagePickerProps = Schema.Struct({
  open: Schema.Boolean,
  action: PickerAction,
  fieldLabel: Schema.String,
});

export const ImagePickerModel = Schema.Struct({
  tab: PickerTab,
  offset: Schema.Int,
  selected: Schema.NullOr(ManagedImage),
  reviewing: Schema.Boolean,
  alt: Schema.String,
  decorative: Schema.Boolean,
  uploading: Schema.Boolean,
  feedback: Schema.NullOr(PickerFeedback),
});

export const ImagePickerMessage = UiSchema.TaggedEnum({
  RequestedClose: {},
  SelectedTab: { tab: PickerTab },
  SelectedImage: { image: ManagedImage },
  ClickedBackToLibrary: {},
  UpdatedAlt: { value: Schema.String },
  ToggledDecorative: { checked: Schema.Boolean },
  DroppedFiles: { files: Schema.Array(ImageFileSchema) },
  RejectedFiles: { reason: FileDropRejectReason },
  SucceededUpload: { image: ManagedImage },
  FailedUpload: { reason: EditorErrorReason },
  ClickedConfirm: {},
  ClickedPreviousPage: {},
  ClickedNextPage: {},
  ClickedRetry: {},
  CompletedFocus: {},
});

export const ImagePickerEvents = UiSchema.TaggedEnum({
  Cancelled: {},
  Selected: {
    image: ManagedImage,
    alt: Schema.String,
  },
});

const startUpload = (file: File) =>
  UploadImageCommand.make({ file }).pipe(
    Command.match({
      onSuccess: (image) => ImagePickerMessage.SucceededUpload({ image }),
      onFailure: (error) => ImagePickerMessage.FailedUpload({ reason: error.reason }),
    }),
  );

/**
 * Modal managed-image picker for Markdown and image fields.
 *
 * Combines `@effect/ui-kit` `Dialog`, `Tabs` (`Library` / `Upload`), and `FileDrop` with
 * uncropped previews, explicit alt-text or decorative confirmation, narrow-viewport
 * choose/review flow (`Back to library`), dismissal locking while an upload is active,
 * auto-selection of newly uploaded images for review, and non-mutating cancel.
 */
export const ImagePicker = Html.component({
  name: "ImagePicker",
  props: ImagePickerProps,
  model: ImagePickerModel,
  message: ImagePickerMessage,
  events: ImagePickerEvents,
  restore: false,
  queries: {
    images: {
      query: ImagesQuery,
      restore: false,
      args: ({ model, props }) => (props.open ? { offset: model.offset } : undefined),
    },
  },
}).make({
  init: () => ({
    tab: "library" as const,
    offset: 0,
    selected: null,
    reviewing: false,
    alt: "",
    decorative: false,
    uploading: false,
    feedback: null,
  }),
  update: {
    RequestedClose: ($) => ($.model.uploading ? $.model : $.emit(ImagePickerEvents.Cancelled())),
    SelectedTab: ($, { tab }) => {
      if ($.model.uploading) return $.model;

      if (tab === "library") {
        return $.evolve({ tab: "library" as const, reviewing: false });
      }

      return $.evolve({ tab: "upload" as const });
    },
    SelectedImage: ($, { image }) => {
      if ($.model.uploading || image.state !== "active") return $.model;

      const same = $.model.selected?.id === image.id;
      const decorative = same ? $.model.decorative : false;
      const alt = same ? $.model.alt : "";

      return $.evolve({
        selected: image,
        reviewing: true,
        alt,
        decorative,
      }).run(
        decorative
          ? HtmlCommand.focus(PickerDecorativeRef, () => ImagePickerMessage.CompletedFocus(), {
              preventScroll: true,
            })
          : HtmlCommand.focus(PickerAltRef, () => ImagePickerMessage.CompletedFocus(), {
              preventScroll: true,
            }),
      );
    },
    ClickedBackToLibrary: ($) => {
      if ($.model.uploading) return $.model;

      const selectedId = $.model.selected?.id;

      return $.evolve({ tab: "library" as const, reviewing: false }).run(
        HtmlCommand.focus(
          selectedId !== undefined ? PickerThumbnailRef.at(selectedId) : PickerLibraryTabRef,
          () => ImagePickerMessage.CompletedFocus(),
        ),
      );
    },
    UpdatedAlt: ($, { value }) => $.evolve({ alt: value }),
    ToggledDecorative: ($, { checked }) =>
      $.model.uploading ? $.model : $.evolve({ decorative: checked }),
    DroppedFiles: ($, { files }) => {
      const file = files[0];

      if (file === undefined || $.model.uploading) return $.model;

      if (file.size > MaximumImageBytes) {
        return $.evolve({
          feedback: { tone: "danger" as const, message: editorMessages["image-too-large"] },
        });
      }

      return $.evolve({ uploading: true, feedback: null }).run(startUpload(file));
    },
    RejectedFiles: ($, { reason }) =>
      $.evolve({
        feedback: { tone: "danger" as const, message: rejectionMessage(reason) },
      }),
    SucceededUpload: ($, { image }) =>
      $.evolve({
        uploading: false,
        offset: 0,
        tab: "library" as const,
        selected: image,
        reviewing: true,
        alt: "",
        decorative: false,
        feedback: {
          tone: "success" as const,
          message:
            "Uploaded. Review the image before inserting. Cancelling keeps this upload in your library.",
        },
      }).run(
        HtmlCommand.focus(PickerAltRef, () => ImagePickerMessage.CompletedFocus(), {
          preventScroll: true,
        }),
      ),
    FailedUpload: ($, { reason }) =>
      $.evolve({
        uploading: false,
        feedback: { tone: "danger" as const, message: editorMessages[reason] },
      }),
    ClickedConfirm: ($) => {
      const selected = $.model.selected;

      const canInsert =
        $.model.tab === "library" &&
        selected !== null &&
        ($.model.decorative || $.model.alt.trim().length > 0) &&
        !$.model.uploading;

      if (!canInsert || selected === null) return $.model;

      return $.emit(
        ImagePickerEvents.Selected({
          image: selected,
          alt: $.model.decorative ? "" : $.model.alt,
        }),
      );
    },
    ClickedPreviousPage: ($) => $.evolve({ offset: Math.max(0, $.model.offset - IMAGE_PAGE_SIZE) }),
    ClickedNextPage: ($) => {
      const nextOffset = $.model.offset + IMAGE_PAGE_SIZE;

      if (nextOffset > MAX_IMAGE_OFFSET) return $.model;

      return $.evolve({ offset: nextOffset });
    },
    ClickedRetry: ($) =>
      $.evolve({ feedback: null }).run(
        RetryImagesCommand.make({ offset: $.model.offset }).pipe(Command.asNoop),
      ),
    CompletedFocus: ($) => $.model,
  },
  view: (h, model) => {
    const imagesQuery = h.queries.images;
    const isWaiting = AsyncResult.isWaiting(imagesQuery);
    const selected = model.selected;
    const reviewingNarrow = model.reviewing && selected !== null && model.tab === "library";

    const canInsert =
      model.tab === "library" &&
      selected !== null &&
      (model.decorative || model.alt.trim().length > 0) &&
      !model.uploading;

    return Dialog(h, {
      key: "image-picker-dialog",
      props: {
        open: h.props.open,
        modal: true,
        disablePointerDismissal: model.uploading,
        finalFocus: false,
      },
      onEmit: {
        RequestedOpen: () => undefined,
        RequestedClose: () => (model.uploading ? undefined : ImagePickerMessage.RequestedClose()),
        Settled: () => undefined,
      },
      view: (dialog) =>
        dialog.portal(h.div.pipe(sx(stylex.attrs(styles.portal))))?.children(
          dialog.backdrop(h.div.pipe(sx(stylex.attrs(styles.backdrop)))),
          dialog.viewport(h.div.pipe(sx(stylex.attrs(styles.viewport)))).children(
            dialog.popup(h.div.pipe(sx(stylex.attrs(styles.popup)))).children(
              h.header.pipe(sx(stylex.attrs(styles.header))).children(
                h.div
                  .pipe(sx(stylex.attrs(styles.headerText)))
                  .children(
                    dialog
                      .initialFocus(
                        dialog
                          .title(h.h2.pipe(sx(stylex.attrs(styles.title))))
                          .attrs({ id: "image-picker-title", tabindex: "-1" }),
                      )
                      .children(h.props.action),
                    dialog
                      .description(h.p.pipe(sx(stylex.attrs(styles.description))))
                      .children(
                        `Choose an image for ${h.props.fieldLabel.toLowerCase()}. Your entry changes only when you confirm.`,
                      ),
                  ),
                dialog
                  .close(
                    h.button
                      .pipe(
                        sx(
                          stylex.attrs(
                            styles.closeButton,
                            model.uploading && styles.closeButtonDisabled,
                          ),
                        ),
                      )
                      .attrs({ "aria-label": "Close image selection" })
                      .disabled(model.uploading),
                  )
                  .children(CloseIcon(h, { size: 16 })),
              ),
              Tabs(h, {
                key: "picker-tabs",
                props: {
                  value: model.tab,
                  tabs: [
                    { value: "library", disabled: model.uploading },
                    { value: "upload", disabled: model.uploading },
                  ],
                },
                onEmit: {
                  Selected: ({ value }) =>
                    value === "library" || value === "upload"
                      ? ImagePickerMessage.SelectedTab({ tab: value })
                      : undefined,
                },
                view: (tabs) =>
                  tabs.root(h.div.pipe(sx(stylex.attrs(styles.tabsRoot)))).children(
                    tabs
                      .list(
                        h.div
                          .pipe(sx(stylex.attrs(styles.tabList)))
                          .attr("aria-label", "Image source"),
                      )
                      .children(
                        tabs
                          .tab({
                            element: h.button
                              .ref(PickerLibraryTabRef)
                              .attr("id", "picker-library-view")
                              .pipe(
                                sx(
                                  stylex.attrs(
                                    styles.tab,
                                    model.tab === "library" && styles.tabActive,
                                    model.uploading && styles.tabDisabled,
                                  ),
                                ),
                              ),
                            value: "library",
                          })
                          .children(ImagesIcon(h, { size: 15 }), "Library"),
                        tabs
                          .tab({
                            element: h.button.pipe(
                              sx(
                                stylex.attrs(
                                  styles.tab,
                                  model.tab === "upload" && styles.tabActive,
                                  model.uploading && styles.tabDisabled,
                                ),
                              ),
                            ),
                            value: "upload",
                          })
                          .children(UploadIcon(h, { size: 15 }), "Upload"),
                      ),
                    model.feedback !== null &&
                      h.div.pipe(sx(stylex.attrs(styles.feedbackWrap))).children(
                        FeedbackBanner(h, {
                          tone: model.feedback.tone,
                          role: model.feedback.tone === "danger" ? "alert" : "status",
                          message: model.feedback.message,
                        }),
                      ),
                    h.div
                      .pipe(sx(stylex.attrs(styles.body)))
                      .attr("data-review", reviewingNarrow ? "true" : "false")
                      .children(
                        h.section
                          .pipe(
                            sx(
                              stylex.attrs(
                                styles.browser,
                                reviewingNarrow && styles.browserHiddenNarrow,
                              ),
                            ),
                          )
                          .attr(
                            "aria-label",
                            model.tab === "library" ? "Image library" : "Upload image",
                          )
                          .children(
                            tabs
                              .panel({
                                element: h.div,
                                value: "library",
                              })
                              ?.children(
                                AsyncResult.isInitial(imagesQuery)
                                  ? h.p
                                      .pipe(sx(stylex.attrs(styles.emptyState)))
                                      .attr("role", "status")
                                      .children("Loading images…")
                                  : AsyncResult.isFailure(imagesQuery)
                                    ? h.div.pipe(sx(stylex.attrs(styles.emptyState))).children(
                                        FeedbackBanner(h, {
                                          tone: "danger",
                                          role: "alert",
                                          message: libraryErrorMessage(
                                            Cause.findErrorOption(imagesQuery.cause),
                                          ),
                                          retryLabel: "Try again",
                                          onRetry: ImagePickerMessage.ClickedRetry(),
                                        }),
                                      )
                                    : imagesQuery.value.items.length === 0
                                      ? h.div.pipe(sx(stylex.attrs(styles.emptyState))).children(
                                          ImagesIcon(h, { size: 28 }),
                                          h.h3
                                            .pipe(sx(stylex.attrs(styles.emptyHeading)))
                                            .children(
                                              imagesQuery.value.total === 0
                                                ? "Your image library is empty"
                                                : "No images on this page",
                                            ),
                                          h.p
                                            .pipe(sx(stylex.attrs(styles.emptyCopy)))
                                            .children("Upload an image to use it in this entry."),
                                          Button(h, {
                                            variant: "secondary",
                                            size: "sm",
                                            props: { disabled: model.uploading },
                                            onPress: ImagePickerMessage.SelectedTab({
                                              tab: "upload",
                                            }),
                                          }).children("Upload an image"),
                                        )
                                      : [
                                          h.ul.pipe(sx(stylex.attrs(styles.grid))).children(
                                            imagesQuery.value.items.map((image, index) => {
                                              const isSelected = selected?.id === image.id;

                                              const isDisabled =
                                                image.state !== "active" || model.uploading;

                                              return h.li.key(image.id).children(
                                                h.button
                                                  .ref(PickerThumbnailRef.at(image.id))
                                                  .pipe(
                                                    sx(
                                                      stylex.attrs(
                                                        styles.thumbnailButton,
                                                        isSelected &&
                                                          styles.thumbnailButtonSelected,
                                                        isDisabled &&
                                                          styles.thumbnailButtonDisabled,
                                                      ),
                                                    ),
                                                  )
                                                  .attrs({
                                                    type: "button",
                                                    "aria-label": `Select image ${model.offset + index + 1} · ${image.width} by ${image.height}`,
                                                    "aria-pressed": isSelected ? "true" : "false",
                                                  })
                                                  .disabled(isDisabled)
                                                  .on(
                                                    "click",
                                                    ImagePickerMessage.SelectedImage({ image }),
                                                  )
                                                  .children(
                                                    h.span
                                                      .pipe(sx(stylex.attrs(styles.thumbnailStage)))
                                                      .children(
                                                        h.img
                                                          .pipe(
                                                            sx(stylex.attrs(styles.thumbnailImage)),
                                                          )
                                                          .attrs({
                                                            src: image.url,
                                                            alt: "",
                                                            loading: "lazy",
                                                          }),
                                                        isSelected &&
                                                          h.span
                                                            .pipe(
                                                              sx(
                                                                stylex.attrs(styles.selectedCheck),
                                                              ),
                                                            )
                                                            .children(CheckIcon(h, { size: 13 })),
                                                      ),
                                                    h.span
                                                      .pipe(sx(stylex.attrs(styles.thumbnailMeta)))
                                                      .children(
                                                        `${image.width} × ${image.height}`,
                                                        h.span(
                                                          image.state === "active"
                                                            ? formatFormatLabel(image.mediaType)
                                                            : "Unavailable",
                                                        ),
                                                      ),
                                                  ),
                                              );
                                            }),
                                          ),
                                          (imagesQuery.value.total > IMAGE_PAGE_SIZE ||
                                            model.offset > 0) &&
                                            h.nav
                                              .pipe(sx(stylex.attrs(styles.pagination)))
                                              .attr("aria-label", "Image pages")
                                              .children(
                                                Button(h, {
                                                  variant: "secondary",
                                                  size: "sm",
                                                  props: {
                                                    disabled: model.offset === 0 || isWaiting,
                                                    focusableWhenDisabled: true,
                                                  },
                                                  onPress: ImagePickerMessage.ClickedPreviousPage(),
                                                }).children(
                                                  ChevronLeftIcon(h, { size: 14 }),
                                                  "Previous images",
                                                ),
                                                h.span
                                                  .pipe(sx(stylex.attrs(styles.pageNumber)))
                                                  .children(
                                                    `Page ${Math.floor(model.offset / IMAGE_PAGE_SIZE) + 1}`,
                                                  ),
                                                Button(h, {
                                                  variant: "secondary",
                                                  size: "sm",
                                                  props: {
                                                    disabled:
                                                      model.offset + IMAGE_PAGE_SIZE >=
                                                        imagesQuery.value.total ||
                                                      model.offset + IMAGE_PAGE_SIZE >
                                                        MAX_IMAGE_OFFSET ||
                                                      isWaiting,
                                                    focusableWhenDisabled: true,
                                                  },
                                                  onPress: ImagePickerMessage.ClickedNextPage(),
                                                }).children(
                                                  "Next images",
                                                  ChevronRightIcon(h, { size: 14 }),
                                                ),
                                              ),
                                        ],
                              ),
                            tabs
                              .panel({
                                element: h.div.pipe(sx(stylex.attrs(styles.uploadPanel))),
                                value: "upload",
                              })
                              ?.children(
                                FileDropzone(h, {
                                  key: "picker-dropzone",
                                  accept: ACCEPTED_IMAGE_TYPES,
                                  multiple: false,
                                  maxSize: MAX_IMAGE_BYTE_SIZE,
                                  disabled: model.uploading,
                                  title: model.uploading
                                    ? "Uploading image…"
                                    : "Bring a new image into your library",
                                  description:
                                    "JPEG, PNG, WebP or GIF · Up to 10 MiB. New uploads are private until a published entry references them.",
                                  buttonLabel: model.uploading ? "Uploading…" : "Choose image",
                                  onPicked: (files) => ImagePickerMessage.DroppedFiles({ files }),
                                  onRejected: (_files, reason) =>
                                    ImagePickerMessage.RejectedFiles({ reason }),
                                }),
                              ),
                          ),
                        h.aside
                          .pipe(
                            sx(
                              stylex.attrs(
                                styles.details,
                                reviewingNarrow && styles.detailsVisibleNarrow,
                              ),
                            ),
                          )
                          .attr("aria-label", "Selected image details")
                          .children(
                            selected !== null
                              ? [
                                  h.div.pipe(sx(stylex.attrs(styles.backToLibrary))).children(
                                    Button(h, {
                                      variant: "secondary",
                                      size: "sm",
                                      props: { disabled: model.uploading },
                                      onPress: ImagePickerMessage.ClickedBackToLibrary(),
                                    }).children(ArrowLeftIcon(h, { size: 14 }), "Back to library"),
                                  ),
                                  h.h3
                                    .pipe(sx(stylex.attrs(styles.detailsHeading)))
                                    .children("Selected image"),
                                  h.div.pipe(sx(stylex.attrs(styles.selectedPreview))).children(
                                    h.img.pipe(sx(stylex.attrs(styles.selectedPreviewImg))).attrs({
                                      src: selected.url,
                                      alt: "",
                                    }),
                                  ),
                                  h.p
                                    .pipe(sx(stylex.attrs(styles.selectedMeta)))
                                    .children(
                                      `${selected.width} × ${selected.height} · ${formatFormatLabel(selected.mediaType)} · ${formatKb(selected.bytes)}`,
                                    ),
                                  h.div.pipe(sx(stylex.attrs(styles.altField))).children(
                                    h.label
                                      .pipe(sx(stylex.attrs(styles.altLabel)))
                                      .attr("for", "picker-alt")
                                      .children("Alt text for selected image"),
                                    h.textarea
                                      .ref(PickerAltRef)
                                      .pipe(
                                        sx(
                                          stylex.attrs(
                                            styles.altTextarea,
                                            (model.decorative || model.uploading) &&
                                              styles.altTextareaDisabled,
                                          ),
                                        ),
                                      )
                                      .attrs({
                                        id: "picker-alt",
                                        rows: "3",
                                        "aria-required": model.decorative ? "false" : "true",
                                        "aria-describedby": "picker-alt-help",
                                      })
                                      .disabled(model.decorative || model.uploading)
                                      .value(model.alt)
                                      .on("input", ({ value }) =>
                                        ImagePickerMessage.UpdatedAlt({ value }),
                                      ),
                                    h.p
                                      .pipe(sx(stylex.attrs(styles.helpText)))
                                      .attr("id", "picker-alt-help")
                                      .children(
                                        "Describe what matters in this image. This description belongs to this entry, not the library.",
                                      ),
                                  ),
                                  Checkbox(h, {
                                    key: "picker-decorative-checkbox",
                                    props: {
                                      checked: model.decorative,
                                      disabled: model.uploading,
                                    },
                                    onEmit: {
                                      Toggled: ({ checked }) =>
                                        ImagePickerMessage.ToggledDecorative({ checked }),
                                    },
                                    view: (checkbox) =>
                                      h.label
                                        .pipe(sx(stylex.attrs(styles.decorativeRow)))
                                        .attr("for", "picker-decorative")
                                        .children(
                                          checkbox
                                            .root(
                                              h.button
                                                .ref(PickerDecorativeRef)
                                                .attr("id", "picker-decorative")
                                                .pipe(
                                                  sx(
                                                    stylex.attrs(
                                                      styles.checkboxBox,
                                                      checkbox.checked && styles.checkboxBoxChecked,
                                                      checkbox.disabled &&
                                                        styles.checkboxBoxDisabled,
                                                    ),
                                                  ),
                                                ),
                                            )
                                            .children(
                                              checkbox.checked
                                                ? checkbox
                                                    .indicator(h.span)
                                                    .children(CheckIcon(h, { size: 12 }))
                                                : undefined,
                                            ),
                                          "This image is decorative",
                                        ),
                                  }),
                                  model.decorative &&
                                    h.p
                                      .pipe(sx(stylex.attrs(styles.helpText)))
                                      .children(
                                        "Inserted with empty alt text so assistive technology can skip it.",
                                      ),
                                ]
                              : h.div
                                  .pipe(sx(stylex.attrs(styles.emptyState)))
                                  .children(
                                    ImagePlusIcon(h, { size: 28 }),
                                    h.h3
                                      .pipe(sx(stylex.attrs(styles.emptyHeading)))
                                      .children("Select an image"),
                                    h.p
                                      .pipe(sx(stylex.attrs(styles.emptyCopy)))
                                      .children(
                                        "Choose a thumbnail to preview it and add an image description.",
                                      ),
                                  ),
                          ),
                      ),
                  ),
              }),
              h.footer.pipe(sx(stylex.attrs(styles.footer))).children(
                h.p
                  .pipe(sx(stylex.attrs(styles.footerStatus)))
                  .attr("role", "status")
                  .children(
                    model.uploading
                      ? "Uploading. Keep this window open…"
                      : selected !== null
                        ? "1 image selected"
                        : "No image selected",
                  ),
                h.div.pipe(sx(stylex.attrs(styles.footerActions))).children(
                  h.div.pipe(sx(stylex.attrs(styles.footerButtonWrap))).children(
                    Button(h, {
                      element: dialog.close(h.button),
                      variant: "secondary",
                      size: "md",
                      fullWidth: true,
                      props: {
                        disabled: model.uploading,
                        focusableWhenDisabled: true,
                      },
                    }).children("Cancel"),
                  ),
                  h.div.pipe(sx(stylex.attrs(styles.footerButtonWrap))).children(
                    Button(h, {
                      variant: "primary",
                      size: "md",
                      fullWidth: true,
                      props: {
                        disabled: !canInsert,
                        focusableWhenDisabled: true,
                      },
                      onPress: ImagePickerMessage.ClickedConfirm(),
                    }).children(ImagePlusIcon(h, { size: 15 }), h.props.action),
                  ),
                ),
              ),
            ),
          ),
        ) ?? h.text(""),
    });
  },
});
