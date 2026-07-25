import { Ionicons } from '@expo/vector-icons';
import { isFeatureEnabled, type CommunityRole } from '@feedforward/shared';
import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/form/primary-button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { type MyCommunity, useMyCommunities } from '@/lib/use-communities';

const COMMUNITIES_ENABLED = isFeatureEnabled('communities_v1');

function roleLabel(role: CommunityRole): string | null {
  return role === 'owner' ? 'Owner' : null;
}

/**
 * The one place "which communities am I in" is shown, plus the entry
 * point to creating a new one — mirrors blocked-accounts.tsx's own
 * list-plus-entry-point shape. Deliberately not a browse/discovery
 * surface: only communities the caller already belongs to are ever
 * listed here (Task 9.8's own approved scope boundary — general
 * discovery is explicitly deferred). Gated by communities_v1 at the
 * route level, same guard video-feed.tsx already uses for
 * video_feed_v1: with the flag off, navigating here redirects straight
 * back.
 */
export default function MyCommunitiesScreen() {
  const theme = useTheme();
  const { communities, isLoading, error, refresh } = useMyCommunities();

  useEffect(() => {
    if (!COMMUNITIES_ENABLED) {
      router.replace('/(tabs)');
    }
  }, []);

  if (!COMMUNITIES_ENABLED) {
    return null;
  }

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['bottom', 'left', 'right']}>
        <Pressable
          onPress={() => router.push('/create-community')}
          accessibilityRole="button"
          style={[styles.newRow, { borderColor: theme.accent, backgroundColor: theme.backgroundSelected }]}>
          <Ionicons name="add-circle-outline" size={20} color={theme.accent} />
          <ThemedText type="smallBold" style={{ color: theme.accent }}>
            New community
          </ThemedText>
        </Pressable>

        {isLoading ? (
          <View style={styles.center}>
            <ActivityIndicator />
          </View>
        ) : error ? (
          <View style={styles.center}>
            <Ionicons name="alert-circle-outline" size={32} color={theme.textSecondary} />
            <ThemedText type="default" themeColor="textSecondary" style={styles.centerText}>
              {error}
            </ThemedText>
            <PrimaryButton label="Try again" variant="secondary" onPress={refresh} />
          </View>
        ) : communities.length === 0 ? (
          <View style={styles.center}>
            <View style={[styles.iconCircle, { backgroundColor: theme.backgroundElement }]}>
              <Ionicons name="people-outline" size={28} color={theme.accent} />
            </View>
            <ThemedText type="subtitle" style={styles.centerTitle}>
              No communities yet
            </ThemedText>
            <ThemedText type="default" themeColor="textSecondary" style={styles.centerText}>
              Communities you join or create will appear here.
            </ThemedText>
          </View>
        ) : (
          <FlashList<MyCommunity>
            data={communities}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.list}
            renderItem={({ item }) => (
              <Pressable
                onPress={() => router.push({ pathname: '/community/[id]', params: { id: item.id } })}
                accessibilityRole="button"
                style={[styles.row, { borderColor: theme.border }]}>
                <View style={styles.rowText}>
                  <ThemedText type="smallBold">{item.name}</ThemedText>
                  {roleLabel(item.role) ? (
                    <ThemedText type="small" themeColor="textSecondary">
                      {roleLabel(item.role)}
                    </ThemedText>
                  ) : null}
                </View>
                <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />
              </Pressable>
            )}
          />
        )}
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
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.two,
  },
  centerTitle: {
    textAlign: 'center',
  },
  centerText: {
    textAlign: 'center',
  },
  newRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 12,
    margin: Spacing.four,
    marginBottom: Spacing.two,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  list: {
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.four,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 12,
    padding: Spacing.three,
    marginBottom: Spacing.two,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
});
