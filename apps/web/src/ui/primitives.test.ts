import { UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { HtmlLocator, HtmlPlay, HtmlScene } from "@effect/ui/html/testing";
import { Locator, TestHost } from "@effect/ui/testing";
import { Effect, Schema } from "effect";
import { describe, it } from "vite-plus/test";
import { sx } from "../design/sx.ts";
import {
  Button,
  ConfirmDialog,
  Disclosure,
  FeedbackBanner,
  FileDropzone,
  SearchIcon,
  SelectControl,
  StatusBadge,
  TabsControl,
  Wordmark,
} from "./index.ts";

describe("Wordmark and icons", () => {
  it("renders accessible Wordmark and decorative/labeled SVG icons", async () => {
    const BrandHarness = Html.component({
      name: "BrandHarness",
      model: Schema.Void,
      message: Schema.Never,
    }).make({
      init: () => undefined,
      update: () => undefined,
      view: (h) =>
        h.div(
          Wordmark(h, { size: "lg" }),
          SearchIcon(h, { size: 18 }),
          SearchIcon(h, { label: "Search entries" }),
        ),
    });

    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const s = yield* HtmlScene.make(BrandHarness, {});
          s.expect(HtmlLocator.role("img", { name: "Zupka" })).toExist();
          s.expect(HtmlLocator.role("img", { name: "Search entries" })).toExist();
        }),
      ),
    );
  });

  it("applies StyleX class and style attributes immutably through sx()", () => {
    const StyledHarness = Html.component({
      name: "StyledHarness",
      model: Schema.Void,
      message: Schema.Never,
    }).make({
      init: () => undefined,
      update: () => undefined,
      view: (h) =>
        h.div
          .class("base-token")
          .pipe(sx({ class: "x123 x456", style: "--test-var:1px" }))
          .attr("data-testid", "styled-box")
          .children("Styled"),
    });

    Effect.gen(function* () {
      const s = yield* HtmlScene.make(StyledHarness, {});

      s.expect(Locator.attr("data-testid", "styled-box")).toHaveAttribute(
        "class",
        "base-token x123 x456",
      );
      s.expect(Locator.attr("data-testid", "styled-box")).toHaveAttribute(
        "style",
        "--test-var:1px",
      );
    }).pipe(Effect.scoped, Effect.runSync);
  });
});

describe("Button, StatusBadge, and FeedbackBanner", () => {
  const Message = UiSchema.TaggedEnum({
    PressedSave: {},
    PressedRetry: {},
  });

  const ControlsHarness = Html.component({
    name: "ControlsHarness",
    model: Schema.Struct({
      saves: Schema.Finite,
      retries: Schema.Finite,
      busy: Schema.Boolean,
    }),
    message: Message,
  }).make({
    init: () => ({ saves: 0, retries: 0, busy: false }),
    update: {
      PressedSave: ($) => $.evolve({ saves: (n) => n + 1, busy: true }),
      PressedRetry: ($) => $.evolve({ retries: (n) => n + 1 }),
    },
    view: (h, model) =>
      h.div(
        StatusBadge(h, { tone: "published", label: "Published" }),
        Button(h, {
          variant: "primary",
          props: { disabled: model.busy, focusableWhenDisabled: true },
          onPress: Message.PressedSave(),
        }).children(model.busy ? "Saving" : "Save draft"),
        FeedbackBanner(h, {
          tone: "danger",
          message: "Could not load entries.",
          detail: "The server did not respond.",
          retryLabel: "Try again",
          onRetry: Message.PressedRetry(),
        }),
        FeedbackBanner(h, {
          tone: "info",
          message: `Saves: ${model.saves}, Retries: ${model.retries}`,
        }),
      ),
  });

  it("keeps busy Button focusable while blocking clicks and wires FeedbackBanner retry", async () => {
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const play = yield* HtmlPlay.make(ControlsHarness, {});
          yield* play.expect(Locator.text("Published")).toExist();
          yield* play
            .expect(HtmlLocator.role("alert"))
            .toHaveText("Could not load entries.The server did not respond.Try again");

          yield* play.click(HtmlLocator.role("button", { name: "Save draft" }));
          const saving = HtmlLocator.role("button", { name: "Saving" });
          yield* play.expect(saving).toHaveAttribute("aria-disabled", "true");
          yield* play.expect(HtmlLocator.role("status")).toHaveText("Saves: 1, Retries: 0");

          // Clicking the focusable disabled button must not increment saves.
          yield* play.click(saving);
          yield* play.expectIgnored();
          yield* play.expect(HtmlLocator.role("status")).toHaveText("Saves: 1, Retries: 0");

          yield* play.click(HtmlLocator.role("button", { name: "Try again" }));
          yield* play.expect(HtmlLocator.role("status")).toHaveText("Saves: 1, Retries: 1");
        }).pipe(Effect.provide(TestHost.layer())),
      ),
    );
  });
});

