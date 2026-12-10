import { Component, Router } from "@effect/ui";
import { HtmlLocator, HtmlPlay, TestGlobalEvents } from "@effect/ui/html/testing";
import { Locator, Story, TestHost } from "@effect/ui/testing";
import { Deferred, Effect, Layer, Queue, Stream } from "effect";
import { TestClock } from "effect/testing";
import { describe, expect, it } from "vite-plus/test";
import { App, AppMessage } from "./App.ts";
import { SyncTheme } from "./features/theme/theme.ts";
import { ReportSessionExpiredCommand } from "./queries/session-commands.ts";
import { AppRoute } from "./routing/routes.ts";
import { AdminApiService, AdminReadError } from "./services/AdminApiService.ts";
import { AuthError, AuthService } from "./services/AuthService.ts";
import { BrowserService } from "./services/BrowserService.ts";
import { entryPage, exampleEntry } from "./testing/admin-fixtures.ts";
import {
  decodedContentTypes,
  decodedOwnerSession as decodedSession,
  decodedSignInResult,
  makeAppTestLayer as makeAppLayer,
} from "./testing/test-layers.ts";

describe("App root shell, auth gate, routing and navigation", () => {
  it("tracks auth expiry, theme sync, and editor session lifecycle in a pure Story", () => {
    Effect.gen(function* () {
      const story = yield* Story.make(App, { route: AppRoute.Home() });

      story
        .expectHas(SyncTheme)
        .resolve(SyncTheme, Component.noop)
        .loaded("session", decodedSession());
      expect(story.model.hadSession).toBe(true);
      expect(story.model.expired).toBe(false);

      const postType = decodedContentTypes[0];

      if (postType === undefined) {
        throw new Error("Expected at least one content type fixture");
      }

      story.send(AppMessage.OpenedEntry({ type: postType, entry: null }));
      expect(story.model.editor?.type.id).toBe(postType.id);

      // Confirmed 401 expiry preserves the mounted editor session while flagging expiry and revoking cache.
      story
        .send(AppMessage.ProtectedRevoked({ reason: "session-expired" }))
        .expectHas(ReportSessionExpiredCommand)
        .resolve(ReportSessionExpiredCommand, null);
      expect(story.model.expired).toBe(true);
      expect(story.model.editor?.type.id).toBe(postType.id);

      // Theme change updates preference and issues SyncTheme command.
      story
        .send(AppMessage.SelectedTheme({ preference: "dark" }))
        .expectHas(SyncTheme)
        .resolve(SyncTheme, Component.noop);
      expect(story.model.theme.preference).toBe("dark");

      story.send(AppMessage.ClosedEditor());
      expect(story.model.editor).toBeNull();
    }).pipe(Effect.scoped, Effect.runSync);
  });
  it("shows checking state, keeps protected requests behind sign-in, and skips to main content", async () => {
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const gate = yield* Deferred.make<void>();
          let contentTypeLoads = 0;

          const { layer } = makeAppLayer({
            auth: AuthService.testLayer({
              getSession: Deferred.await(gate).pipe(Effect.as(null)),
            }),
            admin: AdminApiService.testLayer({
              loadContentTypes: Effect.sync(() => {
                contentTypeLoads += 1;

                return decodedContentTypes;
              }),
            }),
          });

          yield* Effect.gen(function* () {
            const play = yield* HtmlPlay.make(App, Router.props(AppRoute));

            yield* play
              .expect(
                Locator.and(HtmlLocator.role("status"), Locator.text("Checking your session…")),
              )
              .toExist();
            expect(contentTypeLoads).toBe(0);

            yield* Deferred.succeed(gate, undefined);
            yield* TestHost.settle;

            yield* play.expect(HtmlLocator.role("heading", { name: "Owner sign in" })).toExist();
            expect(contentTypeLoads).toBe(0);

            yield* play.click(HtmlLocator.role("link", { name: "Skip to content" }));
            yield* play.expect(Locator.attr("id", "main-content")).toBeFocused();
          }).pipe(Effect.provide(layer));
        }),
      ),
    );
  });

  it("shows a recovery screen when session verification fails and retries cleanly", async () => {
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          let failSession = true;

          const { layer } = makeAppLayer({
            auth: AuthService.testLayer({
              getSession: Effect.suspend(() =>
                failSession
                  ? Effect.fail(new AuthError({ reason: "unavailable" }))
                  : Effect.succeed(decodedSession()),
              ),
            }),
          });

          yield* Effect.gen(function* () {
            const play = yield* HtmlPlay.make(App, Router.props(AppRoute));

            yield* play
              .expect(HtmlLocator.role("heading", { name: "Unable to check your session" }))
              .toExist();
            yield* play
              .expect(HtmlLocator.role("alert"))
              .toHaveText(
                "Check your connection and try again. Protected content is hidden until your session can be verified.",
              );

            failSession = false;
            yield* play.click(HtmlLocator.role("button", { name: "Try again" }));
            yield* TestHost.settle;

            yield* play.expect(HtmlLocator.role("heading", { name: "Posts" })).toExist();
          }).pipe(Effect.provide(layer));
        }),
      ),
    );
  });

  it("navigates across History API routes, focuses #content-heading, and handles NotFound", async () => {
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const { layer } = makeAppLayer({
            url: "/content",
            auth: AuthService.testLayer({
              getSession: Effect.succeed(decodedSession()),
            }),
          });

          yield* Effect.gen(function* () {
            const play = yield* HtmlPlay.make(App, Router.props(AppRoute));

            yield* play.expect(HtmlLocator.role("heading", { name: "Posts" })).toExist();
            yield* play
              .expect(HtmlLocator.role("link", { name: "Posts" }))
              .toHaveAttribute("aria-current", "page");

            // Navigate via Router to Field notes and verify heading focus & active link.
            const router = yield* Router.Router;
            yield* router.navigate("/content/notes");
            yield* TestHost.settle;

            yield* play.expect(HtmlLocator.role("heading", { name: "Field notes" })).toExist();
            yield* play
              .expect(HtmlLocator.role("link", { name: "Field notes" }))
              .toHaveAttribute("aria-current", "page");
            yield* play.expect(Locator.attr("id", "content-heading")).toBeFocused();

            // Navigate to Images.
            yield* router.navigate("/images");
            yield* TestHost.settle;

            yield* play.expect(HtmlLocator.role("heading", { name: "Images" })).toExist();
            yield* play
              .expect(HtmlLocator.role("link", { name: "Images" }))
              .toHaveAttribute("aria-current", "page");
            yield* play.expect(Locator.attr("id", "content-heading")).toBeFocused();

            // Navigate to an unknown content type.
            yield* router.navigate("/content/missing-type");
            yield* TestHost.settle;

            yield* play
              .expect(HtmlLocator.role("heading", { name: "Content type not found" }))
              .toExist();
            yield* play.expect(Locator.attr("id", "content-heading")).toBeFocused();
          }).pipe(Effect.provide(layer));
        }),
      ),
    );
  });

  it("persists theme switching via Sidebar ToggleGroup and follows live OS theme changes", async () => {
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const systemEvents = yield* Queue.unbounded<boolean>();
          const synced: Array<string> = [];
          const stored = new Map<string, string>();

          const { layer } = makeAppLayer({
            auth: AuthService.testLayer({
              getSession: Effect.succeed(decodedSession()),
            }),
            browser: BrowserService.testLayer({
              getStorageItem: (key) => Effect.sync(() => stored.get(key) ?? null),
              setStorageItem: (key, value) =>
                Effect.sync(() => {
                  stored.set(key, value);
                }),
              watchSystemDark: Stream.fromQueue(systemEvents),
              syncTheme: (preference, resolved) =>
                Effect.sync(() => {
                  synced.push(`${preference}:${resolved}`);
                }),
            }),
          });

          yield* Effect.gen(function* () {
            const play = yield* HtmlPlay.make(App, Router.props(AppRoute));

            yield* play.expect(HtmlLocator.role("heading", { name: "Posts" })).toExist();
            expect(synced).toEqual(["system:light"]);

            // Live OS switch while preference is "system".
            yield* Queue.offer(systemEvents, true);
            yield* Effect.yieldNow;
            yield* TestHost.settle;
            expect(synced.at(-1)).toBe("system:dark");

            // Explicitly pick Light in Sidebar ToggleGroup.
            yield* play.click(HtmlLocator.role("button", { name: "Light" }));
            yield* TestHost.settle;
            expect(stored.get("zupka.theme")).toBe("light");
            expect(synced.at(-1)).toBe("light:light");

            // Explicitly pick Dark in Sidebar ToggleGroup.
            yield* play.click(HtmlLocator.role("button", { name: "Dark" }));
            yield* TestHost.settle;
            expect(stored.get("zupka.theme")).toBe("dark");
            expect(synced.at(-1)).toBe("dark:dark");
          }).pipe(Effect.provide(layer));
        }),
      ),
    );
  });

  it("signs in, signs out cleanly without expired notice, and reports sign-out errors", async () => {
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          let signedIn = false;
          let failSignOut = true;

          const { layer } = makeAppLayer({
            auth: AuthService.testLayer({
              getSession: Effect.sync(() => (signedIn ? decodedSession() : null)),
              signIn: () =>
                Effect.sync(() => {
                  signedIn = true;

                  return decodedSignInResult();
                }),
              signOut: Effect.suspend(() => {
                if (failSignOut) {
                  return Effect.fail(new AuthError({ reason: "unavailable" }));
                }

                signedIn = false;

                return Effect.void;
              }),
            }),
          });

          yield* Effect.gen(function* () {
            const play = yield* HtmlPlay.make(App, Router.props(AppRoute));

            yield* play.expect(HtmlLocator.role("heading", { name: "Owner sign in" })).toExist();
            yield* play.type(HtmlLocator.label("Email"), "owner@example.invalid");
            yield* play.type(HtmlLocator.label("Password"), "secret");
            yield* play.submit(Locator.tag("form"));
            yield* TestHost.settle;

            yield* play.expect(HtmlLocator.role("heading", { name: "Posts" })).toExist();

            // Failed sign-out stays signed in and shows an alert.
            yield* play.click(HtmlLocator.role("button", { name: "Sign out" }));
            yield* TestHost.settle;

            yield* play
              .expect(
                Locator.and(
                  HtmlLocator.role("alert"),
                  Locator.text("Sign out failed. Please try again."),
                ),
              )
              .toExist();

            // Successful sign-out returns to OwnerLogin without expired banner.
            failSignOut = false;
            yield* play.click(HtmlLocator.role("button", { name: "Sign out" }));
            yield* TestHost.settle;

            yield* play.expect(HtmlLocator.role("heading", { name: "Owner sign in" })).toExist();
            yield* play
              .expect(
                Locator.and(
                  HtmlLocator.role("status"),
                  Locator.text("Your session ended. Sign in again to continue."),
                ),
              )
              .toBeAbsent();
          }).pipe(Effect.provide(layer));
        }),
      ),
    );
  });

  it("preserves unsaved editor state across focus/reconnect session expiry and re-authentication", async () => {
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          let authenticated = true;

          const { layer } = makeAppLayer({
            auth: AuthService.testLayer({
              getSession: Effect.sync(() => (authenticated ? decodedSession() : null)),
              signIn: () =>
                Effect.sync(() => {
                  authenticated = true;

                  return decodedSignInResult();
                }),
            }),
          });

          yield* Effect.gen(function* () {
            const play = yield* HtmlPlay.make(App, Router.props(AppRoute));

            yield* play.expect(HtmlLocator.role("heading", { name: "Posts" })).toExist();

            // Open the in-app editor and type unsaved input.
            yield* play.click(HtmlLocator.role("button", { name: "New entry" }));
            yield* play.expect(Locator.attr("id", "editor-heading")).toBeFocused();
            yield* play.type(HtmlLocator.label("Title"), "Unsaved soup draft");
            yield* play.expect(HtmlLocator.label("Title")).toHaveValue("Unsaved soup draft");

            // Expire session on window focus revalidation.
            authenticated = false;
            yield* TestGlobalEvents.fire("window", "focus", {});
            yield* TestHost.settle;

            yield* play.expect(HtmlLocator.role("heading", { name: "Owner sign in" })).toExist();
            yield* play
              .expect(HtmlLocator.role("status"))
              .toHaveText("Your session ended. Sign in again to continue.");
            // Editor is removed from DOM while unauthenticated.
            yield* play.expect(HtmlLocator.label("Title")).toBeAbsent();

            // Re-authenticate: editor returns with unsaved input preserved by h.keepAlive.
            yield* play.type(HtmlLocator.label("Email"), "owner@example.invalid");
            yield* play.type(HtmlLocator.label("Password"), "secret");
            yield* play.submit(Locator.tag("form"));
            yield* TestHost.settle;

            yield* play.expect(HtmlLocator.label("Title")).toHaveValue("Unsaved soup draft");

            // Closing the dirty editor prompts for confirmation, then returns to Workspace and focuses #content-heading.
            yield* play.click(HtmlLocator.role("button", { name: "Back to Posts" }));
            yield* play.click(HtmlLocator.role("button", { name: "Discard changes" }));
            yield* TestHost.settle;

            yield* play.expect(HtmlLocator.role("heading", { name: "Posts" })).toExist();
            yield* play.expect(Locator.attr("id", "content-heading")).toBeFocused();
          }).pipe(Effect.provide(layer));
        }),
      ),
    );
  });

  it("evicts protected content immediately when a confirmed 401 session-expired occurs", async () => {
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          let expireApi = true;

          const { layer } = makeAppLayer({
            auth: AuthService.testLayer({
              getSession: Effect.succeed(decodedSession()),
            }),
            admin: AdminApiService.testLayer({
              loadContentTypes: Effect.suspend(() =>
                expireApi
                  ? Effect.fail(new AdminReadError({ reason: "session-expired" }))
                  : Effect.succeed(decodedContentTypes),
              ),
            }),
          });

          yield* Effect.gen(function* () {
            const play = yield* HtmlPlay.make(App, Router.props(AppRoute));

            yield* play.expect(HtmlLocator.role("heading", { name: "Owner sign in" })).toExist();
            yield* play
              .expect(HtmlLocator.role("status"))
              .toHaveText("Your session ended. Sign in again to continue.");

            expireApi = false;
            yield* TestHost.setOnline(false);
            yield* TestHost.settle;
            yield* TestHost.setOnline(true);
            yield* TestHost.settle;

            yield* play.expect(HtmlLocator.role("heading", { name: "Posts" })).toExist();
          }).pipe(Effect.provide(layer));
        }),
      ),
    );
  });

  it("handles Workspace content-types failure, retry recovery, empty state, and skip link", async () => {
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          let mode: "fail" | "empty" | "ready" = "fail";

          const { layer } = makeAppLayer({
            auth: AuthService.testLayer({
              getSession: Effect.succeed(decodedSession()),
            }),
            admin: AdminApiService.testLayer({
              loadContentTypes: Effect.suspend(() => {
                if (mode === "fail") {
                  return Effect.fail(new AdminReadError({ reason: "unavailable" }));
                }

                if (mode === "empty") {
                  return Effect.succeed([]);
                }

                return Effect.succeed(decodedContentTypes);
              }),
            }),
          });

          yield* Effect.gen(function* () {
            const play = yield* HtmlPlay.make(App, Router.props(AppRoute));

            yield* play.expect(HtmlLocator.role("heading", { name: "Your content" })).toExist();
            yield* play
              .expect(HtmlLocator.role("alert"))
              .toHaveText(/Unable to load content types\. Check your connection and try again\./);

            // Retry into empty configuration state.
            mode = "empty";
            yield* play.click(HtmlLocator.role("button", { name: "Try again" }));
            yield* TestHost.settle;

            yield* play
              .expect(HtmlLocator.role("heading", { name: "No content types configured" }))
              .toExist();

            // Skip to content inside Workspace focuses #main-content.
            yield* play.click(HtmlLocator.role("link", { name: "Skip to content" }));
            yield* play.expect(Locator.attr("id", "main-content")).toBeFocused();
          }).pipe(Effect.provide(layer));
        }),
      ),
    );
  });

  it("opens entries via Ctrl+K ContentSearch into EntryEditor and renders ImageLibrary on /images", async () => {
    const soupEntry = exampleEntry("Autumn Broth Guide", "published");

    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const { layer } = makeAppLayer({
            auth: AuthService.testLayer({
              getSession: Effect.succeed(decodedSession()),
            }),
            admin: AdminApiService.testLayer({
              loadContentTypes: Effect.succeed(decodedContentTypes),
              loadEntries: (typeId, filters) =>
                Effect.succeed(
                  typeId === "posts" &&
                    (filters.search === "" ||
                      soupEntry.draft.title.toLowerCase().includes(filters.search.toLowerCase()))
                    ? entryPage([soupEntry])
                    : entryPage([]),
                ),
            }),
          });

          yield* Effect.gen(function* () {
            const play = yield* HtmlPlay.make(App, Router.props(AppRoute));

            yield* play
              .expect(HtmlLocator.role("button", { name: "Autumn Broth Guide" }))
              .toExist();

            // Open Ctrl+K command palette, search, and open matching entry into EditorShell.
            yield* TestGlobalEvents.fire("document", "keydown", { key: "k", ctrl: true });
            yield* TestHost.settle;

            const searchInput = HtmlLocator.role("combobox", { name: "Search entries" });
            yield* play.type(searchInput, "Autumn");
            yield* TestClock.adjust("200 millis");
            yield* TestHost.settle;

            yield* play.keydown(searchInput, "Enter");
            yield* TestHost.settle;

            yield* play.expect(HtmlLocator.label("Title")).toHaveValue("Autumn Broth Guide");

            // Close editor and navigate to /images -> renders ImageLibrary empty state and dropzone.
            yield* play.click(HtmlLocator.role("button", { name: "Back to Posts" }));
            yield* TestHost.settle;

            const router = yield* Router.Router;
            yield* router.navigate("/images");
            yield* TestHost.settle;

            yield* play.expect(HtmlLocator.role("heading", { name: "Images" })).toExist();
            yield* play.expect(Locator.text("Drop an image here to upload")).toExist();
            yield* play.expect(HtmlLocator.role("heading", { name: "No images yet" })).toExist();
          }).pipe(Effect.provide(Layer.merge(layer, TestClock.layer())));
        }),
      ),
    );
  });
});
