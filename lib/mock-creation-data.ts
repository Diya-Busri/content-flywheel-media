import type { MusicTrack, SoundEffect } from "./creation-types";

export const musicCategories = ["Upbeat", "Chill", "Cinematic", "Lo-fi"] as const;

export const musicLibrary: MusicTrack[] = [
  {
    id: "m-upbeat-pulse",
    title: "Pulse Line",
    artist: "Feed Forward Originals",
    category: "Upbeat",
    durationSec: 10,
    url: "/media/audio/upbeat-pulse.mp3",
    colorFrom: "from-lime-300",
    colorTo: "to-emerald-500",
  },
  {
    id: "m-bright-bounce",
    title: "Bright Bounce",
    artist: "Feed Forward Originals",
    category: "Upbeat",
    durationSec: 10,
    url: "/media/audio/bright-bounce.mp3",
    colorFrom: "from-yellow-300",
    colorTo: "to-orange-400",
  },
  {
    id: "m-chill-glow",
    title: "Chill Glow",
    artist: "Feed Forward Originals",
    category: "Chill",
    durationSec: 10,
    url: "/media/audio/chill-glow.mp3",
    colorFrom: "from-sky-300",
    colorTo: "to-indigo-400",
  },
  {
    id: "m-lofi-drift",
    title: "Lo-fi Drift",
    artist: "Feed Forward Originals",
    category: "Lo-fi",
    durationSec: 10,
    url: "/media/audio/lofi-drift.mp3",
    colorFrom: "from-amber-200",
    colorTo: "to-stone-400",
  },
  {
    id: "m-cinematic-rise",
    title: "Cinematic Rise",
    artist: "Feed Forward Originals",
    category: "Cinematic",
    durationSec: 10,
    url: "/media/audio/cinematic-rise.mp3",
    colorFrom: "from-violet-400",
    colorTo: "to-fuchsia-600",
  },
  {
    id: "m-ambient-air",
    title: "Ambient Air",
    artist: "Feed Forward Originals",
    category: "Chill",
    durationSec: 10,
    url: "/media/audio/ambient-air.mp3",
    colorFrom: "from-cyan-300",
    colorTo: "to-blue-500",
  },
];

export const soundEffects: SoundEffect[] = [
  { id: "sfx-pop", label: "Pop", emoji: "🫧" },
  { id: "sfx-whoosh", label: "Whoosh", emoji: "💨" },
  { id: "sfx-ding", label: "Ding", emoji: "🔔" },
  { id: "sfx-laugh", label: "Laugh track", emoji: "😂" },
  { id: "sfx-drumroll", label: "Drumroll", emoji: "🥁" },
  { id: "sfx-applause", label: "Applause", emoji: "👏" },
];

/**
 * Stand-in for a real speech-to-text service. Clearly simulated — see
 * CaptionTool's "Simulated transcription" label in the UI.
 */
export const mockTranscriptSegments: { text: string; startSec: number; endSec: number }[] = [
  { text: "Okay so here's what happened today", startSec: 0, endSec: 2.2 },
  { text: "I was not expecting this at all", startSec: 2.2, endSec: 4.4 },
  { text: "but honestly I kind of love it", startSec: 4.4, endSec: 6.6 },
  { text: "stick around for the end", startSec: 6.6, endSec: 8.8 },
  { text: "you are not going to believe this part", startSec: 8.8, endSec: 11.2 },
];
