import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

/**
 * F10 (Launch Blocker 2) — a small, non-interactive reputation signal,
 * used identically on both (tabs)/profile.tsx (own profile) and
 * profile/[username].tsx (public profile) so the two never visually
 * drift. Deliberately not tappable and not a link to any follower/
 * following list — no such list exists, per the approved scope.
 *
 * Loading and "unavailable" (a failed fetch, or a blocked pair returning
 * no row) both render nothing — this is secondary profile chrome, not a
 * primary action, so a failure here shouldn't show an alarming error;
 * the row just doesn't appear.
 */
export function FollowCounts({
  followerCount,
  followingCount,
  isLoading,
}: {
  followerCount: number | null;
  followingCount: number | null;
  isLoading: boolean;
}) {
  if (isLoading || followerCount === null || followingCount === null) return null;

  return (
    <View style={styles.row}>
      <ThemedText type="small" themeColor="textSecondary">
        <ThemedText type="smallBold" themeColor="text">
          {followerCount}
        </ThemedText>{' '}
        {followerCount === 1 ? 'Follower' : 'Followers'}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        <ThemedText type="smallBold" themeColor="text">
          {followingCount}
        </ThemedText>{' '}
        Following
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: Spacing.three,
    marginTop: Spacing.two,
  },
});
