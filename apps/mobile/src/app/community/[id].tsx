import { Ionicons } from '@expo/vector-icons';
import { isFeatureEnabled } from '@feedforward/shared';
import { FlashList } from '@shopify/flash-list';
import { router, useFocusEffect, useLocalSearchParams, useNavigation } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ChallengeCard } from '@/components/community/challenge-card';
import { BrowsePreviewRow } from '@/components/discover/browse-preview-row';
import { OfflineNotice } from '@/components/form/offline-notice';
import { PrimaryButton } from '@/components/form/primary-button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useNetworkStatus } from '@/hooks/use-network-status';
import { useTheme } from '@/hooks/use-theme';
import { useCommunityChallenges } from '@/lib/use-challenges';
import { confirmDestructiveAction } from '@/lib/confirm-action';
import { useCommunity } from '@/lib/use-communities';
import { useProfileFeed } from '@/lib/use-profile-feed';

const COMMUNITIES_ENABLED = isFeatureEnabled('communities_v1');

/**
 * A community's own screen: metadata, owner, member count, and the
 * lifecycle actions (Join/Leave/Mute/Create Post). Deliberately no
 * roster/member list and no owner-management controls — both explicitly
 * out of Task 9.8's approved scope, even though Task 9.7 made a roster
 * safe to build. Join requires no confirmation (an ordinary, unambiguous
 * user action); Leave does, via the same confirmDestructiveAction helper
 * edit-profile.tsx's avatar/banner/logo removal already uses. Gated by
 * communities_v1 at the route level, same guard as my-communities.tsx/
 * create-community.tsx.
 */
