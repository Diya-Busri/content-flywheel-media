import { Ionicons } from '@expo/vector-icons';
import { GOAL_STAGES, nextGoalStage, type GoalStage } from '@feedforward/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ChipSelect, type ChipOption } from '@/components/form/chip-select';
import { OfflineNotice } from '@/components/form/offline-notice';
import { PrimaryButton } from '@/components/form/primary-button';
import { PublishSuccessNotice } from '@/components/form/publish-success-notice';
import { TextField } from '@/components/form/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useConfirmDiscard } from '@/hooks/use-confirm-discard';
import { useNetworkStatus } from '@/hooks/use-network-status';
import { usePublishSuccess } from '@/hooks/use-publish-success';
import { useTheme } from '@/hooks/use-theme';
import { useFeed } from '@/lib/feed-context';
import { useGoals } from '@/lib/goal-context';
import { resolveGoalLabel, useCreateProgressUpdate } from '@/lib/use-create-progress-update';

const NO_GOAL_SLUG = '__none__';
const MAX_BODY_LENGTH = 2200;

/**
 * Reached via the Create Hub (create/index.tsx) rather than being the
 * Create tab's own root — see create/_layout.tsx for why this gets a
 * native header (title + back button) instead of a custom in-content one,
 * matching every other pushed detail screen in this app.
 *
 * Media attachment is not wired up in this first pass — see
 * use-create-progress-update.ts's comment. The backend already accepts
 * it, so adding a picker later is additive here, not a rework.
 */
