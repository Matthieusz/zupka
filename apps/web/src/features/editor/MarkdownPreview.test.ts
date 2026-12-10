import { HtmlLocator, HtmlPlay, HtmlScene } from "@effect/ui/html/testing";
import { Locator, TestHost } from "@effect/ui/testing";
import { ImageId, managedImageUrl } from "@zupka/shared";
import { Effect, Schema } from "effect";
import { describe, it } from "vite-plus/test";
import { MarkdownPreview } from "./MarkdownPreview.ts";

const validImageId = Schema.decodeSync(ImageId)("00000000-0000-4000-8000-000000000001");

const validImageUrl = managedImageUrl(validImageId);

describe("MarkdownPreview", () => {
  it("renders pure Markdown views synchronously in HtmlScene without a host runtime", () => {
    Effect.gen(function* () {
      const scene = yield* HtmlScene.make(MarkdownPreview, {
        source: `## Scene Heading\n\n[Allowed](https://example.com) and ![Cover](${validImageUrl})`,
      });

      scene.expect(HtmlLocator.role("heading", { name: "Scene Heading" })).toExist();
      scene
        .expect(HtmlLocator.role("link", { name: "Allowed" }))
        .toHaveAttribute("href", "https://example.com");
      scene.expect(Locator.tag("img")).toHaveAttribute("src", validImageUrl);
    }).pipe(Effect.scoped, Effect.runSync);
  });

  it("renders standard Markdown structures, allowed links, and managed images safely", async () => {
    const source = [
      "# Editorial Heading",
      "",
      "A paragraph with **strong**, *emphasis*, `inline code`, and [safe link](https://example.com) plus [mail](mailto:owner@example.invalid).",
      "",
      "> A quiet quotation.",
      "",
      "3. Third item",
      "4. Fourth item",
      "",
      "```ts",
      "const x = 1;",
      "```",
      "",
      `![Managed cover](${validImageUrl})`,
      "",
      "---",
    ].join("\n");

    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const play = yield* HtmlPlay.make(MarkdownPreview, { source });

          yield* play.expect(HtmlLocator.role("heading", { name: "Editorial Heading" })).toExist();
          yield* play
            .expect(HtmlLocator.role("link", { name: "safe link" }))
            .toHaveAttribute("href", "https://example.com");
          yield* play
            .expect(HtmlLocator.role("link", { name: "safe link" }))
            .toHaveAttribute("rel", "noreferrer");
          yield* play
            .expect(HtmlLocator.role("link", { name: "mail" }))
            .toHaveAttribute("href", "mailto:owner@example.invalid");
          yield* play.expect(Locator.tag("blockquote")).toExist();
          yield* play.expect(Locator.tag("ol")).toHaveAttribute("start", "3");
          yield* play.expect(Locator.text("const x = 1;")).toExist();
          yield* play.expect(Locator.tag("img")).toHaveAttribute("src", validImageUrl);
          yield* play.expect(Locator.tag("img")).toHaveAttribute("alt", "Managed cover");
          yield* play.expect(Locator.tag("hr")).toExist();
        }).pipe(Effect.provide(TestHost.layer())),
      ),
    );
  });

  it("renders raw HTML as plain text and blocks unsafe link and external image URLs", async () => {
    const source = [
      `<script>window.pwned = true</script>`,
      "",
      `<img src="https://evil.invalid/pixel.png" onerror="alert(1)">`,
      "",
      `[Click me](javascript:alert%281%29) and [Data](data:text/html,hi) and [Rel](/local)`,
      "",
      `![External photo](https://evil.invalid/photo.jpg)`,
      "",
      `![Traversal](/api/images/../secret)`,
    ].join("\n");

    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const play = yield* HtmlPlay.make(MarkdownPreview, { source });

          yield* play.expect(Locator.tag("script")).toBeAbsent();
          yield* play.expect(Locator.tag("img")).toBeAbsent();
          yield* play.expect(Locator.tag("a")).toBeAbsent();
          yield* play.expect(Locator.text("<script>window.pwned = true</script>")).toExist();
          yield* play.expect(Locator.text("Click me")).toExist();
          yield* play.expect(Locator.text("External photo")).toExist();
          yield* play.expect(Locator.text("Traversal")).toExist();
        }).pipe(Effect.provide(TestHost.layer())),
      ),
    );
  });

  it("resolves normalized reference links and images with first-definition precedence", async () => {
    const source = [
      "Read [the guide][  My   Ref  ] and see ![diagram][img ref].",
      "",
      "Blocked [bad][js-ref] and ![ext][ext-img].",
      "",
      "[my ref]: https://example.com/first",
      "[my ref]: https://example.com/second",
      `[IMG REF]: ${validImageUrl}`,
      "[js-ref]: javascript:alert(1)",
      "[ext-img]: https://external.invalid/a.png",
    ].join("\n");

    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const play = yield* HtmlPlay.make(MarkdownPreview, { source });

          yield* play
            .expect(HtmlLocator.role("link", { name: "the guide" }))
            .toHaveAttribute("href", "https://example.com/first");
          yield* play.expect(Locator.tag("img")).toHaveAttribute("src", validImageUrl);
          yield* play.expect(Locator.tag("img")).toHaveAttribute("alt", "diagram");
          yield* play.expect(HtmlLocator.role("link", { name: "bad" })).toBeAbsent();
          yield* play.expect(Locator.text("ext")).toExist();
        }).pipe(Effect.provide(TestHost.layer())),
      ),
    );
  });
});
