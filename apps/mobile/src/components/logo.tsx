import { StyleSheet, Text, View, type TextStyle } from 'react-native';
import Svg, { Defs, LinearGradient as SvgLinearGradient, Path, Stop } from 'react-native-svg';

import { ThemedText } from '@/components/themed-text';
import { BrandColors, BrandGradient } from '@/constants/theme';

/**
 * The gradient "Z" mark is the standalone brand mark (used alone for
 * compact contexts via `iconOnly`); paired with the "olop" wordmark it
 * reads as the full "Zolop" lockup. The gradient is theme-independent — the
 * fixed brand identity, not something that adapts to light/dark mode.
 */
export function Logo({ iconOnly = false }: { iconOnly?: boolean }) {
  return (
    <View style={styles.row}>
      <Svg width={28} height={28} viewBox="0 0 100 100">
        <Defs>
          <SvgLinearGradient id="zGradient" x1="10%" y1="0%" x2="90%" y2="100%">
            <Stop offset="0%" stopColor={BrandGradient[0]} />
            <Stop offset="50%" stopColor={BrandGradient[1]} />
            <Stop offset="100%" stopColor={BrandGradient[2]} />
          </SvgLinearGradient>
        </Defs>
        <Path
          d="M 24 26 L 78 20 L 24 80 L 80 74"
          fill="none"
          stroke="url(#zGradient)"
          strokeWidth={16}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
      {!iconOnly && <ThemedText style={styles.wordmark}>olop</ThemedText>}
    </View>
  );
}

/**
 * Solid brand-purple text, used for the "Discover" half of the brand
 * tagline. A true multi-stop gradient fill on RN Text needs MaskedView,
 * which doesn't render reliably on React Native Web (confirmed — the mask
 * fails silently there); solid purple is the reliable cross-platform
 * choice, distinct enough from the plain white text it's paired with.
 */
export function AccentText({ children, style }: { children: string; style?: TextStyle }) {
  return <Text style={[style, styles.accentText]}>{children}</Text>;
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  wordmark: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  accentText: {
    fontWeight: '800',
    color: BrandColors.purple,
  },
});
