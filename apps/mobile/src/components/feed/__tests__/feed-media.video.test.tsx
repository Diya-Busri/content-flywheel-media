/// <reference types="jest" />
import { act, render } from '@testing-library/react-native';

import type { VideoPlayerStatus } from 'expo-video';

// expo-video's real module fails at import time in this Jest environment
// (its native module throws even before any component renders — a
// pre-existing constraint, not introduced by Task 4.3). Mocked at the
// module boundary so VideoMedia's own React-level rendering logic (status
// overlays, mute/pause controls, variant gating) can still be verified
// without touching real native playback, which remains untestable here
// and is not what this suite claims to cover.
//
// The mock player is a minimal event emitter so the mocked useEvent below
// can subscribe to it exactly the way the real expo/useEvent hook
// subscribes to a real VideoPlayer's statusChange event — this is what
// lets a test drive status transitions (loading -> error -> readyToPlay)
// and observe VideoMedia's UI actually react, not just render once.
//
// Everything the two jest.mock() factories below need is either declared
// inside the factory itself or required lazily via require() — jest hoists
// jest.mock() above imports and forbids referencing other top-level
// bindings, with one exception: variables prefixed "mock" (case
// insensitive), which is why the shared player registry is named
// mockCreatePlayer/mockLastPlayer rather than createPlayer/lastPlayer.

// Populated by the mocked useVideoPlayer below every time VideoMedia
// constructs a player — tests read this right after render() to drive
// status transitions via setStatus().
let mockLastPlayer: ReturnType<typeof mockCreatePlayer> | null = null;

function mockCreatePlayer() {
  const listeners: ((payload: { status: VideoPlayerStatus }) => void)[] = [];
  const player = {
    loop: false,
    muted: false,
    status: 'idle' as VideoPlayerStatus,
    play: jest.fn(),
    pause: jest.fn(),
    replace: jest.fn(),
    addListener: (_event: string, cb: (payload: { status: VideoPlayerStatus }) => void) => {
      listeners.push(cb);
      return { remove: () => listeners.splice(listeners.indexOf(cb), 1) };
    },
    setStatus: (status: VideoPlayerStatus) => {
      player.status = status;
      listeners.forEach((cb) => cb({ status }));
    },
  };
  return player;
}

// jest.mock() factories can't reference top-level imports (only "mock"-
// prefixed bindings or values pulled in lazily), so React itself is
// require()'d inside each factory rather than imported normally at the
// top of the file — the standard, documented way to satisfy Jest's
// hoisting rules here, not an accidental require()-style import.
/* eslint-disable @typescript-eslint/no-require-imports */

