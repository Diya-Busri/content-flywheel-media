import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * First skeleton loader in the app (existing loading states are all
 * ActivityIndicator). Mirrors FeedCard's layout — avatar circle, two text
 * bars, a media rectangle, an engagement-row bar — so the initial-load
 * state doesn't jump when real cards replace it.
 */
export function FeedCardSkeleton() {
  const theme = useTheme();
  const pulse = useSharedValue(0);

  useEffect(() => {
    pulse.value = withRepeat(withTiming(1, { duration: 900, easing: Easing.inOut(Easing.ease) }), -1, true);
  }, [pulse]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: 0.5 + pulse.value * 0.3,
  }));

  const base = theme.backgroundElement;

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Animated.View style={[styles.avatar, { backgroundColor: base }, animatedStyle]} />
        <View style={styles.headerText}>
          <Animated.View style={[styles.bar, { backgroundColor: base, width: '40%' }, animatedStyle]} />
          <Animated.View style={[styles.bar, styles.barSpaced, { backgroundColor: base, width: '25%' }, animatedStyle]} />
        </View>
      </View>
      <Animated.View style={[styles.media, { backgroundColor: base }, animatedStyle]} />
      <Animated.View style={[styles.bar, styles.footerBar, { backgroundColor: base, width: '60%' }, animatedStyle]} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.three,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
  headerText: {
    marginLeft: Spacing.two,
    flex: 1,
  },
  bar: {
    height: 12,
    borderRadius: 6,
  },
  barSpaced: {
    marginTop: Spacing.one,
  },
  media: {
    height: 320,
    borderRadius: 16,
    marginBottom: Spacing.three,
  },
  footerBar: {
    height: 20,
    borderRadius: 6,
  },
});