export default function CreateProgressUpdateScreen() {
  const theme = useTheme();
  const { goals, focusGoal } = useGoals();
  const { createProgressUpdate } = useCreateProgressUpdate();
  const { refresh } = useFeed();
  // Set when opened from a challenge's "Log today" — the update is tagged as a
  // log entry for that challenge (see create_progress_update's p_challenge_id).
  const { challengeId } = useLocalSearchParams<{ challengeId?: string }>();

  const [selectedGoalSlug, setSelectedGoalSlug] = useState<string>(focusGoal?.id ?? NO_GOAL_SLUG);
  const [body, setBody] = useState('');
  const [isMarkingStageChange, setIsMarkingStageChange] = useState(false);
  const [stageTo, setStageTo] = useState<GoalStage | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeGoals = useMemo(() => goals.filter((goal) => goal.status === 'active'), [goals]);
  const goalOptions: ChipOption[] = useMemo(
    () => [
      { slug: NO_GOAL_SLUG, label: 'No specific goal' },
      ...activeGoals.map((goal) => ({ slug: goal.id, label: resolveGoalLabel(goal) ?? 'Untitled goal' })),
    ],
    [activeGoals]
  );

  const selectedGoal = useMemo(
    () => activeGoals.find((goal) => goal.id === selectedGoalSlug) ?? null,
    [activeGoals, selectedGoalSlug]
  );

  const { isOnline } = useNetworkStatus();
  const { isShowingSuccess, showSuccess } = usePublishSuccess();
  useConfirmDiscard(body.trim().length > 0);

  function handleSelectGoal(slug: string) {
    setSelectedGoalSlug(slug);
    setIsMarkingStageChange(false);
    setStageTo(null);
  }

  function handleToggleStageChange(next: boolean) {
    setIsMarkingStageChange(next);
    setStageTo(next && selectedGoal ? nextGoalStage(selectedGoal.current_stage) : null);
  }

  async function handlePost() {
    if (body.trim().length === 0 || isSubmitting) return;
    if (!isOnline) {
      setError("You're offline. Connect to the internet to publish.");
      return;
    }
    setIsSubmitting(true);
    setError(null);
    const result = await createProgressUpdate({
      body,
      goal: selectedGoal,
      stageTo: isMarkingStageChange ? stageTo : null,
      challengeId: challengeId ?? null,
    });
    if (!result.ok) {
      setIsSubmitting(false);
      setError(result.error);
      return;
    }
    setBody('');
    setIsMarkingStageChange(false);
    setStageTo(null);
    // F3: brief in-screen confirmation before navigating away — see
    // usePublishSuccess's own comment.
    await showSuccess();
    // Targeted refresh, not a blanket refetch-on-focus: the tab navigator
    // keeps Home mounted while Create is active, so nothing else would
    // ever notice this new item exists. Awaited before navigating so Home
    // already has the fresh page by the time it's shown — no flash of
    // stale content, no extra fetch racing a subsequent one.
    await refresh();
    setIsSubmitting(false);
    router.replace('/(tabs)');
  }

  if (isShowingSuccess) {
    return (
      <ThemedView style={styles.flex}>
        <SafeAreaView style={styles.flex} edges={['bottom', 'left', 'right']}>
          <PublishSuccessNotice message="Posted!" />
        </SafeAreaView>
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['bottom', 'left', 'right']}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <ThemedText type="default" themeColor="textSecondary" style={styles.subtitle}>
            What did you do? Ranked by relevance to the people who&apos;ll find it useful, not by how many people
            react to it.
          </ThemedText>

          <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionLabel}>
            Goal
          </ThemedText>
          <ChipSelect options={goalOptions} value={selectedGoalSlug} onChange={handleSelectGoal} />

          <TextField
            label="What's the update?"
            value={body}
            onChangeText={setBody}
            placeholder="Shipped the first version of..."
            multiline
            numberOfLines={4}
            maxLength={MAX_BODY_LENGTH}
            error={body.length >= MAX_BODY_LENGTH ? `You've reached the ${MAX_BODY_LENGTH.toLocaleString()} character limit.` : undefined}
          />
          <ThemedText
            type="small"
            themeColor="textSecondary"
            style={[styles.charCount, body.length >= MAX_BODY_LENGTH ? { color: theme.error } : null]}>
            {body.length} / {MAX_BODY_LENGTH}
          </ThemedText>

          {selectedGoal ? (
            <View style={styles.stageToggleRow}>
              <ThemedText type="default">Mark a stage change</ThemedText>
              <Switch
                value={isMarkingStageChange}
                onValueChange={handleToggleStageChange}
                accessibilityRole="switch"
                accessibilityState={{ checked: isMarkingStageChange }}
              />
            </View>
          ) : null}

          {isMarkingStageChange && selectedGoal ? (
            <>
              <ThemedText type="small" themeColor="textSecondary" style={styles.sectionLabel}>
                {selectedGoal.current_stage} →
              </ThemedText>
              <ChipSelect
                options={GOAL_STAGES.filter((stage) => stage !== selectedGoal.current_stage).map((stage) => ({
                  slug: stage,
                  label: stage,
                }))}
                value={stageTo}
                onChange={(slug) => setStageTo(slug as GoalStage)}
              />
            </>
          ) : null}

          {error ? (
            <ThemedText type="small" style={[styles.errorText, { color: theme.error }]}>
              {error}
            </ThemedText>
          ) : null}

          <View style={styles.audienceRow}>
            <Ionicons name="people-outline" size={16} color={theme.textSecondary} />
            <ThemedText type="small" themeColor="textSecondary">
              {challengeId ? 'Shared with the challenge, plus your followers' : 'Visible to your followers only'}
            </ThemedText>
          </View>

          {!isOnline ? <OfflineNotice /> : null}

          <PrimaryButton
            label="Post"
            loadingLabel="Posting"
            onPress={handlePost}
            isLoading={isSubmitting}
            disabled={body.trim().length === 0 || !isOnline}
          />
        </ScrollView>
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
  sectionLabel: {
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: Spacing.two,
    marginBottom: Spacing.two,
  },
  stageToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.three,
  },
  errorText: {
    marginBottom: Spacing.two,
  },
  charCount: {
    textAlign: 'right',
    marginTop: -Spacing.two,
    marginBottom: Spacing.two,
  },
  audienceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    marginBottom: Spacing.three,
  },
});
