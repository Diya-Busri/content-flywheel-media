import { describe, expect, it } from "vitest";

import { formatCount } from "./format";

describe("formatCount", () => {
  it("shows the exact number below 1,000", () => {
    expect(formatCount(0)).toBe("0");
    expect(formatCount(1)).toBe("1");
    expect(formatCount(999)).toBe("999");
  });

  it("formats thousands, adding a decimal only when the remainder is >= 100", () => {
    expect(formatCount(1000)).toBe("1K");
    expect(formatCount(1050)).toBe("1K"); // remainder 50 < 100 -> no decimal
    expect(formatCount(1500)).toBe("1.5K");
    expect(formatCount(12_040)).toBe("12K"); // remainder 40 < 100 -> no decimal
    expect(formatCount(12_345)).toBe("12.3K");
  });

  it("formats millions with a single decimal", () => {
    expect(formatCount(1_000_000)).toBe("1.0M");
    expect(formatCount(2_300_000)).toBe("2.3M");
    expect(formatCount(15_000_000)).toBe("15.0M");
  });
});
