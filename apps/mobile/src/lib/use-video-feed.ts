import type { FeedItem, FeedPost } from '@feedforward/shared';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Share } from 'react-native';

import { useNetworkStatus } from '@/hooks/use-network-status';
import type { ActionResult } from '@/lib/auth-context';
import { useAuth } from '@/lib/auth-context';
import { mapRpcRowToFeedItem, resolveMediaUrls, type FeedItemRpcRow } from '@/lib/feed-item-mapping';
import { notifyLikeWriteFailed } from '@/lib/notify-like-failed';
import { applyOptimisticToggle } from '@/lib/optimistic-toggle';
import { supabase } from '@/lib/supabase';
import { useLikeBookmark } from '@/lib/use-like-bookmark';

const PAGE_SIZE = 20;

function friendlyError(error: unknown, fallback: string): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message.length > 0) return message;
  }
  return fallback;
}

/** get_video_feed only ever returns kind='post' rows (there is no video
 * variant of any other kind), so mapRpcRowToFeedItem's 'post' case always
 * matches — this narrows straight to FeedPost[] so the video-feed screen
 * and its card component never need FeedItem's kind-branching. */
function toFeedPosts(items: FeedItem[]): FeedPost[] {
  return items.filter((item): item is Extract<FeedItem, { kind: 'post' }> => item.kind === 'post').map((item) => item.post);
}

async function fetchVideoFeedPage(cursorSeq: number | null) {
  if (!supabase) return { items: [] as FeedPost[], rawCount: 0, lastSeq: null as number | null };
  const { data, error } = await supabase.rpc('get_video_feed', {
    p_cursor_seq: cursorSeq,
    p_limit: PAGE_SIZE,
  });
  if (error) throw error;
  const rows = (data as FeedItemRpcRow[] | null) ?? [];
  const mapped = rows.map(mapRpcRowToFeedItem).filter((item): item is FeedItem => item !== null);
  const resolved = await resolveMediaUrls(mapped);
  return {
    items: toFeedPosts(resolved),
    rawCount: rows.length,
    lastSeq: rows.length > 0 ? rows[rows.length - 1].seq : null,
  };
}

/**
 * The dedicated full-screen video feed's own hook — backed by
 * get_video_feed() (Task 4.2), following use-profile-feed.ts's shape
 * (screen-scoped, not a shared context like feed-context.tsx: this feed
 * has no per-author scoping and no other screen needs its state). Owns
 * items/loading/pagination state and, unlike use-profile-feed.ts, also
 * owns like/bookmark toggling — there is no existing engagement-capable
 * feed hook to extend here (the profile grid has none either), so this is
 * a second, independent implementation of that bookkeeping. The apply/rollback
 * pattern itself is shared with feed-context.tsx via
 * optimistic-toggle.ts's applyOptimisticToggle; only the per-item
 * count/shape bookkeeping around it is separate, since FeedPost's fields
 * differ from feed-context.tsx's five-kind FeedItem union and this feed
 * never needs that union's branching (every item here is always a post).
 * The underlying writes are useLikeBookmark's — this hook adds no new
 * mutation path of its own.
 *
 * Matches the existing feed hooks' request-handling posture exactly: only
 * the initial-load effect guards against a post-unmount setState (the
 * isMounted flag below); refresh()/loadMore(), like feed-context.tsx's and
 * use-profile-feed.ts's own versions, do not guard against an in-flight
 * request completing after a newer one started or after unmount. If that
 * gap is worth closing, it should be closed consistently across every feed
 * hook in one dedicated task, not introduced here first.
 */
