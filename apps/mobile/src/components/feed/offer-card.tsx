import { Ionicons } from '@expo/vector-icons';
import type { FeedOffer } from '@feedforward/shared';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useNetworkStatus } from '@/hooks/use-network-status';
import { useTheme } from '@/hooks/use-theme';
import { useAppEvents } from '@/lib/use-app-events';
import { useAuth } from '@/lib/auth-context';
import { useLikeBookmark } from '@/lib/use-like-bookmark';
import { useOfferHides } from '@/lib/use-offer-hides';
import { useOfferStatus } from '@/lib/use-offer-status';

import { FeedItemHeader } from './feed-item-header';

const DESCRIPTION_COLLAPSED_LINES = 3;

/**
 * Offer (Phase 14) — internally listed, no link_url (see FeedOffer's own
 * comment), so this deliberately does not reuse ListingCard: no LinkRow,
 * no comment_count (never part of Phase 14's approved scope).
 *
 * Save/Hide are deliberately self-contained here (own local optimistic
 * state, calling useLikeBookmark()/useOfferHides() directly) rather than
 * routed through useFeed()'s shared toggleBookmark the way every older
 * kind's Save button is. This is intentional, not an oversight: useFeed()
 * (feed-context.tsx) only tracks items belonging to the Home feed
 * (HOME_FEED_KINDS = ['post', 'progress_update']), so its toggleBookmark
 * looks the target item up in that Home-scoped list — a lookup that
 * would silently fail for a kind, like offer, that Home never fetches.
 * See feed-context.tsx's own comment above HOME_FEED_KINDS for the full
 * writeup of this shared-mechanism limitation and the pre-existing
 * Opportunity/Help Request bug it already causes, recorded there as
 * technical debt rather than fixed as a side effect of Phase 14. This
 * card exists specifically so Offer doesn't inherit that same bug: it
 * bypasses useFeed() for Save/Hide entirely, so it works correctly
 * regardless of which screen/hook (Home, profile, search) actually
 * supplied its data.
 *
 * Author-only controls (archive/restore toggle, "View analytics" link)
 * render only when auth.uid() === offer.author_id AND offer.status is
 * present — status is only ever populated by get_profile_feed's own arm
 * (20260730190000), which is the one surface an author manages their own
 * offers from; get_opportunity_feed/search_feed_items never return an
 * archived offer at all, so status is always absent there.
 *
 * Impression/click logging (Task 14.6): offer_impression fires once on
 * mount, matching weekly_review_viewed's own on-mount-record precedent —
 * no viewport-observation machinery exists anywhere in this codebase to
 * build a truer "seen" signal on top of. offer_click fires the first time
 * the viewer expands a truncated description — the one genuine "wants to
 * see more" affordance this card has, in the absence of any external link
 * or detail screen for this kind (deliberately out of scope).
 */
