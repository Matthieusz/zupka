import type * as stylex from "@stylexjs/stylex";
import type { Html } from "@effect/ui/html";

type StylexAttrs = ReturnType<typeof stylex.attrs>;

interface Styleable {
  class(...tokens: ReadonlyArray<Html.ClassToken>): this;
  attr(name: "style", value: string | undefined): this;
}

/** Curried `.pipe(...)` combinator applying compiled StyleX attributes onto an Effect UI element builder. */
export const sx =
  (attrs: StylexAttrs) =>
  <E extends Styleable>(element: E): E => {
    let next = element;

    if (attrs.class !== undefined && attrs.class.length > 0) {
      next = next.class(attrs.class);
    }

    if (attrs.style !== undefined && attrs.style.length > 0) {
      next = next.attr("style", attrs.style);
    }

    return next;
  };
