/// <reference types="jest" />
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';

import { useVideoFeed } from '../use-video-feed';

// F10 — same missing offline pre-check fixed in feed-context.offline.test.tsx,
// applied to the dedicated video feed's own toggleLike/toggleBookmark.

const mockRpc = jest.fn();
const mockFrom = jest.fn();

jest.mock('@/lib/auth-context', () => ({
  useAuth: () => ({ session: { user: { id: 'user-1' } } }),
}));

jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: (...args: unknown[]) => mockRpc(...args),
    from: (...args: unknown[]) => mockFrom(...args),
  },
}));

jest.mock('@/lib/feed-item-mapping', () => ({
  mapRpcRowToFeedItem: (row: unknown) => row,
  resolveMediaUrls: async (items: unknown) => items,
}));

jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: {
    addEventListener: (callback: (state: { isConnected: boolean; isInternetReachable: boolean }) => void) => {
      callback({ isConnected: false, isInternetReachable: false });
      return () => {};
    },
  },
}));

function fakeVideoRow(id: string, seq: number) {
  return {
    id,
    kind: 'post',
    post: {
      id,
      author_id: 'author-1',
      format: 'video',
      caption: null,
      status: 'published',
      like_count: 5,
      comment_count: 0,
      bookmark_count: 2,
      repost_count: 0,
      share_count: 0,
      seq,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
      liked: false,
      bookmarked: false,
      author: { id: 'author-1', username: 'author', display_name: 'Author', avatar_path: null, is_private: false },
      media: [],
    },
    seq,
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockRpc.mockResolvedValue({ data: [fakeVideoRow('v1', 1)], error: null });
});

test('toggleLike while offline shows a friendly alert, never mutates state, and never calls the RPC', async () => {
  const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const { result } = await renderHook(() => useVideoFeed());
  await waitFor(() => expect(result.current.isLoading).toBe(false));

  const outcome = await act(async () => result.current.toggleLike('v1'));

  expect(alertSpy).toHaveBeenCalledWith("You're offline", 'Connect to the internet to like this.');
  expect(outcome).toEqual({ ok: false, error: "You're offline." });
  expect(result.current.items[0].liked).toBe(false);
  expect(mockFrom).not.toHaveBeenCalled();
});

test('toggleBookmark while offline shows a friendly alert, never mutates state, and never calls the RPC', async () => {
  const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const { result } = await renderHook(() => useVideoFeed());
  await waitFor(() => expect(result.current.isLoading).toBe(false));

  const outcome = await act(async () => result.current.toggleBookmark('v1'));

  expect(alertSpy).toHaveBeenCalledWith("You're offline", 'Connect to the internet to save this.');
  expect(outcome).toEqual({ ok: false, error: "You're offline." });
  expect(result.current.items[0].bookmarked).toBe(false);
  expect(mockFrom).not.toHaveBeenCalled();
});
