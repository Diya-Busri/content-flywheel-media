/// <reference types="jest" />
import { render } from '@testing-library/react-native';

jest.mock('@feedforward/shared', () => {
  const actual = jest.requireActual('@feedforward/shared');
  return {
    ...actual,
    isFeatureEnabled: (flag: string) => (flag === 'post_purposes_v1' ? false : actual.isFeatureEnabled(flag)),
  };
});

// eslint-disable-next-line import/first -- must follow the jest.mock call above
import { PurposeBadge } from '../purpose-badge';

test('renders nothing when post_purposes_v1 is disabled, even with a valid purpose set', async () => {
  const view = await render(<PurposeBadge purpose="milestone" />);
  expect(view.toJSON()).toBeNull();
  expect(view.queryByText('Milestone')).toBeNull();
});