export default function CommunityDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const navigation = useNavigation();
  const theme = useTheme();

  const { community, ownerName, membership, memberCount, isLoading, isMutating, error, refresh, join, leave, setMute } =
    useCommunity(id);
  const [actionError, setActionError] = useState<string | null>(null);
  const { isOnline } = useNetworkStatus();

  // The community's own posts, shown to members (you join to see the feed).
  // Null community id while loading or for non-members disables the fetch.
  const feed = useProfileFeed({ type: 'community', communityId: membership.isMember ? (id ?? null) : null });

  // The community's challenges (members only). Refresh on focus so a challenge
  // just created on the create-challenge screen appears on return.
  const challenges = useCommunityChallenges(membership.isMember ? id : undefined);
  const refreshChallenges = challenges.refresh;
  useFocusEffect(
    useCallback(() => {
      if (membership.isMember) refreshChallenges();
    }, [membership.isMember, refreshChallenges])
  );

  useEffect(() => {
    if (!COMMUNITIES_ENABLED) {
      router.replace('/(tabs)');
    }
  }, []);

  useLayoutEffect(() => {
    if (community) {
      navigation.setOptions({ title: community.name });
    }
  }, [navigation, community]);

  if (!COMMUNITIES_ENABLED) {
    return null;
  }

  async function handleJoin() {
    setActionError(null);
    if (!isOnline) {
      setActionError("You're offline. Connect to the internet to join.");
      return;
    }
    const result = await join();
    if (!result.ok) setActionError(result.error);
  }

  async function handleLeave() {
    const confirmed = await confirmDestructiveAction({
      title: 'Leave this community?',
      confirmLabel: 'Leave',
    });
    if (!confirmed) return;
    setActionError(null);
    if (!isOnline) {
      setActionError("You're offline. Connect to the internet to leave.");
      return;
    }
    const result = await leave();
    if (!result.ok) setActionError(result.error);
  }

  async function handleMuteToggle(nextMuted: boolean) {
    setActionError(null);
    if (!isOnline) {
      setActionError("You're offline. Connect to the internet to change this setting.");
      return;
    }
    const result = await setMute(nextMuted);
    if (!result.ok) setActionError(result.error);
  }

  function handleCreatePost() {
    if (!id) return;
    router.push({ pathname: '/create/post', params: { communityId: id } });
  }

  if (isLoading) {
    return (
      <ThemedView style={styles.flex}>
        <SafeAreaView style={styles.flex} edges={['bottom', 'left', 'right']}>
          <View style={styles.center}>
            <ActivityIndicator />
          </View>
        </SafeAreaView>
      </ThemedView>
    );
  }

  if (error || !community) {
    return (
      <ThemedView style={styles.flex}>
        <SafeAreaView style={styles.flex} edges={['bottom', 'left', 'right']}>
          <View style={styles.center}>
            <Ionicons name="alert-circle-outline" size={32} color={theme.textSecondary} />
            <ThemedText type="default" themeColor="textSecondary" style={styles.centerText}>
              {error ?? 'This community could not be found.'}
            </ThemedText>
            {/* F4 (Year 1.5 frontend audit) — refresh() already existed on
                useCommunity; this screen just never called it. Matches
                profile/[username].tsx's own retry pattern. */}
            <PrimaryButton label="Try again" variant="secondary" onPress={refresh} />
          </View>
        </SafeAreaView>
      </ThemedView>
    );
  }

  const isOwner = membership.role === 'owner';

  const listHeader = (
    <View style={styles.header}>
      <ThemedText type="title">{community.name}</ThemedText>

      {community.description ? (
        <ThemedText type="default" themeColor="textSecondary" style={styles.description}>
          {community.description}
        </ThemedText>
      ) : null}

      <View style={[styles.metaRow, { borderColor: theme.border }]}>
        <ThemedText type="small" themeColor="textSecondary">
          Owner
        </ThemedText>
        <ThemedText type="small">{ownerName ?? 'Unknown'}</ThemedText>
      </View>
      <View style={[styles.metaRow, { borderColor: theme.border }]}>
        <ThemedText type="small" themeColor="textSecondary">
          Members
        </ThemedText>
        <ThemedText type="small">{memberCount ?? '—'}</ThemedText>
      </View>

      {actionError ? (
        <ThemedText type="small" style={[styles.error, { color: theme.error }]}>
          {actionError}
        </ThemedText>
      ) : null}

      {!isOnline ? (
        <OfflineNotice message="You're offline. Connect to the internet to join, leave, or change settings." />
      ) : null}

      {!membership.isMember ? (
        <PrimaryButton label="Join" onPress={handleJoin} isLoading={isMutating} disabled={!isOnline} />
      ) : (
        <>
          <PrimaryButton label="New post" onPress={handleCreatePost} />

          <View style={[styles.toggleRow, { borderColor: theme.border }]}>
            <ThemedText type="default">Mute</ThemedText>
            {isMutating ? (
              <ActivityIndicator size="small" />
            ) : (
              <Switch
                value={membership.isMuted}
                onValueChange={handleMuteToggle}
                disabled={!isOnline}
                trackColor={{ true: theme.accent, false: theme.border }}
                thumbColor="#FFFFFF"
                accessibilityRole="switch"
                accessibilityState={{ checked: membership.isMuted }}
              />
            )}
          </View>

          {!isOwner ? (
            <PrimaryButton
              label="Leave"
              variant="secondary"
              onPress={handleLeave}
              isLoading={isMutating}
              disabled={!isOnline}
            />
          ) : null}

          <View style={styles.sectionHeaderRow}>
            <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionLabelText}>
              Challenges
            </ThemedText>
            <Pressable
              onPress={() => id && router.push({ pathname: '/create-challenge', params: { communityId: id } })}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="New challenge">
              <ThemedText type="smallBold" style={{ color: theme.accent }}>
                New
              </ThemedText>
            </Pressable>
          </View>
          {challenges.isLoading ? (
            <ActivityIndicator style={styles.feedStatus} />
          ) : challenges.error ? (
            <ThemedText type="small" style={[styles.feedStatus, { color: theme.error }]}>
              {challenges.error}
            </ThemedText>
          ) : challenges.challenges.length === 0 ? (
            <ThemedText type="default" themeColor="textSecondary" style={styles.feedStatus}>
              No challenges yet — start one.
            </ThemedText>
          ) : (
            <View style={styles.challengeList}>
              {challenges.challenges.map((challenge) => (
                <ChallengeCard key={challenge.id} challenge={challenge} onJoin={challenges.join} />
              ))}
            </View>
          )}

          <ThemedText type="smallBold" themeColor="textSecondary" style={styles.feedLabel}>
            Posts
          </ThemedText>
          {feed.isLoading ? (
            <ActivityIndicator style={styles.feedStatus} />
          ) : feed.error ? (
            <ThemedText type="small" style={[styles.feedStatus, { color: theme.error }]}>
              {feed.error}
            </ThemedText>
          ) : feed.items.length === 0 ? (
            <ThemedText type="default" themeColor="textSecondary" style={styles.feedStatus}>
              No posts yet — be the first.
            </ThemedText>
          ) : null}
        </>
      )}
    </View>
  );

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['bottom', 'left', 'right']}>
        <FlashList
          data={feed.items}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <BrowsePreviewRow item={item} />}
          ListHeaderComponent={listHeader}
          onEndReached={membership.isMember ? feed.loadMore : undefined}
          onEndReachedThreshold={0.5}
          ListFooterComponent={feed.isLoadingMore ? <ActivityIndicator style={styles.feedStatus} /> : null}
        />
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
    gap: Spacing.two,
  },
  centerText: {
    textAlign: 'center',
  },
  header: {
    padding: Spacing.four,
    gap: Spacing.three,
  },
  description: {
    marginTop: -Spacing.two,
  },
  feedLabel: {
    marginTop: Spacing.two,
    textTransform: 'uppercase',
  },
  sectionHeaderRow: {
    marginTop: Spacing.two,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionLabelText: {
    textTransform: 'uppercase',
  },
  challengeList: {
    gap: Spacing.two,
  },
  feedStatus: {
    paddingVertical: Spacing.three,
    textAlign: 'center',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 12,
    padding: Spacing.three,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 12,
    padding: Spacing.three,
  },
  error: {
  },
});
