import type { ActionResult } from '@/lib/auth-context';

/**
 * The apply-then-rollback-on-failure shape shared by every boolean toggle
 * mutation (like, bookmark, ...) — extracted because feed-context.tsx's
 * toggleLike/toggleBookmark and use-video-feed.ts's own versions turned
 * out to have identical bookkeeping around different item shapes. Owns
 * none of the state itself: `applyOptimistic` is the caller's own setState
 * closure, `mutate` is the caller's own useLikeBookmark call — this
 * function only sequences "flip it, attempt the write, flip it back on
 * failure". No dependency on FeedContext, FeedItem, or FeedPost, so any
 * future items-list-agnostic caller can reuse it the same way.
 */
export async function applyOptimisticToggle({
  currentValue,
  applyOptimistic,
  mutate,
}: {
  currentValue: boolean;
  applyOptimistic: (next: boolean) => void;
  mutate: (next: boolean) => Promise<ActionResult>;
}): Promise<ActionResult> {
  const next = !currentValue;
  applyOptimistic(next);
  const result = await mutate(next);
  if (!result.ok) {
    applyOptimistic(currentValue);
  }
  return result;
}
