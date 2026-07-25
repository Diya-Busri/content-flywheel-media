import type { ActionPlanStatus, GoalStage } from '@feedforward/shared';
import { Pressable, StyleSheet, View } from 'react-native';

import { PrimaryButton } from '@/components/form/primary-button';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type ActionPlanItemView = {
  id: string;
  position: number;
  step_slug: string | null;
  title: string;
  description: string | null;
  is_complete: boolean;
  completed_at: string | null;
};

type ActionPlanMetaView = {
  plan_id: string;
  status: ActionPlanStatus;
  generated_for_stage: GoalStage;
  template_version: number;
  generated_at: string;
};

/**
 * Task 6.3 — purely presentational (props only, no fetch/mutate state of
 * its own), matching CurrentDirectionCard's (Task 5.2) established
 * caller-owns-state shape. Rendered by goal-details.tsx, backed by
 * useActionPlan().
 *
 * Render states, in priority order: loading skeleton (first fetch only,
 * mirrors CurrentDirectionSkeleton's "never a blank flash" reasoning) →
 * inline error-plus-retry (never blocks the rest of goal-details.tsx) →
 * empty (no plan yet, show only a Generate button) → populated (stale
 * banner + progress summary + checklist + Regenerate).
 */
export function ActionPlanSection({
  plan,
  items,
  isLoading,
  isGenerating,
  error,
  isStale,
  onGenerate,
  onRetry,
  onToggleItem,
}: {
  plan: ActionPlanMetaView | null;
  items: ActionPlanItemView[];
  isLoading: boolean;
  isGenerating: boolean;
  error: string | null;
  isStale: boolean;
  onGenerate: () => void;
  onRetry: () => void;
  onToggleItem: (itemId: string) => void;
}) {
  const theme = useTheme();

  if (isLoading && !plan) {
    return <ActionPlanSkeleton />;
  }

  if (error) {
    return (
      <View style={[styles.card, { borderColor: theme.border }]}>
        <ThemedText type="small" themeColor="textSecondary">
          Couldn&apos;t load your action plan.
        </ThemedText>
        <Pressable onPress={onRetry} accessibilityRole="button" style={styles.retryButton}>
          <ThemedText type="smallBold" style={{ color: theme.accent }}>
            Retry
          </ThemedText>
        </Pressable>
      </View>
    );
  }

  if (!plan) {
    return (
      <View style={[styles.card, { borderColor: theme.border }]}>
        <ThemedText type="small" themeColor="textSecondary" style={styles.emptyText}>
          Get a personalised checklist of next steps for this stage.
        </ThemedText>
        <PrimaryButton label="Generate plan" onPress={onGenerate} isLoading={isGenerating} disabled={isGenerating} />
      </View>
    );
  }

  const completedCount = items.filter((item) => item.is_complete).length;

  return (
    <View>
      {isStale ? (
        <View style={[styles.staleBanner, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
          <ThemedText type="small" themeColor="textSecondary" style={styles.staleText}>
            This plan is for an earlier stage or template. Regenerate to get an up-to-date checklist.
          </ThemedText>
          <PrimaryButton
            label="Regenerate"
            variant="secondary"
            onPress={onGenerate}
            isLoading={isGenerating}
            disabled={isGenerating}
          />
        </View>
      ) : null}

      <ThemedText type="small" themeColor="textSecondary" style={styles.progress}>
        {completedCount} of {items.length} complete
      </ThemedText>

      {items.map((item) => (
        <Pressable
          key={item.id}
          onPress={() => onToggleItem(item.id)}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: item.is_complete }}
          style={[styles.itemRow, { borderColor: theme.border }]}>
          <View
            style={[
              styles.checkbox,
              {
                borderColor: item.is_complete ? theme.accent : theme.border,
                backgroundColor: item.is_complete ? theme.accent : 'transparent',
              },
            ]}>
            {item.is_complete ? (
              <ThemedText type="smallBold" style={{ color: theme.accentForeground }}>
                ✓
              </ThemedText>
            ) : null}
          </View>
          <View style={styles.itemBody}>
            <ThemedText
              type="default"
              style={item.is_complete ? styles.itemTitleComplete : undefined}
              themeColor={item.is_complete ? 'textSecondary' : undefined}>
              {item.title}
            </ThemedText>
            {item.description ? (
              <ThemedText type="small" themeColor="textSecondary">
                {item.description}
              </ThemedText>
            ) : null}
          </View>
        </Pressable>
      ))}

      {!isStale ? (
        <Pressable onPress={onGenerate} accessibilityRole="button" style={styles.regenerateRow} disabled={isGenerating}>
          <ThemedText type="smallBold" themeColor="textSecondary">
            {isGenerating ? 'Regenerating…' : 'Regenerate plan'}
          </ThemedText>
        </Pressable>
      ) : null}
    </View>
  );
}

function ActionPlanSkeleton() {
  const theme = useTheme();
  const base = theme.backgroundElement;

  return (
    <View style={[styles.card, { borderColor: theme.border }]}>
      <View style={[styles.bar, { backgroundColor: base, width: '60%' }]} />
      <View style={[styles.bar, styles.barSpaced, { backgroundColor: base, width: '80%' }]} />
      <View style={[styles.bar, styles.barSpaced, { backgroundColor: base, width: '70%' }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 12,
    padding: Spacing.three,
    marginBottom: Spacing.two,
    gap: Spacing.two,
  },
  emptyText: {
    marginBottom: Spacing.one,
  },
  retryButton: {
    marginTop: Spacing.one,
  },
  staleBanner: {
    borderWidth: 1,
    borderRadius: 12,
    padding: Spacing.three,
    marginBottom: Spacing.three,
    gap: Spacing.two,
  },
  staleText: {
    marginBottom: Spacing.one,
  },
  progress: {
    marginBottom: Spacing.two,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
    borderWidth: 1,
    borderRadius: 12,
    padding: Spacing.three,
    marginBottom: Spacing.two,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  itemBody: {
    flex: 1,
    gap: 2,
  },
  itemTitleComplete: {
    textDecorationLine: 'line-through',
  },
  regenerateRow: {
    alignItems: 'center',
    padding: Spacing.two,
  },
  bar: {
    height: 14,
    borderRadius: 6,
  },
  barSpaced: {
    marginTop: Spacing.two,
  },
});
