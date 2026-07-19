import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/form/primary-button';
import { TextField } from '@/components/form/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth-context';
import { useGoals } from '@/lib/goal-context';

const USERNAME_PATTERN = /^[a-z0-9._]{3,24}$/i;
const USERNAME_TAKEN_ERROR = 'That username is already taken.';

type UsernameAvailability = 'idle' | 'checking' | 'available' | 'taken' | 'invalid' | 'unknown';

export default function ProfileSetupScreen() {
  const theme = useTheme();
  const { session, profile, createProfile, checkUsernameAvailable } = useAuth();
  const { focusGoal, isLoading: goalsLoading } = useGoals();

  // Handles resuming mid-flow: if the app was closed after profile
  // creation, land on whichever onboarding step is still outstanding
  // instead of re-showing profile setup (which would fail — the profile
  // already exists). Waits for goals to finish loading first, otherwise a
  // user who already picked a goal would be sent back to the goal picker
  // (and could end up creating a second goal) while that data is still in
  // flight.
  useEffect(() => {
    if (!profile || goalsLoading) return;
    router.replace(focusGoal ? '/onboarding/intent' : '/onboarding/goal');
  }, [profile, focusGoal, goalsLoading]);

  // Chosen and format/availability-checked at sign-up already — shown
  // read-only by default. The rare case where someone else claims it in
  // the window between sign-up and email confirmation is only handled if
  // it actually happens (see usernameConflict below), rather than
  // re-asking everyone to re-confirm a username they already picked.
  const signUpUsername = (session?.user.user_metadata?.username as string | undefined) ?? '';

  const [usernameConflict, setUsernameConflict] = useState(false);
  const [username, setUsername] = useState(signUpUsername);
  const [usernameAvailability, setUsernameAvailability] = useState<UsernameAvailability>('idle');
  const usernameRequestId = useRef(0);

  const [displayName, setDisplayName] = useState(signUpUsername);
  const [bio, setBio] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!usernameConflict) return;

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
      if (usernameRequestId.current !== thisRequest) return;
      setUsernameAvailability(result);
    }, 400);

    return () => clearTimeout(timer);
  }, [username, usernameConflict, checkUsernameAvailable]);

  async function handleFinish() {
    if (!username) {
      setFormError('Missing username — go back and sign up again.');
      return;
    }
    setFormError(null);
    setIsSubmitting(true);
    const result = await createProfile({ username, displayName: displayName.trim(), bio, isPrivate });
    setIsSubmitting(false);
    if (!result.ok) {
      if (result.error === USERNAME_TAKEN_ERROR) {
        setUsernameConflict(true);
      }
      setFormError(result.error);
    }
    // On success, the effect above reacts to the new `profile` value and
    // navigates onward (to /onboarding/goal, since no goal exists yet at
    // this point).
  }

  const canFinish = !usernameConflict || usernameAvailability === 'available';

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex}>
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <ThemedText type="subtitle" style={styles.title}>
              Set up your profile
            </ThemedText>
            <ThemedText type="default" themeColor="textSecondary" style={styles.subtitle}>
              You can change all of this later.
            </ThemedText>

            <View style={styles.avatarRow}>
              <View style={[styles.avatar, { backgroundColor: theme.backgroundElement }]}>
                <Ionicons name="person" size={28} color={theme.textSecondary} />
              </View>
              <ThemedText type="small" themeColor="textSecondary">
                Avatar upload coming soon
              </ThemedText>
            </View>

            {usernameConflict ? (
              <>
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
                  <ThemedText
                    type="small"
                    style={[
                      styles.usernameStatusText,
                      {
                        color:
                          usernameAvailability === 'available'
                            ? theme.accent
                            : usernameAvailability === 'idle'
                              ? theme.textSecondary
                              : '#FF6B6B',
                      },
                    ]}>
                    {usernameAvailability === 'invalid'
                      ? '3-24 characters: letters, numbers, periods and underscores only.'
                      : usernameAvailability === 'taken'
                        ? 'That username is already taken.'
                        : usernameAvailability === 'unknown'
                          ? "Couldn't check availability — try again."
                          : usernameAvailability === 'available'
                            ? 'Username is available.'
                            : ' '}
                  </ThemedText>
                </View>
              </>
            ) : (
              <View style={styles.usernameRow}>
                <ThemedText type="small" themeColor="textSecondary" style={styles.label}>
                  Username
                </ThemedText>
                <ThemedText type="default">@{username}</ThemedText>
              </View>
            )}

            <TextField
              label="Display name"
              value={displayName}
              onChangeText={setDisplayName}
              placeholder="Your name"
            />
            <TextField
              label="Bio"
              value={bio}
              onChangeText={setBio}
              placeholder="Tell people about yourself"
              multiline
              numberOfLines={3}
              style={styles.bioInput}
            />

            <View style={[styles.toggleRow, { borderColor: theme.border }]}>
              <View style={styles.toggleCopy}>
                <ThemedText type="default">Private account</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  Only approved followers can see your posts.
                </ThemedText>
              </View>
              <Switch
                value={isPrivate}
                onValueChange={setIsPrivate}
                trackColor={{ true: theme.accent, false: theme.border }}
                thumbColor="#FFFFFF"
              />
            </View>

            {formError ? (
              <ThemedText type="small" style={styles.error}>
                {formError}
              </ThemedText>
            ) : null}

            <PrimaryButton label="Finish" onPress={handleFinish} isLoading={isSubmitting} disabled={!canFinish} />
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
    marginBottom: Spacing.two,
  },
  subtitle: {
    marginBottom: Spacing.four,
  },
  avatarRow: {
    alignItems: 'center',
    marginBottom: Spacing.five,
    gap: Spacing.two,
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  usernameRow: {
    marginBottom: Spacing.three,
  },
  label: {
    marginBottom: Spacing.one,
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
  bioInput: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 12,
    padding: Spacing.three,
    marginBottom: Spacing.four,
    gap: Spacing.three,
  },
  toggleCopy: {
    flex: 1,
    gap: 2,
  },
  error: {
    color: '#FF6B6B',
    marginBottom: Spacing.three,
  },
});
