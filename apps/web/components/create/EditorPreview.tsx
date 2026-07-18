"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import { Play, Pause } from "lucide-react";
import { useCreation } from "@/lib/creation-context";
import { aspectRatioValue, buildCssFilter, getSequencePosition } from "@/lib/creation-engine";
import { cn } from "@/lib/utils";
import type { TextLayer } from "@/lib/creation-types";

interface EditorPreviewProps {
  playheadSec: number;
  isPlaying: boolean;
  onTogglePlay: () => void;
  selectedTextLayerId: string | null;
  onSelectTextLayer: (id: string | null) => void;
  activeClipId: string | null;
}

const fontClass: Record<TextLayer["fontFamily"], string> = {
  sans: "font-sans",
  serif: "font-serif",
  mono: "font-mono",
  display: "font-sans font-black tracking-tight",
};

export function EditorPreview({
  playheadSec,
  isPlaying,
  onTogglePlay,
  selectedTextLayerId,
  onSelectTextLayer,
  activeClipId,
}: EditorPreviewProps) {
  const { draft, updateTextLayer, setInteractive } = useCreation();
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const dragState = useRef<{ id: string; mode: "move" | "resize" } | null>(null);

  const position = getSequencePosition(draft.clips, playheadSec);
  const clip = activeClipId ? draft.clips.find((c) => c.id === activeClipId) : position?.clip;

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !clip || clip.kind !== "video" || !position) return;
    if (Math.abs(video.currentTime - position.localTime) > 0.08) {
      video.currentTime = position.localTime;
    }
    video.playbackRate = clip.speed;
  }, [position, clip]);

  useEffect(() => {
    function handleMove(e: PointerEvent) {
      const drag = dragState.current;
      const rect = containerRef.current?.getBoundingClientRect();
      if (!drag || !rect) return;

      if (drag.id === "interactive") {
        const x = ((e.clientX - rect.left) / rect.width) * 100;
        const y = ((e.clientY - rect.top) / rect.height) * 100;
        setInteractive({ x: Math.min(90, Math.max(10, x)), y: Math.min(90, Math.max(10, y)) });
        return;
      }

      const layer = draft.textLayers.find((l) => l.id === drag.id);
      if (!layer) return;

      if (drag.mode === "move") {
        const x = ((e.clientX - rect.left) / rect.width) * 100;
        const y = ((e.clientY - rect.top) / rect.height) * 100;
        updateTextLayer(layer.id, { x: Math.min(96, Math.max(4, x)), y: Math.min(96, Math.max(4, y)) });
      } else {
        const widthPct = (((e.clientX - rect.left) / rect.width) * 100 - layer.x) * 2;
        updateTextLayer(layer.id, { width: Math.min(90, Math.max(15, widthPct)) });
      }
    }
    function handleUp() {
      dragState.current = null;
    }
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    return () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.textLayers]);

  const cssFilter = clip ? buildCssFilter(clip.filterId, clip.adjustments) : undefined;
  const aspect = clip ? aspectRatioValue(clip.cropAspect) : undefined;

  return (
    <div className="relative flex flex-1 items-center justify-center overflow-hidden bg-black">
      <div
        ref={containerRef}
        className="relative h-full w-full overflow-hidden bg-black"
        style={aspect ? { aspectRatio: aspect, height: "auto", maxHeight: "100%", margin: "0 auto" } : undefined}
        onClick={() => onSelectTextLayer(null)}
      >
        {draft.format === "text" ? (
          <div className={cn("flex h-full w-full items-center justify-center bg-gradient-to-br p-10", draft.backgroundGradient)}>
            <p className="max-w-md text-center text-3xl font-extrabold leading-snug text-black/85">
              {draft.textPostContent || "Your text post will appear here"}
            </p>
          </div>
        ) : clip ? (
          <div
            className="h-full w-full"
            style={{ transform: clip.rotation ? `rotate(${clip.rotation}deg)` : undefined, filter: cssFilter }}
          >
            {clip.kind === "video" ? (
              <video ref={videoRef} src={clip.url} className="h-full w-full object-cover" muted playsInline preload="auto" />
            ) : (
              <div className="relative h-full w-full">
                <Image src={clip.url} alt="" fill sizes="480px" className="object-cover" unoptimized />
              </div>
            )}
          </div>
        ) : (
          <div className="flex h-full w-full items-center justify-center text-sm text-white/40">No media yet</div>
        )}

        {clip?.adjustments.vignette ? (
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              boxShadow: `inset 0 0 ${clip.adjustments.vignette}px ${clip.adjustments.vignette / 2}px rgba(0,0,0,0.8)`,
            }}
          />
        ) : null}

        {draft.format !== "text" &&
          draft.textLayers
            .filter((l) => l.id === selectedTextLayerId || (playheadSec >= l.startSec && playheadSec <= l.startSec + l.durationSec))
            .map((layer) => (
              <div
                key={layer.id}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onSelectTextLayer(layer.id);
                  dragState.current = { id: layer.id, mode: "move" };
                }}
                className={cn(
                  "absolute -translate-x-1/2 -translate-y-1/2 cursor-move select-none px-2 py-1",
                  fontClass[layer.fontFamily],
                  layer.align === "left" && "text-left",
                  layer.align === "center" && "text-center",
                  layer.align === "right" && "text-right",
                  layer.background === "solid" && "rounded-md bg-black",
                  layer.background === "translucent" && "rounded-md bg-black/40 backdrop-blur",
                  layer.id === selectedTextLayerId && "outline outline-2 outline-dashed outline-accent",
                )}
                style={{ left: `${layer.x}%`, top: `${layer.y}%`, width: `${layer.width}%`, fontSize: layer.fontSize, color: layer.color }}
              >
                {layer.text}
                {layer.id === selectedTextLayerId && (
                  <span
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      dragState.current = { id: layer.id, mode: "resize" };
                    }}
                    aria-hidden
                    className="absolute -bottom-2 -right-2 h-4 w-4 cursor-nwse-resize rounded-full border-2 border-black bg-accent"
                  />
                )}
              </div>
            ))}

        {draft.interactive.format && (
          <div
            onPointerDown={(e) => {
              e.stopPropagation();
              dragState.current = { id: "interactive", mode: "move" };
            }}
            className={cn(
              "absolute w-[70%] max-w-[240px] -translate-x-1/2 -translate-y-1/2 cursor-move select-none rounded-lg border p-3 shadow-lg",
              draft.interactive.style === "light" && "border-black/10 bg-white text-black",
              draft.interactive.style === "dark" && "border-white/15 bg-black/80 text-white backdrop-blur",
              draft.interactive.style === "accent" && "border-accent/40 bg-accent/20 text-white backdrop-blur",
            )}
            style={{ left: `${draft.interactive.x}%`, top: `${draft.interactive.y}%` }}
          >
            <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wide opacity-70">
              {draft.interactive.format} · appears at {draft.interactive.appearAtSec.toFixed(0)}s
            </p>
            <p className="text-sm font-semibold leading-snug">{draft.interactive.prompt || "Your prompt will appear here"}</p>
          </div>
        )}

        {draft.drawingDataUrl && (
          <Image src={draft.drawingDataUrl} alt="" fill sizes="480px" className="pointer-events-none object-cover" unoptimized />
        )}

        {draft.captions.enabled && position && (
          <CaptionOverlay playheadSec={playheadSec} placement={draft.captions.placement} style={draft.captions.style} />
        )}
      </div>

      {draft.format !== "text" && draft.clips.length > 0 && (
        <button
          type="button"
          onClick={onTogglePlay}
          aria-label={isPlaying ? "Pause preview" : "Play preview"}
          className="absolute bottom-3 left-3 flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur"
        >
          {isPlaying ? <Pause size={16} /> : <Play size={16} className="ml-0.5" />}
        </button>
      )}
    </div>
  );
}

function CaptionOverlay({
  playheadSec,
  placement,
  style,
}: {
  playheadSec: number;
  placement: "bottom" | "center" | "top";
  style: "classic" | "bold" | "karaoke" | "minimal";
}) {
  const { draft } = useCreation();
  const active = draft.captions.segments.find((s) => playheadSec >= s.startSec && playheadSec <= s.endSec);
  if (!active) return null;

  return (
    <div
      className={cn(
        "pointer-events-none absolute inset-x-0 flex justify-center px-6",
        placement === "bottom" && "bottom-6",
        placement === "center" && "top-1/2 -translate-y-1/2",
        placement === "top" && "top-6",
      )}
    >
      <span
        className={cn(
          "rounded-md px-2.5 py-1 text-center text-sm font-semibold",
          style === "classic" && "bg-black/70 text-white",
          style === "bold" && "bg-black text-accent text-base font-extrabold",
          style === "karaoke" && "bg-accent text-accent-foreground",
          style === "minimal" && "text-white drop-shadow-lg",
        )}
      >
        {active.text}
      </span>
    </div>
  );
}
