import { isFeatureEnabled } from '@feedforward/shared';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FeedModeSwitcher, type FeedMode } from '@/components/feed/feed-mode-switcher';
import { FeedScreen } from '@/components/feed/feed-screen';
import { VideoFeedScreen } from '@/components/feed/video-feed-screen';
import { ThemedView } from '@/components/themed-view';

const HOME_FEED_MODES = isFeatureEnabled('home_feed_modes_v1');

// FeedProvider now wraps the whole tab navigator (see (tabs)/_layout.tsx),
// not just this screen — lets other tabs (e.g. Create) trigger a targeted
// refresh() after an action, without this screen remounting.
//
// Coexistence Home (Slice 1): with home_feed_modes_v1 off, Home is exactly
// the card FeedScreen as before. With it on, Home becomes the single owning
// screen — it owns the mode state + the FeedModeSwitcher and renders Following
// (card) or Discover (immersive) as a mode child. Shared responsibilities
// (refresh/analytics/loading/animation/persistence) are deliberately NOT
// consolidated here yet; this slice only establishes ownership.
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

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView edges={['top']}>
        <FeedModeSwitcher value={mode} onChange={setMode} />
      </SafeAreaView>
      <View style={styles.flex}>
        {mode === 'following' ? <FeedScreen asMode /> : <VideoFeedScreen asMode />}
      </View>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
});
