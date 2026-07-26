import { Ionicons } from '@expo/vector-icons';
import type { FeedRecommendation } from '@feedforward/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Linking, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useNetworkStatus } from '@/hooks/use-network-status';
import { useTheme } from '@/hooks/use-theme';
import { useLikeBookmark } from '@/lib/use-like-bookmark';

import { BookmarkCommentRow } from './bookmark-comment-row';
import { FeedItemHeader } from './feed-item-header';
import { SingleImageMedia } from './feed-media';

/** Always renders — the persistent "this is a Recommendation, not a Post"
 * signal, mirroring ProgressBadge's own always-visible pattern. Unlike
 * Progress Update's badge, there's no transition state to append — just
 * the kind label, since goal_category (if set) has no separate display
 * value the way goal_label does; it's a relevance tag, not content. */
function RecommendationBadge() {
  const theme = useTheme();
  return (
    <View style={[styles.badge, { backgroundColor: theme.backgroundElement }]}>
      <Ionicons name="bulb-outline" size={14} color={theme.accent} />
      <ThemedText type="smallBold" style={{ color: theme.accent }}>
        Recommendation
      </ThemedText>
    </View>
  );
}

function formatLinkHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** Plain outbound text link, not an embedded preview — no link-safety or
 * preview-fetching is built for this first pass, see the Recommendation
 * architecture plan's risk note. */
function LinkRow({ url }: { url: string }) {
  const theme = useTheme();
  return (
    <Pressable onPress={() => Linking.openURL(url)} accessibilityRole="link" style={styles.linkRow}>
      <Ionicons name="link-outline" size={16} color={theme.accent} />
      <ThemedText type="small" style={{ color: theme.accent }}>
        {formatLinkHost(url)}
      </ThemedText>
    </Pressable>
  );
}

/**
 * Presentational, bookmark + comment-count only (no like/share).
 *
 * T3 — Save is self-contained here (local optimistic state + direct
 * useLikeBookmark() calls), the same pattern ListingCard/OfferCard use,
 * NOT useFeed().toggleBookmark. Recommendations are never in Home's
 * items list (HOME_FEED_KINDS = post/progress_update), so the shared
 * toggleBookmark's item lookup always failed and Save silently no-opped
 * everywhere this card appears (Discover/profile/search). Local state is
 * resynced when a recycled FlashList cell swaps in a different item (id
 * change) so Save never acts on a stale cell's state.
 */
export function RecommendationCard({
  recommendation,
  isActive,
  onDeleted,
}: {
  recommendation: FeedRecommendation;
  isActive: boolean;
  onDeleted?: () => void;
}) {
  const { bookmarkFeedItem, unbookmarkFeedItem } = useLikeBookmark();
  const { isOnline } = useNetworkStatus();
  const [bookmarked, setBookmarked] = useState(recommendation.bookmarked);
  const [syncedId, setSyncedId] = useState(recommendation.id);
  if (syncedId !== recommendation.id) {
    setSyncedId(recommendation.id);
    setBookmarked(recommendation.bookmarked);
  }

  async function handleToggleBookmark() {
    if (!isOnline) {
      Alert.alert("You're offline", 'Connect to the internet to save this.');
      return;
    }
    const wasBookmarked = bookmarked;
    setBookmarked(!wasBookmarked);
    const result = wasBookmarked
      ? await unbookmarkFeedItem(recommendation.id)
      : await bookmarkFeedItem(recommendation.id);
    if (!result.ok) {
      setBookmarked(wasBookmarked);
      Alert.alert('Could not update save', result.error);
    }
  }

  return (
    <View style={styles.card}>
      <FeedItemHeader
        author={recommendation.author}
        itemId={recommendation.id}
        createdAt={recommendation.created_at}
        onDeleted={onDeleted}
      />
      <RecommendationBadge />
      <ThemedText type="smallBold" style={styles.title}>
        {recommendation.title}
      </ThemedText>
      <ThemedText type="default" style={styles.reason}>
        {recommendation.reason}
      </ThemedText>
      {recommendation.link_url ? <LinkRow url={recommendation.link_url} /> : null}
      {recommendation.image ? (
        <View style={styles.imageWrapper}>
          <SingleImageMedia
            url={recommendation.image.url}
            id={recommendation.id}
            aspectRatio={
              recommendation.image.width && recommendation.image.height
                ? recommendation.image.width / recommendation.image.height
                : 4 / 5
            }
          />
        </View>
      ) : null}
      <BookmarkCommentRow
        bookmarked={bookmarked}
        commentCount={recommendation.comment_count}
        onToggleBookmark={handleToggleBookmark}
        onPressComments={() => router.push(`/comments/${recommendation.id}`)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Spacing.one,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
    borderRadius: 999,
    marginBottom: Spacing.two,
  },
  title: {
    fontSize: 18,
  },
  reason: {
    marginTop: Spacing.one,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    marginTop: Spacing.two,
  },
  imageWrapper: {
    alignItems: 'center',
    marginTop: Spacing.two,
  },
});
