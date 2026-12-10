import { Query } from "@effect/ui";
import { EntryPage } from "@zupka/contracts";
import { ContentTypeId } from "@zupka/shared";
import { Effect, Schema } from "effect";
import { AdminApiService, AdminReadError, EntryStateFilter } from "../services/AdminApiService.ts";
import { ProtectedCache } from "./protected-cache.ts";
import { EntriesTag, ProtectedAdminTag } from "./tags.ts";

/**
 * Reads one bounded, paginated owner entry list.
 * `idleTimeToLive: 0` ensures protected entry data is evicted immediately when unwatched.
 */
export class EntriesQuery extends Query.Service<EntriesQuery>()("zupka/Entries", {
  args: {
    typeId: ContentTypeId,
    search: Schema.String,
    state: EntryStateFilter,
    offset: Schema.Int,
  },
  success: EntryPage,
  error: AdminReadError,
  staleTime: 0,
  idleTimeToLive: 0,
  tags: [ProtectedAdminTag, EntriesTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* AdminApiService;
      const protectedCache = yield* ProtectedCache;

      return ({ typeId, search, state, offset }) =>
        protectedCache.runProtected(api.loadEntries(typeId, { search, state, offset }));
    }),
  );
}
