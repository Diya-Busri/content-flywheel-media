/// <reference types="jest" />
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { useActionPlan } from '../use-action-plan';

const mockRpc = jest.fn();

jest.mock('@/lib/auth-context', () => ({
  useAuth: () => ({ session: { user: { id: 'user-1' } } }),
}));

jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: (...args: unknown[]) => mockRpc(...args),
  },
}));

const ITEM_1 = {
  id: 'item-1',
  position: 1,
  step_slug: 'first_step',
  title: 'Do the first thing',
  description: 'Some detail',
  is_complete: false,
  completed_at: null,
};

const ITEM_2 = {
  id: 'item-2',
  position: 2,
  step_slug: 'second_step',
  title: 'Do the second thing',
  description: null,
  is_complete: false,
  completed_at: null,
};

const SNAPSHOT_ROW = {
  plan_id: 'plan-1',
  status: 'active',
  generated_for_stage: 'building',
  template_version: 1,
  generated_at: 't0',
  items: [ITEM_1, ITEM_2],
};

beforeEach(() => {
  jest.clearAllMocks();
});

test('when enabled, fetches on mount and calls get_action_plan with the goal id', async () => {
  mockRpc.mockResolvedValue({ data: [SNAPSHOT_ROW], error: null });

  const { result } = await renderHook(() => useActionPlan('goal-1', 'building', true));
  await waitFor(() => expect(result.current.isLoading).toBe(false));

  expect(mockRpc).toHaveBeenCalledWith('get_action_plan', { p_user_goal_id: 'goal-1' });
  expect(result.current.plan).toEqual({
    plan_id: 'plan-1',
    status: 'active',
    generated_for_stage: 'building',
    template_version: 1,
    generated_at: 't0',
  });
  expect(result.current.items).toEqual([ITEM_1, ITEM_2]);
  expect(result.current.error).toBeNull();
});

test('when disabled, never calls the RPC and settles isLoading to false', async () => {
  const { result } = await renderHook(() => useActionPlan('goal-1', 'building', false));
  await waitFor(() => expect(result.current.isLoading).toBe(false));

  expect(mockRpc).not.toHaveBeenCalled();
  expect(result.current.plan).toBeNull();
  expect(result.current.items).toEqual([]);
});

test('a response with no active plan clears plan/items without error', async () => {
  mockRpc.mockResolvedValue({ data: [], error: null });

  const { result } = await renderHook(() => useActionPlan('goal-1', 'building', true));
  await waitFor(() => expect(result.current.isLoading).toBe(false));

  expect(result.current.plan).toBeNull();
  expect(result.current.items).toEqual([]);
  expect(result.current.error).toBeNull();
});

test('a failed fetch surfaces a friendly error', async () => {
  mockRpc.mockResolvedValue({ data: null, error: { message: 'boom' } });

  const { result } = await renderHook(() => useActionPlan('goal-1', 'building', true));
  await waitFor(() => expect(result.current.isLoading).toBe(false));

  expect(result.current.error).toBe('boom');
});

describe('staleness', () => {
  test('is stale when generated_for_stage no longer matches the current stage', async () => {
    mockRpc.mockResolvedValue({ data: [SNAPSHOT_ROW], error: null });
    const { result } = await renderHook(() => useActionPlan('goal-1', 'launched', true));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.isStale).toBe(true);
  });

  test('is stale when template_version no longer matches the current catalogue version', async () => {
    mockRpc.mockResolvedValue({ data: [{ ...SNAPSHOT_ROW, template_version: 0 }], error: null });
    const { result } = await renderHook(() => useActionPlan('goal-1', 'building', true));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.isStale).toBe(true);
  });

  test('is not stale when both stage and template_version match', async () => {
    mockRpc.mockResolvedValue({ data: [SNAPSHOT_ROW], error: null });
    const { result } = await renderHook(() => useActionPlan('goal-1', 'building', true));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.isStale).toBe(false);
  });

  test('is not stale (false, not null) when there is no plan at all', async () => {
    mockRpc.mockResolvedValue({ data: [], error: null });
    const { result } = await renderHook(() => useActionPlan('goal-1', 'building', true));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.isStale).toBe(false);
  });
});

