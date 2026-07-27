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

export default function ChangeEmailScreen() {
  const theme = useTheme();
  const { session, requestEmailChange } = useAuth();

  // Populated by Supabase on the user object as soon as a change is
  // requested — reflects whatever the *last* requestEmailChange call
  // targeted, not necessarily what's shown below (the user may be here to
  // replace an already-pending request with a different address).
  const pendingNewEmail = session?.user.new_email ?? null;

  const [email, setEmail] = useState('');
  const [confirmEmail, setConfirmEmail] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [succeeded, setSucceeded] = useState(false);

  async function handleSubmit() {
    setFormError(null);
    setIsSubmitting(true);
    const result = await requestEmailChange({ email, confirmEmail });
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
            <Ionicons name="mail-outline" size={40} color={theme.accent} />
            <ThemedText type="subtitle" style={styles.title}>
              Check your email
            </ThemedText>
            <ThemedText type="default" themeColor="textSecondary" style={styles.body}>
              We&apos;ve sent a confirmation link to {email}. Depending on this project&apos;s email settings,
              your current email address may also need to confirm the change before it takes effect. Your
              sign-in email won&apos;t change until that&apos;s done.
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
              Enter and confirm your new email address. You&apos;ll need to confirm it via a link sent to
              that address — and, depending on this project&apos;s &ldquo;secure email change&rdquo;
              setting, your current address may need to confirm it too. Your sign-in email stays the same
              until confirmation is complete.
            </ThemedText>

            {pendingNewEmail ? (
              <View style={[styles.pendingBox, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
                <Ionicons name="time-outline" size={18} color={theme.textSecondary} />
                <ThemedText type="small" themeColor="textSecondary" style={styles.pendingText}>
                  A change to {pendingNewEmail} is still pending confirmation. Submitting below replaces it
                  with a new request.
                </ThemedText>
              </View>
            ) : null}

            <TextField
              label="New email address"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              placeholder="you@example.com"
            />
            <TextField
              label="Confirm new email address"
              value={confirmEmail}
              onChangeText={setConfirmEmail}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              placeholder="Re-enter your new email address"
            />

            {formError ? (
              <ThemedText type="small" style={[styles.error, { color: theme.error }]}>
                {formError}
              </ThemedText>
            ) : null}

            <PrimaryButton label="Change email" onPress={handleSubmit} isLoading={isSubmitting} />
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
  pendingBox: {
    flexDirection: 'row',
    gap: Spacing.two,
    borderWidth: 1,
    borderRadius: 12,
    padding: Spacing.three,
    marginBottom: Spacing.four,
  },
  pendingText: {
    flex: 1,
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
