"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useState,
  type ReactNode,
} from "react";
import {
  createEmptyDraft,
  type AudioState,
  type CaptionConfig,
  type CaptionSegment,
  type DraftFormat,
  type DraftSession,
  type InteractiveDraft,
  type MediaClip,
  type PostDetailsState,
  type TextLayer,
} from "./creation-types";

const DRAFTS_KEY = "feed-forward:creation-drafts";
const HISTORY_LIMIT = 30;

/**
 * Blob-URL bookkeeping. Mid-session clip deletion deliberately does NOT
 * revoke immediately — Undo can restore a deleted clip (and a
 * split/duplicated clip can share its URL with a sibling), so revoking on
 * every delete would break those. Instead we only revoke once a draft is
 * permanently abandoned (a fresh draft started, or a saved draft deleted),
 * and even then only for URLs no longer referenced anywhere else.
 */
function collectBlobUrls(draft: DraftSession): string[] {
  return [...draft.clips.map((c) => c.url), draft.drawingDataUrl, draft.audio.voiceoverUrl, draft.details.coverImageUrl].filter(
    (url): url is string => Boolean(url?.startsWith("blob:")),
  );
}

function draftUsesUrl(draft: DraftSession, url: string): boolean {
  return collectBlobUrls(draft).includes(url);
}

type Action =
  | { type: "ADD_CLIP"; clip: MediaClip }
  | { type: "REMOVE_CLIP"; id: string }
  | { type: "REORDER_CLIPS"; from: number; to: number }
  | { type: "UPDATE_CLIP"; id: string; patch: Partial<MediaClip> }
  | { type: "RETAKE_LAST_CLIP" }
  | { type: "SPLIT_CLIP"; id: string; atSec: number }
  | { type: "ADD_TEXT_LAYER"; layer: TextLayer }
  | { type: "UPDATE_TEXT_LAYER"; id: string; patch: Partial<TextLayer> }
  | { type: "DELETE_TEXT_LAYER"; id: string }
  | { type: "DUPLICATE_TEXT_LAYER"; id: string; newId: string }
  | { type: "SET_CAPTIONS"; patch: Partial<CaptionConfig> }
  | { type: "UPDATE_CAPTION_SEGMENT"; id: string; patch: Partial<CaptionSegment> }
  | { type: "SET_AUDIO"; patch: Partial<AudioState> }
  | { type: "SET_INTERACTIVE"; patch: Partial<InteractiveDraft> }
  | { type: "SET_DETAILS"; patch: Partial<PostDetailsState> }
  | { type: "SET_FORMAT"; format: DraftFormat }
  | { type: "SET_TEXT_POST_CONTENT"; content: string }
  | { type: "SET_BACKGROUND"; gradient: string }
  | { type: "SET_DRAWING"; dataUrl: string | null }
  | { type: "SET_TITLE"; title: string }
  | { type: "LOAD_DRAFT"; draft: DraftSession }
  | { type: "RESET_DRAFT"; format: DraftFormat }
  | { type: "UNDO" }
  | { type: "REDO" };

interface HistoryState {
  draft: DraftSession;
  past: DraftSession[];
  future: DraftSession[];
}

const TRACKABLE: Action["type"][] = [
  "ADD_CLIP",
  "REMOVE_CLIP",
  "REORDER_CLIPS",
  "UPDATE_CLIP",
  "RETAKE_LAST_CLIP",
  "SPLIT_CLIP",
  "ADD_TEXT_LAYER",
  "UPDATE_TEXT_LAYER",
  "DELETE_TEXT_LAYER",
  "DUPLICATE_TEXT_LAYER",
  "SET_CAPTIONS",
  "UPDATE_CAPTION_SEGMENT",
  "SET_AUDIO",
  "SET_INTERACTIVE",
];

