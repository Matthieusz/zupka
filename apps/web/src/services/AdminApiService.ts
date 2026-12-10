import {
  EntriesApi,
  EntryError,
  EntryInvalid,
  ImageBusy,
  ImageInUse,
  ImageInvalid,
  ImageTooLarge,
  ImagesApi,
  PublicationState,
  type AdminEntry,
  type EntryPage,
  type ImagePage,
  type ManagedImage,
} from "@zupka/contracts";
import {
  InvalidImageReference,
  type ContentConfiguration,
  type ContentTypeId,
  type ImageId,
} from "@zupka/shared";
import { Context, Effect, Layer, Match, Schema } from "effect";
import { FetchHttpClient, HttpClient, HttpClientError, HttpClientRequest } from "effect/http";
import { HttpApiClient } from "effect/http-api";

/** Fixed management page size; included in every entries list request. */
export const ENTRY_PAGE_SIZE = 20;

/** Fixed private image library page size. */
export const IMAGE_PAGE_SIZE = 20;

export const CSRF_HEADER = "x-effect-auth-csrf";

export const CSRF_VALUE = "1";

/** Publication-state filter for management entry lists. */
export const EntryStateFilter = Schema.Union([PublicationState, Schema.Literal("all")]);

export type EntryStateFilter = typeof EntryStateFilter.Type;

/** All list parameters are explicit so callers can use the same values in cache identity. */
export const EntryFiltersSchema = Schema.Struct({
  search: Schema.String,
  state: EntryStateFilter,
  offset: Schema.Int,
});

export type EntryFilters = typeof EntryFiltersSchema.Type;

/** Safe client-side read failure classification; raw transport errors never reach UI copy. */
export const AdminReadErrorReason = Schema.Literals([
  "session-expired",
  "forbidden",
  "unavailable",
]);

export type AdminReadErrorReason = typeof AdminReadErrorReason.Type;

export class AdminReadError extends Schema.TaggedError<
  AdminReadError,
  { readonly brand: unique symbol }
>()("AdminReadError", {
  reason: AdminReadErrorReason,
}) {}

/** Safe recovery copy for management read failures. */
export const adminReadMessages: Readonly<Record<AdminReadErrorReason, string>> = {
  "session-expired": "Your session ended. Sign in again to continue.",
  forbidden: "Access was denied. Use the configured admin origin and owner account.",
  unavailable: "Unable to load content. Check your connection and try again.",
};

/** Safe editor and image-library failure; no authored values or diagnostics are displayed. */
export const EditorErrorReason = Schema.Literals([
  "session-expired",
  "forbidden",
  "stale-revision",
  "slug-taken",
  "slug-locked",
  "published-entry",
  "invalid",
  "image-in-use",
  "image-invalid",
  "image-too-large",
  "image-busy",
  "unavailable",
]);

export type EditorErrorReason = typeof EditorErrorReason.Type;

export class EditorError extends Schema.TaggedError<
  EditorError,
  { readonly brand: unique symbol }
>()("EditorError", {
  reason: EditorErrorReason,
}) {}

/** Safe recovery copy for every expected editor and image failure. */
export const editorMessages: Readonly<Record<EditorErrorReason, string>> = {
  "session-expired": "Your session ended. Sign in again; your editor input is retained.",
  forbidden: "Access denied. Use the configured admin origin and owner account.",
  "stale-revision":
    "This entry changed elsewhere. Your input is retained. Load the latest saved version to compare; nothing will be merged or overwritten automatically.",
  "slug-taken": "This slug is already used in this content type. Choose another slug.",
  "slug-locked": "The slug is locked after first publication. Load the latest saved version.",
  "published-entry": "Unpublish this entry before deleting it.",
  invalid:
    "The server rejected this content. Check the configured fields and image references, then try again.",
  "image-in-use":
    "This image is referenced by a saved draft or published version. Remove those references and save or republish each entry before deleting it.",
  "image-invalid": "Choose a valid JPEG, PNG, WebP or GIF image.",
  "image-too-large": "The image exceeds 10 MiB. Choose a smaller file.",
  "image-busy": "Image processing is busy. Wait a moment and try again.",
  unavailable:
    "The request could not be confirmed. Your input is retained. Check your connection and reload the saved version before retrying an uncertain write.",
};

