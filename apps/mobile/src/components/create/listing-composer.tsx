import { Ionicons } from '@expo/vector-icons';
import { GOAL_CATEGORIES, type FeedItemVisibility, type GoalCategory, type ListingKind } from '@feedforward/shared';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ChipSelect, type ChipOption } from '@/components/form/chip-select';
import { PrimaryButton } from '@/components/form/primary-button';
import { TextField } from '@/components/form/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useFeed } from '@/lib/feed-context';
import { useCreateFeedListing } from '@/lib/use-create-listing';

const NO_CATEGORY_SLUG = '__none__';
const MAX_DESCRIPTION_LENGTH = 2200;
const MAX_TITLE_LENGTH = 120;

const CATEGORY_OPTIONS: ChipOption[] = [
  { slug: NO_CATEGORY_SLUG, label: 'No specific category' },
  ...GOAL_CATEGORIES.map((category) => ({ slug: category.slug, label: category.label })),
];

const VISIBILITY_OPTIONS: ChipOption[] = [
  { slug: 'network', label: 'Followers only' },
  { slug: 'discoverable', label: 'Anyone (discoverable)' },
];

const COPY: Record<
  ListingKind,
  { subtitle: string; titlePlaceholder: string; descriptionPlaceholder: string }
> = {
  opportunity: {
    subtitle: 'Share an opportunity — a role, a project, a collaboration — with people working toward similar goals.',
    titlePlaceholder: "What's the opportunity?",
    descriptionPlaceholder: 'Describe the opportunity...',
  },
  help_request: {
    subtitle: "Ask for help with something you're working on.",
    titlePlaceholder: 'What do you need help with?',
    descriptionPlaceholder: 'Describe what you need...',
  },
};

/**
 * One composer for both Opportunity and Help Request, parameterized by
 * `kind` — the two thin route files under app/(tabs)/create/ each render
 * this with a different kind prop, rather than duplicating the screen.
 * Mirrors create/recommendation.tsx's structure (goal picker → main text
 * field with counter/validation → audience disclosure → Post), with a
 * network/discoverable visibility toggle in place of Recommendation's
 * hardcoded-discoverable default — Opportunity/Help Request are the first
 * kinds where the author actually chooses this, per feed_items' own
 * original design comment.
 */
export function ListingComposer({ kind }: { kind: ListingKind }) {
  const theme = useTheme();
  const { createFeedListing } = useCreateFeedListing();
  const { refresh } = useFeed();
  const copy = COPY[kind];

  const [title, setTitle] = useState('');
  const [categorySlug, setCategorySlug] = useState<string>(NO_CATEGORY_SLUG);
  const [description, setDescription] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [visibility, setVisibility] = useState<FeedItemVisibility>('network');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const goalCategory = useMemo<GoalCategory | null>(
    () => (categorySlug === NO_CATEGORY_SLUG ? null : (categorySlug as GoalCategory)),
    [categorySlug]
  );

  async function handlePost() {
    if (title.trim().length === 0 || description.trim().length === 0 || isSubmitting) return;
    setIsSubmitting(true);
    setError(null);
    const result = await createFeedListing({
      kind,
      title,
      description,
      linkUrl: linkUrl.trim() || null,
      goalCategory,
      visibility,
    });
    if (!result.ok) {
      setIsSubmitting(false);
      setError(result.error);
      return;
    }
    setTitle('');
    setDescription('');
    setLinkUrl('');
    setCategorySlug(NO_CATEGORY_SLUG);
    setVisibility('network');
    // Same targeted-refresh-before-navigating pattern as every other
    // composer (Progress Update, Recommendation) — see their own comments.
    await refresh();
    setIsSubmitting(false);
    router.replace('/(tabs)');
  }

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['bottom', 'left', 'right']}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <ThemedText type="default" themeColor="textSecondary" style={styles.subtitle}>
            {copy.subtitle}
          </ThemedText>

          <TextField
            label="Title"
            value={title}
            onChangeText={setTitle}
            placeholder={copy.titlePlaceholder}
            maxLength={MAX_TITLE_LENGTH}
          />

          <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionLabel}>
            Goal category
          </ThemedText>
          <ChipSelect options={CATEGORY_OPTIONS} value={categorySlug} onChange={setCategorySlug} />

          <TextField
            label="Details"
            value={description}
            onChangeText={setDescription}
            placeholder={copy.descriptionPlaceholder}
            multiline
            numberOfLines={4}
            maxLength={MAX_DESCRIPTION_LENGTH}
            error={
              description.length >= MAX_DESCRIPTION_LENGTH
                ? `You've reached the ${MAX_DESCRIPTION_LENGTH.toLocaleString()} character limit.`
                : undefined
            }
          />
          <ThemedText
            type="small"
            themeColor="textSecondary"
            style={[styles.charCount, description.length >= MAX_DESCRIPTION_LENGTH ? styles.charCountAtLimit : null]}>
            {description.length} / {MAX_DESCRIPTION_LENGTH}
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
            Who can see this
          </ThemedText>
          <ChipSelect
            options={VISIBILITY_OPTIONS}
            value={visibility}
            onChange={(slug) => setVisibility(slug as FeedItemVisibility)}
          />

          {error ? (
            <ThemedText type="small" style={styles.errorText}>
              {error}
            </ThemedText>
          ) : null}

          <View style={styles.audienceRow}>
            <Ionicons name="globe-outline" size={16} color={theme.textSecondary} />
            <ThemedText type="small" themeColor="textSecondary">
              {visibility === 'network'
                ? 'Visible to your followers only'
                : 'Visible to your followers, and to others working toward similar goals'}
            </ThemedText>
          </View>

          <PrimaryButton
            label="Post"
            onPress={handlePost}
            isLoading={isSubmitting}
            disabled={title.trim().length === 0 || description.trim().length === 0}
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
  audienceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    marginBottom: Spacing.three,
  },
});
