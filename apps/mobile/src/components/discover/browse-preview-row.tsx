import { Ionicons } from '@expo/vector-icons';
import type { FeedItem } from '@feedforward/shared';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Surface } from '@/components/surface';
import { ThemedText } from '@/components/themed-text';
import { ScreenInset, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { stashFeedItem } from '@/lib/feed-item-handoff';

/** Reduce a browse item to a kind label + a title and an optional one-line
 * snippet — enough to scan and tap, without a full card. */
function describe(item: FeedItem): { kind: string; title: string; snippet: string | null } {
  switch (item.kind) {
    case 'recommendation':
      return { kind: 'Recommendation', title: item.recommendation.title, snippet: item.recommendation.reason };
    case 'opportunity':
      return { kind: 'Opportunity', title: item.opportunity.title, snippet: item.opportunity.description };
    case 'help_request':
      return { kind: 'Help request', title: item.help_request.title, snippet: item.help_request.description };
    case 'poll':
      return { kind: 'Poll', title: item.poll.question, snippet: null };
    case 'offer':
      return { kind: 'Offer', title: item.offer.title, snippet: item.offer.description };
    case 'post':
      return { kind: 'Post', title: item.post.caption ?? '', snippet: null };
    case 'progress_update':
      return { kind: 'Progress update', title: item.progress_update.body, snippet: item.progress_update.goal_label };
    default:
      return { kind: '', title: '', snippet: null };
  }
}

/**
 * One compact row in the Discover Browse preview — a kind label, a one-line
 * title and an optional one-line snippet, so several items scan at a glance
 * instead of each filling the screen as a full FeedItemCard. Tapping opens the
 * item's full detail (stashed in memory, same path as the profile grid tiles),
 * where the card and its actions live.
 */
export function BrowsePreviewRow({ item }: { item: FeedItem }) {
  const theme = useTheme();
  const { kind, title, snippet } = describe(item);

  return (
    <Surface
      onPress={() => {
        stashFeedItem(item);
        router.push(`/post/${item.id}`);
      }}
      accessibilityLabel={title ? `${kind}: ${title}` : kind}
      style={styles.row}>
      <View style={styles.body}>
        <ThemedText type="small" style={{ color: theme.accent }}>
          {kind}
        </ThemedText>
        {title ? (
          <ThemedText type="smallBold" numberOfLines={1}>
            {title}
          </ThemedText>
        ) : null}
        {snippet ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {snippet}
          </ThemedText>
        ) : null}
      </View>
      <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} />
    </Surface>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.three,
    paddingHorizontal: Spacing.three,
    gap: Spacing.two,
    marginHorizontal: ScreenInset,
    marginBottom: Spacing.two,
  },
  body: {
    flex: 1,
    gap: 2,
  },
});
