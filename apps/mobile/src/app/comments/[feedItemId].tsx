import { Ionicons } from '@expo/vector-icons';
import { FlashList } from '@shopify/flash-list';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CommentRow } from '@/components/comments/comment-row';
import { OfflineNotice } from '@/components/form/offline-notice';
import { PrimaryButton } from '@/components/form/primary-button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius, Spacing } from '@/constants/theme';
import { useNetworkStatus } from '@/hooks/use-network-status';
import { useTheme } from '@/hooks/use-theme';
import type { Comment } from '@/lib/use-comments';
import { useComments } from '@/lib/use-comments';

const MAX_COMMENT_LENGTH = 2200;

/**
 * Flat, single-level comment thread for one feed item (Post, Progress
 * Update or Recommendation — the same screen for all three, since
 * feed_item_comments is generic). Newest-first, matching
 * get_feed_item_comments' own ordering — the composer sits above the
 * list so a just-posted comment appears immediately below it.
 */
export default function CommentsScreen() {
  const { feedItemId } = useLocalSearchParams<{ feedItemId: string }>();
  const theme = useTheme();
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);

  const {
    comments,
    isLoading,
    isLoadingMore,
    hasMore,
    error: loadError,
    isSubmitting,
    isItemAuthor,
    refresh,
    loadMore,
    addComment,
    editComment,
    deleteComment,
    toggleAcknowledgment,
  } = useComments(feedItemId ?? null);

  const { isOnline } = useNetworkStatus();

  // The composer doubles as the editor: when editingId is set, submitting
  // saves an edit to that comment instead of posting a new one. Reusing the
  // single composer keeps one validated text-entry path rather than a
  // parallel editing UI in each row.
  const [editingId, setEditingId] = useState<string | null>(null);
  const canSubmit = draft.trim().length > 0 && !isSubmitting && isOnline;

  function handleStartEdit(comment: Comment) {
    setEditingId(comment.id);
    setDraft(comment.body);
    setError(null);
  }

  function handleCancelEdit() {
    setEditingId(null);
    setDraft('');
    setError(null);
  }

  async function handleSubmit() {
    if (draft.trim().length === 0 || isSubmitting) return;
    setError(null);
    if (!isOnline) {
      setError("You're offline. Connect to the internet to comment.");
      return;
    }
    const result = editingId ? await editComment(editingId, draft) : await addComment(draft);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setEditingId(null);
    setDraft('');
  }

  // F9.5 — deleteComment does the actual write; this screen owns
  // refreshing its own list afterward, the same "surface owns its own
  // refresh" split every other delete flow in this phase follows.
  async function handleDeleteComment(commentId: string) {
    const result = await deleteComment(commentId);
    if (result.ok) await refresh();
    return result;
  }

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['bottom', 'left', 'right']}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}>
          {editingId ? (
            <View style={styles.editingBar}>
              <ThemedText type="small" themeColor="textSecondary">
                Editing your comment
              </ThemedText>
              <Pressable onPress={handleCancelEdit} accessibilityRole="button" accessibilityLabel="Cancel editing">
                <ThemedText type="small" style={{ color: theme.accent }}>
                  Cancel
                </ThemedText>
              </Pressable>
            </View>
          ) : null}
          <View style={[styles.composer, { borderColor: theme.border }]}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder={editingId ? 'Edit your comment...' : 'Write a comment...'}
              placeholderTextColor={theme.textSecondary}
              style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundElement }]}
              multiline
              maxLength={MAX_COMMENT_LENGTH}
            />
            <Pressable
              onPress={handleSubmit}
              disabled={!canSubmit}
              accessibilityRole="button"
              accessibilityLabel={editingId ? 'Save comment' : 'Post comment'}
              style={[styles.postButton, { opacity: canSubmit ? 1 : 0.4 }]}>
              {isSubmitting ? (
                <ActivityIndicator size="small" />
              ) : (
                <Ionicons name={editingId ? 'checkmark-circle' : 'arrow-up-circle'} size={32} color={theme.accent} />
              )}
            </Pressable>
          </View>
          {error ? (
            <ThemedText type="small" style={[styles.errorText, { color: theme.error }]}>
              {error}
            </ThemedText>
          ) : null}

          {!isOnline ? <OfflineNotice message="You're offline. Connect to the internet to comment." /> : null}

          {isLoading ? (
            <View style={styles.center}>
              <ActivityIndicator />
            </View>
          ) : loadError ? (
            <View style={styles.center}>
              <ThemedText type="small" style={[styles.errorText, { color: theme.error }]}>
                {loadError}
              </ThemedText>
              <PrimaryButton label="Try again" variant="secondary" onPress={refresh} />
            </View>
          ) : comments.length === 0 ? (
            <View style={styles.center}>
              <ThemedText type="default" themeColor="textSecondary">
                No comments yet. Be the first to comment.
              </ThemedText>
            </View>
          ) : (
            <FlashList<Comment>
              data={comments}
              keyExtractor={(item) => item.id}
              renderItem={({ item }) => (
                <CommentRow
                  comment={item}
                  canAcknowledge={isItemAuthor}
                  onToggleAcknowledge={toggleAcknowledgment}
                  onDelete={handleDeleteComment}
                  onEdit={handleStartEdit}
                />
              )}
              onEndReached={hasMore ? loadMore : undefined}
              onEndReachedThreshold={0.5}
              ListFooterComponent={isLoadingMore ? <ActivityIndicator style={styles.footer} /> : null}
            />
          )}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.two,
    padding: Spacing.three,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  input: {
    flex: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    maxHeight: 120,
  },
  postButton: {
    paddingBottom: Spacing.one,
  },
  editingBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.two,
  },
  errorText: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.two,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
    gap: Spacing.two,
  },
  footer: {
    paddingVertical: Spacing.four,
  },
});
