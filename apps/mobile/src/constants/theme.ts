/**
 * Feed Forward design tokens. Mirrors the palette used in apps/web
 * (app/globals.css) so the two surfaces read as one product — dark-first,
 * restrained lime accent, high contrast.
 */

import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#0A0B0D',
    textSecondary: '#5B5D66',
    background: '#FFFFFF',
    backgroundElement: '#F4F4F5',
    backgroundSelected: '#E7E8EA',
    border: '#E4E4E7',
    accent: '#7FA300',
    accentForeground: '#0A0B02',
    success: '#10B981',
  },
  dark: {
    text: '#F5F6F7',
    textSecondary: '#A3A5AC',
    background: '#08090A',
    backgroundElement: '#141518',
    backgroundSelected: '#1B1C20',
    border: '#26272C',
    accent: '#CDFA3F',
    accentForeground: '#0A0B02',
    success: '#10B981',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
