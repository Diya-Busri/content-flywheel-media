import { Alert, Platform } from 'react-native';

export type ConfirmActionOptions = {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
};

/**
 * Cross-platform yes/no confirmation, Promise<boolean> so every call site
 * awaits a plain boolean instead of branching on Alert.alert's own
 * button-callback shape. Required because react-native-web ships
 * Alert.alert as a no-op stub — confirmed via a window.confirm spy
 * showing zero calls despite the triggering press registering — so
 * edit-profile.tsx's avatar/banner Remove buttons never produced any
 * dialog at all on web, silently discarding every removal attempt.
 *
 * On Android, dismissing without tapping a button (back button, tap
 * outside) resolves false via onDismiss rather than leaving the promise
 * pending forever — this still requires an explicit affirmative tap to
 * ever resolve true, so it narrows rather than bypasses confirmation.
 */
export function confirmDestructiveAction({
  title,
  message,
  confirmLabel = 'Remove',
  cancelLabel = 'Cancel',
}: ConfirmActionOptions): Promise<boolean> {
  if (Platform.OS === 'web') {
    const text = message ? `${title}\n\n${message}` : title;
    return Promise.resolve(window.confirm(text));
  }

  return new Promise((resolve) => {
    Alert.alert(
      title,
      message,
      [
        { text: cancelLabel, style: 'cancel', onPress: () => resolve(false) },
        { text: confirmLabel, style: 'destructive', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) }
    );
  });
}
