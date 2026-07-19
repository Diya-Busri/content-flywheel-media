import { describe, expect, it } from "vitest";

import {
  BUDGET_RANGES,
  GOAL_TYPES,
  INTENT_TYPES,
  MEMORY_CATEGORIES,
  OBSTACLE_TAGS,
  SCALAR_MEMORY_CATEGORIES,
  getGoalType,
  isKnownBudgetRangeSlug,
  isKnownGoalTypeSlug,
  isKnownIntentTypeSlug,
  isKnownObstacleTagSlug,
  isSensitiveGoalTypeSlug,
} from "./goals";

function slugsOf(list: readonly { slug: string }[]): string[] {
  return list.map((item) => item.slug);
}

describe("goal configuration consistency", () => {
  it("has unique slugs within each configuration list", () => {
    for (const list of [GOAL_TYPES, OBSTACLE_TAGS, INTENT_TYPES, BUDGET_RANGES]) {
      const slugs = slugsOf(list);
      expect(new Set(slugs).size).toBe(slugs.length);
    }
  });

  it("includes a first-class hobby option that is never sensitive", () => {
    const hobby = getGoalType("enjoy_and_share_content");
    expect(hobby).not.toBeNull();
    expect(hobby?.isSensitive).toBe(false);
  });

  it("flags the fitness/wellbeing goal as sensitive per the health-safeguard requirement", () => {
    expect(isSensitiveGoalTypeSlug("improve_fitness_or_wellbeing")).toBe(true);
  });

  it("does not contain a literal weight-loss goal — replaced by broader wellbeing wording", () => {
    const labels = GOAL_TYPES.map((goalType) => goalType.label.toLowerCase());
    expect(labels.some((label) => label.includes("lose weight"))).toBe(false);
  });

  it("treats unknown slugs as not sensitive rather than throwing", () => {
    expect(isSensitiveGoalTypeSlug("not-a-real-goal")).toBe(false);
    expect(getGoalType("not-a-real-goal")).toBeNull();
  });

  it("recognises every configured slug via the isKnown* helpers", () => {
    for (const slug of slugsOf(GOAL_TYPES)) expect(isKnownGoalTypeSlug(slug)).toBe(true);
    for (const slug of slugsOf(OBSTACLE_TAGS)) expect(isKnownObstacleTagSlug(slug)).toBe(true);
    for (const slug of slugsOf(INTENT_TYPES)) expect(isKnownIntentTypeSlug(slug)).toBe(true);
    for (const slug of slugsOf(BUDGET_RANGES)) expect(isKnownBudgetRangeSlug(slug)).toBe(true);
  });

  it("rejects unrecognised slugs via the isKnown* helpers", () => {
    expect(isKnownGoalTypeSlug("bogus")).toBe(false);
    expect(isKnownObstacleTagSlug("bogus")).toBe(false);
    expect(isKnownIntentTypeSlug("bogus")).toBe(false);
    expect(isKnownBudgetRangeSlug("bogus")).toBe(false);
  });

  it("only marks genuinely scalar categories in SCALAR_MEMORY_CATEGORIES", () => {
    for (const category of SCALAR_MEMORY_CATEGORIES) {
      expect(MEMORY_CATEGORIES as readonly string[]).toContain(category);
    }
    // These are explicitly multi-value categories, not scalar.
    expect(SCALAR_MEMORY_CATEGORIES).not.toContain("skill");
    expect(SCALAR_MEMORY_CATEGORIES).not.toContain("interest");
  });
});
