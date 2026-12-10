import { Router } from "@effect/ui";
import { BrowserHost, BrowserRouter } from "@effect/ui/html";
import { Effect, Layer } from "effect";
import { App } from "./App.ts";
import "./design/base.css";
import { SyncTheme, ThemeEnvironment } from "./features/theme/theme.ts";
import { adminQueriesLayer } from "./queries/index.ts";
import { AppRoute } from "./routing/routes.ts";
import { AdminApiService } from "./services/AdminApiService.ts";
import { AuthService } from "./services/AuthService.ts";
import { BrowserService, ReadTextSelection } from "./services/BrowserService.ts";

const target = document.getElementById("app");

if (!target) {
  throw new Error("Missing #app mount target");
}

const initialProps = Effect.gen(function* () {
  const route = yield* Router.currentRoute(AppRoute);
  const themeEnv = yield* ThemeEnvironment;
  const preference = yield* themeEnv.readPreference;
  const systemDark = yield* themeEnv.readSystemDark;

  return {
    route,
    initialTheme: { preference, systemDark },
  };
});

const browserLayer = Layer.mergeAll(
  SyncTheme.layer.pipe(Layer.provideMerge(BrowserService.themeEnvironmentLayer)),
  ReadTextSelection.layer,
).pipe(Layer.provideMerge(BrowserService.Live));

const dataLayer = adminQueriesLayer.pipe(
  Layer.provide(Layer.mergeAll(AuthService.Live, AdminApiService.Live)),
);

const appLayer = Layer.mergeAll(BrowserRouter.layer({ routes: AppRoute }), browserLayer, dataLayer);

const devToolsLayer: Layer.Layer<never> = import.meta.env.DEV
  ? Layer.unwrap(
      Effect.promise(() => import("@effect/ui-devtools")).pipe(
        Effect.map(({ DevTools }) => DevTools.layer({ position: "BottomRight" })),
      ),
    )
  : Layer.empty;

const Main = BrowserHost.mount(App, initialProps, target).pipe(
  Layer.provide(appLayer),
  Layer.provide(devToolsLayer),
);

Layer.launch(Main).pipe(Effect.runFork);
