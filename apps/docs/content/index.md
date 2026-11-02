---
title: Zupka documentation
description: A self-hosted CMS for your independently built portfolio.
slug: index
---

Zupka is a single-owner headless CMS. Define your content types in TypeScript,
author in a private admin, and publish through a read-only JSON API. Build your
portfolio with whichever framework you prefer.

## Start here

- [Run Zupka locally](/quickstart): install the workspace, create your owner, and publish your first entry.
- [Configure content types](/docs/CONTENT_CONFIGURATION): adapt Posts and Projects or add your own types.
- [Consume published content](/docs/PUBLIC_CONTENT_API): fetch JSON, render Markdown, and resolve image URLs.
- [Deploy and back up](/docs/DEPLOYMENT): run the container behind HTTPS with persistent SQLite and image storage.

## Author with explicit control

**Save draft** stores your working copy. **Publish** makes the saved copy public.
Editing a published entry leaves its public version intact until you publish again.
**Unpublish** removes public availability while keeping the draft.

Learn about [editing and image selection](/docs/CONTENT_EDITING),
[publication rules](/docs/PUBLISHING), and [image visibility](/docs/IMAGES).

## Know the boundaries

Zupka has one local owner and terminal-only account provisioning and recovery.
There is no public signup, autosave, revision history, or scheduled publishing.
Content configuration changes require a rebuild and redeploy. Your portfolio owns
presentation, safe Markdown rendering, and any rebuild or cache refresh workflow.

Read the [scope and roadmap](/docs/ROADMAP),
[security model](/docs/AUTHENTICATION), and
[verification evidence and known limitations](/docs/VERIFICATION) before deployment.
