import { Ionicons } from '@expo/vector-icons';
import type { FeedItem } from '@feedforward/shared';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { stashFeedItem } from '@/lib/feed-item-handoff';

type TileContent = { thumbUrl: string | null; isVideo: boolean; text: string };

/**
 * Reduce a feed item of any kind to what a compact grid tile needs: a
 * thumbnail (when the item carries media) or a short text snippet, plus
 * whether the media is a video (for the play badge). Posts and progress
 * updates can carry media; the other kinds are text-first, so they always
 * fall back to a text tile.
 */
function describe(item: FeedItem): TileContent {
  switch (item.kind) {
    case 'post': {
      const first = item.post.media[0] ?? null;
      return {
        thumbUrl: first ? (first.poster_url ?? first.url) : null,
        isVideo: first?.media_type === 'video',
        text: item.post.caption ?? '',
      };
    }
    case 'progress_update': {
      const first = item.progress_update.media[0] ?? null;
      return {
        thumbUrl: first ? (first.poster_url ?? first.url) : null,
        isVideo: first?.media_type === 'video',
        text: item.progress_update.body,
      };
    }
    case 'recommendation':
      return { thumbUrl: null, isVideo: false, text: item.recommendation.title };
    case 'opportunity':
      return { thumbUrl: null, isVideo: false, text: item.opportunity.title };
    case 'help_request':
      return { thumbUrl: null, isVideo: false, text: item.help_request.title };
    case 'poll':
      return { thumbUrl: null, isVideo: false, text: item.poll.question };
    case 'offer':
      return { thumbUrl: null, isVideo: false, text: item.offer.title };
    default:
      return { thumbUrl: null, isVideo: false, text: '' };
  }
}

/**
 * One square tile in the profile's browse grid. Media items show their
 * thumbnail (with a play badge for video); text-first items show a snippet
 * on a plain surface. Tapping opens the item's full detail (the whole card
 * plus its actions) — the item is handed over in memory so the detail screen
 * needs no re-fetch.
 */
export function ProfileGridTile({ item }: { item: FeedItem }) {
  const theme = useTheme();
  const { thumbUrl, isVideo, text } = describe(item);

  const openDetail = () => {
    stashFeedItem(item);
    router.push(`/post/${item.id}`);
  };

  return (
    <View style={styles.cell}>
      <Pressable
        onPress={openDetail}
        accessibilityRole="button"
        accessibilityLabel={text ? text.slice(0, 80) : 'Open post'}
        style={({ pressed }) => [
          styles.tile,
          { backgroundColor: theme.backgroundElevated, opacity: pressed ? 0.85 : 1 },
        ]}>
        {thumbUrl ? (
          <>
            <Image source={{ uri: thumbUrl }} style={styles.media} contentFit="cover" />
            {isVideo ? (
              <View style={styles.playBadge}>
                <Ionicons name="play" size={13} color="#fff" />
              </View>
            ) : null}
          </>
        ) : (
          <View style={styles.textTile}>
            <ThemedText type="small" numberOfLines={6}>
              {text || 'Post'}
            </ThemedText>
          </View>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  // FlashList sizes each cell to the column width (numColumns=2); the padding
  // becomes the gutter between tiles and the outer margin.
  cell: {
    flex: 1,
    padding: Spacing.one,
  },
  tile: {
    flex: 1,
    aspectRatio: 1,
    borderRadius: Radius.md,
    overflow: 'hidden',
  },
  media: {
    width: '100%',
    height: '100%',
  },
  playBadge: {
    position: 'absolute',
    top: Spacing.two,
    right: Spacing.two,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  textTile: {
    flex: 1,
    padding: Spacing.two,
  },
});
