import { Ionicons } from '@expo/vector-icons';
import type { FeedPost } from '@feedforward/shared';
import { router } from 'expo-router';
import { Dimensions, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

import { VideoEngagementRail } from './video-engagement-rail';
import { VideoMedia } from './feed-media';

const SCREEN_HEIGHT = Dimensions.get('window').height;

/**
 * One full-screen item in the dedicated video feed (Task 4.3) — a
 * post-only counterpart to feed-card.tsx, laid out as a single
 * screen-height cell rather than a card, with author/caption/engagement
 * rendered as overlays instead of a header row and a row below the media.
 * Every mutation is delegated to useVideoFeed(), the same
 * caller-owns-the-hook posture feed-card.tsx already has toward
 * useFeed() — this component holds no like/bookmark/share state itself.
 */
export function VideoFeedCard({
  post,
  isActive,
  cellHeight = SCREEN_HEIGHT,
  asMode = false,
  onToggleLike,
  onToggleBookmark,
  onShare,
}: {
  post: FeedPost;
  isActive: boolean;
  cellHeight?: number;
  asMode?: boolean;
  onToggleLike: () => void;
  onToggleBookmark: () => void;
  onShare: () => void;
}) {
  const insets = useSafeAreaInsets();
  const item = post.media[0];

  return (
    <View style={[styles.cell, { height: cellHeight }]}>
      <VideoMedia
        url={item?.url ?? null}
        posterUrl={item?.poster_url ?? null}
        aspectRatio={1}
        isActive={isActive}
        variant="fullscreen"
      />

      {asMode ? null : (
        <View style={[styles.topBar, { paddingTop: insets.top + Spacing.two }]} pointerEvents="box-none">
          <Pressable
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Close video feed"
            hitSlop={8}
            style={styles.backButton}>
            <Ionicons name="close" size={26} color="#fff" />
          </Pressable>
        </View>
      )}

      <View style={[styles.bottomOverlay, { paddingBottom: insets.bottom + Spacing.four }]} pointerEvents="box-none">
        <View style={styles.authorRow}>
          <Pressable
            onPress={() => router.push(`/profile/${post.author.username}`)}
            accessibilityRole="button"
            accessibilityLabel={`View ${post.author.display_name ?? post.author.username}'s profile`}>
            <ThemedText type="smallBold" style={styles.lightText}>
              @{post.author.username}
            </ThemedText>
          </Pressable>
          {post.caption ? (
            <ThemedText type="default" style={[styles.lightText, styles.caption]} numberOfLines={3}>
              {post.caption}
            </ThemedText>
          ) : null}
        </View>

        <View style={styles.engagementWrapper}>
          <VideoEngagementRail
            post={post}
            onToggleLike={onToggleLike}
            onToggleBookmark={onToggleBookmark}
            onShare={onShare}
            onPressComments={() => router.push(`/comments/${post.id}`)}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  cell: {
    width: '100%',
    backgroundColor: '#000',
  },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: Spacing.three,
  },
  backButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.four,
    gap: Spacing.three,
  },
  authorRow: {
    flex: 1,
    gap: Spacing.one,
  },
  lightText: {
    color: '#fff',
  },
  caption: {
    marginTop: Spacing.one,
  },
  engagementWrapper: {
    alignItems: 'center',
  },
});
