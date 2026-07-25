/// <reference types="jest" />
import { render } from '@testing-library/react-native';

// Static per-file mock of post_purposes_v1 — same pattern used for
// video_feed_v1 in discover.video-feed-entry-enabled.test.tsx, rather
// than one file flipping the mock between tests. The flag-disabled case
// lives in purpose-badge.flag-disabled.test.tsx.
jest.mock('@feedforward/shared', () => {
  const actual = jest.requireActual('@feedforward/shared');
  return {
    ...actual,
    isFeatureEnabled: (flag: string) => (flag === 'post_purposes_v1' ? true : actual.isFeatureEnabled(flag)),
  };
});

// eslint-disable-next-line import/first -- must follow the jest.mock call above
import { PurposeBadge } from '../purpose-badge';

test('renders the canonical label for a set purpose, not the raw slug', async () => {
  const view = await render(<PurposeBadge purpose="milestone" />);
  expect(view.getByText('Milestone')).toBeTruthy();
  expect(view.queryByText('milestone')).toBeNull();
});

test('renders the correct label for each of the five canonical purposes', async () => {
  const expected: Record<string, string> = {
    idea: 'Idea',
    update: 'Update',
    milestone: 'Milestone',
    question: 'Question',
    showcase: 'Showcase',
  };
  for (const [slug, label] of Object.entries(expected)) {
    const view = await render(<PurposeBadge purpose={slug as never} />);
    expect(view.getByText(label)).toBeTruthy();
  }
});

test('renders nothing when purpose is null', async () => {
  const view = await render(<PurposeBadge purpose={null} />);
  expect(view.toJSON()).toBeNull();
});
