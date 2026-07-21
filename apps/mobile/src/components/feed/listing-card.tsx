import { Ionicons } from '@expo/vector-icons';
import type { FeedHelpRequest, FeedOpportunity, ListingKind } from '@feedforward/shared';
import { router } from 'expo-router';
import type { ComponentProps } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useFeed } from '@/lib/feed-context';

import { BookmarkCommentRow } from './bookmark-comment-row';
import { FeedItemHeader } from './feed-item-header';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

const LISTING_BADGE: Record<ListingKind, { icon: IoniconName; label: string }> = {
  opportunity: { icon: 'briefcase-outline', label: 'Opportunity' },
  help_request: { icon: 'help-buoy-outline', label: 'Help Request' },
};

/** Always renders — same "this is an X, not a Post" signal every other
 * kind's badge already gives (RecommendationBadge, ProgressBadge). */
function ListingBadge({ kind }: { kind: ListingKind }) {
  const theme = useTheme();
  const { icon, label } = LISTING_BADGE[kind];
  return (
    <View style={[styles.badge, { backgroundColor: theme.backgroundElement }]}>
      <Ionicons name={icon} size={14} color={theme.accent} />
      <ThemedText type="smallBold" style={{ color: theme.accent }}>
        {label}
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
 * One card for both Opportunity and Help Request — their payload shape is
 * identical today (see FeedOpportunity/FeedHelpRequest in packages/shared),
 * so a single component renders either, parameterized only by `kind` for
 * the badge/label. If the two shapes diverge later, this is the file that
 * grows a kind-specific branch, not a new sibling component — same
 * "one shared card" requirement create_feed_listing's own RPC follows.
 * Presentational only, mirroring RecommendationCard: bookmark + comment-
 * count only, no like/share, every mutation delegates to useFeed().
 */
export function ListingCard({
  kind,
  listing,
}: {
  kind: ListingKind;
  listing: FeedOpportunity | FeedHelpRequest;
}) {
  const { toggleBookmark } = useFeed();

  return (
    <View style={styles.card}>
      <FeedItemHeader author={listing.author} itemId={listing.id} createdAt={listing.created_at} />
      <ListingBadge kind={kind} />
      <ThemedText type="smallBold" style={styles.title}>
        {listing.title}
      </ThemedText>
      <ThemedText type="default" style={styles.description}>
        {listing.description}
      </ThemedText>
      {listing.link_url ? <LinkRow url={listing.link_url} /> : null}
      <BookmarkCommentRow
        bookmarked={listing.bookmarked}
        commentCount={listing.comment_count}
        onToggleBookmark={() => toggleBookmark(listing.id)}
        onPressComments={() => router.push(`/comments/${listing.id}`)}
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
  description: {
    marginTop: Spacing.one,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    marginTop: Spacing.two,
  },
});
