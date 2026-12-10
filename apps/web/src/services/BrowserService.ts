import { Command, Subscription } from "@effect/ui";
import { Context, Effect, Layer, Option, Queue, Schema, Stream } from "effect";
import {
  DARK_MEDIA_QUERY,
  THEME_STORAGE_KEY,
  ThemeEnvironment,
  parseThemePreference,
  syncThemeToDocument,
  type ResolvedTheme,
  type ThemePreference,
} from "../features/theme/theme.ts";

/** Current selection/caret offsets inside a text input or textarea. */
export const TextSelection = Schema.Struct({
  start: Schema.Int,
  end: Schema.Int,
});

export type TextSelection = typeof TextSelection.Type;

export interface BrowserServiceApi {
  readonly getStorageItem: (key: string) => Effect.Effect<string | null>;
  readonly setStorageItem: (key: string, value: string) => Effect.Effect<void>;
  readonly removeStorageItem: (key: string) => Effect.Effect<void>;
  readonly readSystemDark: Effect.Effect<boolean>;
  readonly watchSystemDark: Stream.Stream<boolean>;
  readonly syncTheme: (preference: ThemePreference, resolved: ResolvedTheme) => Effect.Effect<void>;
  readonly beforeUnloadGuard: Stream.Stream<never>;
  readonly readTextSelection: (elementId: string) => Effect.Effect<Option.Option<TextSelection>>;
}

const getStorageItemSync = (key: string): string | null => {
  if (typeof window === "undefined") return null;

  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
};

const setStorageItemSync = (key: string, value: string): void => {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota or private browsing write failures.
  }
};

const removeStorageItemSync = (key: string): void => {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore private browsing or security storage errors.
  }
};

const readSystemDarkSync = (): boolean => {
  if (typeof window === "undefined" || window.matchMedia === undefined) {
    return false;
  }

  return window.matchMedia(DARK_MEDIA_QUERY).matches;
};

const watchSystemDarkLive: Stream.Stream<boolean> = Stream.callback<boolean>((queue) =>
  Effect.acquireRelease(
    Effect.sync(() => {
      if (typeof window === "undefined" || window.matchMedia === undefined) {
        return undefined;
      }

      const media = window.matchMedia(DARK_MEDIA_QUERY);

      const onChange = (event: MediaQueryListEvent) => {
        Queue.offerUnsafe(queue, event.matches);
      };

      media.addEventListener("change", onChange);

      return () => {
        media.removeEventListener("change", onChange);
      };
    }),
    (cleanup) =>
      Effect.sync(() => {
        cleanup?.();
      }),
  ),
);

const beforeUnloadGuardLive: Stream.Stream<never> = Stream.unwrap(
  Effect.acquireRelease(
    Effect.sync(() => {
      if (typeof window === "undefined") return undefined;

      const onBeforeUnload = (event: BeforeUnloadEvent) => {
        event.preventDefault();
        event.returnValue = "";
      };

      window.addEventListener("beforeunload", onBeforeUnload);

      return () => {
        window.removeEventListener("beforeunload", onBeforeUnload);
      };
    }),
    (cleanup) =>
      Effect.sync(() => {
        cleanup?.();
      }),
  ).pipe(Effect.as(Stream.never)),
);

const readTextSelectionSync = (elementId: string): Option.Option<TextSelection> => {
  if (typeof document === "undefined") return Option.none();

  const element = document.getElementById(elementId);

  if (!(element instanceof HTMLTextAreaElement || element instanceof HTMLInputElement)) {
    return Option.none();
  }

  const fallback = element.value.length;
  const start = element.selectionStart ?? fallback;
  const end = element.selectionEnd ?? start;

  return Option.some({ start, end });
};

export class BrowserService extends Context.Service<BrowserService, BrowserServiceApi>()(
  "zupka/BrowserService",
) {
  /** Production browser layer backed by `window`, `document`, and `localStorage`. */
  static readonly Live: Layer.Layer<BrowserService> = Layer.succeed(BrowserService, {
    getStorageItem: (key) => Effect.sync(() => getStorageItemSync(key)),
    setStorageItem: (key, value) =>
      Effect.sync(() => {
        setStorageItemSync(key, value);
      }),
    removeStorageItem: (key) =>
      Effect.sync(() => {
        removeStorageItemSync(key);
      }),
    readSystemDark: Effect.sync(readSystemDarkSync),
    watchSystemDark: watchSystemDarkLive,
    syncTheme: (preference, resolved) =>
      Effect.sync(() => {
        syncThemeToDocument(preference, resolved);
      }),
    beforeUnloadGuard: beforeUnloadGuardLive,
    readTextSelection: (elementId) => Effect.sync(() => readTextSelectionSync(elementId)),
  });

  /** Adapts `BrowserService` into Phase 1's `ThemeEnvironment` service. */
  static readonly themeEnvironmentLayer: Layer.Layer<ThemeEnvironment, never, BrowserService> =
    Layer.effect(
      ThemeEnvironment,
      Effect.gen(function* () {
        const browser = yield* BrowserService;

        return {
          readPreference: browser
            .getStorageItem(THEME_STORAGE_KEY)
            .pipe(Effect.map(parseThemePreference)),
          writePreference: (preference) => browser.setStorageItem(THEME_STORAGE_KEY, preference),
          readSystemDark: browser.readSystemDark,
          watchSystemDark: browser.watchSystemDark,
          syncDocument: browser.syncTheme,
        };
      }),
    );

  /** Deterministic in-memory test layer with optional overrides. */
  static readonly testLayer = (
    overrides: Partial<BrowserServiceApi> = {},
  ): Layer.Layer<BrowserService> => {
    const storage = new Map<string, string>();

    return Layer.succeed(BrowserService, {
      getStorageItem:
        overrides.getStorageItem ?? ((key) => Effect.sync(() => storage.get(key) ?? null)),
      setStorageItem:
        overrides.setStorageItem ??
        ((key, value) =>
          Effect.sync(() => {
            storage.set(key, value);
          })),
      removeStorageItem:
        overrides.removeStorageItem ??
        ((key) =>
          Effect.sync(() => {
            storage.delete(key);
          })),
      readSystemDark: overrides.readSystemDark ?? Effect.succeed(false),
      watchSystemDark: overrides.watchSystemDark ?? Stream.empty,
      syncTheme: overrides.syncTheme ?? (() => Effect.void),
      beforeUnloadGuard: overrides.beforeUnloadGuard ?? Stream.never,
      readTextSelection: overrides.readTextSelection ?? (() => Effect.succeedNone),
    });
  };
}

/**
 * Active `beforeunload` subscription while an editor has unsaved changes or an in-flight write.
 * Unmounting or disabling the subscription releases the listener automatically.
 */
export const watchBeforeUnloadGuard = <Msg>(): Subscription.Subscription<Msg, BrowserService> =>
  Subscription.make(
    "zupka/before-unload",
    Stream.unwrap(
      Effect.gen(function* () {
        const browser = yield* BrowserService;

        return browser.beforeUnloadGuard;
      }),
    ),
  );

/** Reads a text control's current selection/caret offsets (not covered by `HtmlCommand`). */
export class ReadTextSelection extends Command.Service<ReadTextSelection>()(
  "browser/ReadTextSelection",
  {
    args: { elementId: Schema.String },
    success: Schema.Option(TextSelection),
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const browser = yield* BrowserService;

      return ({ elementId }: { readonly elementId: string }) =>
        browser.readTextSelection(elementId);
    }),
  );
}
