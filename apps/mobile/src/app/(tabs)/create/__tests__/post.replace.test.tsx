/// <reference types="jest" />
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';

import CreatePostScreen from '../post';

// Only variables prefixed with "mock" may be referenced inside a
// jest.mock() factory (Jest hoists jest.mock calls above other
// statements) — see https://jestjs.io/docs/es6-class-mocks#calling-jestmock-with-the-module-factory-parameter
const mockPickVideoAttachment = jest.fn();
const mockCreatePost = jest.fn();

jest.mock('@/hooks/use-theme', () => ({
  // Every color the screen and its shared components (ThemedText,
  // ThemedView, PrimaryButton, TextField) read from useTheme() resolves
  // to the same placeholder string — this test asserts on structure and
  // wiring, not on theme values.
  useTheme: () => new Proxy({}, { get: () => '#000000' }),
}));

jest.mock('@/lib/use-create-post', () => ({
  pickPostImage: jest.fn(),
  pickVideoAttachment: (source: 'camera' | 'library') => mockPickVideoAttachment(source),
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
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock factories can only reference locally-required modules, see the note above.
  const { Image } = require('react-native');
  return { Image };
});

jest.mock('expo-video', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock factories can only reference locally-required modules, see the note above.
  const React = require('react');
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock factories can only reference locally-required modules, see the note above.
  const { View } = require('react-native');
  return {
    // The real hook returns a stateful player object; this test only
    // needs to prove which video URI the preview is currently wired to,
    // so the mock player is just a tag carrying that URI through.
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

/**
 * Task 3.3's approved acceptance criterion for Replace, exercised end to
 * end since react-native-web can't render Alert.alert (see the Task 3.3
 * verification report): select video A, preview it, choose Replace,
 * select video B, and confirm the preview now shows B, A is no longer in
 * composer state, and no storage/create-post call happened for either
 * selection. Updated for Task 3.4 — pickVideoAttachment (not
 * pickOrRecordPostVideo directly) is the function post.tsx now calls, and
 * its 'selected' result carries a poster alongside the video.
 */
test('Replace swaps the previewed video and never touches storage', async () => {
  const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  mockPickVideoAttachment.mockResolvedValueOnce({ status: 'selected', video: VIDEO_A, poster: POSTER_A });

  const view = await render(<CreatePostScreen />);

  fireEvent.press(view.getByText('Choose video'));
  await waitFor(() => expect(view.getByText('Replace')).toBeTruthy());
  expect(mockPickVideoAttachment).toHaveBeenCalledWith('library');
  await waitFor(() => expect(view.getByTestId('video-preview').props.accessibilityLabel).toBe(VIDEO_A.uri));

  mockPickVideoAttachment.mockResolvedValueOnce({ status: 'selected', video: VIDEO_B, poster: POSTER_B });
  fireEvent.press(view.getByText('Replace'));

  expect(alertSpy).toHaveBeenCalledTimes(1);
  const [, , buttons] = alertSpy.mock.calls[0];
  const chooseFromLibrary = buttons?.find((button) => button.text === 'Choose from library');
  expect(chooseFromLibrary).toBeDefined();

  // This is the call that proves Replace reuses handlePickVideo (and
  // therefore pickVideoAttachment, and therefore both pickOrRecordPostVideo
  // and generateVideoPoster) rather than a second, duplicated selection
  // path — it's the same mock function, and it's now been invoked a second
  // time with 'library'.
  chooseFromLibrary?.onPress?.(undefined as never);

  await waitFor(() => expect(view.getByTestId('video-preview').props.accessibilityLabel).toBe(VIDEO_B.uri));
  expect(mockPickVideoAttachment).toHaveBeenCalledTimes(2);
  expect(mockPickVideoAttachment).toHaveBeenNthCalledWith(2, 'library');

  // Video A is gone — only one preview node exists and it's B's.
  expect(view.getAllByTestId('video-preview')).toHaveLength(1);
  expect(view.getByText(/0:08/)).toBeTruthy();
  expect(view.queryByText(/0:12/)).toBeNull();

  // Zero storage calls for either selection: createPost (the only path to
  // supabase.storage.upload — see use-create-post.ts) is never invoked
  // while a video is attached, for A or for B.
  expect(mockCreatePost).not.toHaveBeenCalled();
});
