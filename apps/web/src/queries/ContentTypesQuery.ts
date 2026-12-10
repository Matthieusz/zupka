import { Query } from "@effect/ui";
import { ContentConfiguration } from "@zupka/shared";
import { Effect } from "effect";
import { AdminApiService, AdminReadError } from "../services/AdminApiService.ts";
import { ProtectedCache } from "./protected-cache.ts";
import { ContentTypesTag, ProtectedAdminTag } from "./tags.ts";

/**
 * Reads the server's safe, schema-decoded content-type definitions.
 * `idleTimeToLive: 0` evicts immediately when protected views unmount on logout or 401.
 */
export class ContentTypesQuery extends Query.Service<ContentTypesQuery>()("zupka/ContentTypes", {
  success: ContentConfiguration,
  error: AdminReadError,
  staleTime: "5 minutes",
  idleTimeToLive: 0,
  tags: [ProtectedAdminTag, ContentTypesTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* AdminApiService;
      const protectedCache = yield* ProtectedCache;

      return () => protectedCache.runProtected(api.loadContentTypes);
    }),
  );
}
