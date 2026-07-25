import {
  changeEmailSchema,
  editProfileSchema,
  LEGAL_VERSIONS,
  loginSchema,
  phoneVerificationSchema,
  requestPasswordResetSchema,
  resetPasswordSchema,
  signUpSchema,
  usernameSetupSchema,
  type ChangeEmailInput,
  type CountryCode,
  type EditProfileInput,
  type LegalConsentEvent,
  type MarketingPreference,
  type OwnProfile,
  type ResetPasswordInput,
} from '@feedforward/shared';
import type { Session, User } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import { parsePhoneNumberFromString } from 'libphonenumber-js/mobile';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { completeSessionFromUrl } from '@/lib/auth-links';
import { getDeviceLanguageCode } from '@/lib/locale';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';

export type ActionResult = { ok: true } | { ok: false; error: string };

type SignUpInput = {
  email: string;
  password: string;
  confirmPassword: string;
  dateOfBirth: string;
  username: string;
  countryCode: string;
  /** Raw national-format digits (no dial code); optional. */
  phone?: string;
  /** Combined ToS + Privacy Policy + Community Guidelines acceptance. */
  acceptedLegalTerms: boolean;
  /** Always optional, always separate from acceptedLegalTerms. */
  marketingOptIn: boolean;
};

type SignInInput = { email: string; password: string };

type CreateProfileInput = EditProfileInput & { username: string };

type StartPhoneVerificationInput = { countryCode: string; phone: string };

const AuthContext = createContext<AuthContextValue | null>(null);

