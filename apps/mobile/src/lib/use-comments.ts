import { commentBodySchema } from '@feedforward/shared';
import { useCallback, useEffect, useRef, useState } from 'react';

import type { ActionResult } from '@/lib/auth-context';
import { useAuth } from '@/lib/auth-context';
import { supabase } from '@/lib/supabase';

const PAGE_SIZE = 20;

export type Comment = {
  id: string;
  author: {
    id: string;
    username: string;
    display_name: string | null;
    avatar_path: string | null;
  };
  body: string;
  created_at: string;
  seq: number;
  /** True once the feed item's author has marked this comment as
   * helpful — see acknowledge_comment/unacknowledge_comment. Derived
   * from the RPC's acknowledged_at, the same liked/bookmarked-style
   * boolean shape FeedPost already uses, not a raw timestamp. */
  acknowledged: boolean;
};

type CommentRpcRow = {
  id: string;
  author_id: string;
  author_username: string;
  author_display_name: string | null;
  author_avatar_path: string | null;
  body: string;
  created_at: string;
  seq: number;
  acknowledged_at: string | null;
};

function mapRow(row: CommentRpcRow): Comment {
  return {
    id: row.id,
    author: {
      id: row.author_id,
      username: row.author_username,
      display_name: row.author_display_name,
      avatar_path: row.author_avatar_path,
    },
    body: row.body,
    created_at: row.created_at,
    seq: row.seq,
    acknowledged: row.acknowledged_at !== null,
  };
}

function friendlyError(error: unknown, fallback: string): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message.length > 0) return message;
  }
  return fallback;
}

/**
 * One feed item's comment thread — flat, newest-first, matching
 * get_feed_item_comments' own ordering. Creation always goes through
 * create_feed_item_comment (never a direct table insert) so there is one
 * entry point for every kind (Post, Progress Update, Recommendation) and
 * for any future comment behavior.
 */
