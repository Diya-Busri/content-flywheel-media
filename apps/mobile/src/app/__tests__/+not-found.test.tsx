/// <reference types="jest" />
import { fireEvent, render } from '@testing-library/react-native';

// F10 — replaces Expo Router's default unbranded "Unmatched Route" screen.

const mockRouterReplace = jest.fn();

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => new Proxy({}, { get: () => '#000000' }),
}));

jest.mock('expo-router', () => ({
  router: { replace: (...args: unknown[]) => mockRouterReplace(...args) },
}));

// eslint-disable-next-line import/first -- must follow the jest.mock calls above
import NotFoundScreen from '../+not-found';

beforeEach(() => {
  jest.clearAllMocks();
});

test('shows a branded message and navigates home on "Go to Home"', async () => {
  const view = await render(<NotFoundScreen />);

  expect(view.getByText('Page not found')).toBeTruthy();

  await fireEvent.press(view.getByText('Go to Home'));

  expect(mockRouterReplace).toHaveBeenCalledWith('/(tabs)');
});