export function OfferCard({ offer, onDeleted }: { offer: FeedOffer; onDeleted?: () => void }) {
  const theme = useTheme();
  const { session } = useAuth();
  const { bookmarkFeedItem, unbookmarkFeedItem } = useLikeBookmark();
  const { hideOffer } = useOfferHides();
  const { setOfferStatus } = useOfferStatus();
  const { recordEvent } = useAppEvents();
  const { isOnline } = useNetworkStatus();

  const [bookmarked, setBookmarked] = useState(offer.bookmarked);
  const [status, setStatus] = useState(offer.status);
  const [isHidden, setIsHidden] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const hasRecordedClick = useRef(false);
  const hasRecordedImpression = useRef(false);

  const isAuthor = session?.user.id === offer.author_id;
  const canManage = isAuthor && status !== undefined;

  useEffect(() => {
    if (hasRecordedImpression.current) return;
    hasRecordedImpression.current = true;
    recordEvent('offer_impression', { feedItemId: offer.id });
    // Fires once per mount, keyed to this specific offer — see this
    // component's own header comment on why on-mount is the signal used.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offer.id]);

  if (isHidden) {
    return null;
  }

  function handleExpand() {
    if (!hasRecordedClick.current) {
      hasRecordedClick.current = true;
      recordEvent('offer_click', { feedItemId: offer.id });
    }
    setIsExpanded(true);
  }

  async function handleToggleBookmark() {
    if (!isOnline) {
      Alert.alert("You're offline", 'Connect to the internet to save this.');
      return;
    }
    const wasBookmarked = bookmarked;
    setBookmarked(!wasBookmarked);
    const result = wasBookmarked ? await unbookmarkFeedItem(offer.id) : await bookmarkFeedItem(offer.id);
    if (!result.ok) {
      setBookmarked(wasBookmarked);
      Alert.alert('Could not update save', result.error);
    }
  }

  async function handleHide() {
    if (!isOnline) {
      Alert.alert("You're offline", 'Connect to the internet to hide this offer.');
      return;
    }
    const result = await hideOffer(offer.id);
    if (!result.ok) {
      Alert.alert('Could not hide this offer', result.error);
      return;
    }
    setIsHidden(true);
  }

  async function handleToggleStatus() {
    if (!isOnline) {
      Alert.alert("You're offline", 'Connect to the internet to update this offer.');
      return;
    }
    const nextStatus = status === 'active' ? 'archived' : 'active';
    const result = await setOfferStatus(offer.id, nextStatus);
    if (!result.ok) {
      Alert.alert('Could not update this offer', result.error);
      return;
    }
    setStatus(nextStatus);
  }

  return (
    <View style={styles.card}>
      <FeedItemHeader
        author={offer.author}
        itemId={offer.id}
        createdAt={offer.created_at}
        extraActions={isAuthor ? [] : [{ text: 'Hide this offer', onPress: handleHide }]}
        onDeleted={onDeleted}
      />
      <View style={styles.badgeRow}>
        <View style={[styles.badge, { backgroundColor: theme.backgroundElement }]}>
          <Ionicons name="pricetag-outline" size={14} color={theme.accent} />
          <ThemedText type="smallBold" style={{ color: theme.accent }}>
            Offer
          </ThemedText>
        </View>
        {status === 'archived' ? (
          <View style={[styles.badge, { backgroundColor: theme.backgroundElement }]}>
            <ThemedText type="smallBold" themeColor="textSecondary">
              Archived
            </ThemedText>
          </View>
        ) : null}
      </View>
      <ThemedText type="smallBold" style={styles.title}>
        {offer.title}
      </ThemedText>
      <Pressable onPress={isExpanded ? undefined : handleExpand} disabled={isExpanded} accessibilityRole="button">
        <ThemedText
          type="default"
          style={styles.description}
          numberOfLines={isExpanded ? undefined : DESCRIPTION_COLLAPSED_LINES}>
          {offer.description}
        </ThemedText>
        {!isExpanded ? (
          <ThemedText type="small" style={{ color: theme.accent }}>
            See more
          </ThemedText>
        ) : null}
      </Pressable>

      <View style={styles.actionsRow}>
        <Pressable
          onPress={handleToggleBookmark}
          accessibilityRole="button"
          accessibilityLabel={bookmarked ? 'Saved' : 'Save'}
          accessibilityState={{ selected: bookmarked }}
          style={styles.action}>
          <Ionicons name={bookmarked ? 'bookmark' : 'bookmark-outline'} size={20} color={bookmarked ? theme.accent : theme.text} />
        </Pressable>

        {canManage ? (
          <>
            <Pressable onPress={handleToggleStatus} accessibilityRole="button" style={[styles.pill, { borderColor: theme.border }]}>
              <ThemedText type="small">{status === 'active' ? 'Archive' : 'Restore'}</ThemedText>
            </Pressable>
            <Pressable
              onPress={() => router.push(`/offer-analytics/${offer.id}`)}
              accessibilityRole="button"
              style={[styles.pill, { borderColor: theme.border }]}>
              <ThemedText type="small">View analytics</ThemedText>
            </Pressable>
          </>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
  },
  badgeRow: {
    flexDirection: 'row',
    gap: Spacing.one,
    marginBottom: Spacing.two,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Spacing.one,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
    borderRadius: 999,
  },
  title: {
    fontSize: 18,
  },
  description: {
    marginTop: Spacing.one,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    marginTop: Spacing.three,
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  pill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one,
  },
});
