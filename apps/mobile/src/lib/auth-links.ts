import { isAuthLink, parseAuthLinkParams } from '@feedforward/shared';

import { supabase } from '@/lib/supabase';

/**
 * Result of processing one incoming URL (cold-start launch URL, or a link
 * opened while the app is already running — see auth-context.tsx, which
 * calls this from exactly one place so a single-use code/token is never
 * exchanged twice).
 *
 * - `ignored`: not a Supabase Auth link at all (or Supabase isn't configured)
 * - `session_established`: a real session now exists (signup confirmation,
 *   or any non-recovery type) — the existing onAuthStateChange listener in
 *   auth-context.tsx picks this up automatically, no further action needed
 *   beyond letting normal routing proceed.
 * - `recovery_ready`: a recovery session now exists — the caller must route
 *   to the reset-password screen and let the user set a new password.
 * - `recovery_failed`: the link was a recovery link but expired, was
 *   already used, or otherwise failed — the caller still routes to
 *   reset-password, which shows the expired/invalid state instead of the
 *   password form.
 * - `failed`: a non-recovery link (or one where type couldn't be
 *   determined) failed to establish a session. Deliberately not surfaced
 *   as an error anywhere specific — the existing "I've verified my email"
 *   polling button on the sign-up screen remains a fully working fallback
 *   regardless of whether this succeeded, so a silent failure here is safe.
 */
export type AuthLinkOutcome =
  | { kind: 'ignored' }
  | { kind: 'session_established'; type: string | null }
  | { kind: 'recovery_ready' }
  | { kind: 'recovery_failed'; message: string }
  | { kind: 'failed'; message: string };

const EXPIRED_ERROR_CODES = new Set(['otp_expired', 'expired_token']);

function friendlyLinkError(error: unknown, fallback: string): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && /expired|invalid|already/i.test(message)) {
      return 'This link has expired or has already been used.';
    }
    if (typeof message === 'string' && message.length > 0) return message;
  }
  return fallback;
}

export async function completeSessionFromUrl(url: string): Promise<AuthLinkOutcome> {
  if (!supabase) return { kind: 'ignored' };

  const params = parseAuthLinkParams(url);
  if (!isAuthLink(params)) return { kind: 'ignored' };

  const isRecovery = params.type === 'recovery';

  // Supabase delivers expired/already-used links as an error on the
  // redirect itself, not as something to exchange.
  if (params.errorCode) {
    const message = EXPIRED_ERROR_CODES.has(params.errorCode)
      ? 'This link has expired or has already been used.'
      : (params.errorDescription?.replace(/\+/g, ' ') ?? 'This link is no longer valid.');
    return isRecovery ? { kind: 'recovery_failed', message } : { kind: 'failed', message };
  }

  try {
    let error: { message: string } | null = null;

    if (params.code) {
      ({ error } = await supabase.auth.exchangeCodeForSession(params.code));
    } else if (params.accessToken && params.refreshToken) {
      ({ error } = await supabase.auth.setSession({
        access_token: params.accessToken,
        refresh_token: params.refreshToken,
      }));
    } else if (params.tokenHash && params.type) {
      ({ error } = await supabase.auth.verifyOtp({ token_hash: params.tokenHash, type: params.type }));
    } else {
      return { kind: 'ignored' };
    }

    if (error) {
      const message = friendlyLinkError(error, 'Could not verify this link.');
      return isRecovery ? { kind: 'recovery_failed', message } : { kind: 'failed', message };
    }
  } catch (err) {
    const message = friendlyLinkError(err, 'Could not verify this link.');
    return isRecovery ? { kind: 'recovery_failed', message } : { kind: 'failed', message };
  }

  return isRecovery ? { kind: 'recovery_ready' } : { kind: 'session_established', type: params.type };
}
