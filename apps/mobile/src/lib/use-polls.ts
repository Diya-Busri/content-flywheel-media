import { createPollSchema, respondToPollSchema, type Community, type PollResponseType } from '@feedforward/shared';
import * as Crypto from 'expo-crypto';
import { useCallback } from 'react';

import { useAuth } from '@/lib/auth-context';
import type { PickedPostImage } from '@/lib/use-create-post';
import { getCommunitiesOwnedByNotYetJoined } from '@/lib/use-communities';
import { supabase } from '@/lib/supabase';

/**
 * Poll-domain client logic (Phase 10). First file here — every prior
 * Phase 10 task (10.1–10.4) was schema/RPC-only with no client code, and
 * Task 10.5's own invitation logic was originally (incorrectly) appended
 * to use-communities.ts before being split out to here on review, so
 * this poll-domain module simply didn't exist yet until now. Task 10.6
 * (creator tools) added createPoll/useCreatePoll; Task 10.9 (UI) adds
 * respondToPoll/closePoll/getPollAnalytics below.
 */

function friendlyError(error: unknown, fallback: string): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message.length > 0) return message;
  }
  return fallback;
}

/**
 * Local extension→MIME derivation for the poll image upload only. Once the
 * upload body is an ArrayBuffer (React Native conformance — see createPoll),
 * `blob.type` is no longer available. Kept local so the shared image picker/
 * type (PickedPostImage, used by post creation too) stays unchanged.
 */
function pollImageContentType(extension: string): string {
  switch (extension.toLowerCase()) {
    case 'png':
      return 'image/png';
    case 'webp':
      return 'image/webp';
    case 'gif':
      return 'image/gif';
    case 'heic':
      return 'image/heic';
    default:
      return 'image/jpeg';
  }
}

/**
 * Community invitation prompt (Task 10.5) — "may this poll response
 * surface a suggestion to join a community?" Owns the one poll-specific
 * business rule involved (Phase 9's own §4C: "A Yes/Maybe/Feedback
 * response may surface an invitation to join; a No response does not"),
 * then delegates the actual community lookup to
 * getCommunitiesOwnedByNotYetJoined() — a pure community-domain
 * primitive that has no awareness of polls, response types, or this
 * rule at all. Keeps the dependency direction correct: this poll module
 * imports the reusable community primitive, the community module never
 * imports anything poll-specific — the same direction use-profile.ts's
 * own reuse of useFollowAccount() from use-follow.ts already
 * establishes elsewhere in this codebase.
 *
 * `response` is accepted as a parameter, not re-fetched from
 * poll_responses — the caller already has it from whatever action just
 * recorded the response, and re-querying it here would be an
 * architectural dependency introduced solely to rediscover state the
 * workflow already holds. Does not create membership — joining, if the
 * caller acts on a suggestion, is an unmodified call to the existing
 * join_community RPC, entirely outside this function.
 */
export async function getPollCommunityInvitation(
  authorId: string,
  response: PollResponseType,
  viewerId: string
): Promise<Community[]> {
  if (response === 'no') return [];
  return getCommunitiesOwnedByNotYetJoined(authorId, viewerId);
}

export type CreatePollParams = {
  question: string;
  /**
   * Optional single image — mirrors create_post's simplest (non-video,
   * non-carousel) media path. poll_media's own schema (Task 10.3) and
   * create_poll's own RPC (Task 10.6) already support multiple items and
   * video generically; nothing yet needs either (no poll composer UI
   * exists — that's Task 10.9's job), so this client helper doesn't build
   * that speculative complexity ahead of a real caller. Extending this
   * later only ever touches this function.
   */
  image?: PickedPostImage | null;
};

export type CreatePollResult = { ok: true } | { ok: false; error: string };

/**
 * The upload-then-RPC pattern create_post's own hook established: reserve
 * an id client-side when there's media to upload, upload it, then call the
 * creation RPC with the resulting path. Uploads to the existing
 * recommendation-media bucket under the path convention Task 10.3 already
 * approved ({author_id}/{poll_id}/poll/{filename}) — no new bucket, no
 * storage policy change. A text-only poll (no image) never touches storage
 * at all.
 */
