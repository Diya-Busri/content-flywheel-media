import { createChallengeSchema, isFeatureEnabled } from '@feedforward/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { OfflineNotice } from '@/components/form/offline-notice';
import { PrimaryButton } from '@/components/form/primary-button';
import { PublishSuccessNotice } from '@/components/form/publish-success-notice';
import { TextField } from '@/components/form/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Colors, Radius, Spacing } from '@/constants/theme';
import { useNetworkStatus } from '@/hooks/use-network-status';
import { usePublishSuccess } from '@/hooks/use-publish-success';
import { useTheme } from '@/hooks/use-theme';
import { useChallengeActions } from '@/lib/use-challenges';

const COMMUNITIES_ENABLED = isFeatureEnabled('communities_v1');

const DURATION_OPTIONS = [7, 14, 30] as const;

/**
 * Creates a challenge in a community (create_challenge). A one-shot form like
 * create-community: validate client-side, submit, navigate only on confirmed
 * success. Duration is a preset in days (no date pickers) — the hook turns it
 * into today → today + duration. Cadence is fixed to 'daily' for V1. Reached
 * only from a community the caller belongs to; gated by communities_v1.
 */
export default function CreateChallengeScreen() {
  const { communityId } = useLocalSearchParams<{ communityId?: string }>();
  const theme = useTheme();
  const { create } = useChallengeActions();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [durationDays, setDurationDays] = useState<number>(7);
  const [titleError, setTitleError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { isOnline } = useNetworkStatus();
  const { isShowingSuccess, showSuccess } = usePublishSuccess();

  useEffect(() => {
    if (!COMMUNITIES_ENABLED) {
      router.replace('/(tabs)');
    }
  }, []);

  if (!COMMUNITIES_ENABLED) {
    return null;
  }

  async function handleCreate() {
    if (isSubmitting) return;
    setTitleError(null);
    setFormError(null);

    if (!communityId) {
      setFormError('Missing community.');
      return;
    }
    if (!isOnline) {
      setFormError("You're offline. Connect to the internet to create a challenge.");
      return;
    }

    const parsed = createChallengeSchema.safeParse({
      title,
      description: description.trim().length > 0 ? description : undefined,
      cadence: 'daily',
      durationDays,
    });
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        if (issue.path[0] === 'title') setTitleError(issue.message);
        else setFormError(issue.message);
      }
      return;
    }

    setIsSubmitting(true);
    const result = await create({
      communityId,
      title: parsed.data.title,
      description: parsed.data.description,
      cadence: parsed.data.cadence,
      durationDays: parsed.data.durationDays,
    });
    setIsSubmitting(false);

    if (!result.ok) {
      setFormError(result.error ?? 'Could not create this challenge.');
      return;
    }

    await showSuccess();
    router.back();
  }

  if (isShowingSuccess) {
    return (
      <ThemedView style={styles.flex}>
        <SafeAreaView style={styles.flex} edges={['bottom', 'left', 'right']}>
          <PublishSuccessNotice message="Challenge started!" />
        </SafeAreaView>
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['bottom', 'left', 'right']}>
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <ThemedText type="default" themeColor="textSecondary" style={styles.subtitle}>
              Members log daily progress against it. You&apos;ll be entered automatically.
            </ThemedText>

            <TextField
              label="Title"
              value={title}
              onChangeText={setTitle}
              placeholder="Ship something every day"
              error={titleError ?? undefined}
            />
            <TextField
              label="Description (optional)"
              value={description}
              onChangeText={setDescription}
              placeholder="What's the challenge?"
              multiline
              numberOfLines={3}
              style={styles.descriptionInput}
            />

            <ThemedText type="smallBold" style={styles.durationLabel}>
              Length
            </ThemedText>
            <View style={styles.durations}>
              {DURATION_OPTIONS.map((days) => {
                const active = durationDays === days;
                return (
                  <Pressable
                    key={days}
                    onPress={() => setDurationDays(days)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    style={[
                      styles.durationPill,
                      { borderColor: theme.accent, backgroundColor: active ? theme.accent : 'transparent' },
                    ]}>
                    <ThemedText type={active ? 'smallBold' : 'small'} style={{ color: active ? '#FFFFFF' : theme.accent }}>
                      {days} days
                    </ThemedText>
                  </Pressable>
                );
              })}
            </View>

            {formError ? (
              <ThemedText type="small" style={styles.error}>
                {formError}
              </ThemedText>
            ) : null}

            {!isOnline ? <OfflineNotice message="You're offline. Connect to the internet to create a challenge." /> : null}

            <PrimaryButton label="Start challenge" onPress={handleCreate} isLoading={isSubmitting} disabled={!isOnline} />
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
  subtitle: {
    marginBottom: Spacing.four,
  },
  descriptionInput: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
  durationLabel: {
    marginTop: Spacing.three,
    marginBottom: Spacing.two,
  },
  durations: {
    flexDirection: 'row',
    gap: Spacing.two,
    marginBottom: Spacing.three,
  },
  durationPill: {
    borderWidth: 1,
    borderRadius: Radius.full,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.four,
  },
  error: {
    color: Colors.dark.error,
    marginBottom: Spacing.three,
  },
});
