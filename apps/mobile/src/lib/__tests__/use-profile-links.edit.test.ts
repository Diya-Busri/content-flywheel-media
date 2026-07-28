/// <reference types="jest" />
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { useProfileLinks } from '../use-profile-links';

jest.mock('@/lib/auth-context', () => ({
  useAuth: () => ({ session: { user: { id: 'user-1' } } }),
}));

// openProfileLink (not exercised here) imports expo-linking; keep it inert.
jest.mock('expo-linking', () => ({ openURL: jest.fn() }));

const mockFrom = jest.fn();
jest.mock('@/lib/supabase', () => ({
  supabase: { from: (...args: unknown[]) => mockFrom(...args) },
}));

const seeded = [{ id: 'link-1', url: 'https://old.example.com', label: 'Old', position: 0 }];

// One builder per from() call. It's thenable: awaiting it resolves to the
// update result once .update() has been called on it, otherwise the select
// (mount refresh) result — so the mount fetch and the edit write can return
// different values through the same mock.
function setFrom({
  selectResult = { data: seeded, error: null } as { data: unknown; error: unknown },
  updateResult = { error: null } as { error: unknown },
} = {}) {
  mockFrom.mockImplementation(() => {
    let isUpdate = false;
    const b: Record<string, unknown> = {
      select: jest.fn(() => b),
      eq: jest.fn(() => b),
      order: jest.fn(() => b),
      update: jest.fn(() => {
        isUpdate = true;
        return b;
      }),
      then: (resolve: (v: unknown) => void) => resolve(isUpdate ? updateResult : selectResult),
    };
    return b;
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  setFrom();
});

async function ready() {
  const hook = await renderHook(() => useProfileLinks());
  await waitFor(() => expect(hook.result.current.isLoading).toBe(false));
  return hook;
}

describe('useProfileLinks.updateLink', () => {
  test('validates and applies the new url/label to the edited offer', async () => {
    const { result } = await ready();
    expect(result.current.links[0].label).toBe('Old');

    let outcome;
    await act(async () => {
      outcome = await result.current.updateLink('link-1', { url: 'https://new.example.com', label: 'New' });
    });

    expect(outcome).toEqual({ ok: true });
    // profileLinkUrlSchema normalizes via new URL().toString() (adds the
    // trailing slash) — same canonicalization addLink applies.
    expect(result.current.links[0].url).toBe('https://new.example.com/');
    expect(result.current.links[0].label).toBe('New');
  });

  test('rejects an invalid URL before any write, leaving the offer unchanged', async () => {
    const { result } = await ready();

    let outcome: { ok: boolean } | undefined;
    await act(async () => {
      outcome = await result.current.updateLink('link-1', { url: 'not-a-url', label: 'x' });
    });

    expect(outcome?.ok).toBe(false);
    expect(result.current.links[0].url).toBe('https://old.example.com');
  });

  test('rolls back the optimistic change when the write fails', async () => {
    setFrom({ updateResult: { error: { message: 'Could not save.' } } });
    const { result } = await ready();

    let outcome;
    await act(async () => {
      outcome = await result.current.updateLink('link-1', { url: 'https://new.example.com', label: 'New' });
    });

    expect(outcome).toEqual({ ok: false, error: 'Could not save.' });
    expect(result.current.links[0].url).toBe('https://old.example.com');
  });
});