type AuthContextValue = {
  isConfigured: boolean;
  isLoading: boolean;
  session: Session | null;
  user: User | null;
  profile: OwnProfile | null;
  /** From auth.users, not profiles — Supabase Auth is the source of truth
   * for phone/phone verification, per product decision. Null until a phone
   * has been attached (via startPhoneVerification), regardless of whether
   * it's confirmed yet. */
  phone: string | null;
  /** Non-null only once the attached phone has been confirmed via OTP. */
  phoneVerifiedAt: string | null;
  /** The most recent legal_consent_events row for this user — immutable,
   * never re-fetched-and-mutated, only replaced by a fresh row on a new
   * acceptance event. Null until sign-up completes. */
  latestLegalConsent: LegalConsentEvent | null;
  /** Current, mutable marketing_preferences row. Null if no row exists yet
   * (e.g. the sign-up RPC's best-effort marketing insert failed) — every
   * read of this should treat null the same as "not opted in", never as
   * "unknown, assume true". */
  marketingPreference: MarketingPreference | null;
  /**
   * True once an incoming password-recovery link has been detected — set
   * regardless of whether establishing the recovery session succeeded, so
   * RootNavigator can route to the reset-password screen either way (to
   * show the actual form, or to show an expired/invalid state). Cleared by
   * acknowledgePasswordRecovery.
   */
  passwordRecoveryPending: boolean;
  /** Set only when a recovery link failed (expired/already used/other). */
  passwordRecoveryError: string | null;
  /** True while an incoming auth link (confirmation or recovery) is being
   * exchanged for a session — drives the reset-password screen's loading
   * state. */
  isProcessingAuthLink: boolean;
  /**
   * Set when a non-recovery auth link (signup confirmation) fails to
   * establish a session — expired, already used, or otherwise invalid.
   * Unlike passwordRecoveryPending, this has no session to route around;
   * it just needs to be shown once, on whatever screen the user lands on
   * next, then cleared. See confirmation-link-error.tsx.
   */
  confirmationLinkError: string | null;
  signUp: (input: SignUpInput) => Promise<ActionResult>;
  signIn: (input: SignInInput) => Promise<ActionResult>;
  signOut: () => Promise<ActionResult>;
  requestPasswordReset: (email: string) => Promise<ActionResult>;
  /** Resends the sign-up confirmation email (not password reset). */
  resendConfirmationEmail: (email: string) => Promise<ActionResult>;
  /**
   * 'unknown' means the check itself failed (network/RPC error) — distinct
   * from 'taken', so the UI doesn't tell someone their username is taken
   * when the real problem is that the check couldn't run at all.
   */
  checkUsernameAvailable: (username: string) => Promise<'available' | 'taken' | 'unknown'>;
  /**
   * Creates the profiles row in one shot (username + display name + bio +
   * privacy + country/language pulled from sign-up metadata). This is the
   * single moment `profile` goes from null to non-null, which is what
   * RootNavigator's Stack.Protected guards use to leave the onboarding
   * group — so it only fires once onboarding is fully complete.
   */
  createProfile: (input: CreateProfileInput) => Promise<ActionResult>;
  updateProfile: (input: EditProfileInput) => Promise<ActionResult>;
  refreshProfile: () => Promise<void>;
  deleteAccount: (password: string) => Promise<ActionResult>;
  /**
   * Updates the user's marketing preference only — never touches
   * legal_consent_events. Upserts (rather than a strict update) so this
   * also recovers the case where no marketing_preferences row exists yet
   * (e.g. sign-up's best-effort insert failed). source is always
   * 'account_settings' since this is the only place this is called from.
   */
  updateMarketingPreference: (optIn: boolean) => Promise<ActionResult>;
  /**
   * Attaches a phone number to the *currently authenticated* user and sends
   * an OTP to it (via supabase.auth.updateUser + Supabase's configured SMS
   * provider — never a second account, never a phone-primary sign-in).
   * Safe to call again to resend; the UI is responsible for throttling how
   * often it does so (see phone-verify.tsx's countdown).
   */
  startPhoneVerification: (input: StartPhoneVerificationInput) => Promise<ActionResult>;
  /** Confirms the OTP sent by startPhoneVerification for `phone`. */
  verifyPhoneOtp: (phone: string, token: string) => Promise<ActionResult>;
  /**
   * Sets a new password for the currently active session. Used both by
   * reset-password.tsx (reachable only once a recovery link has
   * established a session — see passwordRecoveryPending above) and by
   * change-password.tsx (an ordinary signed-in user) — the method itself
   * doesn't care which kind of session it is, only that one exists.
   */
  updatePassword: (input: ResetPasswordInput) => Promise<ActionResult>;
  /**
   * Requests a new email address for the currently signed-in user.
   * Supabase sends confirmation link(s) to the new address (and, if the
   * project's "Secure email change" setting is on, to the old address too)
   * — the address on `session.user.email` doesn't change until that's
   * confirmed. `session.user.new_email` reflects the pending address in
   * the meantime.
   */
  requestEmailChange: (input: ChangeEmailInput) => Promise<ActionResult>;
  /** Clears the recovery flags, letting normal routing resume — call once
   * the reset-password screen has succeeded or the user backs out. */
  acknowledgePasswordRecovery: () => void;
  /** Clears confirmationLinkError — call once the user has acknowledged
   * the expired-link screen and is routed elsewhere. */
  acknowledgeConfirmationLinkError: () => void;
  /**
   * Marks goal/intent onboarding as finished or explicitly skipped. This,
   * not just profile existence, is what RootNavigator's guards use to
   * decide the onboarding stack is done — goal capture must stay
   * skippable without being re-shown every session.
   */
  completeGoalOnboarding: () => Promise<ActionResult>;
};

function friendlyError(error: unknown, fallback: string): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message.length > 0) return message;
  }
  return fallback;
}

async function fetchOwnProfile(userId: string): Promise<OwnProfile | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
  if (error) {
    console.warn('[auth] failed to load profile:', error.message);
    return null;
  }
  return (data as OwnProfile | null) ?? null;
}

async function fetchLatestLegalConsent(userId: string): Promise<LegalConsentEvent | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('legal_consent_events')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    console.warn('[auth] failed to load legal consent event:', error.message);
    return null;
  }
  return (data as LegalConsentEvent | null) ?? null;
}

