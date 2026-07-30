/// <reference types="jest" />
import type { Engageable } from '@feedforward/shared';
import { render } from '@testing-library/react-native';

import { EngagementRow } from '../engagement-row';

// F8 (Year 1.5 frontend audit) — no test existed for this component
// before F8. Share and bookmark had no accessibilityLabel at all (bookmark
// had no visible text either — completely opaque to a screen reader), and
// like had no accessibilityState to convey its toggled state.

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => new Proxy({}, { get: () => '#000000' }),
}));

const BASE_POST: Engageable = {
  id: 'post-1',
  like_count: 3,
  comment_count: 2,
  bookmark_count: 0,
  share_count: 1,
  liked: false,
  bookmarked: false,
};

const noop = () => {};

test('the like button is labeled and its accessibilityState reflects liked', async () => {
  const view = await render(
    <EngagementRow post={{ ...BASE_POST, liked: true }} onToggleLike={noop} onToggleBookmark={noop} onShare={noop} onPressComments={noop} />
  );
  const button = view.getByLabelText('Uncheer. 3 cheers.');
  expect(button.props.accessibilityState.selected).toBe(true);
});

test('the share button is labeled with its count', async () => {
  const view = await render(
    <EngagementRow post={BASE_POST} onToggleLike={noop} onToggleBookmark={noop} onShare={noop} onPressComments={noop} />
  );
  expect(view.getByLabelText('Share. 1 share.')).toBeTruthy();
});

test('the bookmark button is labeled and its accessibilityState reflects bookmarked', async () => {
  const view = await render(
    <EngagementRow
      post={{ ...BASE_POST, bookmarked: true }}
      onToggleLike={noop}
      onToggleBookmark={noop}
      onShare={noop}
      onPressComments={noop}
    />
  );
  const button = view.getByLabelText('Saved');
  expect(button.props.accessibilityState.selected).toBe(true);
});
