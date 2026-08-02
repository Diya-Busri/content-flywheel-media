import { Ionicons } from '@expo/vector-icons';
import type { FeedItem } from '@feedforward/shared';
import { FlashList } from '@shopify/flash-list';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FeedItemCard } from '@/components/feed/feed-item-card';
import { PrimaryButton } from '@/components/form/primary-button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius, ScreenInset, Spacing } from '@/constants/theme';
import { useNetworkStatus } from '@/hooks/use-network-status';
import { useTheme } from '@/hooks/use-theme';
import { getStashedChallenge } from '@/lib/challenge-handoff';
import { useChallengeActions, useChallengeStreak } from '@/lib/use-challenges';
import { useProfileFeed } from '@/lib/use-profile-feed';

/** yyyy-mm-dd → "Aug 6", parsed as a local date (not UTC) so it doesn't slip a day. */
function formatDay(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  if (!year || !month || !day) return isoDate;
  return new Date(year, month - 1, day).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

/**
 * A challenge's detail: its header (title, run, participant count) plus the
 * activity feed of every member's logged updates (get_challenge_feed, via
 * useProfileFeed's `challenge` source — full FeedItemCards so members can
 * read and cheer each other's progress). "Log today" opens the composer
 * tagged to this challenge; a non-participant sees "Join" first. The header
 * data is handed over in memory from the tapped card.
 */
export default function ChallengeDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useTheme();
  const { isOnline } = useNetworkStatus();
  const { join } = useChallengeActions();
  const [challenge, setChallenge] = useState(() => (id ? getStashedChallenge(id) : null));
  const [isJoining, setIsJoining] = useState(false);

  const feed = useProfileFeed({ type: 'challenge', challengeId: id ?? null });
  const refreshFeed = feed.refresh;
  const { streak, refresh: refreshStreak } = useChallengeStreak(id);
  // A log posted from this challenge's composer lands back here — refresh the
  // activity feed and the streak on focus so both reflect it.
  useFocusEffect(
    useCallback(() => {
      refreshFeed();
      refreshStreak();
    }, [refreshFeed, refreshStreak])
  );

  async function handleJoin() {
    if (!id) return;
    if (!isOnline) {
      Alert.alert("You're offline", 'Connect to the internet to join this challenge.');
      return;
    }
    setIsJoining(true);
    const result = await join(id);
    setIsJoining(false);
    if (!result.ok) {
      Alert.alert('Could not join', result.error ?? 'Please try again.');
      return;
    }
    setChallenge((prev) => (prev ? { ...prev, joined: true, participant_count: prev.participant_count + 1 } : prev));
  }

  const meta = challenge
    ? `${formatDay(challenge.starts_on)} – ${formatDay(challenge.ends_on)} · ${challenge.participant_count} ${
        challenge.participant_count === 1 ? 'person' : 'people'
      }`
    : null;

  const header = (
    <View style={styles.header}>
      <ThemedText type="subtitle" style={styles.title}>
        {challenge?.title ?? 'Challenge'}
      </ThemedText>
      {challenge?.description ? (
        <ThemedText type="default" themeColor="textSecondary" style={styles.description}>
          {challenge.description}
        </ThemedText>
      ) : null}
      {meta ? (
        <ThemedText type="small" themeColor="textSecondary">
          {meta}
        </ThemedText>
      ) : null}

      {streak > 0 ? (
        <View style={styles.streakRow}>
          <Ionicons name="flame" size={16} color="#F59E0B" />
          <ThemedText type="smallBold" style={styles.streakText}>
            {streak} day{streak === 1 ? '' : 's'} streak
          </ThemedText>
        </View>
      ) : null}

      {challenge && !challenge.joined ? (
        <PrimaryButton label="Join challenge" onPress={handleJoin} isLoading={isJoining} disabled={!isOnline} />
      ) : (
        <Pressable
          onPress={() => router.push({ pathname: '/create/progress-update', params: { challengeId: id } })}
          accessibilityRole="button"
          accessibilityLabel="Log today"
          style={({ pressed }) => [styles.logButton, { backgroundColor: theme.accent, opacity: pressed ? 0.8 : 1 }]}>
          <ThemedText type="smallBold" style={styles.logLabel}>
            Log today
          </ThemedText>
        </Pressable>
      )}

      <ThemedText type="smallBold" themeColor="textSecondary" style={styles.activityLabel}>
        Activity
      </ThemedText>
      {feed.isLoading ? (
        <ActivityIndicator style={styles.status} />
      ) : feed.error ? (
        <ThemedText type="small" style={[styles.status, { color: theme.error }]}>
          {feed.error}
        </ThemedText>
      ) : feed.items.length === 0 ? (
        <ThemedText type="default" themeColor="textSecondary" style={styles.status}>
          No logs yet — be the first.
        </ThemedText>
      ) : null}
    </View>
  );

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['bottom']}>
        <FlashList<FeedItem>
          data={feed.items}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <FeedItemCard item={item} isActive={false} onDeleted={refreshFeed} />}
          getItemType={(item) => item.kind}
          ListHeaderComponent={header}
          onEndReached={feed.loadMore}
          onEndReachedThreshold={0.5}
          ListFooterComponent={feed.isLoadingMore ? <ActivityIndicator style={styles.status} /> : null}
        />
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: {
    paddingHorizontal: ScreenInset,
    paddingTop: Spacing.three,
    gap: Spacing.two,
  },
  title: {
    fontSize: 26,
  },
  description: {
    marginBottom: Spacing.one,
  },
  streakRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  streakText: {
    color: '#F59E0B',
  },
  logButton: {
    alignSelf: 'flex-start',
    borderRadius: Radius.full,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.four,
    marginTop: Spacing.one,
  },
  logLabel: {
    color: '#FFFFFF',
  },
  activityLabel: {
    marginTop: Spacing.three,
    textTransform: 'uppercase',
  },
  status: {
    paddingVertical: Spacing.four,
    textAlign: 'center',
  },
});
