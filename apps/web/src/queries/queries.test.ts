import { Command, Query, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { HtmlLocator, HtmlPlay } from "@effect/ui/html/testing";
import { Locator, TestHost, TestQuery } from "@effect/ui/testing";
import { ContentConfiguration, ContentTypeId, ImageId } from "@zupka/shared";
import { Deferred, Effect, Exit, Layer, Redacted, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { TestClock } from "effect/testing";
import { describe, expect, it } from "vite-plus/test";
import {
  AdminApiService,
  AdminReadError,
  ENTRY_PAGE_SIZE,
  IMAGE_PAGE_SIZE,
} from "../services/AdminApiService.ts";
import {
  AuthService,
  OwnerSessionSchema,
  OwnerSignInResultSchema,
} from "../services/AuthService.ts";
import { contentTypes, entryPage, exampleEntry, ownerSession } from "../testing/admin-fixtures.ts";
import {
  ContentTypesQuery,
  ContentTypesTag,
  CrossTypeSearchQuery,
  CrossTypeSearchTag,
  EntriesQuery,
  EntriesTag,
  ImagesQuery,
  ImagesTag,
  OwnerSessionQuery,
  OwnerSessionTag,
  ProtectedAdminTag,
  ProtectedCache,
  ReportSessionExpiredCommand,
  SignInCommand,
  SignOutCommand,
  adminQueriesLayer,
  watchProtectedRevocations,
} from "./index.ts";

const postsTypeId = Schema.decodeSync(ContentTypeId)("posts");

const projectsTypeId = Schema.decodeSync(ContentTypeId)("projects");

const sampleImageId = Schema.decodeSync(ImageId)("00000000-0000-4000-8000-000000000042");

const decodedContentTypes = Schema.decodeSync(ContentConfiguration)(contentTypes);

const decodedSession = () => Schema.decodeSync(OwnerSessionSchema)(ownerSession());

const decodedSignIn = () => {
  const raw = ownerSession();

  return {
    session: Schema.decodeSync(OwnerSessionSchema)(raw),
    result: Schema.decodeSync(Schema.fromJsonString(OwnerSignInResultSchema))(
      `{"_tag":"Authenticated","session":${JSON.stringify(raw)}}`,
    ),
  };
};

const sampleImagePage = {
  items: [
    {
      id: sampleImageId,
      mediaType: "image/png" as const,
      bytes: 256,
      width: 120,
      height: 80,
      createdAt: "2026-10-14T12:00:00.000Z",
      state: "active" as const,
      url: `/api/images/${sampleImageId}`,
    },
  ],
  total: 1,
  limit: IMAGE_PAGE_SIZE,
  offset: 0,
};

const RefetchEntries = Command.make("test/RefetchEntries", {}, () =>
  EntriesQuery.invalidate({
    typeId: postsTypeId,
    search: "",
    state: "all",
    offset: 0,
  }),
);

const RefetchImages = Command.make("test/RefetchImages", {}, () =>
  ImagesQuery.invalidate({ offset: 0 }),
);

/**
 * Minimal protected workspace child watching all 4 protected admin queries.
 * When the shell unmounts this component on sign-out / null session / 401,
 * `idleTimeToLive: 0` immediately evicts every protected cache entry.
 */
const WorkspaceMessage = UiSchema.TaggedEnum({
  Noop: {},
});

const ProtectedWorkspace = Html.component({
  name: "ProtectedWorkspace",
  props: Schema.Struct({
    searchQuery: Schema.String,
  }),
  model: Schema.Struct({}),
  message: WorkspaceMessage,
  queries: {
    types: { query: ContentTypesQuery, args: () => ({}) },
    entries: {
      query: EntriesQuery,
      args: () => ({
        typeId: postsTypeId,
        search: "",
        state: "all" as const,
        offset: 0,
      }),
    },
    search: {
      query: CrossTypeSearchQuery,
      args: ({ props }) => ({
        typeIds: [postsTypeId, projectsTypeId],
        query: props.searchQuery,
      }),
    },
    images: {
      query: ImagesQuery,
      args: () => ({ offset: 0 }),
    },
  },
}).make({
  init: () => ({}),
  update: {
    Noop: ($) => $.model,
  },
  view: (h) => {
    const typesCount = AsyncResult.isSuccess(h.queries.types) ? h.queries.types.value.length : -1;

    const entriesCount = AsyncResult.isSuccess(h.queries.entries)
      ? h.queries.entries.value.items.length
      : -1;

    const searchCount = AsyncResult.isSuccess(h.queries.search)
      ? h.queries.search.value.reduce((total, group) => total + group.page.items.length, 0)
      : -1;

    const imagesCount = AsyncResult.isSuccess(h.queries.images)
      ? h.queries.images.value.items.length
      : -1;

    return h.section.children(
      `workspace types:${typesCount} entries:${entriesCount} search:${searchCount} images:${imagesCount}`,
    );
  },
});

const ShellMessage = UiSchema.TaggedEnum({
  ClickedSignOut: {},
  SucceededSignOut: {},
  FailedSignOut: {},
  ClickedSignIn: {},
  SucceededSignIn: {},
  FailedSignIn: {},
  ClickedRefreshEntries: {},
  ClickedRefreshImages: {},
  ProtectedRevoked: { reason: Schema.String },
  HandledSessionExpired: {},
});

/**
 * Mini root shell modeling App's auth gate + in-memory EntryEditor preservation.
 */
const AuthShell = Html.component({
  name: "AuthShell",
  model: Schema.Struct({
    editorDraft: Schema.String,
    expired: Schema.Boolean,
    searchQuery: Schema.String,
  }),
  message: ShellMessage,
  queries: {
    session: { query: OwnerSessionQuery, args: () => ({}) },
  },
}).make({
  init: () => ({
    editorDraft: "Unsaved soup recipe",
    expired: false,
    searchQuery: "Soup",
  }),
  subscriptions: () => [
    watchProtectedRevocations((reason) => ShellMessage.ProtectedRevoked({ reason })),
  ],
  update: {
    ClickedSignOut: ($) =>
      $.run(
        SignOutCommand.make().pipe(
          Command.match({
            onSuccess: () => ShellMessage.SucceededSignOut(),
            onFailure: () => ShellMessage.FailedSignOut(),
          }),
        ),
      ),
    SucceededSignOut: ($) => $.evolve({ expired: false }),
    FailedSignOut: ($) => $.model,
    ClickedSignIn: ($) =>
      $.run(
        SignInCommand.make({
          email: "owner@example.com",
          password: Redacted.make("secret-pass"),
        }).pipe(
          Command.match({
            onSuccess: () => ShellMessage.SucceededSignIn(),
            onFailure: () => ShellMessage.FailedSignIn(),
          }),
        ),
      ),
    SucceededSignIn: ($) => $.evolve({ expired: false }),
    FailedSignIn: ($) => $.model,
    ClickedRefreshEntries: ($) => $.run(RefetchEntries.make().pipe(Command.asNoop)),
    ClickedRefreshImages: ($) => $.run(RefetchImages.make().pipe(Command.asNoop)),
    ProtectedRevoked: ($, { reason }) => {
      if (reason !== "session-expired") return $.model;

      return $.evolve({ expired: true }).run(
        ReportSessionExpiredCommand.make().pipe(
          Command.map(() => ShellMessage.HandledSessionExpired()),
        ),
      );
    },
    HandledSessionExpired: ($) => $.model,
  },
  view: (h, model) => {
    const authenticated =
      !model.expired &&
      AsyncResult.isSuccess(h.queries.session) &&
      h.queries.session.value !== null;

    return h.main.children(
      authenticated
        ? h.div(
            ProtectedWorkspace(h, { props: { searchQuery: model.searchQuery } }),
            h.button
              .attr("type", "button")
              .on("click", ShellMessage.ClickedRefreshEntries())
              .children("Refresh entries"),
            h.button
              .attr("type", "button")
              .on("click", ShellMessage.ClickedRefreshImages())
              .children("Refresh images"),
            h.button
              .attr("type", "button")
              .on("click", ShellMessage.ClickedSignOut())
              .children("Sign out"),
          )
        : h.div(
            h.p.children(model.expired ? "gate:expired" : "gate:signed-out"),
            h.button
              .attr("type", "button")
              .on("click", ShellMessage.ClickedSignIn())
              .children("Sign in"),
          ),
      h.section.attr("data-testid", "editor").children(`editor:${model.editorDraft}`),
    );
  },
});

describe("Query invalidation tags", () => {
  it("groups all four protected queries under ProtectedAdminTag and excludes OwnerSessionQuery", () => {
    const entriesArgs = {
      typeId: postsTypeId,
      search: "",
      state: "all" as const,
      offset: 0,
    };

    const searchArgs = { typeIds: [postsTypeId], query: "soup" };
    const imagesArgs = { offset: 0 };

    expect(
      Query.invalidatesEntry({ invalidates: [ProtectedAdminTag] }, ContentTypesQuery, {}),
    ).toBe(true);
    expect(
      Query.invalidatesEntry({ invalidates: [ProtectedAdminTag] }, EntriesQuery, entriesArgs),
    ).toBe(true);
    expect(
      Query.invalidatesEntry(
        { invalidates: [ProtectedAdminTag] },
        CrossTypeSearchQuery,
        searchArgs,
      ),
    ).toBe(true);
    expect(
      Query.invalidatesEntry({ invalidates: [ProtectedAdminTag] }, ImagesQuery, imagesArgs),
    ).toBe(true);
    expect(
      Query.invalidatesEntry({ invalidates: [ProtectedAdminTag] }, OwnerSessionQuery, {}),
    ).toBe(false);

    expect(Query.invalidatesEntry({ invalidates: [OwnerSessionTag] }, OwnerSessionQuery, {})).toBe(
      true,
    );
    expect(Query.invalidatesEntry({ invalidates: [ContentTypesTag] }, ContentTypesQuery, {})).toBe(
      true,
    );
    expect(Query.invalidatesEntry({ invalidates: [EntriesTag] }, EntriesQuery, entriesArgs)).toBe(
      true,
    );
    expect(
      Query.invalidatesEntry({ invalidates: [EntriesTag] }, CrossTypeSearchQuery, searchArgs),
    ).toBe(true);
    expect(
      Query.invalidatesEntry(
        { invalidates: [CrossTypeSearchTag] },
        CrossTypeSearchQuery,
        searchArgs,
      ),
    ).toBe(true);
    expect(Query.invalidatesEntry({ invalidates: [ImagesTag] }, ImagesQuery, imagesArgs)).toBe(
      true,
    );
  });
});

describe("Protected query caching, cancellation, and eviction", () => {
  it("immediately cancels in-flight protected fetches and evicts all protected queries on sign-out", async () => {
    let currentSession: ReturnType<typeof decodedSession> | null = decodedSession();
    let inFlightInterrupted = false;
    let entriesCallCount = 0;

    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const slowEntriesGate = yield* Deferred.make<void>();
          const postEntry = exampleEntry("Soup Manifesto", "published");

          const authLayer = AuthService.testLayer({
            getSession: Effect.sync(() => currentSession),
            signOut: Effect.sync(() => {
              currentSession = null;
            }),
          });

          const apiLayer = AdminApiService.testLayer({
            loadContentTypes: Effect.succeed(decodedContentTypes),
            loadEntries: (typeId, filters) => {
              if (filters.search.length > 0) {
                return Effect.succeed(
                  typeId === postsTypeId ? entryPage([postEntry]) : entryPage([]),
                );
              }

              entriesCallCount += 1;

              if (entriesCallCount === 1) {
                return Effect.succeed(entryPage([postEntry]));
              }

              return Deferred.await(slowEntriesGate).pipe(
                Effect.as(entryPage([exampleEntry("Late leaked draft", "unpublished")])),
                Effect.onInterrupt(() =>
                  Effect.sync(() => {
                    inFlightInterrupted = true;
                  }),
                ),
              );
            },
            listImages: () => Effect.succeed(sampleImagePage),
          });

          const testLayer = adminQueriesLayer.pipe(
            Layer.provide(Layer.merge(authLayer, apiLayer)),
            Layer.provideMerge(TestHost.layer()),
          );

          yield* Effect.gen(function* () {
            const play = yield* HtmlPlay.make(AuthShell, {});
            yield* TestHost.settle;

            yield* play
              .expect(Locator.text("workspace types:3 entries:1 search:1 images:1"))
              .toExist();

            const entriesArgs = {
              typeId: postsTypeId,
              search: "",
              state: "all" as const,
              offset: 0,
            };

            const searchArgs = { typeIds: [postsTypeId, projectsTypeId], query: "Soup" };

            // All 4 protected queries are currently populated in the tree's Query.Cache.
            expect(play.root.entry(ContentTypesQuery, {})).toBeDefined();
            expect(play.root.entry(EntriesQuery, entriesArgs)).toBeDefined();
            expect(play.root.entry(CrossTypeSearchQuery, searchArgs)).toBeDefined();
            expect(play.root.entry(ImagesQuery, { offset: 0 })).toBeDefined();

            // Start a second EntriesQuery fetch so one protected request is in flight during sign-out.
            yield* play.click(HtmlLocator.role("button", { name: "Refresh entries" }));
            expect(play.root.entry(EntriesQuery, entriesArgs)?.fetch).toBe("running");

            const sessionFetchesBeforeSignOut = play.root
              .fetches()
              .filter((f) => f.query === "zupka/OwnerSession").length;

            // Sign out: cancels in-flight fetch, writes null session without refetch, evicts all 4 caches.
            yield* play.click(HtmlLocator.role("button", { name: "Sign out" }));
            yield* TestHost.settle;

            yield* play.expect(Locator.text("gate:signed-out")).toExist();
            expect(inFlightInterrupted).toBe(true);

            // Release the deferred after sign-out to prove no late response can repopulate the cache.
            yield* Deferred.succeed(slowEntriesGate, undefined);
            yield* TestHost.settle;

            expect(play.root.entry(ContentTypesQuery, {})).toBeUndefined();
            expect(play.root.entry(EntriesQuery, entriesArgs)).toBeUndefined();
            expect(play.root.entry(CrossTypeSearchQuery, searchArgs)).toBeUndefined();
            expect(play.root.entry(ImagesQuery, { offset: 0 })).toBeUndefined();

            // SignOutCommand wrote null directly without triggering a redundant getSession call.
            const sessionFetchesAfterSignOut = play.root
              .fetches()
              .filter((f) => f.query === "zupka/OwnerSession").length;

            expect(sessionFetchesAfterSignOut).toBe(sessionFetchesBeforeSignOut);
          }).pipe(Effect.provide(testLayer));
        }),
      ),
    );
  });

  it("cancels in-flight fetches and evicts protected queries when OwnerSessionQuery polls null", async () => {
    let currentSession: ReturnType<typeof decodedSession> | null = decodedSession();
    let inFlightInterrupted = false;
    let imagesCallCount = 0;

    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const slowImagesGate = yield* Deferred.make<void>();
          const postEntry = exampleEntry("Autumn Broth", "published");

          const authLayer = AuthService.testLayer({
            getSession: Effect.sync(() => currentSession),
          });

          const apiLayer = AdminApiService.testLayer({
            loadContentTypes: Effect.succeed(decodedContentTypes),
            loadEntries: (typeId) =>
              Effect.succeed(typeId === postsTypeId ? entryPage([postEntry]) : entryPage([])),
            listImages: () => {
              imagesCallCount += 1;

              if (imagesCallCount === 1) {
                return Effect.succeed(sampleImagePage);
              }

              return Deferred.await(slowImagesGate).pipe(
                Effect.as(sampleImagePage),
                Effect.onInterrupt(() =>
                  Effect.sync(() => {
                    inFlightInterrupted = true;
                  }),
                ),
              );
            },
          });

          const testLayer = adminQueriesLayer.pipe(
            Layer.provide(Layer.merge(authLayer, apiLayer)),
            Layer.provideMerge(TestHost.layer()),
            Layer.provideMerge(TestClock.layer()),
          );

          yield* Effect.gen(function* () {
            const play = yield* HtmlPlay.make(AuthShell, {});
            yield* TestHost.settle;

            yield* play
              .expect(Locator.text("workspace types:3 entries:1 search:1 images:1"))
              .toExist();

            // Start an in-flight ImagesQuery refetch.
            yield* play.click(HtmlLocator.role("button", { name: "Refresh images" }));
            expect(play.root.entry(ImagesQuery, { offset: 0 })?.fetch).toBe("running");

            // Server revokes the session; advance 60s so OwnerSessionQuery's polling interval fires.
            currentSession = null;
            yield* TestClock.adjust("60 seconds");
            yield* TestHost.settle;

            yield* play.expect(Locator.text("gate:signed-out")).toExist();
            expect(inFlightInterrupted).toBe(true);

            expect(play.root.entry(ContentTypesQuery, {})).toBeUndefined();
            expect(
              play.root.entry(EntriesQuery, {
                typeId: postsTypeId,
                search: "",
                state: "all",
                offset: 0,
              }),
            ).toBeUndefined();
            expect(
              play.root.entry(CrossTypeSearchQuery, {
                typeIds: [postsTypeId, projectsTypeId],
                query: "Soup",
              }),
            ).toBeUndefined();
            expect(play.root.entry(ImagesQuery, { offset: 0 })).toBeUndefined();
          }).pipe(Effect.provide(testLayer));
        }),
      ),
    );
  });

  it("evicts protected caches on confirmed 401 while preserving mounted editor state across re-authentication", async () => {
    let currentSession: ReturnType<typeof decodedSession> | null = decodedSession();
    let entriesShould401 = false;
    let siblingInterrupted = false;
    let imagesCallCount = 0;

    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const slowImagesGate = yield* Deferred.make<void>();
          const postEntry = exampleEntry("Winter Stew", "published");

          const authLayer = AuthService.testLayer({
            getSession: Effect.sync(() => currentSession),
            signIn: () =>
              Effect.sync(() => {
                const signedIn = decodedSignIn();
                currentSession = signedIn.session;

                return signedIn.result;
              }),
          });

          const apiLayer = AdminApiService.testLayer({
            loadContentTypes: Effect.succeed(decodedContentTypes),
            loadEntries: (typeId) => {
              if (entriesShould401) {
                return Effect.fail(new AdminReadError({ reason: "session-expired" }));
              }

              return Effect.succeed(
                typeId === postsTypeId ? entryPage([postEntry]) : entryPage([]),
              );
            },
            listImages: () => {
              imagesCallCount += 1;

              if (imagesCallCount === 1) {
                return Effect.succeed(sampleImagePage);
              }

              if (entriesShould401) {
                return Deferred.await(slowImagesGate).pipe(
                  Effect.as(sampleImagePage),
                  Effect.onInterrupt(() =>
                    Effect.sync(() => {
                      siblingInterrupted = true;
                    }),
                  ),
                );
              }

              return Effect.succeed(sampleImagePage);
            },
          });

          const testLayer = adminQueriesLayer.pipe(
            Layer.provide(Layer.merge(authLayer, apiLayer)),
            Layer.provideMerge(TestHost.layer()),
          );

          yield* Effect.gen(function* () {
            const play = yield* HtmlPlay.make(AuthShell, {});
            yield* TestHost.settle;

            yield* play
              .expect(Locator.text("workspace types:3 entries:1 search:1 images:1"))
              .toExist();
            yield* play.expect(Locator.text("editor:Unsaved soup recipe")).toExist();

            const entriesArgs = {
              typeId: postsTypeId,
              search: "",
              state: "all" as const,
              offset: 0,
            };

            // Start a slow sibling ImagesQuery fetch, then trigger a confirmed 401 on EntriesQuery.
            entriesShould401 = true;
            yield* play.click(HtmlLocator.role("button", { name: "Refresh images" }));
            expect(play.root.entry(ImagesQuery, { offset: 0 })?.fetch).toBe("running");

            yield* play.click(HtmlLocator.role("button", { name: "Refresh entries" }));
            yield* TestHost.settle;

            // Confirmed 401 cancelled the sibling fetch, switched to expired gate, and evicted all 4 caches.
            yield* play.expect(Locator.text("gate:expired")).toExist();
            expect(siblingInterrupted).toBe(true);
            expect(play.root.entry(ContentTypesQuery, {})).toBeUndefined();
            expect(play.root.entry(EntriesQuery, entriesArgs)).toBeUndefined();
            expect(
              play.root.entry(CrossTypeSearchQuery, {
                typeIds: [postsTypeId, projectsTypeId],
                query: "Soup",
              }),
            ).toBeUndefined();
            expect(play.root.entry(ImagesQuery, { offset: 0 })).toBeUndefined();

            // Unsaved editor input survived session expiry untouched in memory.
            yield* play.expect(Locator.text("editor:Unsaved soup recipe")).toExist();

            // Re-authenticate: ProtectedCache re-opens and workspace loads fresh data while editor stays intact.
            entriesShould401 = false;
            yield* play.click(HtmlLocator.role("button", { name: "Sign in" }));
            yield* TestHost.settle;

            yield* play
              .expect(Locator.text("workspace types:3 entries:1 search:1 images:1"))
              .toExist();
            yield* play.expect(Locator.text("editor:Unsaved soup recipe")).toExist();
          }).pipe(Effect.provide(testLayer));
        }),
      ),
    );
  });

  it("short-circuits CrossTypeSearchQuery when query is blank and blocks reads while revoked", async () => {
    let entriesRequests = 0;

    const authLayer = AuthService.testLayer();

    const apiLayer = AdminApiService.testLayer({
      loadEntries: (_typeId, filters) =>
        Effect.sync(() => {
          entriesRequests += 1;

          return { items: [], total: 0, limit: ENTRY_PAGE_SIZE, offset: filters.offset };
        }),
    });

    const queriesLayer = adminQueriesLayer.pipe(Layer.provide(Layer.merge(authLayer, apiLayer)));
    const testLayer = Layer.mergeAll(TestQuery.layer(), queriesLayer);

    const blankResults = await Effect.runPromise(
      CrossTypeSearchQuery.get({
        typeIds: [postsTypeId, projectsTypeId],
        query: "   ",
      }).pipe(Effect.provide(testLayer)),
    );

    expect(blankResults).toEqual([]);
    expect(entriesRequests).toBe(0);

    // Once revoked, ProtectedCache interrupts protected reads without hitting AdminApiService.
    const exit = await Effect.runPromiseExit(
      Effect.gen(function* () {
        const protectedCache = yield* ProtectedCache;
        yield* protectedCache.revoke("sign-out");

        return yield* EntriesQuery.get({
          typeId: postsTypeId,
          search: "Soup",
          state: "all",
          offset: 0,
        });
      }).pipe(Effect.provide(testLayer)),
    );

    expect(Exit.isFailure(exit)).toBe(true);
    expect(entriesRequests).toBe(0);
  });
});
