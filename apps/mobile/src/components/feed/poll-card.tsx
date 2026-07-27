import { Ionicons } from '@expo/vector-icons';
import type { Community, FeedPoll, PollResponseType } from '@feedforward/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { TextField } from '@/components/form/text-field';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useNetworkStatus } from '@/hooks/use-network-status';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth-context';
import { confirmDestructiveAction } from '@/lib/confirm-action';
import { useCommunityActions } from '@/lib/use-communities';
import { closePoll, getPollAnalytics, getPollCommunityInvitation, respondToPoll, type PollAnalytics } from '@/lib/use-polls';

import { FeedItemHeader } from './feed-item-header';
import { SingleImageMedia } from './feed-media';

const RESPONSE_OPTIONS: { value: PollResponseType; label: string }[] = [
  { value: 'yes', label: 'Yes' },
  { value: 'maybe', label: 'Maybe' },
  { value: 'no', label: 'No' },
  { value: 'feedback', label: 'Feedback' },
];

/** Always renders — the persistent "this is a Poll, not a Post" signal,
 * mirroring RecommendationBadge/ProgressBadge's own always-visible,
 * defined-inline-in-its-own-card pattern rather than a shared standalone
 * file (unlike PurposeBadge, which is genuinely reused across two kinds;
 * nothing else uses a poll badge). */
function PollBadge() {
  const theme = useTheme();
  return (
    <View style={[styles.badge, { backgroundColor: theme.backgroundElement }]}>
      <Ionicons name="bar-chart-outline" size={14} color={theme.accent} />
      <ThemedText type="smallBold" style={{ color: theme.accent }}>
        Poll
      </ThemedText>
    </View>
  );
}

/**
 * Presentational-plus-its-own-mutation-state, unlike every other card
 * (which delegates entirely to useFeed()) — a poll's response/close/
 * analytics actions have no equivalent in feed-context.tsx and don't need
 * one, since none of them are toggle-style state a feed refetch would
 * otherwise reconcile.
 *
 * The feed payload deliberately carries no viewer_response (Task 10.4's
 * own "content-oriented only" decision, not reopened here) — so this
 * card cannot know, on first render, whether the current viewer already
 * responded in a previous session. It always offers the four response
 * options; respond_to_poll's own idempotent-retry/vote-change-rejection
 * behaviour (Task 10.9) is what actually protects against a double
 * response, and this component reacts to that outcome locally: a
 * successful call (whether a fresh response or an identical retry)
 * switches this card into a "you responded" state for the rest of this
 * session; a rejected vote-change surfaces the RPC's own message, which
 * already says as much.
 */
