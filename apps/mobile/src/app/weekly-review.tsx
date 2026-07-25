import { Ionicons } from '@expo/vector-icons';
import { isFeatureEnabled } from '@feedforward/shared';
import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/form/primary-button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAppEvents } from '@/lib/use-app-events';
import { useWeeklyReview } from '@/lib/use-weekly-review';

const WEEKLY_REVIEW_ENABLED = isFeatureEnabled('weekly_review_v1');

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString();
}

/**
 * Task 12.5 — renders exactly the get_weekly_review() contract (Task
 * 12.3/12.4); no client-side computation of its own. Deliberately not
 * linked from anywhere yet — long-term navigation placement is an
 * explicitly separate, still-undecided question from the RPC contract
 * itself (Phase 12's own architecture review), so this route exists and
 * is fully functional but has no entry point wired into account-settings
 * or Home in this task.
 */
export default function WeeklyReviewScreen() {
  const theme = useTheme();
  const { review, isLoading, error, refresh } = useWeeklyReview();
  const { recordEvent } = useAppEvents();
  const hasRecordedView = useRef(false);

  useEffect(() => {
    if (!WEEKLY_REVIEW_ENABLED) {
      router.replace('/(tabs)');
    }
  }, []);

  useEffect(() => {
    if (WEEKLY_REVIEW_ENABLED && !hasRecordedView.current) {
      hasRecordedView.current = true;
      recordEvent('weekly_review_viewed');
    }
  }, [recordEvent]);

  if (!WEEKLY_REVIEW_ENABLED) {
    return null;
  }

  const sections = review?.review;
  const completedItems = sections?.completed_items ?? [];
  const outstandingItems = sections?.outstanding_items ?? [];
  const suggestedNextAction = sections?.suggested_next_action ?? null;
  const respondedCount = sections?.poll_participation?.responded_count ?? 0;
  const communitiesJoinedCount = sections?.community_participation?.communities_joined_count ?? 0;
  const progressUpdatesCount = sections?.progress_summary?.progress_updates_count ?? 0;
  const pollSummaryText = `${respondedCount} response${respondedCount === 1 ? '' : 's'}`;
  const communitySummaryText = `${communitiesJoinedCount} communit${communitiesJoinedCount === 1 ? 'y' : 'ies'} joined`;
  const progressSummaryText = `${progressUpdatesCount} progress update${progressUpdatesCount === 1 ? '' : 's'}`;

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['bottom', 'left', 'right']}>
        {isLoading ? (
          <View style={styles.center}>
            <ActivityIndicator />
          </View>
        ) : error ? (
          <View style={styles.center}>
            <Ionicons name="alert-circle-outline" size={32} color={theme.textSecondary} />
            <ThemedText type="default" themeColor="textSecondary" style={styles.centerText}>
              {error}
            </ThemedText>
            <PrimaryButton label="Try again" variant="secondary" onPress={refresh} />
          </View>
        ) : (
          <ScrollView contentContainerStyle={styles.content}>
            {review ? (
              <ThemedText type="small" themeColor="textSecondary">
                {formatDate(review.period_start)} – {formatDate(review.period_end)}
              </ThemedText>
            ) : null}

            <View style={styles.section}>
              <ThemedText type="small" themeColor="textSecondary" style={styles.sectionLabel}>
                Suggested next action
              </ThemedText>
              {suggestedNextAction ? (
                <View style={[styles.card, { borderColor: theme.border }]}>
                  <ThemedText type="default">{suggestedNextAction.title}</ThemedText>
                  {suggestedNextAction.description ? (
                    <ThemedText type="small" themeColor="textSecondary">
                      {suggestedNextAction.description}
                    </ThemedText>
                  ) : null}
                </View>
              ) : (
                <ThemedText type="small" themeColor="textSecondary">
                  Nothing outstanding right now.
                </ThemedText>
              )}
            </View>

            <View style={styles.section}>
              <ThemedText type="small" themeColor="textSecondary" style={styles.sectionLabel}>
                Completed this week
              </ThemedText>
              {completedItems.length === 0 ? (
                <ThemedText type="small" themeColor="textSecondary">
                  Nothing completed yet this week.
                </ThemedText>
              ) : (
                completedItems.map((item) => (
                  <View key={item.id} style={[styles.row, { borderColor: theme.border }]}>
                    <Ionicons name="checkmark-circle" size={16} color={theme.accent} />
                    <ThemedText type="default" style={styles.rowText}>
                      {item.title}
                    </ThemedText>
                  </View>
                ))
              )}
            </View>

            <View style={styles.section}>
              <ThemedText type="small" themeColor="textSecondary" style={styles.sectionLabel}>
                Outstanding
              </ThemedText>
              {outstandingItems.length === 0 ? (
                <ThemedText type="small" themeColor="textSecondary">
                  Nothing outstanding.
                </ThemedText>
              ) : (
                outstandingItems.map((item) => (
                  <View key={item.id} style={[styles.row, { borderColor: theme.border }]}>
                    <Ionicons name="ellipse-outline" size={16} color={theme.textSecondary} />
                    <ThemedText type="default" style={styles.rowText}>
                      {item.title}
                    </ThemedText>
                  </View>
                ))
              )}
            </View>

            <View style={styles.section}>
              <ThemedText type="small" themeColor="textSecondary" style={styles.sectionLabel}>
                Poll participation
              </ThemedText>
              <ThemedText type="default">{pollSummaryText}</ThemedText>
            </View>

            <View style={styles.section}>
              <ThemedText type="small" themeColor="textSecondary" style={styles.sectionLabel}>
                Community participation
              </ThemedText>
              <ThemedText type="default">{communitySummaryText}</ThemedText>
            </View>

            <View style={styles.section}>
              <ThemedText type="small" themeColor="textSecondary" style={styles.sectionLabel}>
                Progress
              </ThemedText>
              <ThemedText type="default">{progressSummaryText}</ThemedText>
            </View>
          </ScrollView>
        )}
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
    gap: Spacing.two,
  },
  centerText: {
    textAlign: 'center',
  },
  content: {
    padding: Spacing.four,
    gap: Spacing.four,
  },
  section: {
    gap: Spacing.two,
  },
  sectionLabel: {
    textTransform: 'uppercase',
  },
  card: {
    borderWidth: 1,
    borderRadius: 12,
    padding: Spacing.three,
    gap: 2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowText: {
    flex: 1,
  },
});
