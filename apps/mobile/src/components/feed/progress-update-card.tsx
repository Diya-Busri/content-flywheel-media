import { Ionicons } from '@expo/vector-icons';
import type { FeedProgressUpdate } from '@feedforward/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useNetworkStatus } from '@/hooks/use-network-status';
import { useTheme } from '@/hooks/use-theme';
import { useLikeBookmark } from '@/lib/use-like-bookmark';

import { BookmarkCommentRow } from './bookmark-comment-row';
import { FeedItemHeader } from './feed-item-header';
import { ProgressUpdateMedia } from './progress-update-media';
import { PurposeBadge } from './purpose-badge';

/**
 * Always renders — this is the persistent "this is a Progress Update, not
 * a Post" signal, so it can't be conditional on a goal being linked (goal
 * selection stays optional). When a goal *is* linked, the same badge also
 * carries the goal_label, plain or as a stage_from → stage_to transition.
 * Same raw lowercase stage-name display goal-details.tsx already uses, no
 * new capitalization convention invented here.
 */
function ProgressBadge({ update }: { update: FeedProgressUpdate }) {
  const theme = useTheme();
  const isTransition = update.stage_from && update.stage_to && update.stage_from !== update.stage_to;
  // Show the current stage on every goal-linked update, not only on a
  // transition — "which stage am I at" is the everyday journey signal, so a
  // normal update reads "goal · building", an advance reads "goal ·
  // exploring → building". Same raw lowercase stage names as elsewhere.
  const stageDetail = isTransition ? `${update.stage_from} → ${update.stage_to}` : update.stage_to;
  const goalDetail = update.goal_label
    ? `${update.goal_label}${stageDetail ? ` · ${stageDetail}` : ''}`
    : null;

  return (
    <View style={[styles.badge, { backgroundColor: theme.backgroundElement }]}>
      <Ionicons name="flag-outline" size={14} color={theme.accent} />
      <ThemedText type="small" themeColor="textSecondary">
        <ThemedText type="smallBold" style={{ color: theme.accent }}>
          Progress update
        </ThemedText>
        {goalDetail ? `  ·  ${goalDetail}` : null}
      </ThemedText>
    </View>
  );
}

/**
 * Presentational, bookmark + comment only (no like/share).
 *
 * T3 — Save is self-contained here (local optimistic state + direct
 * useLikeBookmark() calls), NOT useFeed().toggleBookmark. progress_update
 * is in Home's items list so the shared toggleBookmark worked on Home,
 * but progress updates also render off-Home (profile/search) where they
 * aren't in that list, so Save silently no-opped there. The self-
 * contained pattern (same as ListingCard/OfferCard) makes Save function
 * on every surface. Local state is resynced when a recycled FlashList
 * cell swaps in a different item (id change).
 */
export function ProgressUpdateCard({
  progressUpdate,
  isActive,
  onDeleted,
}: {
  progressUpdate: FeedProgressUpdate;
  isActive: boolean;
  onDeleted?: () => void;
}) {
  const { bookmarkFeedItem, unbookmarkFeedItem } = useLikeBookmark();
  const { isOnline } = useNetworkStatus();
  const [bookmarked, setBookmarked] = useState(progressUpdate.bookmarked);
  const [syncedId, setSyncedId] = useState(progressUpdate.id);
  if (syncedId !== progressUpdate.id) {
    setSyncedId(progressUpdate.id);
    setBookmarked(progressUpdate.bookmarked);
  }

  async function handleToggleBookmark() {
    if (!isOnline) {
      Alert.alert("You're offline", 'Connect to the internet to save this.');
      return;
    }
    const wasBookmarked = bookmarked;
    setBookmarked(!wasBookmarked);
    const result = wasBookmarked
      ? await unbookmarkFeedItem(progressUpdate.id)
      : await bookmarkFeedItem(progressUpdate.id);
    if (!result.ok) {
      setBookmarked(wasBookmarked);
      Alert.alert('Could not update save', result.error);
    }
  }

  return (
    <View style={styles.card}>
      <FeedItemHeader
        author={progressUpdate.author}
        itemId={progressUpdate.id}
        createdAt={progressUpdate.created_at}
        onDeleted={onDeleted}
      />
      <ProgressBadge update={progressUpdate} />
      <PurposeBadge purpose={progressUpdate.purpose} />
      <ThemedText type="default" style={styles.body}>
        {progressUpdate.body}
      </ThemedText>
      <ProgressUpdateMedia media={progressUpdate.media} isActive={isActive} />
      <BookmarkCommentRow
        bookmarked={bookmarked}
        commentCount={progressUpdate.comment_count}
        onToggleBookmark={handleToggleBookmark}
        onPressComments={() => router.push(`/comments/${progressUpdate.id}`)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Spacing.one,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
    borderRadius: 999,
    marginBottom: Spacing.two,
  },
  body: {
    marginTop: Spacing.one,
  },
});
