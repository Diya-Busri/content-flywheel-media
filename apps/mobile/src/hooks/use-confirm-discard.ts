import { useNavigation } from 'expo-router';
import { useEffect } from 'react';
import { Alert, Platform } from 'react-native';

/**
 * F3 (Year 1.5 frontend audit) — one shared "confirm before leaving with
 * unsaved changes" hook, used by every composer instead of each screen
 * inventing its own beforeRemove handling. Every composer already
 * computes its own "is there anything to lose" expression for its Post
 * button's disabled state (e.g. post.tsx's `canPost`, progress-update's
 * `body.trim().length > 0`) — pass that same expression in as
 * `hasUnsavedChanges` rather than tracking a second, parallel "dirty"
 * flag.
 *
 * Intercepts the native header's back button/gesture (and, on web, the
 * browser back action) via React Navigation's own beforeRemove event —
 * the standard mechanism for this, not a custom back-button override.
 * Uses the same Platform.OS === 'web' ? window.confirm : Alert.alert
 * split account-settings.tsx's own sign-out confirmation already
 * establishes, for the same reason documented there: react-native-web's
 * Alert.alert is a documented no-op with no native dialog to call
 * through to.
 *
 * Deliberately does not fire on a successful publish: every composer
 * already clears its own fields (setCaption(''), setBody(''), etc.)
 * before calling router.replace() on success, so hasUnsavedChanges is
 * already false by the time that navigation happens — no separate
 * "just published" flag is needed here.
 */
export function useConfirmDiscard(
  hasUnsavedChanges: boolean,
  message = "You'll lose what you've written if you leave now."
) {
  const navigation = useNavigation();

  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove', (e) => {
      if (!hasUnsavedChanges) return;
      e.preventDefault();

      if (Platform.OS === 'web') {
        if (window.confirm(message)) {
          navigation.dispatch(e.data.action);
        }
        return;
      }

      Alert.alert('Discard this?', message, [
        { text: 'Keep editing', style: 'cancel' },
        { text: 'Discard', style: 'destructive', onPress: () => navigation.dispatch(e.data.action) },
      ]);
    });

    return unsubscribe;
  }, [navigation, hasUnsavedChanges, message]);
}
