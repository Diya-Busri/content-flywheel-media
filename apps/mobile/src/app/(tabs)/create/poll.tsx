import { isFeatureEnabled } from '@feedforward/shared';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { OfflineNotice } from '@/components/form/offline-notice';
import { PrimaryButton } from '@/components/form/primary-button';
import { PublishSuccessNotice } from '@/components/form/publish-success-notice';
import { TextField } from '@/components/form/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useConfirmDiscard } from '@/hooks/use-confirm-discard';
import { useNetworkStatus } from '@/hooks/use-network-status';
import { usePublishSuccess } from '@/hooks/use-publish-success';
import { useTheme } from '@/hooks/use-theme';
import { useFeed } from '@/lib/feed-context';
import { pickPostImage, type PickedPostImage } from '@/lib/use-create-post';
import { useCreatePoll } from '@/lib/use-polls';

const MAX_QUESTION_LENGTH = 120;
const POLLS_ENABLED = isFeatureEnabled('idea_polls_v1');

/**
 * The poll composer — question plus an optional single image, reusing
 * useCreatePoll() (Task 10.6) and pickPostImage() (use-create-post.ts)
 * unchanged. No video, no carousel — useCreatePoll's own scope note
 * explains why (nothing has needed either yet; extending it only ever
 * touches that one function). Same isSubmitting/error/refresh-then-
 * navigate-back shape as every other composer (post.tsx, recommendation
 * composer, ListingComposer).
 */
export default function CreatePollScreen() {
  const theme = useTheme();
  const { createPoll } = useCreatePoll();
  const { refresh } = useFeed();

  useEffect(() => {
    if (!POLLS_ENABLED) {
      router.replace('/(tabs)');
    }
  }, []);

  const [question, setQuestion] = useState('');
  const [image, setImage] = useState<PickedPostImage | null>(null);
  const [isPickingImage, setIsPickingImage] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { isOnline } = useNetworkStatus();
  const { isShowingSuccess, showSuccess } = usePublishSuccess();
  useConfirmDiscard(question.trim().length > 0 || image !== null);

  if (!POLLS_ENABLED) {
    return null;
  }

  async function handlePickImage() {
    setIsPickingImage(true);
    setImageError(null);
    const result = await pickPostImage();
    setIsPickingImage(false);
    switch (result.status) {
      case 'selected':
        setImage(result.image);
        return;
      case 'canceled':
        return;
      case 'permission_denied':
        if (result.canAskAgain) {
          setImageError('Zolop needs access to your photos to do this.');
        } else {
          Alert.alert('Permission needed', 'Zolop needs access to your photos. You can enable this in Settings.', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Open Settings', onPress: () => Linking.openSettings() },
          ]);
        }
        return;
      case 'error':
        setImageError(result.error);
        return;
    }
  }

  async function handlePost() {
    if (question.trim().length === 0 || isSubmitting) return;
    if (!isOnline) {
      setError("You're offline. Connect to the internet to publish.");
      return;
    }
    setIsSubmitting(true);
    setError(null);

    const result = await createPoll({ question, image });

    if (!result.ok) {
      setIsSubmitting(false);
      setError(result.error);
      return;
    }

    setQuestion('');
    setImage(null);
    // F3: brief in-screen confirmation before navigating away — see
    // usePublishSuccess's own comment.
    await showSuccess();
    // Same targeted-refresh-before-navigating pattern as every other
    // composer — see create/recommendation.tsx's own comment for why.
    await refresh();
    setIsSubmitting(false);
    router.replace('/(tabs)');
  }

  if (isShowingSuccess) {
    return (
      <ThemedView style={styles.flex}>
        <SafeAreaView style={styles.flex} edges={['bottom', 'left', 'right']}>
          <PublishSuccessNotice message="Posted!" />
        </SafeAreaView>
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['bottom', 'left', 'right']}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <ThemedText type="default" themeColor="textSecondary" style={styles.subtitle}>
            Ask a yes/maybe/no/feedback question to validate an idea.
          </ThemedText>

          <TextField
            label="Question"
            value={question}
            onChangeText={setQuestion}
            placeholder="Should I launch this feature?"
            multiline
            numberOfLines={2}
            maxLength={MAX_QUESTION_LENGTH}
          />
          <ThemedText
            type="small"
            themeColor="textSecondary"
            style={[styles.charCount, question.length >= MAX_QUESTION_LENGTH ? styles.charCountAtLimit : null]}>
            {question.length} / {MAX_QUESTION_LENGTH}
          </ThemedText>

          <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionLabel}>
            Image (optional)
          </ThemedText>

          {image ? (
            <View style={styles.imagePreviewWrapper}>
              <Image source={{ uri: image.uri }} style={styles.imagePreview} contentFit="cover" />
              <Pressable
                onPress={() => setImage(null)}
                accessibilityRole="button"
                accessibilityLabel="Remove image"
                style={[styles.removeButton, { backgroundColor: theme.background }]}>
                <Ionicons name="close" size={16} color={theme.text} />
              </Pressable>
            </View>
          ) : (
            <Pressable
              onPress={handlePickImage}
              disabled={isPickingImage}
              accessibilityRole="button"
              style={[styles.addImageButton, { borderColor: theme.border }]}>
              <Ionicons name="image-outline" size={20} color={theme.textSecondary} />
              <ThemedText type="small" themeColor="textSecondary">
                Add photo
              </ThemedText>
            </Pressable>
          )}

          {imageError ? (
            <ThemedText type="small" style={styles.errorText}>
              {imageError}
            </ThemedText>
          ) : null}

          {error ? (
            <ThemedText type="small" style={styles.errorText}>
              {error}
            </ThemedText>
          ) : null}

          {!isOnline ? <OfflineNotice /> : null}

          <PrimaryButton
            label="Post"
            loadingLabel="Posting"
            onPress={handlePost}
            isLoading={isSubmitting}
            disabled={question.trim().length === 0 || !isOnline}
          />
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: {
    padding: Spacing.four,
    paddingBottom: Spacing.six,
  },
  subtitle: {
    marginBottom: Spacing.four,
  },
  sectionLabel: {
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: Spacing.two,
    marginBottom: Spacing.two,
  },
  charCount: {
    textAlign: 'right',
    marginTop: -Spacing.two,
    marginBottom: Spacing.two,
  },
  charCountAtLimit: {
    color: '#FF6B6B',
  },
  errorText: {
    color: '#FF6B6B',
    marginBottom: Spacing.two,
  },
  addImageButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.one,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: 12,
    paddingVertical: Spacing.four,
    marginBottom: Spacing.three,
  },
  imagePreviewWrapper: {
    position: 'relative',
    alignSelf: 'flex-start',
    marginBottom: Spacing.three,
  },
  imagePreview: {
    width: 120,
    height: 120,
    borderRadius: 12,
  },
  removeButton: {
    position: 'absolute',
    top: -Spacing.one,
    right: -Spacing.one,
    borderRadius: 999,
    padding: 4,
  },
});
