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
    // Surface & List Foundation — third text tier + extra surface/border
    // tiers, mirroring the prototype's design tokens (apps/web globals.css).
    textSubtle: '#8A8DA8',
    // Deliberately tinted, not white: Surface cards render on the lighter
    // backgroundElevated (#FFFFFF), so a tinted page is what gives the
    // borderless cards their figure-ground contrast. Reverting this to
    // #FFFFFF flattens every card in the light theme.
    background: '#EAE7F3',
    backgroundElevated: '#FFFFFF',
    backgroundElement: '#F3F1FA',
    backgroundSelected: '#E7E3F5',
    surfaceHover: '#EAE6F7',
    border: '#E1DEF0',
    borderStrong: '#CFCAE8',
    accent: '#7C3AED',
    accentHover: '#8B5CF6',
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
    textSubtle: '#6C7092',
    background: '#0B0D18',
    backgroundElevated: '#191D30',
    backgroundElement: '#141726',
    backgroundSelected: '#1C2036',
    surfaceHover: '#232848',
    border: '#262B45',
    borderStrong: '#343A5C',
    accent: '#7C3AED',
    accentHover: '#9061F5',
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

/**
 * ScreenInset — the single horizontal inset (16) that a surface's edge-aligned
 * content (search bars, section labels, list rows, headers, banners) shares, so
 * everything lines up on one left/right edge. Same value as FeedCardInset by
 * design — chrome aligns to the feed card's edge — and to the web reference's
 * px-4 container. Promoted from a per-surface constant (design-system candidate
 * DSC-1) after it was independently validated on Discover and Notifications.
 */
export const ScreenInset = Spacing.three;

/**
 * Surface & List Foundation — the shared radius scale, mirroring the
 * prototype's tokens (apps/web globals.css: sm .5rem / md .875rem /
 * lg 1.25rem / xl 1.75rem / full). One source of truth so every surface
 * (cards, list rows, inputs) rounds consistently instead of using scattered
 * hardcoded values. The Surface primitive defaults to `lg`.
 */
export const Radius = {
  sm: 8,
  md: 14,
  lg: 20,
  xl: 28,
  full: 999,
} as const;

/**
 * Motion tokens — the shared entrance-motion timing/distance so every fade-up
 * (empty states, onboarding, content-load transitions) settles identically.
 * Populates the design system's named "motion" layer; consumed by FadeInView.
 * Reduced-motion is honoured by the consumer (renders instantly), not encoded
 * here. `durationBase` in ms; `settleDistance` the small upward offset in px
 * that entering content settles from (named by intent, not by the transform
 * axis it happens to drive).
 */
export const Motion = {
  durationBase: 350,
  settleDistance: 8,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
