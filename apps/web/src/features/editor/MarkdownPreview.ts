import * as stylex from "@stylexjs/stylex";
import type { View } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { ImageId, managedImageUrl } from "@zupka/shared";
import { Result, Schema } from "effect";
import type { RootContent } from "mdast";
import { fromMarkdown } from "mdast-util-from-markdown";
import { normalizeIdentifier } from "micromark-util-normalize-identifier";
import { sx } from "../../design/sx.ts";
import {
  colors,
  fonts,
  fontSizes,
  lineHeights,
  measure,
  radii,
  space,
} from "../../design/tokens.stylex.ts";

const ALLOWED_LINK_PROTOCOLS = new Set(["http:", "https:", "mailto:"]);

const MANAGED_IMAGE_PREFIX = "/api/images/";

const styles = stylex.create({
  preview: {
    fontFamily: fonts.editorial,
    fontSize: fontSizes.md,
    lineHeight: lineHeights.editorial,
    color: colors.fg,
    maxInlineSize: measure.reading,
    overflowWrap: "anywhere",
  },
  paragraph: {
    marginBlockStart: 0,
    marginBlockEnd: space["4"],
  },
  heading: {
    fontFamily: fonts.editorial,
    fontWeight: 600,
    lineHeight: lineHeights.tight,
    letterSpacing: "-0.02em",
    color: colors.fg,
    marginBlockStart: space["6"],
    marginBlockEnd: space["3"],
  },
  h1: {
    fontSize: fontSizes["2xl"],
  },
  h2: {
    fontSize: fontSizes.xl,
  },
  h3: {
    fontSize: fontSizes.lg,
  },
  h4: {
    fontSize: fontSizes.md,
  },
  h5: {
    fontSize: fontSizes.base,
  },
  h6: {
    fontSize: fontSizes.sm,
  },
  blockquote: {
    marginBlock: space["4"],
    marginInline: 0,
    paddingInlineStart: space["4"],
    borderInlineStartWidth: "2px",
    borderInlineStartStyle: "solid",
    borderInlineStartColor: colors.ruleStrong,
    color: colors.fgMuted,
    fontStyle: "italic",
  },
  ul: {
    listStyleType: "disc",
    marginBlock: space["4"],
    paddingInlineStart: space["6"],
  },
  ol: {
    listStyleType: "decimal",
    marginBlock: space["4"],
    paddingInlineStart: space["6"],
  },
  listItem: {
    marginBlockEnd: space["1"],
  },
  pre: {
    marginBlock: space["4"],
    paddingBlock: space["4"],
    paddingInline: space["4"],
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: colors.rule,
    borderRadius: radii.md,
    backgroundColor: colors.bgSubtle,
    fontFamily: fonts.mono,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.normal,
    whiteSpace: "pre-wrap",
    overflowX: "auto",
  },
  codeBlock: {
    fontFamily: fonts.mono,
    fontSize: "inherit",
    backgroundColor: "transparent",
    padding: 0,
  },
  inlineCode: {
    fontFamily: fonts.mono,
    fontSize: "0.875em",
    backgroundColor: colors.bgSubtle,
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: colors.rule,
    borderRadius: radii.sm,
    paddingBlock: "0.1em",
    paddingInline: "0.3em",
  },
  hr: {
    borderWidth: 0,
    borderBlockStartWidth: "1px",
    borderBlockStartStyle: "solid",
    borderBlockStartColor: colors.rule,
    marginBlock: space["6"],
  },
  link: {
    color: colors.accent,
    textDecoration: "underline",
    textUnderlineOffset: "0.16em",
    ":focus-visible": {
      outline: `2px solid ${colors.focusRing}`,
      outlineOffset: "2px",
      borderRadius: radii.sm,
    },
  },
  image: {
    display: "block",
    maxInlineSize: "100%",
    blockSize: "auto",
    marginBlock: space["4"],
    borderRadius: radii.md,
  },
  omittedImage: {
    fontFamily: fonts.ui,
    fontSize: fontSizes.xs,
    color: colors.fgMuted,
  },
});

const safeLinkUrl = (url: string): string | undefined => {
  const parsed = URL.parse(url);

  return parsed !== null && ALLOWED_LINK_PROTOCOLS.has(parsed.protocol) ? url : undefined;
};

const safeManagedImageUrl = (url: string): string | undefined => {
  if (!url.startsWith(MANAGED_IMAGE_PREFIX)) {
    return undefined;
  }

  const parsed = Schema.decodeResult(ImageId)(url.slice(MANAGED_IMAGE_PREFIX.length));

  return Result.isSuccess(parsed) && url === managedImageUrl(parsed.success) ? url : undefined;
};

const collectDefinitions = (nodes: ReadonlyArray<RootContent>): ReadonlyMap<string, string> => {
  const definitions = new Map<string, string>();

  const visit = (children: ReadonlyArray<RootContent>) => {
    for (const node of children) {
      if (node.type === "definition") {
        const key = normalizeIdentifier(node.identifier);

        if (!definitions.has(key)) {
          definitions.set(key, node.url);
        }
      }

      if ("children" in node) {
        visit(node.children);
      }
    }
  };

  visit(nodes);

  return definitions;
};

type MarkdownChild<Msg> = View.Children<Msg, never>[number];

const renderHeading = <Msg>(
  h: Html.H<Msg>,
  depth: 1 | 2 | 3 | 4 | 5 | 6,
  children: ReadonlyArray<MarkdownChild<Msg>>,
): MarkdownChild<Msg> => {
  switch (depth) {
    case 1:
      return h.h1.pipe(sx(stylex.attrs(styles.heading, styles.h1))).children(...children);
    case 2:
      return h.h2.pipe(sx(stylex.attrs(styles.heading, styles.h2))).children(...children);
    case 3:
      return h.h3.pipe(sx(stylex.attrs(styles.heading, styles.h3))).children(...children);
    case 4:
      return h.h4.pipe(sx(stylex.attrs(styles.heading, styles.h4))).children(...children);
    case 5:
      return h.h5.pipe(sx(stylex.attrs(styles.heading, styles.h5))).children(...children);
    case 6:
      return h.h6.pipe(sx(stylex.attrs(styles.heading, styles.h6))).children(...children);
  }
};

