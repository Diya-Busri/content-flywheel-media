import { CONSENT_VERSIONS, type ConsentEvent } from '@feedforward/shared';
import { useCallback, useEffect, useState } from 'react';

import type { ActionResult } from '@/lib/auth-context';
import { useAuth } from '@/lib/auth-context';
import { supabase } from '@/lib/supabase';

function friendlyError(error: unknown, fallback: string): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message.length > 0) return message;
  }
  return fallback;
}

async function fetchLatestContentFlywheelConsent(userId: string): Promise<ConsentEvent | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('consent_events')
    .select('*')
    .eq('user_id', userId)
    .eq('consent_type', 'content_flywheel')
    .order('seq', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    console.warn('[content-flywheel] failed to load consent:', error.message);
    return null;
  }
  return (data as ConsentEvent | null) ?? null;
}

type ConnectionStatusRow = { connected: boolean; connected_at: string | null };

async function fetchConnectionStatus(): Promise<ConnectionStatusRow> {
  if (!supabase) return { connected: false, connected_at: null };
  const { data, error } = await supabase.rpc('get_content_flywheel_connection_status');
  if (error) {
    console.warn('[content-flywheel] failed to load connection status:', error.message);
    return { connected: false, connected_at: null };
  }
  const row = Array.isArray(data) ? data[0] : data;
  return { connected: row?.connected ?? false, connected_at: row?.connected_at ?? null };
}

/**
 * Task 11.4 — Content Flywheel export consent and account connection.
 *
 * Deliberately two independent pieces of state, matching the approved
 * design: revoking consent never touches the stored credential (it only
 * appends a consent_events row), and disconnecting never touches consent
 * (it only calls disconnect_content_flywheel_credential). Task 11.3's
 * claim RPC already requires both independently — this hook changes
 * which of those two states the user is in, not the gate itself.
 */
export function useContentFlywheelConnection() {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;

  const [isLoading, setIsLoading] = useState(true);
  const [consentGranted, setConsentGranted] = useState(false);
  const [connected, setConnected] = useState(false);
  const [connectedAt, setConnectedAt] = useState<string | null>(null);
  const [isSavingConsent, setIsSavingConsent] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isDisconnecting, setIsDisconnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!userId) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    const [consent, status] = await Promise.all([
      fetchLatestContentFlywheelConsent(userId),
      fetchConnectionStatus(),
    ]);
    setConsentGranted(consent?.granted ?? false);
    setConnected(status.connected);
    setConnectedAt(status.connected_at);
    setIsLoading(false);
  }, [userId]);

  useEffect(() => {
    // Deferred a microtask, not called synchronously in the effect body —
    // matches use-blocks.ts's/feed-context.tsx's own established pattern.
    Promise.resolve().then(() => refresh());
  }, [refresh]);

  const updateConsent = useCallback(
    async (granted: boolean): Promise<ActionResult> => {
      if (!supabase || !userId) return { ok: false, error: 'Not signed in.' };
      setIsSavingConsent(true);
      setError(null);
      const { error: insertError } = await supabase.from('consent_events').insert({
        user_id: userId,
        consent_type: 'content_flywheel',
        granted,
        version: CONSENT_VERSIONS.contentFlywheel,
        source: 'account_settings',
      });
      setIsSavingConsent(false);
      if (insertError) {
        const message = friendlyError(insertError, 'Could not update your consent.');
        setError(message);
        return { ok: false, error: message };
      }
      setConsentGranted(granted);
      return { ok: true };
    },
    [userId],
  );

  const connect = useCallback(
    async (token: string): Promise<ActionResult> => {
      if (!supabase) return { ok: false, error: 'Not signed in.' };
      const trimmed = token.trim();
      if (trimmed.length === 0) return { ok: false, error: 'Enter the token from Content Flywheel.' };
      setIsConnecting(true);
      setError(null);
      const { error: rpcError } = await supabase.rpc('store_content_flywheel_credential', { p_token: trimmed });
      setIsConnecting(false);
      if (rpcError) {
        const message = friendlyError(rpcError, 'Could not connect to Content Flywheel.');
        setError(message);
        return { ok: false, error: message };
      }
      const status = await fetchConnectionStatus();
      setConnected(status.connected);
      setConnectedAt(status.connected_at);
      return { ok: true };
    },
    [],
  );

  const disconnect = useCallback(async (): Promise<ActionResult> => {
    if (!supabase) return { ok: false, error: 'Not signed in.' };
    setIsDisconnecting(true);
    setError(null);
    const { error: rpcError } = await supabase.rpc('disconnect_content_flywheel_credential');
    setIsDisconnecting(false);
    if (rpcError) {
      const message = friendlyError(rpcError, 'Could not disconnect.');
      setError(message);
      return { ok: false, error: message };
    }
    setConnected(false);
    setConnectedAt(null);
    return { ok: true };
  }, []);

  return {
    isLoading,
    consentGranted,
    connected,
    connectedAt,
    isSavingConsent,
    isConnecting,
    isDisconnecting,
    error,
    updateConsent,
    connect,
    disconnect,
    refresh,
  };
}
