/// <reference types="jest" />
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { useComments } from '../use-comments';

jest.mock('@/lib/auth-context', () => ({
  useAuth: () => ({
    session: { user: { id: 'user-1' } },
    profile: { username: 'me', display_name: 'Me', avatar_path: null },
  }),
}));

const mockRpc = jest.fn();
const mockFrom = jest.fn();

jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: (...args: unknown[]) => mockRpc(...args),
    from: (...args: unknown[]) => mockFrom(...args),
  },
}));

// On mount useComments also looks up the feed item's author (best-effort,
// only decides whether the "mark as helpful" affordance shows). It never
// blocks; a null result is fine for these tests.
function mockFeedItemsQuery() {
  return {
    select: jest.fn().mockReturnValue({
      eq: jest.fn().mockReturnValue({
        maybeSingle: jest.fn().mockResolvedValue({ data: null, error: null }),
      }),
    }),
  };
}

/** One comment authored by the signed-in user, in get_feed_item_comments' row shape. */
const seededRow = {
  id: 'comment-1',
  author_id: 'user-1',
  author_username: 'me',
  author_display_name: 'Me',
  author_avatar_path: null,
  body: 'original body',
  created_at: '2026-01-01T00:00:00.000Z',
  seq: 1,
  acknowledged_at: null,
};

function setRpc(
  {
    comments = [],
    update = { data: 'server-canonical body', error: null },
  }: { comments?: unknown[]; update?: { data: unknown; error: unknown } } = {}
) {
  mockRpc.mockImplementation((name: string) => {
    if (name === 'get_feed_item_comments') return Promise.resolve({ data: comments, error: null });
    if (name === 'update_feed_item_comment') return Promise.resolve(update);
    return Promise.resolve({ data: null, error: null });
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockFrom.mockImplementation(() => mockFeedItemsQuery());
  setRpc();
});

async function renderReadyHook() {
  const hook = await renderHook(() => useComments('item-1'));
  await waitFor(() => expect(hook.result.current.isLoading).toBe(false));
  return hook;
}

describe('useComments.editComment', () => {
  test('validates + trims, then calls update_feed_item_comment with the trimmed body', async () => {
    const { result } = await renderReadyHook();

    let outcome;
    await act(async () => {
      outcome = await result.current.editComment('comment-1', '  updated text  ');
    });

    expect(mockRpc).toHaveBeenCalledWith('update_feed_item_comment', {
      p_comment_id: 'comment-1',
      p_body: 'updated text',
    });
    expect(outcome).toEqual({ ok: true });
  });

  test('applies the RPC-returned canonical body to the list, not the raw client input', async () => {
    // Distinct sentinel values so the assertion can only pass if the list
    // shows the RPC's return, not the client's own (trimmed) input or the
    // pre-edit body.
    setRpc({ comments: [seededRow], update: { data: 'server-canonical body', error: null } });
    const { result } = await renderReadyHook();
    expect(result.current.comments[0].body).toBe('original body');

    await act(async () => {
      await result.current.editComment('comment-1', '  updated text  ');
    });

    expect(result.current.comments[0].body).toBe('server-canonical body');
    expect(result.current.comments[0].body).not.toBe('updated text'); // not the client input
    expect(result.current.comments[0].body).not.toBe('original body'); // not the stale value
  });

  test('rejects an empty/whitespace edit before any update RPC is made', async () => {
    const { result } = await renderReadyHook();

    let outcome;
    await act(async () => {
      outcome = await result.current.editComment('comment-1', '   ');
    });

    expect(outcome).toEqual({ ok: false, error: 'A comment needs some text.' });
    expect(mockRpc).not.toHaveBeenCalledWith('update_feed_item_comment', expect.anything());
  });

  test('surfaces the RPC error (e.g. editing another user’s comment) without throwing', async () => {
    setRpc({ update: { data: null, error: { message: 'You can only edit your own comment.' } } });
    const { result } = await renderReadyHook();

    let outcome;
    await act(async () => {
      outcome = await result.current.editComment('comment-1', 'new text');
    });

    expect(outcome).toEqual({ ok: false, error: 'You can only edit your own comment.' });
  });
});
