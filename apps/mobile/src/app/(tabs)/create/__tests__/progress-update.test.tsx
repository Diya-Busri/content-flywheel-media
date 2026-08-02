/// <reference types="jest" />
import { fireEvent, render, waitFor } from '@testing-library/react-native';

import CreateProgressUpdateScreen from '../progress-update';

// F3 (Year 1.5 frontend audit) — no test existed for this composer
// before F3. Covers the phase's own objectives: duplicate-submit
// prevention, offline-aware submission, and the success-notice-before-
// navigate flow. (Friendly validation messaging and discard-confirmation
// are covered independently — validation.test.ts and use-confirm-
// discard.test.ts — this file focuses on what's specific to wiring them
// into a real composer.)

const mockCreateProgressUpdate = jest.fn();
const mockRefresh = jest.fn();
const mockRouterReplace = jest.fn();
let mockIsOnline = true;

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: (...args: unknown[]) => mockRouterReplace(...args) },
  useLocalSearchParams: () => ({}),
  useNavigation: () => ({ addListener: () => () => {} }),
}));

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => new Proxy({}, { get: () => '#000000' }),
}));

jest.mock('@/hooks/use-network-status', () => ({
  useNetworkStatus: () => ({ isOnline: mockIsOnline }),
}));

jest.mock('@/lib/use-create-progress-update', () => ({
  useCreateProgressUpdate: () => ({ createProgressUpdate: mockCreateProgressUpdate }),
  resolveGoalLabel: () => null,
}));

jest.mock('@/lib/feed-context', () => ({
  useFeed: () => ({ refresh: mockRefresh }),
}));

jest.mock('@/lib/goal-context', () => ({
  useGoals: () => ({ goals: [], focusGoal: null }),
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockIsOnline = true;
});

test('the submit button disables itself while a publish is in flight, preventing a duplicate submission', async () => {
  let resolveCreate!: (value: { ok: true }) => void;
  mockCreateProgressUpdate.mockImplementation(
    () =>
      new Promise((resolve) => {
        resolveCreate = resolve;
      })
  );

  const view = await render(<CreateProgressUpdateScreen />);
  await fireEvent.changeText(view.getByPlaceholderText('Shipped the first version of...'), 'Shipped v1');

  // Captured once, by role, and reused — once isLoading flips true,
  // PrimaryButton swaps its "Post" text for an ActivityIndicator (see
  // that component), so a later getByText('Post') would no longer find
  // anything. The button element itself persists across that re-render.
  const button = view.getByRole('button', { name: 'Post' });
  fireEvent.press(button);
  await waitFor(() => expect(button.props.accessibilityState.busy).toBe(true));

  // A second press while busy is a no-op in real usage — Pressable itself
  // never fires onPress while disabled, the same protection every
  // composer's submit button already has via PrimaryButton's own
  // isDisabled = disabled || isLoading (see that component). Confirmed
  // here rather than assumed.
  fireEvent.press(button);
  expect(mockCreateProgressUpdate).toHaveBeenCalledTimes(1);

  resolveCreate({ ok: true });
  await waitFor(() => expect(mockRouterReplace).toHaveBeenCalled(), { timeout: 2000 });
});

test('submitting while offline shows a friendly message and never calls createProgressUpdate', async () => {
  mockIsOnline = false;
  const view = await render(<CreateProgressUpdateScreen />);
  await fireEvent.changeText(view.getByPlaceholderText('Shipped the first version of...'), 'Shipped v1');
  await fireEvent.press(view.getByText('Post'));

  expect(mockCreateProgressUpdate).not.toHaveBeenCalled();
  expect(view.getByText("You're offline. Connect to the internet to publish.")).toBeTruthy();
});

test('the submit button is disabled while offline', async () => {
  mockIsOnline = false;
  const view = await render(<CreateProgressUpdateScreen />);
  await fireEvent.changeText(view.getByPlaceholderText('Shipped the first version of...'), 'Shipped v1');
  expect(view.getByText('Post').parent?.props.accessibilityState.disabled).toBe(true);
});

test('a successful publish shows the success notice before navigating home', async () => {
  mockCreateProgressUpdate.mockResolvedValue({ ok: true });
  const view = await render(<CreateProgressUpdateScreen />);
  await fireEvent.changeText(view.getByPlaceholderText('Shipped the first version of...'), 'Shipped v1');
  await fireEvent.press(view.getByText('Post'));

  await waitFor(() => expect(view.getByText('Posted!')).toBeTruthy());
  await waitFor(() => expect(mockRouterReplace).toHaveBeenCalledWith('/(tabs)'));
  expect(mockRefresh).toHaveBeenCalledTimes(1);
});

test('a failed publish surfaces the error and does not navigate away', async () => {
  mockCreateProgressUpdate.mockResolvedValue({ ok: false, error: 'Could not share your update.' });
  const view = await render(<CreateProgressUpdateScreen />);
  await fireEvent.changeText(view.getByPlaceholderText('Shipped the first version of...'), 'Shipped v1');
  await fireEvent.press(view.getByText('Post'));

  await waitFor(() => expect(view.getByText('Could not share your update.')).toBeTruthy());
  expect(mockRouterReplace).not.toHaveBeenCalled();
});