export function useComments(feedItemId: string | null) {
  const { session, profile } = useAuth();
  const userId = session?.user.id ?? null;

  const [comments, setComments] = useState<Comment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [itemAuthorId, setItemAuthorId] = useState<string | null>(null);
  const lastSeqRef = useRef<number | null>(null);

  const fetchFirstPage = useCallback(async () => {
    if (!supabase || !feedItemId) return;
    const { data, error: fetchError } = await supabase.rpc('get_feed_item_comments', {
      p_feed_item_id: feedItemId,
      p_cursor_seq: null,
      p_limit: PAGE_SIZE,
    });
    if (fetchError) throw fetchError;
    const rows = (data as CommentRpcRow[] | null) ?? [];
    const mapped = rows.map(mapRow);
    setComments(mapped);
    setHasMore(rows.length === PAGE_SIZE);
    lastSeqRef.current = rows.length > 0 ? rows[rows.length - 1].seq : null;

    // Best-effort, not thrown on failure: this only decides whether the
    // "mark as helpful" affordance shows (see CommentRow), the same safe
    // default — hidden — as any viewer who isn't the item's author. It
    // must not block viewing or posting comments if it fails.
    const { data: itemRow } = await supabase
      .from('feed_items')
      .select('author_id')
      .eq('id', feedItemId)
      .maybeSingle();
    setItemAuthorId((itemRow as { author_id: string } | null)?.author_id ?? null);
  }, [feedItemId]);

  // Deferred a microtask, not called synchronously in the effect body —
  // matches feed-context.tsx/notifications-context.tsx's established
  // pattern for the same react-hooks/set-state-in-effect rule.
  useEffect(() => {
    let isMounted = true;
    Promise.resolve()
      .then(() => {
        setIsLoading(true);
        setError(null);
        setComments([]);
        setHasMore(true);
        lastSeqRef.current = null;
        return fetchFirstPage();
      })
      .then(() => {
        if (isMounted) setIsLoading(false);
      })
      .catch((err) => {
        if (!isMounted) return;
        setError(friendlyError(err, 'Could not load comments.'));
        setIsLoading(false);
      });
    return () => {
      isMounted = false;
    };
  }, [fetchFirstPage]);

  // F5 (Year 1.5 frontend audit) — a retry affordance for the error state,
  // matching useProfile's/useCommunity's own refresh: load shape. No
  // isMounted guard (unlike the mount effect above): this only ever runs
  // in response to a still-mounted screen's own Try again press.
  const refresh = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    setComments([]);
    setHasMore(true);
    lastSeqRef.current = null;
    try {
      await fetchFirstPage();
    } catch (err) {
      setError(friendlyError(err, 'Could not load comments.'));
    } finally {
      setIsLoading(false);
    }
  }, [fetchFirstPage]);

  const loadMore = useCallback(async () => {
    if (!supabase || !feedItemId || isLoadingMore || !hasMore || lastSeqRef.current === null) return;
    setIsLoadingMore(true);
    setError(null);
    try {
      const { data, error: fetchError } = await supabase.rpc('get_feed_item_comments', {
        p_feed_item_id: feedItemId,
        p_cursor_seq: lastSeqRef.current,
        p_limit: PAGE_SIZE,
      });
      if (fetchError) throw fetchError;
      const rows = (data as CommentRpcRow[] | null) ?? [];
      const mapped = rows.map(mapRow);
      setComments((prev) => {
        const existingIds = new Set(prev.map((item) => item.id));
        return [...prev, ...mapped.filter((item) => !existingIds.has(item.id))];
      });
      setHasMore(rows.length === PAGE_SIZE);
      if (rows.length > 0) lastSeqRef.current = rows[rows.length - 1].seq;
    } catch (err) {
      setError(friendlyError(err, 'Could not load more.'));
    } finally {
      setIsLoadingMore(false);
    }
  }, [feedItemId, isLoadingMore, hasMore]);

  const addComment = useCallback(
    async (body: string): Promise<ActionResult> => {
      if (!supabase || !feedItemId || !userId || !profile) return { ok: false, error: 'Not signed in.' };
      const parsed = commentBodySchema.safeParse(body);
      if (!parsed.success) {
        return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid comment.' };
      }
      setIsSubmitting(true);
      const { data, error: rpcError } = await supabase.rpc('create_feed_item_comment', {
        p_feed_item_id: feedItemId,
        p_body: parsed.data,
      });
      setIsSubmitting(false);
      if (rpcError) return { ok: false, error: friendlyError(rpcError, 'Could not post your comment.') };

      // Optimistic prepend (newest-first) using the caller's own already-
      // known profile — avoids a refetch for the common case of posting
      // your own comment.
      const newComment: Comment = {
        id: data as string,
        author: {
          id: userId,
          username: profile.username,
          display_name: profile.display_name,
          avatar_path: profile.avatar_path,
        },
        body: parsed.data,
        created_at: new Date().toISOString(),
        seq: (comments[0]?.seq ?? 0) + 1,
        acknowledged: false,
      };
      setComments((prev) => [newComment, ...prev]);
      return { ok: true };
    },
    [feedItemId, userId, profile, comments]
  );

  // Edits the caller's own comment body. Apply-after-success, mirroring
  // addComment (not a pre-emptive optimistic write): validate, call the
  // author-only edit RPC, then set the server-canonical body it returns, so
  // there is nothing to roll back on failure. body is deliberately not
  // client-updatable directly (see migration 20260721170100) —
  // update_feed_item_comment is the single validated edit path, the same way
  // create_feed_item_comment is the single creation path.
  const editComment = useCallback(
    async (commentId: string, body: string): Promise<ActionResult> => {
      if (!supabase || !userId) return { ok: false, error: 'Not signed in.' };
      const parsed = commentBodySchema.safeParse(body);
      if (!parsed.success) {
        return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid comment.' };
      }
      setIsSubmitting(true);
      const { data, error: rpcError } = await supabase.rpc('update_feed_item_comment', {
        p_comment_id: commentId,
        p_body: parsed.data,
      });
      setIsSubmitting(false);
      if (rpcError) return { ok: false, error: friendlyError(rpcError, 'Could not save your changes.') };

      const updatedBody = (data as string | null) ?? parsed.data;
      setComments((prev) => prev.map((c) => (c.id === commentId ? { ...c, body: updatedBody } : c)));
      return { ok: true };
    },
    [userId]
  );

  // F9.5 — soft-deletes the caller's own comment. No RPC needed: unlike
  // delete_feed_item's own table, feed_item_comments already had a
  // correctly-scoped author-only, status-only RLS policy and column
  // grant in place before this phase (20260719150100, tightened by the
  // 20260721170100/170200 fix pair) — a direct client update is already
  // exactly as safe as an RPC would be here, so adding one would just be
  // an unnecessary extra layer. The caller (CommentRow) is responsible
  // for confirmation and offline-gating before calling this, matching
  // every other destructive action's own split of concerns; the caller
  // also owns calling refresh() afterward rather than this hook
  // optimistically splicing its own list, so a deleted comment
  // disappears through the same reload path every other surface uses.
  const deleteComment = useCallback(
    async (commentId: string): Promise<ActionResult> => {
      if (!supabase || !userId) return { ok: false, error: 'Not signed in.' };
      const { error: updateError } = await supabase
        .from('feed_item_comments')
        .update({ status: 'deleted' })
        .eq('id', commentId)
        .eq('author_id', userId);
      if (updateError) return { ok: false, error: friendlyError(updateError, 'Could not delete this comment.') };
      return { ok: true };
    },
    [userId]
  );

  // Optimistic toggle, then roll back on failure — the same shape
  // feed-context.tsx's toggleLike/toggleBookmark already use. Decides
  // acknowledge vs unacknowledge from the comment's current local state
  // rather than taking a separate boolean argument, so a caller can't
  // drift out of sync with what's actually on screen.
  const toggleAcknowledgment = useCallback(
    async (commentId: string): Promise<ActionResult> => {
      if (!supabase || !userId) return { ok: false, error: 'Not signed in.' };
      const target = comments.find((c) => c.id === commentId);
      if (!target) return { ok: false, error: 'Comment not found.' };
      const wasAcknowledged = target.acknowledged;

      setComments((prev) =>
        prev.map((c) => (c.id === commentId ? { ...c, acknowledged: !wasAcknowledged } : c))
      );

      const { error: rpcError } = wasAcknowledged
        ? await supabase.rpc('unacknowledge_comment', { p_comment_id: commentId })
        : await supabase.rpc('acknowledge_comment', { p_comment_id: commentId });

      if (rpcError) {
        setComments((prev) =>
          prev.map((c) => (c.id === commentId ? { ...c, acknowledged: wasAcknowledged } : c))
        );
        return {
          ok: false,
          error: friendlyError(rpcError, wasAcknowledged ? 'Could not remove helpful mark.' : 'Could not mark as helpful.'),
        };
      }
      return { ok: true };
    },
    [comments, userId]
  );

  // True once the item's author_id has resolved and matches the caller —
  // false (not undefined) while still loading, so the affordance this
  // gates defaults to hidden rather than flashing in once auth resolves.
  const isItemAuthor = itemAuthorId !== null && itemAuthorId === userId;

  return {
    comments,
    isLoading,
    isLoadingMore,
    hasMore,
    error,
    isSubmitting,
    isItemAuthor,
    refresh,
    loadMore,
    addComment,
    editComment,
    deleteComment,
    toggleAcknowledgment,
  };
}
