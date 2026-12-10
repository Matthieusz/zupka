import * as stylex from "@stylexjs/stylex";
import { Command, Head, Router, UiSchema } from "@effect/ui";
import { Html, HtmlCommand, HtmlSubscription } from "@effect/ui/html";
import { AdminEntry, ManagedImage } from "@zupka/contracts";
import {
  ContentTypeDefinition,
  managedImageUrl,
  suggestSlug,
  type FieldDefinition,
} from "@zupka/shared";
import { Match, Option, Schema } from "effect";
import { sx } from "../../design/sx.ts";
import {
  colors,
  controls,
  fonts,
  fontSizes,
  lineHeights,
  measure,
  radii,
  space,
} from "../../design/tokens.stylex.ts";
import {
  FieldInputSchema,
  fieldInputs,
  parseControls,
  type FieldInput,
} from "../../lib/editor-model.ts";
import {
  EntryWriteRequest,
  LoadLatestEntryCommand,
  WriteEntryCommand,
} from "../../queries/entry-commands.ts";
import { EditorErrorReason, editorMessages } from "../../services/AdminApiService.ts";
import {
  ReadTextSelection,
  TextSelection,
  watchBeforeUnloadGuard,
} from "../../services/BrowserService.ts";
import {
  ArrowLeftIcon,
  ArrowUpRightIcon,
  Button,
  CloseIcon,
  ConfirmDialog,
  EyeOffIcon,
  FileTextIcon,
  GlobeIcon,
  LayersIcon,
  RefreshCwIcon,
  SaveIcon,
  StatusBadge,
  TrashIcon,
  type ConfirmTone,
  type StatusBadgeOptions,
  type StatusTone,
} from "../../ui/index.ts";
import { Sidebar } from "../navigation/Sidebar.ts";
import { ThemePreference } from "../theme/theme.ts";
import { EntrySnapshot } from "./EntrySnapshot.ts";
import {
  FieldAddButtonRef,
  FieldButtonRef,
  FieldEditor,
  FieldInputRef,
  FieldMarkdownImageTriggerRef,
  FieldMarkdownRef,
  FieldTextRef,
} from "./FieldEditor.ts";
import { ImagePicker } from "./ImagePicker.ts";

const NARROW_VIEWPORT = "@media (max-width: 47.999rem)" as const;

const WIDE_VIEWPORT = "@media (min-width: 48rem)" as const;

const NARROW_EDITOR = "@container (max-width: 49.999rem)" as const;

const WIDE_EDITOR = "@container (min-width: 50rem)" as const;

const COMPACT_HEADER = "@container (max-width: 31.999rem)" as const;

const EditorMainRef = Html.ref("EntryEditorMain", "main");

const EditorHeadingRef = Html.ref("EntryEditorHeading", "h1");

const EditorFeedbackRef = Html.ref("EntryEditorFeedback", "p");

const VersionsHeadingRef = Html.ref("EntryEditorVersionsHeading", "h2");

const VersionsToggleRef = Html.ref("EntryEditorVersionsToggle", "button");

const EditorWriteAction = Schema.Literals(["save", "publish", "unpublish", "delete"]);

const MarkdownCompactPaneSchema = Schema.Literals(["write", "preview"]);

const EditorFeedback = Schema.Struct({
  tone: Schema.Literals(["alert", "status"]),
  message: Schema.String,
});

const PendingConfirm = UiSchema.TaggedEnum({
  DiscardOnBack: {},
  DiscardOnNavigate: { attempt: Router.Attempt },
  DiscardOnSignOut: {},
  ReplaceWithLatest: {},
  DeleteEntry: {},
});

const serializeDraftState = (
  title: string,
  slug: string,
  inputs: Readonly<Record<string, FieldInput>>,
): string => JSON.stringify({ title, slug, inputs });

const isDirtyModel = (model: {
  readonly title: string;
  readonly slug: string;
  readonly inputs: Readonly<Record<string, FieldInput>>;
  readonly baseline: string;
}): boolean => serializeDraftState(model.title, model.slug, model.inputs) !== model.baseline;

const computeChangedFields = (
  type: ContentTypeDefinition,
  saved: typeof AdminEntry.Type | null,
): ReadonlyArray<string> => {
  if (saved === null || saved.published === null) {
    return [];
  }

  const publishedContent = saved.published.content;
  const changed: Array<string> = [];

  if (saved.draft.title !== publishedContent.title) {
    changed.push("title");
  }

  if (saved.draft.slug !== publishedContent.slug) {
    changed.push("slug");
  }

  for (const field of type.fields) {
    if (
      JSON.stringify(saved.draft.fields[field.id]) !==
      JSON.stringify(publishedContent.fields[field.id])
    ) {
      changed.push(field.id);
    }
  }

  return changed;
};

const formatUtcTimestamp = (iso: string): string =>
  new Date(iso).toLocaleString("en", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  });

const statusSummaryFor = (
  saved: typeof AdminEntry.Type | null,
  dirty: boolean,
): StatusBadgeOptions => {
  const baseLabel =
    saved === null
      ? "Not saved"
      : saved.state === "published-with-draft-changes"
        ? "Published with draft changes"
        : saved.state === "published"
          ? "Published"
          : "Unpublished";

  const tone: StatusTone = dirty
    ? "changed"
    : saved === null
      ? "draft"
      : saved.state === "published"
        ? "published"
        : saved.state === "published-with-draft-changes"
          ? "changed"
          : "draft";

  return {
    tone,
    label: dirty ? `${baseLabel} · Unsaved changes` : baseLabel,
  };
};

const focusCommandForFieldControl = (field: FieldDefinition) => {
  switch (field.kind) {
    case "markdown":
      return HtmlCommand.focus(FieldMarkdownRef.at(field.id), () =>
        EntryEditorMessage.CompletedFocus(),
      );
    case "text":
      return HtmlCommand.focus(FieldTextRef.at(field.id), () =>
        EntryEditorMessage.CompletedFocus(),
      );
    case "number":
    case "datetime":
    case "url":
      return HtmlCommand.focus(FieldInputRef.at(field.id), () =>
        EntryEditorMessage.CompletedFocus(),
      );
    case "boolean":
    case "select":
    case "image":
    case "text-list":
      return HtmlCommand.focus(FieldButtonRef.at(field.id), () =>
        EntryEditorMessage.CompletedFocus(),
      );
  }
};

const updateInputRecord = (
  inputs: Readonly<Record<string, FieldInput>>,
  fieldId: string,
  updater: (current: FieldInput) => FieldInput,
) => {
  const current = inputs[fieldId];

  if (current === undefined) {
    return { ...inputs };
  }

  return {
    ...inputs,
    [fieldId]: updater(current),
  };
};

const resolveShortcutMarkdownField = (
  type: ContentTypeDefinition,
  lastFocusedMarkdownFieldId: string | null,
): FieldDefinition | undefined => {
  if (lastFocusedMarkdownFieldId !== null) {
    const focused = type.fields.find(
      (field) => field.id === lastFocusedMarkdownFieldId && field.kind === "markdown",
    );

    if (focused !== undefined) {
      return focused;
    }
  }

  return type.fields.find((field) => field.kind === "markdown");
};

