import { isFeatureEnabled } from '@feedforward/shared';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { FeedModeSwitcher, type FeedMode } from '@/components/feed/feed-mode-switcher';
import { FeedScreen } from '@/components/feed/feed-screen';
import { VideoFeedScreen } from '@/components/feed/video-feed-screen';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';

const HOME_FEED_MODES = isFeatureEnabled('home_feed_modes_v1');

// FeedProvider now wraps the whole tab navigator (see (tabs)/_layout.tsx),
// not just this screen — lets other tabs (e.g. Create) trigger a targeted
// refresh() after an action, without this screen remounting.
//
// Coexistence Home: with home_feed_modes_v1 off, Home is exactly the card
// FeedScreen as before. With it on, Home is the single owning screen for the
// Discover (immersive) and Following (card) modes.
export default function HomeScreen() {
  if (!HOME_FEED_MODES) {
    return <FeedScreen />;
  }
  return <CoexistenceHome />;
}

function CoexistenceHome() {
  // Development default only. The launch default (Discover vs Following) is a
  // deferred product rollout decision; this slice does not depend on it.
  const [mode, setMode] = useState<FeedMode>('following');

  // Slice 2A — immersive frame. In Discover mode the feed fills edge-to-edge
  // and the switcher floats over it (immersive), rather than sitting in a bar
  // that boxes the video below it. Following mode keeps the bar (it is not an
  // immersive surface). The VideoFeedCard's internal layout is untouched here
  // (that's Slice 2B); content-dependent polish (scrim/readability/feel) is
  // deferred until real video content exists.
  if (mode === 'discover') {
    return (
      <ThemedView style={styles.flex}>
        <VideoFeedScreen asMode />
        <DiscoverSwitcherOverlay value={mode} onChange={setMode} />
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView edges={['top']}>
        <FeedModeSwitcher value={mode} onChange={setMode} />
      </SafeAreaView>
      <View style={styles.flex}>
        <FeedScreen asMode />
      </View>
    </ThemedView>
  );
}

function DiscoverSwitcherOverlay({ value, onChange }: { value: FeedMode; onChange: (mode: FeedMode) => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.switcherOverlay, { top: insets.top + Spacing.two }]} pointerEvents="box-none">
      <FeedModeSwitcher value={value} onChange={onChange} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  switcherOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
});
