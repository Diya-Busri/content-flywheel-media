import {
  editProfileSchema,
  loginSchema,
  phoneVerificationSchema,
  requestPasswordResetSchema,
  signUpSchema,
  usernameSetupSchema,
  type CountryCode,
  type EditProfileInput,
  type OwnProfile,
} from '@feedforward/shared';
import type { Session, User } from '@supabase/supabase-js';
import { parsePhoneNumberFromString } from 'libphonenumber-js/mobile';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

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
  acceptedGuidelines: boolean;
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
  signUp: (input: SignUpInput) => Promise<ActionResult>;
  signIn: (input: SignInInput) => Promise<ActionResult>;
  signOut: () => Promise<void>;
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
   * Attaches a phone number to the *currently authenticated* user and sends
   * an OTP to it (via supabase.auth.updateUser + Supabase's configured SMS
   * provider — never a second account, never a phone-primary sign-in).
   * Safe to call again to resend; the UI is responsible for throttling how
   * often it does so (see phone-verify.tsx's countdown).
   */
  startPhoneVerification: (input: StartPhoneVerificationInput) => Promise<ActionResult>;
  /** Confirms the OTP sent by startPhoneVerification for `phone`. */
  verifyPhoneOtp: (phone: string, token: string) => Promise<ActionResult>;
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

export function AuthProvider({ children }: { children: ReactNode }) {
  // When Supabase isn't configured there is nothing to wait on, so isLoading
  // starts false — this avoids a setState call in the effect below for that
  // branch (isSupabaseConfigured is a module-level constant, never changes).
  const [isLoading, setIsLoading] = useState(isSupabaseConfigured);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<OwnProfile | null>(null);

  useEffect(() => {
    if (!supabase) return;

    let isMounted = true;
    let hasResolvedInitialSession = false;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);

      (async () => {
        const nextProfile = newSession ? await fetchOwnProfile(newSession.user.id) : null;
        if (!isMounted) return;
        setProfile(nextProfile);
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
            data: {
              date_of_birth: parsed.data.dateOfBirth,
              username: parsed.data.username,
              country_code: parsed.data.countryCode,
              preferred_language: getDeviceLanguageCode(),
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
        if (!supabase) return;
        await supabase.auth.signOut();
        setProfile(null);
      },

      async requestPasswordReset(email) {
        if (!supabase) return { ok: false, error: 'Supabase is not configured.' };
        const parsed = requestPasswordResetSchema.safeParse({ email });
        if (!parsed.success) {
          return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid email.' };
        }
        const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email);
        if (error) return { ok: false, error: friendlyError(error, 'Could not send reset email.') };
        return { ok: true };
      },

      async resendConfirmationEmail(email) {
        if (!supabase) return { ok: false, error: 'Supabase is not configured.' };
        const { error } = await supabase.auth.resend({ type: 'signup', email });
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

        // date_of_birth/country_code/preferred_language were all captured
        // once at sign-up and stashed in user_metadata — not re-asked here.
        const metadata = session.user.user_metadata ?? {};
        const dateOfBirth = (metadata.date_of_birth as string | undefined) ?? null;
        const countryCode = (metadata.country_code as string | undefined) ?? null;
        const preferredLanguage = (metadata.preferred_language as string | undefined) ?? null;

        const { data, error } = await supabase
          .from('profiles')
          .insert({
            id: session.user.id,
            username: usernameResult.data.username,
            display_name: profileResult.data.displayName,
            bio: profileResult.data.bio ?? null,
            is_private: profileResult.data.isPrivate,
            date_of_birth: dateOfBirth,
            country_code: countryCode,
            preferred_language: preferredLanguage,
          })
          .select('*')
          .single();

        if (error) {
          if (error.code === '23505') return { ok: false, error: 'That username is already taken.' };
          return { ok: false, error: friendlyError(error, 'Could not save profile.') };
        }
        setProfile(data as OwnProfile);
        return { ok: true };
      },

      async updateProfile(input) {
        if (!supabase || !session) return { ok: false, error: 'Not signed in.' };
        const parsed = editProfileSchema.safeParse(input);
        if (!parsed.success) {
          return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid profile.' };
        }

        const { data, error } = await supabase
          .from('profiles')
          .update({
            display_name: parsed.data.displayName,
            bio: parsed.data.bio ?? null,
            is_private: parsed.data.isPrivate,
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
        // check runs.
        await supabase.auth.signOut();
        setProfile(null);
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
    }),
    [isLoading, session, profile]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
}
