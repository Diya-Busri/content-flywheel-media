import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/form/primary-button';
import { TextField } from '@/components/form/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useFeed } from '@/lib/feed-context';
import { pickPostImage, useCreatePost, type PickedPostImage } from '@/lib/use-create-post';

const MAX_CAPTION_LENGTH = 2200;

/**
 * Reached via the Create Hub — see create/_layout.tsx for the native
 * header. Mirrors create/recommendation.tsx's structure (text field with
 * counter/validation → image picker → audience disclosure → Post), minus
 * the goal-category/link fields Recommendation has that a plain Post
 * doesn't need. No format picker — format is derived from whether an
 * image is attached, per the approved Post-presentation architecture: the
 * user creates a Post and attaches media, they don't choose a "post
 * type."
 */
export default function CreatePostScreen() {
  const theme = useTheme();
  const { createPost } = useCreatePost();
  const { refresh } = useFeed();

  const [caption, setCaption] = useState('');
  const [image, setImage] = useState<PickedPostImage | null>(null);
  const [isPickingImage, setIsPickingImage] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canPost = caption.trim().length > 0 || image !== null;

  async function handlePickImage() {
    setIsPickingImage(true);
    const picked = await pickPostImage();
    setIsPickingImage(false);
    if (picked) setImage(picked);
  }

  async function handlePost() {
    if (!canPost || isSubmitting) return;
    setIsSubmitting(true);
    setError(null);
    const result = await createPost({ caption, image });
    if (!result.ok) {
      setIsSubmitting(false);
      setError(result.error);
      return;
    }
    setCaption('');
    setImage(null);
    // Same targeted-refresh-before-navigating pattern as the other two
    // composers — see create/progress-update.tsx's own comment for why.
    await refresh();
    setIsSubmitting(false);
    router.replace('/(tabs)');
  }

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['bottom', 'left', 'right']}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <ThemedText type="default" themeColor="textSecondary" style={styles.subtitle}>
            Share something with your followers.
          </ThemedText>

          <TextField
            label={image ? 'Caption (optional)' : "What's on your mind?"}
            value={caption}
            onChangeText={setCaption}
            placeholder="Write something..."
            multiline
            numberOfLines={4}
            maxLength={MAX_CAPTION_LENGTH}
            error={
              caption.length >= MAX_CAPTION_LENGTH
                ? `You've reached the ${MAX_CAPTION_LENGTH.toLocaleString()} character limit.`
                : undefined
            }
          />
          <ThemedText
            type="small"
            themeColor="textSecondary"
            style={[styles.charCount, caption.length >= MAX_CAPTION_LENGTH ? styles.charCountAtLimit : null]}>
            {caption.length} / {MAX_CAPTION_LENGTH}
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
                style={[styles.removeImageButton, { backgroundColor: theme.background }]}>
                <Ionicons name="close" size={16} color={theme.text} />
              </Pressable>
            </View>
          ) : (
            <Pressable
              onPress={handlePickImage}
              disabled={isPickingImage}
              accessibilityRole="button"
              style={[styles.imagePickerButton, { borderColor: theme.border }]}>
              <Ionicons name="image-outline" size={20} color={theme.textSecondary} />
              <ThemedText type="small" themeColor="textSecondary">
                {isPickingImage ? 'Opening photos…' : 'Add an image'}
              </ThemedText>
            </Pressable>
          )}

          {error ? (
            <ThemedText type="small" style={styles.errorText}>
              {error}
            </ThemedText>
          ) : null}

          <View style={styles.audienceRow}>
            <Ionicons name="people-outline" size={16} color={theme.textSecondary} />
            <ThemedText type="small" themeColor="textSecondary">
              Visible to your followers only
            </ThemedText>
          </View>

          <PrimaryButton label="Post" onPress={handlePost} isLoading={isSubmitting} disabled={!canPost} />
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
  errorText: {
    color: '#FF6B6B',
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
  imagePickerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.one,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: 12,
    paddingVertical: Spacing.three,
    marginBottom: Spacing.three,
  },
  imagePreviewWrapper: {
    marginBottom: Spacing.three,
  },
  imagePreview: {
    width: '100%',
    aspectRatio: 4 / 3,
    borderRadius: 12,
  },
  removeImageButton: {
    position: 'absolute',
    top: Spacing.two,
    right: Spacing.two,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  audienceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    marginBottom: Spacing.three,
  },
});
