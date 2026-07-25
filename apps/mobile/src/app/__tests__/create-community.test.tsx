/// <reference types="jest" />
import { fireEvent, render, waitFor } from '@testing-library/react-native';

import CreateCommunityScreen from '../create-community';

const mockRouterReplace = jest.fn();
const mockRpc = jest.fn();

// Task 9.8 — static per-file mock of communities_v1: true, same convention
// as edit-profile.mode-selection.test.tsx/purpose-badge.test.tsx. The
// disabled case lives in create-community.flag-disabled.test.tsx.
jest.mock('@feedforward/shared', () => {
  const actual = jest.requireActual('@feedforward/shared');
  return { ...actual, isFeatureEnabled: (flag: string) => (flag === 'communities_v1' ? true : actual.isFeatureEnabled(flag)) };
});

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => new Proxy({}, { get: () => '#000000' }),
}));

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: (...args: unknown[]) => mockRouterReplace(...args) },
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: (...args: unknown[]) => mockRpc(...args),
  },
}));

beforeEach(() => {
  jest.clearAllMocks();
});

test('submitting an invalid slug shows a field-level error and does not call the RPC', async () => {
  const view = await render(<CreateCommunityScreen />);
  await fireEvent.changeText(view.getByPlaceholderText('Indie Hackers'), 'My Community');
  await fireEvent.changeText(view.getByPlaceholderText('indie-hackers'), 'Not A Valid Slug!');
  await fireEvent.press(view.getByText('Create community'));

  await waitFor(() => expect(view.getByText(/lowercase letters, numbers, and single hyphens/)).toBeTruthy());
  expect(mockRpc).not.toHaveBeenCalled();
});

test('valid input calls create_community and navigates to the new community on success', async () => {
  mockRpc.mockResolvedValue({ data: 'new-community-id', error: null });
  const view = await render(<CreateCommunityScreen />);

  await fireEvent.changeText(view.getByPlaceholderText('Indie Hackers'), 'Indie Hackers');
  await fireEvent.changeText(view.getByPlaceholderText('indie-hackers'), 'indie-hackers');
  await fireEvent.press(view.getByText('Create community'));

  await waitFor(() =>
    expect(mockRpc).toHaveBeenCalledWith('create_community', {
      p_name: 'Indie Hackers',
      p_slug: 'indie-hackers',
      p_description: null,
    })
  );
  await waitFor(() =>
    expect(mockRouterReplace).toHaveBeenCalledWith({
      pathname: '/community/[id]',
      params: { id: 'new-community-id' },
    })
  );
});

test('a failed RPC call surfaces a friendly error and does not navigate', async () => {
  mockRpc.mockResolvedValue({ data: null, error: { message: 'That slug is already taken.' } });
  const view = await render(<CreateCommunityScreen />);

  await fireEvent.changeText(view.getByPlaceholderText('Indie Hackers'), 'Indie Hackers');
  await fireEvent.changeText(view.getByPlaceholderText('indie-hackers'), 'indie-hackers');
  await fireEvent.press(view.getByText('Create community'));

  await waitFor(() => expect(view.getByText('That slug is already taken.')).toBeTruthy());
  expect(mockRouterReplace).not.toHaveBeenCalled();
});
