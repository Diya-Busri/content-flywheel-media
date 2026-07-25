import { profileLinkSchema, type ProfileLink } from '@feedforward/shared';
import * as Linking from 'expo-linking';
import { useCallback, useEffect, useState } from 'react';

import type { ActionResult } from '@/lib/auth-context';
import { useAuth } from '@/lib/auth-context';
import { supabase } from '@/lib/supabase';

const MAX_LINKS = 5;
const OPENABLE_URL_PROTOCOLS = new Set(['http:', 'https:']);

/**
 * Re-checks the scheme immediately before opening, as defense-in-depth —
 * profileLinkSchema already rejects anything but http(s) before a link is
 * ever stored, but this is the last gate before actually launching a URL,
 * independent of that storage-time validation ever having run correctly.
 */
export async function openProfileLink(url: string): Promise<ActionResult> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { ok: false, error: 'This link is not valid.' };
  }
  if (!OPENABLE_URL_PROTOCOLS.has(parsed.protocol)) {
    return { ok: false, error: 'This link cannot be opened.' };
  }
  try {
    await Linking.openURL(parsed.toString());
    return { ok: true };
  } catch {
    return { ok: false, error: 'Could not open this link.' };
  }
}

function friendlyError(error: unknown, fallback: string): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message.length > 0) return message;
  }
  return fallback;
}

/**
 * The owner's own profile_links management (add/edit/reorder/remove) —
 * operates directly under profile_links' self-only RLS (auth.uid() =
 * profile_id), no RPC needed, matching this codebase's existing
 * "profiles-family tables use direct RLS-gated access for self-service
 * reads/writes" convention. Viewer-facing retrieval of someone else's
 * links is a completely separate path — get_profile_by_username's
 * block-aware `links` field — this hook never reads another user's rows,
 * and profile_links itself has no policy that would let it.
 */
export function useProfileLinks() {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;

  const [links, setLinks] = useState<ProfileLink[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!supabase || !userId) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setError(null);
    const { data, error: fetchError } = await supabase
      .from('profile_links')
      .select('id, url, label, position')
      .eq('profile_id', userId)
      .order('position', { ascending: true });
    if (fetchError) {
      setError(friendlyError(fetchError, 'Could not load your links.'));
      setIsLoading(false);
      return;
    }
    setLinks((data as ProfileLink[] | null) ?? []);
    setIsLoading(false);
  }, [userId]);

  useEffect(() => {
    Promise.resolve().then(() => refresh());
  }, [refresh]);

  const addLink = useCallback(
    async (input: { url: string; label?: string }): Promise<ActionResult> => {
      if (!supabase || !userId) return { ok: false, error: 'Not signed in.' };
      if (links.length >= MAX_LINKS) {
        return { ok: false, error: `You can only add up to ${MAX_LINKS} links.` };
      }

      const parsed = profileLinkSchema.safeParse(input);
      if (!parsed.success) {
        return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid link.' };
      }

      // Strictly greater than any existing position, not links.length —
      // removals can leave gaps, so a count-based position could collide
      // with a remaining link's position instead of appending after it.
      const nextPosition = links.reduce((max, l) => Math.max(max, l.position), -1) + 1;

      const { data, error: insertError } = await supabase
        .from('profile_links')
        .insert({
          profile_id: userId,
          url: parsed.data.url,
          label: parsed.data.label ?? null,
          position: nextPosition,
        })
        .select('id, url, label, position')
        .single();

      // The 5-link cap's real enforcement is profile_links_enforce_max_five
      // (server-side, unconditional) — the length check above is a fast
      // client-side pre-check, not the source of truth.
      if (insertError) return { ok: false, error: friendlyError(insertError, 'Could not add link.') };
      setLinks((prev) => [...prev, data as ProfileLink]);
      return { ok: true };
    },
    [userId, links]
  );

  const removeLink = useCallback(
    async (id: string): Promise<ActionResult> => {
      if (!supabase || !userId) return { ok: false, error: 'Not signed in.' };
      const previous = links;
      setLinks((prev) => prev.filter((l) => l.id !== id));

      const { error: deleteError } = await supabase.from('profile_links').delete().eq('id', id);
      if (deleteError) {
        setLinks(previous);
        return { ok: false, error: friendlyError(deleteError, 'Could not remove link.') };
      }
      return { ok: true };
    },
    [userId, links]
  );

  const moveLink = useCallback(
    async (id: string, direction: 'up' | 'down'): Promise<ActionResult> => {
      if (!supabase || !userId) return { ok: false, error: 'Not signed in.' };
      const index = links.findIndex((l) => l.id === id);
      if (index === -1) return { ok: true };
      const swapIndex = direction === 'up' ? index - 1 : index + 1;
      if (swapIndex < 0 || swapIndex >= links.length) return { ok: true };

      const a = links[index];
      const b = links[swapIndex];
      const previous = links;
      const next = [...links];
      next[index] = { ...b, position: a.position };
      next[swapIndex] = { ...a, position: b.position };
      next.sort((x, y) => x.position - y.position);
      setLinks(next);

      const { error: errorA } = await supabase.from('profile_links').update({ position: b.position }).eq('id', a.id);
      const { error: errorB } = await supabase.from('profile_links').update({ position: a.position }).eq('id', b.id);

      if (errorA || errorB) {
        setLinks(previous);
        return { ok: false, error: friendlyError(errorA ?? errorB, 'Could not reorder links.') };
      }
      return { ok: true };
    },
    [userId, links]
  );

  return { links, isLoading, error, addLink, removeLink, moveLink };
}