function applyDraft(draft: DraftSession, action: Action): DraftSession {
  const touched = { ...draft, updatedAt: new Date().toISOString() };

  switch (action.type) {
    case "ADD_CLIP":
      return { ...touched, clips: [...touched.clips, action.clip] };
    case "REMOVE_CLIP":
      return { ...touched, clips: touched.clips.filter((c) => c.id !== action.id) };
    case "REORDER_CLIPS": {
      const clips = [...touched.clips];
      const [moved] = clips.splice(action.from, 1);
      if (!moved) return touched;
      clips.splice(action.to, 0, moved);
      return { ...touched, clips };
    }
    case "UPDATE_CLIP":
      return {
        ...touched,
        clips: touched.clips.map((c) => (c.id === action.id ? { ...c, ...action.patch } : c)),
      };
    case "RETAKE_LAST_CLIP":
      return { ...touched, clips: touched.clips.slice(0, -1) };
    case "SPLIT_CLIP": {
      const index = touched.clips.findIndex((c) => c.id === action.id);
      if (index === -1) return touched;
      const clip = touched.clips[index];
      const first: MediaClip = { ...clip, id: `${clip.id}-a`, trimEnd: action.atSec };
      const second: MediaClip = { ...clip, id: `${clip.id}-b`, trimStart: action.atSec };
      const clips = [...touched.clips];
      clips.splice(index, 1, first, second);
      return { ...touched, clips };
    }
    case "ADD_TEXT_LAYER":
      return { ...touched, textLayers: [...touched.textLayers, action.layer] };
    case "UPDATE_TEXT_LAYER":
      return {
        ...touched,
        textLayers: touched.textLayers.map((l) => (l.id === action.id ? { ...l, ...action.patch } : l)),
      };
    case "DELETE_TEXT_LAYER":
      return { ...touched, textLayers: touched.textLayers.filter((l) => l.id !== action.id) };
    case "DUPLICATE_TEXT_LAYER": {
      const source = touched.textLayers.find((l) => l.id === action.id);
      if (!source) return touched;
      const copy: TextLayer = { ...source, id: action.newId, x: Math.min(90, source.x + 4), y: Math.min(90, source.y + 4) };
      return { ...touched, textLayers: [...touched.textLayers, copy] };
    }
    case "SET_CAPTIONS":
      return { ...touched, captions: { ...touched.captions, ...action.patch } };
    case "UPDATE_CAPTION_SEGMENT":
      return {
        ...touched,
        captions: {
          ...touched.captions,
          segments: touched.captions.segments.map((s) => (s.id === action.id ? { ...s, ...action.patch } : s)),
        },
      };
    case "SET_AUDIO":
      return { ...touched, audio: { ...touched.audio, ...action.patch } };
    case "SET_INTERACTIVE":
      return { ...touched, interactive: { ...touched.interactive, ...action.patch } };
    case "SET_DETAILS":
      return { ...touched, details: { ...touched.details, ...action.patch } };
    case "SET_FORMAT":
      return { ...touched, format: action.format };
    case "SET_TEXT_POST_CONTENT":
      return { ...touched, textPostContent: action.content };
    case "SET_BACKGROUND":
      return { ...touched, backgroundGradient: action.gradient };
    case "SET_DRAWING":
      return { ...touched, drawingDataUrl: action.dataUrl };
    case "SET_TITLE":
      return { ...touched, title: action.title };
    default:
      return touched;
  }
}

function historyReducer(state: HistoryState, action: Action): HistoryState {
  if (action.type === "LOAD_DRAFT") {
    return { draft: action.draft, past: [], future: [] };
  }
  if (action.type === "RESET_DRAFT") {
    return { draft: createEmptyDraft(`draft-${Date.now()}`, action.format), past: [], future: [] };
  }
  if (action.type === "UNDO") {
    const previous = state.past[state.past.length - 1];
    if (!previous) return state;
    return { draft: previous, past: state.past.slice(0, -1), future: [state.draft, ...state.future] };
  }
  if (action.type === "REDO") {
    const next = state.future[0];
    if (!next) return state;
    return { draft: next, past: [...state.past, state.draft], future: state.future.slice(1) };
  }

  const nextDraft = applyDraft(state.draft, action);
  if (!TRACKABLE.includes(action.type)) {
    return { ...state, draft: nextDraft };
  }
  const past = [...state.past, state.draft].slice(-HISTORY_LIMIT);
  return { draft: nextDraft, past, future: [] };
}