async function fetchMarketingPreference(userId: string): Promise<MarketingPreference | null> {
  if (!supabase) return null;
  // maybeSingle, not single: absence is a real, valid state (e.g. the
  // sign-up RPC's best-effort marketing insert failed) — every caller
  // treats a null result as "not opted in", never as an error.
  const { data, error } = await supabase
    .from('marketing_preferences')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) {
    console.warn('[auth] failed to load marketing preference:', error.message);
    return null;
  }
  return (data as MarketingPreference | null) ?? null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  // When Supabase isn't configured there is nothing to wait on, so isLoading
  // starts false — this avoids a setState call in the effect below for that
  // branch (isSupabaseConfigured is a module-level constant, never changes).
  const [isLoading, setIsLoading] = useState(isSupabaseConfigured);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<OwnProfile | null>(null);
  const [latestLegalConsent, setLatestLegalConsent] = useState<LegalConsentEvent | null>(null);
  const [marketingPreference, setMarketingPreference] = useState<MarketingPreference | null>(null);
  const [passwordRecoveryPending, setPasswordRecoveryPending] = useState(false);
  const [passwordRecoveryError, setPasswordRecoveryError] = useState<string | null>(null);
  const [isProcessingAuthLink, setIsProcessingAuthLink] = useState(false);
  const [confirmationLinkError, setConfirmationLinkError] = useState<string | null>(null);

  // Deep-link handling: the same incoming URL can arrive two ways — as the
  // URL that launched the app (cold start) or as an event while the app is
  // already running (warm open). Both are funneled through the one
  // completeSessionFromUrl call so a single-use code/token is never
  // exchanged twice. A successful confirmation link resolves silently (the
  // existing onAuthStateChange listener above picks up the resulting
  // session on its own); recovery links set passwordRecoveryPending, which
  // RootNavigator uses to route to the reset-password screen ahead of
  // normal routing; a failed confirmation link sets confirmationLinkError,
  // which RootNavigator routes to confirmation-link-error.tsx the same way.
  useEffect(() => {
    if (!supabase) return;

    let isMounted = true;

    async function handleUrl(url: string | null) {
      if (!url || !isMounted) return;
      setIsProcessingAuthLink(true);
      const outcome = await completeSessionFromUrl(url);
      if (!isMounted) return;
      setIsProcessingAuthLink(false);

      if (outcome.kind === 'recovery_ready') {
        setPasswordRecoveryError(null);
        setPasswordRecoveryPending(true);
      } else if (outcome.kind === 'recovery_failed') {
        setPasswordRecoveryError(outcome.message);
        setPasswordRecoveryPending(true);
      } else if (outcome.kind === 'failed') {
        console.warn('[auth] could not process auth link:', outcome.message);
        setConfirmationLinkError(outcome.message);
      }
    }

    Linking.getInitialURL().then(handleUrl);
    const subscription = Linking.addEventListener('url', ({ url }) => {
      handleUrl(url);
    });

    return () => {
      isMounted = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (!supabase) return;

    let isMounted = true;
    let hasResolvedInitialSession = false;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);

      (async () => {
        const [nextProfile, nextLegalConsent, nextMarketingPreference] = newSession
          ? await Promise.all([
              fetchOwnProfile(newSession.user.id),
              fetchLatestLegalConsent(newSession.user.id),
              fetchMarketingPreference(newSession.user.id),
            ])
          : [null, null, null];
        if (!isMounted) return;
        setProfile(nextProfile);
        setLatestLegalConsent(nextLegalConsent);
        setMarketingPreference(nextMarketingPreference);
        if (!hasResolvedInitialSession) {
          hasResolvedInitialSession = true;
          setIsLoading(false);
        }
      })();
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      isConfigured: isSupabaseConfigured,
      isLoading,
      session,
      user: session?.user ?? null,
      profile,
      phone: session?.user.phone ?? null,
      phoneVerifiedAt: session?.user.phone_confirmed_at ?? null,
      latestLegalConsent,
      marketingPreference,
      passwordRecoveryPending,
      passwordRecoveryError,
      isProcessingAuthLink,
      confirmationLinkError,

      async signUp(input) {
        if (!supabase) return { ok: false, error: 'Supabase is not configured.' };
        const parsed = signUpSchema.safeParse(input);
        if (!parsed.success) {
          return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid details.' };
        }

        // Phone is captured but never attached here — attaching a phone is
        // its own, separately-verified action on an authenticated user
        // (see startPhoneVerification), never part of email/password
        // sign-up. It's stashed E.164-normalized so the phone-verify screen
        // can pre-fill it later without asking twice.
        let pendingPhone: string | undefined;
        if (parsed.data.phone && parsed.data.phone.trim().length > 0) {
          pendingPhone = parsePhoneNumberFromString(
            parsed.data.phone,
            parsed.data.countryCode as CountryCode
          )?.number;
        }

        const { error } = await supabase.auth.signUp({
          email: parsed.data.email,
          password: parsed.data.password,
          options: {
            // Linking.createURL resolves to the zolop:// scheme natively and
            // to the current origin on web (Expo web / a future deployed
            // site) — one call, correct on every platform. No specific path:
            // confirmation doesn't route anywhere in-app, it just needs to
            // land somewhere real instead of a dead localhost connection.
            emailRedirectTo: Linking.createURL('/'),
            data: {
              date_of_birth: parsed.data.dateOfBirth,
              username: parsed.data.username,
              country_code: parsed.data.countryCode,
              preferred_language: getDeviceLanguageCode(),
              // The exact versions accepted, read from the same constants
              // the sign-up screen's checkbox and the document screen both
              // read from — never hardcoded separately. Actually written to
              // legal_consent_events by createProfile's RPC call below,
              // once a session exists to insert under.
              terms_version: LEGAL_VERSIONS.terms,
              privacy_version: LEGAL_VERSIONS.privacy,
              community_guidelines_version: LEGAL_VERSIONS.communityGuidelines,
              marketing_opt_in: parsed.data.marketingOptIn,
              ...(pendingPhone ? { pending_phone: pendingPhone } : {}),
            },
          },
        });
        if (error) return { ok: false, error: friendlyError(error, 'Could not create account.') };
        return { ok: true };
      },

      async signIn(input) {
        if (!supabase) return { ok: false, error: 'Supabase is not configured.' };
        const parsed = loginSchema.safeParse(input);
        if (!parsed.success) {
          return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid details.' };
        }
        const { error } = await supabase.auth.signInWithPassword(parsed.data);
        if (error) return { ok: false, error: friendlyError(error, 'Could not log in.') };
        return { ok: true };
      },

      async signOut() {
        if (!supabase) return { ok: false, error: 'Supabase is not configured.' };
        const { error } = await supabase.auth.signOut();
        if (error) return { ok: false, error: friendlyError(error, 'Could not sign out.') };
        // Belt-and-suspenders: onAuthStateChange (above) already clears
        // session/profile/consent/marketing once SIGNED_OUT fires, but that
        // fetch is async — this avoids a stale-profile flash in the gap.
        setProfile(null);
        return { ok: true };
      },

      async requestPasswordReset(email) {
        if (!supabase) return { ok: false, error: 'Supabase is not configured.' };
        const parsed = requestPasswordResetSchema.safeParse({ email });
        if (!parsed.success) {
          return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid email.' };
        }
        // Routes specifically to /reset-password — unlike signUp above, this
        // one does need a specific in-app destination, since that's the
        // only screen that can act on a recovery session.
        const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
          redirectTo: Linking.createURL('/reset-password'),
        });
        if (error) return { ok: false, error: friendlyError(error, 'Could not send reset email.') };
        return { ok: true };
      },

      async resendConfirmationEmail(email) {
        if (!supabase) return { ok: false, error: 'Supabase is not configured.' };
        const { error } = await supabase.auth.resend({
          type: 'signup',
          email,
          options: { emailRedirectTo: Linking.createURL('/') },
        });
        if (error) return { ok: false, error: friendlyError(error, 'Could not resend the email.') };
        return { ok: true };
      },

      async checkUsernameAvailable(username) {
        if (!supabase) return 'unknown';
        const { data, error } = await supabase.rpc('username_available', { check_username: username });
        if (error) {
          console.warn('[auth] username availability check failed:', error.message);
          return 'unknown';
        }
        return data ? 'available' : 'taken';
      },

      async createProfile(input) {
        if (!supabase || !session) return { ok: false, error: 'Not signed in.' };

        const usernameResult = usernameSetupSchema.safeParse({ username: input.username });
        if (!usernameResult.success) {
          return { ok: false, error: usernameResult.error.issues[0]?.message ?? 'Invalid username.' };
        }
        const profileResult = editProfileSchema.safeParse(input);
        if (!profileResult.success) {
          return { ok: false, error: profileResult.error.issues[0]?.message ?? 'Invalid profile.' };
        }

        // Everything captured once at sign-up and stashed in
        // user_metadata — not re-asked here. Falls back to the current
        // LEGAL_VERSIONS constants only in the defensive case metadata is
        // somehow missing a version (never expected in normal use, since
        // signUp always sets these).
        const metadata = session.user.user_metadata ?? {};
        const dateOfBirth = (metadata.date_of_birth as string | undefined) ?? null;
        const countryCode = (metadata.country_code as string | undefined) ?? null;
        const preferredLanguage = (metadata.preferred_language as string | undefined) ?? null;
        const termsVersion = (metadata.terms_version as string | undefined) ?? LEGAL_VERSIONS.terms;
        const privacyVersion = (metadata.privacy_version as string | undefined) ?? LEGAL_VERSIONS.privacy;
        const communityGuidelinesVersion =
          (metadata.community_guidelines_version as string | undefined) ?? LEGAL_VERSIONS.communityGuidelines;
        const marketingOptIn = Boolean(metadata.marketing_opt_in);

        // Atomic: profile row + immutable legal_consent_events row commit
        // together or not at all (security invoker — runs as this user,
        // so the RLS insert policies on all three tables still apply
        // exactly as if the client ran each insert itself). Only the
        // marketing_preferences insert inside the RPC is best-effort; see
        // the migration's function comment.
        const { data, error } = await supabase.rpc('create_profile_with_consent', {
          p_username: usernameResult.data.username,
          p_display_name: profileResult.data.displayName,
          p_bio: profileResult.data.bio ?? null,
          p_is_private: profileResult.data.isPrivate,
          p_date_of_birth: dateOfBirth,
          p_country_code: countryCode,
          p_preferred_language: preferredLanguage,
          p_terms_version: termsVersion,
          p_privacy_version: privacyVersion,
          p_community_guidelines_version: communityGuidelinesVersion,
          p_marketing_email_opt_in: marketingOptIn,
          p_source: 'mobile_signup',
        });

        if (error) {
          if (error.code === '23505') return { ok: false, error: 'That username is already taken.' };
          return { ok: false, error: friendlyError(error, 'Could not save profile.') };
        }

        const result = data as { profile: OwnProfile; marketing_recorded: boolean } | null;
        if (!result?.profile) {
          return { ok: false, error: 'Could not save profile.' };
        }
        setProfile(result.profile);

        // Authoritative re-fetch rather than reconstructing state from the
        // RPC's summary flag — cheap, and correct even in the (rare) case
        // marketing_recorded came back false.
        const [nextLegalConsent, nextMarketingPreference] = await Promise.all([
          fetchLatestLegalConsent(session.user.id),
          fetchMarketingPreference(session.user.id),
        ]);
        setLatestLegalConsent(nextLegalConsent);
        setMarketingPreference(nextMarketingPreference);

        return { ok: true };
      },

      async updateProfile(input) {
        if (!supabase || !session) return { ok: false, error: 'Not signed in.' };
        const parsed = editProfileSchema.safeParse(input);
        if (!parsed.success) {
          return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid profile.' };
        }

        // account_mode omitted (undefined) is dropped by JSON.stringify
        // before this reaches PostgREST, so a caller that doesn't supply
        // it (there is none today, but editProfileSchema's accountMode is
        // optional specifically so createProfile() can keep reusing this
        // same schema at sign-up) leaves the column untouched rather than
        // nulling it — PostgREST's update only ever touches supplied keys.
        const { data, error } = await supabase
          .from('profiles')
          .update({
            display_name: parsed.data.displayName,
            bio: parsed.data.bio ?? null,
            is_private: parsed.data.isPrivate,
            account_mode: parsed.data.accountMode,
          })
          .eq('id', session.user.id)
          .select('*')
          .single();

        if (error) return { ok: false, error: friendlyError(error, 'Could not update profile.') };
        setProfile(data as OwnProfile);
        return { ok: true };
      },

      async refreshProfile() {
        if (!session) return;
        const nextProfile = await fetchOwnProfile(session.user.id);
        setProfile(nextProfile);
      },

      async deleteAccount(password) {
        if (!supabase || !session) return { ok: false, error: 'Not signed in.' };
        const email = session.user.email;
        if (!email) return { ok: false, error: 'Account has no email on file.' };

        const { error: reauthError } = await supabase.auth.signInWithPassword({ email, password });
        if (reauthError) return { ok: false, error: 'Incorrect password.' };

        const { data, error } = await supabase.functions.invoke('delete-account', {
          body: { confirm: true },
        });
        if (error) return { ok: false, error: friendlyError(error, 'Could not delete account.') };
        const responseError = (data as { error?: string } | null)?.error;
        if (responseError) return { ok: false, error: responseError };

        // The auth.users row is gone server-side now; drop the local session
        // too so no protected screen can flash before the next auth state
        // check runs. legal_consent_events and marketing_preferences rows
        // are gone too, via their auth.users FK cascade — nothing further
        // to clean up here beyond local state.
        await supabase.auth.signOut();
        setProfile(null);
        setLatestLegalConsent(null);
        setMarketingPreference(null);
        return { ok: true };
      },

      async updateMarketingPreference(optIn) {
        if (!supabase || !session) return { ok: false, error: 'Not signed in.' };

        // Upsert, not a strict update: recovers the case where no
        // marketing_preferences row exists yet (e.g. sign-up's best-effort
        // insert failed) rather than erroring on a missing row. Never
        // touches legal_consent_events.
        const { data, error } = await supabase
          .from('marketing_preferences')
          .upsert(
            {
              user_id: session.user.id,
              marketing_email_opt_in: optIn,
              marketing_consent_updated_at: new Date().toISOString(),
              source: 'account_settings',
            },
            { onConflict: 'user_id' }
          )
          .select('*')
          .single();

        if (error) return { ok: false, error: friendlyError(error, 'Could not update your preference.') };
        setMarketingPreference(data as MarketingPreference);
        return { ok: true };
      },

      async startPhoneVerification(input) {
        if (!supabase || !session) return { ok: false, error: 'Not signed in.' };
        const parsed = phoneVerificationSchema.safeParse(input);
        if (!parsed.success) {
          return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid phone number.' };
        }

        const e164 = parsePhoneNumberFromString(parsed.data.phone, parsed.data.countryCode as CountryCode)
          ?.number;
        if (!e164) {
          return { ok: false, error: 'Enter a valid phone number.' };
        }

        // Attaches to *this* signed-in user and sends an OTP via whichever
        // SMS provider is configured in the Supabase dashboard (never
        // Twilio or any other provider referenced directly here — the app
        // only ever talks to Supabase Auth). Does not create a session or
        // a second account: the phone isn't confirmed until verifyPhoneOtp
        // succeeds.
        const { error } = await supabase.auth.updateUser({ phone: e164 });
        if (error) return { ok: false, error: friendlyError(error, 'Could not send verification code.') };
        return { ok: true };
      },

      async verifyPhoneOtp(phone, token) {
        if (!supabase || !session) return { ok: false, error: 'Not signed in.' };
        const parsedToken = /^\d{6}$/.test(token);
        if (!parsedToken) return { ok: false, error: 'Enter the 6-digit code.' };

        const { error } = await supabase.auth.verifyOtp({ phone, token, type: 'phone_change' });
        if (error) return { ok: false, error: friendlyError(error, 'Could not verify code.') };
        // verifyOtp updates the session server-side; onAuthStateChange
        // picks up the new session (with phone_confirmed_at set)
        // automatically, no manual refresh needed here.
        return { ok: true };
      },

      async completeGoalOnboarding() {
        if (!supabase || !session) return { ok: false, error: 'Not signed in.' };
        const { data, error } = await supabase
          .from('profiles')
          .update({ goal_onboarding_completed_at: new Date().toISOString() })
          .eq('id', session.user.id)
          .select('*')
          .single();
        if (error) return { ok: false, error: friendlyError(error, 'Could not continue.') };
        setProfile(data as OwnProfile);
        return { ok: true };
      },

      async updatePassword(input) {
        if (!supabase || !session) return { ok: false, error: 'Not signed in.' };
        const parsed = resetPasswordSchema.safeParse(input);
        if (!parsed.success) {
          return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid password.' };
        }
        const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
        if (error) return { ok: false, error: friendlyError(error, 'Could not update password.') };
        return { ok: true };
      },

      async requestEmailChange(input) {
        if (!supabase || !session) return { ok: false, error: 'Not signed in.' };
        const parsed = changeEmailSchema.safeParse(input);
        if (!parsed.success) {
          return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid email address.' };
        }
        const { error } = await supabase.auth.updateUser({ email: parsed.data.email });
        if (error) return { ok: false, error: friendlyError(error, 'Could not change email address.') };
        // Supabase's own updateUser response already reflects new_email —
        // no separate refetch needed; the existing onAuthStateChange
        // listener (a USER_UPDATED event fires here) also keeps `session`
        // in sync for any other screen reading session.user.new_email.
        return { ok: true };
      },

      acknowledgePasswordRecovery() {
        setPasswordRecoveryPending(false);
        setPasswordRecoveryError(null);
      },

      acknowledgeConfirmationLinkError() {
        setConfirmationLinkError(null);
      },
    }),
    [
      isLoading,
      session,
      profile,
      latestLegalConsent,
      marketingPreference,
      passwordRecoveryPending,
      passwordRecoveryError,
      isProcessingAuthLink,
      confirmationLinkError,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
}
