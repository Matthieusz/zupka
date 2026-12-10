import * as stylex from "@stylexjs/stylex";
import type { View } from "@effect/ui";
import type { Html } from "@effect/ui/html";
import { Collapsible } from "@effect/ui-kit";
import { sx } from "../design/sx.ts";
import { colors, controls, fonts, fontSizes, radii, space } from "../design/tokens.stylex.ts";
import { ChevronDownIcon, ChevronRightIcon } from "./icons.ts";

export type DisclosureChildren<Msg> = View.Input<Msg, never>;

export interface DisclosureOptions<Msg> {
  readonly key?: string | undefined;
  readonly open: boolean;
  readonly disabled?: boolean | undefined;
  readonly keepMounted?: boolean | "css" | undefined;
  readonly label: string;
  readonly onToggle: (open: boolean) => NoInfer<Msg>;
  readonly children: DisclosureChildren<Msg>;
}

const styles = stylex.create({
  root: {
    display: "flex",
    flexDirection: "column",
    gap: space["2"],
  },
  trigger: {
    display: "inline-flex",
    alignItems: "center",
    gap: space["2"],
    alignSelf: "flex-start",
    minBlockSize: controls.heightSm,
    paddingBlock: space["1"],
    paddingInline: space["2"],
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "transparent",
    borderRadius: radii.sm,
    backgroundColor: {
      default: "transparent",
      "@media (hover: hover)": {
        default: "transparent",
        ":hover": colors.bgSubtle,
      },
    },
    color: {
      default: colors.fgMuted,
      "@media (hover: hover)": {
        default: colors.fgMuted,
        ":hover": colors.fg,
      },
    },
    fontFamily: fonts.ui,
    fontSize: fontSizes.xs,
    fontWeight: 500,
    cursor: "pointer",
    ":focus-visible": {
      outline: `2px solid ${colors.focusRing}`,
      outlineOffset: "2px",
    },
  },
  triggerOpen: {
    color: colors.fg,
  },
  triggerDisabled: {
    opacity: 0.5,
    cursor: "not-allowed",
  },
  panel: {
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: colors.rule,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    padding: space["4"],
  },
});

export const Disclosure = <Msg>(h: Html.H<Msg>, options: DisclosureOptions<Msg>) =>
  Collapsible(h, {
    key: options.key,
    props: {
      open: options.open,
      disabled: options.disabled,
      keepMounted: options.keepMounted,
    },
    onEmit: {
      Toggled: ({ open }) => options.onToggle(open),
      Settled: () => undefined,
    },
    view: (collapsible) =>
      collapsible
        .root(h.div.pipe(sx(stylex.attrs(styles.root))))
        .children(
          collapsible
            .trigger(
              h.button.pipe(
                sx(
                  stylex.attrs(
                    styles.trigger,
                    collapsible.open && styles.triggerOpen,
                    collapsible.disabled && styles.triggerDisabled,
                  ),
                ),
              ),
            )
            .children(
              collapsible.open
                ? ChevronDownIcon(h, { size: 14 })
                : ChevronRightIcon(h, { size: 14 }),
              options.label,
            ),
          collapsible.panel(h.div.pipe(sx(stylex.attrs(styles.panel))))?.children(options.children),
        ),
  });
