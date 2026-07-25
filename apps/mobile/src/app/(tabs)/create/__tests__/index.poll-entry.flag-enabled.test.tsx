/// <reference types="jest" />
import { render } from '@testing-library/react-native';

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

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn() },
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

// eslint-disable-next-line import/first -- must follow the jest.mock calls above
import CreateHubScreen from '../index';

test('with idea_polls_v1 on, a Poll row is shown', async () => {
  const view = await render(<CreateHubScreen />);
  expect(view.getByText('Poll')).toBeTruthy();
});
