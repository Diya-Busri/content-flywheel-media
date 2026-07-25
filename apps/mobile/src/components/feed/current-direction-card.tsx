import { getGoalType } from '@feedforward/shared';
import type { CurrentDirection } from '@feedforward/shared';
import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

function goalLabel(goal: { goal_type_slug: string | null; custom_label: string | null }): string {
  if (goal.custom_label) return goal.custom_label;
  if (goal.goal_type_slug) return getGoalType(goal.goal_type_slug)?.label ?? goal.goal_type_slug;
  return 'Your goal';
}

/**
 * Task 5.2 — a compact, read-only "current direction" card above the Home
 * feed, backed by feed-screen.tsx's useCurrentDirection(). Purely
 * presentational: no RPC call, no internal fetch state, only
 * data/isLoading/error/onRetry/onPress props — the caller owns all of
 * that, matching this app's established "sole write/fetch path, caller
 * owns state" shape for every other extracted piece this session.
 *
 * Three render states, no others: a skeleton while the first fetch is in
 * flight (never a blank flash — avoids a layout shift at the top of
 * Home), an inline failure-plus-retry card on error (same slot, never
 * touching the rest of Home), or the real card. A successfully loaded
 * response with no focus goal renders nothing at all — this is the
 * explicitly approved behavior: no second "set a goal" prompt competing
 * with GoalOnboardingBanner's existing one.
 */
export function CurrentDirectionCard({
  data,
  isLoading,
  error,
  onRetry,
  onPress,
}: {
  data: CurrentDirection | null;
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  onPress: () => void;
}) {
  const theme = useTheme();

  if (isLoading && !data) {
    return <CurrentDirectionSkeleton />;
  }

  if (error) {
    return (
      <View style={[styles.card, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
        <View style={styles.body}>
          <ThemedText type="small" themeColor="textSecondary">
            Couldn&apos;t load your current direction.
          </ThemedText>
        </View>
        <Pressable onPress={onRetry} accessibilityRole="button" style={styles.retryButton}>
          <ThemedText type="smallBold" style={{ color: theme.accent }}>
            Retry
          </ThemedText>
        </Pressable>
      </View>
    );
  }

  if (!data?.focus_goal) {
    return null;
  }

  const { focus_goal: focusGoal, open_obstacles: openObstacles } = data;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={[styles.card, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
      <View style={styles.body}>
        <ThemedText type="smallBold">{goalLabel(focusGoal)}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {focusGoal.current_stage}
          {openObstacles.length > 0
            ? ` · ${openObstacles.length} ${openObstacles.length === 1 ? 'thing' : 'things'} in your way`
            : ''}
        </ThemedText>
      </View>
    </Pressable>
  );
}

function CurrentDirectionSkeleton() {
  const theme = useTheme();
  const pulse = useSharedValue(0);

  useEffect(() => {
    pulse.value = withRepeat(withTiming(1, { duration: 900, easing: Easing.inOut(Easing.ease) }), -1, true);
  }, [pulse]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: 0.5 + pulse.value * 0.3,
  }));

  const base = theme.backgroundElement;

  return (
    <View style={[styles.card, { borderColor: theme.border }]}>
      <View style={styles.body}>
        <Animated.View style={[styles.bar, { backgroundColor: base, width: '50%' }, animatedStyle]} />
        <Animated.View style={[styles.bar, styles.barSpaced, { backgroundColor: base, width: '35%' }, animatedStyle]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    marginHorizontal: Spacing.four,
    marginTop: Spacing.two,
    marginBottom: Spacing.one,
    padding: Spacing.three,
    borderRadius: 12,
    borderWidth: 1,
  },
  body: {
    flex: 1,
    gap: 2,
  },
  retryButton: {
    padding: Spacing.one,
  },
  bar: {
    height: 12,
    borderRadius: 6,
  },
  barSpaced: {
    marginTop: Spacing.one,
  },
});
