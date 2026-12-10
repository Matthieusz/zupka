import * as stylex from "@stylexjs/stylex";
import type { Renderer } from "@effect/ui";
import type { Html } from "@effect/ui/html";
import { Select } from "@effect/ui-kit";
import { sx } from "../design/sx.ts";
import {
  colors,
  controls,
  fonts,
  fontSizes,
  radii,
  shadows,
  space,
} from "../design/tokens.stylex.ts";
import { CheckIcon, ChevronDownIcon } from "./icons.ts";

export interface SelectOption<V extends string = string> {
  readonly value: V;
  readonly label: string;
  readonly disabled?: boolean | undefined;
}

export interface SelectControlOptions<V extends string, Msg> {
  readonly key?: string | undefined;
  readonly id?: string | undefined;
  readonly name?: string | undefined;
  readonly label?: string | undefined;
  readonly ariaLabel?: string | undefined;
  readonly placeholder?: string | undefined;
  readonly open: boolean;
  readonly value: V | null;
  readonly options: ReadonlyArray<SelectOption<V>>;
  readonly disabled?: boolean | undefined;
  readonly readOnly?: boolean | undefined;
  readonly required?: boolean | undefined;
  readonly invalid?: boolean | undefined;
  readonly ariaDescribedBy?: string | undefined;
  readonly fullWidth?: boolean | undefined;
  readonly triggerRef?: Renderer.Ref<HTMLButtonElement> | undefined;
  readonly onRequestOpen: NoInfer<Msg>;
  readonly onRequestClose: NoInfer<Msg>;
  readonly onPick: (value: V) => NoInfer<Msg>;
}

const styles = stylex.create({
  root: {
    display: "flex",
    flexDirection: "column",
    gap: space["1"],
  },
  label: {
    fontFamily: fonts.ui,
    fontSize: fontSizes.xs,
    fontWeight: 500,
    color: colors.fgMuted,
  },
  trigger: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space["3"],
    minBlockSize: controls.heightMd,
    paddingInline: space["3"],
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: {
      default: colors.ruleStrong,
      "@media (hover: hover)": {
        default: colors.ruleStrong,
        ":hover": colors.fgSubtle,
      },
    },
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    color: colors.fg,
    fontFamily: fonts.ui,
    fontSize: fontSizes.sm,
    textAlign: "start",
    cursor: "pointer",
    ":focus-visible": {
      outline: `2px solid ${colors.focusRing}`,
      outlineOffset: "2px",
    },
  },
  triggerOpen: {
    borderColor: colors.accent,
  },
  triggerInvalid: {
    borderColor: colors.danger,
  },
  triggerFullWidth: {
    inlineSize: "100%",
  },
  triggerDisabled: {
    opacity: 0.52,
    cursor: "not-allowed",
  },
  value: {
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  placeholder: {
    color: colors.fgSubtle,
  },
  icon: {
    display: "inline-flex",
    alignItems: "center",
    color: colors.fgMuted,
    flexShrink: 0,
  },
  positioner: {
    margin: 0,
    padding: 0,
    borderWidth: 0,
    backgroundColor: "transparent",
    color: colors.fg,
    overflow: "visible",
  },
  popup: {
    minInlineSize: "max(10rem, var(--anchor-width, 10rem))",
    maxBlockSize: "min(20rem, var(--available-height, 20rem))",
    overflowY: "auto",
    padding: space["1"],
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: colors.ruleStrong,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceRaised,
    color: colors.fg,
    boxShadow: shadows.md,
  },
  item: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space["3"],
    paddingBlock: space["2"],
    paddingInline: space["3"],
    borderRadius: radii.sm,
    fontFamily: fonts.ui,
    fontSize: fontSizes.sm,
    color: colors.fg,
    cursor: "pointer",
    userSelect: "none",
  },
  itemHighlighted: {
    backgroundColor: colors.selection,
  },
  itemSelected: {
    fontWeight: 500,
    color: colors.fg,
  },
  itemDisabled: {
    opacity: 0.45,
    cursor: "not-allowed",
  },
  indicator: {
    display: "inline-flex",
    alignItems: "center",
    color: colors.accent,
    flexShrink: 0,
  },
});

export const SelectControl = <V extends string, Msg>(
  h: Html.H<Msg>,
  options: SelectControlOptions<V, Msg>,
) =>
  Select(h, {
    key: options.key,
    props: {
      id: options.id,
      name: options.name,
      open: options.open,
      value: options.value,
      items: options.options.map((option) => ({
        value: option.value,
        label: option.label,
        disabled: option.disabled,
      })),
      disabled: options.disabled,
      readOnly: options.readOnly,
      required: options.required,
      alignItemWithTrigger: false,
      sideOffset: 6,
    },
    onEmit: {
      RequestedOpen: () => options.onRequestOpen,
      RequestedClose: () => options.onRequestClose,
      Picked: ({ value }) => {
        if (value === null || Array.isArray(value)) return undefined;
        const matched = options.options.find((option) => option.value === value);

        return matched === undefined ? undefined : options.onPick(matched.value);
      },
      Settled: () => undefined,
    },
    view: (select) =>
      h.div.pipe(sx(stylex.attrs(styles.root))).children(
        options.label !== undefined &&
          select.label(h.div.pipe(sx(stylex.attrs(styles.label)))).children(options.label),
        select
          .trigger(
            (() => {
              const trigger = h.button
                .pipe(
                  sx(
                    stylex.attrs(
                      styles.trigger,
                      select.open && styles.triggerOpen,
                      options.invalid === true && styles.triggerInvalid,
                      options.fullWidth === true && styles.triggerFullWidth,
                      select.disabled && styles.triggerDisabled,
                    ),
                  ),
                )
                .attrs({
                  "aria-label": options.ariaLabel,
                  "aria-invalid": options.invalid === true ? "true" : undefined,
                  "aria-describedby": options.ariaDescribedBy,
                });

              return options.triggerRef !== undefined ? trigger.ref(options.triggerRef) : trigger;
            })(),
          )
          .children(
            select
              .value(
                h.span.pipe(
                  sx(stylex.attrs(styles.value, select.placeholder && styles.placeholder)),
                ),
              )
              .children(select.placeholder ? (options.placeholder ?? "Select...") : undefined),
            select
              .icon(h.span.pipe(sx(stylex.attrs(styles.icon))))
              .children(ChevronDownIcon(h, { size: 15 })),
          ),
        select.positioner(h.div.pipe(sx(stylex.attrs(styles.positioner)))).children(
          select.popup(h.div.pipe(sx(stylex.attrs(styles.popup)))).children(
            options.options.map((option) => {
              const highlighted = select.highlighted === option.value;
              const selected = select.selected === option.value;

              return select
                .item({
                  element: h.div.pipe(
                    sx(
                      stylex.attrs(
                        styles.item,
                        highlighted && styles.itemHighlighted,
                        selected && styles.itemSelected,
                        option.disabled === true && styles.itemDisabled,
                      ),
                    ),
                  ),
                  value: option.value,
                })
                .children(
                  select.itemText(h.div).children(option.label),
                  select
                    .itemIndicator({
                      element: h.span.pipe(sx(stylex.attrs(styles.indicator))),
                      value: option.value,
                    })
                    ?.children(CheckIcon(h, { size: 14 })),
                );
            }),
          ),
        ),
      ),
  });
