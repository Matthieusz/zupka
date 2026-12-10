import * as stylex from "@stylexjs/stylex";
import { UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { NavigationLinks, makeToggleGroup } from "@effect/ui-kit";
import { Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { sx } from "../../design/sx.ts";
import {
  colors,
  controls,
  fonts,
  fontSizes,
  lineHeights,
  radii,
  shadows,
  space,
} from "../../design/tokens.stylex.ts";
import { ContentTypesQuery } from "../../queries/ContentTypesQuery.ts";
import { AppRoute } from "../../routing/routes.ts";
import {
  Button,
  FileTextIcon,
  FolderIcon,
  ImagesIcon,
  LogOutIcon,
  MonitorIcon,
  MoonIcon,
  SunIcon,
  Wordmark,
} from "../../ui/index.ts";
import { ThemePreference } from "../theme/theme.ts";

const NARROW = "@media (max-width: 47.999rem)" as const;

const ThemeToggleGroup = makeToggleGroup({ value: ThemePreference });

const THEME_OPTIONS: ReadonlyArray<{
  readonly value: ThemePreference;
  readonly label: string;
}> = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

const THEME_ITEMS = THEME_OPTIONS.map(({ value }) => ({ value }));

const styles = stylex.create({
  rail: {
    display: "flex",
    flexDirection: "column",
    gap: space["6"],
    paddingBlock: space["5"],
    paddingInline: space["3"],
    backgroundColor: colors.bgSubtle,
    borderInlineEndWidth: {
      default: "1px",
      [NARROW]: "0px",
    },
    borderInlineEndStyle: "solid",
    borderInlineEndColor: colors.rule,
    borderBlockEndWidth: {
      default: "0px",
      [NARROW]: "1px",
    },
    borderBlockEndStyle: "solid",
    borderBlockEndColor: colors.rule,
    position: {
      default: "sticky",
      [NARROW]: "static",
    },
    insetBlockStart: 0,
    blockSize: {
      default: "100dvh",
      [NARROW]: "auto",
    },
    overflowY: {
      default: "auto",
      [NARROW]: "visible",
    },
    overscrollBehavior: "contain",
  },
  brandRow: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space["3"],
    paddingInline: space["2"],
  },
  brandLink: {
    display: "inline-flex",
    alignItems: "center",
    textDecoration: "none",
    borderRadius: radii.sm,
    paddingBlock: space["1"],
    ":focus-visible": {
      outline: `2px solid ${colors.focusRing}`,
      outlineOffset: "3px",
    },
  },
  nav: {
    display: "block",
  },
  navList: {
    listStyle: "none",
    margin: 0,
    padding: 0,
    display: {
      default: "grid",
      [NARROW]: "flex",
    },
    flexWrap: {
      default: null,
      [NARROW]: "wrap",
    },
    gap: space["1"],
  },
  navItem: {
    margin: 0,
    padding: 0,
  },
  navLink: {
    display: "flex",
    alignItems: "center",
    gap: space["2"],
    minBlockSize: controls.heightMd,
    paddingBlock: space["2"],
    paddingInline: space["3"],
    borderRadius: radii.md,
    textDecoration: "none",
    fontFamily: fonts.ui,
    fontSize: fontSizes.sm,
    fontWeight: 450,
    lineHeight: lineHeights.snug,
    color: {
      default: colors.fgMuted,
      "@media (hover: hover)": {
        default: colors.fgMuted,
        ":hover": colors.fg,
      },
    },
    backgroundColor: {
      default: "transparent",
      "@media (hover: hover)": {
        default: "transparent",
        ":hover": colors.surface,
      },
    },
    transitionProperty: "background-color, color",
    transitionDuration: "120ms",
    transitionTimingFunction: "ease",
    ":focus-visible": {
      outline: `2px solid ${colors.focusRing}`,
      outlineOffset: "2px",
    },
  },
  navLinkActive: {
    backgroundColor: colors.accentSubtle,
    color: colors.fg,
    fontWeight: 550,
  },
  navIcon: {
    display: "inline-flex",
    color: colors.fgSubtle,
    flexShrink: 0,
  },
  navIconActive: {
    color: colors.accent,
  },
  footer: {
    display: "grid",
    gap: space["4"],
    marginBlockStart: {
      default: "auto",
      [NARROW]: 0,
    },
    paddingBlockStart: space["4"],
    borderBlockStartWidth: "1px",
    borderBlockStartStyle: "solid",
    borderBlockStartColor: colors.rule,
  },
  themeSection: {
    display: "grid",
    gap: space["2"],
  },
  sectionLabel: {
    margin: 0,
    paddingInline: space["2"],
    fontFamily: fonts.ui,
    fontSize: fontSizes.xs,
    fontWeight: 500,
    letterSpacing: "0.04em",
    textTransform: "uppercase",
    color: colors.fgSubtle,
  },
  themeGroup: {
    display: "grid",
    gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
    gap: "2px",
    padding: "3px",
    borderRadius: radii.md,
    backgroundColor: colors.bg,
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: colors.rule,
  },
  themeOption: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: space["1"],
    minInlineSize: 0,
    minBlockSize: controls.heightSm,
    paddingInline: space["1"],
    borderRadius: radii.sm,
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "transparent",
    fontFamily: fonts.ui,
    fontSize: fontSizes.xs,
    fontWeight: 500,
    whiteSpace: "nowrap",
    color: {
      default: colors.fgMuted,
      "@media (hover: hover)": {
        default: colors.fgMuted,
        ":hover": colors.fg,
      },
    },
    backgroundColor: "transparent",
    cursor: "pointer",
    transitionProperty: "background-color, color, border-color",
    transitionDuration: "120ms",
    transitionTimingFunction: "ease",
    ":focus-visible": {
      outline: `2px solid ${colors.focusRing}`,
      outlineOffset: "1px",
    },
  },
  themeOptionPressed: {
    backgroundColor: colors.surfaceRaised,
    borderColor: colors.rule,
    boxShadow: shadows.sm,
    color: colors.fg,
  },
  account: {
    display: "grid",
    gap: space["2"],
  },
  signOutButton: {
    justifyContent: "flex-start",
    paddingInline: space["2"],
    color: {
      default: colors.fgMuted,
      "@media (hover: hover)": {
        default: colors.fgMuted,
        ":hover": colors.accent,
      },
    },
    backgroundColor: {
      default: "transparent",
      "@media (hover: hover)": {
        default: "transparent",
        ":hover": colors.accentSubtle,
      },
    },
  },
  logoutError: {
    margin: 0,
    paddingInline: space["2"],
    fontFamily: fonts.ui,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.snug,
    color: colors.danger,
  },
});

