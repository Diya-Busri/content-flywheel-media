/// <reference types="jest" />
import { act, renderHook } from '@testing-library/react-native';

import { useAvatar, useBanner } from '../use-profile-media';

const mockEq = jest.fn();
const mockUpdate = jest.fn((_values: Record<string, unknown>) => ({ eq: mockEq }));
const mockFrom = jest.fn((_table: string) => ({ update: mockUpdate }));
const mockStorageRemove = jest.fn();
const mockStorageFrom = jest.fn((_bucket: string) => ({ remove: mockStorageRemove }));
const mockRefreshProfile = jest.fn();

let mockProfile: { avatar_path: string | null; banner_path: string | null } = {
  avatar_path: 'user-1/avatar-old.png',
  banner_path: 'user-1/banner-old.png',
};

jest.mock('@/lib/auth-context', () => ({
  useAuth: () => ({
    session: { user: { id: 'user-1' } },
    profile: mockProfile,
    refreshProfile: mockRefreshProfile,
  }),
}));

// Wrapped in arrow functions, not referenced directly (`from: mockFrom`) —
// jest.mock() factories are hoisted above this file's own imports, and
// this file's import of use-profile-media.ts triggers this factory
// synchronously, before the `const mockFrom = ...` declarations further
// up this file have actually run. A direct reference would capture
// `mockFrom` while it's still undefined (TDZ/hoisting); wrapping in an
// arrow function defers dereferencing it until the mock is actually
// called, by which point the file has finished its own top-to-bottom
// setup — this is the same lazy-indirection every other jest.mock in this
// suite already relies on.
jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: (table: string) => mockFrom(table),
    storage: { from: (bucket: string) => mockStorageFrom(bucket) },
  },
}));

beforeEach(() => {
  mockProfile = { avatar_path: 'user-1/avatar-old.png', banner_path: 'user-1/banner-old.png' };
  mockEq.mockReset().mockResolvedValue({ error: null });
  mockStorageRemove.mockReset().mockResolvedValue({ error: null });
  mockRefreshProfile.mockReset().mockResolvedValue(undefined);
  mockFrom.mockClear();
  mockUpdate.mockClear();
  mockStorageFrom.mockClear();
});

describe('removeAvatar', () => {
  test('nulls avatar_path in the database and deletes the previous object from profile-media storage', async () => {
    const { result } = await renderHook(() => useAvatar());

    let outcome;
    await act(async () => {
      outcome = await result.current.removeAvatar();
    });

    expect(outcome).toEqual({ ok: true });

    // Database path: profiles.avatar_path set to null for this user.
    expect(mockFrom).toHaveBeenCalledWith('profiles');
    expect(mockUpdate).toHaveBeenCalledWith({ avatar_path: null });
    expect(mockEq).toHaveBeenCalledWith('id', 'user-1');

    // Storage path: the object the profile *previously* pointed to is removed.
    expect(mockStorageFrom).toHaveBeenCalledWith('profile-media');
    expect(mockStorageRemove).toHaveBeenCalledWith(['user-1/avatar-old.png']);

    expect(mockRefreshProfile).toHaveBeenCalledTimes(1);
  });

  test('the database update happens before the storage object is deleted', async () => {
    const order: string[] = [];
    mockEq.mockImplementation(async () => {
      order.push('db-update');
      return { error: null };
    });
    mockStorageRemove.mockImplementation(async () => {
      order.push('storage-remove');
      return { error: null };
    });

    const { result } = await renderHook(() => useAvatar());
    await act(async () => {
      await result.current.removeAvatar();
    });

    expect(order).toEqual(['db-update', 'storage-remove']);
  });

  test('is a no-op when there is no avatar to remove', async () => {
    mockProfile = { ...mockProfile, avatar_path: null };
    const { result } = await renderHook(() => useAvatar());

    let outcome;
    await act(async () => {
      outcome = await result.current.removeAvatar();
    });

    expect(outcome).toEqual({ ok: true });
    expect(mockFrom).not.toHaveBeenCalled();
    expect(mockStorageRemove).not.toHaveBeenCalled();
  });

  test('does not touch storage when the database update fails', async () => {
    mockEq.mockResolvedValue({ error: { message: 'db unavailable' } });
    const { result } = await renderHook(() => useAvatar());

    let outcome;
    await act(async () => {
      outcome = await result.current.removeAvatar();
    });

    expect(outcome).toEqual({ ok: false, error: 'db unavailable' });
    expect(mockStorageRemove).not.toHaveBeenCalled();
  });
});

describe('removeBanner', () => {
  test('nulls banner_path in the database and deletes the previous object from profile-media storage', async () => {
    const { result } = await renderHook(() => useBanner());

    let outcome;
    await act(async () => {
      outcome = await result.current.removeBanner();
    });

    expect(outcome).toEqual({ ok: true });
    expect(mockUpdate).toHaveBeenCalledWith({ banner_path: null });
    expect(mockEq).toHaveBeenCalledWith('id', 'user-1');
    expect(mockStorageFrom).toHaveBeenCalledWith('profile-media');
    expect(mockStorageRemove).toHaveBeenCalledWith(['user-1/banner-old.png']);
    expect(mockRefreshProfile).toHaveBeenCalledTimes(1);
  });

  test('is a no-op when there is no banner to remove', async () => {
    mockProfile = { ...mockProfile, banner_path: null };
    const { result } = await renderHook(() => useBanner());

    let outcome;
    await act(async () => {
      outcome = await result.current.removeBanner();
    });

    expect(outcome).toEqual({ ok: true });
    expect(mockFrom).not.toHaveBeenCalled();
    expect(mockStorageRemove).not.toHaveBeenCalled();
  });
});
