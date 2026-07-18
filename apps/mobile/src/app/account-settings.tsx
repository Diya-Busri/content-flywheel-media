import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/form/primary-button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth-context';

export default function AccountSettingsScreen() {
  const theme = useTheme();
  const { session, phone, phoneVerifiedAt, signOut } = useAuth();

  async function handleLogOut() {
    await signOut();
    // RootNavigator reacts to the cleared session and routes to (auth).
  }

  const phoneStatus = phone ? (phoneVerifiedAt ? 'verified' : 'unverified') : 'none';

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['bottom', 'left', 'right']}>
        <View style={styles.content}>
          <View style={styles.section}>
            <ThemedText type="small" themeColor="textSecondary" style={styles.sectionLabel}>
              Account
            </ThemedText>
            <View style={[styles.row, { borderColor: theme.border }]}>
              <ThemedText type="default" themeColor="textSecondary">
                Email
              </ThemedText>
              <ThemedText type="default">{session?.user.email}</ThemedText>
            </View>

            <Pressable
              onPress={() => router.push('/phone-verify')}
              accessibilityRole="button"
              style={[styles.row, styles.phoneRow, { borderColor: theme.border }]}>
              <ThemedText type="default" themeColor="textSecondary">
                Phone
              </ThemedText>
              <View style={styles.phoneValue}>
                {phoneStatus === 'verified' ? (
                  <>
                    <ThemedText type="default">{phone}</ThemedText>
                    <Ionicons name="checkmark-circle" size={16} color={theme.accent} />
                  </>
                ) : phoneStatus === 'unverified' ? (
                  <>
                    <ThemedText type="default">{phone}</ThemedText>
                    <ThemedText type="small" style={{ color: '#FF6B6B' }}>
                      Not verified
                    </ThemedText>
                  </>
                ) : (
                  <ThemedText type="default" themeColor="textSecondary">
                    Not added
                  </ThemedText>
                )}
                <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />
              </View>
            </Pressable>
          </View>

          <PrimaryButton label="Log out" variant="secondary" onPress={handleLogOut} />

          <Pressable
            onPress={() => router.push('/delete-account')}
            style={styles.deleteRow}
            accessibilityRole="button">
            <Ionicons name="trash-outline" size={18} color="#FF6B6B" />
            <ThemedText type="default" style={styles.deleteLabel}>
              Delete account
            </ThemedText>
          </Pressable>
        </View>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: {
    flex: 1,
    padding: Spacing.four,
  },
  section: {
    marginBottom: Spacing.five,
  },
  sectionLabel: {
    marginBottom: Spacing.two,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 12,
    padding: Spacing.three,
  },
  phoneRow: {
    marginTop: Spacing.two,
    alignItems: 'center',
  },
  phoneValue: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  deleteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.one,
    marginTop: Spacing.five,
    padding: Spacing.three,
  },
  deleteLabel: {
    color: '#FF6B6B',
  },
});
