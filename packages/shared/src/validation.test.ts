import { describe, expect, it } from "vitest";

import {
  communityDescriptionSchema,
  communityNameSchema,
  communitySlugSchema,
  contentAnalysisConsentInputSchema,
  createCommunitySchema,
  createPollSchema,
  createPostSchema,
  editProfileSchema,
  feedbackTextSchema,
  intentInputSchema,
  memoryEntryInputSchema,
  obstacleInputSchema,
  pollResponseSchema,
  respondToPollSchema,
  userGoalInputSchema,
} from "./validation";

describe("userGoalInputSchema", () => {
  it("accepts a known goal type slug with no custom label", () => {
    const result = userGoalInputSchema.safeParse({ goalTypeSlug: "grow_audience", customLabel: null });
    expect(result.success).toBe(true);
  });

  it("accepts a custom label with no goal type slug", () => {
    const result = userGoalInputSchema.safeParse({ goalTypeSlug: null, customLabel: "Sell my first print run" });
    expect(result.success).toBe(true);
  });

  it("rejects when neither a goal type nor a custom label is provided", () => {
    const result = userGoalInputSchema.safeParse({ goalTypeSlug: null, customLabel: null });
    expect(result.success).toBe(false);
  });

  it("rejects an unrecognised goal type slug", () => {
    const result = userGoalInputSchema.safeParse({ goalTypeSlug: "not_a_real_goal", customLabel: null });
    expect(result.success).toBe(false);
  });
});

describe("obstacleInputSchema", () => {
  const userGoalId = "11111111-1111-1111-1111-111111111111";

  it("accepts a known tag with no note", () => {
    const result = obstacleInputSchema.safeParse({ userGoalId, tagSlug: "funding", note: null });
    expect(result.success).toBe(true);
  });

  it("accepts a freeform note with no tag", () => {
    const result = obstacleInputSchema.safeParse({ userGoalId, tagSlug: null, note: "Can't find a printer" });
    expect(result.success).toBe(true);
  });

  it("rejects when neither a tag nor a note is provided", () => {
    const result = obstacleInputSchema.safeParse({ userGoalId, tagSlug: null, note: null });
    expect(result.success).toBe(false);
  });

  it("rejects an unrecognised tag slug", () => {
    const result = obstacleInputSchema.safeParse({ userGoalId, tagSlug: "not_a_real_tag", note: null });
    expect(result.success).toBe(false);
  });
});

describe("intentInputSchema", () => {
  it("accepts a known intent slug", () => {
    const result = intentInputSchema.safeParse({ userGoalId: null, intentSlug: "need_feedback", customText: null });
    expect(result.success).toBe(true);
  });

  it("accepts freeform custom text with no slug", () => {
    const result = intentInputSchema.safeParse({
      userGoalId: null,
      intentSlug: null,
      customText: "I need someone to review my pricing",
    });
    expect(result.success).toBe(true);
  });

  it("rejects when neither a slug nor custom text is provided", () => {
    const result = intentInputSchema.safeParse({ userGoalId: null, intentSlug: null, customText: null });
    expect(result.success).toBe(false);
  });

  it("rejects an unrecognised intent slug", () => {
    const result = intentInputSchema.safeParse({ userGoalId: null, intentSlug: "not_a_real_intent", customText: null });
    expect(result.success).toBe(false);
  });
});

describe("memoryEntryInputSchema", () => {
  it("requires a scalar category's key to equal the category name", () => {
    const valid = memoryEntryInputSchema.safeParse({ category: "availability", key: "availability", value: "10hrs/week" });
    expect(valid.success).toBe(true);

    const invalid = memoryEntryInputSchema.safeParse({ category: "availability", key: "something_else", value: "10hrs/week" });
    expect(invalid.success).toBe(false);
  });

  it("allows a multi-value category's key to be any specific item", () => {
    const result = memoryEntryInputSchema.safeParse({ category: "skill", key: "photography", value: "photography" });
    expect(result.success).toBe(true);
  });

  it("requires a budget_range value to be a known bucket, not an arbitrary figure", () => {
    const valid = memoryEntryInputSchema.safeParse({ category: "budget_range", key: "budget_range", value: "under_500" });
    expect(valid.success).toBe(true);

    const invalid = memoryEntryInputSchema.safeParse({ category: "budget_range", key: "budget_range", value: "$4,213.50" });
    expect(invalid.success).toBe(false);
  });
});

describe("contentAnalysisConsentInputSchema", () => {
  it("accepts a boolean grant value", () => {
    expect(contentAnalysisConsentInputSchema.safeParse({ granted: true }).success).toBe(true);
    expect(contentAnalysisConsentInputSchema.safeParse({ granted: false }).success).toBe(true);
  });

  it("rejects a non-boolean value", () => {
    expect(contentAnalysisConsentInputSchema.safeParse({ granted: "yes" }).success).toBe(false);
  });
});

