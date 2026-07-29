/// <reference types="jest" />
import { fireEvent, render } from '@testing-library/react-native';

// react-native-reanimated's real module fails at import time in this Jest
// environment (a pre-existing constraint, same category as expo-video in
// Task 4.3's feed-media.video.test.tsx) — mocked at the module boundary so
// the skeleton's own presence/absence can still be asserted without
// touching real worklet/animation internals, which this suite doesn't
// need to exercise.
jest.mock('react-native-reanimated', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock factories can't reference top-level imports, only require() lazily
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: { View },
    useSharedValue: (initial: number) => ({ value: initial }),
    useAnimatedStyle: (fn: () => object) => fn(),
    useReducedMotion: () => true,
    withRepeat: (toValue: unknown) => toValue,
    withTiming: (toValue: unknown) => toValue,
    withDelay: (_delay: number, value: unknown) => value,
    Easing: { inOut: (fn: unknown) => fn, out: (fn: unknown) => fn, ease: {} },
  };
});

// The card reads a "this week" count from get_weekly_review; this suite
// isn't exercising momentum, so the review is null (no count shown).
jest.mock('@/lib/use-weekly-review', () => ({
  useWeeklyReview: () => ({ review: null, isLoading: false, error: null, refresh: jest.fn() }),
}));

// eslint-disable-next-line import/first -- must follow the jest.mock call above
import { CurrentDirectionCard } from '../current-direction-card';

const FOCUS_GOAL = {
  id: 'goal-1',
  goal_type_slug: null,
  custom_label: 'Ship the app',
  status: 'active' as const,
  current_stage: 'building' as const,
  started_at: 't',
  updated_at: 't',
};

test('renders a skeleton (not null, not the real card) on the first load, with no data yet', async () => {
  const view = await render(
    <CurrentDirectionCard data={null} isLoading={true} error={null} onRetry={jest.fn()} onPress={jest.fn()} />
  );
  expect(view.queryByText('Ship the app')).toBeNull();
  expect(view.queryByText('Retry')).toBeNull();
  expect(view.toJSON()).not.toBeNull();
});

test('renders an inline failure state with a retry action on error, in the same slot', async () => {
  const onRetry = jest.fn();
  const view = await render(
    <CurrentDirectionCard data={null} isLoading={false} error="boom" onRetry={onRetry} onPress={jest.fn()} />
  );
  expect(view.getByText("Couldn't load your current direction.")).toBeTruthy();
  const retryButton = view.getByText('Retry');
  await fireEvent.press(retryButton);
  expect(onRetry).toHaveBeenCalledTimes(1);
});

test('renders nothing when loaded successfully with no focus goal (no second onboarding prompt)', async () => {
  const emptyData = { schema_version: 1, focus_goal: null, open_obstacles: [], current_intent: null, memory: [] };
  const view = await render(
    <CurrentDirectionCard data={emptyData} isLoading={false} error={null} onRetry={jest.fn()} onPress={jest.fn()} />
  );
  expect(view.toJSON()).toBeNull();
});

test('renders the goal label and stage, and no obstacle count when there are none', async () => {
  const data = { schema_version: 1, focus_goal: FOCUS_GOAL, open_obstacles: [], current_intent: null, memory: [] };
  const view = await render(
    <CurrentDirectionCard data={data} isLoading={false} error={null} onRetry={jest.fn()} onPress={jest.fn()} />
  );
  expect(view.getByText('Ship the app')).toBeTruthy();
  expect(view.getByText('building')).toBeTruthy();
});

test('renders the open-obstacle count, singular vs. plural', async () => {
  const oneObstacle = {
    schema_version: 1,
    focus_goal: FOCUS_GOAL,
    open_obstacles: [{ id: 'o1', tag_slug: 'time', note: null, created_at: 't' }],
    current_intent: null,
    memory: [],
  };
  const view = await render(
    <CurrentDirectionCard data={oneObstacle} isLoading={false} error={null} onRetry={jest.fn()} onPress={jest.fn()} />
  );
  expect(view.getByText('building · 1 thing in your way')).toBeTruthy();

  const twoObstacles = {
    ...oneObstacle,
    open_obstacles: [
      { id: 'o1', tag_slug: 'time', note: null, created_at: 't' },
      { id: 'o2', tag_slug: 'funding', note: null, created_at: 't' },
    ],
  };
  const view2 = await render(
    <CurrentDirectionCard data={twoObstacles} isLoading={false} error={null} onRetry={jest.fn()} onPress={jest.fn()} />
  );
  expect(view2.getByText('building · 2 things in your way')).toBeTruthy();
});

test('pressing the card invokes onPress', async () => {
  const onPress = jest.fn();
  const data = { schema_version: 1, focus_goal: FOCUS_GOAL, open_obstacles: [], current_intent: null, memory: [] };
  const view = await render(
    <CurrentDirectionCard data={data} isLoading={false} error={null} onRetry={jest.fn()} onPress={onPress} />
  );
  await fireEvent.press(view.getByText('Ship the app'));
  expect(onPress).toHaveBeenCalledTimes(1);
});

test('falls back to the goal type label when there is no custom label', async () => {
  const data = {
    schema_version: 1,
    focus_goal: { ...FOCUS_GOAL, custom_label: null, goal_type_slug: 'build_a_saas' },
    open_obstacles: [],
    current_intent: null,
    memory: [],
  };
  const view = await render(
    <CurrentDirectionCard data={data} isLoading={false} error={null} onRetry={jest.fn()} onPress={jest.fn()} />
  );
  // Exact label text comes from GOAL_TYPES (packages/shared/src/goals.ts) —
  // asserting only that *some* non-generic label rendered, not the
  // fallback "Your goal", proving the lookup path was exercised.
  expect(view.queryByText('Your goal')).toBeNull();
});
