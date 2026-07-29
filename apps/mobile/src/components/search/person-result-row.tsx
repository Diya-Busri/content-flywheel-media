import { Ionicons } from '@expo/vector-icons';
import type { Profile } from '@feedforward/shared';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { InitialAvatar } from '@/components/initial-avatar';
import { Surface } from '@/components/surface';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** A search result row for a person — same avatar/name/username visual
 * language as FeedItemHeader, standalone since a search result has no
 * createdAt to show. Tapping navigates to the same /profile/[username]
 * route every other avatar in the app now opens. */
export function PersonResultRow({ profile }: { profile: Profile }) {
  const theme = useTheme();
  const name = profile.display_name ?? profile.username;

  return (
    <Surface
      onPress={() => router.push(`/profile/${profile.username}`)}
      accessibilityLabel={`View ${name}'s profile`}
      style={styles.row}>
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
    </Surface>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.three,
    paddingHorizontal: Spacing.three,
    gap: Spacing.three,
    // Aligned to Discover's single screen-edge inset (16), matching the feed
    // cards and section labels this row sits among (Phase 0.1). Only used on
    // Discover today, so this is Discover-scoped.
    marginHorizontal: Spacing.three,
    marginBottom: Spacing.two,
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
});
