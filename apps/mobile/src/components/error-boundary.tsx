import { Ionicons } from '@expo/vector-icons';
import { Component, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/form/primary-button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Colors, Spacing } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

type Props = { children: ReactNode };
type State = { hasError: boolean };

/**
 * F9 (Year 1.5 frontend audit) — the app's first and only error boundary.
 * Before this, an uncaught render-time exception anywhere in the tree
 * crashed the entire app with no recovery path. A class component is
 * required here — React has no hook equivalent for
 * getDerivedStateFromError/componentDidCatch.
 *
 * Deliberately no crash-reporting SDK call in componentDidCatch: F1's own
 * roadmap note defers that vendor decision to F10, and F1–F9 stay
 * vendor-agnostic — this only logs to the console and offers a reset.
 * "Try again" simply clears the error state and re-renders children,
 * which is enough to recover from a transient failure (e.g. a bad item in
 * a list) without needing a full app restart; it won't help for a
 * deterministic bug in whatever crashed, but it's a strictly better
 * outcome than the permanently blank screen this replaces.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: unknown, info: { componentStack?: string | null }) {
    console.error('Uncaught render error:', error, info.componentStack);
  }

  handleReset = () => {
    this.setState({ hasError: false });
  };

  render() {
    if (this.state.hasError) {
      return <ErrorFallback onReset={this.handleReset} />;
    }
    return this.props.children;
  }
}

function ErrorFallback({ onReset }: { onReset: () => void }) {
  const scheme = useColorScheme();
  const theme = Colors[scheme === 'unspecified' ? 'light' : scheme];

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex}>
        <View style={styles.center}>
          <Ionicons name="alert-circle-outline" size={40} color={theme.error} />
          <ThemedText type="subtitle" style={styles.title}>
            Something went wrong
          </ThemedText>
          <ThemedText type="default" themeColor="textSecondary" style={styles.body}>
            An unexpected error occurred. You can try again, or close and reopen the app if the problem continues.
          </ThemedText>
          <PrimaryButton label="Try again" onPress={onReset} />
        </View>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
    gap: Spacing.three,
  },
  title: {
    fontSize: 22,
    textAlign: 'center',
  },
  body: {
    textAlign: 'center',
    maxWidth: 320,
  },
});
