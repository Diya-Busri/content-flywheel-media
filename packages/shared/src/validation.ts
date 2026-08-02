import { isValidPhoneNumber, type CountryCode } from "libphonenumber-js/mobile";
import { z } from "zod";

import { isKnownCountryCode } from "./countries";
import { ACCOUNT_MODE_SLUGS, type AccountMode } from "./account-modes";
import { APP_EVENT_TYPES } from "./app-events";
import { GUIDANCE_CATEGORY_SLUGS } from "./ai-guidance";
import { FEED_ITEM_VISIBILITIES, LISTING_KINDS, MEDIA_TYPES, POST_FORMATS, isValidMediaCountForFormat } from "./feed";
import { POLL_RESPONSE_SLUGS, type PollResponseType } from "./poll-responses";
import { POST_PURPOSE_SLUGS, type PostPurpose } from "./post-purposes";
import { REPORT_KINDS, REPORT_REASON_SLUGS } from "./trust-safety";
import {
  GOAL_CATEGORY_SLUGS,
  GOAL_STAGES,
  GOAL_STATUSES,
  MEMORY_CATEGORIES,
  SCALAR_MEMORY_CATEGORIES,
  isKnownBudgetRangeSlug,
  isKnownGoalTypeSlug,
  isKnownIntentTypeSlug,
  isKnownObstacleTagSlug,
} from "./goals";

export const usernameSchema = z
  .string()
  .min(3, "Username must be at least 3 characters")
  .max(24, "Username must be 24 characters or fewer")
  .regex(/^[a-z0-9._]+$/i, "Usernames can only contain letters, numbers, periods and underscores");

export const displayNameSchema = z.string().min(1, "Display name is required").max(50);

export const bioSchema = z.string().max(160).optional();

/**
 * Phase 9, Task 9.1 — deliberately stricter than usernameSchema: lowercase
 * alphanumeric with single internal hyphens only, no mixed case, no
 * dots/underscores. Normalizes to lowercase before validation so a
 * caller can pass mixed-case input (e.g. derived from a display name)
 * and get a normalized slug back, matching what the database's plain
 * unique index on communities.slug expects — no lower() expression index
 * needed there, unlike profiles.username's case-insensitive uniqueness.
 */
export const communitySlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Slug must be at least 3 characters")
  .max(40, "Slug must be 40 characters or fewer")
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Slugs can only contain lowercase letters, numbers, and single hyphens");

export const communityNameSchema = z.string().trim().min(1, "Community name is required").max(100);

export const communityDescriptionSchema = z.string().max(500).optional();

/**
 * Phase 9, Task 9.3 — the composed shape create_community's future
 * caller will validate against client-side before ever reaching the
 * RPC. Field-level rules live entirely in the three schemas above; this
 * just assembles them, the same way editProfileSchema assembles its own
 * field-level schemas rather than redefining them.
 */
export const createCommunitySchema = z.object({
  name: communityNameSchema,
  slug: communitySlugSchema,
  description: communityDescriptionSchema,
});

export const challengeTitleSchema = z.string().trim().min(1, "Challenge title is required").max(100);
export const challengeDescriptionSchema = z.string().max(500).optional();
export const challengeCadenceSchema = z.enum(["daily", "weekly"]);

/**
 * The shape the create-challenge form validates before calling
 * create_challenge. The form picks a duration in days rather than raw dates
 * (no date pickers); the client turns it into starts_on = today / ends_on =
 * today + days. communityId is a route param, not user input, so it isn't
 * validated here — mirrors createPostSchema keeping communityId out of the
 * form schema.
 */
export const createChallengeSchema = z.object({
  title: challengeTitleSchema,
  description: challengeDescriptionSchema,
  cadence: challengeCadenceSchema,
  durationDays: z.number().int().min(1).max(90),
});

export const passwordSchema = z.string().min(8, "Password must be at least 8 characters");

export const postFormatSchema = z.enum(POST_FORMATS);

export const postCaptionSchema = z.string().max(2200, "Caption is too long.").optional();

