import { describe, expect, it } from "vitest";

import {
  contentAnalysisConsentInputSchema,
  intentInputSchema,
  memoryEntryInputSchema,
  obstacleInputSchema,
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
