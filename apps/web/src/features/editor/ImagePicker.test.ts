import { UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { HtmlLocator, HtmlPlay } from "@effect/ui/html/testing";
import { Locator, TestHost } from "@effect/ui/testing";
import { ManagedImage } from "@zupka/contracts";
import { MaximumImageBytes } from "@zupka/shared";
import { Deferred, Effect, Layer, Schema } from "effect";
import { describe, it } from "vite-plus/test";
import {
  AdminApiService,
  IMAGE_PAGE_SIZE,
  editorMessages,
} from "../../services/AdminApiService.ts";
import { makeComponentTestLayer, sampleManagedImage } from "../../testing/test-layers.ts";
import { ImagePicker, ImagePickerProps } from "./ImagePicker.ts";

const firstImage = sampleManagedImage({
  id: "00000000-0000-4000-8000-000000000011",
  mediaType: "image/png",
  bytes: 2048,
  width: 640,
  height: 480,
});

const uploadedImage = sampleManagedImage({
  id: "00000000-0000-4000-8000-000000000012",
  mediaType: "image/webp",
  bytes: 4096,
  width: 1200,
  height: 800,
  createdAt: "2026-10-14T12:05:00.000Z",
});

const PickerHarnessMessage = UiSchema.TaggedEnum({
  Cancelled: {},
  Selected: { image: ManagedImage, alt: Schema.String },
});

const ImagePickerHarness = Html.component({
  name: "ImagePickerHarness",
  props: ImagePickerProps,
  model: Schema.Struct({
    outcome: Schema.String,
  }),
  message: PickerHarnessMessage,
}).make({
  init: () => ({ outcome: "none" }),
  update: {
    Cancelled: ($) => $.evolve({ outcome: "cancelled" }),
    Selected: ($, { image, alt }) => $.evolve({ outcome: `selected:${image.id}:${alt}` }),
  },
  view: (h, model) =>
    h.div(
      ImagePicker(h, {
        props: h.props,
        onEmit: {
          Cancelled: () => PickerHarnessMessage.Cancelled(),
          Selected: ({ image, alt }) => PickerHarnessMessage.Selected({ image, alt }),
        },
      }),
      h.p.attr("data-testid", "picker-outcome").children(model.outcome),
    ),
});

const makeLayer = (admin: Layer.Layer<AdminApiService>) => makeComponentTestLayer({ admin });

describe("ImagePicker", () => {
  it("requires alt text or decorative toggle, supports Back to library, and emits Selected", async () => {
    const layer = makeLayer(
      AdminApiService.testLayer({
        listImages: (offset) =>
          Effect.succeed({
            items: [firstImage],
            total: 1,
            limit: IMAGE_PAGE_SIZE,
            offset,
          }),
      }),
    );

    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const play = yield* HtmlPlay.make(ImagePickerHarness, {
            open: true,
            action: "Choose image",
            fieldLabel: "Cover image",
          });

          yield* play.expect(Locator.attr("id", "image-picker-title")).toExist();
          yield* play
            .expect(HtmlLocator.role("button", { name: "Choose image" }))
            .toHaveAttribute("aria-disabled", "true");

          // Select first thumbnail -> moves into review and focuses #picker-alt.
          yield* play.click(HtmlLocator.role("button", { name: "Select image 1 · 640 by 480" }));
          yield* play.expect(Locator.attr("id", "picker-alt")).toBeFocused();
          yield* play
            .expect(HtmlLocator.role("button", { name: "Choose image" }))
            .toHaveAttribute("aria-disabled", "true");

          // Decorative checkbox enables confirmation with empty alt text.
          yield* play.click(HtmlLocator.role("checkbox", { name: "This image is decorative" }));
          yield* play
            .expect(HtmlLocator.role("button", { name: "Choose image" }))
            .toHaveAttribute("aria-disabled", false);

          // Back to library focuses the selected thumbnail.
          yield* play.click(HtmlLocator.role("button", { name: "Back to library" }));
          yield* play
            .expect(HtmlLocator.role("button", { name: "Select image 1 · 640 by 480" }))
            .toBeFocused();

          // Confirm selection -> emits Selected with empty alt for decorative image.
          yield* play.click(HtmlLocator.role("button", { name: "Choose image" }));
          yield* play
            .expect(Locator.attr("data-testid", "picker-outcome"))
            .toHaveText(`selected:${firstImage.id}:`);
        }).pipe(Effect.provide(layer)),
      ),
    );
  });

  it("locks dismissal during active upload and auto-selects uploaded image for review", async () => {
    const uploadGate = Deferred.makeUnsafe<typeof ManagedImage.Type>();
    let items: Array<typeof ManagedImage.Type> = [];

    const layer = makeLayer(
      AdminApiService.testLayer({
        listImages: (offset) =>
          Effect.sync(() => ({
            items,
            total: items.length,
            limit: IMAGE_PAGE_SIZE,
            offset,
          })),
        uploadImage: () =>
          Deferred.await(uploadGate).pipe(
            Effect.tap((image) =>
              Effect.sync(() => {
                items = [image];
              }),
            ),
          ),
      }),
    );

    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const play = yield* HtmlPlay.make(ImagePickerHarness, {
            open: true,
            action: "Insert image",
            fieldLabel: "Body",
          });

          yield* play
            .expect(HtmlLocator.role("heading", { name: "Your image library is empty" }))
            .toExist();

          // Switch to Upload tab.
          yield* play.click(HtmlLocator.role("tab", { name: "Upload" }));

          const dropTarget = Locator.text("Bring a new image into your library");

          // Oversized file is rejected locally.
          const huge = new File(["x"], "huge.png", { type: "image/png" });
          Object.defineProperty(huge, "size", { value: MaximumImageBytes + 1 });
          yield* play.drop(dropTarget, { files: [huge] });
          yield* play
            .expect(HtmlLocator.role("alert"))
            .toHaveText(editorMessages["image-too-large"]);

          // Start valid upload -> locks dismissal while pending.
          const valid = new File([new Uint8Array([1, 2, 3])], "broth.webp", { type: "image/webp" });
          yield* play.drop(dropTarget, { files: [valid] });

          yield* play
            .expect(HtmlLocator.role("button", { name: "Cancel" }))
            .toHaveAttribute("aria-disabled", "true");
          yield* play.click(HtmlLocator.role("button", { name: "Cancel" }));
          yield* play.expect(Locator.attr("data-testid", "picker-outcome")).toHaveText("none");

          // Complete upload -> switches to Library, auto-selects uploaded image, focuses #picker-alt.
          yield* Deferred.succeed(uploadGate, uploadedImage);
          yield* TestHost.settle;

          yield* play.expect(Locator.attr("id", "picker-alt")).toBeFocused();
          yield* play
            .expect(
              Locator.text(
                "Uploaded. Review the image before inserting. Cancelling keeps this upload in your library.",
              ),
            )
            .toExist();

          // Fill alt text and confirm.
          yield* play.type(HtmlLocator.label("Alt text for selected image"), "Warm broth bowl");
          yield* play.click(HtmlLocator.role("button", { name: "Insert image" }));
          yield* play
            .expect(Locator.attr("data-testid", "picker-outcome"))
            .toHaveText(`selected:${uploadedImage.id}:Warm broth bowl`);
        }).pipe(Effect.provide(layer)),
      ),
    );
  });
});
