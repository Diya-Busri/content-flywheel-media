import { INTENT_TYPES } from '@feedforward/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ChipSelect } from '@/components/form/chip-select';
import { PrimaryButton } from '@/components/form/primary-button';
import { TextField } from '@/components/form/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Colors, Spacing } from '@/constants/theme';
import { useGoals } from '@/lib/goal-context';

const INTENT_OPTIONS = INTENT_TYPES.map((intent) => ({ slug: intent.slug, label: intent.label }));

/** Task 9.11: moved out of app/onboarding/ alongside goal-setup.tsx —
 * see that file's comment for why. */
export default function IntentSetupScreen() {
  const { setCurrentIntent, focusGoal } = useGoals();

  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [customText, setCustomText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hasAnswer = Boolean(selectedSlug) || customText.trim().length > 0;

  // Task 9.11: reaching this screen no longer implies being mid-signup —
  // the outer guard doesn't route on onboarding completion at all
  // (Task 9.10), so nothing happens automatically once this flow ends.
  //
  // Onboarding redesign, Task 2 — this screen is no longer where the flow
  // ends: goal-suggested-accounts.tsx is, and it now owns calling
  // completeGoalOnboarding() itself (whether or not the user follows
  // anyone there). finish() only forwards to it.
  function finish() {
    router.push('/goal-suggested-accounts');
  }

  async function handleContinue() {
    setError(null);
    if (hasAnswer) {
      setIsSubmitting(true);
      const result = await setCurrentIntent({
        userGoalId: focusGoal?.id ?? null,
        intentSlug: selectedSlug,
        customText: customText.trim() || null,
      });
      setIsSubmitting(false);
      if (!result.ok) {
        setError(result.error);
        return;
      }
    }
    finish();
  }

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex}>
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <ThemedText type="subtitle" style={styles.title}>
              What do you need today?
            </ThemedText>
            <ThemedText type="default" themeColor="textSecondary" style={styles.subtitle}>
              Optional — this can change any time and never replaces your goal.
            </ThemedText>

            <ChipSelect
              options={INTENT_OPTIONS}
              value={selectedSlug}
              onChange={(slug) => {
                setSelectedSlug(slug);
                setCustomText('');
              }}
            />

            <TextField
              label="Or describe it in your own words"
              value={customText}
              onChangeText={(text) => {
                setCustomText(text);
                if (text.trim().length > 0) setSelectedSlug(null);
              }}
              placeholder="What would help most right now?"
            />

            {error ? (
              <ThemedText type="small" style={styles.error}>
                {error}
              </ThemedText>
            ) : null}

            <PrimaryButton label={hasAnswer ? 'Continue' : 'Skip for now'} onPress={handleContinue} isLoading={isSubmitting} />

            {hasAnswer ? (
              <Pressable onPress={finish} accessibilityRole="button" style={styles.skipRow}>
                <ThemedText type="small" themeColor="textSecondary">
                  Skip for now
                </ThemedText>
              </Pressable>
            ) : null}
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
  error: {
    color: Colors.dark.error,
    marginBottom: Spacing.three,
  },
  skipRow: {
    alignItems: 'center',
    marginTop: Spacing.three,
    padding: Spacing.two,
  },
});
