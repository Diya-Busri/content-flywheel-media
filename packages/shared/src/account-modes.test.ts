import { describe, expect, it } from "vitest";

import { ACCOUNT_MODE_SLUGS, ACCOUNT_MODES, supportsBrandLogo } from "./account-modes";

describe("account mode taxonomy", () => {
  it("has exactly the three expected slugs, in order", () => {
    expect(ACCOUNT_MODES.map((mode) => mode.slug)).toEqual(["personal", "creator", "business"]);
  });

  it("has the expected label for every slug", () => {
    const labelBySlug = Object.fromEntries(ACCOUNT_MODES.map((mode) => [mode.slug, mode.label]));
    expect(labelBySlug).toEqual({
      personal: "Personal",
      creator: "Creator",
      business: "Business",
    });
  });

  it("has unique slugs", () => {
    const slugs = ACCOUNT_MODES.map((mode) => mode.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it("derives ACCOUNT_MODE_SLUGS from ACCOUNT_MODES rather than a second independent list", () => {
    expect(ACCOUNT_MODE_SLUGS).toEqual(ACCOUNT_MODES.map((mode) => mode.slug));
  });
});

describe("supportsBrandLogo", () => {
  it("returns false for personal", () => {
    expect(supportsBrandLogo("personal")).toBe(false);
  });

  it("returns true for creator", () => {
    expect(supportsBrandLogo("creator")).toBe(true);
  });

  it("returns true for business", () => {
    expect(supportsBrandLogo("business")).toBe(true);
  });
});
