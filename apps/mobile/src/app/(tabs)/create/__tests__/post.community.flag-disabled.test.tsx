/// <reference types="jest" />
import { render } from '@testing-library/react-native';

import CreatePostScreen from '../post';

// communities_v1 now ships enabled, so force it off here. A communityId
// route param must be ignored entirely in this state (defense in depth
// beyond the entry point simply not existing).
jest.mock('@feedforward/shared', () => {
  const actual = jest.requireActual('@feedforward/shared');
  return { ...actual, isFeatureEnabled: (flag: string) => (flag === 'communities_v1' ? false : actual.isFeatureEnabled(flag)) };
});
jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => new Proxy({}, { get: () => '#000000' }),
}));

jest.mock('@/lib/use-create-post', () => ({
  pickPostImage: jest.fn(),
  pickVideoAttachment: jest.fn(),
  useCreatePost: () => ({ createPost: jest.fn() }),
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

test('with communities_v1 off, no community indicator renders even with a communityId param present', async () => {
  const view = await render(<CreatePostScreen />);
  expect(view.queryByText(/Posting to/)).toBeNull();
  expect(view.getByText('Visible to your followers only')).toBeTruthy();
});
