import { Ionicons } from '@expo/vector-icons';
import type { FeedProgressUpdate } from '@feedforward/shared';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useFeed } from '@/lib/feed-context';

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
  const goalDetail = update.goal_label
    ? `${update.goal_label}${isTransition ? ` · ${update.stage_from} → ${update.stage_to}` : ''}`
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
 * Presentational only, mirroring FeedCard — every mutation delegates to
 * useFeed(). No like, no share: bookmark + comment only, same posture as
 * every other non-Post kind.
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
  const { toggleBookmark } = useFeed();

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
        bookmarked={progressUpdate.bookmarked}
        commentCount={progressUpdate.comment_count}
        onToggleBookmark={() => toggleBookmark(progressUpdate.id)}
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
