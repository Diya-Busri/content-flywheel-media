"use client";

import { Sparkles, Trash2, Info } from "lucide-react";
import { useCreation } from "@/lib/creation-context";
import { mockTranscriptSegments } from "@/lib/mock-creation-data";
import { cn } from "@/lib/utils";
import type { CaptionPlacement, CaptionStyle } from "@/lib/creation-types";

const STYLES: { id: CaptionStyle; label: string }[] = [
  { id: "classic", label: "Classic" },
  { id: "bold", label: "Bold" },
  { id: "karaoke", label: "Karaoke" },
  { id: "minimal", label: "Minimal" },
];

const PLACEMENTS: { id: CaptionPlacement; label: string }[] = [
  { id: "top", label: "Top" },
  { id: "center", label: "Center" },
  { id: "bottom", label: "Bottom" },
];

export function CaptionTool({ playheadSec }: { playheadSec: number }) {
  const { draft, setCaptions, updateCaptionSegment } = useCreation();
  const { captions } = draft;

  function generate() {
    const segments = mockTranscriptSegments.map((seg, i) => ({
      id: `caption-${Date.now()}-${i}`,
      text: seg.text,
      startSec: seg.startSec,
      endSec: seg.endSec,
    }));
    setCaptions({ enabled: true, segments });
  }

  return (
    <div className="flex flex-col gap-4 px-4 py-3">
      {captions.segments.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-4 text-center">
          <p className="max-w-xs text-sm text-white/60">
            Generate captions from a simulated transcript — there&apos;s no real speech-to-text service in this
            prototype.
          </p>
          <button
            type="button"
            onClick={generate}
            className="flex items-center gap-1.5 rounded-full bg-accent px-4 py-2 text-sm font-bold text-accent-foreground"
          >
            <Sparkles size={14} /> Generate captions
          </button>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-medium text-info">
              <Info size={12} /> Simulated transcription (prototype)
            </span>
            <button
              type="button"
              onClick={() => setCaptions({ enabled: !captions.enabled })}
              aria-pressed={captions.enabled}
              className={cn(
                "rounded-full px-3 py-1 text-xs font-semibold",
                captions.enabled ? "bg-accent text-accent-foreground" : "bg-white/10 text-white",
              )}
            >
              {captions.enabled ? "On" : "Off"}
            </button>
          </div>

          <div className="flex max-h-40 flex-col gap-2 overflow-y-auto no-scrollbar">
            {captions.segments.map((seg) => {
              const active = playheadSec >= seg.startSec && playheadSec <= seg.endSec;
              return (
                <div
                  key={seg.id}
                  className={cn("flex items-center gap-2 rounded-lg border p-2", active ? "border-accent" : "border-white/10")}
                >
                  <span className="w-16 shrink-0 text-[10px] text-white/50">
                    {seg.startSec.toFixed(1)}–{seg.endSec.toFixed(1)}s
                  </span>
                  <input
                    value={seg.text}
                    onChange={(e) => updateCaptionSegment(seg.id, { text: e.target.value })}
                    className="min-w-0 flex-1 bg-transparent text-sm text-white focus-visible:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setCaptions({ segments: captions.segments.filter((s) => s.id !== seg.id) })}
                    aria-label="Delete caption segment"
                    className="p-1 text-white/40 hover:text-danger"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              );
            })}
          </div>

          <div>
            <p className="mb-1.5 text-xs font-semibold text-white/70">Style</p>
            <div className="flex gap-2">
              {STYLES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setCaptions({ style: s.id })}
                  aria-pressed={captions.style === s.id}
                  className={cn(
                    "rounded-full px-3 py-1.5 text-xs font-semibold",
                    captions.style === s.id ? "bg-accent text-accent-foreground" : "bg-white/10 text-white",
                  )}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-1.5 text-xs font-semibold text-white/70">Placement</p>
            <div className="flex gap-2">
              {PLACEMENTS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setCaptions({ placement: p.id })}
                  aria-pressed={captions.placement === p.id}
                  className={cn(
                    "rounded-full px-3 py-1.5 text-xs font-semibold",
                    captions.placement === p.id ? "bg-accent text-accent-foreground" : "bg-white/10 text-white",
                  )}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center justify-between">
            <span className="text-xs font-medium text-white/70">Word-by-word highlight</span>
            <button
              type="button"
              onClick={() => setCaptions({ wordHighlight: !captions.wordHighlight })}
              aria-pressed={captions.wordHighlight}
              className={cn(
                "relative h-6 w-11 rounded-full transition-colors",
                captions.wordHighlight ? "bg-accent" : "bg-white/20",
              )}
            >
              <span
                className={cn(
                  "absolute top-1 h-4 w-4 rounded-full bg-white transition-transform",
                  captions.wordHighlight ? "translate-x-6" : "translate-x-1",
                )}
              />
            </button>
          </label>
        </>
      )}
    </div>
  );
}
