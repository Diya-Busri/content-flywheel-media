/// <reference types="jest" />
import { render } from '@testing-library/react-native';

import { AccountModeBadge } from '../account-mode-badge';

test('renders nothing for personal mode', async () => {
  const view = await render(<AccountModeBadge mode="personal" />);
  expect(view.toJSON()).toBeNull();
});

test('renders the canonical label "Creator" for creator mode', async () => {
  const view = await render(<AccountModeBadge mode="creator" />);
  expect(view.getByText('Creator')).toBeTruthy();
  expect(view.queryByText('creator')).toBeNull();
});

test('renders the canonical label "Business" for business mode', async () => {
  const view = await render(<AccountModeBadge mode="business" />);
  expect(view.getByText('Business')).toBeTruthy();
  expect(view.queryByText('business')).toBeNull();
});
