import * as stylex from "@stylexjs/stylex";
import { Command, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Field, Input } from "@effect/ui-kit";
import { Redacted, Schema } from "effect";
import { sx } from "../../design/sx.ts";
import {
  colors,
  controls,
  fonts,
  fontSizes,
  lineHeights,
  radii,
  shadows,
  space,
} from "../../design/tokens.stylex.ts";
import { SignInCommand } from "../../queries/session-commands.ts";
import { AuthErrorReason, authErrorMessages } from "../../services/AuthService.ts";
import { Button, FeedbackBanner, LogInIcon, Wordmark } from "../../ui/index.ts";

const styles = stylex.create({
  card: {
    display: "grid",
    gap: space["6"],
    inlineSize: "min(100%, 28rem)",
    backgroundColor: colors.surface,
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: colors.rule,
    borderRadius: radii.lg,
    boxShadow: shadows.md,
    paddingBlock: space["8"],
    paddingInline: "clamp(1.25rem, 4vw, 2.25rem)",
  },
  header: {
    display: "grid",
    gap: space["4"],
  },
  brand: {
    display: "inline-flex",
    alignItems: "center",
    justifySelf: "start",
  },
  intro: {
    display: "grid",
    gap: space["1"],
  },
  heading: {
    margin: 0,
    fontFamily: fonts.editorial,
    fontSize: fontSizes["2xl"],
    fontWeight: 500,
    lineHeight: lineHeights.tight,
    letterSpacing: "-0.015em",
    color: colors.fg,
  },
  tagline: {
    margin: 0,
    fontFamily: fonts.ui,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.normal,
    color: colors.fgMuted,
  },
  form: {
    display: "grid",
    gap: space["4"],
  },
  field: {
    display: "grid",
    gap: space["2"],
  },
  label: {
    fontFamily: fonts.ui,
    fontSize: fontSizes.sm,
    fontWeight: 500,
    color: colors.fg,
  },
  input: {
    inlineSize: "100%",
    minBlockSize: controls.heightLg,
    paddingBlock: space["2"],
    paddingInline: space["3"],
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: colors.ruleStrong,
    borderRadius: radii.md,
    backgroundColor: colors.bg,
    color: colors.fg,
    fontFamily: fonts.ui,
    fontSize: fontSizes.base,
    lineHeight: lineHeights.normal,
    transitionProperty: "border-color, background-color",
    transitionDuration: "120ms",
    transitionTimingFunction: "ease",
    ":focus-visible": {
      outline: `2px solid ${colors.focusRing}`,
      outlineOffset: "2px",
      borderColor: colors.accent,
    },
  },
  inputDisabled: {
    opacity: 0.6,
    cursor: "not-allowed",
  },
  actions: {
    display: "flex",
    alignItems: "center",
    paddingBlockStart: space["1"],
  },
  support: {
    margin: 0,
    paddingBlockStart: space["4"],
    borderBlockStartWidth: "1px",
    borderBlockStartStyle: "solid",
    borderBlockStartColor: colors.rule,
    fontFamily: fonts.ui,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.normal,
    color: colors.fgMuted,
  },
});

export const OwnerLoginProps = Schema.Struct({
  expired: Schema.optional(Schema.Boolean),
});

export const OwnerLoginModel = Schema.Struct({
  email: Schema.String,
  password: Schema.Redacted(Schema.String),
  submitting: Schema.Boolean,
  error: Schema.NullOr(AuthErrorReason),
});

export type OwnerLoginModel = typeof OwnerLoginModel.Type;

/** Strips secret password values and transient submission state before writing `history.state`. */
export const sanitizeOwnerLoginForRestore = (model: OwnerLoginModel): OwnerLoginModel => ({
  email: model.email,
  password: Redacted.make(""),
  submitting: false,
  error: null,
});

export const OwnerLoginMessage = UiSchema.TaggedEnum({
  UpdatedEmail: { value: Schema.String },
  UpdatedPassword: { value: Schema.Redacted(Schema.String) },
  SubmittedForm: {},
  SucceededSignIn: {},
  FailedSignIn: { reason: AuthErrorReason },
});

export const OwnerLoginEvents = UiSchema.TaggedEnum({
  SignedIn: {},
});

/**
 * Editorial owner sign-in card.
 *
 * Keeps the password wrapped in `Redacted` in both model and messages,
 * strips secrets and transient submission state during history restore,
 * prevents duplicate submissions, and clears the password on both success and failure.
 */
