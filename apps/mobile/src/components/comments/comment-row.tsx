import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { formatRelativeTime } from '@/components/feed/feed-item-header';
import { InitialAvatar } from '@/components/initial-avatar';
import { ThemedText } from '@/components/themed-text';
import type { ActionResult } from '@/lib/auth-context';
import { Spacing } from '@/constants/theme';
import { useNetworkStatus } from '@/hooks/use-network-status';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth-context';
import { confirmDestructiveAction } from '@/lib/confirm-action';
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
  onDelete,
  onEdit,
}: {
  comment: Comment;
  canAcknowledge?: boolean;
  onToggleAcknowledge?: (commentId: string) => Promise<ActionResult>;
  /** F9.5 — the comment's own author can delete it; the caller (the
   * comments screen) owns the actual mutation + refreshing its own list
   * afterward, matching onToggleAcknowledge's own split. */
  onDelete?: (commentId: string) => Promise<ActionResult>;
  /** The comment's own author can edit its body. The caller (the comments
   * screen) owns loading the text into the shared composer and running the
   * mutation, matching onDelete's own split — the row only signals intent. */
  onEdit?: (comment: Comment) => void;
}) {
  const theme = useTheme();
  const { session } = useAuth();
  const { isOnline } = useNetworkStatus();
  const authorName = comment.author.display_name ?? comment.author.username;
  const isSelf = session?.user.id === comment.author.id;
  const [isToggling, setIsToggling] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  function handleReport() {
    router.push({ pathname: '/report', params: { kind: 'comment', targetId: comment.id } });
  }

  async function handleDelete() {
    if (!onDelete) return;
    const confirmed = await confirmDestructiveAction({
      title: 'Delete this comment?',
      message: 'This cannot be undone.',
      confirmLabel: 'Delete',
    });
    if (!confirmed) return;
    if (!isOnline) {
      Alert.alert("You're offline", 'Connect to the internet to delete this comment.');
      return;
    }
    setIsDeleting(true);
    const result = await onDelete(comment.id);
    setIsDeleting(false);
    if (!result.ok) {
      Alert.alert('Could not delete this comment', result.error);
    }
  }

  function showMoreActions() {
    if (isSelf) {
      const actions: { text: string; style?: 'destructive' | 'cancel'; onPress?: () => void }[] = [];
      if (onEdit) actions.push({ text: 'Edit comment', onPress: () => onEdit(comment) });
      if (onDelete) actions.push({ text: 'Delete comment', style: 'destructive', onPress: handleDelete });
      if (actions.length === 0) return;
      actions.push({ text: 'Cancel', style: 'cancel' });
      Alert.alert(authorName, undefined, actions);
      return;
    }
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
        <InitialAvatar name={authorName} size={36} />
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
      {!isSelf || onDelete || onEdit ? (
        <Pressable
          onPress={showMoreActions}
          disabled={isDeleting}
          accessibilityRole="button"
          accessibilityLabel="More actions"
          accessibilityState={{ busy: isDeleting }}
          hitSlop={8}
          style={[styles.moreButton, { opacity: isDeleting ? 0.5 : 1 }]}>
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
