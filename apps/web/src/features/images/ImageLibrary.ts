import * as stylex from "@stylexjs/stylex";
import { Command, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { FileDropRejectReason } from "@effect/ui-kit";
import { ManagedImage } from "@zupka/contracts";
import { ImageId, MaximumImageBytes } from "@zupka/shared";
import { ByteSize, Cause, Option, Schema } from "effect";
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
import { ImagesQuery } from "../../queries/ImagesQuery.ts";
import {
  DeleteImageCommand,
  ImageFileSchema,
  UploadImageCommand,
} from "../../queries/image-commands.ts";
import {
  EditorErrorReason,
  IMAGE_PAGE_SIZE,
  editorMessages,
  type EditorError,
} from "../../services/AdminApiService.ts";
import {
  Button,
  ChevronLeftIcon,
  ChevronRightIcon,
  ConfirmDialog,
  FeedbackBanner,
  FileDropzone,
  StatusBadge,
  TrashIcon,
} from "../../ui/index.ts";

const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;

const MAX_IMAGE_OFFSET = 1_000_000;

const MAX_IMAGE_BYTE_SIZE = ByteSize.bytes(MaximumImageBytes);

const RetryImagesCommand = Command.make(
  "images/RetryImages",
  { args: { offset: Schema.Int } },
  ({ offset }) => ImagesQuery.invalidate({ offset }),
);

const formatByteSize = (bytes: number): string => {
  if (bytes < 1024) {
    return `${bytes} B`;
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KiB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
};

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

const ImageFeedback = Schema.Struct({
  tone: Schema.Literals(["success", "danger"]),
  message: Schema.String,
});

const styles = stylex.create({
  library: {
    display: "grid",
    gap: space["5"],
  },
  statusText: {
    margin: 0,
    fontFamily: fonts.ui,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.normal,
    color: colors.fgMuted,
  },
  grid: {
    listStyle: "none",
    margin: 0,
    padding: 0,
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 14.5rem), 1fr))",
    gap: space["4"],
  },
  card: {
    display: "grid",
    gridTemplateRows: "auto 1fr auto",
    gap: space["3"],
    padding: space["3"],
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: colors.rule,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
  },
  previewFrame: {
    display: "grid",
    placeItems: "center",
    inlineSize: "100%",
    aspectRatio: "4 / 3",
    borderRadius: radii.md,
    backgroundColor: colors.bgSubtle,
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: colors.rule,
    overflow: "hidden",
  },
  thumbnail: {
    inlineSize: "100%",
    blockSize: "100%",
    objectFit: "contain",
  },
  meta: {
    display: "grid",
    gap: space["1"],
    alignContent: "start",
    minInlineSize: 0,
  },
  metaLine: {
    margin: 0,
    fontFamily: fonts.ui,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.snug,
    color: colors.fgMuted,
    fontVariantNumeric: "tabular-nums",
  },
  identity: {
    margin: 0,
    fontFamily: fonts.mono,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.snug,
    color: colors.fgSubtle,
    overflowWrap: "anywhere",
  },
  cardActions: {
    display: "flex",
    alignItems: "center",
  },
  emptyCard: {
    display: "grid",
    gap: space["3"],
    paddingBlock: space["8"],
    paddingInline: space["6"],
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: colors.rule,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
  },
  emptyHeading: {
    margin: 0,
    fontFamily: fonts.editorial,
    fontSize: fontSizes.lg,
    fontWeight: 500,
    lineHeight: lineHeights.snug,
    color: colors.fg,
  },
  emptyBody: {
    margin: 0,
    maxInlineSize: measure.narrow,
    fontFamily: fonts.ui,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.normal,
    color: colors.fgMuted,
  },
  emptyAction: {
    justifySelf: "start",
  },
  pagination: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: space["3"],
    paddingBlock: space["3"],
    paddingInline: space["4"],
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: colors.rule,
    borderRadius: radii.md,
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
});

