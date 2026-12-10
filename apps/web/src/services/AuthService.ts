import { Client } from "@yielded/auth";
import { OperationHttpError } from "@yielded/auth/OperationHttp";
import { PasswordRejected } from "@yielded/auth/Password";
import { OwnerAuth } from "@zupka/contracts";
import { Context, Effect, Layer, Match, Redacted, Schema } from "effect";
import { FetchHttpClient, type HttpClient } from "effect/http";

/** Decoded owner session schema shared with `@effect/ui` queries. */
export const OwnerSessionSchema = OwnerAuth.sessions.Session;

export type OwnerSession = typeof OwnerSessionSchema.Type;

/** Nullable session schema for `OwnerSessionQuery` (`null` when signed out). */
export const NullableOwnerSessionSchema = Schema.NullOr(OwnerSessionSchema);

export type NullableOwnerSession = typeof NullableOwnerSessionSchema.Type;

/** Decoded sign-in completion result schema from `OwnerAuth`. */
export const OwnerSignInResultSchema = OwnerAuth.actions.signIn.route.operation.rpc.successSchema;

export type OwnerSignInResult = typeof OwnerSignInResultSchema.Type;

/** Safe client-side authentication failure classification; never exposes credentials or raw errors. */
export const AuthErrorReason = Schema.Literals(["invalid-credentials", "forbidden", "unavailable"]);

export type AuthErrorReason = typeof AuthErrorReason.Type;

export class AuthError extends Schema.TaggedError<AuthError, { readonly brand: unique symbol }>()(
  "AuthError",
  {
    reason: AuthErrorReason,
  },
) {}

/** Safe recovery copy for authentication failures. */
export const authErrorMessages: Readonly<Record<AuthErrorReason, string>> = {
  "invalid-credentials": "Sign in failed. Check your email and password, then try again.",
  forbidden: "Access denied. Use the configured admin origin and owner account.",
  unavailable: "Unable to reach the authentication service. Check your connection and try again.",
};

export interface SignInCredentials {
  readonly email: string;
  readonly password: Redacted.Redacted<string>;
}

export interface AuthServiceApi {
  readonly getSession: Effect.Effect<NullableOwnerSession, AuthError>;
  readonly signIn: (credentials: SignInCredentials) => Effect.Effect<OwnerSignInResult, AuthError>;
  readonly signOut: Effect.Effect<void, AuthError>;
}

const resolveOrigin = (baseUrl?: string): string => {
  if (baseUrl !== undefined && baseUrl.length > 0) return baseUrl;

  if (globalThis.location !== undefined && globalThis.location.origin.length > 0) {
    return globalThis.location.origin;
  }

  return "http://localhost";
};

// Single browser-boundary error classifier for Yielded Auth operations.
// oxlint-disable-next-line anti-slop/no-unknown-parameters
export const classifyAuthError = (error: unknown): AuthError => {
  if (Schema.is(AuthError)(error)) return error;

  if (Schema.is(PasswordRejected)(error)) {
    return new AuthError({ reason: "invalid-credentials" });
  }

  if (Schema.is(OperationHttpError)(error)) {
    return Match.value(error.reason).pipe(
      Match.when("origin", () => new AuthError({ reason: "forbidden" })),
      Match.when("csrf", () => new AuthError({ reason: "forbidden" })),
      Match.when("credentials", () => new AuthError({ reason: "invalid-credentials" })),
      Match.orElse(() => new AuthError({ reason: "unavailable" })),
    );
  }

  return new AuthError({ reason: "unavailable" });
};

const makeAuthClientService = (baseUrl?: string) =>
  Effect.gen(function* () {
    const definition = Client.make(OwnerAuth, { baseUrl: resolveOrigin(baseUrl) });
    const client = yield* definition.make.pipe(Effect.mapError(classifyAuthError));

    return {
      getSession: client.auth.getSession().pipe(Effect.mapError(classifyAuthError)),
      signIn: ({ email, password }: SignInCredentials) =>
        client.auth
          .signIn({ email, password: Redacted.value(password) })
          .pipe(Effect.mapError(classifyAuthError)),
      signOut: client.auth.signOut().pipe(Effect.asVoid, Effect.mapError(classifyAuthError)),
    } satisfies AuthServiceApi;
  });

export class AuthService extends Context.Service<AuthService, AuthServiceApi>()(
  "zupka/AuthService",
) {
  /** Builds `AuthService` on top of any supplied `HttpClient` (useful for wire-level tests). */
  static readonly fromHttpClient = (
    baseUrl?: string,
  ): Layer.Layer<AuthService, AuthError, HttpClient.HttpClient> =>
    Layer.effect(AuthService, makeAuthClientService(baseUrl));

  /** Production browser layer backed by `FetchHttpClient` and `Client.make(OwnerAuth)`. */
  static readonly Live: Layer.Layer<AuthService, AuthError> = AuthService.fromHttpClient().pipe(
    Layer.provide(FetchHttpClient.layer),
  );

  /** Deterministic test-layer constructor; overrides default to unauthenticated state. */
  static readonly testLayer = (overrides: Partial<AuthServiceApi> = {}): Layer.Layer<AuthService> =>
    Layer.succeed(AuthService, {
      getSession: overrides.getSession ?? Effect.succeed(null),
      signIn:
        overrides.signIn ?? (() => Effect.fail(new AuthError({ reason: "invalid-credentials" }))),
      signOut: overrides.signOut ?? Effect.void,
    });
}
