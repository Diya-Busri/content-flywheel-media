import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/form/primary-button';
import { TextField } from '@/components/form/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Colors, Spacing } from '@/constants/theme';
import { useAuth } from '@/lib/auth-context';

export default function LogInScreen() {
  const { signIn, resendConfirmationEmail } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  // F10 — "Email not confirmed" is a specific, expected Supabase error (not
  // a generic failure), so branching UI on it doesn't add any new
  // account-enumeration signal. Gives a user who left the app before
  // confirming, then came back to log in directly, the same resend action
  // EmailVerificationPending already offers — no new flow, just reusing it
  // from a second entry point.
  const [showResend, setShowResend] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [resendResult, setResendResult] = useState<'sent' | string | null>(null);

  async function handleSubmit() {
    setFormError(null);
    setShowResend(false);
    setResendResult(null);
    setIsSubmitting(true);
    const result = await signIn({ email: email.trim(), password });
    setIsSubmitting(false);
    if (!result.ok) {
      setFormError(result.error);
      if (result.error === 'Email not confirmed') {
        setShowResend(true);
      }
    }
    // On success, RootNavigator reacts to the new session automatically.
  }

  async function handleResend() {
    setResendResult(null);
    setIsResending(true);
    const result = await resendConfirmationEmail(email.trim());
    setIsResending(false);
    setResendResult(result.ok ? 'sent' : result.error);
  }

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex}>
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <ThemedText type="subtitle" style={styles.title}>
              Welcome back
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
            <TextField
              label="Password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoCapitalize="none"
              placeholder="Your password"
            />

            {formError ? (
              <ThemedText type="small" style={styles.error}>
                {formError}
              </ThemedText>
            ) : null}

            {showResend ? (
              <>
                {resendResult === 'sent' ? (
                  <ThemedText type="small" themeColor="textSecondary" style={styles.helper}>
                    Confirmation email resent.
                  </ThemedText>
                ) : resendResult ? (
                  <ThemedText type="small" style={styles.error}>
                    {resendResult}
                  </ThemedText>
                ) : null}
                <Pressable onPress={handleResend} disabled={isResending} style={styles.linkRow}>
                  <ThemedText type="linkPrimary">{isResending ? 'Resending…' : 'Resend confirmation email'}</ThemedText>
                </Pressable>
              </>
            ) : null}

            <PrimaryButton label="Log in" onPress={handleSubmit} isLoading={isSubmitting} />

            <Pressable onPress={() => router.push('/(auth)/forgot-password')} style={styles.linkRow}>
              <ThemedText type="linkPrimary">Forgot password?</ThemedText>
            </Pressable>

            <Pressable onPress={() => router.replace('/(auth)/sign-up')} style={styles.linkRow}>
              <ThemedText type="default" themeColor="textSecondary">
                Don&apos;t have an account?{' '}
              </ThemedText>
              <ThemedText type="linkPrimary">Sign up</ThemedText>
            </Pressable>
          </ScrollView>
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
    fontSize: 26,
    marginBottom: Spacing.four,
  },
  error: {
    color: Colors.dark.error,
    marginBottom: Spacing.three,
  },
  helper: {
    marginBottom: Spacing.two,
  },
  linkRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: Spacing.three,
  },
});
