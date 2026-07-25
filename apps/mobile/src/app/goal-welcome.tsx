import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/form/primary-button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/lib/auth-context';

/**
 * Onboarding redesign, Task 1 — the "explain before asking" screen that
 * was missing entirely: GoalOnboardingBanner used to push straight into
 * goal-setup.tsx's "What are you here for?" with no prior context on what
 * Zolop even is. This screen adds exactly that, then hands off to the
 * existing goal-setup.tsx/intent-setup.tsx flow unchanged — no new
 * persistence, no new concept, no change to the optional/non-blocking
 * architecture those two screens already established.
 *
 * Skip here mirrors intent-setup.tsx's own skip semantics exactly: since
 * nothing has been asked yet, skipping this screen skips the whole
 * flow — completeGoalOnboarding() so the banner stops reappearing, then
 * back() to unwind to wherever the banner was pushed from.
 */
export default function GoalWelcomeScreen() {
  const { completeGoalOnboarding } = useAuth();

  async function handleSkip() {
    await completeGoalOnboarding();
    router.back();
  }

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex}>
        <View style={styles.content}>
          <ThemedText type="subtitle" style={styles.title}>
            Welcome to Zolop
          </ThemedText>
          <ThemedText type="default" themeColor="textSecondary" style={styles.body}>
            Zolop is where people share what they&apos;re building, learning, creating and working
            towards — and connect with others doing the same.
          </ThemedText>
          <ThemedText type="default" themeColor="textSecondary" style={styles.body}>
            Post your progress, ask for help, discover people working on similar things, and get a
            feed shaped around what matters to you.
          </ThemedText>
          <ThemedText type="default" themeColor="textSecondary" style={styles.body}>
            A couple of quick questions will help tailor where you start. You can change any of
            this later in Settings.
          </ThemedText>

          <View style={styles.actions}>
            <PrimaryButton label="Continue" onPress={() => router.push('/goal-setup')} />
            <Pressable onPress={handleSkip} accessibilityRole="button" style={styles.skipRow}>
              <ThemedText type="small" themeColor="textSecondary">
                Skip for now
              </ThemedText>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: {
    flex: 1,
    justifyContent: 'center',
    padding: Spacing.four,
  },
  title: {
    fontSize: 28,
    marginBottom: Spacing.four,
  },
  body: {
    marginBottom: Spacing.three,
  },
  actions: {
    marginTop: Spacing.five,
    gap: Spacing.two,
  },
  skipRow: {
    alignItems: 'center',
    marginTop: Spacing.one,
    padding: Spacing.two,
  },
});
