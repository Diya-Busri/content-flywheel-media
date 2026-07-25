/// <reference types="jest" />
import { renderHook } from '@testing-library/react-native';
import { Alert } from 'react-native';

import { useConfirmDiscard } from '../use-confirm-discard';

// F3 (Year 1.5 frontend audit) — direct unit coverage of the shared
// discard-confirmation hook every composer wires in. Captures the
// beforeRemove listener registered via useNavigation().addListener and
// fires it manually, the same way React Navigation itself would when the
// user taps back.

type BeforeRemoveEvent = { preventDefault: () => void; data: { action: { type: string } } };

let capturedListener: ((e: BeforeRemoveEvent) => void) | null = null;
const mockAddListener = jest.fn((event: string, listener: (e: BeforeRemoveEvent) => void) => {
  if (event === 'beforeRemove') capturedListener = listener;
  return () => {};
});
const mockDispatch = jest.fn();

jest.mock('expo-router', () => ({
  useNavigation: () => ({ addListener: mockAddListener, dispatch: mockDispatch }),
}));

beforeEach(() => {
  jest.clearAllMocks();
  capturedListener = null;
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

test('does nothing when there are no unsaved changes', async () => {
  await renderHook(() => useConfirmDiscard(false));
  const preventDefault = jest.fn();
  capturedListener?.({ preventDefault, data: { action: { type: 'GO_BACK' } } });
  expect(preventDefault).not.toHaveBeenCalled();
  expect(Alert.alert).not.toHaveBeenCalled();
});

test('prevents navigation and prompts to confirm when there are unsaved changes', async () => {
  await renderHook(() => useConfirmDiscard(true));
  const preventDefault = jest.fn();
  const action = { type: 'GO_BACK' };
  capturedListener?.({ preventDefault, data: { action } });

  expect(preventDefault).toHaveBeenCalledTimes(1);
  expect(Alert.alert).toHaveBeenCalledTimes(1);
  expect(mockDispatch).not.toHaveBeenCalled();
});

test('dispatches the original navigation action when the user confirms Discard', async () => {
  await renderHook(() => useConfirmDiscard(true));
  const preventDefault = jest.fn();
  const action = { type: 'GO_BACK' };
  capturedListener?.({ preventDefault, data: { action } });

  const alertCall = (Alert.alert as jest.Mock).mock.calls[0];
  const buttons = alertCall[2] as { text: string; onPress?: () => void }[];
  const discardButton = buttons.find((b) => b.text === 'Discard');
  discardButton?.onPress?.();

  expect(mockDispatch).toHaveBeenCalledWith(action);
});
