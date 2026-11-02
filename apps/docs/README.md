# Zupka docs

A separate Blume workspace serving static documentation, built-in search, and
Markdown/JSON versions for agents. It runs independently of the CMS.

From the repository root:

```sh
pnpm dev:docs
pnpm check:docs
pnpm build:docs
pnpm --filter @zupka/docs preview
```

Development and preview use port 4321. Deploy `apps/docs/dist` to a static host;
this site is not bundled into the CMS container. Set `deployment.site` in
`blume.config.ts` to your real docs origin before deploying if you want canonical
URLs and a sitemap.

`blume.config.ts` explicitly includes the repository's `docs/`, glossary, README,
and admin design/product references so existing relative Markdown links work.
Edit those original files instead of copying guides into this app. The app's
`content/` directory owns the landing page and quickstart. Frontmatter slugs give
those pages their root-level routes. Navigation groups are explicit in the config;
other included reference pages remain linked and searchable.

Blume generates its Astro project in `.blume/`; it and `dist/` are ignored. No AI
assistant credentials or running API are needed to build or serve the site.
