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
import type { FollowingPreferences } from "./types";

const PREFS_KEY = "feed-forward:following-preferences";
const LAST_VISIT_KEY = "feed-forward:following-last-visit";
const LAST_VIEWED_KEY = "feed-forward:following-last-viewed-post";

export const defaultFollowingPreferences: FollowingPreferences = {
  closeFriendsPriority: true,
  creatorGrouping: true,
  autoplayPreference: "tap",
  maxPostsPerCreatorQuickCatchUp: 1,
  mutedAccountIds: [],
};

// Seed a believable "last visit" so the catch-up header has something to
// summarize on first load, instead of showing zero new posts immediately.
function defaultLastVisit(): string {
  return new Date(Date.now() - 20 * 60 * 60 * 1000).toISOString();
}

interface FollowingContextValue {
  preferences: FollowingPreferences;
  updatePreferences: (patch: Partial<FollowingPreferences>) => void;
  toggleMuted: (userId: string) => void;
  resetPreferences: () => void;
  lastVisitAt: string;
  markCaughtUp: () => void;
  lastViewedPostId: string | null;
  setLastViewedPostId: (postId: string) => void;
}

const FollowingContext = createContext<FollowingContextValue | null>(null);

export function FollowingProvider({ children }: { children: ReactNode }) {
  const [preferences, setPreferences] = useState<FollowingPreferences>(defaultFollowingPreferences);
  const [lastVisitAt, setLastVisitAt] = useState<string>(defaultLastVisit);
  const [lastViewedPostId, setLastViewedPostIdState] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const storedPrefs = window.localStorage.getItem(PREFS_KEY);
      const storedVisit = window.localStorage.getItem(LAST_VISIT_KEY);
      const storedViewed = window.localStorage.getItem(LAST_VIEWED_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (storedPrefs) setPreferences(JSON.parse(storedPrefs));
      if (storedVisit) setLastVisitAt(storedVisit);
      if (storedViewed) setLastViewedPostIdState(storedViewed);
    } catch {
      // ignore corrupted local storage
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(preferences));
  }, [preferences, hydrated]);

  const updatePreferences = useCallback((patch: Partial<FollowingPreferences>) => {
    setPreferences((prev) => ({ ...prev, ...patch }));
  }, []);

  const toggleMuted = useCallback((userId: string) => {
    setPreferences((prev) => ({
      ...prev,
      mutedAccountIds: prev.mutedAccountIds.includes(userId)
        ? prev.mutedAccountIds.filter((id) => id !== userId)
        : [...prev.mutedAccountIds, userId],
    }));
  }, []);

  const resetPreferences = useCallback(() => {
    setPreferences(defaultFollowingPreferences);
  }, []);

  const markCaughtUp = useCallback(() => {
    const now = new Date().toISOString();
    setLastVisitAt(now);
    window.localStorage.setItem(LAST_VISIT_KEY, now);
  }, []);

  const setLastViewedPostId = useCallback((postId: string) => {
    setLastViewedPostIdState(postId);
    window.localStorage.setItem(LAST_VIEWED_KEY, postId);
  }, []);

  const value = useMemo(
    () => ({
      preferences,
      updatePreferences,
      toggleMuted,
      resetPreferences,
      lastVisitAt,
      markCaughtUp,
      lastViewedPostId,
      setLastViewedPostId,
    }),
    [preferences, updatePreferences, toggleMuted, resetPreferences, lastVisitAt, markCaughtUp, lastViewedPostId, setLastViewedPostId],
  );

  return <FollowingContext.Provider value={value}>{children}</FollowingContext.Provider>;
}

export function useFollowing() {
  const ctx = useContext(FollowingContext);
  if (!ctx) throw new Error("useFollowing must be used within FollowingProvider");
  return ctx;
}
