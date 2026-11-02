---
title: Quickstart
description: Run Zupka locally and publish content for your portfolio.
slug: quickstart
---

## Install and create your owner

Use Node 26.x and pnpm 12.14.0. From the repository root:

```sh
pnpm install --frozen-lockfile
pnpm --filter @zupka/api owner:create
```

Enter your email and a hidden password of 12–1024 characters, then confirm it.
Account creation runs in the terminal; the admin has no signup form.

## Start the CMS

```sh
pnpm dev
```

Open **http://localhost:5173** and sign in. Use that exact origin: the local admin
proxies `/api` to `127.0.0.1:3001`, and owner admission checks the configured origin.

Source commands use `apps/api/zupka.sqlite` and `apps/api/uploads` by default.
If you customize storage, use the same absolute `DATABASE_PATH` and `UPLOADS_PATH`
for both the API and owner commands. See [authentication](/docs/AUTHENTICATION).

## Publish your first entry

1. Choose **Posts**, then **New entry**.
2. Enter a title, review the suggested slug, and fill in the content fields.
3. Choose **Save draft** and resolve any validation errors.
4. Choose **Publish** to make the saved version public.

Slugs lock after first publication. Unsaved edits cannot be published, and saving
a later draft does not replace the public version. See [publishing](/docs/PUBLISHING).

## Read it from your portfolio

```sh
curl 'http://127.0.0.1:3001/api/content/posts?limit=20&offset=0'
```

The response contains `{ items, total, limit, offset }`. Reads need no API key.
Only published content appears. Render Markdown safely in your site and resolve
root-relative image URLs against the CMS origin.

See the [public API reference](/docs/PUBLIC_CONTENT_API) for detail routes,
response fields, ordering, CORS, and caching.

## Next steps

- [Change the content configuration](/docs/CONTENT_CONFIGURATION) before building your deployment image.
- [Deploy behind HTTPS](/docs/DEPLOYMENT) with persistent storage and backups.
- [Recover your owner password](/docs/AUTHENTICATION) using the terminal recovery command.
