import type { FeedPost } from '@feedforward/shared';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Dimensions, ScrollView, StyleSheet, View } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const SCREEN_WIDTH = Dimensions.get('window').width;
const MEDIA_WIDTH = SCREEN_WIDTH - Spacing.four * 2;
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

/** Exported so ProgressUpdateMedia can reuse it directly — see
 * SingleImageMedia's comment for why this is safe to share. */
export function VideoMedia({
  url,
  posterUrl,
  aspectRatio,
  isActive,
}: {
  url: string | null;
  posterUrl: string | null;
  aspectRatio: number;
  isActive: boolean;
}) {
  const theme = useTheme();
  const player = useVideoPlayer(url ?? '', (instance) => {
    instance.loop = true;
    instance.muted = true;
  });

  useEffect(() => {
    if (!url) return;
    if (isActive) {
      player.play();
    } else {
      player.pause();
    }
  }, [isActive, player, url]);

  if (!url) {
    return (
      <View style={[styles.mediaContainer, { aspectRatio, backgroundColor: theme.backgroundElement }]}>
        {posterUrl ? (
          <Image source={{ uri: posterUrl }} style={styles.fill} contentFit="cover" cachePolicy="memory-disk" />
        ) : null}
      </View>
    );
  }

  return (
    <View style={[styles.mediaContainer, { aspectRatio, backgroundColor: theme.backgroundElement }]}>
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
    </View>
  );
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
    minHeight: 160,
    borderRadius: 16,
    padding: Spacing.four,
    justifyContent: 'center',
  },
  textPostCaption: {
    fontSize: 20,
    lineHeight: 28,
  },
});
