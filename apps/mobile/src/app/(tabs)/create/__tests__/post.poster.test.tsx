/// <reference types="jest" />
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';

import CreatePostScreen from '../post';

// Only variables prefixed with "mock" may be referenced inside a
// jest.mock() factory (Jest hoists jest.mock calls above other
// statements).
const mockPickVideoAttachment = jest.fn();
const mockPickPostImage = jest.fn();
const mockCreatePost = jest.fn();
const mockUploadVideoPoster = jest.fn();

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => new Proxy({}, { get: () => '#000000' }),
}));

jest.mock('@/lib/use-create-post', () => ({
  pickPostImage: () => mockPickPostImage(),
  pickVideoAttachment: (source: 'camera' | 'library') => mockPickVideoAttachment(source),
  // Not imported by post.tsx at all (Task 3.4 — upload is deferred entirely
  // to Task 3.5's publish transaction), but included in the mock so the
  // "never called" assertions below are checking something real rather
  // than trivially passing because the export doesn't exist.
  uploadVideoPoster: (...args: unknown[]) => mockUploadVideoPoster(...args),
  useCreatePost: () => ({ createPost: mockCreatePost }),
}));

jest.mock('@/lib/feed-context', () => ({
  useFeed: () => ({ refresh: jest.fn() }),
}));

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn() },
  // Task 9.8 — post.tsx now reads an optional communityId param; no test
  // in this file exercises that context, so an empty object (same as no
  // param present) preserves this file's prior, community-free behavior.
  useLocalSearchParams: () => ({}),
  // F3 — useConfirmDiscard's own useNavigation().addListener('beforeRemove', ...) call.
  useNavigation: () => ({ addListener: () => () => {} }),
}));

jest.mock('@/lib/use-communities', () => ({
  useCommunity: () => ({ community: null }),
}));

jest.mock('expo-linking', () => ({
  openSettings: jest.fn(),
}));

jest.mock('expo-image', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock factories can only reference locally-required modules.
  const { Image } = require('react-native');
  return { Image };
});

jest.mock('expo-video', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock factories can only reference locally-required modules.
  const React = require('react');
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock factories can only reference locally-required modules.
  const { View } = require('react-native');
  return {
    useVideoPlayer: (uri: string) => ({ uri }),
    VideoView: (props: { player?: { uri?: string } }) =>
      React.createElement(View, { testID: 'video-preview', accessibilityLabel: props.player?.uri }),
  };
});

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock('@feedforward/shared', () => {
  const actual = jest.requireActual('@feedforward/shared');
  return { ...actual, isFeatureEnabled: () => true };
});

const VIDEO_A = {
  uri: 'file:///video-a.mp4',
  width: 1080,
  height: 1920,
  durationMs: 12_000,
  extension: 'mp4',
  fileSize: 1_000_000,
};

const VIDEO_B = {
  uri: 'file:///video-b.mp4',
  width: 1920,
  height: 1080,
  durationMs: 8_000,
  extension: 'mp4',
  fileSize: 2_000_000,
};

const POSTER_A = { uri: 'file:///poster-a.jpg', width: 100, height: 200 };
const POSTER_B = { uri: 'file:///poster-b.jpg', width: 200, height: 100 };

const PICKED_IMAGE = { uri: 'file:///photo.jpg', width: 800, height: 600, extension: 'jpg' };

beforeEach(() => {
  jest.clearAllMocks();
});

test('a successful selection attaches with a local poster and touches no storage', async () => {
  mockPickVideoAttachment.mockResolvedValueOnce({ status: 'selected', video: VIDEO_A, poster: POSTER_A });

  const view = await render(<CreatePostScreen />);
  fireEvent.press(view.getByText('Choose video'));

  await waitFor(() => expect(view.getByTestId('video-preview').props.accessibilityLabel).toBe(VIDEO_A.uri));

  // Preview shown, native controls reachable, nothing uploaded yet.
  expect(mockUploadVideoPoster).not.toHaveBeenCalled();
  expect(mockCreatePost).not.toHaveBeenCalled();
});

test('a failed poster generation leaves no video attachment and surfaces an error', async () => {
  mockPickVideoAttachment.mockResolvedValueOnce({
    status: 'poster_failed',
    error: 'Could not generate a preview image for this video.',
  });

  const view = await render(<CreatePostScreen />);
  fireEvent.press(view.getByText('Choose video'));

  await waitFor(() =>
    expect(view.getByText('Could not generate a preview image for this video.')).toBeTruthy()
  );

  // No video attachment was ever set — still on the idle three-button
  // picker, not the preview.
  expect(view.queryByTestId('video-preview')).toBeNull();
  expect(view.getByText('Choose video')).toBeTruthy();
  expect(mockUploadVideoPoster).not.toHaveBeenCalled();
});

test('Remove discards the local poster along with the video and touches no storage', async () => {
  mockPickVideoAttachment.mockResolvedValueOnce({ status: 'selected', video: VIDEO_A, poster: POSTER_A });

  const view = await render(<CreatePostScreen />);
  fireEvent.press(view.getByText('Choose video'));
  await waitFor(() => expect(view.getByTestId('video-preview')).toBeTruthy());

  fireEvent.press(view.getByLabelText('Remove video'));

  await waitFor(() => expect(view.getByText('Choose video')).toBeTruthy());
  expect(view.queryByTestId('video-preview')).toBeNull();
  expect(mockUploadVideoPoster).not.toHaveBeenCalled();
  expect(mockCreatePost).not.toHaveBeenCalled();
});

test('Replace regenerates and swaps the local poster through the same pickVideoAttachment path', async () => {
  const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});

  mockPickVideoAttachment.mockResolvedValueOnce({ status: 'selected', video: VIDEO_A, poster: POSTER_A });

  const view = await render(<CreatePostScreen />);
  fireEvent.press(view.getByText('Choose video'));
  await waitFor(() => expect(view.getByTestId('video-preview').props.accessibilityLabel).toBe(VIDEO_A.uri));

  mockPickVideoAttachment.mockResolvedValueOnce({ status: 'selected', video: VIDEO_B, poster: POSTER_B });
  fireEvent.press(view.getByText('Replace'));

  const [, , buttons] = alertSpy.mock.calls[0];
  buttons?.find((button) => button.text === 'Choose from library')?.onPress?.(undefined as never);

  await waitFor(() => expect(view.getByTestId('video-preview').props.accessibilityLabel).toBe(VIDEO_B.uri));

  // Same function, called twice — no separate/duplicated poster-generation
  // path for Replace.
  expect(mockPickVideoAttachment).toHaveBeenCalledTimes(2);
  expect(mockUploadVideoPoster).not.toHaveBeenCalled();
});

test('the photo attachment flow is unaffected by the video/poster changes', async () => {
  mockPickPostImage.mockResolvedValueOnce({ status: 'selected', image: PICKED_IMAGE });

  const view = await render(<CreatePostScreen />);
  fireEvent.press(view.getByText('Add an image'));

  await waitFor(() => expect(view.getByLabelText('Remove image')).toBeTruthy());

  expect(mockPickVideoAttachment).not.toHaveBeenCalled();
  expect(mockUploadVideoPoster).not.toHaveBeenCalled();

  // canPost becomes true for a plain image attachment (unlike video, which
  // always blocks posting) — unchanged Task 3.2/3.3 behavior.
  expect(view.getByRole('button', { name: 'Post' }).props.accessibilityState.disabled).toBe(false);
});
