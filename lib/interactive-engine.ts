import { usersById } from "./mock-data";
import { categoryLabels } from "./feed-engine";
import type {
  FeedStudioSettings,
  InteractiveParticipation,
  InteractivePost,
  InteractiveStatus,
} from "./types";

export function getEffectiveStatus(post: InteractivePost): InteractiveStatus {
  if (post.status === "resolved") return "resolved";
  return Date.now() >= new Date(post.closesAt).getTime() ? "closed" : "open";
}

export function formatCountdown(closesAt: string): string {
  const diffMs = new Date(closesAt).getTime() - Date.now();
  if (diffMs <= 0) return "Closed";
  const minutes = Math.round(diffMs / 60000);
  if (minutes < 60) return `Closes in ${minutes}m`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `Closes in ${hours}h`;
  const days = Math.round(hours / 24);
  return `Closes in ${days}d`;
}

export function optionPercentage(count: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((count / total) * 100);
}

export function totalVotes(counts: { voteCount: number }[]): number {
  return counts.reduce((sum, c) => sum + c.voteCount, 0);
}

export function totalSupport(submissions: { supportCount: number }[]): number {
  return submissions.reduce((sum, s) => sum + s.supportCount, 0);
}

/** Same signal set as getPostReasons, adapted for the interactive-post shape. */
export function getInteractiveReasons(post: InteractivePost, settings: FeedStudioSettings): string[] {
  const reasons: string[] = [];

  if (post.isFollowedAuthor) {
    reasons.push("You follow this creator");
  } else if (settings.friendsVsDiscovery >= 60) {
    reasons.push("Discovery is turned up");
  }

  if (post.isFromSmallCreator && settings.smallCreatorBoost >= 45) {
    reasons.push("Emerging creator");
  }

  const categoryWeight = settings.categoryWeights[post.category] ?? 50;
  if (categoryWeight >= 60) {
    reasons.push(categoryLabels[post.category]);
  }

  if (post.isLocal && settings.localContent >= 45) {
    reasons.push("Local to you");
  }

  reasons.push("Interactive post");

  if (reasons.length === 0) {
    reasons.push("Recommended for you");
  }

  return reasons.slice(0, 3);
}

interface PendingResultsGroups {
  votesAwaitingOutcome: InteractivePost[];
  predictionsAwaitingResults: InteractivePost[];
  continuedStories: InteractivePost[];
  selectedContributions: InteractivePost[];
  completedOutcomes: InteractivePost[];
}

export function buildPendingResults(
  posts: InteractivePost[],
  participation: InteractiveParticipation,
): PendingResultsGroups {
  const votesAwaitingOutcome: InteractivePost[] = [];
  const predictionsAwaitingResults: InteractivePost[] = [];
  const continuedStories: InteractivePost[] = [];
  const selectedContributions: InteractivePost[] = [];
  const completedOutcomes: InteractivePost[] = [];

  for (const post of posts) {
    const status = getEffectiveStatus(post);
    const voted = Boolean(participation.votes[post.id]);
    const predicted = Boolean(participation.predictions[post.id]);
    const submittedId = participation.submittedIds[post.id];
    const supported = (participation.supportedIds[post.id] ?? []).length > 0;

    if (post.format === "choose" && voted && status !== "resolved") {
      votesAwaitingOutcome.push(post);
    }
    if (post.format === "predict" && predicted && status !== "resolved") {
      predictionsAwaitingResults.push(post);
    }
    if (post.format === "continue" && (submittedId || supported) && status !== "resolved") {
      continuedStories.push(post);
    }
    if (post.format === "continue" && status === "resolved" && submittedId) {
      const submission = post.submissions?.find((s) => s.id === submittedId);
      if (submission?.isSelected) selectedContributions.push(post);
    }
    if (status === "resolved" && (voted || predicted || submittedId || supported)) {
      completedOutcomes.push(post);
    }
  }

  return { votesAwaitingOutcome, predictionsAwaitingResults, continuedStories, selectedContributions, completedOutcomes };
}

export function didUserWin(post: InteractivePost, participation: InteractiveParticipation): boolean | null {
  if (getEffectiveStatus(post) !== "resolved") return null;

  if (post.format === "predict" && post.correctOutcomeId) {
    const prediction = participation.predictions[post.id];
    if (!prediction) return null;
    return prediction === post.correctOutcomeId;
  }

  if (post.format === "choose" && post.correctOutcomeId) {
    const vote = participation.votes[post.id];
    if (!vote) return null;
    return vote === post.correctOutcomeId;
  }

  if (post.format === "continue") {
    const submittedId = participation.submittedIds[post.id];
    if (!submittedId) return null;
    const submission = post.submissions?.find((s) => s.id === submittedId);
    return Boolean(submission?.isSelected);
  }

  return null;
}

export function creatorName(authorId: string): string {
  return usersById[authorId]?.displayName ?? "Someone";
}
