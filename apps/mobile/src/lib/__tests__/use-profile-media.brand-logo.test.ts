/// <reference types="jest" />
import { act, renderHook } from '@testing-library/react-native';

import { useBrandLogo } from '../use-profile-media';

// Task 8.3 — mirrors use-profile-media.remove.test.ts's exact mocking
// pattern (see that file's own comment on why mockFrom/mockStorageFrom
// are wrapped in arrow functions), scoped to useBrandLogo since
// useProfileMediaUpload's shared mechanics are already covered there for
// avatar/banner and aren't re-tested per field.
const mockEq = jest.fn();
const mockUpdate = jest.fn((_values: Record<string, unknown>) => ({ eq: mockEq }));
const mockFrom = jest.fn((_table: string) => ({ update: mockUpdate }));
const mockStorageRemove = jest.fn();
const mockStorageFrom = jest.fn((_bucket: string) => ({ remove: mockStorageRemove }));
const mockRefreshProfile = jest.fn();

let mockProfile: { brand_logo_path: string | null } = {
  brand_logo_path: 'user-1/logo-old.png',
};

jest.mock('@/lib/auth-context', () => ({
  useAuth: () => ({
    session: { user: { id: 'user-1' } },
    profile: mockProfile,
    refreshProfile: mockRefreshProfile,
  }),
}));

jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: (table: string) => mockFrom(table),
    storage: { from: (bucket: string) => mockStorageFrom(bucket) },
  },
}));

beforeEach(() => {
  mockProfile = { brand_logo_path: 'user-1/logo-old.png' };
  mockEq.mockReset().mockResolvedValue({ error: null });
  mockStorageRemove.mockReset().mockResolvedValue({ error: null });
  mockRefreshProfile.mockReset().mockResolvedValue(undefined);
  mockFrom.mockClear();
  mockUpdate.mockClear();
  mockStorageFrom.mockClear();
});

describe('removeBrandLogo', () => {
  test('nulls brand_logo_path in the database and deletes the previous object from profile-media storage', async () => {
    const { result } = await renderHook(() => useBrandLogo());

    let outcome;
    await act(async () => {
      outcome = await result.current.removeBrandLogo();
    });

    expect(outcome).toEqual({ ok: true });
    expect(mockFrom).toHaveBeenCalledWith('profiles');
    expect(mockUpdate).toHaveBeenCalledWith({ brand_logo_path: null });
    expect(mockEq).toHaveBeenCalledWith('id', 'user-1');
    expect(mockStorageFrom).toHaveBeenCalledWith('profile-media');
    expect(mockStorageRemove).toHaveBeenCalledWith(['user-1/logo-old.png']);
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

    const { result } = await renderHook(() => useBrandLogo());
    await act(async () => {
      await result.current.removeBrandLogo();
    });

    expect(order).toEqual(['db-update', 'storage-remove']);
  });

  test('is a no-op when there is no logo to remove', async () => {
    mockProfile = { brand_logo_path: null };
    const { result } = await renderHook(() => useBrandLogo());

    let outcome;
    await act(async () => {
      outcome = await result.current.removeBrandLogo();
    });

    expect(outcome).toEqual({ ok: true });
    expect(mockFrom).not.toHaveBeenCalled();
    expect(mockStorageRemove).not.toHaveBeenCalled();
  });

  test('does not touch storage when the database update fails', async () => {
    mockEq.mockResolvedValue({ error: { message: 'db unavailable' } });
    const { result } = await renderHook(() => useBrandLogo());

    let outcome;
    await act(async () => {
      outcome = await result.current.removeBrandLogo();
    });

    expect(outcome).toEqual({ ok: false, error: 'db unavailable' });
    expect(mockStorageRemove).not.toHaveBeenCalled();
  });
});
