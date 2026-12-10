import { UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { HtmlLocator, HtmlPlay } from "@effect/ui/html/testing";
import { Locator, TestHost } from "@effect/ui/testing";
import { Effect, Layer, Queue, Schema, Stream } from "effect";
import { describe, expect, it } from "vite-plus/test";
import {
  SyncTheme,
  ThemeEnvironment,
  ThemePreference,
  ThemeState,
  colorSchemeValue,
  parseThemePreference,
  resolveTheme,
  syncThemeToDocument,
  themeClassNames,
  themeHeadEntries,
  watchSystemTheme,
} from "./theme.ts";

const ThemeHarnessMessage = UiSchema.TaggedEnum({
  SelectedPreference: { preference: ThemePreference },
  ChangedSystemDark: { systemDark: Schema.Boolean },
});

const ThemeHarness = Html.component({
  name: "ThemeHarness",
  model: ThemeState,
  message: ThemeHarnessMessage,
}).make({
  init: () => ({ preference: "system" as const, systemDark: false }),
  update: {
    SelectedPreference: ($, { preference }) =>
      $.evolve({ preference }).run(SyncTheme.make({ preference, systemDark: $.model.systemDark })),
    ChangedSystemDark: ($, { systemDark }) =>
      $.evolve({ systemDark }).run(SyncTheme.make({ preference: $.model.preference, systemDark })),
  },
  subscriptions: () => [
    watchSystemTheme((systemDark) => ThemeHarnessMessage.ChangedSystemDark({ systemDark })),
  ],
  head: ({ model }) =>
    themeHeadEntries(model.preference, resolveTheme(model.preference, model.systemDark)),
  view: (h, model) => {
    const resolved = resolveTheme(model.preference, model.systemDark);

    return h.div(
      h.p.attr("data-testid", "state").children(`${model.preference}:${resolved}`),
      h.button
        .attr("type", "button")
        .on("click", ThemeHarnessMessage.SelectedPreference({ preference: "dark" }))
        .children("Dark"),
      h.button
        .attr("type", "button")
        .on("click", ThemeHarnessMessage.SelectedPreference({ preference: "light" }))
        .children("Light"),
      h.button
        .attr("type", "button")
        .on("click", ThemeHarnessMessage.SelectedPreference({ preference: "system" }))
        .children("System"),
    );
  },
});

describe("theme resolution and document sync", () => {
  it("parses preferences safely with system fallback", () => {
    expect(parseThemePreference("light")).toBe("light");
    expect(parseThemePreference("dark")).toBe("dark");
    expect(parseThemePreference("system")).toBe("system");
    expect(parseThemePreference("sepia")).toBe("system");
    expect(parseThemePreference(null)).toBe("system");
    expect(parseThemePreference(undefined)).toBe("system");
  });

  it("resolves theme and color-scheme metadata accurately", () => {
    expect(resolveTheme("system", false)).toBe("light");
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");

    expect(colorSchemeValue("system", "dark")).toBe("light dark");
    expect(colorSchemeValue("light", "light")).toBe("light");
    expect(colorSchemeValue("dark", "dark")).toBe("dark");
  });

  it("syncs document data attributes, StyleX classes, and color-scheme meta", () => {
    document.documentElement.className = "";
    document.head.innerHTML = '<meta name="color-scheme" content="light dark" />';

    syncThemeToDocument("dark", "dark");

    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(document.documentElement.dataset.themePreference).toBe("dark");
    expect(document.querySelector('meta[name="color-scheme"]')?.getAttribute("content")).toBe(
      "dark",
    );

    for (const token of themeClassNames("dark")) {
      expect(document.documentElement.classList.contains(token)).toBe(true);
    }

    syncThemeToDocument("system", "light");

    expect(document.documentElement.dataset.theme).toBe("light");
    expect(document.documentElement.dataset.themePreference).toBe("system");
    expect(document.querySelector('meta[name="color-scheme"]')?.getAttribute("content")).toBe(
      "light dark",
    );

    for (const token of themeClassNames("light")) {
      expect(document.documentElement.classList.contains(token)).toBe(true);
    }
  });

  it("persists theme selection and reacts to live system color-scheme changes", async () => {
    const writes: Array<ThemePreference> = [];
    const syncs: Array<string> = [];

    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const systemEvents = yield* Queue.unbounded<boolean>();

          const envLayer = Layer.succeed(ThemeEnvironment, {
            readPreference: Effect.succeed<ThemePreference>("system"),
            writePreference: (preference) =>
              Effect.sync(() => {
                writes.push(preference);
              }),
            readSystemDark: Effect.succeed(false),
            watchSystemDark: Stream.fromQueue(systemEvents),
            syncDocument: (preference, resolved) =>
              Effect.sync(() => {
                syncs.push(`${preference}:${resolved}`);
              }),
          });

          const testLayer = Layer.mergeAll(
            TestHost.layer(),
            envLayer,
            SyncTheme.layer.pipe(Layer.provide(envLayer)),
          );

          yield* Effect.gen(function* () {
            const play = yield* HtmlPlay.make(ThemeHarness, {});
            yield* play.expect(Locator.text("system:light")).toExist();

            // Simulate OS switching to dark mode while preference is "system".
            yield* Queue.offer(systemEvents, true);
            yield* Effect.yieldNow;
            yield* TestHost.settle;

            yield* play.expect(Locator.text("system:dark")).toExist();
            expect(syncs).toEqual(["system:dark"]);

            // Explicitly lock preference to "light".
            yield* play.click(HtmlLocator.role("button", { name: "Light" }));
            yield* play.expect(Locator.text("light:light")).toExist();
            expect(writes).toEqual(["system", "light"]);
            expect(syncs).toEqual(["system:dark", "light:light"]);

            // Subsequent OS changes keep resolved theme at "light".
            yield* Queue.offer(systemEvents, false);
            yield* Effect.yieldNow;
            yield* TestHost.settle;

            yield* play.expect(Locator.text("light:light")).toExist();
            expect(syncs).toEqual(["system:dark", "light:light", "light:light"]);
          }).pipe(Effect.provide(testLayer));
        }),
      ),
    );
  });
});
