import type { FeedProgressUpdateMedia } from '@feedforward/shared';
import { StyleSheet, View } from 'react-native';

import { Spacing } from '@/constants/theme';

import { CarouselMedia, SingleImageMedia, VideoMedia } from './feed-media';

const DEFAULT_ASPECT_RATIO = 4 / 5;

/**
 * Unlike FeedMedia, a progress update carries no `format` classification
 * — it's just zero or more media items, since (unlike a Post) it can be
 * text-only. Reuses feed-media.tsx's exported rendering pieces directly:
 * progress_update_media is structurally identical to post_media, so
 * there is no signed-URL/rendering logic to duplicate here.
 */
export function ProgressUpdateMedia({ media, isActive }: { media: FeedProgressUpdateMedia[]; isActive: boolean }) {
  if (media.length === 0) return null;

  if (media.length > 1) {
    return (
      <View style={styles.wrapper}>
        <CarouselMedia media={media} />
      </View>
    );
  }

  const item = media[0];
  const aspectRatio = item.width && item.height ? item.width / item.height : DEFAULT_ASPECT_RATIO;

  return (
    <View style={styles.wrapper}>
      {item.media_type === 'video' ? (
        <VideoMedia url={item.url} posterUrl={item.poster_url} aspectRatio={aspectRatio} isActive={isActive} />
      ) : (
        <SingleImageMedia url={item.url} id={item.id} aspectRatio={aspectRatio} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    marginTop: Spacing.two,
  },
});
