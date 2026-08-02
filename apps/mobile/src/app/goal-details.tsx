import {
  BUDGET_RANGES,
  GOAL_STAGES,
  GOAL_TYPES,
  INTENT_TYPES,
  OBSTACLE_TAGS,
  getGoalType,
  isFeatureEnabled,
  type GoalCategory,
  type GoalStage,
  type MemoryCategory,
} from '@feedforward/shared';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ChipSelect } from '@/components/form/chip-select';
import { PrimaryButton } from '@/components/form/primary-button';
import { TextField } from '@/components/form/text-field';
import { ContentFlywheelNudge } from '@/components/content-flywheel-nudge';
import { ActionPlanSection } from '@/components/goals/action-plan-section';
import { isContentFlywheelGoal } from '@/lib/content-flywheel';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useActionPlan } from '@/lib/use-action-plan';
import { useGoals } from '@/lib/goal-context';

const GOAL_OPTIONS = GOAL_TYPES.map((goalType) => ({ slug: goalType.slug, label: goalType.label }));
const OBSTACLE_OPTIONS = OBSTACLE_TAGS.map((tag) => ({ slug: tag.slug, label: tag.label }));
const INTENT_OPTIONS = INTENT_TYPES.map((intent) => ({ slug: intent.slug, label: intent.label }));
const BUDGET_OPTIONS = BUDGET_RANGES.map((range) => ({ slug: range.slug, label: range.label }));

const MEMORY_LABELS: Record<MemoryCategory, string> = {
  skill: 'Skills',
  interest: 'Interests',
  experience: 'Experience',
  offering: 'Products or services you offer',
  audience: 'Audience',
  budget_range: 'Budget',
  availability: 'Availability',
  location_preference: 'Location preference',
  collaboration_preference: 'Collaboration preference',
  other: 'Other',
};

// Progressive disclosure: only show memory fields relevant to the focus
// goal's category, instead of every field for every user.
const RELEVANT_MEMORY_CATEGORIES: Record<GoalCategory, MemoryCategory[]> = {
  hobby: ['interest', 'skill'],
  content: ['skill', 'interest', 'audience', 'availability'],
  freelance: ['skill', 'interest', 'offering', 'availability', 'budget_range', 'collaboration_preference'],
  business: [
    'skill',
    'interest',
    'offering',
    'audience',
    'budget_range',
    'availability',
    'collaboration_preference',
    'location_preference',
  ],
  career: ['skill', 'interest', 'experience', 'availability', 'location_preference'],
  skill: ['skill', 'interest', 'availability'],
  wellbeing: ['interest', 'availability'],
  relationship: ['skill', 'interest', 'collaboration_preference'],
};

const SCALAR_CATEGORY_OPTIONS: Partial<Record<MemoryCategory, { slug: string; label: string }[]>> = {
  budget_range: BUDGET_OPTIONS,
};

function goalLabel(goal: { goal_type_slug: string | null; custom_label: string | null }): string {
  if (goal.custom_label) return goal.custom_label;
  if (goal.goal_type_slug) return getGoalType(goal.goal_type_slug)?.label ?? goal.goal_type_slug;
  return 'Untitled goal';
}

