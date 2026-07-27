import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/form/primary-button';
import { TextField } from '@/components/form/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth-context';

export default function ForgotPasswordScreen() {
  const theme = useTheme();
  const { requestPasswordReset } = useAuth();

  const [email, setEmail] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  async function handleSubmit() {
    setFormError(null);
    setIsSubmitting(true);
    const result = await requestPasswordReset(email.trim());
    setIsSubmitting(false);
    if (!result.ok) {
      setFormError(result.error);
      return;
    }
    setSent(true);
  }

  if (sent) {
    return (
      <ThemedView style={styles.flex}>
        <SafeAreaView style={styles.flex}>
          <View style={styles.confirmContent}>
            <Ionicons name="mail-outline" size={40} color={theme.accent} />
            <ThemedText type="subtitle" style={styles.confirmTitle}>
              Check your email
            </ThemedText>
            <ThemedText type="default" themeColor="textSecondary" style={styles.confirmBody}>
              If an account exists for {email.trim()}, we sent a link to reset your password.
            </ThemedText>
            <PrimaryButton label="Back to log in" onPress={() => router.replace('/(auth)/log-in')} />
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
            <Pressable
              onPress={() => router.back()}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="Back"
              style={styles.backButton}>
              <Ionicons name="chevron-back" size={22} color={theme.text} />
            </Pressable>

            <ThemedText type="subtitle" style={styles.title}>
              Reset your password
            </ThemedText>
            <ThemedText type="default" themeColor="textSecondary" style={styles.subtitle}>
              Enter the email on your account and we&apos;ll send a reset link.
            </ThemedText>

            <TextField
              label="Email"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              placeholder="you@example.com"
            />

            {formError ? (
              <ThemedText type="small" style={[styles.error, { color: theme.error }]}>
                {formError}
              </ThemedText>
            ) : null}

            <PrimaryButton label="Send reset link" onPress={handleSubmit} isLoading={isSubmitting} />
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
    paddingTop: Spacing.three,
  },
  backButton: {
    alignSelf: 'flex-start',
    marginBottom: Spacing.three,
  },
  title: {
    fontSize: 26,
    marginBottom: Spacing.two,
  },
  subtitle: {
    marginBottom: Spacing.four,
  },
  error: {
    marginBottom: Spacing.three,
  },
  confirmContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
    gap: Spacing.three,
  },
  confirmTitle: {
    fontSize: 22,
  },
  confirmBody: {
    textAlign: 'center',
    marginBottom: Spacing.two,
  },
});
