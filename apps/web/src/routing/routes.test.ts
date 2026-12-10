import { ContentTypeId } from "@zupka/shared";
import { Option, Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";
import { AppRoute } from "./routes.ts";

const postsTypeId = Schema.decodeSync(ContentTypeId)("posts");

const notesTypeId = Schema.decodeSync(ContentTypeId)("field-notes");

const matchesAdminFallbackPolicy = (pathname: string): boolean =>
  pathname.length > 0 &&
  !/[%\\]/.test(pathname) &&
  !pathname.includes("\0") &&
  !pathname.split("/").some((part) => part.startsWith(".")) &&
  !/^\/(api|uploads|data)(\/|$)/.test(pathname);

describe("AppRoute", () => {
  it("parses and prints canonical History API routes", () => {
    const home = Option.getOrThrow(AppRoute.parse("/"));
    expect(home._tag).toBe("Home");
    expect(AppRoute.Home.href()).toBe("/");

    const posts = Option.getOrThrow(AppRoute.parse("/content/posts"));
    expect(posts._tag).toBe("ContentType");

    AppRoute.match(posts, {
      Home: () => {
        throw new Error("Expected ContentType");
      },
      ContentType: ({ params }) => {
        expect(params.typeId).toBe(postsTypeId);
      },
      Images: () => {
        throw new Error("Expected ContentType");
      },
      NotFound: () => {
        throw new Error("Expected ContentType");
      },
    });

    expect(AppRoute.ContentType.href({ params: { typeId: postsTypeId } })).toBe("/content/posts");
    expect(AppRoute.ContentType.href({ params: { typeId: notesTypeId } })).toBe(
      "/content/field-notes",
    );

    const images = Option.getOrThrow(AppRoute.parse("/images"));
    expect(images._tag).toBe("Images");
    expect(AppRoute.Images.href()).toBe("/images");
  });

  it("redirects /content canonically to Home", () => {
    const resolved = Option.getOrThrow(AppRoute.resolve("/content"));
    expect(resolved.redirected).toBe(true);
    expect(resolved.notFound).toBe(false);
    expect(resolved.route._tag).toBe("Home");
    expect(AppRoute.print(resolved.route)).toBe("/");
  });

  it("resolves unknown and invalid content-type paths to NotFound", () => {
    const unknown = Option.getOrThrow(AppRoute.resolve("/unknown/path"));
    expect(unknown.notFound).toBe(true);
    expect(unknown.route._tag).toBe("NotFound");

    const invalidTypeId = Option.getOrThrow(AppRoute.resolve("/content/Not_Valid"));
    expect(invalidTypeId.notFound).toBe(true);
    expect(invalidTypeId.route._tag).toBe("NotFound");
  });

  it("prints unencoded canonical paths accepted by apps/api/src/admin-http.ts", () => {
    const printed = [
      AppRoute.Home.href(),
      AppRoute.ContentType.href({ params: { typeId: postsTypeId } }),
      AppRoute.ContentType.href({ params: { typeId: notesTypeId } }),
      AppRoute.Images.href(),
    ];

    for (const pathname of printed) {
      expect(matchesAdminFallbackPolicy(pathname)).toBe(true);
    }
  });
});
