import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/form/primary-button';
import { TextField } from '@/components/form/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth-context';

export default function SignUpScreen() {
  const theme = useTheme();
  const { signUp } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [acceptedGuidelines, setAcceptedGuidelines] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmationSent, setConfirmationSent] = useState(false);

  async function handleSubmit() {
    setFormError(null);
    setIsSubmitting(true);
    const result = await signUp({
      email: email.trim(),
      password,
      confirmPassword,
      dateOfBirth,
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
            <TextField
              label="Date of birth"
              value={dateOfBirth}
              onChangeText={setDateOfBirth}
              placeholder="YYYY-MM-DD"
              keyboardType={Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'default'}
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

            <PrimaryButton label="Create account" onPress={handleSubmit} isLoading={isSubmitting} />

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
