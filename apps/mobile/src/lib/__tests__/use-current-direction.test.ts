/// <reference types="jest" />
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { useCurrentDirection } from '../use-current-direction';

const mockRpc = jest.fn();

jest.mock('@/lib/auth-context', () => ({
  useAuth: () => ({ session: { user: { id: 'user-1' } } }),
}));

jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: (...args: unknown[]) => mockRpc(...args),
  },
}));

const mockRow = {
  schema_version: 1,
  focus_goal: { id: 'goal-1', goal_type_slug: null, custom_label: 'Ship the app', status: 'active', current_stage: 'building', started_at: 't', updated_at: 't' },
  open_obstacles: [{ id: 'obs-1', tag_slug: 'time', note: null, created_at: 't' }],
  current_intent: { id: 'intent-1', intent_slug: 'need_guidance', custom_text: null, set_at: 't' },
  memory: [],
};

beforeEach(() => {
  jest.clearAllMocks();
});

test('when enabled, fetches on mount and calls get_current_direction with no arguments', async () => {
  mockRpc.mockResolvedValue({ data: [mockRow], error: null });

  const { result } = await renderHook(() => useCurrentDirection(true));
  await waitFor(() => expect(result.current.isLoading).toBe(false));

  expect(mockRpc).toHaveBeenCalledWith('get_current_direction');
  expect(result.current.data).toEqual(mockRow);
  expect(result.current.error).toBeNull();
});

test('when disabled, never calls the RPC and settles isLoading to false', async () => {
  const { result } = await renderHook(() => useCurrentDirection(false));
  await waitFor(() => expect(result.current.isLoading).toBe(false));

  expect(mockRpc).not.toHaveBeenCalled();
  expect(result.current.data).toBeNull();
});

test('calling refresh() while disabled is a no-op', async () => {
  const { result } = await renderHook(() => useCurrentDirection(false));
  await waitFor(() => expect(result.current.isLoading).toBe(false));

  await act(async () => {
    await result.current.refresh();
  });

  expect(mockRpc).not.toHaveBeenCalled();
});

test('a failed RPC call surfaces a friendly error, data stays null', async () => {
  mockRpc.mockResolvedValue({ data: null, error: { message: 'boom' } });

  const { result } = await renderHook(() => useCurrentDirection(true));
  await waitFor(() => expect(result.current.isLoading).toBe(false));

  expect(result.current.error).toBe('boom');
  expect(result.current.data).toBeNull();
});

test('a response with no focus goal is returned as-is (focus_goal null), not an error', async () => {
  const emptyRow = { schema_version: 1, focus_goal: null, open_obstacles: [], current_intent: null, memory: [] };
  mockRpc.mockResolvedValue({ data: [emptyRow], error: null });

  const { result } = await renderHook(() => useCurrentDirection(true));
  await waitFor(() => expect(result.current.isLoading).toBe(false));

  expect(result.current.error).toBeNull();
  expect(result.current.data).toEqual(emptyRow);
});

test('refresh() re-fetches and can recover from a prior error', async () => {
  mockRpc.mockResolvedValueOnce({ data: null, error: { message: 'boom' } });
  const { result } = await renderHook(() => useCurrentDirection(true));
  await waitFor(() => expect(result.current.error).toBe('boom'));

  mockRpc.mockResolvedValueOnce({ data: [mockRow], error: null });
  await act(async () => {
    await result.current.refresh();
  });

  expect(result.current.error).toBeNull();
  expect(result.current.data).toEqual(mockRow);
});
