/// <reference types="jest" />
import { fireEvent, render } from '@testing-library/react-native';

// Onboarding redesign, Task 1 — no test existed for this screen before
// this task. Covers the two exits: Continue into the existing goal-setup
// flow (untouched), and Skip, which mirrors intent-setup.tsx's own skip
// semantics (completeGoalOnboarding then back()).

const mockPush = jest.fn();
const mockBack = jest.fn();
const mockCompleteGoalOnboarding = jest.fn();

jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockPush(...args), back: () => mockBack() },
}));

jest.mock('@/lib/auth-context', () => ({
  useAuth: () => ({ completeGoalOnboarding: mockCompleteGoalOnboarding }),
}));

// eslint-disable-next-line import/first -- must follow the jest.mock calls above
import GoalWelcomeScreen from '../goal-welcome';

beforeEach(() => {
  jest.clearAllMocks();
  mockCompleteGoalOnboarding.mockResolvedValue({ ok: true });
});

test('shows welcome copy explaining Zolop before asking anything', async () => {
  const view = await render(<GoalWelcomeScreen />);
  expect(view.getByText('Welcome to Zolop')).toBeTruthy();
  expect(
    view.getByText(/Zolop is where people share what they're building, learning, creating/)
  ).toBeTruthy();
});

test('Continue navigates to goal-setup without completing onboarding', async () => {
  const view = await render(<GoalWelcomeScreen />);
  await fireEvent.press(view.getByText('Continue'));

  expect(mockPush).toHaveBeenCalledWith('/goal-setup');
  expect(mockCompleteGoalOnboarding).not.toHaveBeenCalled();
});

test('Skip completes onboarding and returns to where the banner was pushed from', async () => {
  const view = await render(<GoalWelcomeScreen />);
  await fireEvent.press(view.getByText('Skip for now'));

  expect(mockCompleteGoalOnboarding).toHaveBeenCalledTimes(1);
  expect(mockBack).toHaveBeenCalledTimes(1);
});