/** Only creation and saving carry authored content; transitions require an existing revision. */
export type EntryCommand =
  | {
      readonly kind: "create";
      readonly typeId: typeof ContentTypeId.Type;
      readonly content: typeof AdminEntry.Type.draft;
    }
  | {
      readonly kind: "save";
      readonly entry: typeof AdminEntry.Type;
      readonly content: typeof AdminEntry.Type.draft;
    }
  | {
      readonly kind: "publish" | "unpublish" | "delete";
      readonly entry: typeof AdminEntry.Type;
    };

// HTTP contract failures and uncontracted owner-guard responses meet at this boundary.
// oxlint-disable-next-line anti-slop/no-unknown-parameters
export const classifyAdminReadError = (error: unknown): AdminReadError => {
  if (Schema.is(AdminReadError)(error)) return error;

  const status = HttpClientError.isHttpClientError(error) ? error.response?.status : undefined;

  return Match.value(status).pipe(
    Match.when(401, () => new AdminReadError({ reason: "session-expired" })),
    Match.when(403, () => new AdminReadError({ reason: "forbidden" })),
    Match.orElse(() => new AdminReadError({ reason: "unavailable" })),
  );
};

// Transport and contract errors are classified exactly once at the browser boundary.
// oxlint-disable-next-line anti-slop/no-unknown-parameters
export const classifyEditorError = (error: unknown): EditorError => {
  if (Schema.is(EditorError)(error)) return error;

  if (Schema.is(InvalidImageReference)(error)) return new EditorError({ reason: "invalid" });

  if (Schema.is(EntryError)(error)) return new EditorError({ reason: error.reason });

  if (Schema.is(EntryInvalid)(error)) return new EditorError({ reason: "invalid" });

  if (Schema.is(ImageInUse)(error)) return new EditorError({ reason: "image-in-use" });

  if (Schema.is(ImageInvalid)(error)) return new EditorError({ reason: "image-invalid" });

  if (Schema.is(ImageTooLarge)(error)) return new EditorError({ reason: "image-too-large" });

  if (Schema.is(ImageBusy)(error)) return new EditorError({ reason: "image-busy" });

  const status = HttpClientError.isHttpClientError(error) ? error.response?.status : undefined;

  return Match.value(status).pipe(
    Match.when(401, () => new EditorError({ reason: "session-expired" })),
    Match.when(403, () => new EditorError({ reason: "forbidden" })),
    Match.orElse(() => new EditorError({ reason: "unavailable" })),
  );
};

export interface AdminApiServiceApi {
  readonly loadContentTypes: Effect.Effect<typeof ContentConfiguration.Type, AdminReadError>;
  readonly loadEntries: (
    typeId: typeof ContentTypeId.Type,
    filters: EntryFilters,
  ) => Effect.Effect<typeof EntryPage.Type, AdminReadError>;
  readonly getEntry: (
    entry: typeof AdminEntry.Type,
  ) => Effect.Effect<typeof AdminEntry.Type, EditorError>;
  readonly writeEntry: (
    command: EntryCommand,
  ) => Effect.Effect<typeof AdminEntry.Type | null, EditorError>;
  readonly listImages: (offset: number) => Effect.Effect<typeof ImagePage.Type, EditorError>;
  readonly uploadImage: (file: File) => Effect.Effect<typeof ManagedImage.Type, EditorError>;
  readonly deleteImage: (
    imageId: typeof ImageId.Type,
  ) => Effect.Effect<{ readonly deleted: typeof ImageId.Type }, EditorError>;
}

const withCsrfHeader = {
  transformClient: (client: HttpClient.HttpClient) =>
    HttpClient.mapRequest(client, HttpClientRequest.setHeader(CSRF_HEADER, CSRF_VALUE)),
};

