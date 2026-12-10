import * as stylex from "@stylexjs/stylex";
import { colors, shadows } from "./tokens.stylex.ts";

/** Studio Paper — warm editorial light palette. */
export const lightColors = stylex.createTheme(colors, {
  bg: "oklch(97.8% 0.006 82)",
  bgSubtle: "oklch(95.2% 0.008 80)",
  surface: "oklch(100% 0 0)",
  surfaceRaised: "oklch(99.2% 0.004 82)",
  selection: "oklch(53% 0.165 40 / 0.14)",
  overlay: "oklch(16% 0.01 65 / 0.42)",

  fg: "oklch(19% 0.012 65)",
  fgMuted: "oklch(45% 0.012 65)",
  fgSubtle: "oklch(54% 0.01 68)",

  rule: "oklch(20% 0.012 65 / 0.12)",
  ruleStrong: "oklch(20% 0.012 65 / 0.24)",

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

export const lightShadows = stylex.createTheme(shadows, {
  sm: "0 1px 2px oklch(15% 0.01 65 / 0.06)",
  md: "0 6px 18px oklch(15% 0.01 65 / 0.09), 0 1px 3px oklch(15% 0.01 65 / 0.06)",
  lg: "0 18px 42px oklch(15% 0.01 65 / 0.16), 0 2px 8px oklch(15% 0.01 65 / 0.08)",
});

/** Studio Graphite — deep charcoal and warm orange dark palette. */
export const darkColors = stylex.createTheme(colors, {
  bg: "oklch(18.5% 0.004 68)",
  bgSubtle: "oklch(16% 0.004 68)",
  surface: "oklch(21.5% 0.005 68)",
  surfaceRaised: "oklch(24.5% 0.006 68)",
  selection: "oklch(76% 0.15 55 / 0.18)",
  overlay: "oklch(8% 0.004 68 / 0.68)",

  fg: "oklch(95.5% 0.006 78)",
  fgMuted: "oklch(74% 0.008 72)",
  fgSubtle: "oklch(62% 0.008 70)",

  rule: "oklch(95% 0.006 75 / 0.12)",
  ruleStrong: "oklch(95% 0.006 75 / 0.24)",

  accent: "oklch(76% 0.15 55)",
  accentHover: "oklch(81% 0.145 58)",
  accentSubtle: "oklch(76% 0.15 55 / 0.15)",
  accentInk: "oklch(17% 0.01 65)",

  success: "oklch(74% 0.135 152)",
  successSubtle: "oklch(74% 0.135 152 / 0.15)",

  changed: "oklch(80% 0.14 78)",
  changedSubtle: "oklch(80% 0.14 78 / 0.16)",

  danger: "oklch(68% 0.17 24)",
  dangerHover: "oklch(74% 0.165 24)",
  dangerSubtle: "oklch(68% 0.17 24 / 0.16)",
  dangerInk: "oklch(15% 0.01 24)",

  focusRing: "oklch(76% 0.15 55)",
});

export const darkShadows = stylex.createTheme(shadows, {
  sm: "0 1px 2px oklch(0% 0 0 / 0.3)",
  md: "0 8px 22px oklch(0% 0 0 / 0.42), 0 1px 3px oklch(0% 0 0 / 0.28)",
  lg: "0 20px 48px oklch(0% 0 0 / 0.58), 0 2px 10px oklch(0% 0 0 / 0.36)",
});

export const lightTheme = [lightColors, lightShadows] as const;

export const darkTheme = [darkColors, darkShadows] as const;
