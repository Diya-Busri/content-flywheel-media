import { Ionicons } from '@expo/vector-icons';
import type { Profile } from '@feedforward/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/form/primary-button';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useNetworkStatus } from '@/hooks/use-network-status';
import { useTheme } from '@/hooks/use-theme';
import { useFeed } from '@/lib/feed-context';

/**
 * Visually matches ScreenPlaceholder (same icon-circle treatment,
 * ThemedText types) but adds an action slot — ScreenPlaceholder's fixed
 * {icon,title,description} contract stays untouched for its other callers
 * (Alerts/Profile) rather than widening it for this one caller.
 */
export function FeedEmptyState({ suggestedAccounts }: { suggestedAccounts: Profile[] }) {
  const theme = useTheme();

  return (
    <SafeAreaView style={styles.flex}>
      <View style={styles.center}>
        <View style={[styles.iconCircle, { backgroundColor: theme.backgroundElement }]}>
          <Ionicons name="flag-outline" size={28} color={theme.accent} />
        </View>
        <ThemedText type="subtitle" style={styles.title}>
          Post your first update
        </ThemedText>
        <ThemedText type="default" themeColor="textSecondary" style={styles.description}>
          Share what you&apos;re building or learning — it&apos;s how people find you. You can follow others to
          fill your feed, too.
        </ThemedText>
        {/* T5 — the empty Home feed leads with producing (post first), not
            consuming: the primary action creates a Progress Update via the
            existing hero route, and "Find people to follow" is demoted to a
            secondary action. The Suggested Accounts list below is unchanged. */}
        <View style={styles.actions}>
          <PrimaryButton label="Share an update" onPress={() => router.push('/create/progress-update')} />
          <PrimaryButton
            label="Find people to follow"
            variant="secondary"
            onPress={() => router.push('/discover')}
          />
        </View>

        {suggestedAccounts.length > 0 ? (
          <View style={styles.suggestions}>
            <ThemedText type="small" themeColor="textSecondary" style={styles.suggestionsLabel}>
              Suggested accounts
            </ThemedText>
            {suggestedAccounts.slice(0, 5).map((account) => (
              <SuggestedAccountRow key={account.id} account={account} />
            ))}
          </View>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

function SuggestedAccountRow({ account }: { account: Profile }) {
  const theme = useTheme();
  const { followUser } = useFeed();
  const { isOnline } = useNetworkStatus();
  const [isFollowing, setIsFollowing] = useState(false);
  const [followed, setFollowed] = useState(false);

  // F10 — this row had no offline pre-check at all, unlike the profile
  // screen's own follow button. Uses the Alert-on-attempt pattern (shared
  // by block/report/delete/save elsewhere) rather than the profile
  // screen's disabled-button-plus-banner treatment, since this compact
  // row has no room for a persistent banner.
  async function handleFollow() {
    if (!isOnline) {
      Alert.alert("You're offline", 'Connect to the internet to follow this account.');
      return;
    }
    setIsFollowing(true);
    const result = await followUser(account.id);
    setIsFollowing(false);
    if (!result.ok) {
      Alert.alert('Could not follow this account', result.error);
      return;
    }
    setFollowed(true);
  }

  return (
    <View style={[styles.suggestionRow, { borderColor: theme.border }]}>
      <View style={styles.suggestionInfo}>
        <ThemedText type="smallBold">{account.display_name ?? account.username}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          @{account.username}
        </ThemedText>
      </View>
      {followed ? (
        <ThemedText type="small" themeColor="textSecondary">
          Following
        </ThemedText>
      ) : (
        <Pressable onPress={handleFollow} disabled={isFollowing} accessibilityRole="button">
          {isFollowing ? (
            <ActivityIndicator size="small" />
          ) : (
            <ThemedText type="smallBold" style={{ color: theme.accent }}>
              Follow
            </ThemedText>
          )}
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
  },
  iconCircle: {
    height: 56,
    width: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.three,
  },
  title: {
    fontSize: 22,
    marginBottom: Spacing.two,
    textAlign: 'center',
  },
  description: {
    textAlign: 'center',
    maxWidth: 280,
    marginBottom: Spacing.four,
  },
  actions: {
    alignSelf: 'stretch',
    gap: Spacing.three,
  },
  suggestions: {
    alignSelf: 'stretch',
    marginTop: Spacing.five,
  },
  suggestionsLabel: {
    marginBottom: Spacing.two,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  suggestionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 12,
    padding: Spacing.three,
    marginBottom: Spacing.two,
  },
  suggestionInfo: {
    gap: 2,
  },
});
