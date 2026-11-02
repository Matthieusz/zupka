import { defineConfig } from "blume";

export default defineConfig({
  title: "Zupka",
  description: "Set up, author, publish, and operate your self-hosted portfolio CMS.",
  content: {
    root: "../..",
    include: [
      "apps/docs/content/*.md",
      "apps/docs/README.md",
      "docs/**/*.md",
      "GLOSSARY.md",
      "README.md",
      "apps/web/DESIGN.md",
      "apps/web/PRODUCT.md",
    ],
  },
  navigation: {
    sidebar: [
      "/",
      "/quickstart",
      {
        label: "Author content",
        items: [
          "/docs/ADMIN_WORKSPACE",
          "/docs/CONTENT_EDITING",
          "/docs/PUBLISHING",
          "/docs/IMAGES",
        ],
      },
      {
        label: "Build your portfolio",
        items: ["/docs/CONTENT_CONFIGURATION", "/docs/PUBLIC_CONTENT_API"],
      },
      {
        label: "Operate Zupka",
        items: [
          "/docs/DEPLOYMENT",
          "/docs/AUTHENTICATION",
          "/docs/CONTENT_STORAGE",
          "/docs/VERIFICATION",
        ],
      },
      {
        label: "Reference",
        items: ["/docs/DRAFT_MANAGEMENT", "/GLOSSARY", "/docs/SPEC", "/docs/ROADMAP"],
      },
    ],
  },
});
