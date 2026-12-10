import { UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { HtmlLocator, HtmlPlay } from "@effect/ui/html/testing";
import { Locator, TestHost } from "@effect/ui/testing";
import { AdminEntry } from "@zupka/contracts";
import { ContentTypeDefinition, type FieldValue, ImageId } from "@zupka/shared";
import { Effect, Layer, Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";
import {
  AdminApiService,
  AdminReadError,
  ENTRY_PAGE_SIZE,
  type EntryFilters,
} from "../../services/AdminApiService.ts";
import { entryPage, exampleEntry } from "../../testing/admin-fixtures.ts";
import { makeComponentTestLayer } from "../../testing/test-layers.ts";
import { EntryList } from "./EntryList.ts";

const postsType = Schema.decodeSync(ContentTypeDefinition)({
  id: "posts",
  label: "Posts",
  fields: [
    { id: "cover", label: "Cover", kind: "image", required: false },
    { id: "tags", label: "Tags", kind: "text-list", required: false },
  ],
});

const coverImageId = Schema.decodeSync(ImageId)("00000000-0000-4000-8000-000000000099");

const makeRichEntry = (
  id: string,
  title: string,
  slug: string,
  state: "unpublished" | "published" | "published-with-draft-changes",
  fields: Record<string, FieldValue> = {},
) => {
  const base = exampleEntry(title, state, id);

  return Schema.decodeSync(AdminEntry)({
    ...base,
    draft: { title, slug, fields },
    published:
      base.published === null
        ? null
        : {
            publishedAt: "2026-07-15T10:00:00.000Z",
            content: { title, slug, fields },
          },
    updatedAt: "2026-10-14T12:00:00.000Z",
  });
};

const HarnessMessage = UiSchema.TaggedEnum({
  OpenedEntry: {
    type: ContentTypeDefinition,
    entry: Schema.NullOr(AdminEntry),
  },
});

const EntryListHarness = Html.component({
  name: "EntryListHarness",
  props: Schema.Struct({
    type: ContentTypeDefinition,
  }),
  model: Schema.Struct({
    opened: Schema.NullOr(Schema.String),
  }),
  message: HarnessMessage,
}).make({
  init: () => ({ opened: null }),
  update: {
    OpenedEntry: ($, { type, entry }) =>
      $.evolve({
        opened: entry === null ? `new:${type.id}` : `edit:${type.id}:${entry.id}`,
      }),
  },
  view: (h, model) =>
    h.div(
      EntryList(h, {
        props: { type: h.props.type },
        onEmit: {
          OpenedEntry: ({ type, entry }) => HarnessMessage.OpenedEntry({ type, entry }),
        },
      }),
      h.p.attr("data-testid", "opened").children(model.opened ?? "none"),
    ),
});

const makeLayer = (adminLayer: Layer.Layer<AdminApiService>) =>
  makeComponentTestLayer({ admin: adminLayer });

describe("EntryList", () => {
  it("renders cover thumbnail, fallback placeholder, monospace slug, up to 2 tags + overflow, status badges, UTC dates, and open/create actions", async () => {
    const publishedPost = makeRichEntry(
      "00000000-0000-4000-8000-000000000001",
      "A long editorial essay on independent publishing",
      "editorial-essay",
      "published",
      {
        cover: { imageId: coverImageId, alt: "Cover art" },
        tags: ["essay", "craft", "design", "web"],
      },
    );

    const draftPost = makeRichEntry(
      "00000000-0000-4000-8000-000000000002",
      "Working notes",
      "working-notes",
      "unpublished",
      {},
    );

    const layer = makeLayer(
      AdminApiService.testLayer({
        loadEntries: () => Effect.succeed(entryPage([publishedPost, draftPost])),
      }),
    );

    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const play = yield* HtmlPlay.make(EntryListHarness, { type: postsType });

          yield* play.expect(HtmlLocator.role("heading", { name: "Posts" })).toExist();
          yield* play
            .expect(
              HtmlLocator.role("button", {
                name: "A long editorial essay on independent publishing",
              }),
            )
            .toExist();
          yield* play.expect(Locator.text("/editorial-essay")).toExist();
          yield* play.expect(Locator.attr("src", `/api/images/${coverImageId}`)).toExist();
          yield* play.expect(Locator.text("essay")).toExist();
          yield* play.expect(Locator.text("craft")).toExist();
          yield* play.expect(Locator.text("+2")).toExist();
          yield* play.expect(Locator.text("Published")).toExist();
          yield* play.expect(Locator.text("Unpublished")).toExist();
          yield* play.expect(Locator.text("Jul 15, 2026")).toExist();
          yield* play.expect(Locator.text("Oct 14, 2026")).toExist();
          yield* play.expect(Locator.text("1–2 of 2 entries")).toExist();

          // Opening an existing entry emits OpenedEntry with that entry.
          yield* play.click(HtmlLocator.role("button", { name: "Working notes" }));
          yield* play
            .expect(Locator.attr("data-testid", "opened"))
            .toHaveText(`edit:posts:${draftPost.id}`);

          // Clicking New entry emits OpenedEntry with entry: null.
          yield* play.click(HtmlLocator.role("button", { name: "New entry" }));
          yield* play.expect(Locator.attr("data-testid", "opened")).toHaveText("new:posts");
        }).pipe(Effect.provide(layer)),
      ),
    );
  });

  it("filters by publication state with SelectControl, shows empty filter state, and clears filters", async () => {
    const requestedFilters: Array<EntryFilters> = [];

    const draftPost = makeRichEntry(
      "00000000-0000-4000-8000-000000000003",
      "Unpublished Soup",
      "unpublished-soup",
      "unpublished",
    );

    const layer = makeLayer(
      AdminApiService.testLayer({
        loadEntries: (_typeId, filters) =>
          Effect.sync(() => {
            requestedFilters.push(filters);

            if (filters.state === "published") {
              return entryPage([]);
            }

            return entryPage([draftPost]);
          }),
      }),
    );

    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const play = yield* HtmlPlay.make(EntryListHarness, { type: postsType });

          yield* play.expect(HtmlLocator.role("button", { name: "Unpublished Soup" })).toExist();

          // Open Publication state Select and pick Published.
          const combobox = HtmlLocator.role("combobox", { name: "Publication state" });
          yield* play.keydown(combobox, "ArrowDown");
          yield* play.click(HtmlLocator.role("option", { name: "Published" }));
          yield* TestHost.settle;

          yield* play
            .expect(HtmlLocator.role("heading", { name: "No matching entries" }))
            .toExist();
          expect(requestedFilters.at(-1)).toEqual({ search: "", state: "published", offset: 0 });

          // Clear filters via Show all entries.
          yield* play.click(HtmlLocator.role("button", { name: "Show all entries" }));
          yield* TestHost.settle;

          yield* play.expect(HtmlLocator.role("button", { name: "Unpublished Soup" })).toExist();
          expect(requestedFilters.at(-1)).toEqual({ search: "", state: "all", offset: 0 });
        }).pipe(Effect.provide(layer)),
      ),
    );
  });

  it("paginates server-backed pages, recovers from empty later pages, and retries load failures", async () => {
    const offsets: Array<number> = [];
    let failInitial = true;
    let emptySecondPage = false;

    const firstPageEntry = makeRichEntry(
      "00000000-0000-4000-8000-000000000010",
      "Page One Entry",
      "page-one",
      "published",
    );

    const secondPageEntry = makeRichEntry(
      "00000000-0000-4000-8000-000000000020",
      "Page Two Entry",
      "page-two",
      "published",
    );

    const layer = makeLayer(
      AdminApiService.testLayer({
        loadEntries: (_typeId, filters) =>
          Effect.suspend(() => {
            if (failInitial) {
              return Effect.fail(new AdminReadError({ reason: "unavailable" }));
            }

            offsets.push(filters.offset);

            if (filters.offset === 0) {
              return Effect.succeed({
                items: [firstPageEntry],
                total: ENTRY_PAGE_SIZE + 1,
                limit: ENTRY_PAGE_SIZE,
                offset: 0,
              });
            }

            if (emptySecondPage) {
              return Effect.succeed({
                items: [],
                total: ENTRY_PAGE_SIZE,
                limit: ENTRY_PAGE_SIZE,
                offset: filters.offset,
              });
            }

            return Effect.succeed({
              items: [secondPageEntry],
              total: ENTRY_PAGE_SIZE + 1,
              limit: ENTRY_PAGE_SIZE,
              offset: filters.offset,
            });
          }),
      }),
    );

    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const play = yield* HtmlPlay.make(EntryListHarness, { type: postsType });

          // Error recovery.
          yield* play
            .expect(HtmlLocator.role("heading", { name: "Unable to load entries" }))
            .toExist();
          yield* play
            .expect(HtmlLocator.role("alert"))
            .toHaveText(/Check your connection and try again/);

          failInitial = false;
          yield* play.click(HtmlLocator.role("button", { name: "Try again" }));
          yield* TestHost.settle;

          yield* play.expect(HtmlLocator.role("button", { name: "Page One Entry" })).toExist();
          yield* play
            .expect(HtmlLocator.role("button", { name: "Previous" }))
            .toHaveAttribute("aria-disabled", "true");

          // Go to page 2.
          yield* play.click(HtmlLocator.role("button", { name: "Next" }));
          yield* TestHost.settle;

          yield* play.expect(HtmlLocator.role("button", { name: "Page Two Entry" })).toExist();
          yield* play
            .expect(HtmlLocator.role("button", { name: "Next" }))
            .toHaveAttribute("aria-disabled", "true");
          expect(offsets).toEqual([0, ENTRY_PAGE_SIZE]);

          // Go back to page 1, then advance into a now-empty page 2 and return to first page.
          yield* play.click(HtmlLocator.role("button", { name: "Previous" }));
          yield* TestHost.settle;
          yield* play.expect(HtmlLocator.role("button", { name: "Page One Entry" })).toExist();

          emptySecondPage = true;
          yield* play.click(HtmlLocator.role("button", { name: "Next" }));
          yield* TestHost.settle;

          yield* play.expect(HtmlLocator.role("heading", { name: "This page is empty" })).toExist();
          yield* play.click(HtmlLocator.role("button", { name: "Return to first page" }));
          yield* TestHost.settle;
          yield* play.expect(HtmlLocator.role("button", { name: "Page One Entry" })).toExist();
        }).pipe(Effect.provide(layer)),
      ),
    );
  });
});
