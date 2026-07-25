import { Ionicons } from '@expo/vector-icons';
import type { Profile } from '@feedforward/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useNetworkStatus } from '@/hooks/use-network-status';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth-context';
import { confirmDestructiveAction } from '@/lib/confirm-action';
import { useBlockUser } from '@/lib/use-blocks';
import { useDeleteFeedItem } from '@/lib/use-delete-feed-item';

export function formatRelativeTime(isoDate: string): string {
  const diffMs = Date.now() - new Date(isoDate).getTime();
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 1) return 'now';
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  return new Date(isoDate).toLocaleDateString();
}

type ExtraHeaderAction = { text: string; style?: 'destructive' | 'cancel'; onPress: () => void };

/**
 * Avatar + name + @username · relative-time, extracted from FeedCard —
 * the first piece shared between two feed item kinds (Post and Progress
 * Update), not duplicated per card. Navigates to /profile/[username],
 * the route this component's own prior comment anticipated.
 *
 * Also the single shared entry point for "Report post" / "Block author" —
 * reused by every feed card kind (Post, Progress Update, Recommendation,
 * Opportunity, Help Request), not duplicated per card component. itemId is
 * optional only because a handful of other, non-card call sites of
 * formatRelativeTime import from this file too; every real card passes it.
 *
 * `extraActions` (Phase 14) lets one card kind inject its own item into
 * this same shared menu — e.g. OfferCard's "Hide this offer" — without
 * every other kind growing an unused prop or this component growing a
 * kind-specific branch. Inserted before Block, after Report.
 */
export function FeedItemHeader({
  author,
  itemId,
  createdAt,
  extraActions,
  onDeleted,
}: {
  author: Pick<Profile, 'id' | 'username' | 'display_name'>;
  itemId?: string;
  createdAt: string;
  extraActions?: ExtraHeaderAction[];
  /** F9.5 — called after a successful delete so whichever surface is
   * currently rendering this item (Home feed, profile feed, Discover
   * search results) can refresh itself. Optional because not every
   * FeedItemHeader caller is reachable from one of those three lists
   * (none currently aren't, but this keeps the prop additive). */
  onDeleted?: () => void;
}) {
  const theme = useTheme();
  const { session } = useAuth();
  const { blockUser } = useBlockUser();
  const { deleteFeedItem } = useDeleteFeedItem();
  const { isOnline } = useNetworkStatus();
  const [isDeleting, setIsDeleting] = useState(false);
  const authorName = author.display_name ?? author.username;
  const initial = authorName.charAt(0).toUpperCase();
  const isSelf = session?.user.id === author.id;

  async function handleBlock() {
    if (!isOnline) {
      Alert.alert("You're offline", 'Connect to the internet to block this account.');
      return;
    }
    const result = await blockUser(author.id);
    if (!result.ok) {
      Alert.alert('Could not block this account', result.error);
    }
    // The item this card renders is no longer visible to either party once
    // blocked — nothing here re-renders it away, the next feed refresh
    // will simply stop returning it (see feed_items_is_visible_to).
  }

  function handleReport() {
    if (!itemId) return;
    router.push({ pathname: '/report', params: { kind: 'feed_item', targetId: itemId } });
  }

  // F9.5 — the shared delete entry point for every feed_items-backed kind
  // (post, progress update, recommendation, opportunity, help request,
  // offer, poll): one implementation reused via this one header, rather
  // than each card kind building its own. Soft delete only, via
  // delete_feed_item — see that RPC's own migration comment for why a
  // hard delete would risk destroying moderation evidence.
  async function handleDelete() {
    if (!itemId) return;
    const confirmed = await confirmDestructiveAction({
      title: 'Delete this?',
      message: 'This cannot be undone. It will be removed from feeds, your profile, and search.',
      confirmLabel: 'Delete',
    });
    if (!confirmed) return;
    if (!isOnline) {
      Alert.alert("You're offline", 'Connect to the internet to delete this.');
      return;
    }
    setIsDeleting(true);
    const result = await deleteFeedItem(itemId);
    setIsDeleting(false);
    if (!result.ok) {
      Alert.alert('Could not delete this', result.error);
      return;
    }
    onDeleted?.();
  }

  function showMoreActions() {
    const options: { text: string; style?: 'destructive' | 'cancel'; onPress?: () => void }[] = [];
    if (itemId) options.push({ text: 'Report post', onPress: handleReport });
    if (extraActions) options.push(...extraActions);
    if (isSelf && itemId) options.push({ text: 'Delete', style: 'destructive', onPress: handleDelete });
    if (!isSelf) options.push({ text: `Block @${author.username}`, style: 'destructive', onPress: handleBlock });
    if (options.length === 0) return;
    options.push({ text: 'Cancel', style: 'cancel' });
    Alert.alert(authorName, undefined, options);
  }

  return (
    <View style={styles.header}>
      <Pressable
        onPress={() => router.push(`/profile/${author.username}`)}
        accessibilityRole="button"
        accessibilityLabel={`View ${authorName}'s profile`}
        style={styles.headerMain}>
        <View style={[styles.avatar, { backgroundColor: theme.backgroundElement }]}>
          <ThemedText type="smallBold">{initial}</ThemedText>
        </View>
        <View style={styles.headerText}>
          <ThemedText type="smallBold">{authorName}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            @{author.username} · {formatRelativeTime(createdAt)}
          </ThemedText>
        </View>
      </Pressable>
      {itemId || !isSelf ? (
        <Pressable
          onPress={showMoreActions}
          disabled={isDeleting}
          accessibilityRole="button"
          accessibilityLabel="More actions"
          accessibilityState={{ busy: isDeleting }}
          hitSlop={8}
          style={[styles.moreButton, { opacity: isDeleting ? 0.5 : 1 }]}>
          <Ionicons name="ellipsis-horizontal" size={18} color={theme.textSecondary} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.three,
  },
  headerMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
    marginLeft: Spacing.two,
  },
  moreButton: {
    padding: Spacing.one,
  },
});
