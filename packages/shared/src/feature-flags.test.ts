import { describe, expect, it } from "vitest";

import { FEATURE_FLAGS, isFeatureEnabled } from "./feature-flags";

// Flags that have been deliberately shipped (flipped true for everyone,
// not just left on after a live-verification pass) are exempted from the
// "defaults to disabled" check below. Add a flag here only when its
// feature has genuinely shipped — this list is not a substitute for
// reverting a flag after temporary testing.
const SHIPPED_FLAGS: (keyof typeof FEATURE_FLAGS)[] = [
  "profile_customisation_v1",
  "video_posts_v1",
  "video_feed_v1",
  "goal_personalisation_v1",
  "weekly_review_v1",
  "communities_v1",
];

describe("isFeatureEnabled", () => {
  it("defaults every non-shipped flag to disabled", () => {
    for (const flag of Object.keys(FEATURE_FLAGS) as (keyof typeof FEATURE_FLAGS)[]) {
      if (SHIPPED_FLAGS.includes(flag)) continue;
      expect(isFeatureEnabled(flag)).toBe(false);
    }
  });

  it("keeps every shipped flag enabled", () => {
    for (const flag of SHIPPED_FLAGS) {
      expect(isFeatureEnabled(flag)).toBe(true);
    }
  });

  it("returns the flag's exact configured value", () => {
    expect(isFeatureEnabled("profile_customisation_v1")).toBe(FEATURE_FLAGS.profile_customisation_v1);
  });
});