export async function createPoll(params: CreatePollParams, userId: string): Promise<CreatePollResult> {
  if (!supabase) return { ok: false, error: 'Not signed in.' };

  const parsed = createPollSchema.safeParse({
    question: params.question,
    media: params.image
      ? [
          {
            position: 0,
            mediaType: 'image',
            storagePath: 'pending',
            width: params.image.width,
            height: params.image.height,
          },
        ]
      : [],
  });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid poll.' };
  }

  let id: string | null = null;
  const media: {
    position: number;
    media_type: 'image';
    storage_path: string;
    width: number;
    height: number;
  }[] = [];

  if (params.image) {
    id = Crypto.randomUUID();
    const path = `${userId}/${id}/poll/image.${params.image.extension}`;
    const response = await fetch(params.image.uri);
    // React Native conformance: storage-js 2.110.7 documents that Blob/File/
    // FormData uploads "do not work as intended" on React Native and to upload
    // an ArrayBuffer instead. blob.type is no longer available, so the content
    // type is derived locally from the picked extension.
    const body = await response.arrayBuffer();
    const { error: uploadError } = await supabase.storage
      .from('recommendation-media')
      .upload(path, body, { contentType: pollImageContentType(params.image.extension) });
    if (uploadError) return { ok: false, error: friendlyError(uploadError, 'Could not upload image.') };
    media.push({
      position: 0,
      media_type: 'image',
      storage_path: path,
      width: params.image.width,
      height: params.image.height,
    });
  }

  const { error } = await supabase.rpc('create_poll', {
    p_question: parsed.data.question,
    p_media: media,
    p_id: id,
  });

  if (error) return { ok: false, error: friendlyError(error, 'Could not create your poll.') };
  return { ok: true };
}

export function useCreatePoll() {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;

  const createPollForUser = useCallback(
    async (params: CreatePollParams): Promise<CreatePollResult> => {
      if (!userId) return { ok: false, error: 'Not signed in.' };
      return createPoll(params, userId);
    },
    [userId]
  );

  return { createPoll: createPollForUser };
}

/** Shared by every poll action below — same shape as auth-context.tsx's
 * own ActionResult, kept as a local alias rather than importing it, since
 * every other result type in this file (CreatePollResult) is already
 * defined locally rather than imported. */
export type PollActionResult = { ok: true } | { ok: false; error: string };

/**
 * Task 10.9 — records the caller's response to a poll. Validates
 * client-side via respondToPollSchema (the same composed shape
 * respond_to_poll's own migration comment anticipates), then calls the
 * RPC, which owns the authoritative retry/vote-change/closed-poll
 * behaviour — this function does not re-implement any of that, it only
 * translates a malformed local input into an error before ever reaching
 * the network, the same posture useCreatePost's own schema-parse-first
 * pattern already has.
 */
export async function respondToPoll(
  pollId: string,
  response: PollResponseType,
  feedbackText?: string
): Promise<PollActionResult> {
  if (!supabase) return { ok: false, error: 'Not signed in.' };

  const parsed = respondToPollSchema.safeParse({ response, feedbackText });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid response.' };
  }

  const { error } = await supabase.rpc('respond_to_poll', {
    p_poll_id: pollId,
    p_response: parsed.data.response,
    p_feedback_text: parsed.data.feedbackText ?? null,
  });

  if (error) return { ok: false, error: friendlyError(error, 'Could not submit your response.') };
  return { ok: true };
}

export function useRespondToPoll() {
  const respond = useCallback(
    (pollId: string, response: PollResponseType, feedbackText?: string) => respondToPoll(pollId, response, feedbackText),
    []
  );
  return { respond };
}

/**
 * Task 10.9 — the poll's own author ends response collection. Thin RPC
 * wrapper, same shape as useCommunityActions' own action hooks — the RPC
 * itself is the sole authority on ownership and idempotency (Task 10.7),
 * this function adds nothing beyond translating its result.
 */
export async function closePoll(pollId: string): Promise<PollActionResult> {
  if (!supabase) return { ok: false, error: 'Not signed in.' };
  const { error } = await supabase.rpc('close_poll', { p_poll_id: pollId });
  if (error) return { ok: false, error: friendlyError(error, 'Could not close this poll.') };
  return { ok: true };
}

export function useClosePoll() {
  const close = useCallback((pollId: string) => closePoll(pollId), []);
  return { close };
}

/** get_poll_analytics' own return shape (Task 10.8) — aggregate counts
 * only, never individual rows, responder identity, or feedback text. */
export type PollAnalytics = {
  yes_count: number;
  maybe_count: number;
  no_count: number;
  feedback_count: number;
  total_count: number;
};

export type GetPollAnalyticsResult = { ok: true; data: PollAnalytics } | { ok: false; error: string };

/**
 * Task 10.9 — a plain async function, not a stateful hook: the calling
 * screen owns its own loading/error state around this call, matching the
 * established convention every other action in this codebase already
 * follows (see CreatePollResult's own callers). Only ever meaningfully
 * callable by the poll's own author — the RPC itself raises for anyone
 * else (Task 10.8), surfaced here as a friendly error rather than a
 * silent empty result.
 */
export async function getPollAnalytics(pollId: string): Promise<GetPollAnalyticsResult> {
  if (!supabase) return { ok: false, error: 'Not signed in.' };
  const { data, error } = await supabase.rpc('get_poll_analytics', { p_poll_id: pollId });
  if (error) return { ok: false, error: friendlyError(error, 'Could not load poll results.') };
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) return { ok: false, error: 'Could not load poll results.' };
  return {
    ok: true,
    data: {
      yes_count: row.yes_count,
      maybe_count: row.maybe_count,
      no_count: row.no_count,
      feedback_count: row.feedback_count,
      total_count: row.total_count,
    },
  };
}
