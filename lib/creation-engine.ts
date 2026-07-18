import type { AdjustmentValues, FilterId, MediaClip } from "./creation-types";

export function clipEffectiveDuration(clip: MediaClip): number {
  return Math.max(0.1, (clip.trimEnd - clip.trimStart) / clip.speed);
}

export function getSequenceDuration(clips: MediaClip[]): number {
  return clips.reduce((sum, c) => sum + clipEffectiveDuration(c), 0);
}

export interface SequencePosition {
  clip: MediaClip;
  index: number;
  localTime: number;
}

/** Maps a global playhead time (across the whole clip sequence) to the clip + local time it falls on. */
export function getSequencePosition(clips: MediaClip[], globalTime: number): SequencePosition | null {
  if (clips.length === 0) return null;
  let acc = 0;
  for (let i = 0; i < clips.length; i++) {
    const clip = clips[i];
    const dur = clipEffectiveDuration(clip);
    if (globalTime <= acc + dur || i === clips.length - 1) {
      const withinClip = Math.max(0, globalTime - acc);
      return { clip, index: i, localTime: clip.trimStart + withinClip * clip.speed };
    }
    acc += dur;
  }
  return null;
}

/** Sum of clip durations before the given index — the clip's start offset in the overall sequence. */
export function clipStartOffset(clips: MediaClip[], index: number): number {
  return clips.slice(0, index).reduce((sum, c) => sum + clipEffectiveDuration(c), 0);
}

const filterPresets: Record<FilterId, string> = {
  original: "",
  clean: "contrast(1.05) saturate(1.05) brightness(1.02)",
  warm: "sepia(0.15) saturate(1.2) brightness(1.05) hue-rotate(-6deg)",
  cool: "saturate(1.1) brightness(1.02) hue-rotate(8deg)",
  film: "contrast(1.1) saturate(0.85) brightness(0.98) sepia(0.08)",
  dream: "brightness(1.1) saturate(0.9) blur(0.3px) contrast(0.95)",
  mono: "grayscale(1) contrast(1.1)",
  vivid: "saturate(1.5) contrast(1.15) brightness(1.03)",
};

export function filterPresetCss(id: FilterId): string {
  return filterPresets[id];
}

/** Composes the filter preset + manual adjustments into a single CSS filter string for live preview. */
export function buildCssFilter(filterId: FilterId, adjustments: AdjustmentValues): string {
  const parts: string[] = [];
  const preset = filterPresetCss(filterId);
  if (preset) parts.push(preset);

  const brightness = 1 + adjustments.brightness / 200;
  const contrast = 1 + adjustments.contrast / 200;
  const saturate = 1 + adjustments.saturation / 100;
  const sharpnessContrast = 1 + adjustments.sharpness / 400;

  if (adjustments.brightness !== 0) parts.push(`brightness(${brightness.toFixed(2)})`);
  if (adjustments.contrast !== 0 || adjustments.sharpness !== 0) {
    parts.push(`contrast(${(contrast * sharpnessContrast).toFixed(2)})`);
  }
  if (adjustments.saturation !== 0) parts.push(`saturate(${saturate.toFixed(2)})`);
  if (adjustments.warmth !== 0) parts.push(`hue-rotate(${(-adjustments.warmth / 4).toFixed(1)}deg)`);
  if (adjustments.highlights !== 0) parts.push(`brightness(${(1 + adjustments.highlights / 400).toFixed(2)})`);
  if (adjustments.shadows !== 0) parts.push(`contrast(${(1 - adjustments.shadows / 400).toFixed(2)})`);

  return parts.join(" ");
}

export function aspectRatioValue(aspect: MediaClip["cropAspect"]): string | undefined {
  switch (aspect) {
    case "9:16":
      return "9 / 16";
    case "1:1":
      return "1 / 1";
    case "4:5":
      return "4 / 5";
    default:
      return undefined;
  }
}