export function useVideoFeed() {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const { like, unlike, bookmarkPost, unbookmarkPost } = useLikeBookmark();
  // F10 — same missing offline pre-check as feed-context.tsx's toggleLike/
  // toggleBookmark; see that file's own comment.
  const { isOnline } = useNetworkStatus();

  const [items, setItems] = useState<FeedPost[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastSeq, setLastSeq] = useState<number | null>(null);

  useEffect(() => {
    let isMounted = true;

    Promise.resolve()
      .then(() => {
        setIsLoading(true);
        setError(null);
        return fetchVideoFeedPage(null);
      })
      .then((page) => {
        if (!isMounted) return;
        setItems(page.items);
        setHasMore(page.rawCount === PAGE_SIZE);
        setLastSeq(page.lastSeq);
        setIsLoading(false);
      })
      .catch((err) => {
        if (!isMounted) return;
        setError(friendlyError(err, 'Could not load the video feed.'));
        setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const refresh = useCallback(async () => {
    setIsRefreshing(true);
    setError(null);
    try {
      const page = await fetchVideoFeedPage(null);
      setItems(page.items);
      setHasMore(page.rawCount === PAGE_SIZE);
      setLastSeq(page.lastSeq);
    } catch (err) {
      setError(friendlyError(err, 'Could not refresh the video feed.'));
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  const loadMore = useCallback(async () => {
    if (isLoadingMore || !hasMore || items.length === 0) return;
    setIsLoadingMore(true);
    setError(null);
    try {
      const page = await fetchVideoFeedPage(lastSeq);
      setItems((prev) => {
        const existingIds = new Set(prev.map((post) => post.id));
        return [...prev, ...page.items.filter((post) => !existingIds.has(post.id))];
      });
      setHasMore(page.rawCount === PAGE_SIZE);
      setLastSeq(page.lastSeq ?? lastSeq);
    } catch (err) {
      setError(friendlyError(err, 'Could not load more videos.'));
    } finally {
      setIsLoadingMore(false);
    }
  }, [hasMore, isLoadingMore, items.length, lastSeq]);

  const toggleLike = useCallback(
    async (postId: string): Promise<ActionResult> => {
      if (!userId) return { ok: false, error: 'Not signed in.' };
      if (!isOnline) {
        Alert.alert("You're offline", 'Connect to the internet to like this.');
        return { ok: false, error: "You're offline." };
      }
      const target = items.find((post) => post.id === postId);
      if (!target) return { ok: false, error: 'Post not found.' };

      const result = await applyOptimisticToggle({
        currentValue: target.liked,
        applyOptimistic: (next) => {
          setItems((prev) =>
            prev.map((post) =>
              post.id === postId ? { ...post, liked: next, like_count: post.like_count + (next ? 1 : -1) } : post
            )
          );
        },
        mutate: (next) => (next ? like(postId) : unlike(postId)),
      });
      // Rollback already happened inside applyOptimisticToggle; this only
      // surfaces the failure the call site would otherwise discard. Success
      // leaves the optimistic state untouched and shows nothing.
      if (!result.ok) notifyLikeWriteFailed();
      return result;
    },
    [items, userId, like, unlike, isOnline]
  );

  const toggleBookmark = useCallback(
    async (postId: string): Promise<ActionResult> => {
      if (!userId) return { ok: false, error: 'Not signed in.' };
      if (!isOnline) {
        Alert.alert("You're offline", 'Connect to the internet to save this.');
        return { ok: false, error: "You're offline." };
      }
      const target = items.find((post) => post.id === postId);
      if (!target) return { ok: false, error: 'Post not found.' };

      return applyOptimisticToggle({
        currentValue: target.bookmarked,
        applyOptimistic: (next) => {
          setItems((prev) =>
            prev.map((post) =>
              post.id === postId
                ? { ...post, bookmarked: next, bookmark_count: post.bookmark_count + (next ? 1 : -1) }
                : post
            )
          );
        },
        mutate: (next) => (next ? bookmarkPost(postId) : unbookmarkPost(postId)),
      });
    },
    [items, userId, bookmarkPost, unbookmarkPost, isOnline]
  );

  const shareItem = useCallback(
    async (postId: string) => {
      const target = items.find((post) => post.id === postId);
      if (!target) return;
      try {
        await Share.share({ message: 'Check out this video on Zolop' });
      } catch {
        // Share.share rejects if the user dismisses the share sheet — not
        // a real error, nothing to surface. Matches feed-context.tsx's
        // shareItem.
        return;
      }
      if (!supabase) return;
      const { error: rpcError } = await supabase.rpc('increment_share_count', { p_post_id: postId });
      if (rpcError) {
        console.warn('[video-feed] failed to record share:', rpcError.message);
        return;
      }
      setItems((prev) =>
        prev.map((post) => (post.id === postId ? { ...post, share_count: post.share_count + 1 } : post))
      );
    },
    [items]
  );

  return { items, isLoading, isLoadingMore, isRefreshing, hasMore, error, refresh, loadMore, toggleLike, toggleBookmark, shareItem };
}
