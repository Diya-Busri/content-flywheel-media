import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/form/primary-button';
import { TextField } from '@/components/form/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth-context';

const USERNAME_PATTERN = /^[a-z0-9._]{3,24}$/i;

type Availability = 'idle' | 'checking' | 'available' | 'taken' | 'invalid';

export default function UsernameSetupScreen() {
  const theme = useTheme();
  const { checkUsernameAvailable } = useAuth();

  const [username, setUsername] = useState('');
  const [availability, setAvailability] = useState<Availability>('idle');
  const requestId = useRef(0);

  useEffect(() => {
    // All setState calls happen inside the timer callback (deferred), not
    // directly in the effect body — this doubles as the debounce and keeps
    // every classification (idle/invalid/checking/available/taken) in one
    // place instead of splitting sync vs. async classification across effects.
    const thisRequest = ++requestId.current;
    const timer = setTimeout(async () => {
      const trimmed = username.trim();
      if (trimmed.length === 0) {
        setAvailability('idle');
        return;
      }
      if (!USERNAME_PATTERN.test(trimmed)) {
        setAvailability('invalid');
        return;
      }

      setAvailability('checking');
      const isAvailable = await checkUsernameAvailable(trimmed);
      if (requestId.current !== thisRequest) return; // superseded by a newer keystroke
      setAvailability(isAvailable ? 'available' : 'taken');
    }, 400);

    return () => clearTimeout(timer);
  }, [username, checkUsernameAvailable]);

  const canContinue = availability === 'available';

  const statusText =
    availability === 'invalid'
      ? '3-24 characters: letters, numbers, periods and underscores only.'
      : availability === 'taken'
        ? 'That username is already taken.'
        : availability === 'available'
          ? 'Username is available.'
          : ' ';

  const statusColor =
    availability === 'available' ? theme.accent : availability === 'idle' ? theme.textSecondary : '#FF6B6B';

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex}>
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={styles.content}>
            <ThemedText type="subtitle" style={styles.title}>
              Choose a username
            </ThemedText>
            <ThemedText type="default" themeColor="textSecondary" style={styles.subtitle}>
              This is how people will find you on Feed Forward.
            </ThemedText>

            <TextField
              label="Username"
              value={username}
              onChangeText={setUsername}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="yourname"
            />

            <View style={styles.statusRow}>
              {availability === 'checking' ? <ActivityIndicator size="small" /> : null}
              {availability === 'available' ? (
                <Ionicons name="checkmark-circle" size={16} color={theme.accent} />
              ) : null}
              <ThemedText type="small" style={[styles.statusText, { color: statusColor }]}>
                {statusText}
              </ThemedText>
            </View>

            <PrimaryButton
              label="Continue"
              disabled={!canContinue}
              onPress={() =>
                router.push({ pathname: '/onboarding/profile-setup', params: { username: username.trim() } })
              }
            />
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
    fontSize: 26,
    marginBottom: Spacing.two,
  },
  subtitle: {
    marginBottom: Spacing.four,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    marginTop: -Spacing.two,
    marginBottom: Spacing.four,
    minHeight: 20,
  },
  statusText: {
    flex: 1,
  },
});