/**
 * The optional purpose tag shared by posts and progress updates (Phase 7,
 * Task 7.2). Built as a custom validator over POST_PURPOSE_SLUGS
 * (post-purposes.ts's own derived slug list) rather than z.enum() —
 * z.enum() requires a literal tuple type, and POST_PURPOSE_SLUGS is
 * deliberately a widened readonly array so PostPurpose stays derived from
 * POST_PURPOSES alone, with no second hand-maintained list anywhere. See
 * post-purposes.ts's own comment on why. `.nullable().optional()` (in
 * that order, matching every other optional-enum-like field in this
 * file) means omitted and explicit null both bypass the custom check
 * entirely, exactly like z.enum(...).nullable().optional() already does
 * for stageTo below.
 */
export const postPurposeSchema = z
  .custom<PostPurpose>((value) => POST_PURPOSE_SLUGS.includes(value as PostPurpose), {
    message: "Unknown post purpose.",
  })
  .nullable()
  .optional();

/**
 * A poll response's own fixed value (Phase 10, Task 10.2) — same
 * z.custom()-over-a-derived-slug-list pattern as postPurposeSchema, for
 * the same reason (POLL_RESPONSE_SLUGS is a widened readonly array, not a
 * literal tuple, so z.enum() isn't usable here either). Deliberately
 * *not* `.nullable().optional()` like postPurposeSchema — a post's
 * purpose is an optional tag on otherwise-complete content, but a poll
 * response has no meaning without a chosen value; whichever future
 * schema composes this into an actual "respond to poll" input shape
 * should require it.
 */
export const pollResponseSchema = z.custom<PollResponseType>(
  (value) => POLL_RESPONSE_SLUGS.includes(value as PollResponseType),
  { message: "Unknown poll response." }
);

/**
 * Free text attached only to a 'feedback' poll response (Task 10.2) —
 * same trim/min/max shape as commentBodySchema, mirroring the database's
 * own poll_responses_feedback_text_consistency check constraint (which
 * this schema cannot see or enforce cross-field on its own; that
 * conditional requirement belongs to whichever future composed "respond
 * to poll" schema validates response and feedbackText together).
 * Standalone and optional at this field level, matching how
 * communityDescriptionSchema exists on its own before createCommunitySchema
 * later composes it — there is no composed poll-response schema yet,
 * since no RPC exists for one to validate input for.
 */
export const feedbackTextSchema = z
  .string()
  .trim()
  .min(1, "Feedback needs some text.")
  .max(2200, "Feedback is too long.")
  .optional();

/**
 * Task 8.4 — optional (not nullable: profiles.account_mode is NOT NULL,
 * there's no "unset" state to represent) so editProfileSchema stays
 * usable by createProfile() at sign-up, which never supplies this field
 * and doesn't need to — the database default ('personal') already covers
 * account creation; mode selection is an edit-profile-only concern.
 * Reads ACCOUNT_MODE_SLUGS directly, same z.custom() pattern as
 * postPurposeSchema, for the same reason: one canonical source, no
 * second hand-written literal tuple purely for z.enum().
 */
export const accountModeSchema = z
  .custom<AccountMode>((value) => ACCOUNT_MODE_SLUGS.includes(value as AccountMode), {
    message: "Unknown account mode.",
  })
  .optional();

export const commentBodySchema = z
  .string()
  .trim()
  .min(1, "A comment needs some text.")
  .max(2200, "Comment is too long.");

export const postMediaItemSchema = z.object({
  mediaType: z.enum(MEDIA_TYPES),
  storagePath: z.string().min(1),
  posterPath: z.string().min(1).optional(),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  durationMs: z.number().int().positive().optional(),
});

/**
 * Task 3.1's own media-item shape — extends postMediaItemSchema with a
 * required position, rather than adding position to the base schema.
 * create_progress_update (and createProgressUpdateSchema, below) still
 * follows array-order positioning with no explicit position field; adding
 * a required field to postMediaItemSchema itself would have broken that
 * caller. create_post and create_poll (Task 10.6) both consume this
 * schema — poll_media (Task 10.3) is structurally identical to post_media,
 * so no poll-specific alias was introduced.
 */
export const createPostMediaItemSchema = postMediaItemSchema.extend({
  position: z.number().int().min(0).max(9),
});

const MIN_AGE_YEARS = 13;

export const dateOfBirthSchema = z
  .string()
  .refine((value) => !Number.isNaN(Date.parse(value)), "Enter a valid date")
  .refine((value) => {
    const dob = new Date(value);
    const ageMs = Date.now() - dob.getTime();
    const ageYears = ageMs / (365.25 * 24 * 60 * 60 * 1000);
    return ageYears >= MIN_AGE_YEARS;
  }, `You must be at least ${MIN_AGE_YEARS} years old to use Zolop`);

