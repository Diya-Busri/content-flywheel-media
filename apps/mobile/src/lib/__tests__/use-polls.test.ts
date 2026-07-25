/// <reference types="jest" />
import { renderHook } from '@testing-library/react-native';

import { supabase } from '@/lib/supabase';

import {
  closePoll,
  createPoll,
  getPollAnalytics,
  getPollCommunityInvitation,
  respondToPoll,
  useClosePoll,
  useCreatePoll,
  useRespondToPoll,
} from '../use-polls';

const mockGetCommunitiesOwnedByNotYetJoined = jest.fn();

// Mocked out entirely — getCommunitiesOwnedByNotYetJoined's own query
// logic is covered by use-communities.test.ts; this file only tests
// getPollCommunityInvitation's own responsibility, the response-gating
// rule, and that it correctly delegates rather than duplicating the
// community lookup.
jest.mock('@/lib/use-communities', () => ({
  getCommunitiesOwnedByNotYetJoined: (...args: unknown[]) => mockGetCommunitiesOwnedByNotYetJoined(...args),
}));

jest.mock('@/lib/auth-context', () => ({
  useAuth: () => ({ session: { user: { id: 'user-1' } } }),
}));

// jest-expo's own expo-crypto automock returns undefined for randomUUID —
// not something this file relies on going unmocked.
jest.mock('expo-crypto', () => ({ randomUUID: () => 'poll-uuid-1' }));

const mockRpc = jest.fn();

// Same storage-mock shape as use-create-post.poster.test.ts's own
// uploadVideoPoster tests.
jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: (...args: unknown[]) => mockRpc(...args),
    storage: { from: jest.fn() },
  },
}));

const mockStorageFrom = supabase!.storage.from as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
});

describe('getPollCommunityInvitation', () => {
  test('a "no" response never calls the community lookup and returns no suggestions', async () => {
    const result = await getPollCommunityInvitation('author-1', 'no', 'viewer-1');
    expect(result).toEqual([]);
    expect(mockGetCommunitiesOwnedByNotYetJoined).not.toHaveBeenCalled();
  });

  test.each(['yes', 'maybe', 'feedback'] as const)(
    'a "%s" response delegates to getCommunitiesOwnedByNotYetJoined with the author and viewer ids',
    async (response) => {
      const suggestions = [{ id: 'c1', name: 'Indie Hackers', slug: 'indie-hackers' }];
      mockGetCommunitiesOwnedByNotYetJoined.mockResolvedValue(suggestions);

      const result = await getPollCommunityInvitation('author-1', response, 'viewer-1');

      expect(mockGetCommunitiesOwnedByNotYetJoined).toHaveBeenCalledWith('author-1', 'viewer-1');
      expect(result).toBe(suggestions);
    }
  );
});

describe('createPoll', () => {
  test('a text-only poll never touches storage and calls create_poll with an empty media array', async () => {
    mockRpc.mockResolvedValue({ error: null });

    const result = await createPoll({ question: 'Ship this week?' }, 'user-1');

    expect(mockStorageFrom).not.toHaveBeenCalled();
    expect(mockRpc).toHaveBeenCalledWith('create_poll', { p_question: 'Ship this week?', p_media: [], p_id: null });
    expect(result).toEqual({ ok: true });
  });

  test('an invalid question is rejected before any RPC call is made', async () => {
    const result = await createPoll({ question: '' }, 'user-1');

    expect(result).toEqual({ ok: false, error: 'A poll needs a question' });
    expect(mockRpc).not.toHaveBeenCalled();
  });

  test('a poll with an image uploads to recommendation-media under {author_id}/{poll_id}/poll/ and calls create_poll with the resulting path', async () => {
    globalThis.fetch = jest.fn().mockResolvedValue({ blob: () => Promise.resolve({ size: 1, type: 'image/jpeg' }) }) as never;
    const uploadMock = jest.fn().mockResolvedValue({ data: {}, error: null });
    mockStorageFrom.mockReturnValue({ upload: uploadMock });
    mockRpc.mockResolvedValue({ error: null });

    const result = await createPoll(
      { question: 'Which logo?', image: { uri: 'file:///logo.png', width: 800, height: 600, extension: 'png' } },
      'user-1'
    );

    expect(mockStorageFrom).toHaveBeenCalledWith('recommendation-media');
    expect(uploadMock).toHaveBeenCalledWith('user-1/poll-uuid-1/poll/image.png', expect.anything(), expect.anything());
    expect(mockRpc).toHaveBeenCalledWith('create_poll', {
      p_question: 'Which logo?',
      p_media: [
        { position: 0, media_type: 'image', storage_path: 'user-1/poll-uuid-1/poll/image.png', width: 800, height: 600 },
      ],
      p_id: 'poll-uuid-1',
    });
    expect(result).toEqual({ ok: true });
  });

  test('an image upload failure surfaces a friendly error and never calls create_poll', async () => {
    globalThis.fetch = jest.fn().mockResolvedValue({ blob: () => Promise.resolve({ size: 1, type: 'image/jpeg' }) }) as never;
    const uploadMock = jest.fn().mockResolvedValue({ data: null, error: { message: 'Upload rejected' } });
    mockStorageFrom.mockReturnValue({ upload: uploadMock });

    const result = await createPoll(
      { question: 'Which logo?', image: { uri: 'file:///logo.png', width: 800, height: 600, extension: 'png' } },
      'user-1'
    );

    expect(result).toEqual({ ok: false, error: 'Upload rejected' });
    expect(mockRpc).not.toHaveBeenCalled();
  });

  test('an RPC failure surfaces a friendly error', async () => {
    mockRpc.mockResolvedValue({ error: { message: 'A poll question must be between 1 and 120 characters.' } });

    const result = await createPoll({ question: 'Ship this week?' }, 'user-1');

    expect(result).toEqual({ ok: false, error: 'A poll question must be between 1 and 120 characters.' });
  });
});

