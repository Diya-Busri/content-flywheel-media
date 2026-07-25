/// <reference types="jest" />
import { render } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { OfflineNotice } from '../offline-notice';

// F8 (Year 1.5 frontend audit) — no test existed for this component
// before F8. It previously rendered without ever announcing itself to a
// screen reader, so a screen-reader user had no signal that connectivity
// was lost unless they happened to explore the screen and land on it.

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => new Proxy({}, { get: () => '#000000' }),
}));

test('announces the default message on mount', async () => {
  const announceSpy = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
  await render(<OfflineNotice />);
  expect(announceSpy).toHaveBeenCalledWith("You're offline. Connect to the internet to publish.");
});

test('announces a custom message when one is passed', async () => {
  const announceSpy = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
  await render(<OfflineNotice message="You're offline. Connect to the internet to join." />);
  expect(announceSpy).toHaveBeenCalledWith("You're offline. Connect to the internet to join.");
});
