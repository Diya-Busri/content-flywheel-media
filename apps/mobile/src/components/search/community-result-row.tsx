import { Ionicons } from '@expo/vector-icons';
import type { CommunitySearchResult } from '@feedforward/shared';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { InitialAvatar } from '@/components/initial-avatar';
import { Surface } from '@/components/surface';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * Task 13.2 — a search result row for a community, mirroring PersonResultRow's
 * own layout (icon circle, name, secondary line). Tapping navigates to the
 * same /community/[id] route my-communities.tsx already uses.
 */
export function CommunityResultRow({ community }: { community: CommunitySearchResult }) {
  const theme = useTheme();

  return (
    <Surface
      onPress={() => router.push({ pathname: '/community/[id]', params: { id: community.id } })}
      accessibilityLabel={`View ${community.name}`}
      style={styles.row}>
      <InitialAvatar name={community.name} />
      <View style={styles.text}>
        <View style={styles.nameRow}>
          <ThemedText type="smallBold">{community.name}</ThemedText>
          {community.is_member ? <Ionicons name="checkmark-circle" size={13} color={theme.accent} /> : null}
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          {community.member_count} member{community.member_count === 1 ? '' : 's'}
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
