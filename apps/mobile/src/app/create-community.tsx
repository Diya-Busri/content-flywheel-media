import { createCommunitySchema, isFeatureEnabled } from '@feedforward/shared';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { OfflineNotice } from '@/components/form/offline-notice';
import { PrimaryButton } from '@/components/form/primary-button';
import { PublishSuccessNotice } from '@/components/form/publish-success-notice';
import { TextField } from '@/components/form/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Colors, Spacing } from '@/constants/theme';
import { useNetworkStatus } from '@/hooks/use-network-status';
import { usePublishSuccess } from '@/hooks/use-publish-success';
import { supabase } from '@/lib/supabase';

const COMMUNITIES_ENABLED = isFeatureEnabled('communities_v1');

function friendlyError(error: unknown, fallback: string): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message.length > 0) return message;
  }
  return fallback;
}

/**
 * The one place create_community (Task 9.3) becomes reachable. No
 * optimistic step — this is a one-shot form, same posture as
 * edit-profile.tsx's own handleSave: validate client-side against the
 * existing createCommunitySchema (unchanged, reused as-is), submit, and
 * only navigate once the RPC has actually confirmed success. Gated by
 * communities_v1 at the route level, same guard as my-communities.tsx.
 */
export default function CreateCommunityScreen() {
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [slugError, setSlugError] = useState<string | null>(null);
  const [descriptionError, setDescriptionError] = useState<string | null>(null);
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
    setNameError(null);
    setSlugError(null);
    setDescriptionError(null);
    setFormError(null);

    if (!isOnline) {
      setFormError("You're offline. Connect to the internet to create a community.");
      return;
    }

    const parsed = createCommunitySchema.safeParse({
      name,
      slug,
      description: description.trim().length > 0 ? description : undefined,
    });
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        if (issue.path[0] === 'name') setNameError(issue.message);
        else if (issue.path[0] === 'slug') setSlugError(issue.message);
        else if (issue.path[0] === 'description') setDescriptionError(issue.message);
        else setFormError(issue.message);
      }
      return;
    }

    if (!supabase) {
      setFormError('Not signed in.');
      return;
    }

    setIsSubmitting(true);
    const { data, error } = await supabase.rpc('create_community', {
      p_name: parsed.data.name,
      p_slug: parsed.data.slug,
      p_description: parsed.data.description ?? null,
    });
    setIsSubmitting(false);

    if (error) {
      setFormError(friendlyError(error, 'Could not create this community.'));
      return;
    }

    await showSuccess();
    router.replace({ pathname: '/community/[id]', params: { id: data as string } });
  }

  if (isShowingSuccess) {
    return (
      <ThemedView style={styles.flex}>
        <SafeAreaView style={styles.flex} edges={['bottom', 'left', 'right']}>
          <PublishSuccessNotice message="Community created!" />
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
              You&apos;ll automatically become its owner.
            </ThemedText>

            <TextField
              label="Name"
              value={name}
              onChangeText={setName}
              placeholder="Indie Hackers"
              error={nameError ?? undefined}
            />
            <TextField
              label="Slug"
              value={slug}
              onChangeText={setSlug}
              placeholder="indie-hackers"
              autoCapitalize="none"
              autoCorrect={false}
              error={slugError ?? undefined}
            />
            <TextField
              label="Description (optional)"
              value={description}
              onChangeText={setDescription}
              placeholder="What's this community about?"
              multiline
              numberOfLines={3}
              style={styles.descriptionInput}
              error={descriptionError ?? undefined}
            />

            {formError ? (
              <ThemedText type="small" style={styles.error}>
                {formError}
              </ThemedText>
            ) : null}

            {!isOnline ? <OfflineNotice message="You're offline. Connect to the internet to create a community." /> : null}

            <PrimaryButton
              label="Create community"
              onPress={handleCreate}
              isLoading={isSubmitting}
              disabled={!isOnline}
            />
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
  error: {
    color: Colors.dark.error,
    marginBottom: Spacing.three,
  },
});
