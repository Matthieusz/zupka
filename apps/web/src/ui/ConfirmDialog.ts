import * as stylex from "@stylexjs/stylex";
import type { Html } from "@effect/ui/html";
import { AlertDialog } from "@effect/ui-kit";
import { sx } from "../design/sx.ts";
import {
  colors,
  fonts,
  fontSizes,
  lineHeights,
  radii,
  shadows,
  space,
} from "../design/tokens.stylex.ts";
import { Button } from "./Button.ts";

export type ConfirmTone = "primary" | "danger";

export interface ConfirmDialogOptions<Msg> {
  readonly key?: string | undefined;
  readonly open: boolean;
  readonly title: string;
  readonly description: string;
  readonly confirmLabel: string;
  readonly cancelLabel?: string | undefined;
  readonly confirmTone?: ConfirmTone | undefined;
  readonly busy?: boolean | undefined;
  readonly onConfirm: NoInfer<Msg>;
  readonly onCancel: NoInfer<Msg>;
}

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
    padding: space["4"],
    overflowY: "auto",
  },
  popup: {
    position: "relative",
    inlineSize: "100%",
    maxInlineSize: "27rem",
    padding: space["6"],
    borderRadius: radii.lg,
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: colors.ruleStrong,
    backgroundColor: colors.surfaceRaised,
    color: colors.fg,
    boxShadow: shadows.lg,
    display: "flex",
    flexDirection: "column",
    gap: space["3"],
  },
  title: {
    margin: 0,
    fontFamily: fonts.editorial,
    fontSize: fontSizes.xl,
    fontWeight: 600,
    lineHeight: lineHeights.tight,
    color: colors.fg,
  },
  description: {
    margin: 0,
    fontFamily: fonts.ui,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.normal,
    color: colors.fgMuted,
  },
  actions: {
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    gap: space["2"],
    marginBlockStart: space["3"],
  },
});

/** Modal confirmation dialog wrapping `@effect/ui-kit` `AlertDialog` (replaces `window.confirm`). */
export const ConfirmDialog = <Msg>(h: Html.H<Msg>, options: ConfirmDialogOptions<Msg>) => {
  const busy = options.busy === true;
  const confirmTone = options.confirmTone ?? "danger";
  const cancelLabel = options.cancelLabel ?? "Cancel";

  return AlertDialog(h, {
    key: options.key,
    props: {
      open: options.open,
    },
    onEmit: {
      RequestedOpen: () => undefined,
      RequestedClose: () => (busy ? undefined : options.onCancel),
      Settled: () => undefined,
    },
    view: (alertDialog) =>
      alertDialog.portal(h.div.pipe(sx(stylex.attrs(styles.portal))))?.children(
        alertDialog.backdrop(h.div.pipe(sx(stylex.attrs(styles.backdrop)))),
        alertDialog.viewport(h.div.pipe(sx(stylex.attrs(styles.viewport)))).children(
          alertDialog.popup(h.div.pipe(sx(stylex.attrs(styles.popup)))).children(
            alertDialog.title(h.h2.pipe(sx(stylex.attrs(styles.title)))).children(options.title),
            alertDialog
              .description(h.p.pipe(sx(stylex.attrs(styles.description))))
              .children(options.description),
            h.div.pipe(sx(stylex.attrs(styles.actions))).children(
              Button(h, {
                element: alertDialog.initialFocus(alertDialog.close(h.button)),
                variant: "secondary",
                props: { disabled: busy, focusableWhenDisabled: true },
              }).children(cancelLabel),
              Button(h, {
                variant: confirmTone,
                props: { disabled: busy, focusableWhenDisabled: true },
                onPress: options.onConfirm,
              }).children(options.confirmLabel),
            ),
          ),
        ),
      ) ?? h.text(""),
  });
};
