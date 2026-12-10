import * as stylex from "@stylexjs/stylex";
import type { View } from "@effect/ui";
import type { Html } from "@effect/ui/html";
import { Tabs, type TabsOrientation } from "@effect/ui-kit";
import { sx } from "../design/sx.ts";
import { colors, controls, fonts, fontSizes, radii, space } from "../design/tokens.stylex.ts";

export type TabPanelInput<Msg> = View.Input<Msg, never>;

export interface TabItem<V extends string, Msg> {
  readonly value: V;
  readonly label: string;
  readonly disabled?: boolean | undefined;
  readonly keepMounted?: boolean | undefined;
  readonly panel: TabPanelInput<Msg>;
}

export interface TabsControlOptions<V extends string, Msg> {
  readonly key?: string | undefined;
  readonly value: V | null;
  readonly tabs: ReadonlyArray<TabItem<V, Msg>>;
  readonly orientation?: TabsOrientation | undefined;
  readonly activateOnFocus?: boolean | undefined;
  readonly keepMounted?: boolean | undefined;
  readonly ariaLabel?: string | undefined;
  readonly onSelect: (value: V) => NoInfer<Msg>;
}

const styles = stylex.create({
  root: {
    display: "flex",
    flexDirection: "column",
    gap: space["4"],
  },
  list: {
    position: "relative",
    display: "flex",
    alignItems: "center",
    gap: space["1"],
    borderBlockEndWidth: "1px",
    borderBlockEndStyle: "solid",
    borderBlockEndColor: colors.rule,
  },
  tab: {
    position: "relative",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    minBlockSize: controls.heightSm,
    paddingBlock: space["2"],
    paddingInline: space["3"],
    marginBlockEnd: "-1px",
    borderBlockEndWidth: "2px",
    borderBlockEndStyle: "solid",
    borderBlockEndColor: "transparent",
    borderStartStartRadius: radii.sm,
    borderStartEndRadius: radii.sm,
    fontFamily: fonts.ui,
    fontSize: fontSizes.sm,
    fontWeight: 500,
    color: {
      default: colors.fgMuted,
      "@media (hover: hover)": {
        default: colors.fgMuted,
        ":hover": colors.fg,
      },
    },
    cursor: "pointer",
    ":focus-visible": {
      outline: `2px solid ${colors.focusRing}`,
      outlineOffset: "-2px",
    },
  },
  tabActive: {
    color: colors.fg,
    borderBlockEndColor: colors.accent,
  },
  tabDisabled: {
    opacity: 0.45,
    cursor: "not-allowed",
  },
  panel: {
    outline: "none",
    ":focus-visible": {
      outline: `2px solid ${colors.focusRing}`,
      outlineOffset: "2px",
      borderRadius: radii.sm,
    },
  },
});

export const TabsControl = <V extends string, Msg>(
  h: Html.H<Msg>,
  options: TabsControlOptions<V, Msg>,
) =>
  Tabs(h, {
    key: options.key,
    props: {
      value: options.value,
      tabs: options.tabs.map((tab) => ({
        value: tab.value,
        disabled: tab.disabled,
        keepMounted: tab.keepMounted,
      })),
      orientation: options.orientation,
      activateOnFocus: options.activateOnFocus,
      keepMounted: options.keepMounted,
    },
    onEmit: {
      Selected: ({ value }) => {
        const matched = options.tabs.find((tab) => tab.value === value);

        return matched === undefined ? undefined : options.onSelect(matched.value);
      },
    },
    view: (tabs) =>
      tabs.root(h.div.pipe(sx(stylex.attrs(styles.root)))).children(
        tabs
          .list(h.div.pipe(sx(stylex.attrs(styles.list))).attr("aria-label", options.ariaLabel))
          .children(
            options.tabs.map((tab) => {
              const active = options.value === tab.value;

              return tabs
                .tab({
                  element: h.button.pipe(
                    sx(
                      stylex.attrs(
                        styles.tab,
                        active && styles.tabActive,
                        tab.disabled === true && styles.tabDisabled,
                      ),
                    ),
                  ),
                  value: tab.value,
                })
                .children(tab.label);
            }),
          ),
        options.tabs.map((tab) =>
          tabs
            .panel({
              element: h.div.pipe(sx(stylex.attrs(styles.panel))),
              value: tab.value,
            })
            ?.children(tab.panel),
        ),
      ),
  });
