import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useLayoutEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/form/primary-button';
import { ProfileContentList } from '@/components/profile/profile-content-list';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useBlockUser } from '@/lib/use-blocks';
import { useProfile } from '@/lib/use-profile';

/**
 * The public profile route anticipated by feed-item-header.tsx's own
 * comment since Phase 1's plan was written. Content visibility reuses
 * feed_items_is_visible_to() unchanged via get_profile_feed — a viewer
 * sees exactly what they'd also see in their own feed, never more.
 */
export default function PublicProfileScreen() {
  const { username } = useLocalSearchParams<{ username: string }>();
  const navigation = useNavigation();
  const theme = useTheme();

  const { profile, followStatus, isSelf, isLoading, isMutating, error, follow, unfollow } = useProfile(username);
  const { blockUser } = useBlockUser();
  const [isBlocking, setIsBlocking] = useState(false);

  // A private account's content is never visible to a non-follower under
  // feed_items_is_visible_to() regardless — this just avoids firing the
  // query at all for that case, and lets ProfileContentList's own status
  // block explain why, rather than showing a generic "no posts yet" that
  // would be misleading.
  const contentIsAccessible = Boolean(profile) && (isSelf || !profile!.is_private || followStatus === 'accepted');

  useLayoutEffect(() => {
    if (profile) {
      navigation.setOptions({ title: profile.display_name ?? profile.username });
    }
  }, [navigation, profile]);

  async function handleBlock() {
    if (!profile) return;
    setIsBlocking(true);
    const result = await blockUser(profile.id);
    setIsBlocking(false);
    if (!result.ok) {
      Alert.alert('Could not block this account', result.error);
      return;
    }
    // The profile no longer resolves for either party once blocked (see
    // get_profile_by_username's own comment) — nothing left to show here.
    router.replace('/(tabs)');
  }

  function handleReport() {
    if (!profile) return;
    router.push({ pathname: '/report', params: { kind: 'user', targetId: profile.id } });
  }

  function showMoreActions() {
    if (!profile) return;
    Alert.alert(profile.display_name ?? profile.username, undefined, [
      { text: `Report @${profile.username}`, onPress: handleReport },
      { text: `Block @${profile.username}`, style: 'destructive', onPress: handleBlock },
      { text: 'Cancel', style: 'cancel' },
    ]);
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

  if (error || !profile) {
    return (
      <ThemedView style={styles.flex}>
        <SafeAreaView style={styles.flex} edges={['bottom', 'left', 'right']}>
          <View style={styles.center}>
            <Ionicons name="alert-circle-outline" size={32} color={theme.textSecondary} />
            <ThemedText type="default" themeColor="textSecondary" style={styles.centerText}>
              {error ?? 'This profile could not be found.'}
            </ThemedText>
          </View>
        </SafeAreaView>
      </ThemedView>
    );
  }

  const authorName = profile.display_name ?? profile.username;
  const initial = authorName.charAt(0).toUpperCase();

  const header = (
    <View style={styles.header}>
      <View style={[styles.avatar, { backgroundColor: theme.backgroundElement }]}>
        <ThemedText type="title" style={styles.avatarInitial}>
          {initial}
        </ThemedText>
      </View>

      <View style={styles.nameRow}>
        <ThemedText type="subtitle" style={styles.displayName}>
          {authorName}
        </ThemedText>
        {profile.is_private ? <Ionicons name="lock-closed" size={16} color={theme.textSecondary} /> : null}
      </View>
      <ThemedText type="default" themeColor="textSecondary">
        @{profile.username}
      </ThemedText>

      {profile.bio ? (
        <ThemedText type="default" style={styles.bio}>
          {profile.bio}
        </ThemedText>
      ) : null}

      {!isSelf ? (
        <View style={styles.actionsRow}>
          <View style={styles.actions}>
            <PrimaryButton
              label={followStatus === 'accepted' ? 'Following' : followStatus === 'pending' ? 'Requested' : 'Follow'}
              variant={followStatus === 'none' ? 'primary' : 'secondary'}
              isLoading={isMutating}
              onPress={followStatus === 'none' ? follow : unfollow}
            />
          </View>
          <Pressable
            onPress={showMoreActions}
            disabled={isBlocking}
            accessibilityRole="button"
            accessibilityLabel="More actions"
            style={[styles.moreButton, { borderColor: theme.border }]}>
            <Ionicons name="ellipsis-horizontal" size={20} color={theme.text} />
          </Pressable>
        </View>
      ) : null}

      <View style={styles.sectionDivider} />
    </View>
  );

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['bottom', 'left', 'right']}>
        <ProfileContentList authorId={profile.id} contentIsAccessible={contentIsAccessible} header={header} />
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.five,
    paddingHorizontal: Spacing.four,
    gap: Spacing.two,
  },
  centerText: {
    textAlign: 'center',
  },
  header: {
    alignItems: 'center',
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.four,
  },
  avatar: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.three,
  },
  avatarInitial: {
    fontSize: 32,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  displayName: {
    fontSize: 22,
  },
  bio: {
    marginTop: Spacing.three,
    textAlign: 'center',
    maxWidth: 320,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    marginTop: Spacing.four,
    alignSelf: 'stretch',
  },
  actions: {
    flex: 1,
  },
  moreButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionDivider: {
    height: Spacing.four,
    alignSelf: 'stretch',
  },
});
