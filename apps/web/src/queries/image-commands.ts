import { Command } from "@effect/ui";
import { ManagedImage } from "@zupka/contracts";
import { ImageId } from "@zupka/shared";
import { Effect, Schema } from "effect";
import { AdminApiService, EditorError } from "../services/AdminApiService.ts";
import { ProtectedCache } from "./protected-cache.ts";
import { ImagesTag } from "./tags.ts";

/** Runtime schema for browser `File` instances passed into image upload commands. */
export const ImageFileSchema = Schema.instanceOf(File);

/**
 * Uploads one image file through `AdminApiService` under the active `ProtectedCache` epoch.
 * Invalidates all `ImagesQuery` pages on success and triggers session revocation on 401.
 */
export class UploadImageCommand extends Command.Service<UploadImageCommand>()("images/Upload", {
  args: {
    file: ImageFileSchema,
  },
  success: ManagedImage,
  error: EditorError,
  invalidates: () => [ImagesTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* AdminApiService;
      const protectedCache = yield* ProtectedCache;

      return ({ file }) => protectedCache.runProtected(api.uploadImage(file));
    }),
  );
}

/**
 * Permanently deletes an unreferenced managed image (or retries cleanup on a deleting tombstone).
 * Invalidates all `ImagesQuery` pages on success and triggers session revocation on 401.
 */
export class DeleteImageCommand extends Command.Service<DeleteImageCommand>()("images/Delete", {
  args: {
    imageId: ImageId,
  },
  success: Schema.Struct({
    deleted: ImageId,
  }),
  error: EditorError,
  invalidates: () => [ImagesTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* AdminApiService;
      const protectedCache = yield* ProtectedCache;

      return ({ imageId }) => protectedCache.runProtected(api.deleteImage(imageId));
    }),
  );
}
