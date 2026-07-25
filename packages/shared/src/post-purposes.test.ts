import { describe, expect, it } from "vitest";

import { POST_PURPOSE_SLUGS, POST_PURPOSES } from "./post-purposes";

describe("post purpose taxonomy", () => {
  it("has exactly the five expected slugs, in order", () => {
    expect(POST_PURPOSES.map((purpose) => purpose.slug)).toEqual([
      "idea",
      "update",
      "milestone",
      "question",
      "showcase",
    ]);
  });

  it("has the expected label for every slug", () => {
    const labelBySlug = Object.fromEntries(POST_PURPOSES.map((purpose) => [purpose.slug, purpose.label]));
    expect(labelBySlug).toEqual({
      idea: "Idea",
      update: "Update",
      milestone: "Milestone",
      question: "Question",
      showcase: "Showcase",
    });
  });

  it("has unique slugs", () => {
    const slugs = POST_PURPOSES.map((purpose) => purpose.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it("keeps 'idea' present for Phase 10 (Worldwide Idea Polls) compatibility", () => {
    expect(POST_PURPOSES.some((purpose) => purpose.slug === "idea")).toBe(true);
  });

  it("derives POST_PURPOSE_SLUGS from POST_PURPOSES rather than a second independent list", () => {
    expect(POST_PURPOSE_SLUGS).toEqual(POST_PURPOSES.map((purpose) => purpose.slug));
  });
});
