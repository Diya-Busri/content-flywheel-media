import { Ionicons } from '@expo/vector-icons';
import type { FeedRecommendation } from '@feedforward/shared';
import { router } from 'expo-router';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useFeed } from '@/lib/feed-context';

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
 * Presentational only, mirroring ProgressUpdateCard — every mutation
 * delegates to useFeed(). No like, no share: bookmark + comment-count
 * only, same posture as every other non-Post kind.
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
  const { toggleBookmark } = useFeed();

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
        bookmarked={recommendation.bookmarked}
        commentCount={recommendation.comment_count}
        onToggleBookmark={() => toggleBookmark(recommendation.id)}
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