describe('useCreatePoll', () => {
  test('threads the signed-in user id through to createPoll', async () => {
    mockRpc.mockResolvedValue({ error: null });
    const { result } = await renderHook(() => useCreatePoll());

    const outcome = await result.current.createPoll({ question: 'Ship this week?' });

    expect(mockRpc).toHaveBeenCalledWith('create_poll', { p_question: 'Ship this week?', p_media: [], p_id: null });
    expect(outcome).toEqual({ ok: true });
  });
});

describe('respondToPoll', () => {
  test('a plain yes/maybe/no response calls respond_to_poll with a null feedback_text', async () => {
    mockRpc.mockResolvedValue({ error: null });

    const result = await respondToPoll('poll-1', 'yes');

    expect(mockRpc).toHaveBeenCalledWith('respond_to_poll', {
      p_poll_id: 'poll-1',
      p_response: 'yes',
      p_feedback_text: null,
    });
    expect(result).toEqual({ ok: true });
  });

  test('a feedback response with text calls respond_to_poll with the trimmed text', async () => {
    mockRpc.mockResolvedValue({ error: null });

    const result = await respondToPoll('poll-1', 'feedback', '  This would help a lot.  ');

    expect(mockRpc).toHaveBeenCalledWith('respond_to_poll', {
      p_poll_id: 'poll-1',
      p_response: 'feedback',
      p_feedback_text: 'This would help a lot.',
    });
    expect(result).toEqual({ ok: true });
  });

  test('a feedback response with no text is rejected before any RPC call is made', async () => {
    const result = await respondToPoll('poll-1', 'feedback');

    expect(result).toEqual({ ok: false, error: 'Feedback needs some text.' });
    expect(mockRpc).not.toHaveBeenCalled();
  });

  test('feedback text attached to a non-feedback response is rejected before any RPC call is made', async () => {
    const result = await respondToPoll('poll-1', 'yes', 'Not applicable here.');

    expect(result).toEqual({ ok: false, error: 'Feedback text is only valid for a feedback response.' });
    expect(mockRpc).not.toHaveBeenCalled();
  });

  test('an RPC failure (e.g. a rejected vote-change or a closed poll) surfaces a friendly error', async () => {
    mockRpc.mockResolvedValue({
      error: { message: 'You have already responded to this poll and cannot change your answer.' },
    });

    const result = await respondToPoll('poll-1', 'no');

    expect(result).toEqual({ ok: false, error: 'You have already responded to this poll and cannot change your answer.' });
  });
});

describe('useRespondToPoll', () => {
  test('respond() delegates to respondToPoll unchanged', async () => {
    mockRpc.mockResolvedValue({ error: null });
    const { result } = await renderHook(() => useRespondToPoll());

    const outcome = await result.current.respond('poll-1', 'maybe');

    expect(mockRpc).toHaveBeenCalledWith('respond_to_poll', { p_poll_id: 'poll-1', p_response: 'maybe', p_feedback_text: null });
    expect(outcome).toEqual({ ok: true });
  });
});

describe('closePoll', () => {
  test('calls close_poll with the given poll id', async () => {
    mockRpc.mockResolvedValue({ error: null });

    const result = await closePoll('poll-1');

    expect(mockRpc).toHaveBeenCalledWith('close_poll', { p_poll_id: 'poll-1' });
    expect(result).toEqual({ ok: true });
  });

  test('an RPC failure surfaces a friendly error', async () => {
    mockRpc.mockResolvedValue({ error: { message: 'boom' } });

    const result = await closePoll('poll-1');

    expect(result).toEqual({ ok: false, error: 'boom' });
  });
});

describe('useClosePoll', () => {
  test('close() delegates to closePoll unchanged', async () => {
    mockRpc.mockResolvedValue({ error: null });
    const { result } = await renderHook(() => useClosePoll());

    const outcome = await result.current.close('poll-1');

    expect(mockRpc).toHaveBeenCalledWith('close_poll', { p_poll_id: 'poll-1' });
    expect(outcome).toEqual({ ok: true });
  });
});

describe('getPollAnalytics', () => {
  test('returns the aggregate counts for a successful call', async () => {
    mockRpc.mockResolvedValue({
      data: [{ yes_count: 2, maybe_count: 1, no_count: 1, feedback_count: 1, total_count: 5 }],
      error: null,
    });

    const result = await getPollAnalytics('poll-1');

    expect(mockRpc).toHaveBeenCalledWith('get_poll_analytics', { p_poll_id: 'poll-1' });
    expect(result).toEqual({
      ok: true,
      data: { yes_count: 2, maybe_count: 1, no_count: 1, feedback_count: 1, total_count: 5 },
    });
  });

  test('a non-owner or nonexistent-poll RPC failure surfaces a friendly error', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: "Only the poll's own author can view its analytics." } });

    const result = await getPollAnalytics('poll-1');

    expect(result).toEqual({ ok: false, error: "Only the poll's own author can view its analytics." });
  });
});
