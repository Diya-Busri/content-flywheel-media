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
 * Ordinary signed-in "change my password" flow — reached from Account
 * Settings, not a recovery-link deep link (see reset-password.tsx for
 * that). Shares the same updatePassword action and resetPasswordSchema
 * validation; the underlying Supabase call doesn't distinguish why a
 * session exists, only that one does.
 */
export default function ChangePasswordScreen() {
  const theme = useTheme();
  const { updatePassword } = useAuth();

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

  if (succeeded) {
    return (
      <ThemedView style={styles.flex}>
        <SafeAreaView style={styles.flex} edges={['bottom', 'left', 'right']}>
          <View style={styles.centerContent}>
            <Ionicons name="checkmark-circle" size={40} color={theme.success} />
            <ThemedText type="subtitle" style={styles.title}>
              Password updated
            </ThemedText>
            <ThemedText type="default" themeColor="textSecondary" style={styles.body}>
              Your password has been changed.
            </ThemedText>
            <PrimaryButton label="Done" onPress={() => router.back()} />
          </View>
        </SafeAreaView>
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['bottom', 'left', 'right']}>
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={styles.content}>
            <ThemedText type="default" themeColor="textSecondary" style={styles.intro}>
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
  },
  intro: {
    marginBottom: Spacing.four,
  },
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
  error: {
    marginBottom: Spacing.three,
  },
});