describe("ConfirmDialog", () => {
  const Message = UiSchema.TaggedEnum({
    ClickedDelete: {},
    ConfirmedDelete: {},
    CancelledDelete: {},
    ToggledBusy: {},
  });

  const DialogHarness = Html.component({
    name: "DialogHarness",
    model: Schema.Struct({
      open: Schema.Boolean,
      busy: Schema.Boolean,
      deleted: Schema.Boolean,
    }),
    message: Message,
  }).make({
    init: () => ({ open: false, busy: false, deleted: false }),
    update: {
      ClickedDelete: ($) => $.evolve({ open: true }),
      ConfirmedDelete: ($) => $.evolve({ open: false, deleted: true }),
      CancelledDelete: ($) => $.evolve({ open: false }),
      ToggledBusy: ($) => $.evolve({ busy: (busy) => !busy }),
    },
    view: (h, model) =>
      h.div(
        Button(h, {
          variant: "danger",
          onPress: Message.ClickedDelete(),
        }).children("Delete entry"),
        h.p.children(model.deleted ? "Deleted" : "Active"),
        ConfirmDialog(h, {
          open: model.open,
          busy: model.busy,
          title: "Delete this entry?",
          description: "This removes the draft and published version permanently.",
          confirmLabel: "Delete permanently",
          onConfirm: Message.ConfirmedDelete(),
          onCancel: Message.CancelledDelete(),
        }),
      ),
  });

  it("opens alertdialog, cancels on Cancel button, and confirms on confirm button", async () => {
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const play = yield* HtmlPlay.make(DialogHarness, {});
          const dialog = HtmlLocator.role("alertdialog", { name: "Delete this entry?" });

          yield* play.expect(dialog).toBeAbsent();
          yield* play.click(HtmlLocator.role("button", { name: "Delete entry" }));
          yield* play.expect(dialog).toExist();

          yield* play.click(HtmlLocator.role("button", { name: "Cancel" }));
          yield* play.expect(dialog).toBeAbsent();
          yield* play.expect(Locator.text("Active")).toExist();

          yield* play.click(HtmlLocator.role("button", { name: "Delete entry" }));
          yield* play.expect(dialog).toExist();
          yield* play.click(HtmlLocator.role("button", { name: "Delete permanently" }));
          yield* play.expect(dialog).toBeAbsent();
          yield* play.expect(Locator.text("Deleted")).toExist();
        }).pipe(Effect.provide(TestHost.layer())),
      ),
    );
  });

  it("blocks dismissal and button actions while busy", async () => {
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const play = yield* HtmlPlay.make(DialogHarness, {});
          const dialog = HtmlLocator.role("alertdialog", { name: "Delete this entry?" });

          play.root.send(Message.ClickedDelete());
          play.root.send(Message.ToggledBusy());
          yield* TestHost.settle;

          yield* play.expect(dialog).toExist();
          yield* play
            .expect(HtmlLocator.role("button", { name: "Cancel" }))
            .toHaveAttribute("aria-disabled", "true");
          yield* play
            .expect(HtmlLocator.role("button", { name: "Delete permanently" }))
            .toHaveAttribute("aria-disabled", "true");

          yield* play.click(HtmlLocator.role("button", { name: "Delete permanently" }));
          yield* play.expectIgnored();
          yield* play.expect(dialog).toExist();
          yield* play.expect(Locator.text("Active")).toExist();
        }).pipe(Effect.provide(TestHost.layer())),
      ),
    );
  });
});

