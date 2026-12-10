import { Layer } from "effect";
import type { AdminApiService } from "../services/AdminApiService.ts";
import type { AuthService } from "../services/AuthService.ts";
import { ContentTypesQuery } from "./ContentTypesQuery.ts";
import { CrossTypeSearchQuery } from "./CrossTypeSearchQuery.ts";
import { EntriesQuery } from "./EntriesQuery.ts";
import { LoadLatestEntryCommand, WriteEntryCommand } from "./entry-commands.ts";
import { ImagesQuery } from "./ImagesQuery.ts";
import { DeleteImageCommand, UploadImageCommand } from "./image-commands.ts";
import { OwnerSessionQuery } from "./OwnerSessionQuery.ts";
import { ProtectedCache } from "./protected-cache.ts";
import { ReportSessionExpiredCommand, SignInCommand, SignOutCommand } from "./session-commands.ts";

export { ContentTypesQuery } from "./ContentTypesQuery.ts";

export {
  CrossTypeSearchGroup,
  CrossTypeSearchQuery,
  CrossTypeSearchResults,
} from "./CrossTypeSearchQuery.ts";

export { EntriesQuery } from "./EntriesQuery.ts";

export { EntryWriteRequest, LoadLatestEntryCommand, WriteEntryCommand } from "./entry-commands.ts";

export { ImagesQuery } from "./ImagesQuery.ts";

export { DeleteImageCommand, ImageFileSchema, UploadImageCommand } from "./image-commands.ts";

export { OwnerSessionQuery } from "./OwnerSessionQuery.ts";

export {
  ProtectedCache,
  ProtectedRevocationReason,
  watchProtectedRevocations,
} from "./protected-cache.ts";

export type { ProtectedCacheApi } from "./protected-cache.ts";

export { ReportSessionExpiredCommand, SignInCommand, SignOutCommand } from "./session-commands.ts";

export {
  ContentTypesTag,
  CrossTypeSearchTag,
  EntriesTag,
  ImagesTag,
  OwnerSessionTag,
  ProtectedAdminTag,
} from "./tags.ts";

/**
 * Combined Layer providing all frontend queries, session/image commands, and `ProtectedCache`,
 * parameterized over `AuthService` and `AdminApiService`.
 */
export const adminQueriesLayer: Layer.Layer<
  | ProtectedCache
  | OwnerSessionQuery
  | ContentTypesQuery
  | EntriesQuery
  | CrossTypeSearchQuery
  | ImagesQuery
  | SignInCommand
  | SignOutCommand
  | ReportSessionExpiredCommand
  | UploadImageCommand
  | DeleteImageCommand
  | WriteEntryCommand
  | LoadLatestEntryCommand,
  never,
  AuthService | AdminApiService
> = Layer.mergeAll(
  OwnerSessionQuery.layer,
  ContentTypesQuery.layer,
  EntriesQuery.layer,
  CrossTypeSearchQuery.layer,
  ImagesQuery.layer,
  SignInCommand.layer,
  SignOutCommand.layer,
  ReportSessionExpiredCommand.layer,
  UploadImageCommand.layer,
  DeleteImageCommand.layer,
  WriteEntryCommand.layer,
  LoadLatestEntryCommand.layer,
).pipe(Layer.provideMerge(ProtectedCache.layer));
