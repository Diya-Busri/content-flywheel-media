import type { FeedItem } from '@feedforward/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FeedItemCard } from '@/components/feed/feed-item-card';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { getStashedFeedItem } from '@/lib/feed-item-handoff';

/**
 * Single feed item, opened from a profile grid tile — the full card (its
 * media, body and the whole engagement row: cheer, save, share, the comment
 * button that opens the thread, and the author's own delete menu) rather than
 * the compact tile. The item is handed over in memory (see feed-item-handoff)
 * so there's no re-fetch; `isActive` is true because it's the single focused
 * item, so a video autoplays. A delete returns to wherever we came from.
 *
 * Read once via a lazy initializer (pure, strict-mode-safe). If the hand-off
 * is empty — a reload or a cold deep-link, which don't repopulate it — the
 * screen shows an unavailable message; making it robust to those entries
 * needs a get_feed_item RPC (the noted follow-up).
 */
export default function PostDetailScreen() {
  const { feedItemId } = useLocalSearchParams<{ feedItemId: string }>();
  const [item] = useState<FeedItem | null>(() => (feedItemId ? getStashedFeedItem(feedItemId) : null));

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['bottom']}>
        {item ? (
          <ScrollView contentContainerStyle={styles.content}>
            <FeedItemCard item={item} isActive onDeleted={() => router.back()} />
          </ScrollView>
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