describe("SelectControl", () => {
  const PublicationFilter = Schema.Literals(["all", "published", "draft"]);

  const Message = UiSchema.TaggedEnum({
    RequestedOpenFilter: {},
    RequestedCloseFilter: {},
    PickedFilter: { filter: PublicationFilter },
  });

  const FilterHarness = Html.component({
    name: "FilterHarness",
    model: Schema.Struct({
      open: Schema.Boolean,
      filter: PublicationFilter,
    }),
    message: Message,
  }).make({
    init: () => ({ open: false, filter: "all" as const }),
    update: {
      RequestedOpenFilter: ($) => $.evolve({ open: true }),
      RequestedCloseFilter: ($) => $.evolve({ open: false }),
      PickedFilter: ($, { filter }) => $.evolve({ filter }),
    },
    view: (h, model) =>
      h.div(
        SelectControl(h, {
          label: "Publication state",
          open: model.open,
          value: model.filter,
          options: [
            { value: "all", label: "All entries" },
            { value: "published", label: "Published" },
            { value: "draft", label: "Draft only" },
          ],
          onRequestOpen: Message.RequestedOpenFilter(),
          onRequestClose: Message.RequestedCloseFilter(),
          onPick: (filter) => Message.PickedFilter({ filter }),
        }),
        h.p.children(`Current: ${model.filter}`),
      ),
  });

  it("opens, picks an option, and closes on Escape", async () => {
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const play = yield* HtmlPlay.make(FilterHarness, {});
          const combobox = HtmlLocator.role("combobox", { name: "Publication state" });

          yield* play.expect(combobox).toHaveAttribute("aria-expanded", "false");
          yield* play.keydown(combobox, "ArrowDown");
          yield* play.expect(combobox).toHaveAttribute("aria-expanded", "true");

          yield* play.click(HtmlLocator.role("option", { name: "Published" }));
          yield* play.expect(Locator.text("Current: published")).toExist();
          yield* play.expect(combobox).toHaveAttribute("aria-expanded", "false");

          yield* play.keydown(combobox, "ArrowDown");
          yield* play.expect(combobox).toHaveAttribute("aria-expanded", "true");
          yield* play.keydown(HtmlLocator.role("listbox"), "Escape");
          yield* play.expect(combobox).toHaveAttribute("aria-expanded", "false");
        }).pipe(Effect.provide(TestHost.layer())),
      ),
    );
  });
});

