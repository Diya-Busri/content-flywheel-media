/**
 * Zolop design tokens. Mirrors the palette used in apps/web
 * (app/globals.css) so the two surfaces read as one product — dark-first,
 * purple-to-cyan gradient brand, high contrast.
 */

import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#0B0D18',
    textSecondary: '#5B5D7A',
    background: '#FFFFFF',
    backgroundElement: '#F3F1FA',
    backgroundSelected: '#E7E3F5',
    border: '#E1DEF0',
    accent: '#7C3AED',
    accentForeground: '#FFFFFF',
    success: '#10B981',
    // Frontend audit F0/F1 (Year 1.5) — the shared error/danger token.
    // Added because every screen that shows an error string was
    // hardcoding this same literal independently (43 call sites,
    // confirmed by audit). This is additive only: no existing call site
    // is migrated to it yet — that replacement pass is F7, deliberately
    // kept separate so this token addition carries zero visual risk.
    error: '#FF6B6B',
  },
  dark: {
    text: '#FFFFFF',
    textSecondary: '#A3A8C2',
    background: '#0B0D18',
    backgroundElement: '#141726',
    backgroundSelected: '#1C2036',
    border: '#262B45',
    accent: '#7C3AED',
    accentForeground: '#FFFFFF',
    success: '#10B981',
    error: '#FF6B6B',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

/**
 * Brand palette and gradient — the source of truth for the Zolop wordmark
 * and any gradient-driven UI (e.g. the logo mark). Referenced by shared
 * tokens rather than hardcoded per-component, so the brand gradient only
 * ever needs to change in one place.
 */
export const BrandColors = {
  purple: '#7C3AED',
  blue: '#3B82F6',
  cyan: '#22D3EE',
  green: '#10B981',
  white: '#FFFFFF',
} as const;

export const BrandGradient = [BrandColors.purple, BrandColors.blue, BrandColors.cyan] as const;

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

/**
 * Home Feed Visual Hierarchy — the horizontal inset of a feed card from the
 * screen edge. Single source of truth: FeedItemCard applies it as a margin
 * (so cards float on the darker page), and feed-media subtracts it from
 * MEDIA_WIDTH so media still fits the now-narrower card. Keeping it here
 * keeps the two in sync.
 */
export const FeedCardInset = Spacing.three;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
