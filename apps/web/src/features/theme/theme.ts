import * as stylex from "@stylexjs/stylex";
import { Command, Subscription } from "@effect/ui";
import { HtmlHead } from "@effect/ui/html";
import { Context, Effect, Layer, Queue, Schema, Stream } from "effect";
import { darkTheme, lightTheme } from "../../design/themes.stylex.ts";

export const THEME_STORAGE_KEY = "zupka.theme";

export const DARK_MEDIA_QUERY = "(prefers-color-scheme: dark)";

export const ThemePreference = Schema.Literals(["system", "light", "dark"]);

export type ThemePreference = typeof ThemePreference.Type;

export const ResolvedTheme = Schema.Literals(["light", "dark"]);

export type ResolvedTheme = typeof ResolvedTheme.Type;

export const ThemeState = Schema.Struct({
  preference: ThemePreference,
  systemDark: Schema.Boolean,
});

export type ThemeState = typeof ThemeState.Type;

export const parseThemePreference = (raw: string | null | undefined): ThemePreference => {
  if (raw === "light" || raw === "dark" || raw === "system") {
    return raw;
  }

  return "system";
};

export const resolveTheme = (preference: ThemePreference, systemDark: boolean): ResolvedTheme => {
  if (preference === "light") return "light";

  if (preference === "dark") return "dark";

  return systemDark ? "dark" : "light";
};

export const colorSchemeValue = (
  preference: ThemePreference,
  resolved: ResolvedTheme,
): "light dark" | "light" | "dark" => (preference === "system" ? "light dark" : resolved);

export const themeStyles = (resolved: ResolvedTheme) =>
  resolved === "dark" ? darkTheme : lightTheme;

const splitClassTokens = (className: string | undefined): ReadonlyArray<string> => {
  if (className === undefined || className.length === 0) return [];

  return className.split(/\s+/).filter((token) => token.length > 0);
};

export const themeClassNames = (resolved: ResolvedTheme): ReadonlyArray<string> =>
  splitClassTokens(stylex.attrs(themeStyles(resolved)).class);

export const themeHeadEntries = (
  preference: ThemePreference,
  resolved: ResolvedTheme,
): ReadonlyArray<HtmlHead.Entry> => [
  HtmlHead.meta({
    name: "color-scheme",
    content: colorSchemeValue(preference, resolved),
  }),
  HtmlHead.htmlData("data-theme", resolved),
  HtmlHead.htmlData("data-theme-preference", preference),
  HtmlHead.htmlClass(themeClassNames(resolved)),
];

const readStoredPreferenceSync = (): ThemePreference => {
  if (typeof window === "undefined") return "system";

  try {
    return parseThemePreference(window.localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return "system";
  }
};

const writeStoredPreferenceSync = (preference: ThemePreference): void => {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, preference);
  } catch {
    // Ignore storage quota or private browsing write failures.
  }
};

const readSystemDarkSync = (): boolean => {
  if (typeof window === "undefined" || window.matchMedia === undefined) {
    return false;
  }

  return window.matchMedia(DARK_MEDIA_QUERY).matches;
};

export const readInitialThemeState = (): ThemeState => ({
  preference: readStoredPreferenceSync(),
  systemDark: readSystemDarkSync(),
});

export const syncThemeToDocument = (preference: ThemePreference, resolved: ResolvedTheme): void => {
  if (typeof document === "undefined") return;

  const root = document.documentElement;
  root.dataset.theme = resolved;
  root.dataset.themePreference = preference;

  const inactive = themeClassNames(resolved === "dark" ? "light" : "dark");
  const active = themeClassNames(resolved);

  for (const token of inactive) {
    root.classList.remove(token);
  }

  for (const token of active) {
    root.classList.add(token);
  }

  const content = colorSchemeValue(preference, resolved);
  const existing = document.querySelector('meta[name="color-scheme"]');

  if (existing !== null) {
    existing.setAttribute("content", content);
  } else if (document.head !== null) {
    const meta = document.createElement("meta");
    meta.setAttribute("name", "color-scheme");
    meta.setAttribute("content", content);
    document.head.appendChild(meta);
  }
};

export interface ThemeEnvironmentApi {
  readonly readPreference: Effect.Effect<ThemePreference>;
  readonly writePreference: (preference: ThemePreference) => Effect.Effect<void>;
  readonly readSystemDark: Effect.Effect<boolean>;
  readonly watchSystemDark: Stream.Stream<boolean>;
  readonly syncDocument: (
    preference: ThemePreference,
    resolved: ResolvedTheme,
  ) => Effect.Effect<void>;
}

export class ThemeEnvironment extends Context.Service<ThemeEnvironment, ThemeEnvironmentApi>()(
  "zupka/ThemeEnvironment",
) {
  static readonly browserLayer: Layer.Layer<ThemeEnvironment> = Layer.succeed(ThemeEnvironment, {
    readPreference: Effect.sync(readStoredPreferenceSync),
    writePreference: (preference) =>
      Effect.sync(() => {
        writeStoredPreferenceSync(preference);
      }),
    readSystemDark: Effect.sync(readSystemDarkSync),
    watchSystemDark: Stream.callback<boolean>((queue) =>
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
    ),
    syncDocument: (preference, resolved) =>
      Effect.sync(() => {
        syncThemeToDocument(preference, resolved);
      }),
  });
}

export class SyncTheme extends Command.Service<SyncTheme>()("theme/SyncTheme", {
  args: {
    preference: ThemePreference,
    systemDark: Schema.Boolean,
  },
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const env = yield* ThemeEnvironment;

      return ({
        preference,
        systemDark,
      }: {
        readonly preference: ThemePreference;
        readonly systemDark: boolean;
      }) =>
        Effect.gen(function* () {
          const resolved = resolveTheme(preference, systemDark);
          yield* env.writePreference(preference);
          yield* env.syncDocument(preference, resolved);
        });
    }),
  );
}

export const watchSystemTheme = <Msg>(
  onSystemDarkChanged: (systemDark: boolean) => Msg,
): Subscription.Subscription<Msg, ThemeEnvironment> =>
  Subscription.make(
    "zupka/system-theme",
    Stream.unwrap(
      Effect.gen(function* () {
        const env = yield* ThemeEnvironment;

        return env.watchSystemDark.pipe(Stream.map(onSystemDarkChanged));
      }),
    ),
  );
