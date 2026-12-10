import { Query } from "@effect/ui";
import { ImagePage } from "@zupka/contracts";
import { Effect, Schema } from "effect";
import { AdminApiService, EditorError } from "../services/AdminApiService.ts";
import { ProtectedCache } from "./protected-cache.ts";
import { ImagesTag, ProtectedAdminTag } from "./tags.ts";

/**
 * Reads a bounded private image library page.
 * `idleTimeToLive: 0` evicts immediately when the image library/picker unmounts or auth ends.
 */
export class ImagesQuery extends Query.Service<ImagesQuery>()("zupka/Images", {
  args: {
    offset: Schema.Int,
  },
  success: ImagePage,
  error: EditorError,
  staleTime: 0,
  idleTimeToLive: 0,
  tags: [ProtectedAdminTag, ImagesTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* AdminApiService;
      const protectedCache = yield* ProtectedCache;

      return ({ offset }) => protectedCache.runProtected(api.listImages(offset));
    }),
  );
}
