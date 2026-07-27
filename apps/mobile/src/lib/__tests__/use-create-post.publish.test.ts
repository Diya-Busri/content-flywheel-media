/// <reference types="jest" />
import { MAX_POST_MEDIA_BYTES } from '@feedforward/shared';

import { supabase } from '@/lib/supabase';

import { publishVideoPost, type PublishSession } from '../use-create-post';

jest.mock('@/lib/supabase', () => ({
  supabase: {
    storage: { from: jest.fn() },
    rpc: jest.fn(),
  },
}));

const mockStorageFrom = supabase!.storage.from as jest.Mock;
const mockRpc = supabase!.rpc as jest.Mock;

const VIDEO = {
  uri: 'file:///video.mp4',
  width: 1920,
  height: 1080,
  durationMs: 5_000,
  extension: 'mp4',
  fileSize: 1_000,
};

const POSTER = { uri: 'file:///poster.jpg', width: 100, height: 200 };
const USER_ID = 'user-1';

let callOrder: string[];
let uploadMock: jest.Mock;

function mockBodySize(size: number) {
  globalThis.fetch = jest.fn().mockResolvedValue({ arrayBuffer: () => Promise.resolve({ byteLength: size }) }) as never;
}

beforeEach(() => {
  jest.clearAllMocks();
  callOrder = [];
  mockBodySize(1_000);

  uploadMock = jest.fn((path: string) => {
    callOrder.push(`upload:${path}`);
    return Promise.resolve({ data: {}, error: null });
  });
  mockStorageFrom.mockReturnValue({ upload: uploadMock });

  mockRpc.mockImplementation(() => {
    callOrder.push('create_post');
    return Promise.resolve({ data: 'some-post-id', error: null });
  });
});

test('poster-first: uploads the poster, then the video, then calls create_post, in that order', async () => {
  const result = await publishVideoPost({ caption: '', video: { value: VIDEO, poster: POSTER } }, null, USER_ID);

  expect(result).toEqual({ ok: true });
  expect(callOrder).toEqual([
    expect.stringMatching(/^upload:.*poster\.jpg$/),
    expect.stringMatching(/^upload:.*video\.mp4$/),
    'create_post',
  ]);
});

test('a poster upload failure hard-fails before the video is uploaded or create_post is called', async () => {
  uploadMock.mockImplementationOnce((path: string) => {
    callOrder.push(`upload:${path}`);
    return Promise.resolve({ data: null, error: { message: 'poster upload rejected' } });
  });

  const result = await publishVideoPost({ caption: '', video: { value: VIDEO, poster: POSTER } }, null, USER_ID);

  expect(result.ok).toBe(false);
  if (!result.ok) {
    expect(result.error).toBe('poster upload rejected');
    expect(result.session).toMatchObject({ posterPath: null, videoPath: null });
  }
  expect(callOrder).toEqual([expect.stringMatching(/poster\.jpg$/)]);
  expect(mockRpc).not.toHaveBeenCalled();
});

test('a video upload failure after a successful poster upload hard-fails before create_post is called', async () => {
  uploadMock.mockImplementation((path: string) => {
    callOrder.push(`upload:${path}`);
    if (path.includes('video.')) {
      return Promise.resolve({ data: null, error: { message: 'video upload rejected' } });
    }
    return Promise.resolve({ data: {}, error: null });
  });

  const result = await publishVideoPost({ caption: '', video: { value: VIDEO, poster: POSTER } }, null, USER_ID);

  expect(result.ok).toBe(false);
  if (!result.ok) {
    expect(result.error).toBe('video upload rejected');
    expect(result.session?.posterPath).toEqual(expect.stringMatching(/poster\.jpg$/));
    expect(result.session?.videoPath).toBeNull();
  }
  expect(mockRpc).not.toHaveBeenCalled();
});

