import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet } from 'react-native';

import { Surface } from '@/components/surface';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** Task 9.11's new, optional entry point to onboarding/goal.tsx +
 * intent.tsx — a dismissible card above the feed, not a blocking screen.
 * Dismissal is session-only (local component state in FeedScreen, not
 * persisted) — no AsyncStorage or similar dependency exists anywhere in
 * this app yet, and adding one is a bigger footprint than this one
 * banner warrants. It reappears on next app launch until the user
 * actually completes or skips goal/intent capture, which is an accepted,
 * documented tradeoff (see this task's Known Limitations), not an
 * oversight. */
export function GoalOnboardingBanner({ onPress, onDismiss }: { onPress: () => void; onDismiss: () => void }) {
  const theme = useTheme();

  // Elevated (not the standard content-card fill): this is an actionable
  // onboarding prompt, not feed content, so it uses the design system's
  // more-prominent surface tier to read as a distinct "do something" card
  // rather than blending into the borderless feed cards below it.
  return (
    <Surface elevated style={styles.card}>
      <Pressable onPress={onPress} accessibilityRole="button" style={styles.body}>
        <ThemedText type="smallBold">Tell us what you&apos;re working on</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Get content matched to your goals — takes a few seconds, skip anytime.
        </ThemedText>
      </Pressable>
      <Pressable
        onPress={onDismiss}
        accessibilityRole="button"
        accessibilityLabel="Dismiss"
        hitSlop={8}
        style={styles.dismissButton}>
        <Ionicons name="close" size={16} color={theme.textSecondary} />
      </Pressable>
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
    marginHorizontal: Spacing.four,
    marginTop: Spacing.two,
    marginBottom: Spacing.one,
    padding: Spacing.three,
  },
  body: {
    flex: 1,
    gap: 2,
  },
  dismissButton: {
    padding: Spacing.one,
  },
});
