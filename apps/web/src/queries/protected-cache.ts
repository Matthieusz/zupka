import { Subscription } from "@effect/ui";
import { Context, Deferred, Effect, Layer, PubSub, Schema, Stream } from "effect";
import type { AdminReadError, EditorError } from "../services/AdminApiService.ts";

/** Why protected admin queries were revoked and cancelled. */
export const ProtectedRevocationReason = Schema.Literals([
  "sign-out",
  "session-null",
  "session-expired",
  "sign-in",
]);

export type ProtectedRevocationReason = typeof ProtectedRevocationReason.Type;

export interface ProtectedCacheApi {
  /** Opens or rotates the protected query epoch for a verified owner session. */
  readonly activate: (sessionId: string) => Effect.Effect<void>;
  /**
   * Immediately cancels every in-flight protected fetch and blocks further protected reads
   * until a verified session activates a new epoch.
   */
  readonly revoke: (reason: ProtectedRevocationReason) => Effect.Effect<void>;
  /** Whether protected queries are currently revoked. */
  readonly isRevoked: Effect.Effect<boolean>;
  /** Current monotonic session cache epoch. */
  readonly epoch: Effect.Effect<number>;
  /** Stream of revocation reasons so the root shell can react immediately to 401s. */
  readonly revocations: Stream.Stream<ProtectedRevocationReason>;
  /**
   * Guards a protected admin read: aborts immediately if revoked or cancelled mid-flight,
   * and triggers immediate cross-query revocation on confirmed 401 (`session-expired`).
   */
  readonly runProtected: <A, E extends AdminReadError | EditorError>(
    effect: Effect.Effect<A, E>,
  ) => Effect.Effect<A, E>;
}

const makeProtectedCache = Effect.gen(function* () {
  const pubsub = yield* PubSub.unbounded<ProtectedRevocationReason>();
  let epoch = 0;
  let revoked = false;
  let activeSessionId: string | null = null;
  let cancelSignal = yield* Deferred.make<void>();

  const cancelInFlight = Effect.gen(function* () {
    const previous = cancelSignal;
    cancelSignal = yield* Deferred.make<void>();
    epoch += 1;
    yield* Deferred.succeed(previous, undefined);
  });

  const activate = (sessionId: string): Effect.Effect<void> =>
    Effect.gen(function* () {
      if (revoked || (activeSessionId !== null && activeSessionId !== sessionId)) {
        yield* cancelInFlight;
      }

      revoked = false;
      activeSessionId = sessionId;
    });

  const revoke = (reason: ProtectedRevocationReason): Effect.Effect<void> =>
    Effect.gen(function* () {
      const wasRevoked = revoked;
      revoked = true;
      activeSessionId = null;
      yield* cancelInFlight;

      if (!wasRevoked) {
        yield* PubSub.publish(pubsub, reason);
      }
    });

  const runProtected = <A, E extends AdminReadError | EditorError>(
    effect: Effect.Effect<A, E>,
  ): Effect.Effect<A, E> =>
    Effect.gen(function* () {
      if (revoked) {
        return yield* Effect.interrupt;
      }

      const startedEpoch = epoch;
      const signal = cancelSignal;

      const outcome = yield* Effect.raceFirst(
        effect.pipe(Effect.map((value) => ({ kind: "value" as const, value }))),
        Deferred.await(signal).pipe(Effect.as({ kind: "cancelled" as const })),
      ).pipe(
        Effect.tapError((error) =>
          error.reason === "session-expired" ? revoke("session-expired") : Effect.void,
        ),
      );

      if (outcome.kind === "cancelled" || revoked || epoch !== startedEpoch) {
        return yield* Effect.interrupt;
      }

      return outcome.value;
    });

  return {
    activate,
    revoke,
    isRevoked: Effect.sync(() => revoked),
    epoch: Effect.sync(() => epoch),
    revocations: Stream.fromPubSub(pubsub),
    runProtected,
  } satisfies ProtectedCacheApi;
});

/**
 * Coordinates immediate cancellation of in-flight protected admin fetches and broadcasts
 * confirmed `401` (`session-expired`) revocations while leaving mounted editor state intact.
 */
export class ProtectedCache extends Context.Service<ProtectedCache, ProtectedCacheApi>()(
  "zupka/ProtectedCache",
) {
  static readonly layer: Layer.Layer<ProtectedCache> = Layer.effect(
    ProtectedCache,
    makeProtectedCache,
  );
}

/** Subscribes a root component to protected-cache revocation events (e.g., confirmed 401). */
export const watchProtectedRevocations = <Msg>(
  onRevoked: (reason: ProtectedRevocationReason) => Msg,
): Subscription.Subscription<Msg, ProtectedCache> =>
  Subscription.make(
    "zupka/protected-cache-revocations",
    Stream.unwrap(
      Effect.gen(function* () {
        const cache = yield* ProtectedCache;

        return cache.revocations.pipe(Stream.map(onRevoked));
      }),
    ),
  );
