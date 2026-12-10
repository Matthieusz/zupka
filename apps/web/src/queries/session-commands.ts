import { Command } from "@effect/ui";
import { Effect, Schema } from "effect";
import { AuthError, AuthService, OwnerSignInResultSchema } from "../services/AuthService.ts";
import { OwnerSessionQuery } from "./OwnerSessionQuery.ts";
import { ProtectedCache } from "./protected-cache.ts";

/**
 * Submits owner password credentials once (`Redacted` in args so logs never record plaintext).
 * On success, resets the protected cache epoch and invalidates `OwnerSessionQuery`.
 */
export class SignInCommand extends Command.Service<SignInCommand>()("auth/SignIn", {
  args: {
    email: Schema.String,
    password: Schema.Redacted(Schema.String),
  },
  success: OwnerSignInResultSchema,
  error: AuthError,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const auth = yield* AuthService;
      const protectedCache = yield* ProtectedCache;

      return ({ email, password }) =>
        Effect.gen(function* () {
          const result = yield* auth.signIn({ email, password });
          yield* protectedCache.revoke("sign-in");
          yield* OwnerSessionQuery.invalidate();

          return result;
        });
    }),
  );
}

/**
 * Revokes the owner cookie session on the server, cancels all in-flight protected fetches,
 * and writes `null` into `OwnerSessionQuery` without triggering a redundant refetch.
 */
export class SignOutCommand extends Command.Service<SignOutCommand>()("auth/SignOut", {
  success: Schema.Null,
  error: AuthError,
  invalidates: () => [OwnerSessionQuery],
  writes: () => [OwnerSessionQuery.set({}, null)],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const auth = yield* AuthService;
      const protectedCache = yield* ProtectedCache;

      return () =>
        Effect.gen(function* () {
          yield* auth.signOut;
          yield* protectedCache.revoke("sign-out");

          return null;
        });
    }),
  );
}

/**
 * Handles a confirmed `401` (`session-expired`) from any protected admin request:
 * cancels all in-flight protected fetches and writes `null` into `OwnerSessionQuery`.
 */
export class ReportSessionExpiredCommand extends Command.Service<ReportSessionExpiredCommand>()(
  "auth/ReportSessionExpired",
  {
    success: Schema.Null,
    invalidates: () => [OwnerSessionQuery],
    writes: () => [OwnerSessionQuery.set({}, null)],
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const protectedCache = yield* ProtectedCache;

      return () =>
        Effect.gen(function* () {
          yield* protectedCache.revoke("session-expired");

          return null;
        });
    }),
  );
}
