import { Ionicons } from '@expo/vector-icons';
import type { Engageable } from '@feedforward/shared';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

function formatCount(count: number): string {
  if (count < 1000) return String(count);
  if (count < 1_000_000) return `${(count / 1000).toFixed(count % 1000 >= 100 ? 1 : 0)}K`;
  return `${(count / 1_000_000).toFixed(1)}M`;
}

/**
 * Typed against Engageable (id, *_count, liked, bookmarked) rather than
 * the full FeedPost, so this same row can render an interactive post or
 * ad later without changes — see the Home Feed architecture plan.
 */
export function EngagementRow({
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
  const theme = useTheme();

  return (
    <View style={styles.row}>
      <Pressable
        onPress={onToggleLike}
        accessibilityRole="button"
        accessibilityLabel={`${post.liked ? 'Unlike' : 'Like'}. ${post.like_count} ${post.like_count === 1 ? 'like' : 'likes'}.`}
        accessibilityState={{ selected: post.liked }}
        style={styles.action}>
        <Ionicons
          name={post.liked ? 'heart' : 'heart-outline'}
          size={22}
          color={post.liked ? '#FF6B6B' : theme.text}
        />
        <ThemedText type="small" themeColor="textSecondary">
          {formatCount(post.like_count)}
        </ThemedText>
      </Pressable>

      <Pressable
        onPress={onPressComments}
        accessibilityRole="button"
        accessibilityLabel={`${post.comment_count} ${post.comment_count === 1 ? 'comment' : 'comments'}. View comments.`}
        style={styles.action}>
        <Ionicons name="chatbubble-outline" size={20} color={theme.textSecondary} />
        <ThemedText type="small" themeColor="textSecondary">
          {formatCount(post.comment_count)}
        </ThemedText>
      </Pressable>

      <Pressable
        onPress={onShare}
        accessibilityRole="button"
        accessibilityLabel={`Share. ${post.share_count} ${post.share_count === 1 ? 'share' : 'shares'}.`}
        style={styles.action}>
        <Ionicons name="paper-plane-outline" size={20} color={theme.text} />
        <ThemedText type="small" themeColor="textSecondary">
          {formatCount(post.share_count)}
        </ThemedText>
      </Pressable>

      <Pressable
        onPress={onToggleBookmark}
        accessibilityRole="button"
        accessibilityLabel={post.bookmarked ? 'Saved' : 'Save'}
        accessibilityState={{ selected: post.bookmarked }}
        style={styles.action}>
        <Ionicons
          name={post.bookmarked ? 'bookmark' : 'bookmark-outline'}
          size={20}
          color={post.bookmarked ? theme.accent : theme.text}
        />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.four,
    marginTop: Spacing.three,
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
});
