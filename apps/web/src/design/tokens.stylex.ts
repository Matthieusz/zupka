import * as stylex from "@stylexjs/stylex";

export const colors = stylex.defineVars({
  // Surfaces
  bg: "oklch(97.8% 0.006 82)",
  bgSubtle: "oklch(95.2% 0.008 80)",
  surface: "oklch(100% 0 0)",
  surfaceRaised: "oklch(99.2% 0.004 82)",
  selection: "oklch(53% 0.165 40 / 0.14)",
  overlay: "oklch(16% 0.01 65 / 0.42)",

  // Ink
  fg: "oklch(19% 0.012 65)",
  fgMuted: "oklch(45% 0.012 65)",
  fgSubtle: "oklch(54% 0.01 68)",

  // Hairlines
  rule: "oklch(20% 0.012 65 / 0.12)",
  ruleStrong: "oklch(20% 0.012 65 / 0.24)",

  // Accent & semantic status
  accent: "oklch(53% 0.165 40)",
  accentHover: "oklch(47% 0.165 40)",
  accentSubtle: "oklch(53% 0.165 40 / 0.1)",
  accentInk: "oklch(99% 0.004 80)",

  success: "oklch(46% 0.125 152)",
  successSubtle: "oklch(46% 0.125 152 / 0.11)",

  changed: "oklch(55% 0.145 72)",
  changedSubtle: "oklch(55% 0.145 72 / 0.12)",

  danger: "oklch(49% 0.175 24)",
  dangerHover: "oklch(43% 0.175 24)",
  dangerSubtle: "oklch(49% 0.175 24 / 0.1)",
  dangerInk: "oklch(99% 0.004 80)",

  focusRing: "oklch(53% 0.165 40)",
});

export const shadows = stylex.defineVars({
  sm: "0 1px 2px oklch(15% 0.01 65 / 0.06)",
  md: "0 6px 18px oklch(15% 0.01 65 / 0.09), 0 1px 3px oklch(15% 0.01 65 / 0.06)",
  lg: "0 18px 42px oklch(15% 0.01 65 / 0.16), 0 2px 8px oklch(15% 0.01 65 / 0.08)",
});

export const fonts = stylex.defineVars({
  editorial: '"Newsreader Variable", Georgia, "Times New Roman", serif',
  ui: '"Inter Variable", ui-sans-serif, system-ui, -apple-system, sans-serif',
  mono: '"JetBrains Mono Variable", ui-monospace, SFMono-Regular, Menlo, monospace',
});

export const fontSizes = stylex.defineVars({
  xs: "0.75rem",
  sm: "0.8125rem",
  base: "0.9375rem",
  md: "1.0625rem",
  lg: "1.25rem",
  xl: "1.5rem",
  "2xl": "2rem",
  "3xl": "2.5rem",
});

export const lineHeights = stylex.defineVars({
  tight: "1.2",
  snug: "1.35",
  normal: "1.5",
  editorial: "1.7",
});

export const measure = stylex.defineVars({
  reading: "70ch",
  narrow: "58ch",
  sidebar: "16.25rem",
});

export const space = stylex.defineVars({
  "1": "0.25rem",
  "2": "0.5rem",
  "3": "0.75rem",
  "4": "1rem",
  "5": "1.25rem",
  "6": "1.5rem",
  "8": "2rem",
  "10": "2.5rem",
  "12": "3rem",
});

export const radii = stylex.defineVars({
  sm: "0.3125rem",
  md: "0.5rem",
  lg: "0.75rem",
  pill: "9999px",
});

export const controls = stylex.defineVars({
  heightSm: "2rem",
  heightMd: "2.375rem",
  heightLg: "2.75rem",
  minTouchTarget: "44px",
});
