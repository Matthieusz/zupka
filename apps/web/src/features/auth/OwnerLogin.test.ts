import { HtmlLocator, HtmlPlay, HtmlScene } from "@effect/ui/html/testing";
import { Locator, Story, TestHost } from "@effect/ui/testing";
import { Deferred, Effect, Redacted } from "effect";
import { describe, expect, it } from "vite-plus/test";
import { SignInCommand } from "../../queries/session-commands.ts";
import { AuthError, type SignInCredentials } from "../../services/AuthService.ts";
import {
  decodedSignInResult,
  makeAuthTestLayer,
  makeComponentTestLayer,
} from "../../testing/test-layers.ts";
import {
  OwnerLogin,
  OwnerLoginEvents,
  OwnerLoginMessage,
  sanitizeOwnerLoginForRestore,
} from "./OwnerLogin.ts";

describe("OwnerLogin", () => {
  it("strips secret passwords and transient state during history restore", () => {
    expect(OwnerLogin.definition.restore).toBe(sanitizeOwnerLoginForRestore);

    const restored = sanitizeOwnerLoginForRestore({
      email: "owner@example.invalid",
      password: Redacted.make("top-secret-password"),
      submitting: true,
      error: "invalid-credentials",
    });

    expect(restored.email).toBe("owner@example.invalid");
    expect(Redacted.value(restored.password)).toBe("");
    expect(restored.submitting).toBe(false);
    expect(restored.error).toBeNull();
  });

  it("drives submission, error clearing, and SignedIn emission in a pure Story + HtmlScene", () => {
    Effect.gen(function* () {
      const story = yield* Story.make(OwnerLogin, { expired: true });

      story
        .send(OwnerLoginMessage.UpdatedEmail({ value: "owner@example.invalid" }))
        .send(OwnerLoginMessage.UpdatedPassword({ value: Redacted.make("wrong-secret") }))
        .send(OwnerLoginMessage.SubmittedForm())
        .expectHas(SignInCommand)
        .keepPending(SignInCommand);

      expect(story.model.submitting).toBe(true);

      // Duplicate submit while submitting does not issue another SignInCommand.
      story.send(OwnerLoginMessage.SubmittedForm());
      expect(story.pending.length).toBe(1);

      story.fail(SignInCommand, new AuthError({ reason: "invalid-credentials" }));
      expect(story.model.submitting).toBe(false);
      expect(story.model.error).toBe("invalid-credentials");
      expect(Redacted.value(story.model.password)).toBe("");

      story
        .send(OwnerLoginMessage.UpdatedPassword({ value: Redacted.make("correct-secret") }))
        .send(OwnerLoginMessage.SubmittedForm())
        .expectHas(SignInCommand)
        .resolve(SignInCommand, decodedSignInResult())
        .emitted(OwnerLoginEvents.SignedIn());

      expect(story.model.submitting).toBe(false);
      expect(story.model.error).toBeNull();
      expect(Redacted.value(story.model.password)).toBe("");

      const scene = yield* HtmlScene.make(OwnerLogin, { expired: true });
      scene.expect(HtmlLocator.role("heading", { name: "Owner sign in" })).toExist();
      scene
        .expect(HtmlLocator.role("status"))
        .toHaveText("Your session ended. Sign in again to continue.");
    }).pipe(Effect.scoped, Effect.runSync);
  });

  it("disables duplicate submissions, clears password on rejection, and keeps email", async () => {
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const gate = yield* Deferred.make<void>();
          let attempts = 0;

          const testLayer = makeComponentTestLayer({
            auth: makeAuthTestLayer({
              signIn: () =>
                Effect.gen(function* () {
                  attempts += 1;
                  yield* Deferred.await(gate);

                  return yield* new AuthError({ reason: "invalid-credentials" });
                }),
            }),
          });

          yield* Effect.gen(function* () {
            const play = yield* HtmlPlay.make(OwnerLogin, { expired: true });

            yield* play.expect(HtmlLocator.role("heading", { name: "Owner sign in" })).toExist();
            yield* play
              .expect(HtmlLocator.role("status"))
              .toHaveText("Your session ended. Sign in again to continue.");

            yield* play.type(HtmlLocator.label("Email"), "owner@example.invalid");
            yield* play.type(HtmlLocator.label("Password"), "wrong password");
            yield* play.submit(Locator.tag("form"));

            yield* play
              .expect(HtmlLocator.role("button", { name: "Signing in…" }))
              .toHaveAttribute("disabled", "");
            expect(attempts).toBe(1);

            // Second submit while busy must be ignored.
            yield* play.submit(Locator.tag("form"));
            expect(attempts).toBe(1);

            yield* Deferred.succeed(gate, undefined);
            yield* TestHost.settle;

            yield* play
              .expect(HtmlLocator.role("alert"))
              .toHaveText("Sign in failed. Check your email and password, then try again.");
            yield* play.expect(HtmlLocator.label("Password")).toHaveValue("");
            yield* play.expect(HtmlLocator.label("Email")).toHaveValue("owner@example.invalid");
          }).pipe(Effect.provide(testLayer));
        }),
      ),
    );
  });

  it("clears the password and emits SignedIn after a valid sign-in", async () => {
    const received: Array<SignInCredentials> = [];

    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const testLayer = makeComponentTestLayer({
            auth: makeAuthTestLayer({
              signIn: (credentials) =>
                Effect.sync(() => {
                  received.push(credentials);

                  return decodedSignInResult();
                }),
            }),
          });

          yield* Effect.gen(function* () {
            const play = yield* HtmlPlay.make(OwnerLogin, {});

            yield* play.type(HtmlLocator.label("Email"), "owner@example.invalid");
            yield* play.type(HtmlLocator.label("Password"), "correct horse battery staple");
            yield* play.submit(Locator.tag("form"));
            yield* TestHost.settle;

            expect(received).toHaveLength(1);
            expect(received[0]?.email).toBe("owner@example.invalid");
            expect(Redacted.value(received[0]!.password)).toBe("correct horse battery staple");
            expect(play.root.emitted.map((event) => event._tag)).toEqual(["SignedIn"]);
            yield* play.expect(HtmlLocator.label("Password")).toHaveValue("");
          }).pipe(Effect.provide(testLayer));
        }),
      ),
    );
  });
});