describe("editProfileSchema", () => {
  const base = { displayName: "Zolop User", bio: "hello", isPrivate: false };

  it("accepts each of the three valid account modes", () => {
    for (const accountMode of ["personal", "creator", "business"] as const) {
      expect(editProfileSchema.safeParse({ ...base, accountMode }).success).toBe(true);
    }
  });

  it("rejects an unrecognised account mode", () => {
    const result = editProfileSchema.safeParse({ ...base, accountMode: "admin" });
    expect(result.success).toBe(false);
  });

  it("remains valid when accountMode is omitted — createProfile()'s sign-up call never supplies it", () => {
    const result = editProfileSchema.safeParse(base);
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.accountMode).toBeUndefined();
  });
});

describe("communitySlugSchema", () => {
  it("accepts a lowercase, hyphenated slug", () => {
    expect(communitySlugSchema.safeParse("indie-hackers").success).toBe(true);
  });

  it("normalizes mixed-case input to lowercase", () => {
    const result = communitySlugSchema.safeParse("Indie-Hackers");
    expect(result.success).toBe(true);
    if (result.success) expect(result.data).toBe("indie-hackers");
  });

  it("rejects underscores, dots, and spaces", () => {
    expect(communitySlugSchema.safeParse("indie_hackers").success).toBe(false);
    expect(communitySlugSchema.safeParse("indie.hackers").success).toBe(false);
    expect(communitySlugSchema.safeParse("indie hackers").success).toBe(false);
  });

  it("rejects leading, trailing, and doubled hyphens", () => {
    expect(communitySlugSchema.safeParse("-indie-hackers").success).toBe(false);
    expect(communitySlugSchema.safeParse("indie-hackers-").success).toBe(false);
    expect(communitySlugSchema.safeParse("indie--hackers").success).toBe(false);
  });

  it("rejects a slug shorter than 3 characters", () => {
    expect(communitySlugSchema.safeParse("ab").success).toBe(false);
  });

  it("rejects a slug longer than 40 characters", () => {
    expect(communitySlugSchema.safeParse("a".repeat(41)).success).toBe(false);
  });

  it("accepts the 3- and 40-character boundaries", () => {
    expect(communitySlugSchema.safeParse("abc").success).toBe(true);
    expect(communitySlugSchema.safeParse("a".repeat(40)).success).toBe(true);
  });
});

describe("communityNameSchema", () => {
  it("accepts a normal name", () => {
    expect(communityNameSchema.safeParse("Indie Hackers").success).toBe(true);
  });

  it("rejects an empty or whitespace-only name", () => {
    expect(communityNameSchema.safeParse("").success).toBe(false);
    expect(communityNameSchema.safeParse("   ").success).toBe(false);
  });

  it("rejects a name longer than 100 characters", () => {
    expect(communityNameSchema.safeParse("a".repeat(101)).success).toBe(false);
  });
});

describe("communityDescriptionSchema", () => {
  it("accepts an omitted description", () => {
    expect(communityDescriptionSchema.safeParse(undefined).success).toBe(true);
  });

  it("rejects a description longer than 500 characters", () => {
    expect(communityDescriptionSchema.safeParse("a".repeat(501)).success).toBe(false);
  });
});

describe("createCommunitySchema", () => {
  it("accepts a valid name, slug, and description", () => {
    const result = createCommunitySchema.safeParse({
      name: "Indie Hackers",
      slug: "indie-hackers",
      description: "A community for indie hackers.",
    });
    expect(result.success).toBe(true);
  });

  it("accepts an omitted description", () => {
    const result = createCommunitySchema.safeParse({ name: "Indie Hackers", slug: "indie-hackers" });
    expect(result.success).toBe(true);
  });

  it("normalizes the slug to lowercase within the composed shape", () => {
    const result = createCommunitySchema.safeParse({ name: "Indie Hackers", slug: "Indie-Hackers" });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.slug).toBe("indie-hackers");
  });

  it("rejects a missing name", () => {
    const result = createCommunitySchema.safeParse({ slug: "indie-hackers" });
    expect(result.success).toBe(false);
  });

  it("rejects an invalid slug", () => {
    const result = createCommunitySchema.safeParse({ name: "Indie Hackers", slug: "not_a_valid_slug" });
    expect(result.success).toBe(false);
  });
});

describe("createPostSchema — communityId (Task 9.4)", () => {
  const base = { format: "text" as const, caption: "hello" };

  it("accepts a valid UUID communityId", () => {
    const result = createPostSchema.safeParse({ ...base, communityId: "11111111-1111-1111-1111-111111111111" });
    expect(result.success).toBe(true);
  });

  it("accepts an omitted communityId", () => {
    const result = createPostSchema.safeParse(base);
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.communityId).toBeUndefined();
  });

  it("accepts an explicit null communityId", () => {
    const result = createPostSchema.safeParse({ ...base, communityId: null });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.communityId).toBeNull();
  });

  it("rejects a malformed communityId", () => {
    const result = createPostSchema.safeParse({ ...base, communityId: "not-a-uuid" });
    expect(result.success).toBe(false);
  });
});

