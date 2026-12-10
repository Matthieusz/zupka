import * as stylex from "@stylexjs/stylex";
import type { Html } from "@effect/ui/html";
import { sx } from "../design/sx.ts";
import { colors, fonts, fontSizes, lineHeights, radii, space } from "../design/tokens.stylex.ts";
import { Button } from "./Button.ts";
import { AlertCircleIcon, CheckIcon, InfoIcon } from "./icons.ts";

export type FeedbackTone = "info" | "success" | "warning" | "danger";

export interface FeedbackBannerOptions<Msg> {
  readonly tone: FeedbackTone;
  readonly message: string;
  readonly detail?: string | undefined;
  readonly role?: "status" | "alert" | undefined;
  readonly retryLabel?: string | undefined;
  readonly onRetry?: NoInfer<Msg> | undefined;
  readonly retryDisabled?: boolean | undefined;
}

const styles = stylex.create({
  banner: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space["3"],
    paddingBlock: space["3"],
    paddingInline: space["4"],
    borderWidth: "1px",
    borderStyle: "solid",
    borderRadius: radii.md,
    fontFamily: fonts.ui,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.snug,
  },
  body: {
    display: "flex",
    alignItems: "flex-start",
    gap: space["3"],
    flexGrow: 1,
  },
  icon: {
    display: "inline-flex",
    marginBlockStart: "0.1rem",
    flexShrink: 0,
  },
  copy: {
    display: "flex",
    flexDirection: "column",
    gap: space["1"],
  },
  message: {
    margin: 0,
    fontWeight: 500,
    color: colors.fg,
  },
  detail: {
    margin: 0,
    fontSize: fontSizes.xs,
    color: colors.fgMuted,
  },
  info: {
    backgroundColor: colors.bgSubtle,
    borderColor: colors.ruleStrong,
    color: colors.fgMuted,
  },
  success: {
    backgroundColor: colors.successSubtle,
    borderColor: colors.success,
    color: colors.success,
  },
  warning: {
    backgroundColor: colors.changedSubtle,
    borderColor: colors.changed,
    color: colors.changed,
  },
  danger: {
    backgroundColor: colors.dangerSubtle,
    borderColor: colors.danger,
    color: colors.danger,
  },
});

const iconFor = <Msg>(h: Html.H<Msg>, tone: FeedbackTone) => {
  switch (tone) {
    case "success":
      return CheckIcon(h, { size: 16 });
    case "warning":
    case "danger":
      return AlertCircleIcon(h, { size: 16 });
    case "info":
      return InfoIcon(h, { size: 16 });
  }
};

export const FeedbackBanner = <Msg>(h: Html.H<Msg>, options: FeedbackBannerOptions<Msg>) => {
  const role =
    options.role ?? (options.tone === "danger" || options.tone === "warning" ? "alert" : "status");

  return h.div
    .pipe(sx(stylex.attrs(styles.banner, styles[options.tone])))
    .attr("role", role)
    .children(
      h.div
        .pipe(sx(stylex.attrs(styles.body)))
        .children(
          h.span.pipe(sx(stylex.attrs(styles.icon))).children(iconFor(h, options.tone)),
          h.div
            .pipe(sx(stylex.attrs(styles.copy)))
            .children(
              h.p.pipe(sx(stylex.attrs(styles.message))).children(options.message),
              options.detail !== undefined &&
                h.p.pipe(sx(stylex.attrs(styles.detail))).children(options.detail),
            ),
        ),
      options.onRetry !== undefined &&
        Button(h, {
          variant: "secondary",
          size: "sm",
          props: {
            disabled: options.retryDisabled,
            focusableWhenDisabled: true,
          },
          onPress: options.onRetry,
        }).children(options.retryLabel ?? "Retry"),
    );
};
