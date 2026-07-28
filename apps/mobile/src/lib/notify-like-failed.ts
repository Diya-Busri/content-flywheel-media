import { Alert } from 'react-native';

/**
 * Single point of user feedback for a failed like write, shared by both
 * toggleLike paths (the card feed's feed-context.tsx and the dedicated
 * video feed's use-video-feed.ts). Reuses Alert — the same primitive both
 * hooks' offline pre-check already uses — because the app has no transient
 * toast/snackbar primitive that fits an event-driven, cross-screen message
 * (OfflineNotice/PublishSuccessNotice are persistent, screen-bound banners,
 * not transient feedback). Only reached after a write is actually attempted
 * and comes back `!ok`; the offline case returns earlier with its own
 * alert, so the two never double up.
 *
 * The module-level guard collapses rapid repeat failures — a user tapping
 * a failing like several times — into a single alert (the "avoid duplicate
 * feedback" requirement), and resets when that alert is dismissed.
 */
let isAlertVisible = false;

export function notifyLikeWriteFailed(): void {
  if (isAlertVisible) return;
  isAlertVisible = true;
  const dismiss = () => {
    isAlertVisible = false;
  };
  Alert.alert("Couldn't save your like", 'Please try again.', [{ text: 'OK', onPress: dismiss }], {
    onDismiss: dismiss,
  });
}

/** Test-only: reset the module-level de-dupe guard between test cases. */
export function resetLikeWriteFailedAlertForTests(): void {
  isAlertVisible = false;
}