export default function GoalDetailsScreen() {
  const theme = useTheme();
  const {
    goals,
    focusGoal,
    obstacles,
    currentIntent,
    memory,
    createGoal,
    updateGoalStatus,
    updateGoalStage,
    setFocusGoal,
    addObstacle,
    resolveObstacle,
    setCurrentIntent,
    upsertMemoryEntry,
    deleteMemoryEntry,
  } = useGoals();

  const showActionPlan = isFeatureEnabled('action_plans_v1');
  const {
    plan: actionPlan,
    items: actionPlanItems,
    isLoading: isActionPlanLoading,
    isGenerating: isActionPlanGenerating,
    error: actionPlanError,
    isStale: isActionPlanStale,
    refresh: refreshActionPlan,
    generate: generateActionPlan,
    toggleCompletion: toggleActionPlanItem,
  } = useActionPlan(focusGoal?.id ?? null, focusGoal?.current_stage ?? null, showActionPlan);

  const [expandedGoalId, setExpandedGoalId] = useState<string | null>(null);
  const [isAddingGoal, setIsAddingGoal] = useState(false);
  const [newGoalSlug, setNewGoalSlug] = useState<string | null>(null);
  const [newGoalLabel, setNewGoalLabel] = useState('');

  const [isAddingObstacle, setIsAddingObstacle] = useState(false);
  const [obstacleTag, setObstacleTag] = useState<string | null>(null);
  const [obstacleNote, setObstacleNote] = useState('');

  const [isEditingIntent, setIsEditingIntent] = useState(false);
  const [intentSlug, setIntentSlug] = useState<string | null>(null);
  const [intentText, setIntentText] = useState('');

  const [scalarDrafts, setScalarDrafts] = useState<Record<string, string>>({});
  const [newItemDrafts, setNewItemDrafts] = useState<Record<string, string>>({});

  const focusObstacles = useMemo(
    () => obstacles.filter((obstacle) => obstacle.user_goal_id === focusGoal?.id && obstacle.status === 'open'),
    [obstacles, focusGoal]
  );

  const relevantMemoryCategories = useMemo(() => {
    const category = focusGoal?.goal_type_slug ? getGoalType(focusGoal.goal_type_slug)?.category : null;
    return category ? RELEVANT_MEMORY_CATEGORIES[category] : RELEVANT_MEMORY_CATEGORIES.hobby;
  }, [focusGoal]);

  async function handleAddGoal() {
    if (!newGoalSlug && newGoalLabel.trim().length === 0) return;
    const result = await createGoal({ goalTypeSlug: newGoalSlug, customLabel: newGoalLabel.trim() || null });
    if (result.ok) {
      setIsAddingGoal(false);
      setNewGoalSlug(null);
      setNewGoalLabel('');
    }
  }

  async function handleAddObstacle() {
    if (!focusGoal) return;
    if (!obstacleTag && obstacleNote.trim().length === 0) return;
    const result = await addObstacle({ userGoalId: focusGoal.id, tagSlug: obstacleTag, note: obstacleNote.trim() || null });
    if (result.ok) {
      setIsAddingObstacle(false);
      setObstacleTag(null);
      setObstacleNote('');
    }
  }

  async function handleSaveIntent() {
    if (!intentSlug && intentText.trim().length === 0) return;
    const result = await setCurrentIntent({
      userGoalId: focusGoal?.id ?? null,
      intentSlug,
      customText: intentText.trim() || null,
    });
    if (result.ok) {
      setIsEditingIntent(false);
      setIntentSlug(null);
      setIntentText('');
    }
  }

  async function handleSaveScalar(category: MemoryCategory) {
    const value = (scalarDrafts[category] ?? '').trim();
    if (!value) return;
    await upsertMemoryEntry({ category, key: category, value });
  }

  async function handleAddMemoryItem(category: MemoryCategory) {
    const value = (newItemDrafts[category] ?? '').trim();
    if (!value) return;
    const result = await upsertMemoryEntry({ category, key: value, value });
    if (result.ok) {
      setNewItemDrafts((prev) => ({ ...prev, [category]: '' }));
    }
  }

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['bottom', 'left', 'right']}>
        <ScrollView contentContainerStyle={styles.content}>
          {/* Goals ------------------------------------------------------ */}
          <ThemedText type="small" themeColor="textSecondary" style={styles.sectionLabel}>
            Your goals
          </ThemedText>

          {goals.map((goal) => {
            const isExpanded = expandedGoalId === goal.id;
            return (
              <View key={goal.id} style={[styles.card, { borderColor: theme.border }]}>
                <Pressable
                  onPress={() => setExpandedGoalId(isExpanded ? null : goal.id)}
                  accessibilityRole="button"
                  style={styles.cardHeader}>
                  <View style={styles.cardTitleGroup}>
                    <ThemedText type="default">{goalLabel(goal)}</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      {goal.is_focus ? 'Focus · ' : ''}
                      {goal.status} · {goal.current_stage}
                    </ThemedText>
                  </View>
                </Pressable>

                {isExpanded ? (
                  <View style={styles.cardBody}>
                    {!goal.is_focus && goal.status === 'active' ? (
                      <PrimaryButton
                        label="Make this my focus"
                        variant="secondary"
                        onPress={() => setFocusGoal(goal.id)}
                      />
                    ) : null}

                    <ThemedText type="small" themeColor="textSecondary" style={styles.subLabel}>
                      Stage
                    </ThemedText>
                    <ChipSelect
                      options={GOAL_STAGES.map((stage) => ({ slug: stage, label: stage }))}
                      value={goal.current_stage}
                      onChange={(slug) => updateGoalStage(goal.id, slug as GoalStage)}
                    />

                    <View style={styles.statusRow}>
                      {goal.status !== 'paused' ? (
                        <Pressable onPress={() => updateGoalStatus(goal.id, 'paused')} accessibilityRole="button">
                          <ThemedText type="small" themeColor="textSecondary">
                            Pause
                          </ThemedText>
                        </Pressable>
                      ) : (
                        <Pressable onPress={() => updateGoalStatus(goal.id, 'active')} accessibilityRole="button">
                          <ThemedText type="small" themeColor="textSecondary">
                            Resume
                          </ThemedText>
                        </Pressable>
                      )}
                      {goal.status !== 'achieved' ? (
                        <Pressable onPress={() => updateGoalStatus(goal.id, 'achieved')} accessibilityRole="button">
                          <ThemedText type="small" themeColor="textSecondary">
                            Mark achieved
                          </ThemedText>
                        </Pressable>
                      ) : null}
                      {goal.status !== 'abandoned' ? (
                        <Pressable onPress={() => updateGoalStatus(goal.id, 'abandoned')} accessibilityRole="button">
                          <ThemedText type="small" style={[styles.dangerText, { color: theme.error }]}>
                            Abandon
                          </ThemedText>
                        </Pressable>
                      ) : null}
                    </View>
                  </View>
                ) : null}
              </View>
            );
          })}

          {isAddingGoal ? (
            <View style={[styles.card, { borderColor: theme.border }]}>
              <ChipSelect
                options={GOAL_OPTIONS}
                value={newGoalSlug}
                onChange={(slug) => {
                  setNewGoalSlug(slug);
                  setNewGoalLabel('');
                }}
              />
              <TextField
                label="Or describe your own"
                value={newGoalLabel}
                onChangeText={(text) => {
                  setNewGoalLabel(text);
                  if (text.trim().length > 0) setNewGoalSlug(null);
                }}
                placeholder="Describe a goal"
              />
              <PrimaryButton label="Add goal" onPress={handleAddGoal} />
            </View>
          ) : (
            <Pressable onPress={() => setIsAddingGoal(true)} accessibilityRole="button" style={styles.addRow}>
              <ThemedText type="smallBold" themeColor="textSecondary">
                + Add another goal
              </ThemedText>
            </Pressable>
          )}

          {/* Relevance-gated resource: only when the focus goal is one
              Content Flywheel helps with (a helpful pointer at the goal, not
              an ad on every goal). */}
          {isContentFlywheelGoal(focusGoal?.goal_type_slug) ? <ContentFlywheelNudge /> : null}

          {/* Obstacles for the focus goal -------------------------------- */}
          {focusGoal ? (
            <>
              <ThemedText type="small" themeColor="textSecondary" style={styles.sectionLabel}>
                What&apos;s in the way of &ldquo;{goalLabel(focusGoal)}&rdquo;
              </ThemedText>

              {focusObstacles.map((obstacle) => (
                <View key={obstacle.id} style={[styles.row, { borderColor: theme.border }]}>
                  <ThemedText type="default" style={styles.rowLabel}>
                    {obstacle.tag_slug
                      ? (OBSTACLE_TAGS.find((tag) => tag.slug === obstacle.tag_slug)?.label ?? obstacle.tag_slug)
                      : obstacle.note}
                  </ThemedText>
                  <Pressable onPress={() => resolveObstacle(obstacle.id)} accessibilityRole="button">
                    <ThemedText type="small" themeColor="textSecondary">
                      Resolved
                    </ThemedText>
                  </Pressable>
                </View>
              ))}

              {isAddingObstacle ? (
                <View style={[styles.card, { borderColor: theme.border }]}>
                  <ChipSelect options={OBSTACLE_OPTIONS} value={obstacleTag} onChange={setObstacleTag} />
                  <TextField
                    label="Or describe it"
                    value={obstacleNote}
                    onChangeText={setObstacleNote}
                    placeholder="What's blocking you?"
                  />
                  <PrimaryButton label="Add obstacle" onPress={handleAddObstacle} />
                </View>
              ) : (
                <Pressable onPress={() => setIsAddingObstacle(true)} accessibilityRole="button" style={styles.addRow}>
                  <ThemedText type="smallBold" themeColor="textSecondary">
                    + Add an obstacle
                  </ThemedText>
                </Pressable>
              )}
            </>
          ) : null}

          {/* Action plan for the focus goal -------------------------------- */}
          {showActionPlan && focusGoal ? (
            <>
              <ThemedText type="small" themeColor="textSecondary" style={styles.sectionLabel}>
                Your action plan
              </ThemedText>
              <ActionPlanSection
                plan={actionPlan}
                items={actionPlanItems}
                isLoading={isActionPlanLoading}
                isGenerating={isActionPlanGenerating}
                error={actionPlanError}
                isStale={isActionPlanStale}
                onGenerate={generateActionPlan}
                onRetry={refreshActionPlan}
                onToggleItem={toggleActionPlanItem}
              />
            </>
          ) : null}

          {/* Current intent ------------------------------------------------ */}
          <ThemedText type="small" themeColor="textSecondary" style={styles.sectionLabel}>
            What you need right now
          </ThemedText>
          {isEditingIntent ? (
            <View style={[styles.card, { borderColor: theme.border }]}>
              <ChipSelect
                options={INTENT_OPTIONS}
                value={intentSlug}
                onChange={(slug) => {
                  setIntentSlug(slug);
                  setIntentText('');
                }}
              />
              <TextField
                label="Or describe it"
                value={intentText}
                onChangeText={(text) => {
                  setIntentText(text);
                  if (text.trim().length > 0) setIntentSlug(null);
                }}
                placeholder="What would help most right now?"
              />
              <PrimaryButton label="Save" onPress={handleSaveIntent} />
            </View>
          ) : (
            <Pressable
              onPress={() => setIsEditingIntent(true)}
              accessibilityRole="button"
              style={[styles.row, { borderColor: theme.border }]}>
              <ThemedText type="default" style={styles.rowLabel}>
                {currentIntent
                  ? (currentIntent.intent_slug
                      ? (INTENT_TYPES.find((intent) => intent.slug === currentIntent.intent_slug)?.label ??
                        currentIntent.intent_slug)
                      : currentIntent.custom_text)
                  : 'Not set — tap to add'}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                Change
              </ThemedText>
            </Pressable>
          )}

          {/* Structured memory ---------------------------------------------- */}
          <ThemedText type="small" themeColor="textSecondary" style={styles.sectionLabel}>
            About you
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary" style={styles.helper}>
            Only visible to you. Used to personalise your experience.
          </ThemedText>

          {relevantMemoryCategories.map((category) => {
            const isScalar = category === 'budget_range' || category === 'availability' || category === 'location_preference' || category === 'collaboration_preference';
            const scalarOptions = SCALAR_CATEGORY_OPTIONS[category];
            const existing = memory.filter((entry) => entry.category === category);

            if (isScalar) {
              const current = existing[0] ?? null;
              return (
                <View key={category} style={styles.memorySection}>
                  <ThemedText type="smallBold" style={styles.subLabel}>
                    {MEMORY_LABELS[category]}
                  </ThemedText>
                  {scalarOptions ? (
                    <ChipSelect
                      options={scalarOptions}
                      value={current?.value ?? null}
                      onChange={(slug) => upsertMemoryEntry({ category, key: category, value: slug })}
                    />
                  ) : (
                    <>
                      <TextField
                        label=""
                        value={scalarDrafts[category] ?? current?.value ?? ''}
                        onChangeText={(text) => setScalarDrafts((prev) => ({ ...prev, [category]: text }))}
                        placeholder={`Add your ${MEMORY_LABELS[category].toLowerCase()}`}
                      />
                      <PrimaryButton
                        label="Save"
                        variant="secondary"
                        onPress={() => handleSaveScalar(category)}
                      />
                    </>
                  )}
                </View>
              );
            }

            return (
              <View key={category} style={styles.memorySection}>
                <ThemedText type="smallBold" style={styles.subLabel}>
                  {MEMORY_LABELS[category]}
                </ThemedText>
                {existing.map((entry) => (
                  <View key={entry.id} style={[styles.row, { borderColor: theme.border }]}>
                    <ThemedText type="default" style={styles.rowLabel}>
                      {entry.value}
                    </ThemedText>
                    <Pressable onPress={() => deleteMemoryEntry(entry.id)} accessibilityRole="button">
                      <ThemedText type="small" style={[styles.dangerText, { color: theme.error }]}>
                        Remove
                      </ThemedText>
                    </Pressable>
                  </View>
                ))}
                <View style={styles.inlineAddRow}>
                  <View style={styles.inlineAddInput}>
                    <TextField
                      label=""
                      value={newItemDrafts[category] ?? ''}
                      onChangeText={(text) => setNewItemDrafts((prev) => ({ ...prev, [category]: text }))}
                      placeholder={`Add a ${MEMORY_LABELS[category].toLowerCase().replace(/s$/, '')}`}
                    />
                  </View>
                  <Pressable
                    onPress={() => handleAddMemoryItem(category)}
                    accessibilityRole="button"
                    style={styles.inlineAddButton}>
                    <ThemedText type="smallBold" themeColor="textSecondary">
                      Add
                    </ThemedText>
                  </Pressable>
                </View>
              </View>
            );
          })}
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
  sectionLabel: {
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: Spacing.five,
    marginBottom: Spacing.two,
  },
  helper: {
    marginBottom: Spacing.two,
  },
  card: {
    borderWidth: 1,
    borderRadius: 12,
    padding: Spacing.three,
    marginBottom: Spacing.two,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardTitleGroup: {
    gap: 2,
  },
  cardBody: {
    marginTop: Spacing.three,
  },
  subLabel: {
    marginTop: Spacing.two,
    marginBottom: Spacing.one,
  },
  statusRow: {
    flexDirection: 'row',
    gap: Spacing.four,
    marginTop: Spacing.two,
  },
  dangerText: {
  },
  addRow: {
    padding: Spacing.three,
    alignItems: 'center',
    marginBottom: Spacing.two,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    marginBottom: Spacing.two,
  },
  rowLabel: {
    flex: 1,
    marginRight: Spacing.two,
  },
  memorySection: {
    marginBottom: Spacing.three,
  },
  inlineAddRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
  },
  inlineAddInput: {
    flex: 1,
  },
  inlineAddButton: {
    paddingVertical: Spacing.two + 4,
    paddingHorizontal: Spacing.three,
  },
});