describe("createPostSchema — caption max length message (F3, Year 1.5 frontend audit)", () => {
  it("rejects a caption over 2200 characters with a friendly message", () => {
    const result = createPostSchema.safeParse({ format: "text", caption: "a".repeat(2201) });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe("Caption is too long.");
    }
  });

  it("accepts a caption at exactly the 2200 character limit", () => {
    const result = createPostSchema.safeParse({ format: "text", caption: "a".repeat(2200) });
    expect(result.success).toBe(true);
  });
});

describe("pollResponseSchema", () => {
  it("accepts each of the four fixed response values", () => {
    for (const response of ["yes", "maybe", "no", "feedback"] as const) {
      expect(pollResponseSchema.safeParse(response).success).toBe(true);
    }
  });

  it("rejects an unrecognised response value", () => {
    expect(pollResponseSchema.safeParse("strongly_agree").success).toBe(false);
  });

  it("rejects an omitted value — unlike postPurposeSchema, a response is not optional", () => {
    expect(pollResponseSchema.safeParse(undefined).success).toBe(false);
  });
});

describe("createPollSchema", () => {
  it("accepts a bare question with no media", () => {
    const result = createPollSchema.safeParse({ question: "Should I launch this week?" });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.media).toEqual([]);
  });

  it("accepts the 1-character and 120-character question boundaries", () => {
    expect(createPollSchema.safeParse({ question: "a" }).success).toBe(true);
    expect(createPollSchema.safeParse({ question: "a".repeat(120) }).success).toBe(true);
  });

  it("rejects an empty question", () => {
    expect(createPollSchema.safeParse({ question: "" }).success).toBe(false);
  });

  it("rejects a question longer than 120 characters", () => {
    expect(createPollSchema.safeParse({ question: "a".repeat(121) }).success).toBe(false);
  });

  it("rejects an omitted question", () => {
    expect(createPollSchema.safeParse({}).success).toBe(false);
  });

  it("accepts a valid single media item — reusing createPostMediaItemSchema's shape", () => {
    const result = createPollSchema.safeParse({
      question: "Which logo?",
      media: [{ position: 0, mediaType: "image", storagePath: "u/p/poll/image.jpg", width: 800, height: 600 }],
    });
    expect(result.success).toBe(true);
  });

  it("rejects a media item missing a required field", () => {
    const result = createPollSchema.safeParse({
      question: "Which logo?",
      media: [{ position: 0, mediaType: "image" }],
    });
    expect(result.success).toBe(false);
  });

  it("rejects more than 10 media items", () => {
    const media = Array.from({ length: 11 }, (_, i) => ({
      position: i,
      mediaType: "image" as const,
      storagePath: `u/p/poll/${i}.jpg`,
    }));
    expect(createPollSchema.safeParse({ question: "Which one?", media }).success).toBe(false);
  });
});

describe("respondToPollSchema", () => {
  it("accepts a plain yes/maybe/no response with no feedback text", () => {
    for (const response of ["yes", "maybe", "no"] as const) {
      expect(respondToPollSchema.safeParse({ response }).success).toBe(true);
    }
  });

  it("accepts a feedback response with feedback text", () => {
    const result = respondToPollSchema.safeParse({ response: "feedback", feedbackText: "This would help a lot." });
    expect(result.success).toBe(true);
  });

  it("rejects a feedback response with no feedback text", () => {
    expect(respondToPollSchema.safeParse({ response: "feedback" }).success).toBe(false);
  });

  it("rejects a feedback response with whitespace-only feedback text", () => {
    expect(respondToPollSchema.safeParse({ response: "feedback", feedbackText: "   " }).success).toBe(false);
  });

  it("rejects feedback text attached to a non-feedback response", () => {
    expect(respondToPollSchema.safeParse({ response: "yes", feedbackText: "Not applicable here." }).success).toBe(false);
  });

  it("rejects an unknown response value", () => {
    expect(respondToPollSchema.safeParse({ response: "strongly_agree" }).success).toBe(false);
  });

  it("rejects an omitted response", () => {
    expect(respondToPollSchema.safeParse({}).success).toBe(false);
  });
});

describe("feedbackTextSchema", () => {
  it("accepts non-empty text", () => {
    const result = feedbackTextSchema.safeParse("This would help me a lot.");
    expect(result.success).toBe(true);
  });

  it("trims surrounding whitespace", () => {
    const result = feedbackTextSchema.safeParse("  trimmed  ");
    expect(result.success).toBe(true);
    if (result.success) expect(result.data).toBe("trimmed");
  });

  it("accepts an omitted value", () => {
    const result = feedbackTextSchema.safeParse(undefined);
    expect(result.success).toBe(true);
    if (result.success) expect(result.data).toBeUndefined();
  });

  it("rejects an empty or whitespace-only string", () => {
    expect(feedbackTextSchema.safeParse("").success).toBe(false);
    expect(feedbackTextSchema.safeParse("   ").success).toBe(false);
  });

  it("rejects text longer than 2200 characters", () => {
    expect(feedbackTextSchema.safeParse("a".repeat(2201)).success).toBe(false);
  });

  it("accepts the 2200-character boundary", () => {
    expect(feedbackTextSchema.safeParse("a".repeat(2200)).success).toBe(true);
  });
});
