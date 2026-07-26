import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { useAuth } from '@/lib/auth-context';
import { supabase } from '@/lib/supabase';

const PAGE_SIZE = 20;
/** Lightweight, app-wide badge refresh — deliberately not a realtime
 * subscription (out of scope for this phase). The full list itself is
 * fetched on focus by the Alerts screen, not polled continuously here. */
const UNREAD_COUNT_POLL_MS = 45_000;

export type NotificationKind = 'new_follower' | 'new_comment' | 'system' | 'new_like';

export type Notification = {
  id: string;
  kind: NotificationKind;
  actor: {
    id: string;
    username: string;
    display_name: string | null;
    avatar_path: string | null;
  } | null;
  feed_item_id: string | null;
  body: string | null;
  read_at: string | null;
  created_at: string;
  seq: number;
};

type NotificationRpcRow = {
  id: string;
  kind: NotificationKind;
  actor_id: string | null;
  actor_username: string | null;
  actor_display_name: string | null;
  actor_avatar_path: string | null;
  feed_item_id: string | null;
  body: string | null;
  read_at: string | null;
  created_at: string;
  seq: number;
};

function mapRow(row: NotificationRpcRow): Notification {
  return {
    id: row.id,
    kind: row.kind,
    actor:
      row.actor_id && row.actor_username
        ? {
            id: row.actor_id,
            username: row.actor_username,
            display_name: row.actor_display_name,
            avatar_path: row.actor_avatar_path,
          }
        : null,
    feed_item_id: row.feed_item_id,
    body: row.body,
    read_at: row.read_at,
    created_at: row.created_at,
    seq: row.seq,
  };
}

function friendlyError(error: unknown, fallback: string): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message.length > 0) return message;
  }
  return fallback;
}

type NotificationsContextValue = {
  notifications: Notification[];
  unreadCount: number;
  isLoading: boolean;
  isLoadingMore: boolean;
  hasMore: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  loadMore: () => Promise<void>;
  markAllRead: () => Promise<void>;
};

const NotificationsContext = createContext<NotificationsContextValue | null>(null);

/**
 * Root-mounted (same reasoning as FeedProvider — see app/_layout.tsx)
 * because the tab bar badge needs unreadCount regardless of which tab is
 * focused, not just while the Alerts screen itself is mounted. The full
 * notification list is only ever fetched on demand (initial mount +
 * refresh()), not polled — only unreadCount polls, and only on a long,
 * lightweight interval. No realtime subscription anywhere here.
 */
export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const lastSeqRef = useRef<number | null>(null);

  const fetchUnreadCount = useCallback(async () => {
    if (!supabase || !userId) return;
    const { data, error: countError } = await supabase.rpc('get_unread_notification_count');
    if (countError) {
      console.warn('[notifications] failed to load unread count:', countError.message);
      return;
    }
    setUnreadCount(typeof data === 'number' ? data : 0);
  }, [userId]);

  const fetchFirstPage = useCallback(async () => {
    if (!supabase || !userId) {
      setNotifications([]);
      setHasMore(false);
      lastSeqRef.current = null;
      return;
    }
    const { data, error: fetchError } = await supabase.rpc('get_notifications', {
      p_cursor_seq: null,
      p_limit: PAGE_SIZE,
    });
    if (fetchError) throw fetchError;
    const rows = (data as NotificationRpcRow[] | null) ?? [];
    const mapped = rows.map(mapRow);
    setNotifications(mapped);
    setHasMore(rows.length === PAGE_SIZE);
    lastSeqRef.current = rows.length > 0 ? rows[rows.length - 1].seq : null;
  }, [userId]);

  const refresh = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      await Promise.all([fetchFirstPage(), fetchUnreadCount()]);
    } catch (err) {
      setError(friendlyError(err, 'Could not load your notifications.'));
    } finally {
      setIsLoading(false);
    }
  }, [fetchFirstPage, fetchUnreadCount]);

  // Deferred a microtask, not called synchronously in the effect body —
  // matches feed-context.tsx/goal-context.tsx's established pattern.
  useEffect(() => {
    let isMounted = true;
    Promise.resolve().then(() => {
      if (isMounted) refresh();
    });
    return () => {
      isMounted = false;
    };
  }, [refresh]);

  // App-wide unread-count refresh so the tab badge stays reasonably
  // current even while the Alerts screen isn't focused. Deliberately not
  // a realtime channel — see this file's header comment.
  useEffect(() => {
    if (!userId) return;
    const interval = setInterval(() => {
      fetchUnreadCount();
    }, UNREAD_COUNT_POLL_MS);
    return () => clearInterval(interval);
  }, [userId, fetchUnreadCount]);

  const loadMore = useCallback(async () => {
    if (!supabase || !userId || isLoadingMore || !hasMore || lastSeqRef.current === null) return;
    setIsLoadingMore(true);
    setError(null);
    try {
      const { data, error: fetchError } = await supabase.rpc('get_notifications', {
        p_cursor_seq: lastSeqRef.current,
        p_limit: PAGE_SIZE,
      });
      if (fetchError) throw fetchError;
      const rows = (data as NotificationRpcRow[] | null) ?? [];
      const mapped = rows.map(mapRow);
      setNotifications((prev) => {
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
  }, [userId, isLoadingMore, hasMore]);

  const markAllRead = useCallback(async () => {
    if (!supabase || !userId) return;
    const hasUnread = notifications.some((item) => item.read_at === null);
    if (!hasUnread && unreadCount === 0) return;
    const readAt = new Date().toISOString();
    // RLS's own update policy (recipient_id = auth.uid()) already scopes
    // this to the caller's own rows regardless of this filter; .is()
    // here is just avoiding a needless write to already-read rows.
    const { error: updateError } = await supabase
      .from('notifications')
      .update({ read_at: readAt })
      .is('read_at', null);
    if (updateError) {
      console.warn('[notifications] failed to mark notifications read:', updateError.message);
      return;
    }
    setNotifications((prev) => prev.map((item) => (item.read_at === null ? { ...item, read_at: readAt } : item)));
    setUnreadCount(0);
  }, [userId, notifications, unreadCount]);

  const value = useMemo<NotificationsContextValue>(
    () => ({ notifications, unreadCount, isLoading, isLoadingMore, hasMore, error, refresh, loadMore, markAllRead }),
    [notifications, unreadCount, isLoading, isLoadingMore, hasMore, error, refresh, loadMore, markAllRead]
  );

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

export function useNotifications(): NotificationsContextValue {
  const ctx = useContext(NotificationsContext);
  if (!ctx) throw new Error('useNotifications must be used within a NotificationsProvider');
  return ctx;
}
