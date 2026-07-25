/// <reference types="jest" />
import { Alert, Platform } from 'react-native';

import { confirmDestructiveAction } from '../confirm-action';

const ORIGINAL_OS = Platform.OS;

// This RN jest environment's window shim has no `confirm` property at all
// (unlike a real browser/jsdom), so it's defined fresh as a plain mock
// before each test rather than jest.spyOn'd (which requires the property
// to already exist on the object).
beforeEach(() => {
  window.confirm = jest.fn();
});

afterEach(() => {
  Platform.OS = ORIGINAL_OS;
  jest.restoreAllMocks();
});

describe('on web', () => {
  beforeEach(() => {
    Platform.OS = 'web';
  });

  test('resolves true and never calls Alert.alert when window.confirm returns true', async () => {
    (window.confirm as jest.Mock).mockReturnValue(true);
    const alertSpy = jest.spyOn(Alert, 'alert');

    const result = await confirmDestructiveAction({ title: 'Remove avatar?' });

    expect(result).toBe(true);
    expect(window.confirm).toHaveBeenCalledTimes(1);
    expect(alertSpy).not.toHaveBeenCalled();
  });

  test('resolves false when window.confirm (cancel) returns false', async () => {
    (window.confirm as jest.Mock).mockReturnValue(false);

    const result = await confirmDestructiveAction({ title: 'Remove banner?' });

    expect(result).toBe(false);
  });

  test('includes the message alongside the title in the confirm text', async () => {
    (window.confirm as jest.Mock).mockReturnValue(true);

    await confirmDestructiveAction({ title: 'Remove avatar?', message: 'This cannot be undone.' });

    expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining('Remove avatar?'));
    expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining('This cannot be undone.'));
  });
});

describe.each(['ios', 'android'] as const)('on native (%s)', (os) => {
  beforeEach(() => {
    Platform.OS = os;
  });

  test('calls Alert.alert (never window.confirm) and resolves true when the destructive button is pressed', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
      const destructiveButton = buttons?.find((b) => b.style === 'destructive');
      destructiveButton?.onPress?.();
    });

    const result = await confirmDestructiveAction({ title: 'Remove avatar?' });

    expect(result).toBe(true);
    expect(alertSpy).toHaveBeenCalledTimes(1);
    expect(window.confirm).not.toHaveBeenCalled();
  });

  test('resolves false when the cancel button is pressed', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
      const cancelButton = buttons?.find((b) => b.style === 'cancel');
      cancelButton?.onPress?.();
    });

    const result = await confirmDestructiveAction({ title: 'Remove banner?' });

    expect(result).toBe(false);
  });

  test('resolves false (never hangs) when dismissed without pressing a button', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, _buttons, options) => {
      options?.onDismiss?.();
    });

    const result = await confirmDestructiveAction({ title: 'Remove avatar?' });

    expect(result).toBe(false);
  });

  test('passes the title and message through to Alert.alert unchanged', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
      buttons?.find((b) => b.style === 'cancel')?.onPress?.();
    });

    await confirmDestructiveAction({ title: 'Remove avatar?', message: 'This cannot be undone.' });

    expect(alertSpy).toHaveBeenCalledWith(
      'Remove avatar?',
      'This cannot be undone.',
      expect.any(Array),
      expect.any(Object)
    );
  });
});
