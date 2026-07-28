/// <reference types="jest" />
import { Alert } from 'react-native';

import { notifyLikeWriteFailed, resetLikeWriteFailedAlertForTests } from '../notify-like-failed';

describe('notifyLikeWriteFailed', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetLikeWriteFailedAlertForTests();
  });

  it('shows a single like-failure alert', () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});

    notifyLikeWriteFailed();

    expect(alertSpy).toHaveBeenCalledTimes(1);
    expect(alertSpy).toHaveBeenCalledWith(
      "Couldn't save your like",
      'Please try again.',
      expect.any(Array),
      expect.any(Object)
    );
  });

  it('suppresses further alerts while one is still visible (avoids duplicate feedback)', () => {
    // Mock never dismisses, so the guard stays set across the rapid calls.
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});

    notifyLikeWriteFailed();
    notifyLikeWriteFailed();
    notifyLikeWriteFailed();

    expect(alertSpy).toHaveBeenCalledTimes(1);
  });

  it('shows again once the previous alert has been dismissed', () => {
    // Mock invokes the OK button's onPress, simulating the user dismissing
    // the alert, which resets the de-dupe guard.
    const alertSpy = jest
      .spyOn(Alert, 'alert')
      .mockImplementation((_title, _message, buttons) => {
        buttons?.[0]?.onPress?.();
      });

    notifyLikeWriteFailed();
    notifyLikeWriteFailed();

    expect(alertSpy).toHaveBeenCalledTimes(2);
  });
});
