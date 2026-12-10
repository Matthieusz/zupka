import * as stylex from "@stylexjs/stylex";
import type { Html } from "@effect/ui/html";
import { sx } from "../design/sx.ts";
import { colors } from "../design/tokens.stylex.ts";

export type WordmarkSize = "sm" | "md" | "lg";

export interface WordmarkOptions {
  readonly size?: WordmarkSize | undefined;
  readonly decorative?: boolean | undefined;
}

const styles = stylex.create({
  wordmark: {
    display: "block",
    blockSize: "auto",
    overflow: "visible",
    color: colors.fg,
  },
  sm: {
    inlineSize: "4.75rem",
  },
  md: {
    inlineSize: "5.75rem",
  },
  lg: {
    inlineSize: "7.5rem",
  },
  accent: {
    color: colors.accent,
  },
});

/** Zupka soup-bowl inline SVG wordmark adapted for both light and dark editorial themes. */
export const Wordmark = <Msg>(h: Html.H<Msg>, options: WordmarkOptions = {}) => {
  const size = options.size ?? "md";
  const decorative = options.decorative === true;

  return h.svg
    .pipe(sx(stylex.attrs(styles.wordmark, styles[size])))
    .attrs({
      viewBox: "0 0 142 44",
      fill: "none",
      role: decorative ? undefined : "img",
      "aria-label": decorative ? undefined : "Zupka",
      "aria-hidden": decorative ? "true" : undefined,
    })
    .children(
      h.g
        .attrs({
          stroke: "currentColor",
          "stroke-width": "4.5",
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
        })
        .children(
          h.path.attr("d", "M5 10h21L5 33h21"),
          h.path
            .pipe(sx(stylex.attrs(styles.accent)))
            .attr("d", "M35 19h24c-1 9-5 14-12 14s-11-5-12-14Z"),
          h.path.pipe(sx(stylex.attrs(styles.accent))).attrs({
            d: "M43 13c-4-4 4-5 0-9m9 9c-4-4 4-5 0-9",
            "stroke-width": "1.8",
          }),
          h.path.attr("d", "M69 20v20m0-16c3-7 15-6 15 2s-12 10-15 3"),
          h.path.attr("d", "M95 8v25m13-13L96 28m6-5 8 10"),
          h.path.attr("d", "M134 22c-5-6-16-3-16 5s11 10 16 3m0-10v13"),
        ),
    );
};
