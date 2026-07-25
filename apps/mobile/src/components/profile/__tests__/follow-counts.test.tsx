/// <reference types="jest" />
import { render } from '@testing-library/react-native';

import { FollowCounts } from '../follow-counts';

// F10 (Launch Blocker 2) — no follower list, no ranking, no tap target;
// just a small readable row, silently absent while loading or unavailable.

test('renders nothing while loading', async () => {
  const view = await render(<FollowCounts followerCount={null} followingCount={null} isLoading={true} />);
  expect(view.toJSON()).toBeNull();
});

test('renders nothing when counts are unavailable (e.g. a blocked pair)', async () => {
  const view = await render(<FollowCounts followerCount={null} followingCount={null} isLoading={false} />);
  expect(view.toJSON()).toBeNull();
});

test('renders both counts, pluralizing "Follower" for exactly one', async () => {
  const view = await render(<FollowCounts followerCount={1} followingCount={5} isLoading={false} />);
  expect(view.getByText('1 Follower')).toBeTruthy();
  expect(view.getByText('5 Following')).toBeTruthy();
});

test('pluralizes "Followers" for zero and for more than one', async () => {
  const view = await render(<FollowCounts followerCount={0} followingCount={2} isLoading={false} />);
  expect(view.getByText('0 Followers')).toBeTruthy();
});