const styles = stylex.create({
  shell: {
    display: "grid",
    gridTemplateColumns: {
      default: `${measure.sidebar} minmax(0, 1fr)`,
      [NARROW_VIEWPORT]: "minmax(0, 1fr)",
    },
    minBlockSize: "100svh",
    backgroundColor: colors.bg,
    color: colors.fg,
  },
  editor: {
    minInlineSize: 0,
    containerType: "inline-size",
    display: {
      default: "block",
      [WIDE_VIEWPORT]: "flex",
    },
    flexDirection: {
      default: null,
      [WIDE_VIEWPORT]: "column",
    },
    blockSize: {
      default: "auto",
      [WIDE_VIEWPORT]: "100dvh",
    },
    ":focus-visible": {
      outline: "none",
    },
  },
  header: {
    position: "sticky",
    insetBlockStart: 0,
    zIndex: 2,
    flexShrink: 0,
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space["3"],
    paddingBlock: space["3"],
    paddingInline: "clamp(1rem, 3vw, 2rem)",
    borderBlockEndWidth: "1px",
    borderBlockEndStyle: "solid",
    borderBlockEndColor: colors.rule,
    backgroundColor: colors.bg,
  },
  navState: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: space["3"],
    minInlineSize: 0,
  },
  workingStatus: {
    margin: 0,
    fontFamily: fonts.ui,
    fontSize: fontSizes.xs,
    color: colors.fgMuted,
  },
  headerActions: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: space["3"],
    inlineSize: {
      default: "auto",
      [COMPACT_HEADER]: "100%",
    },
  },
  changeCount: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    minInlineSize: "1.25rem",
    paddingInline: "0.35rem",
    borderRadius: radii.pill,
    backgroundColor: colors.changedSubtle,
    color: colors.changed,
    fontFamily: fonts.ui,
    fontSize: "0.6875rem",
    fontWeight: 600,
    fontVariantNumeric: "tabular-nums",
  },
  feedbackBar: {
    margin: 0,
    flexShrink: 0,
    paddingBlock: space["3"],
    paddingInline: "clamp(1rem, 3vw, 2.5rem)",
    borderBlockEndWidth: "1px",
    borderBlockEndStyle: "solid",
    borderBlockEndColor: colors.rule,
    fontFamily: fonts.ui,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.normal,
    ":focus-visible": {
      outline: `2px solid ${colors.focusRing}`,
      outlineOffset: "-2px",
    },
  },
  feedbackAlert: {
    backgroundColor: colors.dangerSubtle,
    color: colors.danger,
  },
  feedbackStatus: {
    backgroundColor: colors.bgSubtle,
    color: colors.fg,
  },
  form: {
    flexGrow: {
      default: 0,
      [WIDE_VIEWPORT]: 1,
    },
    minBlockSize: 0,
    overflowY: {
      default: "visible",
      [WIDE_VIEWPORT]: "auto",
    },
    overscrollBehavior: "contain",
  },
  hidden: {
    display: "none",
  },
  controlsGrid: {
    display: "grid",
    gridTemplateColumns: {
      default: "minmax(0, 1fr) minmax(18rem, 23rem)",
      [NARROW_EDITOR]: "minmax(0, 1fr)",
    },
    blockSize: {
      default: "auto",
      [WIDE_EDITOR]: "100%",
    },
    minBlockSize: 0,
    borderWidth: 0,
    margin: 0,
    padding: 0,
  },
  canvas: {
    display: "flex",
    flexDirection: "column",
    gap: space["5"],
    inlineSize: "100%",
    maxInlineSize: "48rem",
    marginInline: "auto",
    paddingBlock: space["8"],
    paddingInline: "clamp(1.25rem, 4vw, 3rem)",
    minBlockSize: {
      default: 0,
      [NARROW_EDITOR]: "60svh",
    },
    overflowY: {
      default: "visible",
      [WIDE_EDITOR]: "auto",
    },
    overscrollBehavior: "contain",
  },
  canvasWideSplit: {
    maxInlineSize: "none",
    paddingInline: "clamp(1.25rem, 3vw, 2.5rem)",
  },
  titleWrap: {
    display: "grid",
    gap: space["2"],
  },
  titleTextarea: {
    inlineSize: "100%",
    minBlockSize: "3.25rem",
    paddingBlock: space["1"],
    paddingInline: 0,
    borderWidth: 0,
    borderBlockEndWidth: "1px",
    borderBlockEndStyle: "solid",
    borderBlockEndColor: colors.rule,
    backgroundColor: "transparent",
    color: colors.fg,
    fontFamily: fonts.editorial,
    fontSize: "clamp(1.75rem, 3vw, 2.35rem)",
    fontWeight: 500,
    lineHeight: lineHeights.tight,
    letterSpacing: "-0.02em",
    resize: "vertical",
    ":focus-visible": {
      outline: `2px solid ${colors.focusRing}`,
      outlineOffset: "4px",
      borderRadius: radii.sm,
      borderBlockEndColor: colors.accent,
    },
  },
  titleTextareaInvalid: {
    borderBlockEndColor: colors.danger,
  },
  saveNote: {
    marginBlockStart: "auto",
    marginBlockEnd: 0,
    paddingBlockStart: space["4"],
    fontFamily: fonts.ui,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.normal,
    color: colors.fgSubtle,
  },
  inspector: {
    display: "grid",
    alignContent: "start",
    gap: space["5"],
    paddingBlock: space["6"],
    paddingInline: space["5"],
    backgroundColor: colors.bgSubtle,
    borderInlineStartWidth: {
      default: "1px",
      [NARROW_EDITOR]: 0,
    },
    borderInlineStartStyle: "solid",
    borderInlineStartColor: colors.rule,
    borderBlockStartWidth: {
      default: 0,
      [NARROW_EDITOR]: "1px",
    },
    borderBlockStartStyle: "solid",
    borderBlockStartColor: colors.rule,
    minBlockSize: 0,
    overflowY: {
      default: "visible",
      [WIDE_EDITOR]: "auto",
    },
    overscrollBehavior: "contain",
  },
  inspectorHeading: {
    margin: 0,
    fontFamily: fonts.editorial,
    fontSize: fontSizes.lg,
    fontWeight: 500,
    lineHeight: lineHeights.snug,
    color: colors.fg,
  },
  slugField: {
    display: "grid",
    gap: space["2"],
  },
  slugLabel: {
    display: "grid",
    gap: space["2"],
    fontFamily: fonts.ui,
    fontSize: fontSizes.sm,
    fontWeight: 500,
    color: colors.fg,
  },
  slugInput: {
    inlineSize: "100%",
    minBlockSize: controls.heightMd,
    paddingBlock: space["2"],
    paddingInline: space["3"],
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: colors.ruleStrong,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    color: colors.fg,
    fontFamily: fonts.mono,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.normal,
    ":focus-visible": {
      outline: `2px solid ${colors.focusRing}`,
      outlineOffset: "2px",
      borderColor: colors.accent,
    },
  },
  slugInputLocked: {
    backgroundColor: colors.bg,
    color: colors.fgMuted,
  },
  slugInputInvalid: {
    borderColor: colors.danger,
  },
  helpText: {
    margin: 0,
    fontFamily: fonts.ui,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.normal,
    color: colors.fgMuted,
  },
  errorText: {
    margin: 0,
    fontFamily: fonts.ui,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.snug,
    color: colors.danger,
  },
  management: {
    display: "grid",
    gap: space["3"],
    paddingBlockStart: space["5"],
    borderBlockStartWidth: "1px",
    borderBlockStartStyle: "solid",
    borderBlockStartColor: colors.rule,
  },
  managementHeading: {
    margin: 0,
    fontFamily: fonts.ui,
    fontSize: fontSizes.xs,
    fontWeight: 600,
    letterSpacing: "0.04em",
    textTransform: "uppercase",
    color: colors.fgSubtle,
  },
  versionsPanel: {
    flexGrow: {
      default: 0,
      [WIDE_VIEWPORT]: 1,
    },
    minBlockSize: 0,
    overflowY: {
      default: "visible",
      [WIDE_VIEWPORT]: "auto",
    },
    overscrollBehavior: "contain",
    display: "grid",
    alignContent: "start",
    gap: space["6"],
    paddingBlock: space["8"],
    paddingInline: "clamp(1.25rem, 3.5vw, 2.5rem)",
  },
  versionsHeader: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: space["4"],
  },
  versionsTitleGroup: {
    display: "grid",
    gap: space["2"],
    flexGrow: 1,
    minInlineSize: "16rem",
  },
  versionsHeading: {
    margin: 0,
    fontFamily: fonts.editorial,
    fontSize: fontSizes.xl,
    fontWeight: 500,
    lineHeight: lineHeights.tight,
    color: colors.fg,
    ":focus-visible": {
      outline: `2px solid ${colors.focusRing}`,
      outlineOffset: "3px",
      borderRadius: radii.sm,
    },
  },
  comparisonState: {
    margin: 0,
    paddingBlock: space["3"],
    paddingInline: space["4"],
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: colors.rule,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    fontFamily: fonts.ui,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.normal,
    color: colors.fg,
  },
  comparisonChanged: {
    color: colors.changed,
    borderColor: colors.changed,
    backgroundColor: colors.changedSubtle,
  },
  comparisonDirtyNote: {
    display: "block",
    marginBlockStart: space["1"],
    color: colors.fgMuted,
    fontSize: fontSizes.xs,
  },
  versionColumns: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 23rem), 1fr))",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: colors.rule,
    borderRadius: radii.lg,
    overflow: "hidden",
    backgroundColor: colors.surface,
  },
  versionColumn: {
    padding: "clamp(1.25rem, 2.5vw, 2rem)",
    minInlineSize: 0,
  },
  publishedColumn: {
    backgroundColor: colors.bgSubtle,
    borderInlineStartWidth: "1px",
    borderInlineStartStyle: "solid",
    borderInlineStartColor: colors.rule,
    borderBlockStartWidth: "1px",
    borderBlockStartStyle: "solid",
    borderBlockStartColor: colors.rule,
  },
  versionHeader: {
    display: "grid",
    gap: space["2"],
    marginBlockEnd: space["6"],
    paddingBlockEnd: space["4"],
    borderBlockEndWidth: "1px",
    borderBlockEndStyle: "solid",
    borderBlockEndColor: colors.rule,
  },
  versionNameRow: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: space["2"],
  },
  versionNameTitle: {
    margin: 0,
    fontFamily: fonts.ui,
    fontSize: fontSizes.base,
    fontWeight: 600,
    color: colors.fg,
  },
  versionTag: {
    marginInlineStart: "auto",
    fontFamily: fonts.ui,
    fontSize: fontSizes.xs,
    fontWeight: 500,
    color: colors.fgMuted,
  },
  versionTagPublic: {
    color: colors.success,
  },
  versionTimestamp: {
    margin: 0,
    fontFamily: fonts.ui,
    fontSize: fontSizes.xs,
    color: colors.fgMuted,
    fontVariantNumeric: "tabular-nums",
  },
  unpublishedNote: {
    display: "grid",
    justifyItems: "start",
    gap: space["3"],
    paddingBlock: space["4"],
    color: colors.fgMuted,
  },
  unpublishedHeading: {
    margin: 0,
    fontFamily: fonts.editorial,
    fontSize: fontSizes.lg,
    fontWeight: 500,
    color: colors.fg,
  },
  versionRecovery: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space["4"],
    paddingBlockStart: space["6"],
    borderBlockStartWidth: "1px",
    borderBlockStartStyle: "solid",
    borderBlockStartColor: colors.rule,
  },
  recoveryText: {
    display: "grid",
    gap: space["1"],
    flexGrow: 1,
    minInlineSize: "16rem",
  },
  recoveryHeading: {
    margin: 0,
    fontFamily: fonts.ui,
    fontSize: fontSizes.base,
    fontWeight: 600,
    color: colors.fg,
  },
  latestVersion: {
    display: "grid",
    gap: space["5"],
    padding: space["6"],
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: colors.ruleStrong,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
  },
  latestHeading: {
    margin: 0,
    fontFamily: fonts.editorial,
    fontSize: fontSizes.lg,
    fontWeight: 500,
    color: colors.fg,
  },
  latestAction: {
    justifySelf: "start",
  },
});

