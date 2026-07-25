/// <reference types="jest" />
import { render } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { PublishSuccessNotice } from '../publish-success-notice';

// F8 (Year 1.5 frontend audit) — no test existed for this component
// before F8. It previously rendered without ever announcing itself to a
// screen reader, so a screen-reader user got no "it worked" signal beyond
// the visual checkmark/text.

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => new Proxy({}, { get: () => '#000000' }),
}));

test('announces the message on mount', async () => {
  const announceSpy = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
  await render(<PublishSuccessNotice message="Posted!" />);
  expect(announceSpy).toHaveBeenCalledWith('Posted!');
});
