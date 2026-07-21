import { Ionicons } from '@expo/vector-icons';
import { GOAL_CATEGORIES, type GoalCategory } from '@feedforward/shared';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ChipSelect, type ChipOption } from '@/components/form/chip-select';
import { PrimaryButton } from '@/components/form/primary-button';
import { TextField } from '@/components/form/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useFeed } from '@/lib/feed-context';
import { pickRecommendationImage, useCreateRecommendation, type PickedRecommendationImage } from '@/lib/use-create-recommendation';

const NO_CATEGORY_SLUG = '__none__';
const MAX_REASON_LENGTH = 2200;
const MAX_TITLE_LENGTH = 120;

const CATEGORY_OPTIONS: ChipOption[] = [
  { slug: NO_CATEGORY_SLUG, label: 'No specific category' },
  ...GOAL_CATEGORIES.map((category) => ({ slug: category.slug, label: category.label })),
];

/**
 * Reached via the Create Hub (create/index.tsx) — see create/_layout.tsx
 * for why this gets a native header instead of a custom in-content one.
 * Mirrors create/progress-update.tsx's structure (goal picker → main text
 * field with counter/validation → audience disclosure → Post), with a
 * link field and an image picker added — the two fields Progress Update's
 * composer doesn't have, per the Recommendation architecture plan.
 */
export default function CreateRecommendationScreen() {
  const theme = useTheme();
  const { createRecommendation } = useCreateRecommendation();
  const { refresh } = useFeed();

  const [title, setTitle] = useState('');
  const [categorySlug, setCategorySlug] = useState<string>(NO_CATEGORY_SLUG);
  const [reason, setReason] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [image, setImage] = useState<PickedRecommendationImage | null>(null);
  const [isPickingImage, setIsPickingImage] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const goalCategory = useMemo<GoalCategory | null>(
    () => (categorySlug === NO_CATEGORY_SLUG ? null : (categorySlug as GoalCategory)),
    [categorySlug]
  );

  async function handlePickImage() {
    setIsPickingImage(true);
    const picked = await pickRecommendationImage();
    setIsPickingImage(false);
    if (picked) setImage(picked);
  }

  async function handlePost() {
    if (title.trim().length === 0 || reason.trim().length === 0 || isSubmitting) return;
    setIsSubmitting(true);
    setError(null);
    const result = await createRecommendation({
      title,
      reason,
      linkUrl: linkUrl.trim() || null,
      goalCategory,
      image,
    });
    if (!result.ok) {
      setIsSubmitting(false);
      setError(result.error);
      return;
    }
    setTitle('');
    setReason('');
    setLinkUrl('');
    setImage(null);
    setCategorySlug(NO_CATEGORY_SLUG);
    // Same targeted-refresh-before-navigating pattern as the Progress
    // Update composer — see its own comment for why.
    await refresh();
    setIsSubmitting(false);
    router.replace('/(tabs)');
  }

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['bottom', 'left', 'right']}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <ThemedText type="default" themeColor="textSecondary" style={styles.subtitle}>
            Share something that helped you — a tool, a resource, a person — for people working toward similar
            goals.
          </ThemedText>

          <TextField
            label="Title"
            value={title}
            onChangeText={setTitle}
            placeholder="What are you recommending?"
            maxLength={MAX_TITLE_LENGTH}
          />

          <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionLabel}>
            Goal category
          </ThemedText>
          <ChipSelect options={CATEGORY_OPTIONS} value={categorySlug} onChange={setCategorySlug} />

          <TextField
            label="Why was this useful?"
            value={reason}
            onChangeText={setReason}
            placeholder="It helped me..."
            multiline
            numberOfLines={4}
            maxLength={MAX_REASON_LENGTH}
            error={
              reason.length >= MAX_REASON_LENGTH
                ? `You've reached the ${MAX_REASON_LENGTH.toLocaleString()} character limit.`
                : undefined
            }
          />
          <ThemedText
            type="small"
            themeColor="textSecondary"
            style={[styles.charCount, reason.length >= MAX_REASON_LENGTH ? styles.charCountAtLimit : null]}>
            {reason.length} / {MAX_REASON_LENGTH}
          </ThemedText>

          <TextField
            label="Link (optional)"
            value={linkUrl}
            onChangeText={setLinkUrl}
            placeholder="https://..."
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
          />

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
            <Ionicons name="globe-outline" size={16} color={theme.textSecondary} />
            <ThemedText type="small" themeColor="textSecondary">
              Visible to your followers, and to others working toward similar goals
            </ThemedText>
          </View>

          <PrimaryButton
            label="Post"
            onPress={handlePost}
            isLoading={isSubmitting}
            disabled={title.trim().length === 0 || reason.trim().length === 0}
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
