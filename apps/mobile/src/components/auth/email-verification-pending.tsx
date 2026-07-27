import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/form/primary-button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth-context';

const RESEND_COOLDOWN_SECONDS = 30;

type EmailVerificationPendingProps = {
  email: string;
  password: string;
  /**
   * Date.now() captured by the caller's submit handler (a safe, non-render
   * context) when the initial confirmation email was sent. Passed in rather
   * than computed here so this component's own render/init stays pure —
   * arithmetic on an already-captured timestamp is fine; calling Date.now()
   * directly in a render or a useState initializer is not (the React
   * Compiler treats both as impure).
   */
  sentAt: number;
  onChangeEmail: () => void;
};

export function EmailVerificationPending({ email, password, sentAt, onChangeEmail }: EmailVerificationPendingProps) {
  const theme = useTheme();
  const { signIn, resendConfirmationEmail } = useAuth();

  const [checkError, setCheckError] = useState<string | null>(null);
  const [isChecking, setIsChecking] = useState(false);

  const [resendError, setResendError] = useState<string | null>(null);
  const [resendSent, setResendSent] = useState(false);
  const [isResending, setIsResending] = useState(false);
  // A confirmation email was already sent by the initial sign-up call, so
  // the cooldown starts immediately rather than waiting for a first resend.
  const [cooldownEndsAt, setCooldownEndsAt] = useState<number | null>(sentAt + RESEND_COOLDOWN_SECONDS * 1000);
  const [cooldownRemaining, setCooldownRemaining] = useState(RESEND_COOLDOWN_SECONDS);

  useEffect(() => {
    if (!cooldownEndsAt) return;
    const interval = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((cooldownEndsAt - Date.now()) / 1000));
      setCooldownRemaining(remaining);
      if (remaining <= 0) {
        clearInterval(interval);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [cooldownEndsAt]);

  async function handleCheckVerified() {
    setCheckError(null);
    setIsChecking(true);
    // There's no session yet to "query" directly — signing in is itself the
    // query: Supabase rejects sign-in for an unconfirmed account with a
    // specific "Email not confirmed" error, which is what's checked for
    // below. On success this creates the session, and RootNavigator reacts
    // to it automatically (routing into onboarding) — no manual navigation
    // needed here.
    const result = await signIn({ email, password });
    setIsChecking(false);
    if (!result.ok) {
      setCheckError(
        result.error === 'Email not confirmed'
          ? "Your email isn't verified yet. Open the confirmation link we sent you, then try again."
          : result.error
      );
    }
  }

  async function handleResend() {
    setResendError(null);
    setResendSent(false);
    setIsResending(true);
    const result = await resendConfirmationEmail(email);
    setIsResending(false);
    if (!result.ok) {
      setResendError(result.error);
      return;
    }
    setResendSent(true);
    setCooldownRemaining(RESEND_COOLDOWN_SECONDS);
    setCooldownEndsAt(Date.now() + RESEND_COOLDOWN_SECONDS * 1000);
  }

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex}>
        <View style={styles.content}>
          <Ionicons name="mail-outline" size={40} color={theme.accent} />
          <ThemedText type="subtitle" style={styles.title}>
            Check your email
          </ThemedText>
          <ThemedText type="default" themeColor="textSecondary" style={styles.body}>
            We sent a confirmation link to
          </ThemedText>
          <ThemedText type="smallBold" style={styles.email}>
            {email}
          </ThemedText>

          <View style={styles.actions}>
            {checkError ? (
              <ThemedText type="small" style={[styles.error, { color: theme.error }]}>
                {checkError}
              </ThemedText>
            ) : null}
            <PrimaryButton
              label="I've verified my email"
              onPress={handleCheckVerified}
              isLoading={isChecking}
            />

            {resendError ? (
              <ThemedText type="small" style={[styles.error, { color: theme.error }]}>
                {resendError}
              </ThemedText>
            ) : resendSent && cooldownRemaining > 0 ? (
              <ThemedText type="small" themeColor="textSecondary" style={styles.helper}>
                Email resent.
              </ThemedText>
            ) : null}
            <Pressable
              onPress={handleResend}
              disabled={cooldownRemaining > 0 || isResending}
              style={styles.secondaryRow}
              accessibilityRole="button">
              <ThemedText type="default" themeColor={cooldownRemaining > 0 ? 'textSecondary' : undefined}
                style={cooldownRemaining > 0 ? undefined : { color: theme.accent }}>
                {isResending
                  ? 'Resending…'
                  : cooldownRemaining > 0
                    ? `Resend email in ${cooldownRemaining}s`
                    : 'Resend email'}
              </ThemedText>
            </Pressable>

            <Pressable onPress={onChangeEmail} style={styles.secondaryRow} accessibilityRole="button">
              <ThemedText type="default" themeColor="textSecondary">
                Change email address
              </ThemedText>
            </Pressable>

            {/* F10 — shown identically for every sign-up (new or an
                already-registered email), so this never becomes an
                account-enumeration signal. Gives a duplicate-email
                sign-up, which otherwise waits forever for an email that
                Supabase never sends, a real way out. */}
            <Pressable
              onPress={() => router.replace('/(auth)/log-in')}
              style={styles.secondaryRow}
              accessibilityRole="button">
              <ThemedText type="default" themeColor="textSecondary">
                Already have an account? <ThemedText type="default" style={{ color: theme.accent }}>Log in</ThemedText>
              </ThemedText>
            </Pressable>

            <Pressable
              onPress={() => router.push('/(auth)/forgot-password')}
              style={styles.secondaryRow}
              accessibilityRole="button">
              <ThemedText type="default" themeColor="textSecondary">
                Forgot your password?
              </ThemedText>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
  },
  title: {
    fontSize: 22,
    marginTop: Spacing.three,
  },
  body: {
    marginTop: Spacing.three,
    textAlign: 'center',
  },
  email: {
    marginTop: Spacing.one,
    textAlign: 'center',
  },
  actions: {
    marginTop: Spacing.five,
    alignSelf: 'stretch',
    gap: Spacing.two,
  },
  secondaryRow: {
    alignItems: 'center',
    paddingVertical: Spacing.two,
  },
  helper: {
    textAlign: 'center',
  },
  error: {
    textAlign: 'center',
  },
});
