import { Router, UiSchema } from "@effect/ui";
import { Html, HtmlCommand } from "@effect/ui/html";
import { HtmlLocator, HtmlPlay, TestGlobalEvents } from "@effect/ui/html/testing";
import { Locator, Story, TestHost } from "@effect/ui/testing";
import { AdminEntry } from "@zupka/contracts";
import { ContentTypeDefinition, managedImageUrl, type FieldValue } from "@zupka/shared";
import { Effect, Layer, Option, Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";
import {
  AdminApiService,
  EditorError,
  IMAGE_PAGE_SIZE,
  type EntryCommand,
} from "../../services/AdminApiService.ts";
import { BrowserService } from "../../services/BrowserService.ts";
import {
  imagePage,
  makeAdminApiTestLayer,
  makeAppTestLayer,
  sampleManagedImage,
} from "../../testing/test-layers.ts";
import { EntryEditor, EntryEditorMessage, EntryEditorProps } from "./EntryEditor.ts";

const EditorHarnessMessage = UiSchema.TaggedEnum({
  Closed: {},
});

const EntryEditorHarness = Html.component({
  name: "EntryEditorHarness",
  props: EntryEditorProps,
  model: Schema.Struct({
    closed: Schema.Boolean,
  }),
  message: EditorHarnessMessage,
}).make({
  init: () => ({ closed: false }),
  update: {
    Closed: ($) => $.evolve({ closed: true }),
  },
  view: (h, model) =>
    h.div(
      EntryEditor(h, {
        props: h.props,
        onEmit: {
          Closed: () => EditorHarnessMessage.Closed(),
          SelectedTheme: () => undefined,
          RequestedSignOut: () => undefined,
        },
      }),
      h.p.attr("data-testid", "editor-closed").children(model.closed ? "closed" : "open"),
    ),
});

const fullType = Schema.decodeSync(ContentTypeDefinition)({
  id: "talks",
  label: "Talks",
  fields: [
    { id: "body", label: "Body", kind: "markdown", required: false },
    { id: "summary", label: "Summary", kind: "text", required: false },
    { id: "venue", label: "Venue", kind: "text", required: true },
    { id: "duration", label: "Duration", kind: "number", required: false, default: 30 },
    { id: "recorded", label: "Recorded", kind: "boolean", required: false, default: false },
    { id: "date", label: "Talk date", kind: "datetime", required: false },
    { id: "slides", label: "Slides", kind: "url", required: false },
    { id: "cover", label: "Cover image", kind: "image", required: false },
    {
      id: "format",
      label: "Format",
      kind: "select",
      required: false,
      choices: ["Keynote", "Workshop"],
    },
    { id: "tags", label: "Tags", kind: "text-list", required: false },
  ],
});

const libraryImage = sampleManagedImage({
  id: "00000000-0000-4000-8000-000000000021",
  mediaType: "image/png",
  bytes: 1024,
  width: 320,
  height: 240,
});

const savedEntry = (overrides: {
  readonly title?: string;
  readonly slug?: string;
  readonly revision?: number;
  readonly fields?: Readonly<Record<string, FieldValue>>;
  readonly published?: boolean;
  readonly firstPublishedAt?: string | null;
}) => {
  const date = "2026-10-14T12:00:00.000Z";

  const draft = {
    title: overrides.title ?? "Deep Modules",
    slug: overrides.slug ?? "deep-modules",
    fields: overrides.fields ?? { duration: 30, recorded: false },
  };

  const published = overrides.published === true;

  return Schema.decodeSync(AdminEntry)({
    id: "00000000-0000-4000-8000-000000000099",
    typeId: "talks",
    revision: overrides.revision ?? 1,
    createdAt: date,
    updatedAt: date,
    firstPublishedAt:
      overrides.firstPublishedAt !== undefined
        ? overrides.firstPublishedAt
        : published
          ? date
          : null,
    draft,
    published: published ? { content: draft, publishedAt: date } : null,
    state: published ? "published" : "unpublished",
  });
};

const makeEditorLayer = (
  options: {
    readonly admin?: Layer.Layer<AdminApiService>;
    readonly browser?: Layer.Layer<BrowserService>;
    readonly url?: string;
  } = {},
) =>
  makeAppTestLayer({
    url: options.url ?? "/content/talks",
    browser: options.browser,
    admin:
      options.admin ??
      makeAdminApiTestLayer({
        loadContentTypes: Effect.succeed([fullType]),
        listImages: (offset) => Effect.succeed(imagePage([libraryImage], offset)),
      }),
  });

describe("EntryEditor", () => {
  it("tracks slug suggestion, omitted-field retention, and dirty confirmation in a pure Story", () => {
    Effect.gen(function* () {
      const story = yield* Story.make(EntryEditor, {
        type: fullType,
        entry: null,
        themePreference: "system",
        signingOut: false,
        logoutFailed: false,
      });

      story
        .expectHas(HtmlCommand.Focus)
        .resolve(HtmlCommand.Focus, { found: true })
        .send(EntryEditorMessage.UpdatedTitle({ value: "Broth & Craft" }))
        .send(EntryEditorMessage.BlurredTitle());

      expect(story.model.slug).toBe("broth-craft");

      story
        .send(EntryEditorMessage.EnabledField({ fieldId: "summary" }))
        .expectHas(HtmlCommand.Focus)
        .resolve(HtmlCommand.Focus, { found: true })
        .send(EntryEditorMessage.UpdatedFieldText({ fieldId: "summary", value: "Retained note" }))
        .send(EntryEditorMessage.OmittedField({ fieldId: "summary" }))
        .expectHas(HtmlCommand.Focus)
        .resolve(HtmlCommand.Focus, { found: true });

      expect(story.model.inputs.summary?.enabled).toBe(false);
      expect(story.model.inputs.summary?.text).toBe("Retained note");

      story
        .send(EntryEditorMessage.EnabledField({ fieldId: "summary" }))
        .expectHas(HtmlCommand.Focus)
        .resolve(HtmlCommand.Focus, { found: true });
      expect(story.model.inputs.summary?.enabled).toBe(true);
      expect(story.model.inputs.summary?.text).toBe("Retained note");

      // Dirty back opens ConfirmDialog instead of immediately closing.
      story.send(EntryEditorMessage.ClickedBack());
      expect(story.model.confirm?._tag).toBe("DiscardOnBack");

      story.send(EntryEditorMessage.CancelledDialog());
      expect(story.model.confirm).toBeNull();
    }).pipe(Effect.scoped, Effect.runSync);
  });
  it("supports all 9 field kinds, omitted-field retention, creationDefault lock, draft/publish validation, and full lifecycle", async () => {
    const commands: Array<EntryCommand> = [];

    const { layer } = makeEditorLayer({
      admin: AdminApiService.testLayer({
        loadContentTypes: Effect.succeed([fullType]),
        listImages: (offset) =>
          Effect.succeed({
            items: [libraryImage],
            total: 1,
            limit: IMAGE_PAGE_SIZE,
            offset,
          }),
        writeEntry: (command) =>
          Effect.sync(() => {
            commands.push(command);

            if (command.kind === "create") {
              return savedEntry({
                title: command.content.title,
                slug: command.content.slug,
                fields: command.content.fields,
                revision: 1,
              });
            }

            if (command.kind === "save") {
              return savedEntry({
                title: command.content.title,
                slug: command.content.slug,
                fields: command.content.fields,
                revision: command.entry.revision + 1,
                firstPublishedAt: command.entry.firstPublishedAt,
                published: command.entry.published !== null,
              });
            }

            if (command.kind === "publish") {
              return savedEntry({
                title: command.entry.draft.title,
                slug: command.entry.draft.slug,
                fields: command.entry.draft.fields,
                revision: command.entry.revision + 1,
                published: true,
              });
            }

            if (command.kind === "unpublish") {
              return savedEntry({
                title: command.entry.draft.title,
                slug: command.entry.draft.slug,
                fields: command.entry.draft.fields,
                revision: command.entry.revision + 1,
                published: false,
                firstPublishedAt: command.entry.firstPublishedAt,
              });
            }

            return null;
          }),
      }),
    });

    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const play = yield* HtmlPlay.make(EntryEditorHarness, {
            type: fullType,
            entry: null,
            themePreference: "system",
            signingOut: false,
            logoutFailed: false,
          });

          yield* play.expect(Locator.attr("id", "editor-heading")).toBeFocused();
          // Creation defaults are pre-enabled and cannot be omitted before first save.
          yield* play.expect(Locator.attr("id", "field-duration")).toHaveValue("30");
          yield* play.expect(HtmlLocator.role("button", { name: "Omit Duration" })).toBeAbsent();

          // Enter title and blur -> auto-suggests slug.
          yield* play.focus(HtmlLocator.label("Title"));
          yield* play.type(HtmlLocator.label("Title"), "Deep Modules in Practice");
          yield* play.blur(HtmlLocator.label("Title"));
          yield* play.expect(HtmlLocator.label("Slug")).toHaveValue("deep-modules-in-practice");

          // Omitted-field retention: Add Summary, type, Omit, Add back -> value retained.
          yield* play.click(HtmlLocator.role("button", { name: "Add Summary" }));
          yield* play.type(HtmlLocator.role("textbox", { name: "Summary" }), "Kept in memory");
          yield* play.click(HtmlLocator.role("button", { name: "Omit Summary" }));
          yield* play.expect(Locator.attr("id", "add-field-summary")).toBeFocused();
          yield* play.click(HtmlLocator.role("button", { name: "Add Summary" }));
          yield* play
            .expect(HtmlLocator.role("textbox", { name: "Summary" }))
            .toHaveValue("Kept in memory");
          yield* play.click(HtmlLocator.role("button", { name: "Omit Summary" }));

          // Markdown is immediately writable without clicking Add.
          yield* play.type(HtmlLocator.role("textbox", { name: "Body" }), "# Hello");
          yield* play.click(HtmlLocator.role("button", { name: "Preview Markdown" }));
          yield* play.expect(HtmlLocator.role("heading", { name: "Hello" })).toExist();

          // Save draft (required Venue can be omitted in drafts).
          yield* play.submit(Locator.attr("id", "entry-form"));
          yield* TestHost.settle;
          yield* play
            .expect(Locator.attr("id", "editor-announcement"))
            .toHaveText("Draft saved. Saving does not publish.");

          // Now creationDefault lock lifts so Duration can be omitted.
          yield* play.expect(HtmlLocator.role("button", { name: "Omit Duration" })).toExist();

          // Publishing without required Venue shows inline alert on Venue and focuses feedback.
          yield* play.click(HtmlLocator.role("button", { name: "Publish" }));
          yield* play
            .expect(Locator.attr("id", "error-venue"))
            .toHaveText("Required for publication.");
          yield* play.expect(Locator.attr("id", "editor-feedback")).toBeFocused();

          // Fill Venue, Select Format, Boolean Recorded, Text-list Tags, URL Slides, Datetime.
          yield* play.click(HtmlLocator.role("button", { name: "Add Venue" }));
          yield* play.type(HtmlLocator.role("textbox", { name: "Venue" }), "Community Hall");
          yield* play.click(HtmlLocator.role("button", { name: "Add Format" }));
          yield* play.click(HtmlLocator.role("combobox", { name: "Format" }));
          yield* play.click(HtmlLocator.role("option", { name: "Workshop" }));
          yield* play.click(HtmlLocator.role("combobox", { name: "Recorded" }));
          yield* play.click(HtmlLocator.role("option", { name: "True" }));
          yield* play.click(HtmlLocator.role("button", { name: "Add Tags" }));
          yield* play.click(HtmlLocator.role("button", { name: "Add Tags item" }));
          yield* play.type(HtmlLocator.role("textbox", { name: "Tags item 1" }), "architecture");
          yield* play.click(HtmlLocator.role("button", { name: "Add Slides" }));
          yield* play.type(
            HtmlLocator.role("textbox", { name: "Slides" }),
            "https://example.com/slides",
          );
          yield* play.click(HtmlLocator.role("button", { name: "Add Talk date" }));
          yield* play.type(
            HtmlLocator.role("textbox", { name: "Talk date" }),
            "2026-10-14T12:00:00+02:00",
          );

          // Save & Publish -> locks Slug readonly and disables Delete entry.
          yield* play.submit(Locator.attr("id", "entry-form"));
          yield* TestHost.settle;
          yield* play.click(HtmlLocator.role("button", { name: "Publish" }));
          yield* TestHost.settle;

          yield* play
            .expect(Locator.attr("id", "editor-announcement"))
            .toHaveText("Published. The saved draft is now public.");
          yield* play.expect(HtmlLocator.label("Slug")).toHaveAttribute("readonly", "");
          yield* play
            .expect(HtmlLocator.role("button", { name: "Delete entry" }))
            .toHaveAttribute("aria-disabled", "true");

          // Unpublish -> enables Delete entry, Slug stays locked.
          yield* play.click(HtmlLocator.role("button", { name: "Unpublish" }));
          yield* TestHost.settle;
          yield* play.expect(HtmlLocator.label("Slug")).toHaveAttribute("readonly", "");

          // Delete via ConfirmDialog emits Closed.
          yield* play.click(HtmlLocator.role("button", { name: "Delete entry" }));
          yield* play.click(HtmlLocator.role("button", { name: "Delete permanently" }));
          yield* TestHost.settle;
          yield* play.expect(Locator.attr("data-testid", "editor-closed")).toHaveText("closed");

          expect(commands.map((c) => c.kind)).toEqual([
            "create",
            "save",
            "publish",
            "unpublish",
            "delete",
          ]);
        }).pipe(Effect.provide(layer)),
      ),
    );
  });

  it("inserts managed Markdown images at remembered selectionEnd without deleting selected text", async () => {
    const { layer } = makeEditorLayer({
      browser: BrowserService.testLayer({
        readTextSelection: (elementId) =>
          Effect.succeed(
            elementId === "field-body" ? Option.some({ start: 2, end: 5 }) : Option.none(),
          ),
      }),
    });

    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const play = yield* HtmlPlay.make(EntryEditor, {
            type: fullType,
            entry: savedEntry({ fields: { body: "Hello world" } }),
            themePreference: "system",
            signingOut: false,
            logoutFailed: false,
          });

          // Open ImagePicker via Ctrl+Shift+I shortcut.
          yield* TestGlobalEvents.fire("document", "keydown", {
            key: "i",
            ctrl: true,
            shift: true,
          });
          yield* TestHost.settle;

          yield* play.expect(Locator.attr("id", "image-picker-title")).toExist();
          yield* play.click(HtmlLocator.role("button", { name: "Select image 1 · 320 by 240" }));
          yield* play.type(HtmlLocator.label("Alt text for selected image"), "Bracket [alt]\nline");
          yield* play.click(HtmlLocator.role("button", { name: "Insert image" }));
          yield* TestHost.settle;

          const expectedInsertion = `\n![Bracket \\[alt\\] line](${managedImageUrl(libraryImage.id)})\n`;
          yield* play
            .expect(HtmlLocator.role("textbox", { name: "Body" }))
            .toHaveValue(`Hello${expectedInsertion} world`);
          yield* play.expect(Locator.attr("id", "field-body")).toBeFocused();
        }).pipe(Effect.provide(layer)),
      ),
    );
  });

  it("handles stale-revision conflicts, non-destructive Load latest, and ConfirmDialog navigation guards", async () => {
    const serverLatest = savedEntry({
      title: "Separate Writer Title",
      revision: 3,
      fields: { duration: 45, recorded: true },
    });

    const { layer } = makeEditorLayer({
      admin: AdminApiService.testLayer({
        loadContentTypes: Effect.succeed([fullType]),
        writeEntry: () => Effect.fail(new EditorError({ reason: "stale-revision" })),
        getEntry: () => Effect.succeed(serverLatest),
      }),
    });

    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const play = yield* HtmlPlay.make(EntryEditor, {
            type: fullType,
            entry: savedEntry({ title: "Original Title", revision: 1 }),
            themePreference: "system",
            signingOut: false,
            logoutFailed: false,
          });

          // Edit title locally -> triggers dirty state and blocks navigation.
          yield* play.type(HtmlLocator.label("Title"), "Local Unsaved Edit");

          // Attempting route navigation while dirty opens DiscardOnNavigate ConfirmDialog.
          const router = yield* Router.Router;
          const blockedOutcome = yield* router.navigate("/images");
          expect(blockedOutcome).toBe("blocked");
          yield* TestHost.settle;

          yield* play
            .expect(HtmlLocator.role("alertdialog", { name: "Discard unsaved changes?" }))
            .toExist();
          yield* play.click(HtmlLocator.role("button", { name: "Cancel" }));
          yield* play.expect(HtmlLocator.label("Title")).toHaveValue("Local Unsaved Edit");

          // Save hits stale-revision -> auto-opens Versions panel and preserves local input.
          yield* TestGlobalEvents.fire("document", "keydown", { key: "s", ctrl: true });
          yield* TestHost.settle;

          yield* play
            .expect(Locator.attr("id", "editor-feedback"))
            .toHaveText(/This entry changed elsewhere/);
          yield* play
            .expect(HtmlLocator.role("heading", { name: "Saved draft and published version" }))
            .toExist();

          // Load latest saved version -> displays server snapshot while preserving local title.
          yield* play.click(HtmlLocator.role("button", { name: "Load latest saved version" }));
          yield* TestHost.settle;

          yield* play
            .expect(HtmlLocator.role("heading", { name: "Separate Writer Title" }))
            .toExist();
          yield* play.expect(HtmlLocator.label("Title")).toHaveValue("Local Unsaved Edit");

          // Discard local input and use latest -> ConfirmDialog -> adopts latest revision.
          yield* play.click(
            HtmlLocator.role("button", { name: "Discard local input and use latest" }),
          );
          yield* play.click(HtmlLocator.role("button", { name: "Replace with latest" }));
          yield* TestHost.settle;

          yield* play.expect(HtmlLocator.label("Title")).toHaveValue("Separate Writer Title");
          yield* play
            .expect(Locator.attr("id", "editor-feedback"))
            .toHaveText("Editor replaced with the latest saved draft.");
        }).pipe(Effect.provide(layer)),
      ),
    );
  });
});