export function PollCard({ poll, onDeleted }: { poll: FeedPoll; onDeleted?: () => void }) {
  const theme = useTheme();
  const { session } = useAuth();
  const { join } = useCommunityActions();
  const currentUserId = session?.user.id ?? null;
  const isOwner = currentUserId !== null && currentUserId === poll.author_id;
  const { isOnline } = useNetworkStatus();

  const [closedAt, setClosedAt] = useState(poll.closed_at);
  const [myResponse, setMyResponse] = useState<PollResponseType | null>(null);
  const [respondError, setRespondError] = useState<string | null>(null);
  const [isResponding, setIsResponding] = useState(false);
  const [showFeedbackInput, setShowFeedbackInput] = useState(false);
  const [feedbackText, setFeedbackText] = useState('');

  const [suggestedCommunities, setSuggestedCommunities] = useState<Community[]>([]);
  const [joinedCommunityIds, setJoinedCommunityIds] = useState<Set<string>>(new Set());

  const [showAnalytics, setShowAnalytics] = useState(false);
  const [analytics, setAnalytics] = useState<PollAnalytics | null>(null);
  const [analyticsError, setAnalyticsError] = useState<string | null>(null);
  const [isLoadingAnalytics, setIsLoadingAnalytics] = useState(false);
  const [isClosing, setIsClosing] = useState(false);

  async function handleRespond(value: PollResponseType, text?: string) {
    if (isResponding) return;
    setRespondError(null);
    if (!isOnline) {
      setRespondError("You're offline. Connect to the internet to respond.");
      return;
    }
    setIsResponding(true);
    const result = await respondToPoll(poll.id, value, text);
    setIsResponding(false);

    if (!result.ok) {
      setRespondError(result.error);
      return;
    }

    setMyResponse(value);
    setShowFeedbackInput(false);

    if (currentUserId && value !== 'no') {
      const suggestions = await getPollCommunityInvitation(poll.author_id, value, currentUserId);
      setSuggestedCommunities(suggestions);
    }
  }

  async function handleJoin(communityId: string) {
    if (!isOnline) {
      Alert.alert("You're offline", 'Connect to the internet to join this community.');
      return;
    }
    const result = await join(communityId);
    if (result.ok) setJoinedCommunityIds((prev) => new Set(prev).add(communityId));
  }

  async function handleToggleAnalytics() {
    if (showAnalytics) {
      setShowAnalytics(false);
      return;
    }
    setShowAnalytics(true);
    if (analytics) return;
    setIsLoadingAnalytics(true);
    setAnalyticsError(null);
    const result = await getPollAnalytics(poll.id);
    setIsLoadingAnalytics(false);
    if (!result.ok) {
      setAnalyticsError(result.error);
      return;
    }
    setAnalytics(result.data);
  }

  async function handleClose() {
    const confirmed = await confirmDestructiveAction({
      title: 'Close this poll?',
      message: 'This cannot be undone. No one will be able to respond after this.',
      confirmLabel: 'Close poll',
    });
    if (!confirmed) return;
    if (!isOnline) {
      Alert.alert("You're offline", 'Connect to the internet to close this poll.');
      return;
    }
    setIsClosing(true);
    const result = await closePoll(poll.id);
    setIsClosing(false);
    if (result.ok) setClosedAt(new Date().toISOString());
  }

  const isClosed = closedAt !== null;
  const hasResponded = myResponse !== null;

  return (
    <View style={styles.card}>
      <FeedItemHeader author={poll.author} itemId={poll.id} createdAt={poll.created_at} onDeleted={onDeleted} />
      <PollBadge />
      <ThemedText type="smallBold" style={styles.question}>
        {poll.question}
      </ThemedText>

      {poll.media[0] ? (
        <View style={styles.imageWrapper}>
          <SingleImageMedia
            url={poll.media[0].url}
            id={poll.id}
            aspectRatio={poll.media[0].width && poll.media[0].height ? poll.media[0].width / poll.media[0].height : 4 / 5}
          />
        </View>
      ) : null}

      {isClosed ? (
        <View style={styles.statusRow}>
          <Ionicons name="lock-closed-outline" size={14} color={theme.textSecondary} />
          <ThemedText type="small" themeColor="textSecondary">
            This poll is closed.
          </ThemedText>
        </View>
      ) : hasResponded ? (
        <View style={styles.statusRow}>
          <Ionicons name="checkmark-circle-outline" size={14} color={theme.accent} />
          <ThemedText type="small" style={{ color: theme.accent }}>
            You responded: {RESPONSE_OPTIONS.find((o) => o.value === myResponse)?.label}
          </ThemedText>
        </View>
      ) : (
        <>
          <View style={styles.responseRow}>
            {RESPONSE_OPTIONS.map((option) => (
              <Pressable
                key={option.value}
                onPress={() => (option.value === 'feedback' ? setShowFeedbackInput(true) : handleRespond(option.value))}
                disabled={isResponding}
                accessibilityRole="button"
                style={[styles.responseButton, { borderColor: theme.border }]}>
                <ThemedText type="small">{option.label}</ThemedText>
              </Pressable>
            ))}
          </View>

          {showFeedbackInput ? (
            <View style={styles.feedbackBlock}>
              <TextField
                label="Your feedback"
                value={feedbackText}
                onChangeText={setFeedbackText}
                placeholder="What would make this better?"
                multiline
                numberOfLines={3}
                maxLength={2200}
              />
              <Pressable
                onPress={() => handleRespond('feedback', feedbackText)}
                disabled={isResponding || feedbackText.trim().length === 0}
                accessibilityRole="button"
                style={[styles.submitFeedback, { backgroundColor: theme.accent }]}>
                <ThemedText type="smallBold" style={{ color: theme.accentForeground }}>
                  Submit feedback
                </ThemedText>
              </Pressable>
            </View>
          ) : null}
        </>
      )}

      {respondError ? (
        <ThemedText type="small" style={[styles.errorText, { color: theme.error }]}>
          {respondError}
        </ThemedText>
      ) : null}

      {suggestedCommunities.map((community) => (
        <View key={community.id} style={[styles.inviteRow, { borderColor: theme.border }]}>
          <ThemedText type="small" style={styles.inviteText}>
            Join {community.name}?
          </ThemedText>
          {joinedCommunityIds.has(community.id) ? (
            <ThemedText type="small" themeColor="textSecondary">
              Joined
            </ThemedText>
          ) : (
            <Pressable onPress={() => handleJoin(community.id)} accessibilityRole="button">
              <ThemedText type="smallBold" style={{ color: theme.accent }}>
                Join
              </ThemedText>
            </Pressable>
          )}
        </View>
      ))}

      <View style={styles.footerRow}>
        <Pressable
          onPress={() => router.push(`/comments/${poll.id}`)}
          accessibilityRole="button"
          accessibilityLabel={`${poll.comment_count} ${poll.comment_count === 1 ? 'comment' : 'comments'}. View comments.`}
          style={styles.action}>
          <Ionicons name="chatbubble-outline" size={20} color={theme.textSecondary} />
          <ThemedText type="small" themeColor="textSecondary">
            {poll.comment_count}
          </ThemedText>
        </Pressable>
      </View>

      {isOwner ? (
        <View style={[styles.ownerSection, { borderColor: theme.border }]}>
          <Pressable onPress={handleToggleAnalytics} accessibilityRole="button" style={styles.ownerRow}>
            <ThemedText type="small" style={{ color: theme.accent }}>
              {showAnalytics ? 'Hide results' : 'View results'}
            </ThemedText>
          </Pressable>

          {showAnalytics ? (
            isLoadingAnalytics ? (
              <ThemedText type="small" themeColor="textSecondary">
                Loading…
              </ThemedText>
            ) : analyticsError ? (
              <ThemedText type="small" style={[styles.errorText, { color: theme.error }]}>
                {analyticsError}
              </ThemedText>
            ) : analytics ? (
              <View style={styles.analyticsBlock}>
                <ThemedText type="small" themeColor="textSecondary">
                  {analytics.total_count} {analytics.total_count === 1 ? 'response' : 'responses'}
                </ThemedText>
                <ThemedText type="small">Yes: {analytics.yes_count}</ThemedText>
                <ThemedText type="small">Maybe: {analytics.maybe_count}</ThemedText>
                <ThemedText type="small">No: {analytics.no_count}</ThemedText>
                <ThemedText type="small">Feedback: {analytics.feedback_count}</ThemedText>
              </View>
            ) : null
          ) : null}

          {!isClosed ? (
            <Pressable onPress={handleClose} disabled={isClosing} accessibilityRole="button" style={styles.ownerRow}>
              <ThemedText type="small" style={[styles.closeText, { color: theme.error }]}>
                Close poll
              </ThemedText>
            </Pressable>
          ) : null}
        </View>
      ) : null}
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
  question: {
    fontSize: 18,
  },
  imageWrapper: {
    alignItems: 'center',
    marginTop: Spacing.two,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    marginTop: Spacing.three,
  },
  responseRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
    marginTop: Spacing.three,
  },
  responseButton: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  feedbackBlock: {
    marginTop: Spacing.two,
  },
  submitFeedback: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    marginTop: Spacing.one,
  },
  errorText: {
    marginTop: Spacing.two,
  },
  inviteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    marginTop: Spacing.two,
  },
  inviteText: {
    flex: 1,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.four,
    marginTop: Spacing.three,
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  ownerSection: {
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: Spacing.three,
    paddingTop: Spacing.two,
    gap: Spacing.one,
  },
  ownerRow: {
    paddingVertical: Spacing.one,
  },
  analyticsBlock: {
    gap: 2,
    marginBottom: Spacing.one,
  },
  closeText: {
  },
});
