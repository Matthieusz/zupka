import { OperationHttpError } from "@yielded/auth/OperationHttp";
import { PasswordRejected } from "@yielded/auth/Password";
import { Command, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { HtmlLocator, HtmlPlay } from "@effect/ui/html/testing";
import { Locator, TestHost } from "@effect/ui/testing";
import {
  EntryError,
  EntryInvalid,
  ImageBusy,
  ImageInUse,
  ImageInvalid,
  ImageTooLarge,
} from "@zupka/contracts";
import { ContentTypeId, ImageId, InvalidImageReference } from "@zupka/shared";
import { Cause, Effect, Exit, Fiber, Layer, Option, Redacted, Schema, Stream } from "effect";
import { HttpClient, HttpClientError, HttpClientRequest, HttpClientResponse } from "effect/http";
import { describe, expect, it } from "vite-plus/test";
import { ThemeEnvironment } from "../features/theme/theme.ts";
import {
  authResponse,
  contentTypes,
  entryPage,
  exampleEntry,
  ownerSession,
} from "../testing/admin-fixtures.ts";
import {
  AdminApiService,
  AdminReadError,
  CSRF_HEADER,
  CSRF_VALUE,
  ENTRY_PAGE_SIZE,
  EditorError,
  EditorErrorReason,
  classifyAdminReadError,
  classifyEditorError,
  editorMessages,
} from "./AdminApiService.ts";
import { AuthError, AuthService, classifyAuthError } from "./AuthService.ts";
import {
  BrowserService,
  ReadTextSelection,
  TextSelection,
  watchBeforeUnloadGuard,
} from "./BrowserService.ts";

interface RecordedRequest {
  readonly method: string;
  readonly url: string;
  readonly urlParams: ReadonlyArray<readonly [string, string]>;
  readonly csrf: string | undefined;
}

const makeFakeHttpClient = (
  handler: (request: HttpClientRequest.HttpClientRequest) => Response,
) => {
  const requests: Array<RecordedRequest> = [];

  const client = HttpClient.make((request) =>
    Effect.sync(() => {
      requests.push({
        method: request.method,
        url: request.url,
        urlParams: Array.from(request.urlParams, ([key, value]) => [
          key,
          Redacted.isRedacted(value) ? Redacted.value(value) : value,
        ]),
        csrf: request.headers[CSRF_HEADER],
      });

      return HttpClientResponse.fromWeb(request, handler(request));
    }),
  );

  return {
    requests,
    layer: Layer.succeed(HttpClient.HttpClient, client),
  };
};

const authenticatedWireResponse = (rawSession: ReturnType<typeof ownerSession>) =>
  new Response(
    `{"_tag":"Success","value":{"_tag":"Authenticated","session":${JSON.stringify(rawSession)}}}`,
    { headers: { "content-type": "application/json" } },
  );

describe("AuthService", () => {
  it("decodes session, sign-in, and sign-out through Yielded Auth over HttpClient", async () => {
    const rawSession = ownerSession();

    const { requests, layer: httpLayer } = makeFakeHttpClient((request) => {
      if (request.url.endsWith("/api/auth/getSession")) {
        return authResponse(rawSession);
      }

      if (request.url.endsWith("/api/auth/signIn")) {
        return authenticatedWireResponse(rawSession);
      }

      if (request.url.endsWith("/api/auth/signOut")) {
        return authResponse({ clearCredential: true, invalidation: "revoked" });
      }

      return new Response("Not found", { status: 404 });
    });

    const authLayer = AuthService.fromHttpClient("http://admin.zupka.test").pipe(
      Layer.provide(httpLayer),
    );

    const result = await Effect.runPromise(
      Effect.gen(function* () {
        const auth = yield* AuthService;
        const session = yield* auth.getSession;

        const signedIn = yield* auth.signIn({
          email: "owner@example.com",
          password: Redacted.make("correct-horse-battery-staple"),
        });

        yield* auth.signOut;

        return { session, signedIn };
      }).pipe(Effect.provide(authLayer)),
    );

    expect(result.session?.subjectId).toBe("owner");
    expect(result.session?.claims.role).toBe("owner");
    expect(result.signedIn._tag).toBe("Authenticated");
    expect(requests.map((r) => `${r.method} ${r.url}`)).toEqual([
      "POST http://admin.zupka.test/api/auth/getSession",
      "POST http://admin.zupka.test/api/auth/signIn",
      "POST http://admin.zupka.test/api/auth/signOut",
    ]);
  });

  it("classifies auth failures into safe AuthError reasons", () => {
    expect(classifyAuthError(new PasswordRejected({})).reason).toBe("invalid-credentials");
    expect(classifyAuthError(new OperationHttpError({ reason: "origin" })).reason).toBe(
      "forbidden",
    );
    expect(classifyAuthError(new OperationHttpError({ reason: "csrf" })).reason).toBe("forbidden");
    expect(classifyAuthError(new OperationHttpError({ reason: "credentials" })).reason).toBe(
      "invalid-credentials",
    );
    expect(classifyAuthError(new OperationHttpError({ reason: "network" })).reason).toBe(
      "unavailable",
    );
    expect(classifyAuthError(new Error("boom")).reason).toBe("unavailable");
  });

  it("provides deterministic defaults and overrides in AuthService.testLayer", async () => {
    const exit = await Effect.runPromiseExit(
      Effect.gen(function* () {
        const auth = yield* AuthService;
        const session = yield* auth.getSession;
        expect(session).toBeNull();
        yield* auth.signOut;

        return yield* auth.signIn({
          email: "owner@example.com",
          password: Redacted.make("wrong"),
        });
      }).pipe(Effect.provide(AuthService.testLayer())),
    );

    expect(Exit.isFailure(exit)).toBe(true);

    if (Exit.isFailure(exit)) {
      const error = Cause.findErrorOption(exit.cause);
      expect(Option.isSome(error)).toBe(true);

      if (Option.isSome(error)) {
        expect(Schema.is(AuthError)(error.value)).toBe(true);
      }
    }
  });
});

describe("AdminApiService", () => {
  it("attaches x-effect-auth-csrf: 1 and decodes entries and images responses", async () => {
    const postsTypeId = Schema.decodeSync(ContentTypeId)("posts");
    const entry = exampleEntry("Editorial draft", "unpublished");
    const imageId = Schema.decodeSync(ImageId)("00000000-0000-4000-8000-000000000099");

    const managedImage = {
      id: imageId,
      mediaType: "image/png" as const,
      bytes: 128,
      width: 64,
      height: 64,
      createdAt: "2026-10-14T12:00:00.000Z",
      state: "active" as const,
      url: `/api/images/${imageId}`,
    };

    const { requests, layer: httpLayer } = makeFakeHttpClient((request) => {
      if (request.url.endsWith("/api/admin/content-types")) {
        return Response.json(contentTypes);
      }

      if (request.method === "GET" && request.url.endsWith("/api/admin/entries/posts")) {
        return Response.json(entryPage([entry]));
      }

      if (
        request.method === "GET" &&
        request.url.endsWith(`/api/admin/entries/posts/${entry.id}`)
      ) {
        return Response.json(entry);
      }

      if (request.method === "POST" && request.url.endsWith("/api/admin/entries/posts")) {
        return Response.json(entry);
      }

      if (
        request.method === "DELETE" &&
        request.url.endsWith(`/api/admin/entries/posts/${entry.id}`)
      ) {
        return Response.json({ deleted: entry.id });
      }

      if (request.method === "GET" && request.url.endsWith("/api/admin/images")) {
        return Response.json({ items: [managedImage], total: 1, limit: 20, offset: 0 });
      }

      if (request.method === "DELETE" && request.url.endsWith(`/api/admin/images/${imageId}`)) {
        return Response.json({ deleted: imageId });
      }

      return new Response("Not found", { status: 404 });
    });

    const apiLayer = AdminApiService.fromHttpClient("http://admin.zupka.test").pipe(
      Layer.provide(httpLayer),
    );

    const result = await Effect.runPromise(
      Effect.gen(function* () {
        const api = yield* AdminApiService;
        const types = yield* api.loadContentTypes;

        const page = yield* api.loadEntries(postsTypeId, {
          search: "Editorial",
          state: "all",
          offset: 0,
        });

        const fetched = yield* api.getEntry(entry);

        const created = yield* api.writeEntry({
          kind: "create",
          typeId: postsTypeId,
          content: entry.draft,
        });

        const deletedEntry = yield* api.writeEntry({ kind: "delete", entry });
        const images = yield* api.listImages(0);
        const deletedImage = yield* api.deleteImage(imageId);

        return { types, page, fetched, created, deletedEntry, images, deletedImage };
      }).pipe(Effect.provide(apiLayer)),
    );

    expect(result.types).toHaveLength(3);
    expect(result.page.items[0]?.draft.title).toBe("Editorial draft");
    expect(result.fetched.id).toBe(entry.id);
    expect(result.created?.id).toBe(entry.id);
    expect(result.deletedEntry).toBeNull();
    expect(result.images.items[0]?.id).toBe(imageId);
    expect(result.deletedImage.deleted).toBe(imageId);

    for (const recorded of requests) {
      expect(recorded.csrf).toBe(CSRF_VALUE);
    }

    const listRequest = requests.find(
      (r) => r.method === "GET" && r.url.endsWith("/api/admin/entries/posts"),
    );

    expect(listRequest?.urlParams).toContainEqual(["limit", String(ENTRY_PAGE_SIZE)]);
    expect(listRequest?.urlParams.some(([key]) => key === "state")).toBe(false);
  });

  it("classifies 401 and 403 HTTP responses into AdminReadError and EditorError", async () => {
    const { layer: httpLayer } = makeFakeHttpClient(
      (request) =>
        new Response(null, {
          status: request.url.includes("content-types") ? 401 : 403,
        }),
    );

    const apiLayer = AdminApiService.fromHttpClient("http://admin.zupka.test").pipe(
      Layer.provide(httpLayer),
    );

    const postsTypeId = Schema.decodeSync(ContentTypeId)("posts");

    const outcomes = await Effect.runPromise(
      Effect.gen(function* () {
        const api = yield* AdminApiService;
        const typesExit = yield* Effect.exit(api.loadContentTypes);

        const entriesExit = yield* Effect.exit(
          api.loadEntries(postsTypeId, { search: "", state: "published", offset: 0 }),
        );

        const imagesExit = yield* Effect.exit(api.listImages(0));

        return { typesExit, entriesExit, imagesExit };
      }).pipe(Effect.provide(apiLayer)),
    );

    expect(Exit.isFailure(outcomes.typesExit)).toBe(true);

    if (Exit.isFailure(outcomes.typesExit)) {
      const error = Cause.findErrorOption(outcomes.typesExit.cause);
      expect(Option.isSome(error)).toBe(true);

      if (Option.isSome(error)) {
        expect(Schema.is(AdminReadError)(error.value)).toBe(true);
        expect(error.value.reason).toBe("session-expired");
      }
    }

    expect(Exit.isFailure(outcomes.entriesExit)).toBe(true);

    if (Exit.isFailure(outcomes.entriesExit)) {
      const error = Cause.findErrorOption(outcomes.entriesExit.cause);
      expect(Option.isSome(error)).toBe(true);

      if (Option.isSome(error)) {
        expect(Schema.is(AdminReadError)(error.value)).toBe(true);
        expect(error.value.reason).toBe("forbidden");
      }
    }

    expect(Exit.isFailure(outcomes.imagesExit)).toBe(true);

    if (Exit.isFailure(outcomes.imagesExit)) {
      const error = Cause.findErrorOption(outcomes.imagesExit.cause);
      expect(Option.isSome(error)).toBe(true);

      if (Option.isSome(error)) {
        expect(Schema.is(EditorError)(error.value)).toBe(true);
        expect(error.value.reason).toBe("forbidden");
      }
    }
  });

  it("maps every contract error to a safe EditorError and recovery message", () => {
    const request = HttpClientRequest.get("http://admin.zupka.test/api/admin/content-types");

    const statusError = (status: number) =>
      new HttpClientError.HttpClientError({
        reason: new HttpClientError.StatusCodeError({
          request,
          response: HttpClientResponse.fromWeb(request, new Response(null, { status })),
        }),
      });

    expect(classifyAdminReadError(statusError(401)).reason).toBe("session-expired");
    expect(classifyAdminReadError(statusError(403)).reason).toBe("forbidden");
    expect(classifyAdminReadError(statusError(503)).reason).toBe("unavailable");

    expect(classifyEditorError(new EntryError({ reason: "stale-revision" })).reason).toBe(
      "stale-revision",
    );
    expect(classifyEditorError(new EntryError({ reason: "slug-taken" })).reason).toBe("slug-taken");
    expect(classifyEditorError(new EntryError({ reason: "slug-locked" })).reason).toBe(
      "slug-locked",
    );
    expect(classifyEditorError(new EntryError({ reason: "published-entry" })).reason).toBe(
      "published-entry",
    );
    expect(classifyEditorError(new EntryInvalid({})).reason).toBe("invalid");
    expect(
      classifyEditorError(new InvalidImageReference({ reason: "invalid-destination" })).reason,
    ).toBe("invalid");
    expect(classifyEditorError(new ImageInUse({ references: [] })).reason).toBe("image-in-use");
    expect(classifyEditorError(new ImageInvalid({})).reason).toBe("image-invalid");
    expect(classifyEditorError(new ImageTooLarge({})).reason).toBe("image-too-large");
    expect(classifyEditorError(new ImageBusy({})).reason).toBe("image-busy");
    expect(classifyEditorError(statusError(401)).reason).toBe("session-expired");
    expect(classifyEditorError(statusError(403)).reason).toBe("forbidden");
    expect(classifyEditorError(statusError(500)).reason).toBe("unavailable");

    for (const reason of EditorErrorReason.literals) {
      expect(editorMessages[reason].length).toBeGreaterThan(0);
    }
  });
});

describe("BrowserService", () => {
  it("handles localStorage, theme sync, text selection, and scoped beforeunload in Live layer", async () => {
    window.localStorage.clear();
    document.body.innerHTML = '<textarea id="md-body">Hello editorial world</textarea>';
    const textarea = document.getElementById("md-body");

    if (textarea instanceof HTMLTextAreaElement) {
      textarea.setSelectionRange(6, 15);
    }

    const result = await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const browser = yield* BrowserService;
          yield* browser.setStorageItem("zupka.test", "ok");
          const stored = yield* browser.getStorageItem("zupka.test");
          yield* browser.removeStorageItem("zupka.test");
          const removed = yield* browser.getStorageItem("zupka.test");

          const selection = yield* browser.readTextSelection("md-body");
          const missing = yield* browser.readTextSelection("does-not-exist");

          // Attach beforeunload guard inside a child fiber, fire event, then interrupt to detach.
          const guardFiber = yield* Stream.runDrain(browser.beforeUnloadGuard).pipe(
            Effect.forkChild,
          );

          yield* Effect.yieldNow;

          const guardedEvent = new Event("beforeunload", { cancelable: true });
          window.dispatchEvent(guardedEvent);
          const preventedWhileActive = guardedEvent.defaultPrevented;

          yield* Fiber.interrupt(guardFiber);

          const unguardedEvent = new Event("beforeunload", { cancelable: true });
          window.dispatchEvent(unguardedEvent);
          const preventedAfterRelease = unguardedEvent.defaultPrevented;

          return {
            stored,
            removed,
            selection,
            missing,
            preventedWhileActive,
            preventedAfterRelease,
          };
        }),
      ).pipe(Effect.provide(BrowserService.Live)),
    );

    expect(result.stored).toBe("ok");
    expect(result.removed).toBeNull();
    expect(result.selection).toEqual(Option.some({ start: 6, end: 15 }));
    expect(result.missing).toEqual(Option.none());
    expect(result.preventedWhileActive).toBe(true);
    expect(result.preventedAfterRelease).toBe(false);
  });

  it("adapts BrowserService into ThemeEnvironment cleanly", async () => {
    const synced: Array<string> = [];

    const browserLayer = BrowserService.testLayer({
      syncTheme: (preference, resolved) =>
        Effect.sync(() => {
          synced.push(`${preference}:${resolved}`);
        }),
    });

    const themeLayer = BrowserService.themeEnvironmentLayer.pipe(Layer.provide(browserLayer));

    const pref = await Effect.runPromise(
      Effect.gen(function* () {
        const themeEnv = yield* ThemeEnvironment;
        yield* themeEnv.writePreference("dark");
        yield* themeEnv.syncDocument("dark", "dark");

        return yield* themeEnv.readPreference;
      }).pipe(Effect.provide(themeLayer)),
    );

    expect(pref).toBe("dark");
    expect(synced).toEqual(["dark:dark"]);
  });

  it("runs ReadTextSelection command and watchBeforeUnloadGuard subscription inside a component", async () => {
    let guardAcquires = 0;
    let guardReleases = 0;

    const HarnessMessage = UiSchema.TaggedEnum({
      ToggledDirty: {},
      RequestedSelection: {},
      ReceivedSelection: { selection: Schema.Option(TextSelection) },
    });

    const Harness = Html.component({
      name: "BrowserHarness",
      model: Schema.Struct({
        dirty: Schema.Boolean,
        selection: Schema.String,
      }),
      message: HarnessMessage,
    }).make({
      init: () => ({ dirty: false, selection: "none" }),
      update: {
        ToggledDirty: ($) => $.evolve({ dirty: (dirty) => !dirty }),
        RequestedSelection: ($) =>
          $.run(
            ReadTextSelection.make({ elementId: "body" }).pipe(
              Command.map((selection) => HarnessMessage.ReceivedSelection({ selection })),
            ),
          ),
        ReceivedSelection: ($, { selection }) =>
          $.evolve({
            selection: Option.match(selection, {
              onNone: () => "none",
              onSome: ({ start, end }) => `${start}:${end}`,
            }),
          }),
      },
      subscriptions: ({ model }) =>
        model.dirty ? [watchBeforeUnloadGuard<typeof HarnessMessage.Type>()] : [],
      view: (h, model) =>
        h.div(
          h.p.children(`dirty:${String(model.dirty)} selection:${model.selection}`),
          h.button
            .attr("type", "button")
            .on("click", HarnessMessage.ToggledDirty())
            .children("Toggle dirty"),
          h.button
            .attr("type", "button")
            .on("click", HarnessMessage.RequestedSelection())
            .children("Read selection"),
        ),
    });

    const browserLayer = BrowserService.testLayer({
      beforeUnloadGuard: Stream.unwrap(
        Effect.acquireRelease(
          Effect.sync(() => {
            guardAcquires += 1;
          }),
          () =>
            Effect.sync(() => {
              guardReleases += 1;
            }),
        ).pipe(Effect.as(Stream.never)),
      ),
      readTextSelection: () => Effect.succeedSome({ start: 2, end: 7 }),
    });

    const testLayer = Layer.mergeAll(
      TestHost.layer(),
      browserLayer,
      ReadTextSelection.layer.pipe(Layer.provide(browserLayer)),
    );

    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const play = yield* HtmlPlay.make(Harness, {});
          yield* play.expect(Locator.text("dirty:false selection:none")).toExist();
          expect(guardAcquires).toBe(0);

          yield* play.click(HtmlLocator.role("button", { name: "Toggle dirty" }));
          yield* play.expect(Locator.text("dirty:true selection:none")).toExist();
          expect(guardAcquires).toBe(1);
          expect(guardReleases).toBe(0);

          yield* play.click(HtmlLocator.role("button", { name: "Read selection" }));
          yield* play.expect(Locator.text("dirty:true selection:2:7")).toExist();

          yield* play.click(HtmlLocator.role("button", { name: "Toggle dirty" }));
          yield* play.expect(Locator.text("dirty:false selection:2:7")).toExist();
          expect(guardReleases).toBe(1);
        }).pipe(Effect.provide(testLayer)),
      ),
    );
  });
});
