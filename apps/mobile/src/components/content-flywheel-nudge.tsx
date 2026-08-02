import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';

import { Surface } from '@/components/surface';
import { ThemedText } from '@/components/themed-text';
import { ScreenInset, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { openContentFlywheel } from '@/lib/content-flywheel';

/**
 * A subtle, relevance-gated suggestion shown only when the user's focus goal
 * is one Content Flywheel helps with (see isContentFlywheelGoal) — framed as a
 * helpful resource, not an ad, to stay true to the calm, non-salesy feel.
 * Tapping opens Content Flywheel's site. Pass `onDismiss` for the standing
 * Home placement (a small × ); omit it where the nudge is inherently transient
 * (e.g. the goal-detail screen). `inset` adds the shared screen-edge margin
 * for surfaces that aren't already inset by their parent.
 */
export function ContentFlywheelNudge({
  onDismiss,
  inset = false,
}: {
  onDismiss?: () => void;
  inset?: boolean;
}) {
  const theme = useTheme();

  return (
    <Surface style={[styles.card, inset && styles.inset]}>
      <Pressable
        style={styles.main}
        onPress={openContentFlywheel}
        accessibilityRole="button"
        accessibilityLabel="See how Content Flywheel can help you launch">
        <View style={[styles.iconCircle, { backgroundColor: theme.backgroundElement }]}>
          <Ionicons name="rocket-outline" size={16} color={theme.accent} />
        </View>
        <ThemedText type="small" style={styles.text}>
          Content Flywheel can help you launch — see how
        </ThemedText>
        <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />
      </Pressable>
      {onDismiss ? (
        <Pressable onPress={onDismiss} hitSlop={8} accessibilityRole="button" accessibilityLabel="Dismiss">
          <Ionicons name="close" size={16} color={theme.textSecondary} />
        </Pressable>
      ) : null}
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
  },
  inset: {
    marginHorizontal: ScreenInset,
    marginBottom: Spacing.two,
  },
  main: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  iconCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    flex: 1,
  },
});
