// Reduces the "every placeholder gradient is an identical flat rectangle"
// uniformity called out in the realism audit, without introducing any real
// or fake photographic content. Pure CSS: see the .seeded-media rule in
// app/globals.css. Deleting this file and its call sites fully reverts
// affected elements to the plain "bg-gradient-to-br" treatment.
//
// Composition is built entirely from Tailwind's own bg-gradient-to-*
// direction utilities (never a hand-rolled gradient function) — this
// Tailwind v4 build only populates --tw-gradient-stops when one of those
// utilities is present, and that variable bakes its direction in as its
// first token, so it can't be wrapped in a custom linear-gradient() call.
// Varying *which* direction utility is present is the safe way to vary
// composition without fighting Tailwind's own gradient machinery.

const DIRECTIONS = [
  "bg-gradient-to-t",
  "bg-gradient-to-tr",
  "bg-gradient-to-r",
  "bg-gradient-to-br",
  "bg-gradient-to-b",
  "bg-gradient-to-bl",
  "bg-gradient-to-l",
  "bg-gradient-to-tl",
];

function hashSeed(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

/**
 * Deterministically assigns a gradient direction + grain treatment to a
 * seeded post (or carousel item) based on its existing id, so the same item
 * always renders the same treatment everywhere it appears.
 */
export function getSeededMediaClass(seedId: string): string {
  const direction = DIRECTIONS[hashSeed(seedId) % DIRECTIONS.length];
  return `seeded-media ${direction}`;
}
