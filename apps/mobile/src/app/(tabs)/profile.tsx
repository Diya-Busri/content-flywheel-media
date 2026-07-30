import { isFeatureEnabled, supportsBrandLogo } from '@feedforward/shared';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/form/primary-button';
import { AccountModeBadge } from '@/components/profile/account-mode-badge';
import { FollowCounts } from '@/components/profile/follow-counts';
import { MomentumSummary } from '@/components/profile/momentum-summary';
import { ProfileContentList } from '@/components/profile/profile-content-list';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BrandGradient, ScreenInset, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth-context';
import { useFollowCounts } from '@/lib/use-follow-counts';
import { getProfileMediaUrl } from '@/lib/use-profile-media';
import { openProfileLink, useProfileLinks } from '@/lib/use-profile-links';

const AVATAR_UI_ENABLED = isFeatureEnabled('profile_customisation_v1');
// Gates the self-facing momentum signal — it reads get_weekly_review and
// taps into the Weekly Review screen, so both live behind the same flag.
const MOMENTUM_ENABLED = isFeatureEnabled('weekly_review_v1');

/**
 * ProfileContentList's own FlashList is this screen's only scrolling
 * owner — the profile-metadata block below (avatar/name/bio/Edit profile)
 * is passed in as its ListHeaderComponent rather than sitting in a
 * separate ScrollView, so there's never a virtualized list nested inside
 * another vertical scroller.
 */
export default function ProfileScreen() {
  const theme = useTheme();
  const { profile } = useAuth();
  const { links } = useProfileLinks();
  const { followerCount, followingCount, isLoading: isFollowCountsLoading } = useFollowCounts(profile?.id ?? null);

  if (!profile) {
    // Guarded by RootNavigator: this tab only mounts once a profile exists.
    return null;
  }

  const avatarUrl = AVATAR_UI_ENABLED ? getProfileMediaUrl(profile.avatar_path) : null;
  const bannerUrl = AVATAR_UI_ENABLED ? getProfileMediaUrl(profile.banner_path) : null;
  // Gated only by account_mode (Task 8.3), independent of
  // profile_customisation_v1 — see edit-profile.tsx's own note. Renders
  // nothing when the mode is 'personal', even if brand_logo_path happens
  // to hold a value from a prior creator/business period (Task 8.2: mode
  // switching never clears it, only hides it).
  const logoEligible = supportsBrandLogo(profile.account_mode);
  const logoUrl = logoEligible ? getProfileMediaUrl(profile.brand_logo_path) : null;

  const header = (
    <View>
      <View style={styles.header}>
        <ThemedText type="smallBold">Profile</ThemedText>
        <Pressable
          onPress={() => router.push('/account-settings')}
          hitSlop={12}
          accessibilityLabel="Account settings"
          accessibilityRole="button">
          <Ionicons name="settings-outline" size={22} color={theme.text} />
        </Pressable>
      </View>

      {/* Uploaded banner if present; otherwise a subtle BrandGradient
          fallback (Slice 2A) so the profile top always reads as finished
          and branded rather than empty. Same slot/dimensions either way. */}
      {bannerUrl ? (
        <Image source={{ uri: bannerUrl }} style={styles.banner} contentFit="cover" />
      ) : (
        <LinearGradient
          colors={[...BrandGradient]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.banner, styles.bannerFallback]}
        />
      )}

      <View style={styles.content}>
        <View style={[styles.avatar, { backgroundColor: theme.backgroundElement, borderColor: theme.borderStrong }]}>
          {avatarUrl ? (
            <Image source={{ uri: avatarUrl }} style={styles.avatarImage} contentFit="cover" />
          ) : (
            <Ionicons name="person" size={36} color={theme.textSecondary} />
          )}
        </View>

        {/* No fallback art when absent or ineligible — same posture as
            banner (unlike avatar's initial-letter fallback). */}
        {logoUrl ? (
          <Image source={{ uri: logoUrl }} style={styles.logo} contentFit="cover" accessibilityLabel="Profile logo" />
        ) : null}

        <View style={styles.nameRow}>
          <ThemedText type="subtitle" style={styles.displayName}>
            {profile.display_name || profile.username}
          </ThemedText>
          {profile.is_private ? (
            <Ionicons name="lock-closed" size={16} color={theme.textSecondary} />
          ) : null}
        </View>
        <ThemedText type="default" themeColor="textSecondary">
          @{profile.username}
        </ThemedText>

        <FollowCounts followerCount={followerCount} followingCount={followingCount} isLoading={isFollowCountsLoading} />

        <AccountModeBadge mode={profile.account_mode} />

        {/* Self-facing momentum: your own progress this week, shown only on
            your own profile, next to the follow counts. Renders nothing
            while its review loads or is unavailable. */}
        {MOMENTUM_ENABLED ? <MomentumSummary /> : null}

        {profile.bio ? (
          <ThemedText type="default" style={styles.bio}>
            {profile.bio}
          </ThemedText>
        ) : null}

        <View style={styles.actions}>
          <PrimaryButton
            label="Edit profile"
            variant="secondary"
            onPress={() => router.push('/edit-profile')}
          />
        </View>

        {AVATAR_UI_ENABLED && links.length > 0 ? (
          <View style={styles.linksList}>
            <ThemedText type="smallBold" themeColor="textSecondary">
              Offers
            </ThemedText>
            {links.map((link) => (
              <Pressable
                key={link.id}
                // A failed open is silently ignored here — a broken link
                // isn't worth interrupting the viewer with an alert; the
                // owner can remove it from edit-profile.
                onPress={() => openProfileLink(link.url)}
                accessibilityRole="link">
                <ThemedText type="default" themeColor="accent">
                  {link.label || link.url}
                </ThemedText>
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>

      <View style={styles.sectionDivider} />
    </View>
  );

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex}>
        <ProfileContentList authorId={profile.id} contentIsAccessible header={header} ownerTabs />
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    // The shared screen-edge inset (DSC-1) — aligns the Profile title/settings
    // row with the post cards below and with the Discover/Notifications
    // headers. The centered metadata block below stays at its own padding
    // (DSC-1 excludes centered content).
    paddingHorizontal: ScreenInset,
    paddingVertical: Spacing.three,
  },
  banner: {
    width: '100%',
    aspectRatio: 3,
  },
  bannerFallback: {
    // Dimmed so the brand gradient reads as a subtle branded strip against
    // the dark page, not a loud rainbow (mirrors the prototype's opacity-40).
    opacity: 0.4,
  },
  content: {
    alignItems: 'center',
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
  },
  avatar: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.three,
    overflow: 'hidden',
    // Slice 2B — subtle neutral ring for definition (borderColor set inline
    // from theme.borderStrong). Border-box, so the avatar stays 88px.
    borderWidth: 2,
  },
  avatarImage: {
    width: 88,
    height: 88,
  },
  logo: {
    width: 40,
    height: 40,
    borderRadius: 8,
    marginBottom: Spacing.three,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  displayName: {
    fontSize: 22,
  },
  bio: {
    marginTop: Spacing.three,
    textAlign: 'center',
    maxWidth: 320,
  },
  actions: {
    marginTop: Spacing.four,
    alignSelf: 'stretch',
  },
  linksList: {
    marginTop: Spacing.three,
    alignItems: 'center',
    gap: Spacing.one,
  },
  sectionDivider: {
    height: Spacing.four,
    alignSelf: 'stretch',
  },
});
