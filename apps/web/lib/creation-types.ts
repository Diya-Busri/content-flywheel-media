import type { PostCategory } from "./types";

export type ClipKind = "video" | "photo";
export type ClipSource = "camera" | "upload";
export type CropAspect = "original" | "9:16" | "1:1" | "4:5";
export type FilterId = "original" | "clean" | "warm" | "cool" | "film" | "dream" | "mono" | "vivid";

export type EditorTool =
  | "trim"
  | "split"
  | "reorder"
  | "speed"
  | "crop"
  | "text"
  | "captions"
  | "filters"
  | "adjust"
  | "audio"
  | "draw"
  | "cover"
  | "interactive"
  | null;

export interface AdjustmentValues {
  brightness: number;
  contrast: number;
  saturation: number;
  warmth: number;
  highlights: number;
  shadows: number;
  sharpness: number;
  vignette: number;
}

export const defaultAdjustments: AdjustmentValues = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  warmth: 0,
  highlights: 0,
  shadows: 0,
  sharpness: 0,
  vignette: 0,
};

export interface MediaClip {
  id: string;
  url: string;
  kind: ClipKind;
  source: ClipSource;
  durationSec: number;
  trimStart: number;
  trimEnd: number;
  speed: number;
  volume: number;
  rotation: number;
  cropAspect: CropAspect;
  filterId: FilterId;
  adjustments: AdjustmentValues;
}

export type FontFamily = "sans" | "serif" | "mono" | "display";
export type TextAlign = "left" | "center" | "right";
export type TextBackground = "none" | "solid" | "translucent";

export interface TextLayer {
  id: string;
  text: string;
  fontFamily: FontFamily;
  fontSize: number;
  color: string;
  align: TextAlign;
  background: TextBackground;
  x: number;
  y: number;
  width: number;
  startSec: number;
  durationSec: number;
}

export interface CaptionSegment {
  id: string;
  text: string;
  startSec: number;
  endSec: number;
}

export type CaptionStyle = "classic" | "bold" | "karaoke" | "minimal";
export type CaptionPlacement = "bottom" | "center" | "top";

export interface CaptionConfig {
  enabled: boolean;
  segments: CaptionSegment[];
  style: CaptionStyle;
  placement: CaptionPlacement;
  wordHighlight: boolean;
}

export interface AudioState {
  originalVolume: number;
  muteOriginal: boolean;
  musicTrackId: string | null;
  musicVolume: number;
  voiceoverUrl: string | null;
  voiceoverVolume: number;
  soundEffectIds: string[];
  fadeIn: boolean;
  fadeOut: boolean;
  trimStart: number;
  trimEnd: number | null;
}

export type InteractiveDraftFormat = "choose" | "predict" | "continue" | null;
export type InteractiveDraftStyle = "light" | "dark" | "accent";

export interface InteractiveDraft {
  format: InteractiveDraftFormat;
  prompt: string;
  chooseOptions: string[];
  predictionOptions: string[];
  deadlineMinutes: number;
  x: number;
  y: number;
  appearAtSec: number;
  durationSec: number;
  style: InteractiveDraftStyle;
}

export type Audience = "everyone" | "followers" | "close-friends" | "only-me";

export interface PostDetailsState {
  caption: string;
  hashtags: string[];
  mentions: string[];
  location: string;
  audience: Audience;
  commentsEnabled: boolean;
  remixAllowed: boolean;
  downloadAllowed: boolean;
  isAiGenerated: boolean;
  isBrandedContent: boolean;
  seriesName: string;
  communityId: string | null;
  scheduledAt: string | null;
  coverImageUrl: string | null;
  topics: PostCategory[];
}

export type DraftFormat = "video" | "photo" | "carousel" | "text";

export interface DraftSession {
  id: string;
  title: string;
  format: DraftFormat;
  clips: MediaClip[];
  textLayers: TextLayer[];
  captions: CaptionConfig;
  audio: AudioState;
  interactive: InteractiveDraft;
  details: PostDetailsState;
  textPostContent: string;
  backgroundGradient: string;
  drawingDataUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MusicTrack {
  id: string;
  title: string;
  artist: string;
  category: string;
  durationSec: number;
  url: string | null;
  colorFrom: string;
  colorTo: string;
}

export interface SoundEffect {
  id: string;
  label: string;
  emoji: string;
}

export function createEmptyDraft(id: string, format: DraftFormat = "video"): DraftSession {
  const now = new Date().toISOString();
  return {
    id,
    title: "Untitled draft",
    format,
    clips: [],
    textLayers: [],
    captions: { enabled: false, segments: [], style: "classic", placement: "bottom", wordHighlight: true },
    audio: {
      originalVolume: 100,
      muteOriginal: false,
      musicTrackId: null,
      musicVolume: 70,
      voiceoverUrl: null,
      voiceoverVolume: 100,
      soundEffectIds: [],
      fadeIn: false,
      fadeOut: false,
      trimStart: 0,
      trimEnd: null,
    },
    interactive: {
      format: null,
      prompt: "",
      chooseOptions: ["", ""],
      predictionOptions: ["", ""],
      deadlineMinutes: 60,
      x: 50,
      y: 70,
      appearAtSec: 0,
      durationSec: 10,
      style: "accent",
    },
    details: {
      caption: "",
      hashtags: [],
      mentions: [],
      location: "",
      audience: "everyone",
      commentsEnabled: true,
      remixAllowed: true,
      downloadAllowed: true,
      isAiGenerated: false,
      isBrandedContent: false,
      seriesName: "",
      communityId: null,
      scheduledAt: null,
      coverImageUrl: null,
      topics: [],
    },
    textPostContent: "",
    backgroundGradient: "from-lime-300 via-emerald-400 to-teal-500",
    drawingDataUrl: null,
    createdAt: now,
    updatedAt: now,
  };
}