export const EntryEditorProps = Schema.Struct({
  type: ContentTypeDefinition,
  entry: Schema.NullOr(AdminEntry),
  themePreference: ThemePreference,
  signingOut: Schema.Boolean,
  logoutFailed: Schema.Boolean,
});

export const EntryEditorModel = Schema.Struct({
  saved: Schema.NullOr(AdminEntry),
  title: Schema.String,
  slug: Schema.String,
  slugEdited: Schema.Boolean,
  inputs: Schema.Record(Schema.String, FieldInputSchema),
  baseline: Schema.String,
  errors: Schema.Record(Schema.String, Schema.String),
  feedback: Schema.NullOr(EditorFeedback),
  announcement: Schema.String,
  conflict: Schema.Boolean,
  latest: Schema.NullOr(AdminEntry),
  versionsOpen: Schema.Boolean,
  pendingAction: Schema.NullOr(EditorWriteAction),
  loadingLatest: Schema.Boolean,
  pickerFieldId: Schema.NullOr(Schema.String),
  pickerSession: Schema.Int,
  insertionPoint: Schema.Int,
  lastFocusedMarkdownFieldId: Schema.NullOr(Schema.String),
  previewByField: Schema.Record(Schema.String, Schema.Boolean),
  compactPaneByField: Schema.Record(Schema.String, MarkdownCompactPaneSchema),
  openSelectFieldId: Schema.NullOr(Schema.String),
  confirm: Schema.NullOr(PendingConfirm),
  allowingNavigation: Schema.Boolean,
});

export const EntryEditorMessage = UiSchema.TaggedEnum({
  ClickedSkipToContent: {},
  CompletedFocus: {},
  SelectedTheme: { preference: ThemePreference },
  RequestedSignOut: {},
  ClickedBack: {},
  AttemptedNavigation: { attempt: Router.Attempt },
  CompletedNavigationRetry: {},
  UpdatedTitle: { value: Schema.String },
  BlurredTitle: {},
  UpdatedSlug: { value: Schema.String },
  EnabledField: { fieldId: Schema.String },
  OmittedField: { fieldId: Schema.String },
  UpdatedFieldText: { fieldId: Schema.String, value: Schema.String },
  UpdatedMarkdown: { fieldId: Schema.String, value: Schema.String },
  FocusedMarkdownField: { fieldId: Schema.String },
  UpdatedFieldAlt: { fieldId: Schema.String, value: Schema.String },
  AddedListItem: { fieldId: Schema.String },
  UpdatedListItem: { fieldId: Schema.String, index: Schema.Int, value: Schema.String },
  RemovedListItem: { fieldId: Schema.String, index: Schema.Int },
  ToggledPreview: { fieldId: Schema.String },
  SelectedCompactPane: { fieldId: Schema.String, pane: MarkdownCompactPaneSchema },
  ChangedSelectOpen: { fieldId: Schema.String, open: Schema.Boolean },
  PickedSelectValue: { fieldId: Schema.String, value: Schema.String },
  RequestedImagePicker: { fieldId: Schema.String },
  ResolvedImageSelectionStart: {
    fieldId: Schema.String,
    selection: Schema.Option(TextSelection),
  },
  CancelledImagePicker: {},
  PickedImage: { image: ManagedImage, alt: Schema.String },
  ToggledVersions: { open: Schema.Boolean },
  SubmittedSave: {},
  ClickedPublish: {},
  ClickedUnpublish: {},
  ClickedDelete: {},
  SucceededWrite: {
    action: EditorWriteAction,
    entry: Schema.NullOr(AdminEntry),
  },
  FailedWrite: {
    action: EditorWriteAction,
    reason: EditorErrorReason,
  },
  ClickedLoadLatest: {},
  SucceededLoadLatest: { entry: AdminEntry },
  FailedLoadLatest: { reason: EditorErrorReason },
  ClickedReplaceWithLatest: {},
  ConfirmedDialog: {},
  CancelledDialog: {},
  ShortcutSave: {},
  ShortcutPublish: {},
  ShortcutPreview: {},
  ShortcutInsertImage: {},
});

export const EntryEditorEvents = UiSchema.TaggedEnum({
  Closed: {},
  SelectedTheme: { preference: ThemePreference },
  RequestedSignOut: {},
});

const runWriteAction = (
  model: typeof EntryEditorModel.Type,
  type: ContentTypeDefinition,
  action: typeof EditorWriteAction.Type,
  autoSuggestSlug: boolean,
) => {
  const nextSlug =
    autoSuggestSlug &&
    model.saved === null &&
    !model.slugEdited &&
    model.slug === "" &&
    model.title.trim().length > 0
      ? suggestSlug(model.title)
      : model.slug;

  const parsed = parseControls(
    type,
    model.title,
    nextSlug,
    model.inputs,
    action === "publish" ? "publish" : "draft",
  );

  if (parsed.content === null) {
    return {
      ok: false as const,
      nextSlug,
      errors: parsed.errors,
    };
  }

  const existing = model.saved;

  const request: EntryWriteRequest =
    existing === null
      ? EntryWriteRequest.Create({ typeId: type.id, content: parsed.content })
      : Match.value(action).pipe(
          Match.when("save", () =>
            EntryWriteRequest.Save({ entry: existing, content: parsed.content }),
          ),
          Match.when("publish", () => EntryWriteRequest.Publish({ entry: existing })),
          Match.when("unpublish", () => EntryWriteRequest.Unpublish({ entry: existing })),
          Match.when("delete", () => EntryWriteRequest.Delete({ entry: existing })),
          Match.exhaustive,
        );

  return {
    ok: true as const,
    nextSlug,
    command: WriteEntryCommand.make({ request }).pipe(
      Command.match({
        onSuccess: (entry) => EntryEditorMessage.SucceededWrite({ action, entry }),
        onFailure: (error) => EntryEditorMessage.FailedWrite({ action, reason: error.reason }),
      }),
    ),
  };
};

interface ConfirmCopy {
  readonly title: string;
  readonly description: string;
  readonly confirmLabel: string;
  readonly confirmTone: ConfirmTone;
}

const confirmCopyFor = (
  confirm: typeof PendingConfirm.Type | null,
  deleting: boolean,
): ConfirmCopy => {
  if (confirm === null) {
    return {
      title: "",
      description: "",
      confirmLabel: "Confirm",
      confirmTone: "danger",
    };
  }

  return PendingConfirm.match(confirm, {
    DiscardOnBack: () => ({
      title: "Discard unsaved changes?",
      description: "Your unsaved edits will be lost if you return to the entry list.",
      confirmLabel: "Discard changes",
      confirmTone: "danger" as const,
    }),
    DiscardOnNavigate: () => ({
      title: "Discard unsaved changes?",
      description: "Your unsaved edits will be lost if you leave this editor.",
      confirmLabel: "Discard and leave",
      confirmTone: "danger" as const,
    }),
    DiscardOnSignOut: () => ({
      title: "Sign out with unsaved changes?",
      description:
        "Your unsaved input will remain in this tab until you close or discard the editor.",
      confirmLabel: "Sign out",
      confirmTone: "primary" as const,
    }),
    ReplaceWithLatest: () => ({
      title: "Replace editor with latest saved version?",
      description: "Your local input will be discarded. There is no automatic merge.",
      confirmLabel: "Replace with latest",
      confirmTone: "danger" as const,
    }),
    DeleteEntry: () => ({
      title: "Permanently delete this entry?",
      description: "This cannot be undone. Only unpublished entries can be deleted.",
      confirmLabel: deleting ? "Deleting…" : "Delete permanently",
      confirmTone: "danger" as const,
    }),
  });
};

