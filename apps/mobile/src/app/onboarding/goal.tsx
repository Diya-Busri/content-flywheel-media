import { GOAL_TYPES } from '@feedforward/shared';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ChipSelect } from '@/components/form/chip-select';
import { PrimaryButton } from '@/components/form/primary-button';
import { TextField } from '@/components/form/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useGoals } from '@/lib/goal-context';

const GOAL_OPTIONS = GOAL_TYPES.map((goalType) => ({ slug: goalType.slug, label: goalType.label }));

export default function OnboardingGoalScreen() {
  const { createGoal, focusGoal } = useGoals();

  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [customLabel, setCustomLabel] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Covers reaching this screen a second time (e.g. a native back gesture
  // or the browser back button on web) after a goal was already created —
  // without this, re-submitting here would create a second goal rather
  // than just continuing to the next step.
  useEffect(() => {
    if (focusGoal) {
      router.replace('/onboarding/intent');
    }
  }, [focusGoal]);

  const canContinue = Boolean(selectedSlug) || customLabel.trim().length > 0;

  async function handleContinue() {
    setError(null);
    setIsSubmitting(true);
    const result = await createGoal({
      goalTypeSlug: selectedSlug,
      customLabel: customLabel.trim() || null,
    });
    setIsSubmitting(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    router.replace('/onboarding/intent');
  }

  function handleSkip() {
    router.replace('/onboarding/intent');
  }

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex}>
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <ThemedText type="subtitle" style={styles.title}>
              What are you here for?
            </ThemedText>
            <ThemedText type="default" themeColor="textSecondary" style={styles.subtitle}>
              Pick whatever feels closest — you can change this any time, and add more goals later.
            </ThemedText>

            <ChipSelect
              options={GOAL_OPTIONS}
              value={selectedSlug}
              onChange={(slug) => {
                setSelectedSlug(slug);
                setCustomLabel('');
              }}
            />

            <ThemedText type="small" themeColor="textSecondary" style={styles.orLabel}>
              Or describe your own
            </ThemedText>
            <TextField
              label="Your goal"
              value={customLabel}
              onChangeText={(text) => {
                setCustomLabel(text);
                if (text.trim().length > 0) setSelectedSlug(null);
              }}
              placeholder="e.g. Sell my first print run"
            />

            {error ? (
              <ThemedText type="small" style={styles.error}>
                {error}
              </ThemedText>
            ) : null}

            <PrimaryButton label="Continue" onPress={handleContinue} isLoading={isSubmitting} disabled={!canContinue} />

            <Pressable onPress={handleSkip} accessibilityRole="button" style={styles.skipRow}>
              <ThemedText type="small" themeColor="textSecondary">
                Skip for now
              </ThemedText>
            </Pressable>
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
  orLabel: {
    marginBottom: Spacing.one,
    textAlign: 'center',
  },
  error: {
    color: '#FF6B6B',
    marginBottom: Spacing.three,
  },
  skipRow: {
    alignItems: 'center',
    marginTop: Spacing.three,
    padding: Spacing.two,
  },
});
