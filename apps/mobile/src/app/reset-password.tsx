import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/form/primary-button';
import { TextField } from '@/components/form/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth-context';

/**
 * Reached only via a recovery-link deep link (see RootNavigator's priority
 * guard on passwordRecoveryPending) — never a normal in-app navigation
 * target. Four states, in the order a user actually encounters them:
 * verifying the link, expired/invalid, the password form, and success.
 */
export default function ResetPasswordScreen() {
  const theme = useTheme();
  const { session, isProcessingAuthLink, passwordRecoveryError, updatePassword, acknowledgePasswordRecovery } =
    useAuth();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [succeeded, setSucceeded] = useState(false);

  async function handleSubmit() {
    setFormError(null);
    setIsSubmitting(true);
    const result = await updatePassword({ password, confirmPassword });
    setIsSubmitting(false);
    if (!result.ok) {
      setFormError(result.error);
      return;
    }
    setSucceeded(true);
  }

  function handleContinue() {
    // Clears passwordRecoveryPending — RootNavigator's normal guards take
    // over immediately after, routing into (tabs) since a real session
    // already exists at this point.
    acknowledgePasswordRecovery();
  }

  function handleRequestNewLink() {
    acknowledgePasswordRecovery();
    router.replace('/(auth)/forgot-password');
  }

  function handleBackToLogIn() {
    acknowledgePasswordRecovery();
    router.replace('/(auth)/log-in');
  }

  if (succeeded) {
    return (
      <ThemedView style={styles.flex}>
        <SafeAreaView style={styles.flex}>
          <View style={styles.centerContent}>
            <Ionicons name="checkmark-circle" size={40} color={theme.success} />
            <ThemedText type="subtitle" style={styles.title}>
              Password updated
            </ThemedText>
            <ThemedText type="default" themeColor="textSecondary" style={styles.body}>
              Your password has been changed. You&apos;re signed in with your new password.
            </ThemedText>
            <PrimaryButton label="Continue" onPress={handleContinue} />
          </View>
        </SafeAreaView>
      </ThemedView>
    );
  }

  if (isProcessingAuthLink) {
    return (
      <ThemedView style={styles.flex}>
        <SafeAreaView style={styles.flex}>
          <View style={styles.centerContent}>
            <ThemedText type="default" themeColor="textSecondary">
              Verifying your link…
            </ThemedText>
          </View>
        </SafeAreaView>
      </ThemedView>
    );
  }

  const isExpiredOrInvalid = Boolean(passwordRecoveryError) || !session;

  if (isExpiredOrInvalid) {
    return (
      <ThemedView style={styles.flex}>
        <SafeAreaView style={styles.flex}>
          <View style={styles.centerContent}>
            <Ionicons name="alert-circle-outline" size={40} color={theme.error} />
            <ThemedText type="subtitle" style={styles.title}>
              Link expired
            </ThemedText>
            <ThemedText type="default" themeColor="textSecondary" style={styles.body}>
              {passwordRecoveryError ?? 'This password reset link is no longer valid.'}
            </ThemedText>
            <PrimaryButton label="Request a new link" onPress={handleRequestNewLink} />
            <PrimaryButton label="Back to log in" variant="secondary" onPress={handleBackToLogIn} />
          </View>
        </SafeAreaView>
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex}>
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={styles.content}>
            <ThemedText type="subtitle" style={styles.title}>
              Choose a new password
            </ThemedText>
            <ThemedText type="default" themeColor="textSecondary" style={styles.subtitle}>
              Enter and confirm a new password for your account.
            </ThemedText>

            <TextField
              label="New password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoCapitalize="none"
              placeholder="At least 8 characters"
            />
            <TextField
              label="Confirm new password"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              secureTextEntry
              autoCapitalize="none"
              placeholder="Re-enter your new password"
            />

            {formError ? (
              <ThemedText type="small" style={[styles.error, { color: theme.error }]}>
                {formError}
              </ThemedText>
            ) : null}

            <PrimaryButton label="Update password" onPress={handleSubmit} isLoading={isSubmitting} />
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: {
    padding: Spacing.four,
    paddingTop: Spacing.five,
  },
  title: {
    fontSize: 22,
    marginTop: Spacing.three,
  },
  subtitle: {
    marginBottom: Spacing.four,
    marginTop: Spacing.one,
  },
  centerContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
    gap: Spacing.three,
  },
  body: {
    textAlign: 'center',
    marginBottom: Spacing.two,
  },
  error: {
    marginBottom: Spacing.three,
  },
});