const renderNodes = <Msg>(
  h: Html.H<Msg>,
  nodes: ReadonlyArray<RootContent>,
  definitions: ReadonlyMap<string, string>,
): Array<MarkdownChild<Msg>> => {
  const rendered: Array<MarkdownChild<Msg>> = [];

  for (const node of nodes) {
    switch (node.type) {
      case "text":
        rendered.push(h.text(node.value));
        break;
      case "html":
        rendered.push(h.text(node.value));
        break;
      case "paragraph":
        rendered.push(
          h.p
            .pipe(sx(stylex.attrs(styles.paragraph)))
            .children(...renderNodes(h, node.children, definitions)),
        );
        break;
      case "heading":
        rendered.push(renderHeading(h, node.depth, renderNodes(h, node.children, definitions)));
        break;
      case "strong":
        rendered.push(h.strong(...renderNodes(h, node.children, definitions)));
        break;
      case "emphasis":
        rendered.push(h.em(...renderNodes(h, node.children, definitions)));
        break;
      case "blockquote":
        rendered.push(
          h.blockquote
            .pipe(sx(stylex.attrs(styles.blockquote)))
            .children(...renderNodes(h, node.children, definitions)),
        );
        break;
      case "list":
        rendered.push(
          node.ordered === true
            ? h.ol
                .pipe(sx(stylex.attrs(styles.ol)))
                .attr("start", String(node.start ?? 1))
                .children(...renderNodes(h, node.children, definitions))
            : h.ul
                .pipe(sx(stylex.attrs(styles.ul)))
                .children(...renderNodes(h, node.children, definitions)),
        );
        break;
      case "listItem":
        rendered.push(
          h.li
            .pipe(sx(stylex.attrs(styles.listItem)))
            .children(...renderNodes(h, node.children, definitions)),
        );
        break;
      case "code":
        rendered.push(
          h.pre
            .pipe(sx(stylex.attrs(styles.pre)))
            .children(h.code.pipe(sx(stylex.attrs(styles.codeBlock))).children(node.value)),
        );
        break;
      case "inlineCode":
        rendered.push(h.code.pipe(sx(stylex.attrs(styles.inlineCode))).children(node.value));
        break;
      case "break":
        rendered.push(h.br);
        break;
      case "thematicBreak":
        rendered.push(h.hr.pipe(sx(stylex.attrs(styles.hr))));
        break;
      case "link": {
        const href = safeLinkUrl(node.url);
        const linkChildren = renderNodes(h, node.children, definitions);

        if (href !== undefined) {
          rendered.push(
            h.a
              .pipe(sx(stylex.attrs(styles.link)))
              .attrs({ href, rel: "noreferrer" })
              .children(...linkChildren),
          );
        } else {
          rendered.push(...linkChildren);
        }

        break;
      }

      case "image": {
        const src = safeManagedImageUrl(node.url);

        if (src !== undefined) {
          rendered.push(
            h.img.pipe(sx(stylex.attrs(styles.image))).attrs({
              src,
              alt: node.alt ?? "",
            }),
          );
        } else {
          rendered.push(
            h.span
              .pipe(sx(stylex.attrs(styles.omittedImage)))
              .children(node.alt ?? "External image omitted"),
          );
        }

        break;
      }

      case "linkReference": {
        const destination = definitions.get(normalizeIdentifier(node.identifier)) ?? "";
        const href = safeLinkUrl(destination);
        const linkChildren = renderNodes(h, node.children, definitions);

        if (href !== undefined) {
          rendered.push(
            h.a
              .pipe(sx(stylex.attrs(styles.link)))
              .attrs({ href, rel: "noreferrer" })
              .children(...linkChildren),
          );
        } else {
          rendered.push(...linkChildren);
        }

        break;
      }

      case "imageReference": {
        const destination = definitions.get(normalizeIdentifier(node.identifier)) ?? "";
        const src = safeManagedImageUrl(destination);

        if (src !== undefined) {
          rendered.push(
            h.img.pipe(sx(stylex.attrs(styles.image))).attrs({
              src,
              alt: node.alt ?? "",
            }),
          );
        } else {
          rendered.push(h.text(node.alt ?? ""));
        }

        break;
      }

      case "definition":
        break;
      default:
        break;
    }
  }

  return rendered;
};

export const MarkdownPreviewProps = Schema.Struct({
  source: Schema.String,
});

/**
 * Pure `mdast-util-from-markdown` → `@effect/ui/html` VDOM renderer (zero `innerHTML`).
 *
 * Enforces `http:`/`https:`/`mailto:` link allowlists (`rel="noreferrer"`),
 * `managedImageUrl(ImageId)` image allowlists, raw HTML as plain text, and
 * normalized Markdown reference definitions.
 */
export const MarkdownPreview = Html.component({
  name: "MarkdownPreview",
  props: MarkdownPreviewProps,
  model: Schema.Struct({}),
  message: Schema.Never,
}).make({
  init: () => ({}),
  update: ($) => $.model,
  view: (h) => {
    const tree = fromMarkdown(h.props.source);
    const definitions = collectDefinitions(tree.children);

    return h.section
      .pipe(sx(stylex.attrs(styles.preview)))
      .attr("aria-label", "Markdown preview")
      .children(...renderNodes(h, tree.children, definitions));
  },
});
