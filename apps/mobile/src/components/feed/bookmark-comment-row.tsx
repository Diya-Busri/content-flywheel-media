import { Ionicons } from '@expo/vector-icons';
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
 * The sibling of EngagementRow for non-like kinds — no like, no share, no
 * bookmark count (matching EngagementRow's own existing precedent: a
 * bookmark is a private toggle, never a broadcast number). Used by
 * Progress Update and, going forward, any future kind that only needs
 * bookmark + comment.
 */
export function BookmarkCommentRow({
  bookmarked,
  commentCount,
  onToggleBookmark,
  onPressComments,
}: {
  bookmarked: boolean;
  commentCount: number;
  onToggleBookmark: () => void;
  onPressComments: () => void;
}) {
  const theme = useTheme();

  return (
    <View style={styles.row}>
      <Pressable
        onPress={onPressComments}
        accessibilityRole="button"
        accessibilityLabel={`${commentCount} ${commentCount === 1 ? 'comment' : 'comments'}. View comments.`}
        style={styles.action}>
        <Ionicons name="chatbubble-outline" size={20} color={theme.textSecondary} />
        <ThemedText type="small" themeColor="textSecondary">
          {formatCount(commentCount)}
        </ThemedText>
      </Pressable>

      <Pressable
        onPress={onToggleBookmark}
        accessibilityRole="button"
        accessibilityLabel={bookmarked ? 'Saved' : 'Save'}
        accessibilityState={{ selected: bookmarked }}
        style={styles.action}>
        <Ionicons
          name={bookmarked ? 'bookmark' : 'bookmark-outline'}
          size={20}
          color={bookmarked ? theme.accent : theme.text}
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
