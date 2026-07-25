/// <reference types="jest" />
import { fireEvent, render } from '@testing-library/react-native';
import { Text } from 'react-native';

import { ErrorBoundary } from '../error-boundary';

// F9 (Year 1.5 frontend audit) — the app's first error boundary. Before
// this, a render-time exception anywhere in the tree crashed the whole
// app with no recovery path.

jest.mock('@/hooks/use-color-scheme', () => ({
  useColorScheme: () => 'light',
}));

function Bomb({ shouldThrow }: { shouldThrow: boolean }) {
  if (shouldThrow) throw new Error('boom');
  return <Text>All good</Text>;
}

beforeEach(() => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  (console.error as jest.Mock).mockRestore();
});

test('renders children normally when nothing throws', async () => {
  const view = await render(
    <ErrorBoundary>
      <Bomb shouldThrow={false} />
    </ErrorBoundary>
  );
  expect(view.getByText('All good')).toBeTruthy();
});

test('catches a render error and shows the fallback instead of crashing', async () => {
  const view = await render(
    <ErrorBoundary>
      <Bomb shouldThrow={true} />
    </ErrorBoundary>
  );
  expect(view.getByText('Something went wrong')).toBeTruthy();
  expect(view.queryByText('All good')).toBeNull();
});

test('pressing Try again resets the boundary and re-renders children', async () => {
  const view = await render(
    <ErrorBoundary>
      <Bomb shouldThrow={true} />
    </ErrorBoundary>
  );
  expect(view.getByText('Something went wrong')).toBeTruthy();

  // Swapping in now-safe children doesn't clear the fallback by itself —
  // the boundary's own hasError state persists across prop changes until
  // explicitly reset.
  await view.rerender(
    <ErrorBoundary>
      <Bomb shouldThrow={false} />
    </ErrorBoundary>
  );
  expect(view.getByText('Something went wrong')).toBeTruthy();

  await fireEvent.press(view.getByText('Try again'));

  expect(view.getByText('All good')).toBeTruthy();
});
