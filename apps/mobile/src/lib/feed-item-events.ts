/**
 * A tiny process-local pub/sub for "a feed item was deleted". A delete can
 * happen on a different screen from the list that shows the item — most
 * notably the /post detail screen, which is a separate route from the profile
 * grid that opened it — so the deleting screen announces the id here and any
 * mounted list removes that item from its own state, without a refetch and
 * without threading callbacks through navigation. The delete itself is a soft
 * delete already committed server-side by the time this fires (see
 * feed-item-header), so this only keeps on-screen lists in sync.
 */
type DeletedListener = (feedItemId: string) => void;

const listeners = new Set<DeletedListener>();

export function notifyFeedItemDeleted(feedItemId: string): void {
  for (const listener of listeners) listener(feedItemId);
}

/** Subscribe to deletions; returns an unsubscribe for effect cleanup. */
export function subscribeFeedItemDeleted(listener: DeletedListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