interface CreationContextValue {
  draft: DraftSession;
  canUndo: boolean;
  canRedo: boolean;
  undo: () => void;
  redo: () => void;

  addClip: (clip: MediaClip) => void;
  removeClip: (id: string) => void;
  reorderClips: (from: number, to: number) => void;
  updateClip: (id: string, patch: Partial<MediaClip>) => void;
  retakeLastClip: () => void;
  splitClip: (id: string, atSec: number) => void;

  addTextLayer: (layer: TextLayer) => void;
  updateTextLayer: (id: string, patch: Partial<TextLayer>) => void;
  deleteTextLayer: (id: string) => void;
  duplicateTextLayer: (id: string) => void;

  setCaptions: (patch: Partial<CaptionConfig>) => void;
  updateCaptionSegment: (id: string, patch: Partial<CaptionSegment>) => void;

  setAudio: (patch: Partial<AudioState>) => void;
  setInteractive: (patch: Partial<InteractiveDraft>) => void;
  setDetails: (patch: Partial<PostDetailsState>) => void;
  setFormat: (format: DraftFormat) => void;
  setTextPostContent: (content: string) => void;
  setBackground: (gradient: string) => void;
  setDrawing: (dataUrl: string | null) => void;
  setTitle: (title: string) => void;

  startNewDraft: (format: DraftFormat) => void;
  loadDraftIntoSession: (id: string) => boolean;

  drafts: DraftSession[];
  saveDraft: () => void;
  deleteDraft: (id: string) => void;
  duplicateDraft: (id: string) => void;
  renameDraft: (id: string, title: string) => void;
}

const CreationContext = createContext<CreationContextValue | null>(null);