const themeIconFor = <Msg>(h: Html.H<Msg>, value: ThemePreference) => {
  switch (value) {
    case "system":
      return MonitorIcon(h, { size: 12 });
    case "light":
      return SunIcon(h, { size: 12 });
    case "dark":
      return MoonIcon(h, { size: 12 });
  }
};

export const SidebarProps = Schema.Struct({
  selected: Schema.NullOr(Schema.String),
  themePreference: ThemePreference,
  signingOut: Schema.Boolean,
  logoutFailed: Schema.Boolean,
});

export const SidebarMessage = UiSchema.TaggedEnum({
  SelectedTheme: { preference: ThemePreference },
  ClickedSignOut: {},
});

export const SidebarEvents = UiSchema.TaggedEnum({
  SelectedTheme: { preference: ThemePreference },
  RequestedSignOut: {},
});

/**
 * Persistent editorial studio navigation rail.
 *
 * Displays the Zupka Wordmark, configured content-type links and Images via
 * `@effect/ui-kit` `NavigationLinks`, a 3-way `ToggleGroup` theme switcher,
 * and the Sign out control. Collapses cleanly on narrow screens.
 */
export const Sidebar = Html.component({
  name: "Sidebar",
  props: SidebarProps,
  model: Schema.Struct({}),
  message: SidebarMessage,
  events: SidebarEvents,
  queries: {
    types: { query: ContentTypesQuery, args: () => ({}) },
  },
}).make({
  init: () => ({}),
  update: {
    SelectedTheme: ($, { preference }) => $.emit(SidebarEvents.SelectedTheme({ preference })),
    ClickedSignOut: ($) => $.emit(SidebarEvents.RequestedSignOut()),
  },
  view: (h) => {
    const contentTypes = AsyncResult.isSuccess(h.queries.types) ? h.queries.types.value : [];
    const selected = h.props.selected;
    const isImagesActive = selected === "images";

    return h.aside.pipe(sx(stylex.attrs(styles.rail))).children(
      h.div.pipe(sx(stylex.attrs(styles.brandRow))).children(
        h.a
          .pipe(sx(stylex.attrs(styles.brandLink)))
          .attrs({
            href: AppRoute.Home.href(),
            "aria-label": "Zupka",
          })
          .children(Wordmark(h, { size: "md", decorative: true })),
      ),
      NavigationLinks(h, {
        props: { orientation: "vertical" },
        view: (nav) =>
          nav
            .root(h.nav.pipe(sx(stylex.attrs(styles.nav))).attr("aria-label", "Content types"))
            .children(
              nav.list(h.ul.pipe(sx(stylex.attrs(styles.navList)))).children(
                contentTypes.map((type) => {
                  const active = selected === type.id;

                  return nav
                    .item(h.li.key(type.id).pipe(sx(stylex.attrs(styles.navItem))))
                    .children(
                      nav
                        .link({
                          element: h.a
                            .pipe(sx(stylex.attrs(styles.navLink, active && styles.navLinkActive)))
                            .attr(
                              "href",
                              AppRoute.ContentType.href({ params: { typeId: type.id } }),
                            ),
                          active,
                        })
                        .children(
                          h.span
                            .pipe(sx(stylex.attrs(styles.navIcon, active && styles.navIconActive)))
                            .children(
                              type.id === "projects"
                                ? FolderIcon(h, { size: 16 })
                                : FileTextIcon(h, { size: 16 }),
                            ),
                          h.span(type.label),
                        ),
                    );
                }),
                nav.item(h.li.key("images").pipe(sx(stylex.attrs(styles.navItem)))).children(
                  nav
                    .link({
                      element: h.a
                        .pipe(
                          sx(stylex.attrs(styles.navLink, isImagesActive && styles.navLinkActive)),
                        )
                        .attr("href", AppRoute.Images.href()),
                      active: isImagesActive,
                    })
                    .children(
                      h.span
                        .pipe(
                          sx(stylex.attrs(styles.navIcon, isImagesActive && styles.navIconActive)),
                        )
                        .children(ImagesIcon(h, { size: 16 })),
                      h.span("Images"),
                    ),
                ),
              ),
            ),
      }),
      h.div.pipe(sx(stylex.attrs(styles.footer))).children(
        h.div.pipe(sx(stylex.attrs(styles.themeSection))).children(
          h.p.pipe(sx(stylex.attrs(styles.sectionLabel))).children("Appearance"),
          ThemeToggleGroup(h, {
            props: {
              value: [h.props.themePreference],
              items: THEME_ITEMS,
              orientation: "horizontal",
            },
            onEmit: ({ value }) => {
              const next = value[0];

              return next !== undefined
                ? SidebarMessage.SelectedTheme({ preference: next })
                : undefined;
            },
            view: (toggleGroup) =>
              toggleGroup
                .root(h.div.pipe(sx(stylex.attrs(styles.themeGroup))).attr("aria-label", "Theme"))
                .children(
                  THEME_OPTIONS.map(({ value, label }) => {
                    const pressed = h.props.themePreference === value;

                    return toggleGroup
                      .item({
                        element: h.button
                          .key(value)
                          .pipe(
                            sx(
                              stylex.attrs(
                                styles.themeOption,
                                pressed && styles.themeOptionPressed,
                              ),
                            ),
                          ),
                        value,
                      })
                      .children(themeIconFor(h, value), h.span(label));
                  }),
                ),
          }),
        ),
        h.div.pipe(sx(stylex.attrs(styles.account))).children(
          Button(h, {
            variant: "ghost",
            size: "sm",
            fullWidth: true,
            xstyle: styles.signOutButton,
            props: {
              disabled: h.props.signingOut,
              focusableWhenDisabled: true,
            },
            onPress: SidebarMessage.ClickedSignOut(),
          }).children(
            LogOutIcon(h, { size: 15 }),
            h.span(h.props.signingOut ? "Signing out…" : "Sign out"),
          ),
          h.props.logoutFailed &&
            h.p
              .pipe(sx(stylex.attrs(styles.logoutError)))
              .attr("role", "alert")
              .children("Sign out failed. Please try again."),
        ),
      ),
    );
  },
});
