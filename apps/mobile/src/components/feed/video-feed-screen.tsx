import { Ionicons } from '@expo/vector-icons';
import type { FeedPost } from '@feedforward/shared';
import { FlashList, type ViewToken } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Dimensions, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Colors, Spacing } from '@/constants/theme';
import { useNetworkStatus } from '@/hooks/use-network-status';
import { useVideoFeed } from '@/lib/use-video-feed';

import { FeedErrorState } from './feed-error-state';
import { VideoFeedCard } from './video-feed-card';

/**
 * VideoFeedCard owns the close (X) control once there's at least one item
 * to render — but the loading/error/empty states below never reach
 * VideoFeedCard at all, and this screen has no native header (see
 * app/_layout.tsx's video-feed Stack.Screen: headerShown: false) to fall
 * back on. Without this, a viewer landing on an empty feed — the only
 * state reachable while no real video content exists anywhere yet — would
 * have no visible way back out short of a browser/hardware back gesture.
 */
function CloseButton() {
  const insets = useSafeAreaInsets();
  return (
    <Pressable
      onPress={() => router.back()}
      accessibilityRole="button"
      accessibilityLabel="Close video feed"
      hitSlop={8}
      style={[styles.closeButton, { top: insets.top + Spacing.two }]}>
      <Ionicons name="close" size={26} color="#fff" />
    </Pressable>
  );
}

const SCREEN_HEIGHT = Dimensions.get('window').height;

/**
 * The dedicated full-screen vertical video feed (Task 4.3) — reuses
 * feed-screen.tsx's onViewableItemsChanged/activeId pattern for
 * one-active-at-a-time playback, at a much higher visibility threshold
 * (95%, vs the card feed's 60%) since a paging full-screen list should
 * only ever consider an item "active" once it has essentially fully
 * settled into view, not merely scrolled partway on screen. AppState
 * driven pause: backgrounding the app is treated the same as scrolling
 * the item off-screen, so a video never keeps playing (and making sound)
 * while the app isn't visible.
 */
export function VideoFeedScreen({ asMode = false }: { asMode?: boolean } = {}) {
  const { isOnline } = useNetworkStatus();
  const { items, isLoading, isLoadingMore, isRefreshing, hasMore, error, refresh, loadMore, toggleLike, toggleBookmark, shareItem } =
    useVideoFeed();

  const [activeId, setActiveId] = useState<string | null>(null);
  const [isAppActive, setIsAppActive] = useState(AppState.currentState === 'active');
  // Full-screen paging must snap by the actual container height, not the raw
  // window height — as a Home mode the tab bar (and switcher) reduce the
  // available space. Defaults to the window height until first layout.
  const [containerHeight, setContainerHeight] = useState(SCREEN_HEIGHT);

  const onViewableItemsChanged = useCallback(({ viewableItems }: { viewableItems: ViewToken<FeedPost>[] }) => {
    const firstViewable = viewableItems.find((token) => token.isViewable);
    setActiveId(firstViewable ? String(firstViewable.key) : null);
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      setIsAppActive(nextState === 'active');
    });
    return () => subscription.remove();
  }, []);

  if (isLoading) {
    return (
      <ThemedView style={styles.flex}>
        {asMode ? null : <CloseButton />}
        <View style={styles.center}>
          <ActivityIndicator size="large" />
        </View>
      </ThemedView>
    );
  }

  if (error && items.length === 0) {
    return (
      <ThemedView style={styles.flex}>
        {asMode ? null : <CloseButton />}
        <FeedErrorState message={error} onRetry={refresh} />
      </ThemedView>
    );
  }

  if (items.length === 0) {
    return (
      <ThemedView style={styles.flex}>
        {asMode ? null : <CloseButton />}
        <View style={styles.center}>
          <ThemedText type="default" themeColor="textSecondary">
            No videos yet.
          </ThemedText>
        </View>
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.flex} onLayout={(event) => setContainerHeight(event.nativeEvent.layout.height)}>
      <FlashList
        data={items}
        keyExtractor={(post) => post.id}
        renderItem={({ item }) => (
          <VideoFeedCard
            post={item}
            cellHeight={containerHeight}
            asMode={asMode}
            isActive={isAppActive && item.id === activeId}
            onToggleLike={() => toggleLike(item.id)}
            onToggleBookmark={() => toggleBookmark(item.id)}
            onShare={() => shareItem(item.id)}
          />
        )}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={{ itemVisiblePercentThreshold: 95 }}
        pagingEnabled
        snapToInterval={containerHeight}
        decelerationRate="fast"
        showsVerticalScrollIndicator={false}
        onEndReached={isOnline ? loadMore : undefined}
        onEndReachedThreshold={0.8}
        refreshing={isRefreshing}
        onRefresh={isOnline ? refresh : undefined}
        ListFooterComponent={
          isLoadingMore ? (
            <View style={[styles.footer, { height: containerHeight }]}>
              <ActivityIndicator size="small" color="#fff" />
            </View>
          ) : error ? (
            <View style={[styles.footer, { height: containerHeight }]}>
              <ThemedText type="small" style={styles.footerError} onPress={loadMore}>
                Couldn&apos;t load more videos — tap to retry
              </ThemedText>
            </View>
          ) : !isRefreshing && !hasMore ? (
            <View style={[styles.footer, { height: containerHeight }]}>
              <ThemedText type="small" style={styles.footerCaughtUp}>
                You&apos;re all caught up
              </ThemedText>
            </View>
          ) : null
        }
      />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: '#000' },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeButton: {
    position: 'absolute',
    left: Spacing.three,
    zIndex: 1,
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerError: {
    color: Colors.dark.error,
  },
  footerCaughtUp: {
    color: '#fff',
  },
});
