/// <reference types="jest" />
import * as ImagePicker from 'expo-image-picker';
import * as VideoThumbnails from 'expo-video-thumbnails';

import { supabase } from '@/lib/supabase';

import { generateVideoPoster, pickVideoAttachment, uploadVideoPoster } from '../use-create-post';

jest.mock('expo-image-picker');
jest.mock('expo-video-thumbnails');
jest.mock('@/lib/supabase', () => ({
  supabase: {
    storage: {
      from: jest.fn(),
    },
  },
}));

const mockImagePicker = jest.mocked(ImagePicker);
const mockVideoThumbnails = jest.mocked(VideoThumbnails);
const mockStorageFrom = supabase!.storage.from as jest.Mock;

// A single video asset every ImagePicker mock resolves with — all three of
// isSupportedVideoFormat's signals (mimeType, fileName, file: URI suffix)
// deliberately agree, so pickOrRecordPostVideo's real, unmocked format/
// duration/size validation (Task 3.2, unchanged) actually runs and passes,
// rather than being bypassed.
const VALID_ASSET = {
  uri: 'file:///video.mp4',
  width: 1080,
  height: 1920,
  duration: 5_000,
  mimeType: 'video/mp4',
  fileName: 'video.mp4',
  fileSize: 1_000,
};

const GRANTED = { granted: true, canAskAgain: true };

beforeEach(() => {
  jest.clearAllMocks();
  mockImagePicker.requestCameraPermissionsAsync.mockResolvedValue(GRANTED as never);
  mockImagePicker.requestMediaLibraryPermissionsAsync.mockResolvedValue(GRANTED as never);
  mockImagePicker.launchCameraAsync.mockResolvedValue({ canceled: false, assets: [VALID_ASSET] } as never);
  mockImagePicker.launchImageLibraryAsync.mockResolvedValue({ canceled: false, assets: [VALID_ASSET] } as never);
});

describe('pickVideoAttachment', () => {
  test('camera and library selections both generate a poster through the same call', async () => {
    mockVideoThumbnails.getThumbnailAsync.mockResolvedValue({ uri: 'file:///poster.jpg', width: 100, height: 200 });

    const cameraResult = await pickVideoAttachment('camera');
    const libraryResult = await pickVideoAttachment('library');

    expect(cameraResult.status).toBe('selected');
    expect(libraryResult.status).toBe('selected');
    expect(mockVideoThumbnails.getThumbnailAsync).toHaveBeenCalledTimes(2);
    expect(mockVideoThumbnails.getThumbnailAsync).toHaveBeenNthCalledWith(1, VALID_ASSET.uri, { time: 0 });
    expect(mockVideoThumbnails.getThumbnailAsync).toHaveBeenNthCalledWith(2, VALID_ASSET.uri, { time: 0 });
  });

  test('a successful selection returns the local poster alongside the video', async () => {
    mockVideoThumbnails.getThumbnailAsync.mockResolvedValue({ uri: 'file:///poster.jpg', width: 100, height: 200 });

    const result = await pickVideoAttachment('library');

    expect(result).toEqual({
      status: 'selected',
      video: expect.objectContaining({ uri: VALID_ASSET.uri, durationMs: VALID_ASSET.duration }),
      poster: { uri: 'file:///poster.jpg', width: 100, height: 200 },
    });
  });

  test('a poster-generation failure is reported as poster_failed, not a selected video', async () => {
    mockVideoThumbnails.getThumbnailAsync.mockRejectedValue(new Error('Thumbnail extraction failed'));

    const result = await pickVideoAttachment('library');

    expect(result).toEqual({ status: 'poster_failed', error: 'Thumbnail extraction failed' });
  });

  test('cancellation passes through unchanged and never attempts poster generation', async () => {
    mockImagePicker.launchImageLibraryAsync.mockResolvedValue({ canceled: true, assets: [] } as never);

    const result = await pickVideoAttachment('library');

    expect(result).toEqual({ status: 'canceled' });
    expect(mockVideoThumbnails.getThumbnailAsync).not.toHaveBeenCalled();
  });

  test('permission denial passes through unchanged and never attempts poster generation', async () => {
    mockImagePicker.requestMediaLibraryPermissionsAsync.mockResolvedValue({
      granted: false,
      canAskAgain: true,
    } as never);

    const result = await pickVideoAttachment('library');

    expect(result).toEqual({ status: 'permission_denied', permission: 'library', canAskAgain: true });
    expect(mockVideoThumbnails.getThumbnailAsync).not.toHaveBeenCalled();
  });

  test('an unsupported format is rejected before poster generation is ever attempted', async () => {
    mockImagePicker.launchImageLibraryAsync.mockResolvedValue({
      canceled: false,
      assets: [{ ...VALID_ASSET, uri: 'file:///video.avi', mimeType: undefined, fileName: 'video.avi' }],
    } as never);

    const result = await pickVideoAttachment('library');

    expect(result).toEqual({ status: 'unsupported_format' });
    expect(mockVideoThumbnails.getThumbnailAsync).not.toHaveBeenCalled();
  });

  test('selecting and generating a poster never touches storage', async () => {
    mockVideoThumbnails.getThumbnailAsync.mockResolvedValue({ uri: 'file:///poster.jpg', width: 100, height: 200 });

    await pickVideoAttachment('camera');
    await pickVideoAttachment('library');

    expect(mockStorageFrom).not.toHaveBeenCalled();
  });
});

describe('generateVideoPoster', () => {
  test('always grabs the first frame (time: 0) — see the known-limitation note on generateVideoPoster', async () => {
    mockVideoThumbnails.getThumbnailAsync.mockResolvedValue({ uri: 'file:///poster.jpg', width: 100, height: 200 });

    await generateVideoPoster('file:///some-video.mp4');

    expect(mockVideoThumbnails.getThumbnailAsync).toHaveBeenCalledWith('file:///some-video.mp4', { time: 0 });
  });
});

describe('uploadVideoPoster', () => {
  beforeEach(() => {
    globalThis.fetch = jest.fn().mockResolvedValue({ arrayBuffer: () => Promise.resolve('fake-body') }) as never;
  });

  test('uploads to the existing post-media ownership path and returns the path on success', async () => {
    const uploadMock = jest.fn().mockResolvedValue({ data: {}, error: null });
    mockStorageFrom.mockReturnValue({ upload: uploadMock });

    const result = await uploadVideoPoster({ uri: 'file:///poster.jpg' }, 'user-1', 'post-1');

    expect(mockStorageFrom).toHaveBeenCalledWith('post-media');
    expect(uploadMock).toHaveBeenCalledWith('user-1/post-1/poster.jpg', 'fake-body', { contentType: 'image/jpeg' });
    expect(result).toEqual({ ok: true, posterPath: 'user-1/post-1/poster.jpg' });
  });

  test('returns a friendly error on upload failure', async () => {
    const uploadMock = jest.fn().mockResolvedValue({ data: null, error: { message: 'Upload rejected' } });
    mockStorageFrom.mockReturnValue({ upload: uploadMock });

    const result = await uploadVideoPoster({ uri: 'file:///poster.jpg' }, 'user-1', 'post-1');

    expect(result).toEqual({ ok: false, error: 'Upload rejected' });
  });
});
