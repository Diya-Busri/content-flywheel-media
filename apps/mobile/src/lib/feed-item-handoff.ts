import type { FeedItem } from '@feedforward/shared';

/**
 * A tiny in-memory hand-off for opening a feed item's detail screen without
 * re-fetching it. The caller (e.g. a profile grid tile) already holds the
 * fully-resolved FeedItem — including signed media URLs — so it stashes it
 * here keyed by id and navigates to /post/[feedItemId]; the detail screen
 * reads it straight back. This deliberately avoids a single-item fetch RPC.
 *
 * Scope/limits: process-memory only, so it does NOT survive a reload or a
 * cold deep-link, and it is not an entry point for notifications (those
 * still route to /comments/[id]). A get_feed_item RPC would make the detail
 * screen robust to those entry points — that's the noted follow-up. The read
 * is pure (no delete-on-read) so it is safe to call from a useState lazy
 * initializer, which React double-invokes in strict mode; entries are simply
 * overwritten by id, so the map is bounded by the number of distinct items
 * opened in a session.
 */
const store = new Map<string, FeedItem>();

export function stashFeedItem(item: FeedItem): void {
  store.set(item.id, item);
}

/** Pure read — returns the stashed item for `id`, or null if none. */
export function getStashedFeedItem(id: string): FeedItem | null {
  return store.get(id) ?? null;
}
