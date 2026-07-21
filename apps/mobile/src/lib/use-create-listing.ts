import { createFeedListingSchema, type FeedItemVisibility, type GoalCategory, type ListingKind } from '@feedforward/shared';
import { useCallback } from 'react';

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

export type CreateFeedListingParams = {
  kind: ListingKind;
  title: string;
  description: string;
  linkUrl: string | null;
  goalCategory: GoalCategory | null;
  visibility: FeedItemVisibility;
};

/**
 * Single creation entry point for both Opportunity and Help Request —
 * create_feed_listing branches internally on p_kind, so this is the one
 * client-side call site for either kind (mirrors use-create-recommendation.ts's
 * shape for its own single kind). Kept separate from feed-context.tsx for
 * the same reason every other use-create-*.ts hook is: that file owns feed
 * *reading* and mutating *existing* items, not creation flows.
 */
export function useCreateFeedListing() {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;

  const createFeedListing = useCallback(
    async ({ kind, title, description, linkUrl, goalCategory, visibility }: CreateFeedListingParams): Promise<ActionResult> => {
      if (!supabase || !userId) return { ok: false, error: 'Not signed in.' };

      const parsed = createFeedListingSchema.safeParse({
        kind,
        title,
        description,
        linkUrl: linkUrl || null,
        goalCategory,
        visibility,
      });
      if (!parsed.success) {
        return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid listing.' };
      }

      const { error } = await supabase.rpc('create_feed_listing', {
        p_kind: parsed.data.kind,
        p_title: parsed.data.title,
        p_description: parsed.data.description,
        p_link_url: parsed.data.linkUrl ?? null,
        p_goal_category: parsed.data.goalCategory ?? null,
        p_visibility: parsed.data.visibility,
      });

      if (error) return { ok: false, error: friendlyError(error, 'Could not share this.') };
      return { ok: true };
    },
    [userId]
  );

  return { createFeedListing };
}
