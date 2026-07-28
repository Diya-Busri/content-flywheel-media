/// <reference types="jest" />
import { fireEvent, render } from '@testing-library/react-native';
import { router } from 'expo-router';

import CreateHubScreen from '../index';

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => new Proxy({}, { get: () => '#000000' }),
}));

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn() },
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

// Ask for guidance was relocated here from Discover (an IA fix). These
// tests lock in that it is discoverable from Create and still opens the
// unchanged /ai-guidance route.

beforeEach(() => {
  jest.clearAllMocks();
});

test('the Create hub shows the Ask for guidance entry', async () => {
  const view = await render(<CreateHubScreen />);
  expect(view.getByText('Ask for guidance')).toBeTruthy();
});

test('pressing Ask for guidance opens the /ai-guidance route', async () => {
  const view = await render(<CreateHubScreen />);

  fireEvent.press(view.getByLabelText('Ask for guidance'));

  expect(router.push).toHaveBeenCalledWith('/ai-guidance');
});
