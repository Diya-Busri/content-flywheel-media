/// <reference types="jest" />
import { fireEvent, render, waitFor } from '@testing-library/react-native';

// F10 — no test existed for this screen before F10. Covers the new
// "Email not confirmed" branch, which reuses the existing
// resendConfirmationEmail action so a user who left the app before
// confirming can recover from the Log In screen directly.

const mockSignIn = jest.fn();
const mockResend = jest.fn();

jest.mock('@/lib/auth-context', () => ({
  useAuth: () => ({
    signIn: (...args: unknown[]) => mockSignIn(...args),
    resendConfirmationEmail: (...args: unknown[]) => mockResend(...args),
  }),
}));

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn() },
}));

// eslint-disable-next-line import/first -- must follow the jest.mock calls above
import LogInScreen from '../log-in';

beforeEach(() => {
  jest.clearAllMocks();
});

test('a generic sign-in failure shows the error with no resend option', async () => {
  mockSignIn.mockResolvedValue({ ok: false, error: 'Invalid login credentials' });
  const view = await render(<LogInScreen />);

  await fireEvent.press(view.getByText('Log in'));

  await waitFor(() => expect(view.getByText('Invalid login credentials')).toBeTruthy());
  expect(view.queryByText('Resend confirmation email')).toBeNull();
});

test('an "Email not confirmed" failure shows a resend option that calls resendConfirmationEmail', async () => {
  mockSignIn.mockResolvedValue({ ok: false, error: 'Email not confirmed' });
  mockResend.mockResolvedValue({ ok: true });
  const view = await render(<LogInScreen />);

  await fireEvent.changeText(view.getByPlaceholderText('you@example.com'), 'a@b.com');
  await fireEvent.press(view.getByText('Log in'));

  await waitFor(() => expect(view.getByText('Resend confirmation email')).toBeTruthy());

  await fireEvent.press(view.getByText('Resend confirmation email'));

  expect(mockResend).toHaveBeenCalledWith('a@b.com');
  await waitFor(() => expect(view.getByText('Confirmation email resent.')).toBeTruthy());
});
