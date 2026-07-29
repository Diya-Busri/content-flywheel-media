import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useProgressActivity } from '@/lib/use-progress-activity';
import { useWeeklyReview } from '@/lib/use-weekly-review';

/**
 * A self-facing momentum signal for the owner's own Profile — "how much
 * have I moved". Reuses get_weekly_review for the headline "this week"
 * count and get_progress_activity for the multi-week trajectory strip
 * below it, rather than any client-side aggregation, and doubles as the
 * entry point into the full Weekly Review screen (which deliberately had
 * none — see the weekly_review_v1 flag comment). Only ever rendered on
 * (tabs)/profile.tsx (the caller gates it behind weekly_review_v1, so the
 * RPCs only run when that feature — and this element's tap destination —
 * is enabled), never on another account's profile: momentum is shown to
 * you, about you, not a public number.
 *
 * Secondary profile chrome, the same posture as FollowCounts: while
 * loading or on a failed/absent review it renders nothing rather than an
 * alarming state, and the strip is additive — absent until
 * get_progress_activity returns, so the "this week" line always stands on
 * its own. Deliberately never punitive — a zero week reads as a gentle
 * "not yet", never a broken streak.
 */
export function MomentumSummary() {
  const theme = useTheme();
  const { review, isLoading } = useWeeklyReview();
  const { activity } = useProgressActivity();

  if (isLoading || !review) return null;

  const count = review.review.progress_summary.progress_updates_count;
  const label =
    count > 0
      ? `${count} progress update${count === 1 ? '' : 's'} this week`
      : 'No progress updates yet this week';

  return (
    <Pressable
      onPress={() => router.push('/weekly-review')}
      accessibilityRole="button"
      accessibilityLabel={`${label}. View your weekly review.`}
      style={styles.container}>
      <View style={styles.line}>
        <Ionicons name="trending-up" size={16} color={theme.accent} />
        {count > 0 ? (
          <ThemedText type="small" themeColor="textSecondary">
            <ThemedText type="smallBold" themeColor="text">
              {count}
            </ThemedText>{' '}
            progress update{count === 1 ? '' : 's'} this week
          </ThemedText>
        ) : (
          <ThemedText type="small" themeColor="textSecondary">
            No progress updates yet this week
          </ThemedText>
        )}
        <Ionicons name="chevron-forward" size={14} color={theme.textSecondary} />
      </View>

      {/* Multi-week trajectory (Option B) — oldest week left, this week
          right. A filled dot = at least one update that week; a faint dot =
          a quiet week (never red, never a "missed" state). Same dot visual
          language as the carousel indicator. Additive: absent until
          get_progress_activity returns. */}
      {activity.length > 0 ? (
        <View style={styles.strip}>
          {activity.map((week) => (
            <View
              key={week.bucket_start}
              testID="momentum-week"
              style={[
                styles.dot,
                { backgroundColor: week.update_count > 0 ? theme.accent : theme.border },
              ]}
            />
          ))}
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: Spacing.two,
    alignItems: 'center',
    gap: Spacing.one,
  },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  strip: {
    flexDirection: 'row',
    gap: 4,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
});
