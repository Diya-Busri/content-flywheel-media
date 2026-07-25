import { Ionicons } from '@expo/vector-icons';
import type { FeedHelpRequest, FeedOpportunity } from '@feedforward/shared';
import { router } from 'expo-router';
import type { ComponentProps } from 'react';
import { useState } from 'react';
import { Alert, Linking, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useNetworkStatus } from '@/hooks/use-network-status';
import { useTheme } from '@/hooks/use-theme';
import { useLikeBookmark } from '@/lib/use-like-bookmark';

import { BookmarkCommentRow } from './bookmark-comment-row';
import { FeedItemHeader } from './feed-item-header';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

/** This card's own kind subset — 'opportunity' | 'help_request' only.
 * Offer is also a LISTING_KINDS member (shares create_feed_listing/
 * ListingComposer for creation) but never reaches this component — it
 * has no link_url and renders via OfferCard instead. Deliberately not
 * typed as the shared ListingKind here, or LISTING_BADGE below would
 * need a meaningless 'offer' entry this component never uses. */
type CardListingKind = 'opportunity' | 'help_request';

const LISTING_BADGE: Record<CardListingKind, { icon: IoniconName; label: string }> = {
  opportunity: { icon: 'briefcase-outline', label: 'Opportunity' },
  help_request: { icon: 'help-buoy-outline', label: 'Help Request' },
};

/** Always renders — same "this is an X, not a Post" signal every other
 * kind's badge already gives (RecommendationBadge, ProgressBadge). */
function ListingBadge({ kind }: { kind: CardListingKind }) {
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
 * Presentational, mirroring RecommendationCard: bookmark + comment-count
 * only, no like/share.
 *
 * F5 (Year 1.5 frontend audit) — bookmark is deliberately self-contained
 * here (own local optimistic state, calling useLikeBookmark() directly)
 * rather than routed through useFeed()'s shared toggleBookmark, the same
 * fix OfferCard's own header comment already prescribes: useFeed() only
 * tracks Home-scoped items (HOME_FEED_KINDS), and Opportunity/Help
 * Request are never in Home, so toggleBookmark's item lookup always
 * failed and the button silently no-opped on every screen this card can
 * actually appear on (profile, search, discover) — see feed-context.tsx's
 * own "KNOWN TECHNICAL DEBT" comment for the original writeup of this bug.
 */
export function ListingCard({
  kind,
  listing,
  onDeleted,
}: {
  kind: CardListingKind;
  listing: FeedOpportunity | FeedHelpRequest;
  onDeleted?: () => void;
}) {
  const { bookmarkFeedItem, unbookmarkFeedItem } = useLikeBookmark();
  const { isOnline } = useNetworkStatus();
  const [bookmarked, setBookmarked] = useState(listing.bookmarked);

  async function handleToggleBookmark() {
    if (!isOnline) {
      Alert.alert("You're offline", 'Connect to the internet to save this.');
      return;
    }
    const wasBookmarked = bookmarked;
    setBookmarked(!wasBookmarked);
    const result = wasBookmarked ? await unbookmarkFeedItem(listing.id) : await bookmarkFeedItem(listing.id);
    if (!result.ok) {
      setBookmarked(wasBookmarked);
      Alert.alert('Could not update save', result.error);
    }
  }

  return (
    <View style={styles.card}>
      <FeedItemHeader author={listing.author} itemId={listing.id} createdAt={listing.created_at} onDeleted={onDeleted} />
      <ListingBadge kind={kind} />
      <ThemedText type="smallBold" style={styles.title}>
        {listing.title}
      </ThemedText>
      <ThemedText type="default" style={styles.description}>
        {listing.description}
      </ThemedText>
      {listing.link_url ? <LinkRow url={listing.link_url} /> : null}
      <BookmarkCommentRow
        bookmarked={bookmarked}
        commentCount={listing.comment_count}
        onToggleBookmark={handleToggleBookmark}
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
