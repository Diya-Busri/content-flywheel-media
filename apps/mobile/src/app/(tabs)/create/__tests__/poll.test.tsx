/// <reference types="jest" />
import { fireEvent, render, waitFor } from '@testing-library/react-native';

import CreatePollScreen from '../poll';

const mockCreatePoll = jest.fn();
const mockRefresh = jest.fn();
const mockPickPostImage = jest.fn();
const mockRouterReplace = jest.fn();

jest.mock('@feedforward/shared', () => {
  const actual = jest.requireActual('@feedforward/shared');
  return {
    ...actual,
    isFeatureEnabled: (flag: string) => (flag === 'idea_polls_v1' ? true : actual.isFeatureEnabled(flag)),
  };
});

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => new Proxy({}, { get: () => '#000000' }),
}));

jest.mock('@/lib/use-polls', () => ({
  useCreatePoll: () => ({ createPoll: mockCreatePoll }),
}));

jest.mock('@/lib/use-create-post', () => ({
  pickPostImage: (...args: unknown[]) => mockPickPostImage(...args),
}));

jest.mock('@/lib/feed-context', () => ({
  useFeed: () => ({ refresh: mockRefresh }),
}));

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: (...args: unknown[]) => mockRouterReplace(...args) },
  // F3 — useConfirmDiscard's own useNavigation().addListener('beforeRemove', ...)
  // call; no test in this file exercises the discard-confirmation flow itself.
  useNavigation: () => ({ addListener: () => () => {} }),
}));

jest.mock('expo-image', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock factories can only reference locally-required modules.
  const { Image } = require('react-native');
  return { Image };
});

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

beforeEach(() => {
  jest.clearAllMocks();
});

test('the Post button is disabled until a question is entered', async () => {
  const view = await render(<CreatePollScreen />);
  const postButton = view.getByText('Post');
  expect(postButton.props.accessibilityState?.disabled ?? true).toBe(true);
});

test('submitting a text-only question calls createPoll with no image, then refreshes and navigates back', async () => {
  mockCreatePoll.mockResolvedValue({ ok: true });
  const view = await render(<CreatePollScreen />);

  await fireEvent.changeText(view.getByPlaceholderText('Should I launch this feature?'), 'Ship this week?');
  await fireEvent.press(view.getByText('Post'));

  await waitFor(() => expect(mockCreatePoll).toHaveBeenCalledWith({ question: 'Ship this week?', image: null }));
  await waitFor(() => expect(mockRefresh).toHaveBeenCalled());
  expect(mockRouterReplace).toHaveBeenCalledWith('/(tabs)');
});

test('picking an image attaches it and includes it in the createPoll call', async () => {
  mockPickPostImage.mockResolvedValue({
    status: 'selected',
    image: { uri: 'file:///logo.png', width: 800, height: 600, extension: 'png' },
  });
  mockCreatePoll.mockResolvedValue({ ok: true });
  const view = await render(<CreatePollScreen />);

  await fireEvent.press(view.getByText('Add photo'));
  await waitFor(() => expect(view.getByLabelText('Remove image')).toBeTruthy());

  await fireEvent.changeText(view.getByPlaceholderText('Should I launch this feature?'), 'Which logo?');
  await fireEvent.press(view.getByText('Post'));

  await waitFor(() =>
    expect(mockCreatePoll).toHaveBeenCalledWith({
      question: 'Which logo?',
      image: { uri: 'file:///logo.png', width: 800, height: 600, extension: 'png' },
    })
  );
});

test('a createPoll failure surfaces the error and does not navigate away', async () => {
  mockCreatePoll.mockResolvedValue({ ok: false, error: 'A poll question must be between 1 and 120 characters.' });
  const view = await render(<CreatePollScreen />);

  await fireEvent.changeText(view.getByPlaceholderText('Should I launch this feature?'), 'Ship this week?');
  await fireEvent.press(view.getByText('Post'));

  await waitFor(() => expect(view.getByText('A poll question must be between 1 and 120 characters.')).toBeTruthy());
  expect(mockRouterReplace).not.toHaveBeenCalled();
});
