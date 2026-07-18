import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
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

export default function EditProfileScreen() {
  const theme = useTheme();
  const { profile, updateProfile } = useAuth();

  const [displayName, setDisplayName] = useState(profile?.display_name ?? '');
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [isPrivate, setIsPrivate] = useState(profile?.is_private ?? false);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSave() {
    setFormError(null);
    setIsSubmitting(true);
    const result = await updateProfile({ displayName: displayName.trim(), bio, isPrivate });
    setIsSubmitting(false);
    if (!result.ok) {
      setFormError(result.error);
      return;
    }
    router.back();
  }

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['bottom', 'left', 'right']}>
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <View style={styles.avatarRow}>
              <View style={[styles.avatar, { backgroundColor: theme.backgroundElement }]}>
                <Ionicons name="person" size={28} color={theme.textSecondary} />
              </View>
              <ThemedText type="small" themeColor="textSecondary">
                Avatar upload coming soon
              </ThemedText>
            </View>

            <TextField
              label="Username"
              value={profile ? `@${profile.username}` : ''}
              editable={false}
              style={styles.disabledInput}
            />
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

            <PrimaryButton label="Save changes" onPress={handleSave} isLoading={isSubmitting} />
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
  disabledInput: {
    opacity: 0.6,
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
