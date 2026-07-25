import { isFeatureEnabled } from '@feedforward/shared';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { StatusBar } from 'react-native';

import { VideoFeedScreen } from '@/components/feed/video-feed-screen';

const VIDEO_FEED_ENABLED = isFeatureEnabled('video_feed_v1');

/**
 * The dedicated full-screen video feed's route (Task 4.3). Not linked
 * from any tab, button, or existing screen yet — Task 4.4 owns that
 * discoverability decision. Reachable only by direct navigation (e.g.
 * router.push('/video-feed') from a future entry point, or a deep link),
 * and even then gated by video_feed_v1: with the flag off, navigating
 * here redirects straight back rather than rendering anything.
 */
export default function VideoFeedRoute() {
  useEffect(() => {
    if (!VIDEO_FEED_ENABLED) {
      router.replace('/(tabs)');
    }
  }, []);

  if (!VIDEO_FEED_ENABLED) {
    return null;
  }

  return (
    <>
      <StatusBar barStyle="light-content" />
      <VideoFeedScreen />
    </>
  );
}
