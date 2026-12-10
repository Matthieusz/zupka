import * as stylex from "@stylexjs/stylex";
import type { Html } from "@effect/ui/html";
import { sx } from "../design/sx.ts";
import { colors, fonts, fontSizes, radii, space } from "../design/tokens.stylex.ts";

export type StatusTone = "draft" | "published" | "changed" | "danger" | "neutral";

export interface StatusBadgeOptions {
  readonly tone: StatusTone;
  readonly label: string;
}

const styles = stylex.create({
  badge: {
    display: "inline-flex",
    alignItems: "center",
    gap: space["2"],
    paddingBlock: "0.2rem",
    paddingInline: "0.55rem",
    borderRadius: radii.pill,
    borderWidth: "1px",
    borderStyle: "solid",
    fontFamily: fonts.ui,
    fontSize: fontSizes.xs,
    fontWeight: 500,
    lineHeight: 1.2,
    whiteSpace: "nowrap",
  },
  dot: {
    display: "inline-block",
    inlineSize: "0.425rem",
    blockSize: "0.425rem",
    borderRadius: radii.pill,
    flexShrink: 0,
  },
  draft: {
    backgroundColor: colors.bgSubtle,
    borderColor: colors.rule,
    color: colors.fgMuted,
  },
  draftDot: {
    backgroundColor: colors.fgSubtle,
  },
  published: {
    backgroundColor: colors.successSubtle,
    borderColor: "transparent",
    color: colors.success,
  },
  publishedDot: {
    backgroundColor: colors.success,
  },
  changed: {
    backgroundColor: colors.changedSubtle,
    borderColor: "transparent",
    color: colors.changed,
  },
  changedDot: {
    backgroundColor: colors.changed,
  },
  danger: {
    backgroundColor: colors.dangerSubtle,
    borderColor: "transparent",
    color: colors.danger,
  },
  dangerDot: {
    backgroundColor: colors.danger,
  },
  neutral: {
    backgroundColor: colors.surface,
    borderColor: colors.rule,
    color: colors.fgMuted,
  },
  neutralDot: {
    backgroundColor: colors.fgMuted,
  },
});

const dotStyleFor = (tone: StatusTone) => {
  switch (tone) {
    case "draft":
      return styles.draftDot;
    case "published":
      return styles.publishedDot;
    case "changed":
      return styles.changedDot;
    case "danger":
      return styles.dangerDot;
    case "neutral":
      return styles.neutralDot;
  }
};

/** Textual status badge with subtle dot indicator (never color-only). */
export const StatusBadge = <Msg>(h: Html.H<Msg>, options: StatusBadgeOptions) =>
  h.span
    .pipe(sx(stylex.attrs(styles.badge, styles[options.tone])))
    .children(
      h.span
        .pipe(sx(stylex.attrs(styles.dot, dotStyleFor(options.tone))))
        .attr("aria-hidden", "true"),
      options.label,
    );
