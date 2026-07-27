import { Ionicons } from '@expo/vector-icons';
import type { CountryCode } from '@feedforward/shared';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EmailVerificationPending } from '@/components/auth/email-verification-pending';
import { CountryField } from '@/components/form/country-field';
import { DateField } from '@/components/form/date-field';
import { LegalConsentCheckbox } from '@/components/form/legal-consent-checkbox';
import { MarketingConsentCheckbox } from '@/components/form/marketing-consent-checkbox';
import { PhoneField } from '@/components/form/phone-field';
import { PrimaryButton } from '@/components/form/primary-button';
import { TextField } from '@/components/form/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth-context';
import { getDeviceCountryCode } from '@/lib/locale';

const USERNAME_PATTERN = /^[a-z0-9._]{3,24}$/i;

type UsernameAvailability = 'idle' | 'checking' | 'available' | 'taken' | 'invalid' | 'unknown';

export default function SignUpScreen() {
  const theme = useTheme();
  const { signUp, checkUsernameAvailable } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [username, setUsername] = useState('');
  const [usernameAvailability, setUsernameAvailability] = useState<UsernameAvailability>('idle');
  const usernameRequestId = useRef(0);
  // Starting point only — never assumed correct, and never a hardcoded
  // fallback (e.g. always GB). Null (forcing manual selection) if the
  // device doesn't reliably report a region.
  const [countryCode, setCountryCode] = useState<CountryCode | null>(() => getDeviceCountryCode());
  const [phone, setPhone] = useState('');
  // Deliberately separate booleans, both defaulting to false (unticked) —
  // legal acceptance is required and blocks submission; marketing is
  // optional and never does. Neither is pre-ticked.
  const [acceptedLegalTerms, setAcceptedLegalTerms] = useState(false);
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const [legalError, setLegalError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmationSentAt, setConfirmationSentAt] = useState<number | null>(null);

  useEffect(() => {
    // All setState calls happen inside the timer callback (deferred), not
    // directly in the effect body — this doubles as the debounce.
    const thisRequest = ++usernameRequestId.current;
    const timer = setTimeout(async () => {
      const trimmed = username.trim();
      if (trimmed.length === 0) {
        setUsernameAvailability('idle');
        return;
      }
      if (!USERNAME_PATTERN.test(trimmed)) {
        setUsernameAvailability('invalid');
        return;
      }

      setUsernameAvailability('checking');
      const result = await checkUsernameAvailable(trimmed);
      if (usernameRequestId.current !== thisRequest) return; // superseded by a newer keystroke
      setUsernameAvailability(result);
    }, 400);

    return () => clearTimeout(timer);
  }, [username, checkUsernameAvailable]);

  const usernameStatusText =
    usernameAvailability === 'invalid'
      ? '3-24 characters: letters, numbers, periods and underscores only.'
      : usernameAvailability === 'taken'
        ? 'That username is already taken.'
        : usernameAvailability === 'unknown'
          ? "Couldn't check availability — try again."
          : usernameAvailability === 'available'
            ? 'Username is available.'
            : ' ';
  const usernameStatusColor =
    usernameAvailability === 'available'
      ? theme.accent
      : usernameAvailability === 'idle'
        ? theme.textSecondary
        : theme.error;

  // 'unknown' (the check itself failed, e.g. a transient network error) is
  // allowed through deliberately — the DB's unique index is still the real
  // safety net (see createProfile's 23505 handling), so a broken check
  // shouldn't be able to block sign-up entirely.
  const canSubmit = usernameAvailability === 'available' || usernameAvailability === 'unknown';

  async function handleSubmit() {
    // Checked here (not just left to the shared schema) so the error shows
    // right next to the checkbox rather than as a generic form error —
    // marketing has no equivalent check because it must never block
    // submission.
    if (!acceptedLegalTerms) {
      setLegalError('You must accept the Terms of Service, Privacy Policy and Community Guidelines to continue');
      return;
    }
    setLegalError(null);

    if (!countryCode) {
      setFormError('Select a country.');
      return;
    }
    setFormError(null);
    setIsSubmitting(true);
    const result = await signUp({
      email: email.trim(),
      password,
      confirmPassword,
      dateOfBirth,
      username: username.trim(),
      countryCode,
      phone: phone.trim().length > 0 ? phone.trim() : undefined,
      acceptedLegalTerms,
      marketingOptIn,
    });
    setIsSubmitting(false);

    if (!result.ok) {
      setFormError(result.error);
      return;
    }
    setConfirmationSentAt(Date.now());
  }

  if (confirmationSentAt) {
    return (
      <EmailVerificationPending
        email={email.trim()}
        password={password}
        sentAt={confirmationSentAt}
        onChangeEmail={() => setConfirmationSentAt(null)}
      />
    );
  }

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <ThemedText type="subtitle" style={styles.title}>
              Create your account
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
              placeholder="At least 8 characters"
            />
            <TextField
              label="Confirm password"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              secureTextEntry
              autoCapitalize="none"
              placeholder="Re-enter your password"
            />
            <DateField
              label="Date of birth"
              value={dateOfBirth}
              onChange={setDateOfBirth}
              maximumDate={new Date()}
            />

            <TextField
              label="Username"
              value={username}
              onChangeText={setUsername}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="yourname"
            />
            <View style={styles.usernameStatusRow}>
              {usernameAvailability === 'checking' ? <ActivityIndicator size="small" /> : null}
              {usernameAvailability === 'available' ? (
                <Ionicons name="checkmark-circle" size={16} color={theme.accent} />
              ) : null}
              <ThemedText type="small" style={[styles.usernameStatusText, { color: usernameStatusColor }]}>
                {usernameStatusText}
              </ThemedText>
            </View>

            <CountryField label="Country" value={countryCode} onChange={setCountryCode} />

            <PhoneField
              label="Phone number (optional)"
              countryCode={countryCode}
              value={phone}
              onChangeText={setPhone}
              helperText="Used for account security and verification. It will not be shown publicly."
            />

            <LegalConsentCheckbox
              checked={acceptedLegalTerms}
              onToggle={() => {
                setAcceptedLegalTerms((prev) => !prev);
                setLegalError(null);
              }}
              error={legalError ?? undefined}
            />

            <MarketingConsentCheckbox
              checked={marketingOptIn}
              onToggle={() => setMarketingOptIn((prev) => !prev)}
            />

            {formError ? (
              <ThemedText type="small" style={[styles.error, { color: theme.error }]}>
                {formError}
              </ThemedText>
            ) : null}

            <PrimaryButton
              label="Create account"
              onPress={handleSubmit}
              isLoading={isSubmitting}
              disabled={!canSubmit}
            />

            <Pressable onPress={() => router.replace('/(auth)/log-in')} style={styles.linkRow}>
              <ThemedText type="default" themeColor="textSecondary">
                Already have an account?{' '}
              </ThemedText>
              <ThemedText type="linkPrimary">Log in</ThemedText>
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
  usernameStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    marginTop: -Spacing.two,
    marginBottom: Spacing.three,
    minHeight: 20,
  },
  usernameStatusText: {
    flex: 1,
  },
  error: {
    marginBottom: Spacing.three,
  },
  linkRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: Spacing.four,
  },
});
