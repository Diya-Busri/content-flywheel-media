/// <reference types="jest" />
import { fireEvent, render } from '@testing-library/react-native';

// F10 — no test existed for this component before F10. Covers the new
// permanent "Already have an account? Log in" / "Forgot your password?"
// links, which exist to give a duplicate-email sign-up (silently sent no
// email, per F10's assessment) a way out of the pending screen.

const mockRouterReplace = jest.fn();
const mockRouterPush = jest.fn();

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => new Proxy({}, { get: () => '#000000' }),
}));

jest.mock('@/lib/auth-context', () => ({
  useAuth: () => ({
    signIn: jest.fn().mockResolvedValue({ ok: true }),
    resendConfirmationEmail: jest.fn().mockResolvedValue({ ok: true }),
  }),
}));

jest.mock('expo-router', () => ({
  router: {
    replace: (...args: unknown[]) => mockRouterReplace(...args),
    push: (...args: unknown[]) => mockRouterPush(...args),
  },
}));

// eslint-disable-next-line import/first -- must follow the jest.mock calls above
import { EmailVerificationPending } from '../email-verification-pending';

beforeEach(() => {
  jest.clearAllMocks();
});

test('tapping "Log in" navigates to the log-in screen', async () => {
  const view = await render(
    <EmailVerificationPending email="a@b.com" password="pw" sentAt={Date.now()} onChangeEmail={jest.fn()} />
  );
  fireEvent.press(view.getByText('Log in'));
  expect(mockRouterReplace).toHaveBeenCalledWith('/(auth)/log-in');
});

test('tapping "Forgot your password?" navigates to the forgot-password screen', async () => {
  const view = await render(
    <EmailVerificationPending email="a@b.com" password="pw" sentAt={Date.now()} onChangeEmail={jest.fn()} />
  );
  fireEvent.press(view.getByText('Forgot your password?'));
  expect(mockRouterPush).toHaveBeenCalledWith('/(auth)/forgot-password');
});
