import { useCallback } from 'react';

import type { ActionResult } from '@/lib/auth-context';
import { useAuth } from '@/lib/auth-context';
import { supabase } from '@/lib/supabase';

function friendlyError(error: unknown, fallback: string): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message.length > 0) return message;
  }
  return fallback;
}

/**
 * Like/bookmark actions only — a thin wrapper over direct table writes
 * (`likes`, `bookmarks`, `feed_item_bookmarks`), the same "sole write path,
 * caller owns optimistic state" shape as useFollowAccount()/useBlockUser().
 * Kept entirely items-list-agnostic: no read of any feed's current state,
 * no optimistic update, no rollback — feed-context.tsx (and, once it
 * exists, a video-feed hook) own all of that around these six calls.
 *
 * Bookmarking has two underlying tables depending on kind — `bookmarks`
 * (keyed by post_id) for posts, `feed_item_bookmarks` (keyed by
 * feed_item_id) for every other bookmarkable kind — mirroring exactly
 * what feed-context.tsx's own toggleBookmark already branched on before
 * this extraction; that branching decision itself still belongs to the
 * caller, which is why this hook exposes the two paths as separate named
 * functions rather than accepting a kind parameter and branching inside.
 */
export function useLikeBookmark() {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;

  const like = useCallback(
    async (postId: string): Promise<ActionResult> => {
      if (!supabase || !userId) return { ok: false, error: 'Not signed in.' };
      const { error } = await supabase.from('likes').insert({ post_id: postId, user_id: userId });
      if (error) return { ok: false, error: friendlyError(error, 'Could not update like.') };
      return { ok: true };
    },
    [userId]
  );

  const unlike = useCallback(
    async (postId: string): Promise<ActionResult> => {
      if (!supabase || !userId) return { ok: false, error: 'Not signed in.' };
      const { error } = await supabase.from('likes').delete().eq('post_id', postId).eq('user_id', userId);
      if (error) return { ok: false, error: friendlyError(error, 'Could not update like.') };
      return { ok: true };
    },
    [userId]
  );

  const bookmarkPost = useCallback(
    async (postId: string): Promise<ActionResult> => {
      if (!supabase || !userId) return { ok: false, error: 'Not signed in.' };
      const { error } = await supabase.from('bookmarks').insert({ post_id: postId, user_id: userId });
      if (error) return { ok: false, error: friendlyError(error, 'Could not update bookmark.') };
      return { ok: true };
    },
    [userId]
  );

  const unbookmarkPost = useCallback(
    async (postId: string): Promise<ActionResult> => {
      if (!supabase || !userId) return { ok: false, error: 'Not signed in.' };
      const { error } = await supabase.from('bookmarks').delete().eq('post_id', postId).eq('user_id', userId);
      if (error) return { ok: false, error: friendlyError(error, 'Could not update bookmark.') };
      return { ok: true };
    },
    [userId]
  );

  const bookmarkFeedItem = useCallback(
    async (feedItemId: string): Promise<ActionResult> => {
      if (!supabase || !userId) return { ok: false, error: 'Not signed in.' };
      const { error } = await supabase.from('feed_item_bookmarks').insert({ feed_item_id: feedItemId, user_id: userId });
      if (error) return { ok: false, error: friendlyError(error, 'Could not update bookmark.') };
      return { ok: true };
    },
    [userId]
  );

  const unbookmarkFeedItem = useCallback(
    async (feedItemId: string): Promise<ActionResult> => {
      if (!supabase || !userId) return { ok: false, error: 'Not signed in.' };
      const { error } = await supabase
        .from('feed_item_bookmarks')
        .delete()
        .eq('feed_item_id', feedItemId)
        .eq('user_id', userId);
      if (error) return { ok: false, error: friendlyError(error, 'Could not update bookmark.') };
      return { ok: true };
    },
    [userId]
  );

  return { like, unlike, bookmarkPost, unbookmarkPost, bookmarkFeedItem, unbookmarkFeedItem };
}
