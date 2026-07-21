import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { formatRelativeTime } from '@/components/feed/feed-item-header';
import { ThemedText } from '@/components/themed-text';
import type { ActionResult } from '@/lib/auth-context';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth-context';
import type { Comment } from '@/lib/use-comments';

/** One flat comment row — no threading, no reply nesting, matching the
 * approved "flat, single level" scope. Also the single shared entry point
 * for "Report comment" — see FeedItemHeader's own comment on why this and
 * that component are the only two report/block touch points in the app,
 * each reused everywhere its content kind appears rather than duplicated.
 *
 * canAcknowledge/onToggleAcknowledge back the "mark as helpful" affordance
 * (Task 9.6) — canAcknowledge is true only when the current viewer is the
 * *feed item's* author (resolved by the parent screen via useComments'
 * isItemAuthor, not derivable from the comment row itself). A comment
 * that's already acknowledged still shows a plain, non-interactive
 * indicator to every other viewer — the whole point of the mechanic is
 * visible social proof that real help was given, not a private note only
 * the item's author can see. */
export function CommentRow({
  comment,
  canAcknowledge = false,
  onToggleAcknowledge,
}: {
  comment: Comment;
  canAcknowledge?: boolean;
  onToggleAcknowledge?: (commentId: string) => Promise<ActionResult>;
}) {
  const theme = useTheme();
  const { session } = useAuth();
  const authorName = comment.author.display_name ?? comment.author.username;
  const initial = authorName.charAt(0).toUpperCase();
  const isSelf = session?.user.id === comment.author.id;
  const [isToggling, setIsToggling] = useState(false);

  function handleReport() {
    router.push({ pathname: '/report', params: { kind: 'comment', targetId: comment.id } });
  }

  function showMoreActions() {
    if (isSelf) return;
    Alert.alert(authorName, undefined, [
      { text: 'Report comment', onPress: handleReport },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }

  // Fire-and-forget from the row's own perspective — matches
  // toggleLike/toggleBookmark's call sites (feed-card.tsx), which don't
  // await or surface an error either; the optimistic update plus
  // internal rollback inside useComments already handles failure. Only
  // isToggling is local, to stop a double-tap from firing two in-flight
  // requests while the first hasn't resolved yet.
  function handleToggleAcknowledge() {
    if (!onToggleAcknowledge || isToggling) return;
    setIsToggling(true);
    onToggleAcknowledge(comment.id).finally(() => setIsToggling(false));
  }

  return (
    <View style={styles.row}>
      <Pressable
        onPress={() => router.push(`/profile/${comment.author.username}`)}
        accessibilityRole="button"
        accessibilityLabel={`View ${authorName}'s profile`}>
        <View style={[styles.avatar, { backgroundColor: theme.backgroundElement }]}>
          <ThemedText type="smallBold">{initial}</ThemedText>
        </View>
      </Pressable>
      <View style={styles.body}>
        <View style={styles.nameRow}>
          <ThemedText type="smallBold">{authorName}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            @{comment.author.username} · {formatRelativeTime(comment.created_at)}
          </ThemedText>
        </View>
        <ThemedText type="default" style={styles.commentBody}>
          {comment.body}
        </ThemedText>
        {canAcknowledge && !isSelf ? (
          <Pressable
            onPress={handleToggleAcknowledge}
            disabled={isToggling}
            accessibilityRole="button"
            accessibilityLabel={comment.acknowledged ? 'Remove helpful mark' : 'Mark as helpful'}
            accessibilityState={{ selected: comment.acknowledged }}
            style={[styles.acknowledgeRow, { opacity: isToggling ? 0.5 : 1 }]}>
            <Ionicons
              name={comment.acknowledged ? 'checkmark-circle' : 'checkmark-circle-outline'}
              size={15}
              color={comment.acknowledged ? theme.accent : theme.textSecondary}
            />
            <ThemedText type="small" style={{ color: comment.acknowledged ? theme.accent : theme.textSecondary }}>
              {comment.acknowledged ? 'Marked as helpful' : 'Mark as helpful'}
            </ThemedText>
          </Pressable>
        ) : comment.acknowledged ? (
          <View style={styles.acknowledgeRow}>
            <Ionicons name="checkmark-circle" size={15} color={theme.accent} />
            <ThemedText type="small" style={{ color: theme.accent }}>
              Helpful
            </ThemedText>
          </View>
        ) : null}
      </View>
      {!isSelf ? (
        <Pressable
          onPress={showMoreActions}
          accessibilityRole="button"
          accessibilityLabel="More actions"
          hitSlop={8}
          style={styles.moreButton}>
          <Ionicons name="ellipsis-horizontal" size={16} color={theme.textSecondary} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: Spacing.two,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flex: 1,
    gap: 2,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: Spacing.one,
    flexWrap: 'wrap',
  },
  commentBody: {
    marginTop: 2,
  },
  moreButton: {
    padding: Spacing.one,
  },
  acknowledgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: Spacing.one,
  },
});
