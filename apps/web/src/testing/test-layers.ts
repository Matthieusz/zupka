import { Router } from "@effect/ui";
import { TestGlobalEvents } from "@effect/ui/html/testing";
import { TestHost } from "@effect/ui/testing";
import { ManagedImage, type ImagePage } from "@zupka/contracts";
import { ContentConfiguration } from "@zupka/shared";
import { Effect, Layer, Schema } from "effect";
import { TestClock } from "effect/testing";
import { SyncTheme } from "../features/theme/theme.ts";
import { adminQueriesLayer } from "../queries/index.ts";
import { AppRoute } from "../routing/routes.ts";
import {
  AdminApiService,
  IMAGE_PAGE_SIZE,
  type AdminApiServiceApi,
} from "../services/AdminApiService.ts";
import {
  AuthService,
  OwnerSessionSchema,
  OwnerSignInResultSchema,
  type AuthServiceApi,
} from "../services/AuthService.ts";
import {
  BrowserService,
  ReadTextSelection,
  type BrowserServiceApi,
} from "../services/BrowserService.ts";
import { contentTypes, ownerSession } from "./admin-fixtures.ts";

/** Decoded default content-type configuration for frontend `@effect/ui/testing` suites. */
export const decodedContentTypes = Schema.decodeSync(ContentConfiguration)(contentTypes);

/** Creates a schema-decoded owner session for fake `AuthService` Layers. */
export const decodedOwnerSession = () => Schema.decodeSync(OwnerSessionSchema)(ownerSession());

/** Creates a schema-decoded `Authenticated` sign-in result for fake `AuthService` Layers. */
export const decodedSignInResult = () =>
  Schema.decodeSync(Schema.fromJsonString(OwnerSignInResultSchema))(
    `{"_tag":"Authenticated","session":${JSON.stringify(ownerSession())}}`,
  );

/** Produces a schema-decoded managed image fixture for library and picker tests. */
export const sampleManagedImage = (
  overrides: {
    readonly id?: string;
    readonly mediaType?: "image/jpeg" | "image/png" | "image/webp" | "image/gif";
    readonly bytes?: number;
    readonly width?: number;
    readonly height?: number;
    readonly createdAt?: string;
    readonly state?: "active" | "deleting";
  } = {},
) => {
  const id = overrides.id ?? "00000000-0000-4000-8000-000000000001";

  return Schema.decodeSync(ManagedImage)({
    id,
    mediaType: overrides.mediaType ?? "image/png",
    bytes: overrides.bytes ?? 2048,
    width: overrides.width ?? 640,
    height: overrides.height ?? 480,
    createdAt: overrides.createdAt ?? "2026-10-14T12:00:00.000Z",
    state: overrides.state ?? "active",
    url: `/api/images/${id}`,
  });
};

/** Produces a schema-compatible `ImagePage` fixture. */
export const imagePage = (
  items: ReadonlyArray<typeof ManagedImage.Type>,
  offset = 0,
  total = items.length,
): typeof ImagePage.Type => ({
  items,
  total,
  limit: IMAGE_PAGE_SIZE,
  offset,
});

/** Builds a fake `AuthService` Layer with zero global fetch monkey-patching. */
export const makeAuthTestLayer = (overrides: Partial<AuthServiceApi> = {}) =>
  AuthService.testLayer(overrides);

/** Builds a fake `AdminApiService` Layer defaulting `loadContentTypes` to `decodedContentTypes`. */
export const makeAdminApiTestLayer = (overrides: Partial<AdminApiServiceApi> = {}) =>
  AdminApiService.testLayer({
    loadContentTypes: Effect.succeed(decodedContentTypes),
    ...overrides,
  });

/** Builds an in-memory `BrowserService` Layer for storage, theme, caret, and unload hooks. */
export const makeBrowserTestLayer = (overrides: Partial<BrowserServiceApi> = {}) =>
  BrowserService.testLayer(overrides);

export interface AdminQueriesTestOptions {
  readonly auth?: Layer.Layer<AuthService> | undefined;
  readonly admin?: Layer.Layer<AdminApiService> | undefined;
}

/** Provides `adminQueriesLayer` over fake `AuthService` and `AdminApiService` Layers. */
export const makeAdminQueriesTestLayer = (options: AdminQueriesTestOptions = {}) =>
  adminQueriesLayer.pipe(
    Layer.provide(
      Layer.mergeAll(options.auth ?? makeAuthTestLayer(), options.admin ?? makeAdminApiTestLayer()),
    ),
  );

export interface ComponentTestLayerOptions extends AdminQueriesTestOptions {
  readonly browser?: Layer.Layer<BrowserService> | undefined;
}

/**
 * Composes a complete `TestHost` + `TestGlobalEvents` + fake Effect service Layer stack
 * for `@effect/ui/testing` `HtmlPlay` suites (queries, theme commands, text selection).
 */
export const makeComponentTestLayer = (options: ComponentTestLayerOptions = {}) => {
  const browserLayer = options.browser ?? makeBrowserTestLayer();

  const browserCommandLayer = Layer.mergeAll(
    SyncTheme.layer.pipe(Layer.provideMerge(BrowserService.themeEnvironmentLayer)),
    ReadTextSelection.layer,
  ).pipe(Layer.provideMerge(browserLayer));

  const queriesLayer = makeAdminQueriesTestLayer({
    auth: options.auth,
    admin: options.admin,
  });

  return Layer.mergeAll(
    TestHost.layer(),
    TestGlobalEvents.layer,
    browserCommandLayer,
    queriesLayer,
  );
};

/** Extends `makeComponentTestLayer` with `TestClock.layer()` for debounce and timer suites. */
export const makeTimedComponentTestLayer = (options: ComponentTestLayerOptions = {}) =>
  Layer.merge(makeComponentTestLayer(options), TestClock.layer());

export interface AppTestLayerOptions extends AdminQueriesTestOptions {
  readonly url?: string | undefined;
  readonly browser?: Layer.Layer<BrowserService> | undefined;
}

/**
 * Composes the full routed `App` test Layer stack with `Router.memory`, `TestHost`,
 * `TestGlobalEvents`, `BrowserService`, `AuthService`, `AdminApiService`, and `adminQueriesLayer`.
 */
export const makeAppTestLayer = (options: AppTestLayerOptions = {}) => {
  const history = Router.memoryHistory(options.url ?? "/");

  const layer = Layer.mergeAll(
    makeComponentTestLayer({
      auth: options.auth,
      admin: options.admin,
      browser: options.browser,
    }),
    Router.memory({ routes: AppRoute, history }),
  );

  return { history, layer };
};