test('retrying after a video-upload failure skips re-uploading the poster', async () => {
  const failedSession: PublishSession = { postId: 'reserved-id', posterPath: 'user-1/reserved-id/poster.jpg', videoPath: null };

  const result = await publishVideoPost(
    { caption: '', video: { value: VIDEO, poster: POSTER } },
    failedSession,
    USER_ID
  );

  expect(result).toEqual({ ok: true });
  // Only the video was uploaded on this call — the poster from the prior
  // attempt was never re-uploaded (and never re-orphaned).
  expect(uploadMock).toHaveBeenCalledTimes(1);
  expect(uploadMock).toHaveBeenCalledWith('user-1/reserved-id/video.mp4', expect.anything(), expect.anything());
  expect(mockRpc).toHaveBeenCalledWith(
    'create_post',
    expect.objectContaining({ p_id: 'reserved-id' })
  );
});

test('a create_post failure after both uploads succeed hard-fails and preserves both paths for retry', async () => {
  mockRpc.mockImplementationOnce(() => {
    callOrder.push('create_post');
    return Promise.resolve({ data: null, error: { message: 'rpc rejected' } });
  });

  const result = await publishVideoPost({ caption: '', video: { value: VIDEO, poster: POSTER } }, null, USER_ID);

  expect(result.ok).toBe(false);
  if (!result.ok) {
    expect(result.error).toBe('rpc rejected');
    expect(result.session?.posterPath).toEqual(expect.stringMatching(/poster\.jpg$/));
    expect(result.session?.videoPath).toEqual(expect.stringMatching(/video\.mp4$/));
  }
});

test('retrying after a create_post failure skips both uploads and calls create_post directly', async () => {
  const failedSession: PublishSession = {
    postId: 'reserved-id',
    posterPath: 'user-1/reserved-id/poster.jpg',
    videoPath: 'user-1/reserved-id/video.mp4',
  };

  const result = await publishVideoPost(
    { caption: '', video: { value: VIDEO, poster: POSTER } },
    failedSession,
    USER_ID
  );

  expect(result).toEqual({ ok: true });
  expect(uploadMock).not.toHaveBeenCalled();
  expect(mockRpc).toHaveBeenCalledWith(
    'create_post',
    expect.objectContaining({
      p_id: 'reserved-id',
      p_media: [expect.objectContaining({ storage_path: 'user-1/reserved-id/video.mp4', poster_path: 'user-1/reserved-id/poster.jpg' })],
    })
  );
});

test('an oversized video is rejected before it is ever uploaded, and never reaches create_post', async () => {
  globalThis.fetch = jest.fn((url: string) => {
    const size = url === VIDEO.uri ? MAX_POST_MEDIA_BYTES + 1 : 1_000;
    return Promise.resolve({ arrayBuffer: () => Promise.resolve({ byteLength: size }) });
  }) as never;

  const result = await publishVideoPost({ caption: '', video: { value: VIDEO, poster: POSTER } }, null, USER_ID);

  expect(result.ok).toBe(false);
  if (!result.ok) {
    expect(result.error).toBe('That video is too large.');
  }
  // The poster (fetched/uploaded first) still succeeded; only the video's
  // own upload call never happened.
  expect(uploadMock).toHaveBeenCalledTimes(1);
  expect(mockRpc).not.toHaveBeenCalled();
});

test('storage paths are always scoped under the given userId, never a caller-suppliable value', async () => {
  await publishVideoPost({ caption: '', video: { value: VIDEO, poster: POSTER } }, null, USER_ID);

  for (const call of uploadMock.mock.calls) {
    expect(call[0]).toMatch(new RegExp(`^${USER_ID}/`));
  }
});

test('an invalid post (caption too long) is rejected before any upload is attempted', async () => {
  const result = await publishVideoPost(
    { caption: 'x'.repeat(3000), video: { value: VIDEO, poster: POSTER } },
    null,
    USER_ID
  );

  expect(result.ok).toBe(false);
  expect(uploadMock).not.toHaveBeenCalled();
  expect(mockRpc).not.toHaveBeenCalled();
});