export const OwnerLogin = Html.component({
  name: "OwnerLogin",
  props: OwnerLoginProps,
  model: OwnerLoginModel,
  message: OwnerLoginMessage,
  events: OwnerLoginEvents,
  restore: sanitizeOwnerLoginForRestore,
}).make({
  init: () => ({
    email: "",
    password: Redacted.make(""),
    submitting: false,
    error: null,
  }),
  update: {
    UpdatedEmail: ($, { value }) => $.evolve({ email: value }),
    UpdatedPassword: ($, { value }) => $.evolve({ password: value }),
    SubmittedForm: ($) => {
      if ($.model.submitting) return $.model;

      return $.evolve({ submitting: true, error: null }).run(
        SignInCommand.make({
          email: $.model.email,
          password: $.model.password,
        }).pipe(
          Command.match({
            onSuccess: () => OwnerLoginMessage.SucceededSignIn(),
            onFailure: (error) => OwnerLoginMessage.FailedSignIn({ reason: error.reason }),
          }),
        ),
      );
    },
    SucceededSignIn: ($) =>
      $.evolve({
        password: Redacted.make(""),
        submitting: false,
        error: null,
      }).emit(OwnerLoginEvents.SignedIn()),
    FailedSignIn: ($, { reason }) =>
      $.evolve({
        password: Redacted.make(""),
        submitting: false,
        error: reason,
      }),
  },
  view: (h, model) => {
    const expired = h.props.expired === true;

    return h.section
      .pipe(sx(stylex.attrs(styles.card)))
      .attr("aria-labelledby", "owner-heading")
      .children(
        h.div.pipe(sx(stylex.attrs(styles.header))).children(
          h.span.pipe(sx(stylex.attrs(styles.brand))).children(Wordmark(h, { size: "lg" })),
          h.div.pipe(sx(stylex.attrs(styles.intro))).children(
            h.h1
              .pipe(sx(stylex.attrs(styles.heading)))
              .attr("id", "owner-heading")
              .children("Owner sign in"),
            h.p
              .pipe(sx(stylex.attrs(styles.tagline)))
              .children("Your content, before it meets the world."),
          ),
        ),
        expired &&
          FeedbackBanner(h, {
            tone: "info",
            role: "status",
            message: "Your session ended. Sign in again to continue.",
          }),
        h.form
          .pipe(sx(stylex.attrs(styles.form)))
          .on("submit", OwnerLoginMessage.SubmittedForm(), { preventDefault: true })
          .children(
            Field(h, {
              key: "email",
              props: {
                id: "owner-email",
                disabled: model.submitting,
                filled: model.email.length > 0,
              },
              view: (field) =>
                field.root(h.div.pipe(sx(stylex.attrs(styles.field)))).children(
                  field.label(h.label.pipe(sx(stylex.attrs(styles.label)))).children("Email"),
                  Input(h, {
                    element: field.control(
                      h.input.pipe(
                        sx(stylex.attrs(styles.input, model.submitting && styles.inputDisabled)),
                      ),
                    ),
                    props: {
                      value: model.email,
                      disabled: model.submitting,
                    },
                    onUpdate: ({ value }) => OwnerLoginMessage.UpdatedEmail({ value }),
                  }).attrs({
                    name: "email",
                    type: "email",
                    autocomplete: "username",
                    required: "",
                    maxlength: "320",
                  }),
                ),
            }),
            Field(h, {
              key: "password",
              props: {
                id: "owner-password",
                disabled: model.submitting,
                filled: Redacted.value(model.password).length > 0,
              },
              view: (field) =>
                field.root(h.div.pipe(sx(stylex.attrs(styles.field)))).children(
                  field.label(h.label.pipe(sx(stylex.attrs(styles.label)))).children("Password"),
                  Input(h, {
                    element: field.control(
                      h.input.pipe(
                        sx(stylex.attrs(styles.input, model.submitting && styles.inputDisabled)),
                      ),
                    ),
                    props: {
                      value: Redacted.value(model.password),
                      disabled: model.submitting,
                    },
                    onUpdate: ({ value }) =>
                      OwnerLoginMessage.UpdatedPassword({ value: Redacted.make(value) }),
                  }).attrs({
                    name: "password",
                    type: "password",
                    autocomplete: "current-password",
                    required: "",
                    maxlength: "1024",
                  }),
                ),
            }),
            h.div.pipe(sx(stylex.attrs(styles.actions))).children(
              Button(h, {
                variant: "primary",
                size: "md",
                props: {
                  type: "submit",
                  disabled: model.submitting,
                },
              }).children(LogInIcon(h, { size: 16 }), model.submitting ? "Signing in…" : "Sign in"),
            ),
            model.error !== null &&
              FeedbackBanner(h, {
                tone: "danger",
                role: "alert",
                message: authErrorMessages[model.error],
              }),
          ),
        h.p
          .pipe(sx(stylex.attrs(styles.support)))
          .children(
            "Use the owner account created from your terminal. Password recovery is available through the local owner command.",
          ),
      );
  },
});