export const countryCodeSchema = z
  .string()
  .refine((value) => isKnownCountryCode(value), "Select a country");

/** ISO 639-1/639-2 language subtag (e.g. "en", "fr", "hi"). Not user-facing
 * yet — captured from the device for future localisation. */
export const preferredLanguageSchema = z
  .string()
  .regex(/^[a-z]{2,3}$/, "Invalid language code")
  .nullable()
  .optional();

// Username selection lives in sign-up (not a separate post-confirmation
// step) so onboarding is a single flow. Availability can't be re-checked
// here (that needs a network call — see checkUsernameAvailable), only
// format; a same-name race between sign-up and the profile actually being
// created is still caught by the DB's unique index at insert time.
export const signUpSchema = z
  .object({
    email: z.string().email("Enter a valid email address"),
    password: passwordSchema,
    confirmPassword: z.string(),
    dateOfBirth: dateOfBirthSchema,
    username: usernameSchema,
    countryCode: countryCodeSchema,
    // Raw national-format digits (no dial code) — normalized to E.164
    // using `countryCode` before it's ever sent to Supabase.
    phone: z.string().optional(),
    // Combined ToS + Privacy Policy + Community Guidelines acceptance —
    // deliberately a single required checkbox, separate from marketing.
    acceptedLegalTerms: z.literal(true, {
      message: "You must accept the Terms of Service, Privacy Policy and Community Guidelines to continue",
    }),
    // Never required, never pre-selected, never blocks sign-up — see
    // superRefine below, which intentionally has no check on this field.
    marketingOptIn: z.boolean(),
  })
  .superRefine((data, ctx) => {
    if (data.password !== data.confirmPassword) {
      ctx.addIssue({
        code: "custom",
        message: "Passwords do not match",
        path: ["confirmPassword"],
      });
    }

    if (data.phone && data.phone.trim().length > 0) {
      let isValid = false;
      try {
        isValid = isValidPhoneNumber(data.phone, data.countryCode as CountryCode);
      } catch {
        isValid = false;
      }
      if (!isValid) {
        ctx.addIssue({
          code: "custom",
          message: "Enter a valid phone number",
          path: ["phone"],
        });
      }
    }
  });

// Used by the (separate, skippable) phone verification screen — phone is
// required here, unlike the optional one in signUpSchema.
export const phoneVerificationSchema = z
  .object({
    countryCode: countryCodeSchema,
    phone: z.string().min(1, "Enter a phone number"),
  })
  .superRefine((data, ctx) => {
    let isValid = false;
    try {
      isValid = isValidPhoneNumber(data.phone, data.countryCode as CountryCode);
    } catch {
      isValid = false;
    }
    if (!isValid) {
      ctx.addIssue({ code: "custom", message: "Enter a valid phone number", path: ["phone"] });
    }
  });

export const loginSchema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(1, "Enter your password"),
});

export const requestPasswordResetSchema = z.object({
  email: z.string().email("Enter a valid email address"),
});

