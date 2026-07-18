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

import { CountryField } from '@/components/form/country-field';
import { DateField } from '@/components/form/date-field';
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
  const [acceptedGuidelines, setAcceptedGuidelines] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmationSent, setConfirmationSent] = useState(false);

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
        : '#FF6B6B';

  // 'unknown' (the check itself failed, e.g. a transient network error) is
  // allowed through deliberately — the DB's unique index is still the real
  // safety net (see createProfile's 23505 handling), so a broken check
  // shouldn't be able to block sign-up entirely.
  const canSubmit = usernameAvailability === 'available' || usernameAvailability === 'unknown';

  async function handleSubmit() {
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
      acceptedGuidelines,
    });
    setIsSubmitting(false);

    if (!result.ok) {
      setFormError(result.error);
      return;
    }
    setConfirmationSent(true);
  }

  if (confirmationSent) {
    return (
      <ThemedView style={styles.flex}>
        <SafeAreaView style={styles.flex}>
          <View style={styles.confirmContent}>
            <Ionicons name="mail-outline" size={40} color={theme.accent} />
            <ThemedText type="subtitle" style={styles.confirmTitle}>
              Check your email
            </ThemedText>
            <ThemedText type="default" themeColor="textSecondary" style={styles.confirmBody}>
              We sent a confirmation link to {email.trim()}. Once you confirm, come back and log
              in.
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

            <Pressable
              style={styles.checkboxRow}
              onPress={() => setAcceptedGuidelines((prev) => !prev)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: acceptedGuidelines }}>
              <View
                style={[
                  styles.checkbox,
                  {
                    borderColor: acceptedGuidelines ? theme.accent : theme.border,
                    backgroundColor: acceptedGuidelines ? theme.accent : 'transparent',
                  },
                ]}>
                {acceptedGuidelines ? (
                  <Ionicons name="checkmark" size={14} color={theme.accentForeground} />
                ) : null}
              </View>
              <ThemedText type="default" themeColor="textSecondary" style={styles.checkboxLabel}>
                I agree to the community guidelines
              </ThemedText>
            </Pressable>

            {formError ? (
              <ThemedText type="small" style={styles.error}>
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
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.four,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.two,
  },
  checkboxLabel: {
    flex: 1,
  },
  error: {
    color: '#FF6B6B',
    marginBottom: Spacing.three,
  },
  linkRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: Spacing.four,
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
