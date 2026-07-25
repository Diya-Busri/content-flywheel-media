/// <reference types="jest" />
import { fireEvent, render, waitFor } from '@testing-library/react-native';

import CreatePostScreen from '../post';

const mockCreatePost = jest.fn().mockResolvedValue({ ok: true });

jest.mock('@feedforward/shared', () => {
  const actual = jest.requireActual('@feedforward/shared');
  return {
    ...actual,
    isFeatureEnabled: (flag: string) => (flag === 'communities_v1' ? true : actual.isFeatureEnabled(flag)),
  };
});

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => new Proxy({}, { get: () => '#000000' }),
}));

jest.mock('@/lib/use-create-post', () => ({
  pickPostImage: jest.fn(),
  pickVideoAttachment: jest.fn(),
  useCreatePost: () => ({ createPost: mockCreatePost }),
}));

jest.mock('@/lib/feed-context', () => ({
  useFeed: () => ({ refresh: jest.fn() }),
}));

jest.mock('@/lib/use-communities', () => ({
  useCommunity: () => ({ community: { id: 'community-1', name: 'Indie Hackers' } }),
}));

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn() },
  useLocalSearchParams: () => ({ communityId: 'community-1' }),
  // F3 — useConfirmDiscard's own useNavigation().addListener('beforeRemove', ...) call.
  useNavigation: () => ({ addListener: () => () => {} }),
}));

jest.mock('expo-linking', () => ({
  openSettings: jest.fn(),
}));

jest.mock('expo-image', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock factories can only reference locally-required modules.
  const { Image } = require('react-native');
  return { Image };
});

jest.mock('expo-video', () => ({
  useVideoPlayer: () => ({}),
  VideoView: () => null,
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockCreatePost.mockResolvedValue({ ok: true });
});

test('shows a non-editable "Posting to <community>" indicator when a communityId param is present', async () => {
  const view = await render(<CreatePostScreen />);
  expect(view.getByText('Posting to Indie Hackers')).toBeTruthy();
  expect(view.getByText('Visible to community members only')).toBeTruthy();
});

test('passes the communityId through to createPost on submit', async () => {
  const view = await render(<CreatePostScreen />);
  await fireEvent.changeText(view.getByPlaceholderText('Write something...'), 'Hello community');
  await fireEvent.press(view.getByText('Post'));

  await waitFor(() =>
    expect(mockCreatePost).toHaveBeenCalledWith(
      expect.objectContaining({ communityId: 'community-1' }),
      null,
      expect.any(Function)
    )
  );
});
