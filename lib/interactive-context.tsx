"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { interactivePosts as seedPosts, defaultInteractiveParticipation } from "./mock-interactive-data";
import { getEffectiveStatus } from "./interactive-engine";
import type { InteractiveParticipation, InteractivePost } from "./types";

const POSTS_KEY = "feed-forward:interactive-posts";
const PARTICIPATION_KEY = "feed-forward:interactive-participation";
const CURRENT_USER_ID = "u-current";

interface InteractiveContextValue {
  posts: InteractivePost[];
  participation: InteractiveParticipation;
  vote: (postId: string, optionId: string) => void;
  predict: (postId: string, outcomeId: string) => void;
  submitContinuation: (postId: string, text: string) => void;
  supportSubmission: (postId: string, submissionId: string) => void;
  toggleFollowResult: (postId: string) => void;
}

const InteractiveContext = createContext<InteractiveContextValue | null>(null);

export function InteractiveProvider({ children }: { children: ReactNode }) {
  const [posts, setPosts] = useState<InteractivePost[]>(seedPosts);
  const [participation, setParticipation] = useState<InteractiveParticipation>(defaultInteractiveParticipation);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const storedPosts = window.localStorage.getItem(POSTS_KEY);
      const storedParticipation = window.localStorage.getItem(PARTICIPATION_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (storedPosts) setPosts(JSON.parse(storedPosts));
      if (storedParticipation) setParticipation(JSON.parse(storedParticipation));
    } catch {
      // ignore corrupted local storage
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    window.localStorage.setItem(POSTS_KEY, JSON.stringify(posts));
  }, [posts, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    window.localStorage.setItem(PARTICIPATION_KEY, JSON.stringify(participation));
  }, [participation, hydrated]);

  const vote = useCallback(
    (postId: string, optionId: string) => {
      const previousVote = participation.votes[postId];
      if (previousVote === optionId) return;
      if (getEffectiveStatus(posts.find((p) => p.id === postId) as InteractivePost) !== "open") return;

      setPosts((prev) =>
        prev.map((post) => {
          if (post.id !== postId || !post.chooseOptions) return post;
          return {
            ...post,
            chooseOptions: post.chooseOptions.map((opt) => {
              if (opt.id === optionId) return { ...opt, voteCount: opt.voteCount + 1 };
              if (opt.id === previousVote) return { ...opt, voteCount: Math.max(0, opt.voteCount - 1) };
              return opt;
            }),
            participantCount: previousVote ? post.participantCount : post.participantCount + 1,
          };
        }),
      );
      setParticipation((prev) => ({ ...prev, votes: { ...prev.votes, [postId]: optionId } }));
    },
    [posts, participation],
  );

  const predict = useCallback(
    (postId: string, outcomeId: string) => {
      const previous = participation.predictions[postId];
      if (previous === outcomeId) return;
      if (getEffectiveStatus(posts.find((p) => p.id === postId) as InteractivePost) !== "open") return;

      setPosts((prev) =>
        prev.map((post) => {
          if (post.id !== postId || !post.predictionOptions) return post;
          return {
            ...post,
            predictionOptions: post.predictionOptions.map((opt) => {
              if (opt.id === outcomeId) return { ...opt, voteCount: opt.voteCount + 1 };
              if (opt.id === previous) return { ...opt, voteCount: Math.max(0, opt.voteCount - 1) };
              return opt;
            }),
            participantCount: previous ? post.participantCount : post.participantCount + 1,
          };
        }),
      );
      setParticipation((prev) => ({ ...prev, predictions: { ...prev.predictions, [postId]: outcomeId } }));
    },
    [posts, participation],
  );

  const submitContinuation = useCallback(
    (postId: string, text: string) => {
      const trimmed = text.trim();
      if (!trimmed || participation.submittedIds[postId]) return;
      const submissionId = `${postId}-user-${Date.now()}`;

      setPosts((prev) =>
        prev.map((post) => {
          if (post.id !== postId) return post;
          return {
            ...post,
            submissions: [
              ...(post.submissions ?? []),
              { id: submissionId, authorId: CURRENT_USER_ID, text: trimmed, supportCount: 0, isSelected: false },
            ],
            participantCount: post.participantCount + 1,
          };
        }),
      );
      setParticipation((prev) => ({ ...prev, submittedIds: { ...prev.submittedIds, [postId]: submissionId } }));
    },
    [participation],
  );

  const supportSubmission = useCallback(
    (postId: string, submissionId: string) => {
      const supported = participation.supportedIds[postId] ?? [];
      const alreadySupported = supported.includes(submissionId);
      const nextSupported = alreadySupported
        ? supported.filter((id) => id !== submissionId)
        : [...supported, submissionId];

      setPosts((prev) =>
        prev.map((post) => {
          if (post.id !== postId || !post.submissions) return post;
          return {
            ...post,
            submissions: post.submissions.map((s) =>
              s.id === submissionId
                ? { ...s, supportCount: s.supportCount + (alreadySupported ? -1 : 1) }
                : s,
            ),
          };
        }),
      );
      setParticipation((prev) => ({ ...prev, supportedIds: { ...prev.supportedIds, [postId]: nextSupported } }));
    },
    [participation],
  );

  const toggleFollowResult = useCallback((postId: string) => {
    setParticipation((prev) => ({
      ...prev,
      followingResults: prev.followingResults.includes(postId)
        ? prev.followingResults.filter((id) => id !== postId)
        : [...prev.followingResults, postId],
    }));
  }, []);

  const value = useMemo(
    () => ({ posts, participation, vote, predict, submitContinuation, supportSubmission, toggleFollowResult }),
    [posts, participation, vote, predict, submitContinuation, supportSubmission, toggleFollowResult],
  );

  return <InteractiveContext.Provider value={value}>{children}</InteractiveContext.Provider>;
}

export function useInteractive() {
  const ctx = useContext(InteractiveContext);
  if (!ctx) throw new Error("useInteractive must be used within InteractiveProvider");
  return ctx;
}
