import { Ionicons } from '@expo/vector-icons';
import { GUIDANCE_CATEGORIES, type GuidanceCategory } from '@feedforward/shared';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/form/primary-button';
import { TextField } from '@/components/form/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAskAiGuidance } from '@/lib/use-ai-guidance';

const MAX_QUESTION_LENGTH = 500;

type Step = 'category' | 'question' | 'loading' | 'response';

/**
 * A single screen, four internal states — category selection, optional
 * question, loading, response — rather than separate routes per step, per
 * the approved Phase 7 scope. Every request is one-shot: submitted,
 * processed, returned, discarded. Nothing here is persisted client- or
 * server-side — see supabase/functions/ai-guidance, which never writes to
 * the database. "Ask something else" resets all state back to the
 * category step rather than navigating anywhere; the only real navigation
 * this route ever does is entering/leaving it entirely (the native header
 * back button), matching "no separate category and response routes."
 */
export default function AiGuidanceScreen() {
  const theme = useTheme();
  const { askGuidance } = useAskAiGuidance();

  const [step, setStep] = useState<Step>('category');
  const [category, setCategory] = useState<GuidanceCategory | null>(null);
  const [question, setQuestion] = useState('');
  const [response, setResponse] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const selectedCategory = GUIDANCE_CATEGORIES.find((c) => c.slug === category) ?? null;

  function selectCategory(slug: GuidanceCategory) {
    setCategory(slug);
    setError(null);
    setStep('question');
  }

  async function handleSubmit() {
    if (!category) return;
    setError(null);
    setStep('loading');
    const result = await askGuidance(category, question);
    if (!result.ok) {
      setError(result.error);
      setStep('question');
      return;
    }
    setResponse(result.response);
    setStep('response');
  }

  function startOver() {
    setCategory(null);
    setQuestion('');
    setResponse(null);
    setError(null);
    setStep('category');
  }

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['bottom', 'left', 'right']}>
        {step === 'category' ? (
          <ScrollView contentContainerStyle={styles.content}>
            <ThemedText type="default" themeColor="textSecondary" style={styles.subtitle}>
              What would you like guidance on?
            </ThemedText>
            {GUIDANCE_CATEGORIES.map((c) => (
              <Pressable
                key={c.slug}
                onPress={() => selectCategory(c.slug as GuidanceCategory)}
                accessibilityRole="button"
                style={[styles.row, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
                <View style={styles.rowText}>
                  <ThemedText type="smallBold">{c.label}</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {c.description}
                  </ThemedText>
                </View>
                <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />
              </Pressable>
            ))}
          </ScrollView>
        ) : step === 'question' ? (
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <Pressable onPress={() => setStep('category')} accessibilityRole="button" style={styles.backRow}>
              <Ionicons name="chevron-back" size={18} color={theme.textSecondary} />
              <ThemedText type="small" themeColor="textSecondary">
                Change category
              </ThemedText>
            </Pressable>
            <ThemedText type="title" style={styles.categoryTitle}>
              {selectedCategory?.label}
            </ThemedText>
            <TextField
              label="Anything specific? (optional)"
              value={question}
              onChangeText={setQuestion}
              placeholder="Add a detail if you'd like..."
              multiline
              numberOfLines={4}
              maxLength={MAX_QUESTION_LENGTH}
            />
            {error ? (
              <ThemedText type="small" style={[styles.errorText, { color: theme.error }]}>
                {error}
              </ThemedText>
            ) : null}
            <PrimaryButton label="Get guidance" onPress={handleSubmit} />
          </ScrollView>
        ) : step === 'loading' ? (
          <View style={styles.center}>
            <ActivityIndicator />
            <ThemedText type="default" themeColor="textSecondary">
              Thinking...
            </ThemedText>
          </View>
        ) : (
          <ScrollView contentContainerStyle={styles.content}>
            <ThemedText type="title" style={styles.categoryTitle}>
              {selectedCategory?.label}
            </ThemedText>
            <ThemedText type="default" style={styles.responseText}>
              {response}
            </ThemedText>
            <PrimaryButton label="Ask something else" onPress={startOver} variant="secondary" />
          </ScrollView>
        )}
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
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 16,
    padding: Spacing.three,
    marginBottom: Spacing.two,
    gap: Spacing.three,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  backRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    marginBottom: Spacing.three,
  },
  categoryTitle: {
    fontSize: 22,
    marginBottom: Spacing.three,
  },
  errorText: {
    marginBottom: Spacing.two,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
  },
  responseText: {
    marginBottom: Spacing.four,
    lineHeight: 22,
  },
});