describe("TabsControl and Disclosure", () => {
  const TabValue = Schema.Literals(["write", "preview"]);

  const Message = UiSchema.TaggedEnum({
    SelectedTab: { tab: TabValue },
    ToggledJson: { open: Schema.Boolean },
  });

  const EditorPanelsHarness = Html.component({
    name: "EditorPanelsHarness",
    model: Schema.Struct({
      tab: TabValue,
      jsonOpen: Schema.Boolean,
    }),
    message: Message,
  }).make({
    init: () => ({ tab: "write" as const, jsonOpen: false }),
    update: {
      SelectedTab: ($, { tab }) => $.evolve({ tab }),
      ToggledJson: ($, { open }) => $.evolve({ jsonOpen: open }),
    },
    view: (h, model) =>
      h.div(
        TabsControl(h, {
          value: model.tab,
          ariaLabel: "Markdown view",
          onSelect: (tab) => Message.SelectedTab({ tab }),
          tabs: [
            { value: "write", label: "Write", panel: h.p("Source editor") },
            { value: "preview", label: "Preview", panel: h.p("Rendered prose") },
          ],
        }),
        Disclosure(h, {
          open: model.jsonOpen,
          label: "View JSON",
          onToggle: (open) => Message.ToggledJson({ open }),
          children: h.pre('{"title":"Hello"}'),
        }),
      ),
  });

  it("switches tabs and toggles collapsible disclosure panel", async () => {
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const play = yield* HtmlPlay.make(EditorPanelsHarness, {});
          yield* play.expect(Locator.text("Source editor")).toExist();
          yield* play.expect(Locator.text("Rendered prose")).toBeAbsent();

          yield* play.click(HtmlLocator.role("tab", { name: "Preview" }));
          yield* play
            .expect(HtmlLocator.role("tab", { name: "Preview" }))
            .toHaveAttribute("aria-selected", "true");
          yield* play
            .expect(HtmlLocator.role("tab", { name: "Write" }))
            .toHaveAttribute("aria-selected", "false");
          yield* play.expect(HtmlLocator.role("tabpanel", { name: "Preview" })).toExist();
          yield* play.expect(HtmlLocator.role("tabpanel", { name: "Write" })).toBeAbsent();

          const disclosureButton = HtmlLocator.role("button", { name: "View JSON" });
          yield* play.expect(disclosureButton).toHaveAttribute("aria-expanded", "false");
          yield* play.expect(Locator.text('{"title":"Hello"}')).toBeAbsent();

          yield* play.click(disclosureButton);
          yield* play.expect(disclosureButton).toHaveAttribute("aria-expanded", "true");
          yield* play.expect(Locator.text('{"title":"Hello"}')).toExist();
        }).pipe(Effect.provide(TestHost.layer())),
      ),
    );
  });
});

describe("FileDropzone", () => {
  const Message = UiSchema.TaggedEnum({
    PickedFiles: { names: Schema.Array(Schema.String) },
    RejectedFiles: { reason: Schema.String },
  });

  const UploadHarness = Html.component({
    name: "UploadHarness",
    model: Schema.Struct({
      names: Schema.Array(Schema.String),
      reason: Schema.NullOr(Schema.String),
    }),
    message: Message,
  }).make({
    init: () => ({ names: [], reason: null }),
    update: {
      PickedFiles: ($, { names }) => $.evolve({ names, reason: null }),
      RejectedFiles: ($, { reason }) => $.evolve({ reason }),
    },
    view: (h, model) =>
      h.div(
        FileDropzone(h, {
          accept: ["image/png", "image/jpeg"],
          multiple: false,
          title: "Drop an image here",
          description: "JPEG, PNG, WebP, or GIF up to 10 MiB.",
          buttonLabel: "Choose image",
          onPicked: (files) => Message.PickedFiles({ names: files.map((file) => file.name) }),
          onRejected: (_files, reason) => Message.RejectedFiles({ reason }),
        }),
        h.p.children(
          model.reason !== null ? `Rejected: ${model.reason}` : `Picked: ${model.names.join(",")}`,
        ),
      ),
  });

  it("renders drop zone trigger and classifies accepted vs rejected file drops", async () => {
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const play = yield* HtmlPlay.make(UploadHarness, {});
          yield* play.expect(HtmlLocator.role("button", { name: "Choose image" })).toExist();
          yield* play.expect(Locator.text("Drop an image here")).toExist();

          const validImage = new File(["pixels"], "soup.png", { type: "image/png" });
          const invalidDoc = new File(["hello"], "notes.txt", { type: "text/plain" });

          const dropTarget = Locator.text("Drop an image here");
          yield* play.drop(dropTarget, { files: [validImage] });
          yield* play.expect(Locator.text("Picked: soup.png")).toExist();

          yield* play.drop(dropTarget, { files: [invalidDoc] });
          yield* play.expect(Locator.text("Rejected: invalid-type")).toExist();
        }).pipe(Effect.provide(TestHost.layer())),
      ),
    );
  });
});
