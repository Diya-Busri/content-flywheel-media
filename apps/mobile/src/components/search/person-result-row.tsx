import { Ionicons } from '@expo/vector-icons';
import type { Profile } from '@feedforward/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';

import { InitialAvatar } from '@/components/initial-avatar';
import { Surface } from '@/components/surface';
import { ThemedText } from '@/components/themed-text';
import { Radius, ScreenInset, Spacing } from '@/constants/theme';
import { useNetworkStatus } from '@/hooks/use-network-status';
import { useTheme } from '@/hooks/use-theme';
import { useFollowAccount } from '@/lib/use-follow';

/** A search result row for a person — same avatar/name/username visual
 * language as FeedItemHeader, standalone since a search result has no
 * createdAt to show. The avatar/name area navigates to /profile/[username];
 * with `showFollow`, a Follow pill sits on the right so a suggested account
 * can be followed inline without a round-trip through its profile (a separate
 * touch target, so it never triggers the navigation). */
export function PersonResultRow({ profile, showFollow = false }: { profile: Profile; showFollow?: boolean }) {
  const theme = useTheme();
  const name = profile.display_name ?? profile.username;

  return (
    <Surface style={styles.row}>
      <Pressable
        style={({ pressed }) => [styles.main, { opacity: pressed ? 0.7 : 1 }]}
        onPress={() => router.push(`/profile/${profile.username}`)}
        accessibilityRole="button"
        accessibilityLabel={`View ${name}'s profile`}>
        <InitialAvatar name={name} />
        <View style={styles.text}>
          <View style={styles.nameRow}>
            <ThemedText type="smallBold">{name}</ThemedText>
            {profile.is_private ? <Ionicons name="lock-closed" size={13} color={theme.textSecondary} /> : null}
          </View>
          <ThemedText type="small" themeColor="textSecondary">
            @{profile.username}
          </ThemedText>
        </View>
      </Pressable>
      {showFollow ? <FollowButton profileId={profile.id} /> : null}
    </Surface>
  );
}

/** Inline follow affordance — optimistic, one-way to "Following" here (the
 * profile screen owns unfollow). Mirrors the feed empty-state's suggested-
 * account follow, including the offline Alert pre-check. */
function FollowButton({ profileId }: { profileId: string }) {
  const theme = useTheme();
  const { follow } = useFollowAccount();
  const { isOnline } = useNetworkStatus();
  const [busy, setBusy] = useState(false);
  const [followed, setFollowed] = useState(false);

  async function handleFollow() {
    if (!isOnline) {
      Alert.alert("You're offline", 'Connect to the internet to follow this account.');
      return;
    }
    setBusy(true);
    const result = await follow(profileId);
    setBusy(false);
    if (!result.ok) {
      Alert.alert('Could not follow this account', result.error);
      return;
    }
    setFollowed(true);
  }

  if (followed) {
    return (
      <ThemedText type="small" themeColor="textSecondary" style={styles.followState}>
        Following
      </ThemedText>
    );
  }

  return (
    <Pressable
      onPress={handleFollow}
      disabled={busy}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel="Follow"
      style={({ pressed }) => [styles.followButton, { borderColor: theme.accent, opacity: pressed ? 0.6 : 1 }]}>
      {busy ? (
        <ActivityIndicator size="small" color={theme.accent} />
      ) : (
        <ThemedText type="smallBold" style={{ color: theme.accent }}>
          Follow
        </ThemedText>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    gap: Spacing.two,
    // The shared screen-edge inset (DSC-1), matching the feed cards and section
    // labels this row sits among. Only used on Discover today.
    marginHorizontal: ScreenInset,
    marginBottom: Spacing.two,
  },
  // The tap-to-profile area — flexes to fill the row so search rows (no Follow
  // pill) stay fully tappable, and shrinks to leave room for the pill.
  main: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  followButton: {
    borderWidth: 1,
    borderRadius: Radius.full,
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.three,
  },
  followState: {
    paddingHorizontal: Spacing.two,
  },
});
