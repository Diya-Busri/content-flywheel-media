import type { ReactNode } from 'react';
import { useEffect } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { Motion } from '@/constants/theme';

/**
 * FadeInView — the shared entrance-motion utility.
 *
 * A restrained fade-up on mount (opacity 0→1 + a small translateY settle),
 * mirroring the prototype's fade-up motion language, at the shared Motion
 * timing so every consumer (empty states, onboarding, content-load
 * transitions) moves identically. Built on the app's existing reanimated
 * stack.
 *
 * Accessibility: reduced-motion aware. When the OS "reduce motion" setting is
 * on, content renders instantly at its final state — no fade, no translate.
 *
 * Presentational only: it wraps children in an Animated.View and never changes
 * layout, navigation or behaviour. `delay` (ms) is reserved for future
 * staggering; it is not used to drive any list/virtualized entrance here.
 */
export function FadeInView({
  children,
  style,
  delay = 0,
}: {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  delay?: number;
}) {
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(reduceMotion ? 1 : 0);

  useEffect(() => {
    if (reduceMotion) {
      progress.value = 1;
      return;
    }
    progress.value = withDelay(
      delay,
      withTiming(1, { duration: Motion.durationBase, easing: Easing.out(Easing.ease) }),
    );
  }, [reduceMotion, delay, progress]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * Motion.settleDistance }],
  }));

  return <Animated.View style={[style, animatedStyle]}>{children}</Animated.View>;
}