export function CreationProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(historyReducer, undefined, () => ({
    draft: createEmptyDraft(`draft-${Date.now()}`),
    past: [],
    future: [],
  }));
  const [drafts, setDrafts] = useState<DraftSession[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(DRAFTS_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (stored) setDrafts(JSON.parse(stored));
    } catch {
      // ignore corrupted local storage
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    window.localStorage.setItem(DRAFTS_KEY, JSON.stringify(drafts));
  }, [drafts, hydrated]);

  const saveDraft = useCallback(() => {
    setDrafts((prev) => {
      const existing = prev.findIndex((d) => d.id === state.draft.id);
      const hasContent =
        state.draft.clips.length > 0 || state.draft.textPostContent.trim().length > 0 || state.draft.details.caption.trim().length > 0;
      if (!hasContent) return prev;
      if (existing >= 0) {
        const next = [...prev];
        next[existing] = state.draft;
        return next;
      }
      return [state.draft, ...prev];
    });
  }, [state.draft]);

  const deleteDraft = useCallback(
    (id: string) => {
      setDrafts((prev) => {
        const target = prev.find((d) => d.id === id);
        const remaining = prev.filter((d) => d.id !== id);
        // Never revoke while the deleted draft is also the live session —
        // its media is still on screen.
        if (target && target.id !== state.draft.id) {
          for (const url of collectBlobUrls(target)) {
            const stillUsed = remaining.some((d) => draftUsesUrl(d, url)) || draftUsesUrl(state.draft, url);
            if (!stillUsed) URL.revokeObjectURL(url);
          }
        }
        return remaining;
      });
    },
    [state.draft],
  );

  const duplicateDraft = useCallback((id: string) => {
    setDrafts((prev) => {
      const source = prev.find((d) => d.id === id);
      if (!source) return prev;
      const now = new Date().toISOString();
      const copy: DraftSession = { ...source, id: `draft-${Date.now()}`, title: `${source.title} copy`, createdAt: now, updatedAt: now };
      return [copy, ...prev];
    });
  }, []);

  const renameDraft = useCallback((id: string, title: string) => {
    setDrafts((prev) => prev.map((d) => (d.id === id ? { ...d, title } : d)));
  }, []);

  const loadDraftIntoSession = useCallback(
    (id: string) => {
      const found = drafts.find((d) => d.id === id);
      if (!found) return false;
      dispatch({ type: "LOAD_DRAFT", draft: found });
      return true;
    },
    [drafts],
  );

  const startNewDraft = useCallback(
    (format: DraftFormat) => {
      // The draft being abandoned is safe to sweep — RESET_DRAFT also clears
      // undo history, so nothing can bring these clips back except a saved
      // copy, which we check for below.
      for (const url of collectBlobUrls(state.draft)) {
        if (!drafts.some((d) => draftUsesUrl(d, url))) URL.revokeObjectURL(url);
      }
      dispatch({ type: "RESET_DRAFT", format });
    },
    [state.draft, drafts],
  );

  const value = useMemo<CreationContextValue>(
    () => ({
      draft: state.draft,
      canUndo: state.past.length > 0,
      canRedo: state.future.length > 0,
      undo: () => dispatch({ type: "UNDO" }),
      redo: () => dispatch({ type: "REDO" }),

      addClip: (clip) => dispatch({ type: "ADD_CLIP", clip }),
      removeClip: (id) => dispatch({ type: "REMOVE_CLIP", id }),
      reorderClips: (from, to) => dispatch({ type: "REORDER_CLIPS", from, to }),
      updateClip: (id, patch) => dispatch({ type: "UPDATE_CLIP", id, patch }),
      retakeLastClip: () => dispatch({ type: "RETAKE_LAST_CLIP" }),
      splitClip: (id, atSec) => dispatch({ type: "SPLIT_CLIP", id, atSec }),

      addTextLayer: (layer) => dispatch({ type: "ADD_TEXT_LAYER", layer }),
      updateTextLayer: (id, patch) => dispatch({ type: "UPDATE_TEXT_LAYER", id, patch }),
      deleteTextLayer: (id) => dispatch({ type: "DELETE_TEXT_LAYER", id }),
      duplicateTextLayer: (id) => dispatch({ type: "DUPLICATE_TEXT_LAYER", id, newId: `text-${Date.now()}` }),

      setCaptions: (patch) => dispatch({ type: "SET_CAPTIONS", patch }),
      updateCaptionSegment: (id, patch) => dispatch({ type: "UPDATE_CAPTION_SEGMENT", id, patch }),

      setAudio: (patch) => dispatch({ type: "SET_AUDIO", patch }),
      setInteractive: (patch) => dispatch({ type: "SET_INTERACTIVE", patch }),
      setDetails: (patch) => dispatch({ type: "SET_DETAILS", patch }),
      setFormat: (format) => dispatch({ type: "SET_FORMAT", format }),
      setTextPostContent: (content) => dispatch({ type: "SET_TEXT_POST_CONTENT", content }),
      setBackground: (gradient) => dispatch({ type: "SET_BACKGROUND", gradient }),
      setDrawing: (dataUrl) => dispatch({ type: "SET_DRAWING", dataUrl }),
      setTitle: (title) => dispatch({ type: "SET_TITLE", title }),

      startNewDraft,
      loadDraftIntoSession,

      drafts,
      saveDraft,
      deleteDraft,
      duplicateDraft,
      renameDraft,
    }),
    [state, drafts, saveDraft, deleteDraft, duplicateDraft, renameDraft, loadDraftIntoSession, startNewDraft],
  );

  return <CreationContext.Provider value={value}>{children}</CreationContext.Provider>;
}

export function useCreation() {
  const ctx = useContext(CreationContext);
  if (!ctx) throw new Error("useCreation must be used within CreationProvider");
  return ctx;
}
