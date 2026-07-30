import type { FeedItem } from '@feedforward/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FeedItemCard } from '@/components/feed/feed-item-card';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { notifyFeedItemDeleted } from '@/lib/feed-item-events';
import { getStashedFeedItem } from '@/lib/feed-item-handoff';
import { useFeedItem } from '@/lib/use-feed-item';

/**
 * Single feed item, opened from a profile grid tile — the full card (its
 * media, body and the whole engagement row: cheer, save, share, the comment
 * button that opens the thread, and the author's own delete menu) rather than
 * the compact tile. `isActive` is true because it's the single focused item,
 * so a video autoplays. A delete returns to wherever we came from.
 *
 * The item usually arrives via an in-memory hand-off (see feed-item-handoff),
 * read once through a lazy initializer (pure, strict-mode-safe) so the common
 * path is fetch-free. When the hand-off is empty — a reload, a cold deep-link
 * or a notification, which don't populate it — it falls back to fetching the
 * item by id (get_feed_item), so the screen works from any entry point.
 */
export default function PostDetailScreen() {
  const { feedItemId } = useLocalSearchParams<{ feedItemId: string }>();
  const [stashed] = useState<FeedItem | null>(() => (feedItemId ? getStashedFeedItem(feedItemId) : null));
  const { item: fetched, isLoading } = useFeedItem(feedItemId ?? null, !stashed);
  const item = stashed ?? fetched;

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['bottom']}>
        {item ? (
          <ScrollView contentContainerStyle={styles.content}>
            <FeedItemCard
              item={item}
              isActive
              onDeleted={() => {
                // Tell the grid (and any other mounted list) to drop this item,
                // then return to it — otherwise the deleted post lingers until
                // a manual refresh.
                notifyFeedItemDeleted(item.id);
                router.back();
              }}
            />
          </ScrollView>
        ) : isLoading ? (
          <View style={styles.empty}>
            <ActivityIndicator />
          </View>
        ) : (
          <View style={styles.empty}>
            <ThemedText type="default" themeColor="textSecondary" style={styles.emptyText}>
              This post isn’t available anymore.
            </ThemedText>
          </View>
        )}
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: {
    paddingTop: Spacing.three,
    paddingBottom: Spacing.five,
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
  },
  emptyText: {
    textAlign: 'center',
  },
});
