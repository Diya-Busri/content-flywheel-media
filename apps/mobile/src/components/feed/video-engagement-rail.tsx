import { Ionicons } from '@expo/vector-icons';
import type { Engageable } from '@feedforward/shared';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

function formatCount(count: number): string {
  if (count < 1000) return String(count);
  if (count < 1_000_000) return `${(count / 1000).toFixed(count % 1000 >= 100 ? 1 : 0)}K`;
  return `${(count / 1_000_000).toFixed(1)}M`;
}

/**
 * Immersive vertical engagement rail for the full-screen video card (Slice 2B)
 * — the over-video counterpart to EngagementRow: identical actions and
 * semantics (like / comment / share / save), laid out as a vertical stack of
 * white controls on the card's right edge. Structural only; colour/scrim/
 * readability tuning over varied real video is deferred content-dependent
 * polish. Typed against Engageable, mirroring EngagementRow.
 */
export function VideoEngagementRail({
  post,
  onToggleLike,
  onToggleBookmark,
  onShare,
  onPressComments,
}: {
  post: Engageable;
  onToggleLike: () => void;
  onToggleBookmark: () => void;
  onShare: () => void;
  onPressComments: () => void;
}) {
  return (
    <View style={styles.rail}>
      <RailAction
        icon={post.liked ? 'heart' : 'heart-outline'}
        color={post.liked ? '#FF6B6B' : '#fff'}
        count={post.like_count}
        onPress={onToggleLike}
        selected={post.liked}
        label={`${post.liked ? 'Unlike' : 'Like'}. ${post.like_count} ${post.like_count === 1 ? 'like' : 'likes'}.`}
      />
      <RailAction
        icon="chatbubble"
        count={post.comment_count}
        onPress={onPressComments}
        label={`${post.comment_count} ${post.comment_count === 1 ? 'comment' : 'comments'}. View comments.`}
      />
      <RailAction
        icon="paper-plane"
        count={post.share_count}
        onPress={onShare}
        label={`Share. ${post.share_count} ${post.share_count === 1 ? 'share' : 'shares'}.`}
      />
      <RailAction
        icon={post.bookmarked ? 'bookmark' : 'bookmark-outline'}
        onPress={onToggleBookmark}
        selected={post.bookmarked}
        label={post.bookmarked ? 'Saved' : 'Save'}
      />
    </View>
  );
}

function RailAction({
  icon,
  count,
  onPress,
  label,
  color = '#fff',
  selected,
}: {
  icon: IoniconName;
  count?: number;
  onPress: () => void;
  label: string;
  color?: string;
  selected?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={selected === undefined ? undefined : { selected }}
      hitSlop={8}
      style={styles.action}>
      <Ionicons name={icon} size={30} color={color} />
      {count !== undefined ? (
        <ThemedText type="small" style={styles.count}>
          {formatCount(count)}
        </ThemedText>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  rail: {
    alignItems: 'center',
    gap: Spacing.three,
  },
  action: {
    alignItems: 'center',
    gap: 2,
  },
  count: {
    color: '#fff',
  },
});
