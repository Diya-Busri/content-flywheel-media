import { Ionicons } from '@expo/vector-icons';
import type { Profile } from '@feedforward/shared';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/form/primary-button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useNetworkStatus } from '@/hooks/use-network-status';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth-context';
import { useFollowAccount } from '@/lib/use-follow';
import { supabase } from '@/lib/supabase';

const SUGGESTION_LIMIT = 8;

function friendlyError(error: unknown, fallback: string): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message.length > 0) return message;
  }
  return fallback;
}

/**
 * Onboarding redesign, Task 2 — the last screen in the optional goal/
 * intent flow. Calls get_suggested_accounts directly, regardless of the
 * discovery_v2 flag — that flag only gates feed-context.tsx's unrelated
 * empty-Home-feed fallback (see its own comment), never the RPC itself,
 * which is unconditional server-side. Since this runs right after
 * goal-setup/intent-setup, the RPC's own goal/intent-based scoring is
 * already relevant on first use with zero new backend work.
 *
 * Now the flow's actual terminus: intent-setup.tsx's finish() forwards
 * here instead of completing onboarding itself — this screen calls
 * completeGoalOnboarding() on its own exit (whether or not the user
 * followed anyone) and returns to Home.
 */
export default function GoalSuggestedAccountsScreen() {
  const theme = useTheme();
  const { isOnline } = useNetworkStatus();
  const { completeGoalOnboarding } = useAuth();
  const { follow } = useFollowAccount();

  const [accounts, setAccounts] = useState<Profile[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);
  const [isFinishing, setIsFinishing] = useState(false);
  const [finishError, setFinishError] = useState<string | null>(null);

  const retry = useCallback(() => setRetryToken((prev) => prev + 1), []);

  useEffect(() => {
    let isCancelled = false;
    // setIsLoading/setError/setAccounts are deferred inside this
    // microtask (never called synchronously in the effect body),
    // matching use-search.ts's own established pattern for the same
    // react-hooks/set-state-in-effect rule.
    Promise.resolve().then(async () => {
      if (isCancelled) return;
      if (!supabase || !isOnline) {
        setIsLoading(false);
        return;
      }
      setIsLoading(true);
      setError(null);
      try {
        const { data, error: fetchError } = await supabase.rpc('get_suggested_accounts', {
          p_limit: SUGGESTION_LIMIT,
        });
        if (isCancelled) return;
        if (fetchError) throw fetchError;
        setAccounts((data as Profile[] | null) ?? []);
      } catch (err) {
        if (isCancelled) return;
        setError(friendlyError(err, 'Could not load suggestions.'));
      } finally {
        if (!isCancelled) setIsLoading(false);
      }
    });
    return () => {
      isCancelled = true;
    };
  }, [isOnline, retryToken]);

  async function handleDone() {
    setIsFinishing(true);
    setFinishError(null);
    const result = await completeGoalOnboarding();
    setIsFinishing(false);
    if (!result.ok) {
      setFinishError(result.error);
      return;
    }
    router.replace('/(tabs)');
  }

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex}>
        <View style={styles.content}>
          <ThemedText type="subtitle" style={styles.title}>
            A few people to start with
          </ThemedText>

          {isLoading ? (
            <View style={styles.center}>
              <ActivityIndicator />
            </View>
          ) : !isOnline && accounts.length === 0 ? (
            <View style={styles.center}>
              <ThemedText type="default" themeColor="textSecondary" style={styles.centerText}>
                You&apos;re offline. Connect to the internet to see suggestions.
              </ThemedText>
              <PrimaryButton label="Try again" variant="secondary" onPress={retry} />
            </View>
          ) : error ? (
            <View style={styles.center}>
              <ThemedText type="default" themeColor="textSecondary" style={styles.centerText}>
                {error}
              </ThemedText>
              <PrimaryButton label="Try again" variant="secondary" onPress={retry} />
            </View>
          ) : accounts.length === 0 ? (
            <View style={styles.center}>
              <Ionicons name="people-outline" size={28} color={theme.accent} />
              <ThemedText type="default" themeColor="textSecondary" style={styles.centerText}>
                You&apos;re ready to explore. We&apos;ll recommend people as the community grows.
              </ThemedText>
            </View>
          ) : (
            <View style={styles.list}>
              {accounts.map((account) => (
                <SuggestedAccountRow key={account.id} account={account} follow={follow} isOnline={isOnline} />
              ))}
            </View>
          )}

          {finishError ? (
            <ThemedText type="small" style={styles.error}>
              {finishError}
            </ThemedText>
          ) : null}

          <View style={styles.doneButton}>
            <PrimaryButton label="Done" onPress={handleDone} isLoading={isFinishing} />
          </View>
        </View>
      </SafeAreaView>
    </ThemedView>
  );
}

function SuggestedAccountRow({
  account,
  follow,
  isOnline,
}: {
  account: Profile;
  follow: (followeeId: string) => Promise<{ ok: true } | { ok: false; error: string }>;
  isOnline: boolean;
}) {
  const theme = useTheme();
  const [isFollowing, setIsFollowing] = useState(false);
  const [followed, setFollowed] = useState(false);

  async function handleFollow() {
    if (!isOnline) {
      Alert.alert("You're offline", 'Connect to the internet to follow this account.');
      return;
    }
    setIsFollowing(true);
    const result = await follow(account.id);
    setIsFollowing(false);
    if (!result.ok) {
      Alert.alert('Could not follow this account', result.error);
      return;
    }
    setFollowed(true);
  }

  return (
    <View style={[styles.row, { borderColor: theme.border }]}>
      <View style={styles.rowInfo}>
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
  content: {
    flex: 1,
    padding: Spacing.four,
  },
  title: {
    fontSize: 24,
    marginBottom: Spacing.four,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
  },
  centerText: {
    textAlign: 'center',
    maxWidth: 280,
  },
  list: {
    flex: 1,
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
  rowInfo: {
    gap: 2,
  },
  error: {
    color: '#FF6B6B',
    marginBottom: Spacing.two,
  },
  doneButton: {
    marginTop: Spacing.three,
  },
});
