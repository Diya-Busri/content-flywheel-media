/// <reference types="jest" />
import { fireEvent, render, waitFor } from '@testing-library/react-native';

import ReportScreen from '../report';

// F4 (Year 1.5 frontend audit) — no test existed for this screen before
// F4. Covers the report submission flow and the new success notice (this
// was a silent router.back() before F4).

const mockCreateReport = jest.fn();
const mockRouterBack = jest.fn();

jest.mock('expo-router', () => ({
  router: { back: (...args: unknown[]) => mockRouterBack(...args) },
  useLocalSearchParams: () => ({ kind: 'user', targetId: 'target-1' }),
}));

jest.mock('@/lib/use-reports', () => ({
  useCreateReport: () => ({ createReport: mockCreateReport }),
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

beforeEach(() => {
  jest.clearAllMocks();
});

test('the submit button is disabled until a reason is selected', async () => {
  const view = await render(<ReportScreen />);
  expect(view.getByText('Submit report').parent?.props.accessibilityState.disabled).toBe(true);
});

test('a successful submission shows the success notice before navigating back', async () => {
  mockCreateReport.mockResolvedValue({ ok: true });
  const view = await render(<ReportScreen />);

  await fireEvent.press(view.getByText('Spam'));
  await fireEvent.press(view.getByText('Submit report'));

  await waitFor(() => expect(mockCreateReport).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(view.getByText('Report submitted!')).toBeTruthy());
  await waitFor(() => expect(mockRouterBack).toHaveBeenCalledTimes(1));
});

test('a failed submission surfaces the error and does not navigate away', async () => {
  mockCreateReport.mockResolvedValue({ ok: false, error: 'Could not submit your report.' });
  const view = await render(<ReportScreen />);

  await fireEvent.press(view.getByText('Spam'));
  await fireEvent.press(view.getByText('Submit report'));

  await waitFor(() => expect(view.getByText('Could not submit your report.')).toBeTruthy());
  expect(mockRouterBack).not.toHaveBeenCalled();
});
