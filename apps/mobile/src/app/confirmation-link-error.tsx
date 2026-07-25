import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/form/primary-button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth-context';

/**
 * Reached only via a signup-confirmation deep link that failed to
 * establish a session — expired, already used, or otherwise invalid (see
 * RootNavigator's guard on confirmationLinkError). Unlike a failed
 * recovery link, there's no session and no email address in hand here, so
 * the only useful action is sending the user back to sign in or sign up
 * again, where the existing "check your email" / resend flow applies.
 */
export default function ConfirmationLinkErrorScreen() {
  const theme = useTheme();
  const { confirmationLinkError, acknowledgeConfirmationLinkError } = useAuth();

  function handleBackToLogIn() {
    acknowledgeConfirmationLinkError();
    router.replace('/(auth)/log-in');
  }

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex}>
        <View style={styles.centerContent}>
          <Ionicons name="alert-circle-outline" size={40} color={theme.error} />
          <ThemedText type="subtitle" style={styles.title}>
            Link expired
          </ThemedText>
          <ThemedText type="default" themeColor="textSecondary" style={styles.body}>
            {confirmationLinkError ?? 'This confirmation link is no longer valid.'}
          </ThemedText>
          <PrimaryButton label="Back to log in" onPress={handleBackToLogIn} />
        </View>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  centerContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
    gap: Spacing.three,
  },
  title: {
    fontSize: 22,
    marginTop: Spacing.three,
  },
  body: {
    textAlign: 'center',
    marginBottom: Spacing.two,
  },
});
