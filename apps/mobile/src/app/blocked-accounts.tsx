import { Ionicons } from '@expo/vector-icons';
import type { BlockedAccount } from '@feedforward/shared';
import { FlashList } from '@shopify/flash-list';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/form/primary-button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useBlockedAccounts } from '@/lib/use-blocks';

/**
 * The one place "who have I blocked" is ever shown, and the only way to
 * unblock — a blocked-either-direction profile can no longer be opened to
 * find an unblock action on it (see get_profile_by_username's own
 * comment), so this list is not just a convenience, it's the sole path.
 * Deliberately no navigation to the listed accounts' profiles: they don't
 * resolve for either party while blocked, so a link here would just be a
 * dead end.
 */
export default function BlockedAccountsScreen() {
  const theme = useTheme();
  const { accounts, isLoading, error, refresh, unblock } = useBlockedAccounts();
  const [unblockingId, setUnblockingId] = useState<string | null>(null);

  async function handleUnblock(account: BlockedAccount) {
    setUnblockingId(account.id);
    await unblock(account.id);
    setUnblockingId(null);
  }

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['bottom', 'left', 'right']}>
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
        ) : accounts.length === 0 ? (
          <View style={styles.center}>
            <View style={[styles.iconCircle, { backgroundColor: theme.backgroundElement }]}>
              <Ionicons name="hand-left-outline" size={28} color={theme.accent} />
            </View>
            <ThemedText type="subtitle" style={styles.centerTitle}>
              No blocked accounts
            </ThemedText>
            <ThemedText type="default" themeColor="textSecondary" style={styles.centerText}>
              Accounts you block will appear here.
            </ThemedText>
          </View>
        ) : (
          <FlashList<BlockedAccount>
            data={accounts}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.list}
            renderItem={({ item }) => {
              const name = item.display_name ?? item.username;
              const initial = name.charAt(0).toUpperCase();
              return (
                <View style={styles.row}>
                  <View style={[styles.avatar, { backgroundColor: theme.backgroundElement }]}>
                    <ThemedText type="smallBold">{initial}</ThemedText>
                  </View>
                  <View style={styles.text}>
                    <ThemedText type="smallBold">{name}</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      @{item.username}
                    </ThemedText>
                  </View>
                  <PrimaryButton
                    label="Unblock"
                    variant="secondary"
                    isLoading={unblockingId === item.id}
                    onPress={() => handleUnblock(item)}
                  />
                </View>
              );
            }}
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
  list: {
    paddingVertical: Spacing.two,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.four,
    gap: Spacing.three,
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
});