jest.mock('expo-video', () => ({
  useVideoPlayer: (_source: unknown, setup?: (p: ReturnType<typeof mockCreatePlayer>) => void) => {
    const { useMemo } = require('react');
    const player = useMemo(() => {
      const p = mockCreatePlayer();
      setup?.(p);
      return p;
      // Deliberately empty deps: mirrors real useVideoPlayer, whose setup
      // callback runs exactly once at construction, not on every re-render.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    mockLastPlayer = player;
    return player;
  },
  VideoView: (props: Record<string, unknown>) => {
    const { createElement } = require('react');
    const { View } = require('react-native');
    return createElement(View, { testID: 'video-view', ...props });
  },
}));

jest.mock('expo', () => ({
  // expo-image (imported by feed-media.tsx alongside expo-video) also
  // pulls from 'expo' at import time, so this mock preserves everything
  // else via requireActual and overrides only useEvent — replacing the
  // whole module the way expo-video's mock above does would break
  // expo-image's own native-module lookups.
  ...jest.requireActual('expo'),
  useEvent: (
    emitter: ReturnType<typeof mockCreatePlayer>,
    eventName: string,
    initial: { status: VideoPlayerStatus }
  ) => {
    const { useEffect, useState } = require('react');
    const [value, setValue] = useState(initial);
    useEffect(() => {
      const sub = emitter.addListener(eventName, setValue);
      return () => sub.remove();
    }, [emitter, eventName]);
    return value;
  },
}));

/* eslint-enable @typescript-eslint/no-require-imports */

// eslint-disable-next-line import/first -- must follow the jest.mock calls above
import { VideoMedia } from '../feed-media';

beforeEach(() => {
  mockLastPlayer = null;
});

test('card variant (default) never renders fullscreen-only controls', async () => {
  const view = await render(
    <VideoMedia url="https://example.com/v.mp4" posterUrl={null} aspectRatio={16 / 9} isActive={false} />
  );
  expect(view.queryByLabelText('Unmute video')).toBeNull();
  expect(view.queryByLabelText('Mute video')).toBeNull();
  expect(view.queryByLabelText('Pause video')).toBeNull();
  expect(view.queryByLabelText('Play video')).toBeNull();
  expect(view.queryByLabelText('Retry loading video')).toBeNull();
});

test('card variant renders no loading/error overlay even while the player is loading or errored', async () => {
  const view = await render(
    <VideoMedia url="https://example.com/v.mp4" posterUrl={null} aspectRatio={16 / 9} isActive={true} />
  );
  await act(async () => mockLastPlayer?.setStatus('loading'));
  expect(view.queryByLabelText('Retry loading video')).toBeNull();
  await act(async () => mockLastPlayer?.setStatus('error'));
  expect(view.queryByLabelText('Retry loading video')).toBeNull();
});

test('fullscreen variant shows a loading indicator while the player status is loading, not before', async () => {
  const view = await render(
    <VideoMedia
      url="https://example.com/v.mp4"
      posterUrl={null}
      aspectRatio={16 / 9}
      isActive={true}
      variant="fullscreen"
    />
  );
  expect(view.queryByTestId('video-loading-indicator')).toBeNull();

  await act(async () => mockLastPlayer?.setStatus('loading'));
  expect(view.getByTestId('video-loading-indicator')).toBeTruthy();
  expect(view.queryByLabelText('Retry loading video')).toBeNull();
});

test('fullscreen variant replaces the loader with a clear failure state on error', async () => {
  const view = await render(
    <VideoMedia
      url="https://example.com/v.mp4"
      posterUrl={null}
      aspectRatio={16 / 9}
      isActive={true}
      variant="fullscreen"
    />
  );

  await act(async () => mockLastPlayer?.setStatus('loading'));
  expect(view.getByTestId('video-loading-indicator')).toBeTruthy();

  await act(async () => mockLastPlayer?.setStatus('error'));

  expect(view.queryByTestId('video-loading-indicator')).toBeNull();
  expect(view.getByLabelText('Retry loading video')).toBeTruthy();
  expect(view.getByText("Couldn't load — tap to retry")).toBeTruthy();
});

test('retrying the failure state invokes player.replace with the video url', async () => {
  const view = await render(
    <VideoMedia
      url="https://example.com/v.mp4"
      posterUrl={null}
      aspectRatio={16 / 9}
      isActive={true}
      variant="fullscreen"
    />
  );

  await act(async () => mockLastPlayer?.setStatus('error'));
  const retryButton = view.getByLabelText('Retry loading video');
  await act(async () => {
    retryButton.props.onClick?.() ?? retryButton.props.onPress?.();
  });

  expect(mockLastPlayer?.replace).toHaveBeenCalledWith('https://example.com/v.mp4');
});

test('the failure state clears once the player subsequently becomes ready', async () => {
  const view = await render(
    <VideoMedia
      url="https://example.com/v.mp4"
      posterUrl={null}
      aspectRatio={16 / 9}
      isActive={true}
      variant="fullscreen"
    />
  );

  await act(async () => mockLastPlayer?.setStatus('error'));
  expect(view.getByLabelText('Retry loading video')).toBeTruthy();

  await act(async () => mockLastPlayer?.setStatus('readyToPlay'));
  expect(view.queryByLabelText('Retry loading video')).toBeNull();
});

test('fullscreen variant renders an audio control defaulting to unmuted (plays with sound)', async () => {
  const view = await render(
    <VideoMedia
      url="https://example.com/v.mp4"
      posterUrl={null}
      aspectRatio={16 / 9}
      isActive={true}
      variant="fullscreen"
    />
  );
  // The immersive feed plays with sound by default, so the control offers to
  // Mute (not Unmute).
  expect(view.getByLabelText('Mute video')).toBeTruthy();
});

test('fullscreen variant with no url falls back to the poster, same as card variant, with no controls', async () => {
  const view = await render(
    <VideoMedia
      url={null}
      posterUrl="https://example.com/poster.jpg"
      aspectRatio={16 / 9}
      isActive={true}
      variant="fullscreen"
    />
  );
  expect(view.queryByLabelText('Unmute video')).toBeNull();
  expect(view.queryByLabelText('Retry loading video')).toBeNull();
});
