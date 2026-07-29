import { Ionicons } from '@expo/vector-icons';
import { getGoalType, GOAL_STAGES } from '@feedforward/shared';
import type { CurrentDirection, GoalStage } from '@feedforward/shared';
import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { FadeInView } from '@/components/fade-in-view';
import { Surface } from '@/components/surface';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useWeeklyReview } from '@/lib/use-weekly-review';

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
  onAddProgress,
}: {
  data: CurrentDirection | null;
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  onPress: () => void;
  onAddProgress?: () => void;
}) {
  const theme = useTheme();
  // Momentum "N this week" via get_weekly_review — the working source (the
  // Profile momentum element uses the same). Self-gated: the card only
  // mounts when a focus goal exists (see the null return below), so this
  // fetch only runs on Home when there's a goal. Swap to a lean per-week
  // source once get_progress_activity's migration is applied.
  const { review } = useWeeklyReview();
  const thisWeekCount = review ? review.review.progress_summary.progress_updates_count : null;

  if (isLoading && !data) {
    return <CurrentDirectionSkeleton />;
  }

  if (error) {
    return (
      <Surface style={styles.card}>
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
      </Surface>
    );
  }

  if (!data?.focus_goal) {
    return null;
  }

  const { focus_goal: focusGoal, open_obstacles: openObstacles } = data;

  // Standard content/status Surface tier (not elevated): this reflects the
  // user's current state rather than prompting an action, so it reads as a
  // calm peer to the feed cards. Tappable for drill-in, but navigation alone
  // doesn't warrant the elevated (action-prompt) tier.
  return (
    <FadeInView>
      <Surface onPress={onPress} accessibilityLabel={goalLabel(focusGoal)} style={styles.card}>
      <View style={styles.topRow}>
        <ThemedText type="smallBold" style={styles.goalLabel}>
          {goalLabel(focusGoal)}
        </ThemedText>
        {thisWeekCount != null ? (
          <ThemedText type="small" themeColor="textSecondary">
            {thisWeekCount} this week
          </ThemedText>
        ) : null}
      </View>
      <StageTrack current={focusGoal.current_stage} />
      <ThemedText type="small" themeColor="textSecondary">
        {focusGoal.current_stage}
        {openObstacles.length > 0
          ? ` · ${openObstacles.length} ${openObstacles.length === 1 ? 'thing' : 'things'} in your way`
          : ''}
      </ThemedText>
      {onAddProgress ? (
        <Pressable
          onPress={onAddProgress}
          accessibilityRole="button"
          accessibilityLabel="Add today's progress"
          hitSlop={6}
          style={({ pressed }) => [styles.cta, pressed && styles.ctaPressed]}>
          <Ionicons name="add" size={16} color={theme.accent} />
          <ThemedText type="smallBold" style={{ color: theme.accent }}>
            Add today&apos;s progress
          </ThemedText>
        </Pressable>
      ) : null}
      </Surface>
    </FadeInView>
  );
}

/**
 * The five-stage journey track (exploring → growing) — the distinctive
 * "where am I on the path" signal. Stages up to and including the current
 * one read as reached (accent); the current node is enlarged with a ring;
 * later stages stay faint. Purely presentational, driven by the goal's
 * current_stage against the canonical GOAL_STAGES order.
 */
function StageTrack({ current }: { current: GoalStage }) {
  const theme = useTheme();
  const currentIndex = GOAL_STAGES.indexOf(current);

  return (
    <View style={styles.track}>
      {GOAL_STAGES.map((stage, i) => {
        const reached = i <= currentIndex;
        const isCurrent = i === currentIndex;
        return (
          <View key={stage} style={i > 0 ? styles.trackSegment : undefined}>
            {i > 0 ? (
              <View style={[styles.connector, { backgroundColor: reached ? theme.accent : theme.border }]} />
            ) : null}
            <View
              style={[
                styles.node,
                { backgroundColor: reached ? theme.accent : theme.border },
                isCurrent && styles.nodeCurrent,
                isCurrent && { borderColor: theme.backgroundSelected },
              ]}
            />
          </View>
        );
      })}
    </View>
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

  // Shimmer bars sit on the filled Surface, so they use the lighter tier to
  // stay visible against the card's own backgroundElement fill.
  const base = theme.backgroundSelected;

  return (
    <Surface style={styles.card}>
      <View style={styles.body}>
        <Animated.View style={[styles.bar, { backgroundColor: base, width: '50%' }, animatedStyle]} />
        <Animated.View style={[styles.bar, styles.barSpaced, { backgroundColor: base, width: '35%' }, animatedStyle]} />
      </View>
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: Spacing.four,
    marginTop: Spacing.two,
    marginBottom: Spacing.one,
    padding: Spacing.three,
    gap: Spacing.one,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  goalLabel: {
    flex: 1,
  },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    marginTop: 2,
  },
  ctaPressed: {
    opacity: 0.5,
  },
  body: {
    flex: 1,
    gap: 2,
  },
  track: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 2,
  },
  trackSegment: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  connector: {
    flex: 1,
    height: 2,
    borderRadius: 1,
  },
  node: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  nodeCurrent: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 3,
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
