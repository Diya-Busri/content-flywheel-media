/// <reference types="jest" />
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { useSearch } from '../use-search';

// Frontend audit F2 (Year 1.5) — while offline, no search RPC is ever
// attempted and the query is preserved untouched. Overrides the default
// (online) NetInfo mock (src/__mocks__/netinfo.js) with an offline one —
// an inline jest.mock takes priority over the moduleNameMapper default.
//
// F10 (Launch Blocker 1) — this hook also owns the pre-query browse
// fetch (use-search.browse.test.ts), which is an automatic initial load,
// not a user-initiated action, and — matching feed-context.tsx's own
// initial-load posture — is deliberately NOT gated on isOnline; it just
// fetches, and a genuinely offline attempt fails naturally into the
// friendly-error path. So it legitimately does call the shared rpc mock
// on mount regardless of connectivity. mockRpc therefore needs a default
// resolved value (previously unnecessary, since nothing called it while
// offline), and this test's own assertion is scoped to the three
// search-specific RPCs, which is what it has always actually meant to
// guarantee.

const mockRpc = jest.fn();
const SEARCH_RPC_NAMES = ['search_users', 'search_feed_items', 'search_communities'];

jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: (...args: unknown[]) => mockRpc(...args),
  },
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

beforeEach(() => {
  jest.clearAllMocks();
  // The browse effect (F10) fetches unconditionally on mount — give it a
  // clean, non-crashing default so this test's own offline-search
  // assertion isn't disturbed by an unrelated call it doesn't configure.
  mockRpc.mockResolvedValue({ data: [], error: null });
});

test('a search attempted while offline never calls any search RPC, and the query is preserved', async () => {
  const { result } = await renderHook(() => useSearch());

  await waitFor(() => expect(result.current.isOnline).toBe(false));

  await act(async () => {
    result.current.setQuery('alice');
  });

  // Real timers: wait past the 300ms debounce plus a buffer, long enough
  // that a real (wrongly-fired) RPC call would have already happened.
  await new Promise((resolve) => setTimeout(resolve, 500));

  const searchCalls = mockRpc.mock.calls.filter(([name]) => SEARCH_RPC_NAMES.includes(name));
  expect(searchCalls).toHaveLength(0);
  expect(result.current.query).toBe('alice');
  expect(result.current.error).toBeNull();
  expect(result.current.hasSearched).toBe(false);
});
