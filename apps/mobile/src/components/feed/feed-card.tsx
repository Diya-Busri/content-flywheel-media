import type { FeedPost } from '@feedforward/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useNetworkStatus } from '@/hooks/use-network-status';
import { useFeed } from '@/lib/feed-context';
import { useLikeBookmark } from '@/lib/use-like-bookmark';

import { EngagementRow } from './engagement-row';
import { FeedItemHeader } from './feed-item-header';
import { FeedMedia } from './feed-media';
import { PurposeBadge } from './purpose-badge';

/**
 * Presentational. Like and Share delegate to useFeed() (Home-scoped
 * shared state — unchanged).
 *
 * T3 — Save (bookmark) is self-contained here (local optimistic state +
 * direct useLikeBookmark() calls), NOT useFeed().toggleBookmark: that
 * only tracks Home's items, so a post's Save silently no-opped off-Home
 * (profile/search). This is the Save-only fix — Like and Share stay on
 * useFeed() (out of T3's scope). Local Save state resyncs when a recycled
 * FlashList cell swaps in a different post (id change).
 */
export function FeedCard({
  post,
  isActive,
  onDeleted,
}: {
  post: FeedPost;
  isActive: boolean;
  onDeleted?: () => void;
}) {
  const { toggleLike, shareItem } = useFeed();
  const { bookmarkPost, unbookmarkPost } = useLikeBookmark();
  const { isOnline } = useNetworkStatus();
  const [bookmarked, setBookmarked] = useState(post.bookmarked);
  const [syncedId, setSyncedId] = useState(post.id);
  if (syncedId !== post.id) {
    setSyncedId(post.id);
    setBookmarked(post.bookmarked);
  }

  async function handleToggleBookmark() {
    if (!isOnline) {
      Alert.alert("You're offline", 'Connect to the internet to save this.');
      return;
    }
    const wasBookmarked = bookmarked;
    setBookmarked(!wasBookmarked);
    const result = wasBookmarked ? await unbookmarkPost(post.id) : await bookmarkPost(post.id);
    if (!result.ok) {
      setBookmarked(wasBookmarked);
      Alert.alert('Could not update save', result.error);
    }
  }

  return (
    <View style={styles.card}>
      <FeedItemHeader author={post.author} itemId={post.id} createdAt={post.created_at} onDeleted={onDeleted} />
      <PurposeBadge purpose={post.purpose} />

      {post.format !== 'text' && post.media.length > 0 ? (
        <View style={styles.mediaWrapper}>
          <FeedMedia post={post} isActive={isActive} />
        </View>
      ) : null}

      {post.caption ? (
        <ThemedText type="default" style={styles.caption}>
          {post.caption}
        </ThemedText>
      ) : null}

      <EngagementRow
        post={{ ...post, bookmarked }}
        onToggleLike={() => toggleLike(post.id)}
        onToggleBookmark={handleToggleBookmark}
        onShare={() => shareItem(post.id)}
        onPressComments={() => router.push(`/comments/${post.id}`)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
  },
  mediaWrapper: {
    alignItems: 'center',
  },
  caption: {
    marginTop: Spacing.two,
  },
});
