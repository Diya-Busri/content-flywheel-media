import { Ionicons } from '@expo/vector-icons';
import type { FeedItem } from '@feedforward/shared';
import { FlashList } from '@shopify/flash-list';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { FeedItemCard } from '@/components/feed/feed-item-card';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useProfileFeed } from '@/lib/use-profile-feed';

/**
 * The single content-history list, shared by the public profile route
 * (/profile/[username].tsx) and the signed-in user's own Profile tab
 * ((tabs)/profile.tsx) — one FlashList backed by useProfileFeed, so
 * neither screen owns a second copy of the list-rendering or the
 * pagination/loading/empty/error logic. `header` is the caller's own
 * profile-metadata block (avatar, name, bio, follow button or edit-
 * profile controls — whatever differs per screen); it renders inside
 * this FlashList's own ListHeaderComponent, followed immediately by the
 * status block, so the header stays visible and the empty/loading/error
 * states render beneath it rather than replacing the screen. This
 * FlashList is the screen's only scrolling owner — callers must not wrap
 * it in a ScrollView.
 */
export function ProfileContentList({
  authorId,
  contentIsAccessible,
  header,
}: {
  authorId: string | null;
  contentIsAccessible: boolean;
  header: ReactNode;
}) {
  const theme = useTheme();
  const [activeId, setActiveId] = useState<string | null>(null);

  const { items, isLoading, isLoadingMore, error, loadMore, refresh } = useProfileFeed(
    contentIsAccessible ? authorId : null
  );

  const statusBlock = !contentIsAccessible ? (
    <View style={styles.status}>
      <Ionicons name="lock-closed-outline" size={22} color={theme.textSecondary} />
      <ThemedText type="default" themeColor="textSecondary" style={styles.statusText}>
        This account is private. Follow to see their posts.
      </ThemedText>
    </View>
  ) : isLoading ? (
    <View style={styles.status}>
      <ActivityIndicator />
    </View>
  ) : error ? (
    <View style={styles.status}>
      <ThemedText type="small" style={[styles.errorText, { color: theme.error }]}>
        {error}
      </ThemedText>
    </View>
  ) : items.length === 0 ? (
    <View style={styles.status}>
      <ThemedText type="default" themeColor="textSecondary">
        No posts yet.
      </ThemedText>
    </View>
  ) : null;

  const listHeader = (
    <View>
      {header}
      {statusBlock}
    </View>
  );

  return (
    <FlashList<FeedItem>
      data={contentIsAccessible && !isLoading && !error ? items : []}
      keyExtractor={(item) => item.id}
      renderItem={({ item }) => (
        <FeedItemCard item={item} isActive={item.id === activeId} onDeleted={refresh} />
      )}
      getItemType={(item) => item.kind}
      onViewableItemsChanged={({ viewableItems }) => {
        const firstViewable = viewableItems.find((token) => token.isViewable);
        setActiveId(firstViewable ? String(firstViewable.key) : null);
      }}
      viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
      onEndReached={contentIsAccessible ? loadMore : undefined}
      onEndReachedThreshold={0.5}
      ListHeaderComponent={listHeader}
      ListFooterComponent={isLoadingMore ? <ActivityIndicator style={styles.footer} /> : null}
    />
  );
}

const styles = StyleSheet.create({
  status: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.five,
    paddingHorizontal: Spacing.four,
    gap: Spacing.two,
  },
  statusText: {
    textAlign: 'center',
  },
  errorText: {
  },
  footer: {
    paddingVertical: Spacing.four,
  },
});