export const ImageLibraryModel = Schema.Struct({
  offset: Schema.Int,
  uploading: Schema.Boolean,
  deletingId: Schema.NullOr(ImageId),
  confirmDelete: Schema.NullOr(ManagedImage),
  feedback: Schema.NullOr(ImageFeedback),
});

export const ImageLibraryMessage = UiSchema.TaggedEnum({
  PickedFiles: { files: Schema.Array(ImageFileSchema) },
  RejectedFiles: { reason: FileDropRejectReason },
  SucceededUpload: {},
  FailedUpload: { reason: EditorErrorReason },
  ClickedDelete: { image: ManagedImage },
  CancelledDelete: {},
  ConfirmedDelete: {},
  SucceededDelete: {},
  FailedDelete: { reason: EditorErrorReason },
  ClickedPreviousPage: {},
  ClickedNextPage: {},
  ClickedReturnToFirstPage: {},
  ClickedRetry: {},
});

/**
 * Standalone private image library management view.
 *
 * Uses `@effect/ui-kit` `FileDrop` with client-side 10 MiB checks (`MaximumImageBytes`),
 * server verification, a responsive thumbnail grid, `Retry deletion` tombstone handling,
 * `ConfirmDialog` for permanent deletion, actionable `image-in-use` feedback, and
 * server-backed pagination.
 */
