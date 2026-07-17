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
import { defaultFeedStudioSettings } from "./mock-data";
import type { FeedStudioSettings } from "./types";

const STORAGE_KEY = "feed-forward:feed-studio-settings";

interface FeedStudioContextValue {
  settings: FeedStudioSettings;
  draft: FeedStudioSettings;
  hasUnsavedChanges: boolean;
  updateDraft: (patch: Partial<FeedStudioSettings>) => void;
  updateCategoryWeight: (category: string, value: number) => void;
  applyPreset: (settings: FeedStudioSettings) => void;
  save: () => void;
  reset: () => void;
  discardDraft: () => void;
}

const FeedStudioContext = createContext<FeedStudioContextValue | null>(null);

export function FeedStudioProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<FeedStudioSettings>(defaultFeedStudioSettings);
  const [draft, setDraft] = useState<FeedStudioSettings>(defaultFeedStudioSettings);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    // One-time sync with the localStorage external store on mount.
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as FeedStudioSettings;
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setSettings(parsed);
        setDraft(parsed);
      }
    } catch {
      // ignore corrupted local storage
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  }, [settings, hydrated]);

  const updateDraft = useCallback((patch: Partial<FeedStudioSettings>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
  }, []);

  const updateCategoryWeight = useCallback((category: string, value: number) => {
    setDraft((prev) => ({
      ...prev,
      categoryWeights: { ...prev.categoryWeights, [category]: value },
    }));
  }, []);

  const applyPreset = useCallback((presetSettings: FeedStudioSettings) => {
    setDraft(presetSettings);
  }, []);

  const save = useCallback(() => {
    setSettings(draft);
  }, [draft]);

  const reset = useCallback(() => {
    setDraft(defaultFeedStudioSettings);
    setSettings(defaultFeedStudioSettings);
  }, []);

  const discardDraft = useCallback(() => {
    setDraft(settings);
  }, [settings]);

  const hasUnsavedChanges = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(settings),
    [draft, settings],
  );

  const value = useMemo(
    () => ({
      settings,
      draft,
      hasUnsavedChanges,
      updateDraft,
      updateCategoryWeight,
      applyPreset,
      save,
      reset,
      discardDraft,
    }),
    [settings, draft, hasUnsavedChanges, updateDraft, updateCategoryWeight, applyPreset, save, reset, discardDraft],
  );

  return <FeedStudioContext.Provider value={value}>{children}</FeedStudioContext.Provider>;
}

export function useFeedStudio() {
  const ctx = useContext(FeedStudioContext);
  if (!ctx) throw new Error("useFeedStudio must be used within FeedStudioProvider");
  return ctx;
}