describe('generate()', () => {
  test('replaces plan/items atomically from the RPC response, without an extra fetch', async () => {
    mockRpc.mockResolvedValueOnce({ data: [], error: null }); // initial fetch: no plan yet
    const { result } = await renderHook(() => useActionPlan('goal-1', 'building', true));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    mockRpc.mockResolvedValueOnce({ data: [SNAPSHOT_ROW], error: null }); // generate_action_plan response
    await act(async () => {
      const outcome = await result.current.generate();
      expect(outcome.ok).toBe(true);
    });

    expect(mockRpc).toHaveBeenCalledTimes(2);
    expect(mockRpc).toHaveBeenNthCalledWith(2, 'generate_action_plan', { p_user_goal_id: 'goal-1' });
    expect(result.current.plan?.plan_id).toBe('plan-1');
    expect(result.current.items).toEqual([ITEM_1, ITEM_2]);
  });

  test('regeneration replaces the full item list rather than merging into it', async () => {
    mockRpc.mockResolvedValueOnce({ data: [SNAPSHOT_ROW], error: null });
    const { result } = await renderHook(() => useActionPlan('goal-1', 'building', true));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.items).toHaveLength(2);

    const regenerated = {
      ...SNAPSHOT_ROW,
      plan_id: 'plan-2',
      items: [{ ...ITEM_1, id: 'item-3', title: 'A brand new single step' }],
    };
    mockRpc.mockResolvedValueOnce({ data: [regenerated], error: null });
    await act(async () => {
      await result.current.generate();
    });

    expect(result.current.plan?.plan_id).toBe('plan-2');
    expect(result.current.items).toEqual(regenerated.items);
  });

  test('a duplicate call while already generating is rejected and issues no second RPC call', async () => {
    mockRpc.mockResolvedValueOnce({ data: [], error: null });
    const { result } = await renderHook(() => useActionPlan('goal-1', 'building', true));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    let resolveGenerate: (value: { data: unknown; error: null }) => void = () => {};
    mockRpc.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveGenerate = resolve;
        })
    );

    // Modeled on real usage: the first tap's onPress handler runs to
    // completion (React re-renders with isGenerating: true) before the
    // second tap is dispatched, exactly as two separate touch events
    // would be. Calling generate() twice in the same synchronous tick
    // would share one stale closure and isn't representative of the UI
    // path this guard actually defends (refinement #2's disabled-button
    // behavior is the other, redundant layer of defense for that case).
    let firstPromise!: Promise<unknown>;
    await act(async () => {
      firstPromise = result.current.generate();
      await Promise.resolve();
    });
    expect(result.current.isGenerating).toBe(true);

    let secondOutcome: unknown;
    await act(async () => {
      secondOutcome = await result.current.generate();
    });
    expect(secondOutcome).toEqual({ ok: false, error: 'Already generating.' });

    await act(async () => {
      resolveGenerate({ data: [SNAPSHOT_ROW], error: null });
      await firstPromise;
    });

    expect(result.current.isGenerating).toBe(false);
    expect(result.current.plan?.plan_id).toBe('plan-1');
    // Exactly two RPC calls total: the initial refresh and the one real generate call.
    expect(mockRpc).toHaveBeenCalledTimes(2);
  });

  test('when disabled, generate() is a no-op that issues no RPC call', async () => {
    const { result } = await renderHook(() => useActionPlan('goal-1', 'building', false));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await act(async () => {
      const outcome = await result.current.generate();
      expect(outcome.ok).toBe(false);
    });

    expect(mockRpc).not.toHaveBeenCalled();
  });
});

describe('toggleCompletion()', () => {
  test('optimistically completes an item, then merges the RPC-authoritative row, preserving order', async () => {
    mockRpc.mockResolvedValueOnce({ data: [SNAPSHOT_ROW], error: null });
    const { result } = await renderHook(() => useActionPlan('goal-1', 'building', true));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    mockRpc.mockResolvedValueOnce({
      data: { ...ITEM_1, is_complete: true, completed_at: 'authoritative-timestamp' },
      error: null,
    });

    await act(async () => {
      const outcome = await result.current.toggleCompletion('item-1');
      expect(outcome.ok).toBe(true);
    });

    expect(mockRpc).toHaveBeenNthCalledWith(2, 'set_action_plan_item_completion', {
      p_action_plan_item_id: 'item-1',
      p_is_complete: true,
    });
    // Order unchanged: item-1 still first despite being the one completed.
    expect(result.current.items.map((item) => item.id)).toEqual(['item-1', 'item-2']);
    expect(result.current.items[0].is_complete).toBe(true);
    expect(result.current.items[0].completed_at).toBe('authoritative-timestamp');
    expect(result.current.items[1].is_complete).toBe(false);
  });

  test('rolls back the optimistic update when the RPC call fails', async () => {
    mockRpc.mockResolvedValueOnce({ data: [SNAPSHOT_ROW], error: null });
    const { result } = await renderHook(() => useActionPlan('goal-1', 'building', true));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    mockRpc.mockResolvedValueOnce({ data: null, error: { message: 'update failed' } });

    await act(async () => {
      const outcome = await result.current.toggleCompletion('item-1');
      if (outcome.ok) throw new Error('expected failure');
      expect(outcome.error).toBe('update failed');
    });

    // Rolled back to the exact pre-toggle state: incomplete, no timestamp.
    expect(result.current.items[0].is_complete).toBe(false);
    expect(result.current.items[0].completed_at).toBeNull();
  });

  test('toggling an already-complete item sends p_is_complete: false', async () => {
    const completedRow = { ...SNAPSHOT_ROW, items: [{ ...ITEM_1, is_complete: true, completed_at: 't1' }, ITEM_2] };
    mockRpc.mockResolvedValueOnce({ data: [completedRow], error: null });
    const { result } = await renderHook(() => useActionPlan('goal-1', 'building', true));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    mockRpc.mockResolvedValueOnce({ data: { ...ITEM_1, is_complete: false, completed_at: null }, error: null });
    await act(async () => {
      await result.current.toggleCompletion('item-1');
    });

    expect(mockRpc).toHaveBeenNthCalledWith(2, 'set_action_plan_item_completion', {
      p_action_plan_item_id: 'item-1',
      p_is_complete: false,
    });
  });
});
