import { HtmlLocator, HtmlPlay } from "@effect/ui/html/testing";
import { Locator, Story, TestHost } from "@effect/ui/testing";
import { type ManagedImage } from "@zupka/contracts";
import { MaximumImageBytes } from "@zupka/shared";
import { Effect } from "effect";
import { describe, expect, it } from "vite-plus/test";
import { DeleteImageCommand } from "../../queries/image-commands.ts";
import { EditorError, IMAGE_PAGE_SIZE, editorMessages } from "../../services/AdminApiService.ts";
import {
  imagePage,
  makeAdminApiTestLayer,
  makeComponentTestLayer,
  sampleManagedImage,
} from "../../testing/test-layers.ts";
import { ImageLibrary, ImageLibraryMessage } from "./ImageLibrary.ts";

const activeImage = sampleManagedImage({
  id: "00000000-0000-4000-8000-000000000001",
  mediaType: "image/png",
  bytes: 2048,
  width: 640,
  height: 480,
  createdAt: "2026-10-14T12:00:00.000Z",
  state: "active",
});

const deletingImage = sampleManagedImage({
  id: "00000000-0000-4000-8000-000000000002",
  mediaType: "image/webp",
  bytes: 4096,
  width: 800,
  height: 600,
  createdAt: "2026-10-14T12:01:00.000Z",
  state: "deleting",
});

