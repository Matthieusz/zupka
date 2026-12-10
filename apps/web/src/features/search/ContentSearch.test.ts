import { UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { HtmlLocator, HtmlPlay, TestGlobalEvents } from "@effect/ui/html/testing";
import { Locator, TestHost } from "@effect/ui/testing";
import { AdminEntry } from "@zupka/contracts";
import { ContentConfiguration, ContentTypeDefinition, ContentTypeId } from "@zupka/shared";
import { Effect, Layer, Schema } from "effect";
import { TestClock } from "effect/testing";
import { describe, expect, it } from "vite-plus/test";
import {
  AdminApiService,
  AdminReadError,
  ENTRY_PAGE_SIZE,
} from "../../services/AdminApiService.ts";
import { contentTypes, entryPage, exampleEntry } from "../../testing/admin-fixtures.ts";
import { makeTimedComponentTestLayer } from "../../testing/test-layers.ts";
import { ContentSearch } from "./ContentSearch.ts";

const decodedTypes = Schema.decodeSync(ContentConfiguration)(contentTypes);

const postsTypeId = Schema.decodeSync(ContentTypeId)("posts");

const projectsTypeId = Schema.decodeSync(ContentTypeId)("projects");

const makeEntry = (
  typeId: typeof ContentTypeId.Type,
  id: string,
  title: string,
  slug: string,
  state: "unpublished" | "published" | "published-with-draft-changes" = "published",
) => {
  const base = exampleEntry(title, state, id);

  return Schema.decodeSync(AdminEntry)({
    ...base,
    typeId,
    draft: { ...base.draft, title, slug },
    published:
      base.published === null
        ? null
        : { ...base.published, content: { ...base.published.content, title, slug } },
  });
};

const HarnessMessage = UiSchema.TaggedEnum({
  OpenedEntry: {
    type: ContentTypeDefinition,
    entry: AdminEntry,
  },
});

const SearchHarness = Html.component({
  name: "SearchHarness",
  props: Schema.Struct({
    types: Schema.Array(ContentTypeDefinition),
  }),
  model: Schema.Struct({
    opened: Schema.NullOr(Schema.String),
  }),
  message: HarnessMessage,
}).make({
  init: () => ({ opened: null }),
  update: {
    OpenedEntry: ($, { type, entry }) =>
      $.evolve({ opened: `${type.id}:${entry.id}:${entry.draft.title}` }),
  },
  view: (h, model) =>
    h.div(
      ContentSearch(h, {
        props: { types: h.props.types },
        onEmit: {
          OpenedEntry: ({ type, entry }) => HarnessMessage.OpenedEntry({ type, entry }),
        },
      }),
      h.p.attr("data-testid", "opened").children(model.opened ?? "none"),
    ),
});

const makeLayer = (adminLayer: Layer.Layer<AdminApiService>) =>
  makeTimedComponentTestLayer({ admin: adminLayer });

describe("ContentSearch command palette", () => {
  it("opens via Ctrl+K and trigger, debounces 200ms, groups matches, shows 20-match hint, and opens via keyboard", async () => {
    const queriesReceived: Array<string> = [];

    const post1 = makeEntry(
      postsTypeId,
      "00000000-0000-4000-8000-000000000011",
      "Broth Fundamentals",
      "broth-fundamentals",
      "published",
    );

    const project1 = makeEntry(
      projectsTypeId,
      "00000000-0000-4000-8000-000000000021",
      "Broth Portfolio",
      "broth-portfolio",
      "unpublished",
    );

    const layer = makeLayer(
      AdminApiService.testLayer({
        loadEntries: (typeId, filters) =>
          Effect.sync(() => {
            queriesReceived.push(`${typeId}:${filters.search}`);

            if (typeId === postsTypeId) {
              return { items: [post1], total: 25, limit: ENTRY_PAGE_SIZE, offset: 0 };
            }

            if (typeId === projectsTypeId) {
              return entryPage([project1]);
            }

            return entryPage([]);
          }),
      }),
    );

    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const play = yield* HtmlPlay.make(SearchHarness, { types: decodedTypes });
          const dialog = HtmlLocator.role("dialog", { name: "Search content" });

          yield* play.expect(dialog).toBeAbsent();

          // Open with Ctrl+K global shortcut.
          yield* TestGlobalEvents.fire("document", "keydown", { key: "k", ctrl: true });
          yield* TestHost.settle;
          yield* play.expect(dialog).toExist();
          yield* play.expect(Locator.text("Start typing to find an entry.")).toExist();

          // Typing rapidly within 200ms should debounce into one cross-type search.
          const input = HtmlLocator.role("combobox", { name: "Search entries" });
          yield* play.type(input, "Br");
          yield* TestClock.adjust("100 millis");
          yield* TestHost.settle;
          expect(queriesReceived).toEqual([]);
          yield* play.expect(Locator.text("Searching…")).toExist();

          yield* play.type(input, "Broth");
          yield* TestClock.adjust("100 millis");
          yield* TestHost.settle;
          expect(queriesReceived).toEqual([]);

          yield* TestClock.adjust("100 millis");
          yield* TestHost.settle;

          expect(queriesReceived).toEqual(["posts:Broth", "projects:Broth", "notes:Broth"]);
          yield* play.expect(Locator.text("Posts")).toExist();
          yield* play.expect(Locator.text("Projects")).toExist();
          yield* play.expect(Locator.text("Broth Fundamentals")).toExist();
          yield* play.expect(Locator.text("/broth-fundamentals")).toExist();
          yield* play.expect(Locator.text("Broth Portfolio")).toExist();
          yield* play
            .expect(
              Locator.text("Showing 1 of 25 matches. Refine your search to narrow the results."),
            )
            .toExist();

          // Navigate down to second result and press Enter to open it.
          yield* play.keydown(input, "ArrowDown");
          yield* play.keydown(input, "Enter");
          yield* TestHost.settle;

          yield* play.expect(dialog).toBeAbsent();
          yield* play
            .expect(Locator.attr("data-testid", "opened"))
            .toHaveText(`projects:${project1.id}:Broth Portfolio`);
        }).pipe(Effect.provide(layer)),
      ),
    );
  });

  it("closes on Escape and shows explicit empty, error, and retry recovery states", async () => {
    let failSearch = true;

    const layer = makeLayer(
      AdminApiService.testLayer({
        loadEntries: () =>
          Effect.suspend(() =>
            failSearch
              ? Effect.fail(new AdminReadError({ reason: "unavailable" }))
              : Effect.succeed(entryPage([])),
          ),
      }),
    );

    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const play = yield* HtmlPlay.make(SearchHarness, { types: decodedTypes });
          const dialog = HtmlLocator.role("dialog", { name: "Search content" });

          // Open via top-bar trigger button.
          yield* play.click(HtmlLocator.role("button", { name: /Search your content/ }));
          yield* play.expect(dialog).toExist();

          const input = HtmlLocator.role("combobox", { name: "Search entries" });
          yield* play.type(input, "missing");
          yield* TestClock.adjust("200 millis");
          yield* TestHost.settle;

          yield* play
            .expect(HtmlLocator.role("alert"))
            .toHaveText(/Unable to search\. Check your connection and try again\./);

          // Retry recovers into explicit empty match state.
          failSearch = false;
          yield* play.click(HtmlLocator.role("button", { name: "Try again" }));
          yield* TestHost.settle;

          yield* play
            .expect(Locator.and(HtmlLocator.role("status"), Locator.text("No matching entries.")))
            .toExist();

          // Escape closes the search dialog and clears the query.
          yield* play.keydown(input, "Escape");
          yield* TestHost.settle;
          yield* play.expect(dialog).toBeAbsent();

          // Reopening starts fresh with empty query prompt.
          yield* TestGlobalEvents.fire("document", "keydown", { key: "k", meta: true });
          yield* TestHost.settle;
          yield* play.expect(dialog).toExist();
          yield* play.expect(Locator.text("Start typing to find an entry.")).toExist();
        }).pipe(Effect.provide(layer)),
      ),
    );
  });
});
