import type { FeedPost } from '@feedforward/shared';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useFeed } from '@/lib/feed-context';

import { EngagementRow } from './engagement-row';
import { FeedItemHeader } from './feed-item-header';
import { FeedMedia } from './feed-media';
import { PurposeBadge } from './purpose-badge';

/**
 * Presentational only — every mutation (like, bookmark, share) is
 * delegated to useFeed(), never local useState, fixing the apps/web
 * prototype's per-component-state anti-pattern (see the Home Feed
 * architecture plan).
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
  const { toggleLike, toggleBookmark, shareItem } = useFeed();

  return (
    <View style={styles.card}>
      <FeedItemHeader author={post.author} itemId={post.id} createdAt={post.created_at} onDeleted={onDeleted} />
      <PurposeBadge purpose={post.purpose} />

      <View style={styles.mediaWrapper}>
        <FeedMedia post={post} isActive={isActive} />
      </View>

      {post.format !== 'text' && post.caption ? (
        <ThemedText type="default" style={styles.caption}>
          {post.caption}
        </ThemedText>
      ) : null}

      <EngagementRow
        post={post}
        onToggleLike={() => toggleLike(post.id)}
        onToggleBookmark={() => toggleBookmark(post.id)}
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
