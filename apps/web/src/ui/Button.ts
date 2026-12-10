import * as stylex from "@stylexjs/stylex";
import type { Html } from "@effect/ui/html";
import { Button as KitButton, type ButtonElement, type ButtonProps } from "@effect/ui-kit";
import { sx } from "../design/sx.ts";
import { colors, controls, fonts, fontSizes, radii, space } from "../design/tokens.stylex.ts";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

export type ButtonSize = "sm" | "md" | "lg";

export interface StyledButtonOptions<Msg, R = never> {
  readonly variant?: ButtonVariant | undefined;
  readonly size?: ButtonSize | undefined;
  readonly fullWidth?: boolean | undefined;
  readonly element?: ButtonElement<Msg, R> | undefined;
  readonly props?: ButtonProps | undefined;
  readonly onPress?: NoInfer<Msg> | undefined;
  readonly xstyle?: stylex.StyleXStyles | undefined;
}

const styles = stylex.create({
  base: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: space["2"],
    fontFamily: fonts.ui,
    fontWeight: 500,
    lineHeight: 1,
    whiteSpace: "nowrap",
    textDecoration: "none",
    borderWidth: "1px",
    borderStyle: "solid",
    borderRadius: radii.md,
    cursor: "pointer",
    userSelect: "none",
    transitionProperty: "background-color, border-color, color, opacity",
    transitionDuration: "120ms",
    transitionTimingFunction: "ease",
    ":focus-visible": {
      outline: `2px solid ${colors.focusRing}`,
      outlineOffset: "2px",
    },
  },
  sm: {
    minBlockSize: controls.heightSm,
    paddingInline: space["3"],
    fontSize: fontSizes.xs,
  },
  md: {
    minBlockSize: controls.heightMd,
    paddingInline: space["4"],
    fontSize: fontSizes.sm,
  },
  lg: {
    minBlockSize: controls.heightLg,
    paddingInline: space["5"],
    fontSize: fontSizes.base,
  },
  fullWidth: {
    inlineSize: "100%",
  },
  primary: {
    backgroundColor: {
      default: colors.accent,
      "@media (hover: hover)": {
        default: colors.accent,
        ":hover": colors.accentHover,
      },
    },
    borderColor: "transparent",
    color: colors.accentInk,
  },
  secondary: {
    backgroundColor: {
      default: colors.surface,
      "@media (hover: hover)": {
        default: colors.surface,
        ":hover": colors.bgSubtle,
      },
    },
    borderColor: {
      default: colors.ruleStrong,
      "@media (hover: hover)": {
        default: colors.ruleStrong,
        ":hover": colors.fgSubtle,
      },
    },
    color: colors.fg,
  },
  ghost: {
    backgroundColor: {
      default: "transparent",
      "@media (hover: hover)": {
        default: "transparent",
        ":hover": colors.accentSubtle,
      },
    },
    borderColor: "transparent",
    color: {
      default: colors.fgMuted,
      "@media (hover: hover)": {
        default: colors.fgMuted,
        ":hover": colors.fg,
      },
    },
  },
  danger: {
    backgroundColor: {
      default: colors.danger,
      "@media (hover: hover)": {
        default: colors.danger,
        ":hover": colors.dangerHover,
      },
    },
    borderColor: "transparent",
    color: colors.dangerInk,
  },
  disabled: {
    opacity: 0.52,
    cursor: "not-allowed",
  },
});

export const Button = <Msg, R = never>(
  h: Pick<Html.H<Msg>, "button">,
  options: StyledButtonOptions<Msg, R> = {},
): ButtonElement<Msg, R> => {
  const variant = options.variant ?? "secondary";
  const size = options.size ?? "md";
  const disabled = options.props?.disabled === true;

  return KitButton(h, {
    element: options.element,
    props: options.props,
    onPress: options.onPress,
  }).pipe(
    sx(
      stylex.attrs(
        styles.base,
        styles[size],
        styles[variant],
        options.fullWidth === true && styles.fullWidth,
        disabled && styles.disabled,
        options.xstyle,
      ),
    ),
  );
};
