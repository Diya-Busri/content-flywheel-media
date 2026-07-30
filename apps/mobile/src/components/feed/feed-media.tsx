import { Ionicons } from '@expo/vector-icons';
import type { FeedPost } from '@feedforward/shared';
import { useEvent } from 'expo';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Dimensions, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';

import { ThemedText } from '@/components/themed-text';
import { FeedCardInset, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const SCREEN_WIDTH = Dimensions.get('window').width;
// The card now insets from the screen edge (FeedCardInset, see FeedItemCard)
// and adds its own internal padding (Spacing.four), so media fits the space
// left after both.
const MEDIA_WIDTH = SCREEN_WIDTH - FeedCardInset * 2 - Spacing.four * 2;
const DEFAULT_ASPECT_RATIO = 4 / 5;

/**
 * Renders a post's media by format. `isActive` gates video playback — the
 * caller (FeedScreen, via FlashList's onViewableItemsChanged) is the only
 * thing that knows which card is actually on screen, so autoplay/pause
 * logic lives here but is driven from outside, never from this
 * component's own visibility guess.
 */
export function FeedMedia({ post, isActive }: { post: FeedPost; isActive: boolean }) {
  if (post.format === 'text' || post.media.length === 0) {
    return <TextPostBackground caption={post.caption} />;
  }

  if (post.format === 'carousel') {
    return <CarouselMedia media={post.media} />;
  }

  const item = post.media[0];
  const aspectRatio = item.width && item.height ? item.width / item.height : DEFAULT_ASPECT_RATIO;

  if (post.format === 'video') {
    return <VideoMedia url={item.url} posterUrl={item.poster_url} aspectRatio={aspectRatio} isActive={isActive} />;
  }

  return <SingleImageMedia url={item.url} id={item.id} aspectRatio={aspectRatio} />;
}

/**
 * A single image block — extracted so ProgressUpdateMedia can reuse it
 * directly (progress_update_media has the exact same shape as post_media)
 * instead of duplicating the signed-URL-driven rendering logic.
 */
export function SingleImageMedia({ url, id, aspectRatio }: { url: string | null; id: string; aspectRatio: number }) {
  const theme = useTheme();
  return (
    <View style={[styles.mediaContainer, { aspectRatio, backgroundColor: theme.backgroundElement }]}>
      {url ? (
        <Image
          source={{ uri: url }}
          style={styles.fill}
          contentFit="cover"
          transition={150}
          cachePolicy="memory-disk"
          recyclingKey={id}
        />
      ) : null}
    </View>
  );
}

/** Exported so ProgressUpdateMedia can reuse it directly for 2+ media
 * items — see SingleImageMedia's comment for why this is safe to share. */
export function CarouselMedia({ media }: { media: FeedPost['media'] }) {
  const theme = useTheme();
  const [activeIndex, setActiveIndex] = useState(0);
  const first = media[0];
  const aspectRatio = first?.width && first?.height ? first.width / first.height : DEFAULT_ASPECT_RATIO;

  return (
    <View>
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(event) => {
          const index = Math.round(event.nativeEvent.contentOffset.x / MEDIA_WIDTH);
          setActiveIndex(index);
        }}>
        {media.map((item) => (
          <View
            key={item.id}
            style={[styles.mediaContainer, styles.carouselItem, { aspectRatio, backgroundColor: theme.backgroundElement }]}>
            {item.url ? (
              <Image
                source={{ uri: item.url }}
                style={styles.fill}
                contentFit="cover"
                transition={150}
                cachePolicy="memory-disk"
                recyclingKey={item.id}
              />
            ) : null}
          </View>
        ))}
      </ScrollView>
      {media.length > 1 ? (
        <View style={styles.dots}>
          {media.map((item, index) => (
            <View
              key={item.id}
              style={[
                styles.dot,
                { backgroundColor: index === activeIndex ? theme.accent : theme.border },
              ]}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

/**
 * Exported so ProgressUpdateMedia can reuse it directly — see
 * SingleImageMedia's comment for why this is safe to share.
 *
 * `variant` defaults to `'card'`, which is byte-for-byte today's existing
 * behavior (always muted, no tap handling, no buffering/failure overlay) —
 * every pre-Task-4.3 call site omits this prop entirely, so nothing about
 * the Home feed or profile feed changes. `'fullscreen'` (Task 4.3, the
 * dedicated video feed screen) adds three things on top of the same
 * isActive-gated playback: tap-to-pause (local state, reset whenever this
 * item (re)becomes active — scrolling back to a video resumes autoplay
 * rather than staying stuck paused from an earlier tap), a mute/unmute
 * button (local state, starts muted), and a status-driven loading/failure
 * overlay (via expo-video's statusChange event, retry re-invokes
 * player.replace(url)).
 */
export function VideoMedia({
  url,
  posterUrl,
  aspectRatio,
  isActive,
  variant = 'card',
}: {
  url: string | null;
  posterUrl: string | null;
  aspectRatio: number;
  isActive: boolean;
  variant?: 'card' | 'fullscreen';
}) {
  const theme = useTheme();
  const [isPaused, setIsPaused] = useState(false);
  // The immersive full-screen feed plays with sound (you came to watch);
  // inline card autoplay stays muted, the platform-standard behaviour.
  const [isMuted, setIsMuted] = useState(variant !== 'fullscreen');
  // Resets isPaused whenever this item transitions into becoming active —
  // "adjusting state during rendering" (see the React docs on when this
  // replaces an effect) rather than an effect calling setState, since
  // there's nothing external to synchronize here, only a derived reset.
  const [prevIsActive, setPrevIsActive] = useState(isActive);
  if (isActive !== prevIsActive) {
    setPrevIsActive(isActive);
    if (isActive) setIsPaused(false);
  }

  const player = useVideoPlayer(url ?? '', (instance) => {
    instance.loop = true;
    instance.muted = variant !== 'fullscreen';
    instance.volume = 1;
    // 'doNotMix' puts the immersive feed on the iOS playback audio session,
    // so sound plays at full media volume (and in silent mode) rather than
    // the quiet ambient/ring level. Muted inline cards keep mixing so they
    // never interrupt the user's own audio.
    instance.audioMixingMode = variant === 'fullscreen' ? 'doNotMix' : 'mixWithOthers';
  });
  const { status } = useEvent(player, 'statusChange', { status: player.status });

  useEffect(() => {
    if (!url) return;
    if (isActive && !isPaused) {
      player.play();
    } else {
      player.pause();
    }
  }, [isActive, isPaused, player, url]);

  function toggleMute() {
    const next = !isMuted;
    // expo-video's VideoPlayer is a mutable native handle, not
    // React-managed state — instance.muted is already set this same way
    // inside useVideoPlayer's own setup callback above.
    player.muted = next;
    setIsMuted(next);
  }

  const containerStyle = [
    styles.mediaContainer,
    variant === 'fullscreen' ? styles.fullscreenContainer : { aspectRatio },
    { backgroundColor: theme.backgroundElement },
  ];

  if (!url) {
    return (
      <View style={containerStyle}>
        {posterUrl ? (
          <Image source={{ uri: posterUrl }} style={styles.fill} contentFit="cover" cachePolicy="memory-disk" />
        ) : null}
      </View>
    );
  }

  const media = (
    <View style={containerStyle}>
      {!isActive && posterUrl ? (
        <Image
          source={{ uri: posterUrl }}
          style={[styles.fill, styles.poster]}
          contentFit="cover"
          cachePolicy="memory-disk"
        />
      ) : null}
      <VideoView
        style={styles.fill}
        player={player}
        contentFit="cover"
        nativeControls={false}
        fullscreenOptions={{ enable: false }}
      />
      {variant === 'fullscreen' && status === 'loading' ? (
        <View style={styles.overlayCenter} pointerEvents="none" testID="video-loading-indicator">
          <ActivityIndicator size="small" color="#fff" />
        </View>
      ) : null}
      {variant === 'fullscreen' && status === 'error' ? (
        <View style={styles.overlayCenter}>
          <Pressable
            onPress={() => player.replace(url)}
            accessibilityRole="button"
            accessibilityLabel="Retry loading video"
            style={styles.retryButton}>
            <Ionicons name="refresh" size={22} color="#fff" />
            <ThemedText type="small" style={styles.retryText}>
              Couldn&apos;t load — tap to retry
            </ThemedText>
          </Pressable>
        </View>
      ) : null}
      {variant === 'fullscreen' && isPaused && status !== 'error' ? (
        <View style={styles.overlayCenter} pointerEvents="none">
          <Ionicons name="play" size={44} color="#fff" />
        </View>
      ) : null}
      {variant === 'fullscreen' ? (
        <Pressable
          onPress={toggleMute}
          accessibilityRole="button"
          accessibilityLabel={isMuted ? 'Unmute video' : 'Mute video'}
          hitSlop={8}
          style={styles.muteButton}>
          <Ionicons name={isMuted ? 'volume-mute' : 'volume-high'} size={20} color="#fff" />
        </Pressable>
      ) : null}
    </View>
  );

  if (variant === 'fullscreen') {
    return (
      <Pressable
        onPress={() => setIsPaused((paused) => !paused)}
        accessibilityRole="button"
        accessibilityLabel={isPaused ? 'Play video' : 'Pause video'}
        style={styles.fullscreenTapArea}>
        {media}
      </Pressable>
    );
  }

  return media;
}

export function TextPostBackground({ caption }: { caption: string | null }) {
  const theme = useTheme();
  return (
    <View style={[styles.textPost, { backgroundColor: theme.backgroundElement }]}>
      <ThemedText type="subtitle" style={styles.textPostCaption}>
        {caption}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  mediaContainer: {
    width: MEDIA_WIDTH,
    borderRadius: 16,
    overflow: 'hidden',
  },
  carouselItem: {
    marginRight: 0,
  },
  fill: {
    width: '100%',
    height: '100%',
  },
  poster: {
    position: 'absolute',
    zIndex: 1,
  },
  fullscreenContainer: {
    width: '100%',
    height: '100%',
    borderRadius: 0,
  },
  fullscreenTapArea: {
    width: '100%',
    height: '100%',
  },
  overlayCenter: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryButton: {
    alignItems: 'center',
    gap: Spacing.one,
  },
  retryText: {
    color: '#fff',
  },
  muteButton: {
    position: 'absolute',
    top: Spacing.four,
    right: Spacing.three,
    padding: Spacing.two,
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: Spacing.one,
    marginTop: Spacing.two,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  textPost: {
    width: MEDIA_WIDTH,
    // No min-height: the panel hugs its caption (always at least one line, so
    // it still reads as a deliberate rounded panel) instead of forcing a
    // cavern of empty tint around short posts — which the old 160 floor did,
    // made only louder by the white-card contrast.
    borderRadius: 16,
    padding: Spacing.three,
  },
  textPostCaption: {
    fontSize: 20,
    lineHeight: 28,
  },
});
