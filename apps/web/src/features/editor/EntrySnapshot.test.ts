import { HtmlLocator, HtmlPlay, HtmlScene } from "@effect/ui/html/testing";
import { Locator, Story, TestHost } from "@effect/ui/testing";
import { AdminEntry } from "@zupka/contracts";
import { ContentTypeDefinition, ImageId, managedImageUrl } from "@zupka/shared";
import { Effect, Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";
import { EntrySnapshot, EntrySnapshotMessage } from "./EntrySnapshot.ts";

const imageId = Schema.decodeSync(ImageId)("00000000-0000-4000-8000-000000000009");

const richType = Schema.decodeSync(ContentTypeDefinition)({
  id: "posts",
  label: "Posts",
  fields: [
    { id: "summary", label: "Summary", kind: "text", required: false },
    { id: "body", label: "Body", kind: "markdown", required: false },
    { id: "empty-md", label: "Empty body", kind: "markdown", required: false },
    { id: "cover", label: "Cover", kind: "image", required: false },
    { id: "tags", label: "Tags", kind: "text-list", required: false },
    { id: "empty-list", label: "Empty tags", kind: "text-list", required: false },
    { id: "featured", label: "Featured", kind: "boolean", required: false },
    { id: "omitted", label: "Omitted note", kind: "text", required: false },
  ],
});

const snapshotContent = Schema.decodeSync(AdminEntry.fields.draft)({
  title: "Editorial Soup",
  slug: "editorial-soup",
  fields: {
    summary: "",
    body: "## Broth Notes\n\nSimmer gently.",
    "empty-md": "",
    cover: { imageId, alt: "Ceramic bowl" },
    tags: ["broth", ""],
    "empty-list": [],
    featured: true,
  },
});

describe("EntrySnapshot", () => {
  it("tracks JSON disclosure state cleanly in a pure Story and renders fields in HtmlScene", () => {
    Effect.gen(function* () {
      const story = yield* Story.make(EntrySnapshot, {
        content: snapshotContent,
        type: richType,
        changed: ["title"],
      });

      expect(story.model.jsonOpen).toBe(false);
      story.send(EntrySnapshotMessage.ToggledJson({ open: true }));
      expect(story.model.jsonOpen).toBe(true);
      story.send(EntrySnapshotMessage.ToggledJson({ open: false }));
      expect(story.model.jsonOpen).toBe(false);

      const scene = yield* HtmlScene.make(EntrySnapshot, {
        content: snapshotContent,
        type: richType,
        changed: ["title", "body"],
      });

      scene.expect(HtmlLocator.role("heading", { name: "Editorial Soup" })).toExist();
      scene.expect(Locator.text("/editorial-soup")).toExist();
      scene.expect(Locator.tag("pre")).toBeAbsent();
    }).pipe(Effect.scoped, Effect.runSync);
  });

  it("renders configured fields, Changed markers, truthful absence labels, and toggles View JSON", async () => {
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const play = yield* HtmlPlay.make(EntrySnapshot, {
            content: snapshotContent,
            type: richType,
            changed: ["title", "body"],
          });

          yield* play.expect(HtmlLocator.role("heading", { name: "Editorial Soup" })).toExist();
          yield* play.expect(Locator.text("/editorial-soup")).toExist();
          yield* play.expect(Locator.text("Changed")).toExist();
          yield* play.expect(HtmlLocator.role("heading", { name: "Broth Notes" })).toExist();
          yield* play.expect(Locator.tag("img")).toHaveAttribute("src", managedImageUrl(imageId));
          yield* play.expect(Locator.text("Alt text: Ceramic bowl")).toExist();
          yield* play.expect(Locator.text("broth")).toExist();
          yield* play.expect(Locator.text("(empty item)")).toExist();
          yield* play.expect(Locator.text("Empty list")).toExist();
          yield* play.expect(Locator.text("True")).toExist();
          yield* play.expect(Locator.text("Not included")).toExist();
          yield* play.expect(Locator.text("(empty)")).toExist();

          // JSON disclosure starts collapsed and opens on click.
          yield* play.expect(Locator.tag("pre")).toBeAbsent();
          yield* play.click(HtmlLocator.role("button", { name: "View JSON" }));
          yield* play.expect(Locator.tag("pre")).toHaveText(/"slug": "editorial-soup"/);

          yield* play.click(HtmlLocator.role("button", { name: "View JSON" }));
          yield* play.expect(Locator.tag("pre")).toBeAbsent();
        }).pipe(Effect.provide(TestHost.layer())),
      ),
    );
  });
});
