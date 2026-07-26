import type { FeedItem } from '@feedforward/shared';
import { StyleSheet, View } from 'react-native';

import { FeedCardInset, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { FeedCard } from './feed-card';
import { ListingCard } from './listing-card';
import { OfferCard } from './offer-card';
import { PollCard } from './poll-card';
import { ProgressUpdateCard } from './progress-update-card';
import { RecommendationCard } from './recommendation-card';

/**
 * Kind-dispatching router, replacing the old direct `<FeedCard post={...}/>`
 * call in feed-screen.tsx's renderItem. A future kind adds a case here
 * (and its own card component) without touching this function's shape or
 * any other existing case. Exhaustive `switch` on FeedItem's discriminant
 * is the payoff of keeping FeedItem a real discriminated union rather
 * than one flat optional-everything interface — see the Opportunity Feed
 * architecture plan.
 *
 * Also owns the shared card treatment so every kind gets it identically
 * from one place, rather than each card component styling its own outer
 * edge. Home Feed Visual Hierarchy: each item is a distinct, rounded,
 * bordered card — inset from the screen edge (FeedCardInset) with a
 * vertical gap between items — so it reads as a surface floating on the
 * darker page rather than one continuous grey column. The horizontal inset
 * is coordinated with feed-media's MEDIA_WIDTH (which subtracts the same
 * FeedCardInset) so media still fits the now-narrower card — the single,
 * bounded accommodation for the media-width coupling this wrapper used to
 * forbid outright.
 */
export function FeedItemCard({
  item,
  isActive,
  onDeleted,
}: {
  item: FeedItem;
  isActive: boolean;
  /** F9.5 — forwarded to this item's own FeedItemHeader, called after a
   * successful delete so the list rendering this card can refresh. */
  onDeleted?: () => void;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.item, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
      {renderCard(item, isActive, onDeleted)}
    </View>
  );
}

function renderCard(item: FeedItem, isActive: boolean, onDeleted?: () => void) {
  switch (item.kind) {
    case 'post':
      return <FeedCard post={item.post} isActive={isActive} onDeleted={onDeleted} />;
    case 'progress_update':
      return <ProgressUpdateCard progressUpdate={item.progress_update} isActive={isActive} onDeleted={onDeleted} />;
    case 'recommendation':
      return <RecommendationCard recommendation={item.recommendation} isActive={isActive} onDeleted={onDeleted} />;
    case 'opportunity':
      return <ListingCard kind="opportunity" listing={item.opportunity} onDeleted={onDeleted} />;
    case 'help_request':
      return <ListingCard kind="help_request" listing={item.help_request} onDeleted={onDeleted} />;
    case 'poll':
      return <PollCard poll={item.poll} onDeleted={onDeleted} />;
    case 'offer':
      return <OfferCard offer={item.offer} onDeleted={onDeleted} />;
  }
}

const styles = StyleSheet.create({
  item: {
    // Elevated card: inset from the screen edge (float on the darker page),
    // rounded, with a crisp defining border and a vertical gap for rhythm.
    // FeedCardInset is coordinated with feed-media's MEDIA_WIDTH. These few
    // values set the whole feed's card feel — tune here.
    marginHorizontal: FeedCardInset,
    marginBottom: Spacing.three,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
