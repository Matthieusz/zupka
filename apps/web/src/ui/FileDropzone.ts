import * as stylex from "@stylexjs/stylex";
import type { Html } from "@effect/ui/html";
import { FileDrop, type FileDropProps, type FileDropRejectReason } from "@effect/ui-kit";
import { sx } from "../design/sx.ts";
import { colors, fonts, fontSizes, lineHeights, radii, space } from "../design/tokens.stylex.ts";
import { Button } from "./Button.ts";
import { UploadIcon } from "./icons.ts";

export interface FileDropzoneOptions<Msg> {
  readonly key?: string | undefined;
  readonly accept?: ReadonlyArray<string> | undefined;
  readonly multiple?: boolean | undefined;
  readonly maxSize?: FileDropProps["maxSize"] | undefined;
  readonly disabled?: boolean | undefined;
  readonly title: string;
  readonly description?: string | undefined;
  readonly buttonLabel: string;
  readonly onPicked: (files: ReadonlyArray<File>) => NoInfer<Msg>;
  readonly onRejected?: (files: ReadonlyArray<File>, reason: FileDropRejectReason) => NoInfer<Msg>;
}

const styles = stylex.create({
  root: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: space["3"],
    paddingBlock: space["8"],
    paddingInline: space["6"],
    borderWidth: "1px",
    borderStyle: "dashed",
    borderColor: colors.ruleStrong,
    borderRadius: radii.lg,
    backgroundColor: colors.bgSubtle,
    textAlign: "center",
    transitionProperty: "border-color, background-color",
    transitionDuration: "120ms",
    transitionTimingFunction: "ease",
  },
  dragOver: {
    borderStyle: "solid",
    borderColor: colors.accent,
    backgroundColor: colors.accentSubtle,
  },
  disabled: {
    opacity: 0.6,
  },
  iconBadge: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    inlineSize: "2.5rem",
    blockSize: "2.5rem",
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: colors.rule,
    color: colors.accent,
  },
  copy: {
    display: "flex",
    flexDirection: "column",
    gap: space["1"],
    maxInlineSize: "30rem",
  },
  title: {
    margin: 0,
    fontFamily: fonts.ui,
    fontSize: fontSizes.sm,
    fontWeight: 500,
    color: colors.fg,
  },
  description: {
    margin: 0,
    fontFamily: fonts.ui,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.normal,
    color: colors.fgMuted,
  },
});

export const FileDropzone = <Msg>(h: Html.H<Msg>, options: FileDropzoneOptions<Msg>) =>
  FileDrop(h, {
    key: options.key,
    props: {
      accept: options.accept,
      multiple: options.multiple,
      maxSize: options.maxSize,
      disabled: options.disabled,
    },
    onEmit: {
      Picked: ({ files }) => options.onPicked(files),
      Rejected: ({ files, reason }) =>
        options.onRejected === undefined ? undefined : options.onRejected(files, reason),
    },
    view: (fileDrop) =>
      fileDrop
        .root(
          h.div.pipe(
            sx(
              stylex.attrs(
                styles.root,
                fileDrop.dragOver && styles.dragOver,
                fileDrop.disabled && styles.disabled,
              ),
            ),
          ),
        )
        .children(
          h.span.pipe(sx(stylex.attrs(styles.iconBadge))).children(UploadIcon(h, { size: 18 })),
          h.div
            .pipe(sx(stylex.attrs(styles.copy)))
            .children(
              h.p.pipe(sx(stylex.attrs(styles.title))).children(options.title),
              options.description !== undefined &&
                h.p.pipe(sx(stylex.attrs(styles.description))).children(options.description),
            ),
          Button(h, {
            element: fileDrop.trigger(h.button),
            variant: "primary",
            props: { disabled: fileDrop.disabled },
          }).children(options.buttonLabel),
        ),
  });
