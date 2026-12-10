import { Command, UiSchema } from "@effect/ui";
import { AdminEntry } from "@zupka/contracts";
import { ContentTypeId } from "@zupka/shared";
import { Effect, Schema } from "effect";
import { AdminApiService, EditorError, type EntryCommand } from "../services/AdminApiService.ts";
import { ProtectedCache } from "./protected-cache.ts";
import { CrossTypeSearchTag, EntriesTag, ImagesTag } from "./tags.ts";

/** Schema-serializable entry write command payload for `WriteEntryCommand`. */
export const EntryWriteRequest = UiSchema.TaggedEnum({
  Create: {
    typeId: ContentTypeId,
    content: AdminEntry.fields.draft,
  },
  Save: {
    entry: AdminEntry,
    content: AdminEntry.fields.draft,
  },
  Publish: {
    entry: AdminEntry,
  },
  Unpublish: {
    entry: AdminEntry,
  },
  Delete: {
    entry: AdminEntry,
  },
});

export type EntryWriteRequest = typeof EntryWriteRequest.Type;

const toEntryCommand = (request: EntryWriteRequest): EntryCommand =>
  EntryWriteRequest.match(request, {
    Create: ({ typeId, content }) => ({ kind: "create" as const, typeId, content }),
    Save: ({ entry, content }) => ({ kind: "save" as const, entry, content }),
    Publish: ({ entry }) => ({ kind: "publish" as const, entry }),
    Unpublish: ({ entry }) => ({ kind: "unpublish" as const, entry }),
    Delete: ({ entry }) => ({ kind: "delete" as const, entry }),
  });

/**
 * Executes an entry create, save, publish, unpublish, or delete mutation through `AdminApiService`
 * under the active `ProtectedCache` epoch. Invalidates entry lists, cross-type search, and images.
 */
export class WriteEntryCommand extends Command.Service<WriteEntryCommand>()("entries/Write", {
  args: {
    request: EntryWriteRequest,
  },
  success: Schema.NullOr(AdminEntry),
  error: EditorError,
  invalidates: () => [EntriesTag, CrossTypeSearchTag, ImagesTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* AdminApiService;
      const protectedCache = yield* ProtectedCache;

      return ({ request }) => protectedCache.runProtected(api.writeEntry(toEntryCommand(request)));
    }),
  );
}

/**
 * Reloads the latest server snapshot for an entry without overwriting local editor input.
 * Guarded by `ProtectedCache` so confirmed `401` responses trigger immediate session revocation.
 */
export class LoadLatestEntryCommand extends Command.Service<LoadLatestEntryCommand>()(
  "entries/LoadLatest",
  {
    args: {
      entry: AdminEntry,
    },
    success: AdminEntry,
    error: EditorError,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* AdminApiService;
      const protectedCache = yield* ProtectedCache;

      return ({ entry }) => protectedCache.runProtected(api.getEntry(entry));
    }),
  );
}
