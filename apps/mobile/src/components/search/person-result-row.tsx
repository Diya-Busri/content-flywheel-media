import { Ionicons } from '@expo/vector-icons';
import type { Profile } from '@feedforward/shared';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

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
  const initial = name.charAt(0).toUpperCase();

  return (
    <Surface
      onPress={() => router.push(`/profile/${profile.username}`)}
      accessibilityLabel={`View ${name}'s profile`}
      style={styles.row}>
      <View style={[styles.avatar, { backgroundColor: theme.backgroundElement }]}>
        <ThemedText type="smallBold">{initial}</ThemedText>
      </View>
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
    marginHorizontal: Spacing.four,
    marginBottom: Spacing.two,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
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
