import { isFeatureEnabled } from '@feedforward/shared';
import { FlashList, type ViewToken } from '@shopify/flash-list';
import type { FeedItem } from '@feedforward/shared';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useNetworkStatus } from '@/hooks/use-network-status';
import { useAuth } from '@/lib/auth-context';
import { useCurrentDirection } from '@/lib/use-current-direction';
import { useFeed } from '@/lib/feed-context';

import { ContentFlywheelNudge } from '@/components/content-flywheel-nudge';
import { isContentFlywheelGoal } from '@/lib/content-flywheel';

import { CurrentDirectionCard } from './current-direction-card';
import { FeedCardSkeleton } from './feed-card-skeleton';
import { FeedEmptyState } from './feed-empty-state';
import { FeedErrorState } from './feed-error-state';
import { FeedItemCard } from './feed-item-card';
import { GoalOnboardingBanner } from './goal-onboarding-banner';
import { NewPostsBanner } from './new-posts-banner';

export function FeedScreen({ asMode = false }: { asMode?: boolean } = {}) {
  const theme = useTheme();
  const { isOnline } = useNetworkStatus();
  const { profile } = useAuth();
  const {
    items,
    isLoading,
    isLoadingMore,
    isRefreshing,
    hasMore,
    error,
    newPostsAvailable,
    suggestedAccounts,
    refresh,
    loadMore,
  } = useFeed();

  const [activeId, setActiveId] = useState<string | null>(null);
  // Session-only — see goal-onboarding-banner.tsx's own comment on why
  // this isn't persisted.
  const [goalBannerDismissed, setGoalBannerDismissed] = useState(false);
  const [cfNudgeDismissed, setCfNudgeDismissed] = useState(false);
  const showGoalBanner = !profile?.goal_onboarding_completed_at && !goalBannerDismissed;

  // Task 5.2 — mutually exclusive with showGoalBanner by construction:
  // that banner shows only before onboarding completes, this card only
  // after. useCurrentDirection lives here (not inside the card, which is
  // purely presentational) so its enabled param can gate the RPC call
  // itself, not just rendering.
  const showCurrentDirection = isFeatureEnabled('goal_personalisation_v1') && Boolean(profile?.goal_onboarding_completed_at);
  const {
    data: currentDirection,
    isLoading: isDirectionLoading,
    error: directionError,
    refresh: refreshDirection,
  } = useCurrentDirection(showCurrentDirection);

  // Refetches on every Home focus (e.g. returning from goal-details.tsx
  // after a stage/obstacle change) — refresh() itself no-ops when
  // showCurrentDirection is false, so this is safe to call unconditionally.
  useFocusEffect(
    useCallback(() => {
      refreshDirection();
    }, [refreshDirection])
  );

  const onViewableItemsChanged = useCallback(({ viewableItems }: { viewableItems: ViewToken<FeedItem>[] }) => {
    const firstViewable = viewableItems.find((token) => token.isViewable);
    setActiveId(firstViewable ? String(firstViewable.key) : null);
  }, []);

  // Keeps the current-direction card in sync with the feed's own
  // pull-to-refresh, so both surfaces refresh together on one gesture.
  const handleRefresh = useCallback(() => {
    refresh();
    refreshDirection();
  }, [refresh, refreshDirection]);

  if (isLoading) {
    return (
      <ThemedView style={styles.flex}>
        <SafeAreaView style={styles.flex} edges={asMode ? [] : ['top']}>
          <View style={styles.skeletonStack}>
            <FeedCardSkeleton />
            <FeedCardSkeleton />
            <FeedCardSkeleton />
          </View>
        </SafeAreaView>
      </ThemedView>
    );
  }

  if (error && items.length === 0) {
    return (
      <ThemedView style={styles.flex}>
        <FeedErrorState message={error} onRetry={refresh} />
      </ThemedView>
    );
  }

  if (items.length === 0) {
    return (
      <ThemedView style={styles.flex}>
        <FeedEmptyState suggestedAccounts={suggestedAccounts} />
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={asMode ? [] : ['top']}>
        {newPostsAvailable ? <NewPostsBanner onPress={refresh} /> : null}
        {showGoalBanner ? (
          <GoalOnboardingBanner
            onPress={() => router.push('/goal-welcome')}
            onDismiss={() => setGoalBannerDismissed(true)}
          />
        ) : null}
        {showCurrentDirection ? (
          <CurrentDirectionCard
            data={currentDirection}
            isLoading={isDirectionLoading}
            error={directionError}
            onRetry={refreshDirection}
            onPress={() => router.push('/goal-details')}
            onAddProgress={() => router.push('/create/progress-update')}
          />
        ) : null}
        {showCurrentDirection &&
        !cfNudgeDismissed &&
        isContentFlywheelGoal(currentDirection?.focus_goal?.goal_type_slug) ? (
          <ContentFlywheelNudge inset onDismiss={() => setCfNudgeDismissed(true)} />
        ) : null}
        {!isOnline ? (
          <View style={[styles.offlineBanner, { backgroundColor: theme.backgroundElement }]}>
            <ThemedText type="small" themeColor="textSecondary">
              You&apos;re offline — showing your last loaded posts.
            </ThemedText>
          </View>
        ) : null}
        <FlashList
          data={items}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <FeedItemCard item={item} isActive={item.id === activeId} onDeleted={refresh} />
          )}
          // Load-bearing for heterogeneous item recycling once more than
          // one kind exists — without this, FlashList can recycle a cell
          // of one kind into a cell of a differently-shaped kind and
          // thrash layout. A no-op today with only 'post' live.
          getItemType={(item) => item.kind}
          onViewableItemsChanged={onViewableItemsChanged}
          viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
          onEndReached={isOnline ? loadMore : undefined}
          onEndReachedThreshold={0.5}
          refreshing={isRefreshing}
          onRefresh={isOnline ? handleRefresh : undefined}
          ListFooterComponent={
            isLoadingMore ? (
              <View style={styles.footer}>
                <ActivityIndicator size="small" />
              </View>
            ) : error ? (
              <View style={styles.footer}>
                <ThemedText type="small" style={[styles.footerError, { color: theme.error }]} onPress={loadMore}>
                  Couldn&apos;t load more posts — tap to retry
                </ThemedText>
              </View>
            ) : !isRefreshing && !hasMore ? (
              <View style={styles.footer}>
                <ThemedText type="small" themeColor="textSecondary">
                  You&apos;re all caught up
                </ThemedText>
              </View>
            ) : null
          }
        />
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  skeletonStack: {
    paddingTop: Spacing.two,
  },
  offlineBanner: {
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
    alignItems: 'center',
  },
  footer: {
    paddingVertical: Spacing.four,
    alignItems: 'center',
  },
  footerError: {
  },
});