const makeAdminApiService = (baseUrl?: string) =>
  Effect.gen(function* () {
    const clientOptions = baseUrl !== undefined ? { ...withCsrfHeader, baseUrl } : withCsrfHeader;

    const entriesApi = yield* HttpApiClient.make(EntriesApi, clientOptions);
    const imagesApi = yield* HttpApiClient.make(ImagesApi, clientOptions);

    const loadContentTypes = entriesApi.entries
      .types({})
      .pipe(Effect.mapError(classifyAdminReadError));

    const loadEntries = (typeId: typeof ContentTypeId.Type, filters: EntryFilters) => {
      const query = { search: filters.search, limit: ENTRY_PAGE_SIZE, offset: filters.offset };

      const request =
        filters.state === "all"
          ? entriesApi.entries.list({ params: { typeId }, query })
          : entriesApi.entries.list({
              params: { typeId },
              query: { ...query, state: filters.state },
            });

      return request.pipe(Effect.mapError(classifyAdminReadError));
    };

    const getEntry = (entry: typeof AdminEntry.Type) =>
      entriesApi.entries
        .get({ params: { typeId: entry.typeId, entryId: entry.id } })
        .pipe(Effect.mapError(classifyEditorError));

    const writeEntry = (
      command: EntryCommand,
    ): Effect.Effect<typeof AdminEntry.Type | null, EditorError> => {
      if (command.kind === "create") {
        return entriesApi.entries
          .create({
            params: { typeId: command.typeId },
            payload: command.content,
          })
          .pipe(Effect.mapError(classifyEditorError));
      }

      const params = { typeId: command.entry.typeId, entryId: command.entry.id };
      const revision = command.entry.revision;

      return Match.value(command).pipe(
        Match.when({ kind: "save" }, (saveCommand) =>
          entriesApi.entries.save({ params, payload: { revision, content: saveCommand.content } }),
        ),
        Match.when({ kind: "publish" }, () =>
          entriesApi.entries.publish({ params, payload: { revision } }),
        ),
        Match.when({ kind: "unpublish" }, () =>
          entriesApi.entries.unpublish({ params, payload: { revision } }),
        ),
        Match.when({ kind: "delete" }, () =>
          entriesApi.entries.delete({ params, payload: { revision } }).pipe(Effect.as(null)),
        ),
        Match.exhaustive,
        Effect.mapError(classifyEditorError),
      );
    };

    const listImages = (offset: number) =>
      imagesApi.images
        .list({ query: { offset, limit: IMAGE_PAGE_SIZE } })
        .pipe(Effect.mapError(classifyEditorError));

    const uploadImage = (file: File) =>
      Effect.gen(function* () {
        const bytes = yield* Effect.tryPromise({
          try: () => file.arrayBuffer(),
          catch: () => new EditorError({ reason: "image-invalid" }),
        });

        return yield* imagesApi.images.upload({ payload: new Uint8Array(bytes) });
      }).pipe(Effect.mapError(classifyEditorError));

    const deleteImage = (imageId: typeof ImageId.Type) =>
      imagesApi.images.delete({ params: { imageId } }).pipe(Effect.mapError(classifyEditorError));

    return {
      loadContentTypes,
      loadEntries,
      getEntry,
      writeEntry,
      listImages,
      uploadImage,
      deleteImage,
    } satisfies AdminApiServiceApi;
  });

export class AdminApiService extends Context.Service<AdminApiService, AdminApiServiceApi>()(
  "zupka/AdminApiService",
) {
  /** Builds `AdminApiService` on top of any `HttpClient` (for testing wire decoding and headers). */
  static readonly fromHttpClient = (
    baseUrl?: string,
  ): Layer.Layer<AdminApiService, never, HttpClient.HttpClient> =>
    Layer.effect(AdminApiService, makeAdminApiService(baseUrl));

  /** Production browser layer backed by `FetchHttpClient`. */
  static readonly Live: Layer.Layer<AdminApiService> = AdminApiService.fromHttpClient().pipe(
    Layer.provide(FetchHttpClient.layer),
  );

  /** Deterministic test-layer constructor; unprovided methods return safe empty/error defaults. */
  static readonly testLayer = (
    overrides: Partial<AdminApiServiceApi> = {},
  ): Layer.Layer<AdminApiService> =>
    Layer.succeed(AdminApiService, {
      loadContentTypes: overrides.loadContentTypes ?? Effect.succeed([]),
      loadEntries:
        overrides.loadEntries ??
        ((_typeId, filters) =>
          Effect.succeed({
            items: [],
            total: 0,
            limit: ENTRY_PAGE_SIZE,
            offset: filters.offset,
          })),
      getEntry: overrides.getEntry ?? ((entry) => Effect.succeed(entry)),
      writeEntry:
        overrides.writeEntry ?? (() => Effect.fail(new EditorError({ reason: "unavailable" }))),
      listImages:
        overrides.listImages ??
        ((offset) =>
          Effect.succeed({
            items: [],
            total: 0,
            limit: IMAGE_PAGE_SIZE,
            offset,
          })),
      uploadImage:
        overrides.uploadImage ?? (() => Effect.fail(new EditorError({ reason: "unavailable" }))),
      deleteImage: overrides.deleteImage ?? ((imageId) => Effect.succeed({ deleted: imageId })),
    });
}