export const ImageLibrary = Html.component({
  name: "ImageLibrary",
  model: ImageLibraryModel,
  message: ImageLibraryMessage,
  restore: false,
  queries: {
    images: {
      query: ImagesQuery,
      restore: false,
      args: ({ model }) => ({ offset: model.offset }),
    },
  },
}).make({
  init: () => ({
    offset: 0,
    uploading: false,
    deletingId: null,
    confirmDelete: null,
    feedback: null,
  }),
  update: {
    PickedFiles: ($, { files }) => {
      const file = files[0];

      if (file === undefined || $.model.uploading || $.model.deletingId !== null) {
        return $.model;
      }

      if (file.size > MaximumImageBytes) {
        return $.evolve({
          feedback: {
            tone: "danger" as const,
            message: editorMessages["image-too-large"],
          },
        });
      }

      return $.evolve({ uploading: true, feedback: null }).run(
        UploadImageCommand.make({ file }).pipe(
          Command.match({
            onSuccess: () => ImageLibraryMessage.SucceededUpload(),
            onFailure: (error) => ImageLibraryMessage.FailedUpload({ reason: error.reason }),
          }),
        ),
      );
    },
    RejectedFiles: ($, { reason }) =>
      $.evolve({
        feedback: {
          tone: "danger" as const,
          message: rejectionMessage(reason),
        },
      }),
    SucceededUpload: ($) =>
      $.evolve({
        offset: 0,
        uploading: false,
        feedback: {
          tone: "success" as const,
          message: "Uploaded. This image is private until a published entry references it.",
        },
      }),
    FailedUpload: ($, { reason }) =>
      $.evolve({
        uploading: false,
        feedback: {
          tone: "danger" as const,
          message: editorMessages[reason],
        },
      }),
    ClickedDelete: ($, { image }) => {
      if ($.model.uploading || $.model.deletingId !== null) {
        return $.model;
      }

      return $.evolve({ confirmDelete: image });
    },
    CancelledDelete: ($) =>
      $.model.deletingId !== null ? $.model : $.evolve({ confirmDelete: null }),
    ConfirmedDelete: ($) => {
      const target = $.model.confirmDelete;

      if (target === null || $.model.uploading || $.model.deletingId !== null) {
        return $.model;
      }

      return $.evolve({
        deletingId: target.id,
        feedback: null,
      }).run(
        DeleteImageCommand.make({ imageId: target.id }).pipe(
          Command.match({
            onSuccess: () => ImageLibraryMessage.SucceededDelete(),
            onFailure: (error) => ImageLibraryMessage.FailedDelete({ reason: error.reason }),
          }),
        ),
      );
    },
    SucceededDelete: ($) =>
      $.evolve({
        deletingId: null,
        confirmDelete: null,
        feedback: {
          tone: "success" as const,
          message: "Image permanently deleted.",
        },
      }),
    FailedDelete: ($, { reason }) =>
      $.evolve({
        deletingId: null,
        confirmDelete: null,
        feedback: {
          tone: "danger" as const,
          message: editorMessages[reason],
        },
      }),
    ClickedPreviousPage: ($) => $.evolve({ offset: Math.max(0, $.model.offset - IMAGE_PAGE_SIZE) }),
    ClickedNextPage: ($) => {
      const nextOffset = $.model.offset + IMAGE_PAGE_SIZE;

      if (nextOffset > MAX_IMAGE_OFFSET) {
        return $.model;
      }

      return $.evolve({ offset: nextOffset });
    },
    ClickedReturnToFirstPage: ($) => $.evolve({ offset: 0 }),
    ClickedRetry: ($) =>
      $.run(RetryImagesCommand.make({ offset: $.model.offset }).pipe(Command.asNoop)),
  },
  view: (h, model) => {
    const imagesQuery = h.queries.images;
    const isWaiting = AsyncResult.isWaiting(imagesQuery);
    const isBusy = model.uploading || model.deletingId !== null;
    const deleteTarget = model.confirmDelete;

    return h.section
      .class("library")
      .pipe(sx(stylex.attrs(styles.library)))
      .attr("aria-label", "Image library")
      .children(
        FileDropzone(h, {
          accept: ACCEPTED_IMAGE_TYPES,
          multiple: false,
          maxSize: MAX_IMAGE_BYTE_SIZE,
          disabled: isBusy,
          title: model.uploading ? "Uploading image…" : "Drop an image here to upload",
          description:
            "JPEG, PNG, WebP or GIF · Up to 10 MiB. New images remain private until referenced by a published entry.",
          buttonLabel: model.uploading ? "Uploading…" : "Choose image",
          onPicked: (files) => ImageLibraryMessage.PickedFiles({ files }),
          onRejected: (_files, reason) => ImageLibraryMessage.RejectedFiles({ reason }),
        }),
        isBusy &&
          h.p
            .pipe(sx(stylex.attrs(styles.statusText)))
            .attr("role", "status")
            .children(model.uploading ? "Uploading image…" : "Deleting image…"),
        model.feedback !== null &&
          FeedbackBanner(h, {
            tone: model.feedback.tone,
            role: model.feedback.tone === "danger" ? "alert" : "status",
            message: model.feedback.message,
          }),
        AsyncResult.isInitial(imagesQuery)
          ? h.p
              .pipe(sx(stylex.attrs(styles.statusText)))
              .attr("role", "status")
              .children("Loading images…")
          : AsyncResult.isFailure(imagesQuery)
            ? FeedbackBanner(h, {
                tone: "danger",
                role: "alert",
                message: libraryErrorMessage(Cause.findErrorOption(imagesQuery.cause)),
                detail: "Check your connection and try again.",
                retryLabel: "Try again",
                onRetry: ImageLibraryMessage.ClickedRetry(),
              })
            : imagesQuery.value.items.length === 0
              ? h.div.pipe(sx(stylex.attrs(styles.emptyCard))).children(
                  h.h2
                    .pipe(sx(stylex.attrs(styles.emptyHeading)))
                    .children(model.offset > 0 ? "This page is empty" : "No images yet"),
                  h.p
                    .pipe(sx(stylex.attrs(styles.emptyBody)))
                    .children(
                      model.offset > 0
                        ? "The image library may have changed since your last request."
                        : "Upload a JPEG, PNG, WebP, or GIF image above.",
                    ),
                  model.offset > 0 &&
                    h.div.pipe(sx(stylex.attrs(styles.emptyAction))).children(
                      Button(h, {
                        variant: "secondary",
                        size: "sm",
                        onPress: ImageLibraryMessage.ClickedReturnToFirstPage(),
                      }).children("Return to first page"),
                    ),
                )
              : [
                  h.ul.pipe(sx(stylex.attrs(styles.grid))).children(
                    imagesQuery.value.items.map((image) => {
                      const isDeleting = image.state === "deleting";

                      return h.li
                        .key(image.id)
                        .pipe(sx(stylex.attrs(styles.card)))
                        .children(
                          h.div.pipe(sx(stylex.attrs(styles.previewFrame))).children(
                            isDeleting
                              ? StatusBadge(h, { tone: "danger", label: "Deletion pending" })
                              : h.img.pipe(sx(stylex.attrs(styles.thumbnail))).attrs({
                                  src: image.url,
                                  alt: "",
                                  loading: "lazy",
                                }),
                          ),
                          h.div
                            .pipe(sx(stylex.attrs(styles.meta)))
                            .children(
                              h.p
                                .pipe(sx(stylex.attrs(styles.metaLine)))
                                .children(
                                  `${image.mediaType} · ${image.width} × ${image.height} · ${formatByteSize(image.bytes)}`,
                                ),
                              h.p.pipe(sx(stylex.attrs(styles.identity))).children(image.id),
                            ),
                          h.div.pipe(sx(stylex.attrs(styles.cardActions))).children(
                            Button(h, {
                              variant: isDeleting ? "danger" : "secondary",
                              size: "sm",
                              fullWidth: true,
                              props: {
                                disabled: isBusy,
                                focusableWhenDisabled: true,
                              },
                              onPress: ImageLibraryMessage.ClickedDelete({ image }),
                            }).children(
                              TrashIcon(h, { size: 14 }),
                              isDeleting ? "Retry deletion" : "Delete image",
                            ),
                          ),
                        );
                    }),
                  ),
                  h.nav
                    .pipe(sx(stylex.attrs(styles.pagination)))
                    .attr("aria-label", "Image pages")
                    .children(
                      h.p
                        .pipe(sx(stylex.attrs(styles.paginationSummary)))
                        .attr("role", "status")
                        .children(
                          `${imagesQuery.value.offset + 1}–${imagesQuery.value.offset + imagesQuery.value.items.length} of ${imagesQuery.value.total} images${isWaiting ? " · Refreshing…" : ""}`,
                        ),
                      h.div.pipe(sx(stylex.attrs(styles.paginationActions))).children(
                        Button(h, {
                          variant: "secondary",
                          size: "sm",
                          props: {
                            disabled: model.offset === 0 || isWaiting,
                            focusableWhenDisabled: true,
                          },
                          onPress: ImageLibraryMessage.ClickedPreviousPage(),
                        }).children(ChevronLeftIcon(h, { size: 14 }), "Previous images"),
                        Button(h, {
                          variant: "secondary",
                          size: "sm",
                          props: {
                            disabled:
                              model.offset + IMAGE_PAGE_SIZE >= imagesQuery.value.total ||
                              model.offset + IMAGE_PAGE_SIZE > MAX_IMAGE_OFFSET ||
                              isWaiting,
                            focusableWhenDisabled: true,
                          },
                          onPress: ImageLibraryMessage.ClickedNextPage(),
                        }).children("Next images", ChevronRightIcon(h, { size: 14 })),
                      ),
                    ),
                ],
        ConfirmDialog(h, {
          key: "confirm-delete-image",
          open: deleteTarget !== null,
          busy: model.deletingId !== null,
          title:
            deleteTarget?.state === "deleting"
              ? "Retry permanent deletion?"
              : "Permanently delete this image?",
          description:
            "This cannot be undone. Saved drafts or published entries that reference this image will block deletion.",
          confirmLabel:
            model.deletingId !== null
              ? "Deleting…"
              : deleteTarget?.state === "deleting"
                ? "Retry deletion"
                : "Delete permanently",
          confirmTone: "danger",
          onConfirm: ImageLibraryMessage.ConfirmedDelete(),
          onCancel: ImageLibraryMessage.CancelledDelete(),
        }),
      );
  },
});
