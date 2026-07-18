import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/form/primary-button';
import { TextField } from '@/components/form/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth-context';

export default function ProfileSetupScreen() {
  const theme = useTheme();
  const { username } = useLocalSearchParams<{ username: string }>();
  const { createProfile } = useAuth();

  const [displayName, setDisplayName] = useState(username ?? '');
  const [bio, setBio] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleFinish() {
    if (!username) {
      setFormError('Missing username — go back and choose one.');
      return;
    }
    setFormError(null);
    setIsSubmitting(true);
    const result = await createProfile({ username, displayName: displayName.trim(), bio, isPrivate });
    setIsSubmitting(false);
    if (!result.ok) {
      setFormError(result.error);
    }
    // On success, RootNavigator reacts to the new profile automatically.
  }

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

            <PrimaryButton label="Finish" onPress={handleFinish} isLoading={isSubmitting} />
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