// Used by the reset-password screen reached via a recovery email link —
// requires an already-established recovery session (see the deep-link
// handling in apps/mobile/src/lib), not a separate email/token field.
export const resetPasswordSchema = z
  .object({
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .superRefine((data, ctx) => {
    if (data.password !== data.confirmPassword) {
      ctx.addIssue({ code: "custom", message: "Passwords do not match", path: ["confirmPassword"] });
    }
  });

// Used by the change-email screen (a signed-in user only — unrelated to
// sign-up's email field). Requires confirmation the same way
// resetPasswordSchema requires confirming a new password, since a typo in
// an email address is otherwise silently unrecoverable — the confirmation
// link goes to whatever was typed, not what was intended.
export const changeEmailSchema = z
  .object({
    email: z.string().email("Enter a valid email address"),
    confirmEmail: z.string(),
  })
  .superRefine((data, ctx) => {
    if (data.email !== data.confirmEmail) {
      ctx.addIssue({ code: "custom", message: "Email addresses do not match", path: ["confirmEmail"] });
    }
  });

export const usernameSetupSchema = z.object({
  username: usernameSchema,
});

export const otpCodeSchema = z.string().regex(/^\d{6}$/, "Enter the 6-digit code");

export const editProfileSchema = z.object({
  displayName: displayNameSchema,
  bio: bioSchema,
  isPrivate: z.boolean(),
  accountMode: accountModeSchema,
});

const PROFILE_LINK_ALLOWED_PROTOCOLS = new Set(["http:", "https:"]);

/**
 * Stricter than the bare `z.string().url()` used elsewhere (e.g.
 * createRecommendationSchema's linkUrl) — profile links are rendered as a
 * tap-to-open affordance on someone else's profile, so the scheme
 * allowlist is enforced here, not left to whatever a URL parser happens to
 * accept. Rejects `javascript:`/`data:`/anything but http(s) explicitly,
 * and normalizes (trims, lowercases scheme+host) before storage so the
 * same link never round-trips into two different-looking strings.
 */
export const profileLinkUrlSchema = z
  .string()
  .trim()
  .min(1, "Enter a URL")
  .max(500, "URL is too long")
  .transform((value, ctx) => {
    let parsed: URL;
    try {
      parsed = new URL(value);
    } catch {
      ctx.addIssue({ code: "custom", message: "Enter a valid link (starting with http:// or https://)" });
      return z.NEVER;
    }
    if (!PROFILE_LINK_ALLOWED_PROTOCOLS.has(parsed.protocol)) {
      ctx.addIssue({ code: "custom", message: "Links must start with http:// or https://" });
      return z.NEVER;
    }
    parsed.protocol = parsed.protocol.toLowerCase();
    parsed.hostname = parsed.hostname.toLowerCase();
    return parsed.toString();
  });

export const profileLinkLabelSchema = z
  .string()
  .trim()
  .max(60, "Label is too long")
  .optional()
  .transform((value) => (value && value.length > 0 ? value : undefined));

export const profileLinkSchema = z.object({
  url: profileLinkUrlSchema,
  label: profileLinkLabelSchema,
});

export const createPostSchema = z
  .object({
    format: postFormatSchema,
    caption: postCaptionSchema,
    media: z.array(createPostMediaItemSchema).max(10).default([]),
    purpose: postPurposeSchema,
    // Phase 9, Task 9.4 — optional, infrastructure only: no UI sets this
    // yet. Membership is validated server-side by create_post itself
    // (is_community_member), not here — this is only a UUID shape check.
    // Nullable and optional, matching postPurposeSchema's own convention,
    // so callers can uniformly pass `params.communityId ?? null`.
    communityId: z.string().uuid().nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (!isValidMediaCountForFormat(data.format, data.media.length)) {
      ctx.addIssue({ code: "custom", message: "Media count doesn't match the selected format", path: ["media"] });
    }
  });

/**
 * Task 10.6 — the smallest approved interpretation of poll "Owner tools":
 * a create_poll caller's input shape. question mirrors listingTitleSchema's
 * own bounds (1-120 chars), matching polls.question's own check
 * constraint exactly. media reuses createPostMediaItemSchema verbatim —
 * see that schema's own updated comment.
 */
export const pollQuestionSchema = z.string().min(1, "A poll needs a question").max(120, "Question is too long");

export const createPollSchema = z.object({
  question: pollQuestionSchema,
  media: z.array(createPostMediaItemSchema).max(10).default([]),
});

/**
 * Task 10.9 — the composed input shape respond_to_poll's caller validates
 * client-side, assembling pollResponseSchema and feedbackTextSchema
 * exactly as each schema's own comment anticipated ("whichever future
 * schema composes this into an actual 'respond to poll' input shape"),
 * mirroring createCommunitySchema's own "assemble existing field-level
 * schemas" pattern. The superRefine mirrors poll_responses'
 * poll_responses_feedback_text_consistency check constraint: feedbackText
 * required only when response is 'feedback'.
 */
export const respondToPollSchema = z
  .object({
    response: pollResponseSchema,
    feedbackText: feedbackTextSchema,
  })
  .superRefine((data, ctx) => {
    if (data.response === "feedback" && !data.feedbackText?.trim()) {
      ctx.addIssue({ code: "custom", message: "Feedback needs some text.", path: ["feedbackText"] });
    }
    if (data.response !== "feedback" && data.feedbackText) {
      ctx.addIssue({
        code: "custom",
        message: "Feedback text is only valid for a feedback response.",
        path: ["feedbackText"],
      });
    }
  });

// Reuses postMediaItemSchema — progress_update_media is structurally
// identical to post_media, see the Progress Update architecture plan.
export const createProgressUpdateSchema = z
  .object({
    body: z.string().min(1, "A progress update needs some text").max(2200),
    userGoalId: z.string().nullable().optional(),
    // Resolved client-side (packages/shared/src/goals.ts's getGoalType())
    // and stored as a denormalized snapshot — user_goals' own SELECT RLS
    // is self-only, so this can't be resolved server-side for other
    // viewers. See create_progress_update's migration comment.
    goalLabel: z.string().max(80).nullable().optional(),
    stageTo: z.enum(GOAL_STAGES).nullable().optional(),
    media: z.array(postMediaItemSchema).max(10).default([]),
    purpose: postPurposeSchema,
    // Optional link tagging this update as a log entry for a community
    // challenge (set only when composing from a challenge's "Log today").
    challengeId: z.string().uuid().nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.stageTo && !data.userGoalId) {
      ctx.addIssue({ code: "custom", message: "A stage change needs a linked goal", path: ["stageTo"] });
    }
  });

// No user_goal_id/media array — a recommendation targets a goal category
// (who it's useful for), not the author's own linked goal, and carries at
// most one plain image, not a post_media-style list. See the Recommendation
// architecture plan for why these differ from createProgressUpdateSchema.
export const createRecommendationSchema = z.object({
  title: z.string().min(1, "A recommendation needs a title").max(120),
  reason: z.string().min(1, "A recommendation needs a reason it was useful").max(2200),
  linkUrl: z.string().url("Link must be a valid URL").nullable().optional(),
  goalCategory: z.enum(GOAL_CATEGORY_SLUGS).nullable().optional(),
});

// Shared by both Opportunity and Help Request — one validation
// implementation for both kinds, matching create_feed_listing's own single
// (internally branching) RPC. See LISTING_KINDS's comment for why the two
// kinds share this instead of each getting its own schema.
export const listingTitleSchema = z.string().min(1, "This needs a title").max(120);
export const listingDescriptionSchema = z.string().min(1, "This needs a description").max(2200);

export const createFeedListingSchema = z.object({
  kind: z.enum(LISTING_KINDS),
  title: listingTitleSchema,
  description: listingDescriptionSchema,
  linkUrl: z.string().url("Link must be a valid URL").nullable().optional(),
  goalCategory: z.enum(GOAL_CATEGORY_SLUGS).nullable().optional(),
  visibility: z.enum(FEED_ITEM_VISIBILITIES),
});

// Goal model ------------------------------------------------------------

export const goalStatusSchema = z.enum(GOAL_STATUSES);
export const goalStageSchema = z.enum(GOAL_STAGES);

export const userGoalInputSchema = z
  .object({
    goalTypeSlug: z.string().nullable().optional(),
    customLabel: z.string().max(80).nullable().optional(),
  })
  .superRefine((data, ctx) => {
    const hasType = Boolean(data.goalTypeSlug);
    const hasLabel = Boolean(data.customLabel?.trim());
    if (!hasType && !hasLabel) {
      ctx.addIssue({ code: "custom", message: "Choose a goal or describe your own", path: ["customLabel"] });
    }
    if (hasType && !isKnownGoalTypeSlug(data.goalTypeSlug as string)) {
      ctx.addIssue({ code: "custom", message: "Unknown goal type", path: ["goalTypeSlug"] });
    }
  });

export const obstacleInputSchema = z
  .object({
    userGoalId: z.string(),
    tagSlug: z.string().nullable().optional(),
    note: z.string().max(280).nullable().optional(),
  })
  .superRefine((data, ctx) => {
    const hasTag = Boolean(data.tagSlug);
    const hasNote = Boolean(data.note?.trim());
    if (!hasTag && !hasNote) {
      ctx.addIssue({ code: "custom", message: "Choose a tag or describe the obstacle", path: ["note"] });
    }
    if (hasTag && !isKnownObstacleTagSlug(data.tagSlug as string)) {
      ctx.addIssue({ code: "custom", message: "Unknown obstacle tag", path: ["tagSlug"] });
    }
  });

export const intentInputSchema = z
  .object({
    userGoalId: z.string().nullable().optional(),
    intentSlug: z.string().nullable().optional(),
    customText: z.string().max(140).nullable().optional(),
  })
  .superRefine((data, ctx) => {
    const hasSlug = Boolean(data.intentSlug);
    const hasText = Boolean(data.customText?.trim());
    if (!hasSlug && !hasText) {
      ctx.addIssue({ code: "custom", message: "Choose an option or describe what you need", path: ["customText"] });
    }
    if (hasSlug && !isKnownIntentTypeSlug(data.intentSlug as string)) {
      ctx.addIssue({ code: "custom", message: "Unknown intent", path: ["intentSlug"] });
    }
  });

// Structured user memory --------------------------------------------------

export const memoryCategorySchema = z.enum(MEMORY_CATEGORIES);

export const budgetRangeSchema = z.string().refine(isKnownBudgetRangeSlug, "Select a budget range");

export const memoryEntryInputSchema = z
  .object({
    category: memoryCategorySchema,
    key: z.string().min(1).max(60),
    value: z.string().min(1).max(280),
  })
  .superRefine((data, ctx) => {
    const isScalar = (SCALAR_MEMORY_CATEGORIES as readonly string[]).includes(data.category);
    if (isScalar && data.key !== data.category) {
      ctx.addIssue({
        code: "custom",
        message: "This field's key must match its category",
        path: ["key"],
      });
    }
    if (data.category === "budget_range" && !isKnownBudgetRangeSlug(data.value)) {
      ctx.addIssue({ code: "custom", message: "Select a budget range", path: ["value"] });
    }
  });

// Consent ------------------------------------------------------------------

export const contentAnalysisConsentInputSchema = z.object({
  granted: z.boolean(),
});

export const contentFlywheelConsentInputSchema = z.object({
  granted: z.boolean(),
});

// AI guidance -------------------------------------------------------------
//
// One-shot request only — no id, no thread, nothing to identify a prior
// request by, matching the feature's explicit no-persistence scope (see
// supabase/functions/ai-guidance's own comment).

export const askGuidanceSchema = z.object({
  category: z.enum(GUIDANCE_CATEGORY_SLUGS),
  question: z.string().trim().max(500, "Keep your question under 500 characters.").optional(),
});

// Reporting -----------------------------------------------------------------
//
// Deliberately independent of blocking — see trust-safety.ts's header
// comment. One schema for all three report kinds, matching create_report's
// own single-RPC shape.

export const createReportSchema = z.object({
  kind: z.enum(REPORT_KINDS),
  targetId: z.string(),
  reason: z.enum(REPORT_REASON_SLUGS),
  details: z.string().trim().max(1000, "Keep details under 1000 characters.").optional(),
});

// App events (Phase 12, Task 12.1) -----------------------------------------
//
// Client-side shape check only — record_app_event's own check constraint
// on event_type is the actual, authoritative validation (this schema
// exists so a bad call fails fast in the client before the round trip,
// same posture as every other RPC-input schema in this file).

export const recordAppEventSchema = z.object({
  eventType: z.enum(APP_EVENT_TYPES),
  feedItemId: z.string().uuid().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export type SignUpInput = z.infer<typeof signUpSchema>;
export type PhoneVerificationInput = z.infer<typeof phoneVerificationSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type ChangeEmailInput = z.infer<typeof changeEmailSchema>;
export type UsernameSetupInput = z.infer<typeof usernameSetupSchema>;
export type EditProfileInput = z.infer<typeof editProfileSchema>;
export type CreatePostInput = z.infer<typeof createPostSchema>;
export type CreatePollInput = z.infer<typeof createPollSchema>;
export type RespondToPollInput = z.infer<typeof respondToPollSchema>;
export type CreateProgressUpdateInput = z.infer<typeof createProgressUpdateSchema>;
export type CreateFeedListingInput = z.infer<typeof createFeedListingSchema>;
export type UserGoalInput = z.infer<typeof userGoalInputSchema>;
export type ObstacleInput = z.infer<typeof obstacleInputSchema>;
export type IntentInput = z.infer<typeof intentInputSchema>;
export type MemoryEntryInput = z.infer<typeof memoryEntryInputSchema>;
export type ContentAnalysisConsentInput = z.infer<typeof contentAnalysisConsentInputSchema>;
export type ContentFlywheelConsentInput = z.infer<typeof contentFlywheelConsentInputSchema>;
export type RecordAppEventInput = z.infer<typeof recordAppEventSchema>;
export type AskGuidanceInput = z.infer<typeof askGuidanceSchema>;
export type CreateReportInput = z.infer<typeof createReportSchema>;
