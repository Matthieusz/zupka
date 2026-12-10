import { Query } from "@effect/ui";
import { EntryPage } from "@zupka/contracts";
import { ContentTypeId } from "@zupka/shared";
import { Effect, Schema } from "effect";
import { AdminApiService, AdminReadError } from "../services/AdminApiService.ts";
import { ProtectedCache } from "./protected-cache.ts";
import { CrossTypeSearchTag, EntriesTag, ProtectedAdminTag } from "./tags.ts";

/** One content type's bounded search matches inside the cross-type command palette. */
export const CrossTypeSearchGroup = Schema.Struct({
  typeId: ContentTypeId,
  page: EntryPage,
});

export type CrossTypeSearchGroup = typeof CrossTypeSearchGroup.Type;

export const CrossTypeSearchResults = Schema.Array(CrossTypeSearchGroup);

export type CrossTypeSearchResults = typeof CrossTypeSearchResults.Type;

/**
 * Searches entries by title across every configured content type.
 * `idleTimeToLive: 0` evicts immediately when the command palette closes or auth ends.
 */
export class CrossTypeSearchQuery extends Query.Service<CrossTypeSearchQuery>()(
  "zupka/CrossTypeSearch",
  {
    args: {
      typeIds: Schema.Array(ContentTypeId),
      query: Schema.String,
    },
    success: CrossTypeSearchResults,
    error: AdminReadError,
    staleTime: 0,
    idleTimeToLive: 0,
    tags: [ProtectedAdminTag, CrossTypeSearchTag, EntriesTag],
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* AdminApiService;
      const protectedCache = yield* ProtectedCache;

      return ({ typeIds, query }) =>
        protectedCache.runProtected(
          Effect.gen(function* () {
            const trimmed = query.trim();

            if (trimmed.length === 0) {
              return [];
            }

            const groups: Array<CrossTypeSearchGroup> = [];

            for (const typeId of typeIds) {
              const page = yield* api.loadEntries(typeId, {
                search: trimmed,
                state: "all",
                offset: 0,
              });

              groups.push({ typeId, page });
            }

            return groups;
          }),
        );
    }),
  );
}
