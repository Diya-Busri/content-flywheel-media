import type { CommunityChallenge } from '@feedforward/shared';

/**
 * In-memory hand-off for opening a challenge's detail screen with its header
 * data already in hand — the tapped ChallengeCard already holds the
 * CommunityChallenge (title, dates, count, joined), so it stashes it here and
 * the detail screen reads it back, no re-fetch. Same pattern and limits as
 * feed-item-handoff (process-only; the detail feed itself still fetches by id,
 * so a cold entry degrades to just the feed without the header chrome). Pure
 * read, safe from a useState lazy initializer.
 */
const store = new Map<string, CommunityChallenge>();

export function stashChallenge(challenge: CommunityChallenge): void {
  store.set(challenge.id, challenge);
}

export function getStashedChallenge(id: string): CommunityChallenge | null {
  return store.get(id) ?? null;
}