describe("ImageLibrary", () => {
  it("tracks pagination, file rejection, and delete confirmation cleanly in a pure Story", () => {
    Effect.gen(function* () {
      const story = yield* Story.make(ImageLibrary, {});

      story.loaded("images", imagePage([activeImage], 0, IMAGE_PAGE_SIZE + 1));

      story
        .send(ImageLibraryMessage.ClickedNextPage())
        .loaded("images", imagePage([activeImage], IMAGE_PAGE_SIZE, IMAGE_PAGE_SIZE + 1));
      expect(story.model.offset).toBe(IMAGE_PAGE_SIZE);

      story
        .send(ImageLibraryMessage.ClickedPreviousPage())
        .loaded("images", imagePage([activeImage], 0, IMAGE_PAGE_SIZE + 1));
      expect(story.model.offset).toBe(0);

      story.send(ImageLibraryMessage.RejectedFiles({ reason: "file-too-large" }));
      expect(story.model.feedback?.message).toBe(editorMessages["image-too-large"]);

      story.send(ImageLibraryMessage.ClickedDelete({ image: activeImage }));
      expect(story.model.confirmDelete?.id).toBe(activeImage.id);

      story.send(ImageLibraryMessage.CancelledDelete());
      expect(story.model.confirmDelete).toBeNull();

      story
        .send(ImageLibraryMessage.ClickedDelete({ image: activeImage }))
        .send(ImageLibraryMessage.ConfirmedDelete())
        .expectHas(DeleteImageCommand);

      expect(story.model.deletingId).toBe(activeImage.id);

      story.resolve(DeleteImageCommand, { deleted: activeImage.id });
      expect(story.model.deletingId).toBeNull();
      expect(story.model.confirmDelete).toBeNull();
      expect(story.model.feedback?.tone).toBe("success");
    }).pipe(Effect.scoped, Effect.runSync);
  });

  it("validates file type and 10 MiB limit locally before uploading via FileDrop", async () => {
    let uploadCalls = 0;
    let items: Array<typeof ManagedImage.Type> = [];

    const layer = makeComponentTestLayer({
      admin: makeAdminApiTestLayer({
        listImages: (offset) => Effect.sync(() => imagePage(items, offset)),
        uploadImage: () =>
          Effect.sync(() => {
            uploadCalls += 1;
            items = [activeImage];

            return activeImage;
          }),
      }),
    });

    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const play = yield* HtmlPlay.make(ImageLibrary, {});

          yield* play.expect(HtmlLocator.role("heading", { name: "No images yet" })).toExist();
          yield* play
            .expect(
              Locator.text("New images remain private until referenced by a published entry."),
            )
            .toExist();

          // Reject non-image drop locally without calling the server.
          const dropTarget = Locator.text("Drop an image here to upload");
          const invalidFile = new File(["notes"], "notes.txt", { type: "text/plain" });
          yield* play.drop(dropTarget, { files: [invalidFile] });
          yield* play.expect(HtmlLocator.role("alert")).toHaveText(editorMessages["image-invalid"]);
          expect(uploadCalls).toBe(0);

          // Reject > 10 MiB file locally without calling the server.
          const oversized = new File(["tiny"], "huge.png", { type: "image/png" });
          Object.defineProperty(oversized, "size", { value: MaximumImageBytes + 1 });
          yield* play.drop(dropTarget, { files: [oversized] });
          yield* play
            .expect(HtmlLocator.role("alert"))
            .toHaveText(editorMessages["image-too-large"]);
          expect(uploadCalls).toBe(0);

          // Drop a valid PNG -> uploads, refreshes grid, and displays privacy confirmation.
          const validPng = new File([new Uint8Array([1, 2, 3])], "cover.png", {
            type: "image/png",
          });

          yield* play.drop(dropTarget, { files: [validPng] });
          yield* TestHost.settle;

          expect(uploadCalls).toBe(1);
          yield* play
            .expect(
              Locator.inside(
                HtmlLocator.role("status"),
                Locator.text(
                  "Uploaded. This image is private until a published entry references it.",
                ),
              ),
            )
            .toExist();
          yield* play.expect(Locator.attr("src", activeImage.url)).toExist();
          yield* play.expect(Locator.text(activeImage.id)).toExist();
        }).pipe(Effect.provide(layer)),
      ),
    );
  });

  it("confirms deletion via ConfirmDialog, surfaces actionable image-in-use feedback, and supports Retry deletion", async () => {
    let deleteAttempts = 0;
    let blockWithInUse = true;
    let items: Array<typeof ManagedImage.Type> = [activeImage, deletingImage];

    const layer = makeComponentTestLayer({
      admin: makeAdminApiTestLayer({
        listImages: (offset) => Effect.sync(() => imagePage(items, offset)),
        deleteImage: (imageId) =>
          Effect.suspend(() => {
            deleteAttempts += 1;

            if (imageId === activeImage.id && blockWithInUse) {
              return Effect.fail(new EditorError({ reason: "image-in-use" }));
            }

            items = items.filter((item) => item.id !== imageId);

            return Effect.succeed({ deleted: imageId });
          }),
      }),
    });

    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const play = yield* HtmlPlay.make(ImageLibrary, {});

          yield* play.expect(HtmlLocator.role("button", { name: "Delete image" })).toExist();
          yield* play.expect(HtmlLocator.role("button", { name: "Retry deletion" })).toExist();
          yield* play.expect(Locator.text("Deletion pending")).toExist();

          // Open ConfirmDialog and cancel -> no delete request.
          yield* play.click(HtmlLocator.role("button", { name: "Delete image" }));

          const dialog = HtmlLocator.role("alertdialog", {
            name: "Permanently delete this image?",
          });

          yield* play.expect(dialog).toExist();
          yield* play.click(HtmlLocator.role("button", { name: "Cancel" }));
          yield* play.expect(dialog).toBeAbsent();
          expect(deleteAttempts).toBe(0);

          // Confirm delete while referenced -> displays actionable image-in-use alert.
          yield* play.click(HtmlLocator.role("button", { name: "Delete image" }));
          yield* play.click(HtmlLocator.role("button", { name: "Delete permanently" }));
          yield* TestHost.settle;

          expect(deleteAttempts).toBe(1);
          yield* play.expect(dialog).toBeAbsent();
          yield* play.expect(HtmlLocator.role("alert")).toHaveText(editorMessages["image-in-use"]);

          // Retry deletion on deleting tombstone succeeds and removes the tombstone.
          yield* play.click(HtmlLocator.role("button", { name: "Retry deletion" }));

          const retryDialog = HtmlLocator.role("alertdialog", {
            name: "Retry permanent deletion?",
          });

          yield* play.expect(retryDialog).toExist();
          yield* play.click(
            Locator.inside(retryDialog, HtmlLocator.role("button", { name: "Retry deletion" })),
          );
          yield* TestHost.settle;

          expect(deleteAttempts).toBe(2);
          yield* play.expect(retryDialog).toBeAbsent();
          yield* play
            .expect(
              Locator.inside(
                HtmlLocator.role("status"),
                Locator.text("Image permanently deleted."),
              ),
            )
            .toExist();
          yield* play.expect(Locator.text("Deletion pending")).toBeAbsent();

          // Deleting active image once references are removed succeeds.
          blockWithInUse = false;
          yield* play.click(HtmlLocator.role("button", { name: "Delete image" }));
          yield* play.click(HtmlLocator.role("button", { name: "Delete permanently" }));
          yield* TestHost.settle;

          expect(deleteAttempts).toBe(3);
          yield* play.expect(HtmlLocator.role("heading", { name: "No images yet" })).toExist();
        }).pipe(Effect.provide(layer)),
      ),
    );
  });

  it("paginates images and retries failed library reads", async () => {
    const offsets: Array<number> = [];
    let failRead = true;

    const layer = makeComponentTestLayer({
      admin: makeAdminApiTestLayer({
        listImages: (offset) =>
          Effect.suspend(() => {
            if (failRead) {
              return Effect.fail(new EditorError({ reason: "unavailable" }));
            }

            offsets.push(offset);

            return Effect.succeed(imagePage([activeImage], offset, IMAGE_PAGE_SIZE + 1));
          }),
      }),
    });

    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const play = yield* HtmlPlay.make(ImageLibrary, {});

          yield* play
            .expect(HtmlLocator.role("alert"))
            .toHaveText(/Unable to load the image library\./);

          failRead = false;
          yield* play.click(HtmlLocator.role("button", { name: "Try again" }));
          yield* TestHost.settle;

          yield* play.expect(Locator.text("1–1 of 21 images")).toExist();
          yield* play
            .expect(HtmlLocator.role("button", { name: "Previous images" }))
            .toHaveAttribute("aria-disabled", "true");

          yield* play.click(HtmlLocator.role("button", { name: "Next images" }));
          yield* TestHost.settle;

          yield* play.expect(Locator.text("21–21 of 21 images")).toExist();
          yield* play
            .expect(HtmlLocator.role("button", { name: "Next images" }))
            .toHaveAttribute("aria-disabled", "true");
          expect(offsets).toEqual([0, IMAGE_PAGE_SIZE]);

          yield* play.click(HtmlLocator.role("button", { name: "Previous images" }));
          yield* TestHost.settle;
          expect(offsets).toEqual([0, IMAGE_PAGE_SIZE, 0]);
        }).pipe(Effect.provide(layer)),
      ),
    );
  });
});
