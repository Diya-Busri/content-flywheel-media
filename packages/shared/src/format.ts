/**
 * Display-format utilities shared across web and mobile.
 *
 * First shared runtime-logic extraction of the web/mobile convergence
 * programme. `formatCount` had been independently duplicated four times —
 * three byte-identical copies in the mobile feed components (engagement-row,
 * bookmark-comment-row, video-engagement-rail) and one in the web prototype
 * (apps/web/lib/utils.ts). The mobile implementation is preserved verbatim
 * here as the canonical one: it is the behaviour shipping in the real,
 * backend-wired product, whereas the web copy lived in the mock-data
 * prototype. Pure functions only — no React, DOM, or React Native — so both
 * platforms import them unchanged.
 */

/**
 * Compact engagement/count formatting: `950` → "950", `1_050` → "1K",
 * `1_500` → "1.5K", `2_300_000` → "2.3M". Below 1,000 the exact number is
 * shown; in the thousands a single decimal appears only when it carries
 * information (remainder ≥ 100); millions always show one decimal.
 */
export function formatCount(count: number): string {
  if (count < 1000) return String(count);
  if (count < 1_000_000) return `${(count / 1000).toFixed(count % 1000 >= 100 ? 1 : 0)}K`;
  return `${(count / 1_000_000).toFixed(1)}M`;
}
