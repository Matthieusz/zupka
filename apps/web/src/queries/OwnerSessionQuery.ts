import { Query } from "@effect/ui";
import { Effect } from "effect";
import { AuthError, AuthService, NullableOwnerSessionSchema } from "../services/AuthService.ts";
import { ProtectedCache } from "./protected-cache.ts";
import { OwnerSessionTag } from "./tags.ts";

/**
 * Polls and caches the current owner cookie session.
 *
 * - `staleTime: 0` ensures visibility/connectivity returns revalidate immediately.
 * - `refetchInterval: "60 seconds"` rechecks idle foreground tabs.
 * - A `null` session immediately revokes and cancels all protected admin queries.
 */
export class OwnerSessionQuery extends Query.Service<OwnerSessionQuery>()("zupka/OwnerSession", {
  success: NullableOwnerSessionSchema,
  error: AuthError,
  staleTime: 0,
  refetchInterval: "60 seconds",
  tags: [OwnerSessionTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const auth = yield* AuthService;
      const protectedCache = yield* ProtectedCache;

      return () =>
        Effect.gen(function* () {
          const session = yield* auth.getSession;

          if (session === null) {
            yield* protectedCache.revoke("session-null");
          } else {
            yield* protectedCache.activate(session.sessionId);
          }

          return session;
        });
    }),
  );
}
