import { Route } from "@effect/ui";
import { ContentTypeId } from "@zupka/shared";

/**
 * Typed History API routes for the Zupka admin shell.
 *
 * Every printed path stays canonical and unencoded (no `%`, `\`, or dot segments)
 * to align with `apps/api/src/admin-http.ts`'s SPA HTML fallback rules.
 * `/content` canonically redirects to `Home` (`/`).
 */
const BaseRoute = Route.union({
  Home: Route.make("/"),
  ContentType: Route.make("/content/:typeId", {
    params: { typeId: ContentTypeId },
  }),
  Images: Route.make("/images"),
  NotFound: Route.make("/*"),
});

export const AppRoute = Route.union(
  BaseRoute.routes,
  Route.redirect("/content", () => BaseRoute.Home()),
);

export type AppRouteValue = typeof AppRoute.Type;
