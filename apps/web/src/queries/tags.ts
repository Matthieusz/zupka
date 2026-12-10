import { Query } from "@effect/ui";

/** Invalidation tag for the current owner session query. */
export const OwnerSessionTag = Query.Tag("zupka/owner-session");

/** Shared invalidation tag for every protected admin query. */
export const ProtectedAdminTag = Query.Tag("zupka/admin-protected");

/** Invalidation tag for configured content types. */
export const ContentTypesTag = Query.Tag("zupka/admin-content-types");

/** Invalidation tag for paginated content entry lists and search results. */
export const EntriesTag = Query.Tag("zupka/admin-entries");

/** Invalidation tag for cross-type command search results. */
export const CrossTypeSearchTag = Query.Tag("zupka/admin-search");

/** Invalidation tag for private image library pages. */
export const ImagesTag = Query.Tag("zupka/admin-images");