/**
 * Writing-first entry editor mounted under `App`'s `h.keepAlive` boundary.
 *
 * Provides a sticky status/action header, editorial serif title + Markdown writing canvas,
 * `Entry settings` inspector for slug and schema-configured fields, caret-preserving managed
 * image insertion, non-modal `Versions` comparison + `Load latest saved version` conflict
 * recovery, keyboard shortcuts (`Ctrl/Cmd+S`, `Ctrl/Cmd+Enter`, `Ctrl/Cmd+Shift+P`,
 * `Ctrl/Cmd+Shift+I`), and declarative `ConfirmDialog` flows replacing every `window.confirm()`.
 */
export const EntryEditor = Html.component({
  name: "EntryEditor",
  props: EntryEditorProps,
  model: EntryEditorModel,
  message: EntryEditorMessage,
  events: EntryEditorEvents,
  restore: false,
}).make({
  init: ($) => {
    const saved = $.props.entry;
    const title = saved?.draft.title ?? "";
    const slug = saved?.draft.slug ?? "";
    const inputs = fieldInputs($.props.type, saved);

    return $.set({
      saved,
      title,
      slug,
      slugEdited: false,
      inputs,
      baseline: serializeDraftState(title, slug, inputs),
      errors: {},
      feedback: null,
      announcement: "",
      conflict: false,
      latest: null,
      versionsOpen: false,
      pendingAction: null,
      loadingLatest: false,
      pickerFieldId: null,
      pickerSession: 0,
      insertionPoint: 0,
      lastFocusedMarkdownFieldId: null,
      previewByField: {},
      compactPaneByField: {},
      openSelectFieldId: null,
      confirm: null,
      allowingNavigation: false,
    }).run(HtmlCommand.focus(EditorHeadingRef, () => EntryEditorMessage.CompletedFocus()));
  },
  head: ({ model, props }) => [
    Head.title(`${model.saved === null ? "New" : "Edit"} ${props.type.label} · Zupka`),
  ],
  subscriptions: ({ model }) => {
    const dirty = isDirtyModel(model);
    const busy = model.pendingAction !== null || model.loadingLatest;
    const blockLeave = (dirty || busy) && !model.allowingNavigation;
    const modalOpen = model.pickerFieldId !== null || model.confirm !== null;

    return [
      blockLeave &&
        Router.blocked("entry-editor", (attempt) =>
          EntryEditorMessage.AttemptedNavigation({ attempt }),
        ),
      blockLeave && watchBeforeUnloadGuard<typeof EntryEditorMessage.Type>(),
      !modalOpen &&
        HtmlSubscription.shortcuts([
          {
            key: "s",
            mod: true,
            shift: false,
            whileTyping: true,
            message: EntryEditorMessage.ShortcutSave(),
          },
          {
            key: "S",
            mod: true,
            shift: false,
            whileTyping: true,
            message: EntryEditorMessage.ShortcutSave(),
          },
          {
            key: "Enter",
            mod: true,
            shift: false,
            whileTyping: true,
            message: EntryEditorMessage.ShortcutPublish(),
          },
          {
            key: "p",
            mod: true,
            shift: true,
            whileTyping: true,
            message: EntryEditorMessage.ShortcutPreview(),
          },
          {
            key: "P",
            mod: true,
            shift: true,
            whileTyping: true,
            message: EntryEditorMessage.ShortcutPreview(),
          },
          {
            key: "i",
            mod: true,
            shift: true,
            whileTyping: true,
            message: EntryEditorMessage.ShortcutInsertImage(),
          },
          {
            key: "I",
            mod: true,
            shift: true,
            whileTyping: true,
            message: EntryEditorMessage.ShortcutInsertImage(),
          },
        ]),
    ];
  },
  update: {
    ClickedSkipToContent: ($) =>
      $.run(HtmlCommand.focus(EditorMainRef, () => EntryEditorMessage.CompletedFocus())),
    CompletedFocus: ($) => $.model,
    SelectedTheme: ($, { preference }) => $.emit(EntryEditorEvents.SelectedTheme({ preference })),
    RequestedSignOut: ($) => {
      if ($.model.pendingAction !== null || $.model.loadingLatest) return $.model;

      if (isDirtyModel($.model)) {
        return $.evolve({ confirm: PendingConfirm.DiscardOnSignOut() });
      }

      return $.emit(EntryEditorEvents.RequestedSignOut());
    },
    ClickedBack: ($) => {
      if ($.model.pendingAction !== null || $.model.loadingLatest) return $.model;

      if (isDirtyModel($.model)) {
        return $.evolve({ confirm: PendingConfirm.DiscardOnBack() });
      }

      return $.emit(EntryEditorEvents.Closed());
    },
    AttemptedNavigation: ($, { attempt }) => {
      if ($.model.pendingAction !== null || $.model.loadingLatest) {
        return $.model;
      }

      return $.evolve({ confirm: PendingConfirm.DiscardOnNavigate({ attempt }) });
    },
    CompletedNavigationRetry: ($) => $.emit(EntryEditorEvents.Closed()),
    UpdatedTitle: ($, { value }) => $.evolve({ title: value }),
    BlurredTitle: ($) => {
      if (
        $.model.saved === null &&
        !$.model.slugEdited &&
        $.model.slug === "" &&
        $.model.title.trim().length > 0
      ) {
        return $.evolve({ slug: suggestSlug($.model.title) });
      }

      return $.model;
    },
    UpdatedSlug: ($, { value }) => $.evolve({ slug: value, slugEdited: true }),
    EnabledField: ($, { fieldId }) => {
      const field = $.props.type.fields.find((item) => item.id === fieldId);

      if (field === undefined) return $.model;

      return $.evolve({
        inputs: updateInputRecord($.model.inputs, fieldId, (current) => ({
          ...current,
          enabled: true,
        })),
      }).run(focusCommandForFieldControl(field));
    },
    OmittedField: ($, { fieldId }) => {
      const field = $.props.type.fields.find((item) => item.id === fieldId);

      if (field === undefined) return $.model;

      if ($.model.saved === null && field.default !== undefined) return $.model;

      return $.evolve({
        inputs: updateInputRecord($.model.inputs, fieldId, (current) => ({
          ...current,
          enabled: false,
        })),
        previewByField: {
          ...$.model.previewByField,
          [fieldId]: false,
        },
        openSelectFieldId: $.model.openSelectFieldId === fieldId ? null : $.model.openSelectFieldId,
      }).run(
        HtmlCommand.focus(FieldAddButtonRef.at(fieldId), () => EntryEditorMessage.CompletedFocus()),
      );
    },
    UpdatedFieldText: ($, { fieldId, value }) =>
      $.evolve({
        inputs: updateInputRecord($.model.inputs, fieldId, (current) => ({
          ...current,
          text: value,
        })),
      }),
    UpdatedMarkdown: ($, { fieldId, value }) =>
      $.evolve({
        lastFocusedMarkdownFieldId: fieldId,
        inputs: updateInputRecord($.model.inputs, fieldId, (current) => ({
          ...current,
          enabled: true,
          text: value,
        })),
      }),
    FocusedMarkdownField: ($, { fieldId }) => $.evolve({ lastFocusedMarkdownFieldId: fieldId }),
    UpdatedFieldAlt: ($, { fieldId, value }) =>
      $.evolve({
        inputs: updateInputRecord($.model.inputs, fieldId, (current) => ({
          ...current,
          alt: value,
        })),
      }),
    AddedListItem: ($, { fieldId }) =>
      $.evolve({
        inputs: updateInputRecord($.model.inputs, fieldId, (current) => ({
          ...current,
          items: [...current.items, ""],
        })),
      }),
    UpdatedListItem: ($, { fieldId, index, value }) =>
      $.evolve({
        inputs: updateInputRecord($.model.inputs, fieldId, (current) => ({
          ...current,
          items: current.items.map((item, i) => (i === index ? value : item)),
        })),
      }),
    RemovedListItem: ($, { fieldId, index }) =>
      $.evolve({
        inputs: updateInputRecord($.model.inputs, fieldId, (current) => ({
          ...current,
          items: current.items.filter((_item, i) => i !== index),
        })),
      }),
    ToggledPreview: ($, { fieldId }) => {
      const input = $.model.inputs[fieldId];

      if (input === undefined || !input.enabled) return $.model;

      const nextPreview = $.model.previewByField[fieldId] !== true;

      return $.evolve({
        previewByField: {
          ...$.model.previewByField,
          [fieldId]: nextPreview,
        },
        compactPaneByField: {
          ...$.model.compactPaneByField,
          [fieldId]: nextPreview ? ("preview" as const) : ("write" as const),
        },
      });
    },
    SelectedCompactPane: ($, { fieldId, pane }) =>
      $.evolve({
        compactPaneByField: {
          ...$.model.compactPaneByField,
          [fieldId]: pane,
        },
      }),
    ChangedSelectOpen: ($, { fieldId, open }) =>
      $.evolve({
        openSelectFieldId: open
          ? fieldId
          : $.model.openSelectFieldId === fieldId
            ? null
            : $.model.openSelectFieldId,
      }),
    PickedSelectValue: ($, { fieldId, value }) =>
      $.evolve({
        openSelectFieldId: null,
        inputs: updateInputRecord($.model.inputs, fieldId, (current) => ({
          ...current,
          text: value,
        })),
      }),
    RequestedImagePicker: ($, { fieldId }) => {
      if ($.model.pendingAction !== null || $.model.loadingLatest) return $.model;

      const field = $.props.type.fields.find((item) => item.id === fieldId);

      if (field === undefined) return $.model;

      if (field.kind === "markdown") {
        return $.run(
          ReadTextSelection.make({ elementId: `field-${fieldId}` }).pipe(
            Command.map((selection) =>
              EntryEditorMessage.ResolvedImageSelectionStart({ fieldId, selection }),
            ),
          ),
        );
      }

      return $.evolve({
        pickerFieldId: fieldId,
        pickerSession: $.model.pickerSession + 1,
        insertionPoint: 0,
      });
    },
    ResolvedImageSelectionStart: ($, { fieldId, selection }) => {
      const input = $.model.inputs[fieldId];
      const baseLength = input !== undefined && input.enabled ? input.text.length : 0;

      const insertionPoint =
        input !== undefined && input.enabled && Option.isSome(selection)
          ? Math.max(0, Math.min(selection.value.end, baseLength))
          : baseLength;

      return $.evolve({
        pickerFieldId: fieldId,
        pickerSession: $.model.pickerSession + 1,
        insertionPoint,
        lastFocusedMarkdownFieldId: fieldId,
      });
    },
    CancelledImagePicker: ($) => {
      const fieldId = $.model.pickerFieldId;

      if (fieldId === null) return $.model;

      const field = $.props.type.fields.find((item) => item.id === fieldId);

      const triggerRef =
        field?.kind === "markdown"
          ? FieldMarkdownImageTriggerRef.at(fieldId)
          : FieldButtonRef.at(fieldId);

      return $.evolve({ pickerFieldId: null }).run(
        HtmlCommand.focus(triggerRef, () => EntryEditorMessage.CompletedFocus(), {
          preventScroll: true,
        }),
      );
    },
    PickedImage: ($, { image, alt }) => {
      const fieldId = $.model.pickerFieldId;

      if (fieldId === null) return $.model;

      const field = $.props.type.fields.find((item) => item.id === fieldId);
      const input = $.model.inputs[fieldId];

      if (field === undefined || input === undefined) {
        return $.evolve({ pickerFieldId: null });
      }

      if (field.kind === "markdown") {
        const safeAlt = alt.replace(/[\\[\]]/g, "\\$&").replace(/[\r\n]/g, " ");
        const insertion = `\n![${safeAlt}](${managedImageUrl(image.id)})\n`;
        const base = input.enabled ? input.text : "";
        const point = Math.max(0, Math.min($.model.insertionPoint, base.length));
        const nextText = base.slice(0, point) + insertion + base.slice(point);
        const nextCaret = point + insertion.length;
        const textareaRef = FieldMarkdownRef.at(fieldId);

        return $.evolve({
          pickerFieldId: null,
          insertionPoint: nextCaret,
          inputs: updateInputRecord($.model.inputs, fieldId, (current) => ({
            ...current,
            enabled: true,
            text: nextText,
          })),
          compactPaneByField: {
            ...$.model.compactPaneByField,
            [fieldId]: "write" as const,
          },
        }).run(
          HtmlCommand.focus(textareaRef, () => EntryEditorMessage.CompletedFocus(), {
            preventScroll: true,
          }),
          HtmlCommand.select(textareaRef, () => EntryEditorMessage.CompletedFocus(), {
            start: nextCaret,
            end: nextCaret,
          }),
        );
      }

      return $.evolve({
        pickerFieldId: null,
        inputs: updateInputRecord($.model.inputs, fieldId, (current) => ({
          ...current,
          enabled: true,
          text: image.id,
          alt,
        })),
      }).run(
        HtmlCommand.focus(FieldButtonRef.at(fieldId), () => EntryEditorMessage.CompletedFocus(), {
          preventScroll: true,
        }),
      );
    },
    ToggledVersions: ($, { open }) => {
      if ($.model.saved === null) return $.model;

      return $.evolve({ versionsOpen: open }).run(
        open
          ? HtmlCommand.focus(VersionsHeadingRef, () => EntryEditorMessage.CompletedFocus())
          : HtmlCommand.focus(VersionsToggleRef, () => EntryEditorMessage.CompletedFocus()),
      );
    },
    SubmittedSave: ($) => {
      if ($.model.pendingAction !== null || $.model.loadingLatest || $.model.conflict) {
        return $.model;
      }

      const result = runWriteAction($.model, $.props.type, "save", true);

      if (!result.ok) {
        return $.evolve({
          slug: result.nextSlug,
          errors: result.errors,
          versionsOpen: false,
          announcement: "",
          feedback: {
            tone: "alert" as const,
            message: "Check the highlighted fields. Your input has not been saved.",
          },
        }).run(HtmlCommand.focus(EditorFeedbackRef, () => EntryEditorMessage.CompletedFocus()));
      }

      return $.evolve({
        slug: result.nextSlug,
        errors: {},
        versionsOpen: false,
        announcement: "",
        pendingAction: "save" as const,
      }).run(result.command);
    },
    ClickedPublish: ($) => {
      if (
        $.model.pendingAction !== null ||
        $.model.loadingLatest ||
        $.model.conflict ||
        $.model.saved === null ||
        isDirtyModel($.model)
      ) {
        return $.model;
      }

      const result = runWriteAction($.model, $.props.type, "publish", false);

      if (!result.ok) {
        return $.evolve({
          errors: result.errors,
          versionsOpen: false,
          announcement: "",
          feedback: {
            tone: "alert" as const,
            message: "Check the highlighted fields. Your input has not been saved.",
          },
        }).run(HtmlCommand.focus(EditorFeedbackRef, () => EntryEditorMessage.CompletedFocus()));
      }

      return $.evolve({
        errors: {},
        versionsOpen: false,
        announcement: "",
        pendingAction: "publish" as const,
      }).run(result.command);
    },
    ClickedUnpublish: ($) => {
      if (
        $.model.pendingAction !== null ||
        $.model.loadingLatest ||
        $.model.conflict ||
        $.model.saved === null ||
        $.model.saved.published === null ||
        isDirtyModel($.model)
      ) {
        return $.model;
      }

      const result = runWriteAction($.model, $.props.type, "unpublish", false);

      if (!result.ok) {
        return $.evolve({
          errors: result.errors,
          announcement: "",
          feedback: {
            tone: "alert" as const,
            message: "Check the highlighted fields. Your input has not been saved.",
          },
        }).run(HtmlCommand.focus(EditorFeedbackRef, () => EntryEditorMessage.CompletedFocus()));
      }

      return $.evolve({
        errors: {},
        announcement: "",
        pendingAction: "unpublish" as const,
      }).run(result.command);
    },
    ClickedDelete: ($) => {
      if (
        $.model.pendingAction !== null ||
        $.model.loadingLatest ||
        $.model.conflict ||
        $.model.saved === null ||
        $.model.saved.published !== null ||
        isDirtyModel($.model)
      ) {
        return $.model;
      }

      return $.evolve({ confirm: PendingConfirm.DeleteEntry() });
    },
    SucceededWrite: ($, { action, entry }) => {
      if (entry === null) {
        return $.evolve({
          pendingAction: null,
          confirm: null,
          allowingNavigation: true,
        }).emit(EntryEditorEvents.Closed());
      }

      const nextTitle = entry.draft.title;
      const nextSlug = entry.draft.slug;
      const nextInputs = fieldInputs($.props.type, entry);

      const announcement = Match.value(action).pipe(
        Match.when("save", () => "Draft saved. Saving does not publish."),
        Match.when("publish", () => "Published. The saved draft is now public."),
        Match.orElse(() => "Unpublished. The working draft is retained."),
      );

      return $.evolve({
        saved: entry,
        title: nextTitle,
        slug: nextSlug,
        inputs: nextInputs,
        baseline: serializeDraftState(nextTitle, nextSlug, nextInputs),
        errors: {},
        latest: null,
        conflict: false,
        versionsOpen: false,
        pendingAction: null,
        confirm: null,
        feedback: null,
        announcement,
      });
    },
    FailedWrite: ($, { reason }) => {
      const conflict = reason === "stale-revision";

      return $.evolve({
        pendingAction: null,
        confirm: null,
        conflict: conflict ? true : $.model.conflict,
        versionsOpen: conflict ? true : $.model.versionsOpen,
        feedback: {
          tone: "alert" as const,
          message: editorMessages[reason],
        },
      }).run(HtmlCommand.focus(EditorFeedbackRef, () => EntryEditorMessage.CompletedFocus()));
    },
    ClickedLoadLatest: ($) => {
      if ($.model.saved === null || $.model.pendingAction !== null || $.model.loadingLatest) {
        return $.model;
      }

      return $.evolve({ loadingLatest: true }).run(
        LoadLatestEntryCommand.make({ entry: $.model.saved }).pipe(
          Command.match({
            onSuccess: (entry) => EntryEditorMessage.SucceededLoadLatest({ entry }),
            onFailure: (error) => EntryEditorMessage.FailedLoadLatest({ reason: error.reason }),
          }),
        ),
      );
    },
    SucceededLoadLatest: ($, { entry }) =>
      $.evolve({
        loadingLatest: false,
        latest: entry,
        feedback: {
          tone: "status" as const,
          message: "Latest saved version loaded. Your local input is unchanged.",
        },
      }),
    FailedLoadLatest: ($, { reason }) =>
      $.evolve({
        loadingLatest: false,
        feedback: {
          tone: "alert" as const,
          message: editorMessages[reason],
        },
      }).run(HtmlCommand.focus(EditorFeedbackRef, () => EntryEditorMessage.CompletedFocus())),
    ClickedReplaceWithLatest: ($) => {
      if ($.model.latest === null || $.model.pendingAction !== null || $.model.loadingLatest) {
        return $.model;
      }

      return $.evolve({ confirm: PendingConfirm.ReplaceWithLatest() });
    },
    CancelledDialog: ($) =>
      $.model.pendingAction === "delete" ? $.model : $.evolve({ confirm: null }),
    ConfirmedDialog: ($) => {
      const confirm = $.model.confirm;

      if (confirm === null) return $.model;

      return PendingConfirm.match(confirm, {
        DiscardOnBack: () =>
          $.evolve({ confirm: null, allowingNavigation: true }).emit(EntryEditorEvents.Closed()),
        DiscardOnNavigate: ({ attempt }) =>
          $.evolve({ confirm: null, allowingNavigation: true }).run(
            Router.Retry.make({ attempt }).pipe(
              Command.map(() => EntryEditorMessage.CompletedNavigationRetry()),
            ),
          ),
        DiscardOnSignOut: () =>
          $.evolve({ confirm: null }).emit(EntryEditorEvents.RequestedSignOut()),
        ReplaceWithLatest: () => {
          const latest = $.model.latest;

          if (latest === null) return $.evolve({ confirm: null });

          const nextTitle = latest.draft.title;
          const nextSlug = latest.draft.slug;
          const nextInputs = fieldInputs($.props.type, latest);

          return $.evolve({
            saved: latest,
            title: nextTitle,
            slug: nextSlug,
            inputs: nextInputs,
            baseline: serializeDraftState(nextTitle, nextSlug, nextInputs),
            errors: {},
            latest: null,
            conflict: false,
            versionsOpen: false,
            confirm: null,
            feedback: {
              tone: "status" as const,
              message: "Editor replaced with the latest saved draft.",
            },
          });
        },
        DeleteEntry: () => {
          if ($.model.saved === null || $.model.pendingAction !== null || $.model.loadingLatest) {
            return $.model;
          }

          return $.evolve({
            pendingAction: "delete" as const,
            announcement: "",
          }).run(
            WriteEntryCommand.make({
              request: EntryWriteRequest.Delete({ entry: $.model.saved }),
            }).pipe(
              Command.match({
                onSuccess: (entry) =>
                  EntryEditorMessage.SucceededWrite({ action: "delete", entry }),
                onFailure: (error) =>
                  EntryEditorMessage.FailedWrite({ action: "delete", reason: error.reason }),
              }),
            ),
          );
        },
      });
    },
    ShortcutSave: ($) => {
      if ($.model.pendingAction !== null || $.model.loadingLatest || $.model.conflict) {
        return $.model;
      }

      const result = runWriteAction($.model, $.props.type, "save", true);

      if (!result.ok) {
        return $.evolve({
          slug: result.nextSlug,
          errors: result.errors,
          versionsOpen: false,
          announcement: "",
          feedback: {
            tone: "alert" as const,
            message: "Check the highlighted fields. Your input has not been saved.",
          },
        }).run(HtmlCommand.focus(EditorFeedbackRef, () => EntryEditorMessage.CompletedFocus()));
      }

      return $.evolve({
        slug: result.nextSlug,
        errors: {},
        versionsOpen: false,
        announcement: "",
        pendingAction: "save" as const,
      }).run(result.command);
    },
    ShortcutPublish: ($) => {
      if (
        $.model.pendingAction !== null ||
        $.model.loadingLatest ||
        $.model.conflict ||
        $.model.saved === null ||
        isDirtyModel($.model)
      ) {
        return $.model;
      }

      const result = runWriteAction($.model, $.props.type, "publish", false);

      if (!result.ok) {
        return $.evolve({
          errors: result.errors,
          versionsOpen: false,
          announcement: "",
          feedback: {
            tone: "alert" as const,
            message: "Check the highlighted fields. Your input has not been saved.",
          },
        }).run(HtmlCommand.focus(EditorFeedbackRef, () => EntryEditorMessage.CompletedFocus()));
      }

      return $.evolve({
        errors: {},
        versionsOpen: false,
        announcement: "",
        pendingAction: "publish" as const,
      }).run(result.command);
    },
    ShortcutPreview: ($) => {
      if ($.model.versionsOpen || $.model.pendingAction !== null || $.model.loadingLatest) {
        return $.model;
      }

      const field = resolveShortcutMarkdownField($.props.type, $.model.lastFocusedMarkdownFieldId);

      if (field === undefined) return $.model;

      const input = $.model.inputs[field.id];

      if (input === undefined || !input.enabled) return $.model;

      const nextPreview = $.model.previewByField[field.id] !== true;

      return $.evolve({
        previewByField: {
          ...$.model.previewByField,
          [field.id]: nextPreview,
        },
        compactPaneByField: {
          ...$.model.compactPaneByField,
          [field.id]: nextPreview ? ("preview" as const) : ("write" as const),
        },
      });
    },
    ShortcutInsertImage: ($) => {
      if ($.model.versionsOpen || $.model.pendingAction !== null || $.model.loadingLatest) {
        return $.model;
      }

      const field = resolveShortcutMarkdownField($.props.type, $.model.lastFocusedMarkdownFieldId);

      if (field === undefined) return $.model;

      return $.run(
        ReadTextSelection.make({ elementId: `field-${field.id}` }).pipe(
          Command.map((selection) =>
            EntryEditorMessage.ResolvedImageSelectionStart({ fieldId: field.id, selection }),
          ),
        ),
      );
    },
  },
  view: (h, model) => {
    const type = h.props.type;
    const saved = model.saved;
    const dirty = isDirtyModel(model);
    const busy = model.pendingAction !== null || model.loadingLatest;
    const changedFields = computeChangedFields(type, saved);
    const status = statusSummaryFor(saved, dirty);
    const slugLocked = saved !== null && saved.firstPublishedAt !== null;

    const markdownFields = type.fields.filter((field) => field.kind === "markdown");
    const metadataFields = type.fields.filter((field) => field.kind !== "markdown");
    const hasSplitPreview = markdownFields.some((field) => model.previewByField[field.id] === true);

    const pickerField =
      model.pickerFieldId !== null
        ? type.fields.find((field) => field.id === model.pickerFieldId)
        : undefined;

    const pickerAction =
      pickerField?.kind === "markdown"
        ? ("Insert image" as const)
        : model.pickerFieldId !== null && (model.inputs[model.pickerFieldId]?.text.length ?? 0) > 0
          ? ("Replace image" as const)
          : ("Choose image" as const);

    const confirmCopy = confirmCopyFor(model.confirm, model.pendingAction === "delete");

    const renderField = (field: FieldDefinition) => {
      const input = model.inputs[field.id];

      if (input === undefined) return undefined;

      return FieldEditor(h, {
        field,
        input,
        error: model.errors[field.id],
        creationDefault: saved === null && field.default !== undefined,
        disabled: busy,
        previewOpen: model.previewByField[field.id] === true,
        compactPane: model.compactPaneByField[field.id] ?? "write",
        selectOpen: model.openSelectFieldId === field.id,
        onEnable: EntryEditorMessage.EnabledField({ fieldId: field.id }),
        onOmit: EntryEditorMessage.OmittedField({ fieldId: field.id }),
        onUpdateText: (value) => EntryEditorMessage.UpdatedFieldText({ fieldId: field.id, value }),
        onUpdateMarkdown: (value) =>
          EntryEditorMessage.UpdatedMarkdown({ fieldId: field.id, value }),
        onFocusMarkdown: EntryEditorMessage.FocusedMarkdownField({ fieldId: field.id }),
        onUpdateAlt: (value) => EntryEditorMessage.UpdatedFieldAlt({ fieldId: field.id, value }),
        onAddListItem: EntryEditorMessage.AddedListItem({ fieldId: field.id }),
        onUpdateListItem: (index, value) =>
          EntryEditorMessage.UpdatedListItem({ fieldId: field.id, index, value }),
        onRemoveListItem: (index) =>
          EntryEditorMessage.RemovedListItem({ fieldId: field.id, index }),
        onTogglePreview: EntryEditorMessage.ToggledPreview({ fieldId: field.id }),
        onSelectCompactPane: (pane) =>
          EntryEditorMessage.SelectedCompactPane({ fieldId: field.id, pane }),
        onRequestChooseImage: EntryEditorMessage.RequestedImagePicker({ fieldId: field.id }),
        onSelectOpenChange: (open) =>
          EntryEditorMessage.ChangedSelectOpen({ fieldId: field.id, open }),
        onSelectPick: (value) => EntryEditorMessage.PickedSelectValue({ fieldId: field.id, value }),
      });
    };

    return h.div(
      h.a
        .class("skip-link")
        .attr("href", "#main-content")
        .on("click", EntryEditorMessage.ClickedSkipToContent(), { preventDefault: true })
        .children("Skip to content"),
      h.div.pipe(sx(stylex.attrs(styles.shell))).children(
        Sidebar(h, {
          props: {
            selected: type.id,
            themePreference: h.props.themePreference,
            signingOut: h.props.signingOut,
            logoutFailed: h.props.logoutFailed,
          },
          onEmit: {
            SelectedTheme: ({ preference }) => EntryEditorMessage.SelectedTheme({ preference }),
            RequestedSignOut: () => EntryEditorMessage.RequestedSignOut(),
          },
        }),
        h.main
          .ref(EditorMainRef)
          .pipe(sx(stylex.attrs(styles.editor)))
          .attrs({ id: "main-content", tabindex: "-1" })
          .children(
            h.header.pipe(sx(stylex.attrs(styles.header))).children(
              h.div.pipe(sx(stylex.attrs(styles.navState))).children(
                Button(h, {
                  variant: "ghost",
                  size: "sm",
                  props: { disabled: busy, focusableWhenDisabled: true },
                  onPress: EntryEditorMessage.ClickedBack(),
                }).children(ArrowLeftIcon(h, { size: 15 }), `Back to ${type.label}`),
                StatusBadge(h, status),
                model.pendingAction !== null &&
                  h.p
                    .pipe(sx(stylex.attrs(styles.workingStatus)))
                    .attr("role", "status")
                    .children("Working…"),
              ),
              h.div.pipe(sx(stylex.attrs(styles.headerActions))).children(
                saved !== null &&
                  Button(h, {
                    element: h.button.ref(VersionsToggleRef),
                    variant: "secondary",
                    size: "sm",
                    props: { disabled: busy, focusableWhenDisabled: true },
                    onPress: EntryEditorMessage.ToggledVersions({ open: !model.versionsOpen }),
                  })
                    .attrs({
                      id: "versions-toggle",
                      "aria-expanded": model.versionsOpen ? "true" : "false",
                      "aria-controls": "entry-versions",
                    })
                    .children(
                      LayersIcon(h, { size: 14 }),
                      "Versions",
                      changedFields.length > 0 &&
                        h.span
                          .pipe(sx(stylex.attrs(styles.changeCount)))
                          .children(String(changedFields.length)),
                    ),
                Button(h, {
                  variant: "secondary",
                  size: "sm",
                  props: {
                    type: "submit",
                    disabled: busy || model.conflict,
                    focusableWhenDisabled: true,
                  },
                })
                  .attrs({
                    form: "entry-form",
                    "data-editor-shortcut": "save",
                    "aria-keyshortcuts": "Control+s Meta+s",
                    title: "Save draft (Ctrl/Cmd+S)",
                  })
                  .children(SaveIcon(h, { size: 14 }), "Save draft"),
                Button(h, {
                  variant: "primary",
                  size: "sm",
                  props: {
                    disabled: busy || saved === null || dirty || model.conflict,
                    focusableWhenDisabled: true,
                  },
                  onPress: EntryEditorMessage.ClickedPublish(),
                })
                  .attrs({
                    "data-editor-shortcut": "publish",
                    "aria-keyshortcuts": "Control+Enter Meta+Enter",
                    title: "Publish saved draft (Ctrl/Cmd+Enter)",
                  })
                  .children("Publish", ArrowUpRightIcon(h, { size: 14 })),
              ),
            ),
            h.h1
              .ref(EditorHeadingRef)
              .class("sr-only")
              .attrs({ id: "editor-heading", tabindex: "-1" })
              .children(saved !== null ? "Edit entry" : `New entry · ${type.label}`),
            h.p
              .class("sr-only")
              .attrs({
                id: "editor-announcement",
                role: "status",
                "aria-atomic": "true",
              })
              .children(model.announcement),
            model.feedback !== null &&
              h.p
                .ref(EditorFeedbackRef)
                .pipe(
                  sx(
                    stylex.attrs(
                      styles.feedbackBar,
                      model.feedback.tone === "alert"
                        ? styles.feedbackAlert
                        : styles.feedbackStatus,
                    ),
                  ),
                )
                .attrs({
                  id: "editor-feedback",
                  role: model.feedback.tone,
                  tabindex: "-1",
                })
                .children(model.feedback.message),
            saved !== null &&
              h.section
                .pipe(sx(stylex.attrs(styles.versionsPanel, !model.versionsOpen && styles.hidden)))
                .attrs({
                  id: "entry-versions",
                  "aria-labelledby": "versions-heading",
                  hidden: model.versionsOpen ? undefined : "",
                })
                .children(
                  h.div.pipe(sx(stylex.attrs(styles.versionsHeader))).children(
                    h.div.pipe(sx(stylex.attrs(styles.versionsTitleGroup))).children(
                      h.h2
                        .ref(VersionsHeadingRef)
                        .pipe(sx(stylex.attrs(styles.versionsHeading)))
                        .attrs({ id: "versions-heading", tabindex: "-1" })
                        .children("Saved draft and published version"),
                      h.p
                        .pipe(sx(stylex.attrs(styles.helpText)))
                        .children(
                          "Compare your saved content with what is public. Unsaved editor input is not shown.",
                        ),
                    ),
                    Button(h, {
                      variant: "secondary",
                      size: "sm",
                      onPress: EntryEditorMessage.ToggledVersions({ open: false }),
                    })
                      .attr("aria-label", "Close versions")
                      .children(CloseIcon(h, { size: 15 })),
                  ),
                  h.p
                    .pipe(
                      sx(
                        stylex.attrs(
                          styles.comparisonState,
                          changedFields.length > 0 && styles.comparisonChanged,
                        ),
                      ),
                    )
                    .attr("data-changed", changedFields.length > 0 ? "true" : "false")
                    .children(
                      saved.published !== null
                        ? changedFields.length > 0
                          ? `${changedFields.length} ${changedFields.length === 1 ? "field differs" : "fields differ"} from the published version.`
                          : "The saved draft matches the published version."
                        : "Only you can see this draft. It is not currently public.",
                      dirty &&
                        h.span
                          .pipe(sx(stylex.attrs(styles.comparisonDirtyNote)))
                          .children("You also have unsaved changes in the editor."),
                    ),
                  h.div.pipe(sx(stylex.attrs(styles.versionColumns))).children(
                    h.article
                      .pipe(sx(stylex.attrs(styles.versionColumn)))
                      .attr("aria-label", "Saved draft snapshot")
                      .children(
                        h.header
                          .pipe(sx(stylex.attrs(styles.versionHeader)))
                          .children(
                            h.div
                              .pipe(sx(stylex.attrs(styles.versionNameRow)))
                              .children(
                                FileTextIcon(h, { size: 16 }),
                                h.h3
                                  .pipe(sx(stylex.attrs(styles.versionNameTitle)))
                                  .children("Saved draft"),
                                h.span
                                  .pipe(sx(stylex.attrs(styles.versionTag)))
                                  .children("Private"),
                              ),
                            h.p
                              .pipe(sx(stylex.attrs(styles.versionTimestamp)))
                              .children(
                                `Revision ${saved.revision} · Updated `,
                                h.time
                                  .attr("datetime", saved.updatedAt)
                                  .children(`${formatUtcTimestamp(saved.updatedAt)} UTC`),
                              ),
                          ),
                        EntrySnapshot(h, {
                          key: `snapshot-draft-${saved.revision}`,
                          props: { content: saved.draft, type, changed: changedFields },
                        }),
                      ),
                    h.article
                      .pipe(sx(stylex.attrs(styles.versionColumn, styles.publishedColumn)))
                      .attr("aria-label", "Published version snapshot")
                      .children(
                        h.header
                          .pipe(sx(stylex.attrs(styles.versionHeader)))
                          .children(
                            h.div
                              .pipe(sx(stylex.attrs(styles.versionNameRow)))
                              .children(
                                GlobeIcon(h, { size: 16 }),
                                h.h3
                                  .pipe(sx(stylex.attrs(styles.versionNameTitle)))
                                  .children("Published version"),
                                saved.published !== null &&
                                  h.span
                                    .pipe(
                                      sx(stylex.attrs(styles.versionTag, styles.versionTagPublic)),
                                    )
                                    .children("Public"),
                              ),
                            h.p
                              .pipe(sx(stylex.attrs(styles.versionTimestamp)))
                              .children(
                                saved.published !== null
                                  ? h.time
                                      .attr("datetime", saved.published.publishedAt)
                                      .children(
                                        `${formatUtcTimestamp(saved.published.publishedAt)} UTC`,
                                      )
                                  : "Not public",
                              ),
                          ),
                        saved.published !== null
                          ? EntrySnapshot(h, {
                              key: `snapshot-pub-${saved.published.publishedAt}`,
                              props: {
                                content: saved.published.content,
                                type,
                                changed: changedFields,
                              },
                            })
                          : h.div
                              .pipe(sx(stylex.attrs(styles.unpublishedNote)))
                              .children(
                                GlobeIcon(h, { size: 22 }),
                                h.h3
                                  .pipe(sx(stylex.attrs(styles.unpublishedHeading)))
                                  .children("No current published version"),
                                h.p
                                  .pipe(sx(stylex.attrs(styles.helpText)))
                                  .children(
                                    "When you publish, the saved draft will appear here. Saving a draft never changes what is public.",
                                  ),
                              ),
                      ),
                  ),
                  h.div.pipe(sx(stylex.attrs(styles.versionRecovery))).children(
                    h.div
                      .pipe(sx(stylex.attrs(styles.recoveryText)))
                      .children(
                        h.h3
                          .pipe(sx(stylex.attrs(styles.recoveryHeading)))
                          .children("Latest saved version"),
                        h.p
                          .pipe(sx(stylex.attrs(styles.helpText)))
                          .children(
                            "Reload the server snapshot without replacing your editor input. These are current snapshots, not a revision history.",
                          ),
                      ),
                    Button(h, {
                      variant: "secondary",
                      size: "sm",
                      props: { disabled: busy, focusableWhenDisabled: true },
                      onPress: EntryEditorMessage.ClickedLoadLatest(),
                    }).children(
                      RefreshCwIcon(h, { size: 14 }),
                      model.loadingLatest ? "Loading…" : "Load latest saved version",
                    ),
                  ),
                  model.latest !== null &&
                    h.section
                      .class("latest-version")
                      .pipe(sx(stylex.attrs(styles.latestVersion)))
                      .children(
                        h.h3
                          .pipe(sx(stylex.attrs(styles.latestHeading)))
                          .children(`Latest saved version · revision ${model.latest.revision}`),
                        EntrySnapshot(h, {
                          key: `snapshot-latest-${model.latest.revision}`,
                          props: { content: model.latest.draft, type },
                        }),
                        h.p
                          .pipe(sx(stylex.attrs(styles.helpText)))
                          .children(
                            "Copy any local work you want to keep before replacing the editor. There is no automatic merge.",
                          ),
                        h.div.pipe(sx(stylex.attrs(styles.latestAction))).children(
                          Button(h, {
                            variant: "danger",
                            size: "sm",
                            props: { disabled: busy, focusableWhenDisabled: true },
                            onPress: EntryEditorMessage.ClickedReplaceWithLatest(),
                          }).children("Discard local input and use latest"),
                        ),
                      ),
                ),
            h.form
              .pipe(sx(stylex.attrs(styles.form, model.versionsOpen && styles.hidden)))
              .attrs({
                id: "entry-form",
                novalidate: "",
                hidden: model.versionsOpen ? "" : undefined,
              })
              .on("submit", EntryEditorMessage.SubmittedSave(), { preventDefault: true })
              .children(
                h.fieldset
                  .pipe(sx(stylex.attrs(styles.controlsGrid)))
                  .disabled(busy)
                  .children(
                    h.div
                      .pipe(
                        sx(stylex.attrs(styles.canvas, hasSplitPreview && styles.canvasWideSplit)),
                      )
                      .children(
                        h.div.pipe(sx(stylex.attrs(styles.titleWrap))).children(
                          h.label.class("entry-title").children(
                            h.span.class("sr-only").children("Title"),
                            h.textarea
                              .pipe(
                                sx(
                                  stylex.attrs(
                                    styles.titleTextarea,
                                    model.errors.title !== undefined && styles.titleTextareaInvalid,
                                  ),
                                ),
                              )
                              .attrs({
                                rows: "1",
                                placeholder: "Entry title",
                                "aria-invalid": model.errors.title !== undefined ? "true" : "false",
                                "aria-describedby":
                                  model.errors.title !== undefined ? "error-title" : undefined,
                              })
                              .value(model.title)
                              .on("input", ({ value }) =>
                                EntryEditorMessage.UpdatedTitle({ value }),
                              )
                              .on("blur", EntryEditorMessage.BlurredTitle()),
                          ),
                          model.errors.title !== undefined &&
                            h.p
                              .attr("id", "error-title")
                              .attr("role", "alert")
                              .pipe(sx(stylex.attrs(styles.errorText)))
                              .children(model.errors.title),
                        ),
                        markdownFields.map(renderField),
                        h.p
                          .pipe(sx(stylex.attrs(styles.saveNote)))
                          .children(
                            "Changes are not saved automatically. Save your draft before publishing.",
                          ),
                      ),
                    h.aside
                      .pipe(sx(stylex.attrs(styles.inspector)))
                      .attr("aria-label", "Entry settings")
                      .children(
                        h.h2
                          .pipe(sx(stylex.attrs(styles.inspectorHeading)))
                          .children("Entry settings"),
                        h.div.pipe(sx(stylex.attrs(styles.slugField))).children(
                          h.label.pipe(sx(stylex.attrs(styles.slugLabel))).children(
                            "Slug",
                            h.input
                              .pipe(
                                sx(
                                  stylex.attrs(
                                    styles.slugInput,
                                    slugLocked && styles.slugInputLocked,
                                    model.errors.slug !== undefined && styles.slugInputInvalid,
                                  ),
                                ),
                              )
                              .attrs({
                                type: "text",
                                placeholder: "enter-url-slug",
                                readonly: slugLocked ? "" : undefined,
                                "aria-invalid": model.errors.slug !== undefined ? "true" : "false",
                                "aria-describedby":
                                  model.errors.slug !== undefined
                                    ? "slug-help error-slug"
                                    : "slug-help",
                              })
                              .value(model.slug)
                              .on("input", ({ value }) =>
                                EntryEditorMessage.UpdatedSlug({ value }),
                              ),
                          ),
                          h.p
                            .attr("id", "slug-help")
                            .pipe(sx(stylex.attrs(styles.helpText)))
                            .children(
                              slugLocked
                                ? "Locked after first publication, including after unpublishing."
                                : "Unique within this content type. Editable until first publication.",
                            ),
                          model.errors.slug !== undefined &&
                            h.p
                              .attr("id", "error-slug")
                              .attr("role", "alert")
                              .pipe(sx(stylex.attrs(styles.errorText)))
                              .children(model.errors.slug),
                        ),
                        metadataFields.map(renderField),
                        saved !== null &&
                          h.div.pipe(sx(stylex.attrs(styles.management))).children(
                            h.h3
                              .pipe(sx(stylex.attrs(styles.managementHeading)))
                              .children("Manage entry"),
                            Button(h, {
                              variant: "secondary",
                              size: "sm",
                              fullWidth: true,
                              props: {
                                disabled:
                                  busy || saved.published === null || dirty || model.conflict,
                                focusableWhenDisabled: true,
                              },
                              onPress: EntryEditorMessage.ClickedUnpublish(),
                            }).children(EyeOffIcon(h, { size: 14 }), "Unpublish"),
                            Button(h, {
                              variant: "danger",
                              size: "sm",
                              fullWidth: true,
                              props: {
                                disabled:
                                  busy || saved.published !== null || dirty || model.conflict,
                                focusableWhenDisabled: true,
                              },
                              onPress: EntryEditorMessage.ClickedDelete(),
                            }).children(TrashIcon(h, { size: 14 }), "Delete entry"),
                          ),
                      ),
                  ),
              ),
            ImagePicker(h, {
              key: `image-picker-${model.pickerSession}`,
              props: {
                open: model.pickerFieldId !== null,
                action: pickerAction,
                fieldLabel: pickerField?.label ?? "entry",
              },
              onEmit: {
                Cancelled: () => EntryEditorMessage.CancelledImagePicker(),
                Selected: ({ image, alt }) => EntryEditorMessage.PickedImage({ image, alt }),
              },
            }),
            ConfirmDialog(h, {
              key: "entry-editor-confirm",
              open: model.confirm !== null,
              busy: model.pendingAction === "delete",
              title: confirmCopy.title,
              description: confirmCopy.description,
              confirmLabel: confirmCopy.confirmLabel,
              confirmTone: confirmCopy.confirmTone,
              onConfirm: EntryEditorMessage.ConfirmedDialog(),
              onCancel: EntryEditorMessage.CancelledDialog(),
            }),
          ),
      ),
    );
  },
});
