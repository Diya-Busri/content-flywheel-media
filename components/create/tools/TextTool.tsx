"use client";

import { Plus, Trash2, Copy, AlignLeft, AlignCenter, AlignRight } from "lucide-react";
import { useCreation } from "@/lib/creation-context";
import { getSequenceDuration } from "@/lib/creation-engine";
import { cn } from "@/lib/utils";
import type { FontFamily, TextAlign, TextBackground, TextLayer } from "@/lib/creation-types";

const FONTS: { id: FontFamily; label: string; className: string }[] = [
  { id: "sans", label: "Sans", className: "font-sans" },
  { id: "serif", label: "Serif", className: "font-serif" },
  { id: "mono", label: "Mono", className: "font-mono" },
  { id: "display", label: "Display", className: "font-sans font-black tracking-tight" },
];

const COLORS = ["#FFFFFF", "#0A0B0D", "#CDFA3F", "#FF6B6B", "#6FB3FF", "#FFBF5C"];
const STICKERS = ["🔥", "✨", "😂", "❤️", "👀", "🎉", "💯", "😭"];
const BACKGROUND_SWATCHES = [
  "from-lime-300 via-emerald-400 to-teal-500",
  "from-orange-400 via-rose-500 to-purple-600",
  "from-sky-300 via-indigo-400 to-violet-500",
  "from-pink-400 via-rose-500 to-amber-400",
  "from-cyan-400 via-blue-500 to-indigo-600",
  "from-amber-300 via-orange-400 to-pink-500",
];

interface TextToolProps {
  selectedLayerId: string | null;
  onSelectLayer: (id: string | null) => void;
}

export function TextTool({ selectedLayerId, onSelectLayer }: TextToolProps) {
  const { draft, addTextLayer, updateTextLayer, deleteTextLayer, duplicateTextLayer, setBackground } = useCreation();
  const sequenceDuration = Math.max(1, getSequenceDuration(draft.clips));
  const layer = draft.textLayers.find((l) => l.id === selectedLayerId);

  function handleAddLayer(text = "Tap to edit") {
    const id = `text-${Date.now()}`;
    const newLayer: TextLayer = {
      id,
      text,
      fontFamily: "sans",
      fontSize: 28,
      color: "#FFFFFF",
      align: "center",
      background: "none",
      x: 50,
      y: 50,
      width: 70,
      startSec: 0,
      durationSec: draft.format === "text" ? 0 : Math.min(5, sequenceDuration),
    };
    addTextLayer(newLayer);
    onSelectLayer(id);
  }

  return (
    <div className="flex flex-col gap-3 px-4 py-3">
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => handleAddLayer()}
          className="flex shrink-0 items-center gap-1 rounded-full bg-accent px-3 py-1.5 text-xs font-bold text-accent-foreground"
        >
          <Plus size={13} /> Add text
        </button>
        {draft.textLayers.map((l) => (
          <button
            key={l.id}
            type="button"
            onClick={() => onSelectLayer(l.id)}
            className={cn(
              "shrink-0 truncate rounded-full px-3 py-1.5 text-xs font-medium",
              l.id === selectedLayerId ? "bg-white text-black" : "bg-white/10 text-white",
            )}
            style={{ maxWidth: 120 }}
          >
            {l.text || "Text"}
          </button>
        ))}
      </div>

      {!layer && (
        <div>
          <p className="mb-2 text-xs font-semibold text-white/70">Quick stickers</p>
          <div className="flex gap-2">
            {STICKERS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => handleAddLayer(emoji)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-lg"
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>
      )}

      {layer && (
        <div className="flex flex-col gap-3">
          <textarea
            value={layer.text}
            onChange={(e) => updateTextLayer(layer.id, { text: e.target.value })}
            rows={2}
            className="w-full resize-none rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-sm text-white placeholder:text-white/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          />

          <div className="flex items-center gap-2">
            {FONTS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => updateTextLayer(layer.id, { fontFamily: f.id })}
                aria-pressed={layer.fontFamily === f.id}
                className={cn(
                  "rounded-full px-3 py-1.5 text-xs",
                  f.className,
                  layer.fontFamily === f.id ? "bg-accent text-accent-foreground" : "bg-white/10 text-white",
                )}
              >
                {f.label}
              </button>
            ))}
          </div>

          <label className="flex flex-col gap-1">
            <span className="text-xs text-white/70">Size — {layer.fontSize}px</span>
            <input
              type="range"
              min={14}
              max={64}
              value={layer.fontSize}
              onChange={(e) => updateTextLayer(layer.id, { fontSize: Number(e.target.value) })}
              aria-label="Text size"
              className="h-1.5 w-full accent-accent"
            />
          </label>

          <div className="flex items-center gap-4">
            <div className="flex items-center gap-1 rounded-full bg-white/10 p-1">
              {([
                { id: "left" as TextAlign, icon: AlignLeft },
                { id: "center" as TextAlign, icon: AlignCenter },
                { id: "right" as TextAlign, icon: AlignRight },
              ]).map(({ id, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => updateTextLayer(layer.id, { align: id })}
                  aria-pressed={layer.align === id}
                  className={cn("rounded-full p-1.5", layer.align === id ? "bg-white text-black" : "text-white/70")}
                >
                  <Icon size={14} />
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 rounded-full bg-white/10 p-1 text-xs">
              {(["none", "solid", "translucent"] as TextBackground[]).map((bg) => (
                <button
                  key={bg}
                  type="button"
                  onClick={() => updateTextLayer(layer.id, { background: bg })}
                  aria-pressed={layer.background === bg}
                  className={cn(
                    "rounded-full px-2.5 py-1 capitalize",
                    layer.background === bg ? "bg-white text-black" : "text-white/70",
                  )}
                >
                  {bg}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {COLORS.map((color) => (
              <button
                key={color}
                type="button"
                onClick={() => updateTextLayer(layer.id, { color })}
                aria-label={`Text color ${color}`}
                aria-pressed={layer.color === color}
                className={cn("h-7 w-7 rounded-full border-2", layer.color === color ? "border-accent" : "border-white/20")}
                style={{ backgroundColor: color }}
              />
            ))}
          </div>

          {draft.format !== "text" && (
            <>
              <label className="flex flex-col gap-1">
                <span className="text-xs text-white/70">Appears at — {layer.startSec.toFixed(1)}s</span>
                <input
                  type="range"
                  min={0}
                  max={sequenceDuration}
                  step={0.1}
                  value={layer.startSec}
                  onChange={(e) => updateTextLayer(layer.id, { startSec: Number(e.target.value) })}
                  aria-label="Text appears at"
                  className="h-1.5 w-full accent-accent"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs text-white/70">Duration — {layer.durationSec.toFixed(1)}s</span>
                <input
                  type="range"
                  min={0.5}
                  max={sequenceDuration}
                  step={0.1}
                  value={layer.durationSec}
                  onChange={(e) => updateTextLayer(layer.id, { durationSec: Number(e.target.value) })}
                  aria-label="Text duration"
                  className="h-1.5 w-full accent-accent"
                />
              </label>
            </>
          )}

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => duplicateTextLayer(layer.id)}
              className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-medium text-white"
            >
              <Copy size={13} /> Duplicate
            </button>
            <button
              type="button"
              onClick={() => {
                deleteTextLayer(layer.id);
                onSelectLayer(null);
              }}
              className="flex items-center gap-1.5 rounded-full bg-danger/15 px-3 py-1.5 text-xs font-medium text-danger"
            >
              <Trash2 size={13} /> Delete
            </button>
          </div>
        </div>
      )}

      {draft.format === "text" && (
        <div>
          <p className="mb-2 text-xs font-semibold text-white/70">Background</p>
          <div className="flex gap-2">
            {BACKGROUND_SWATCHES.map((gradient) => (
              <button
                key={gradient}
                type="button"
                onClick={() => setBackground(gradient)}
                aria-label={`Background ${gradient}`}
                aria-pressed={draft.backgroundGradient === gradient}
                className={cn(
                  "h-9 w-9 rounded-full bg-gradient-to-br",
                  gradient,
                  draft.backgroundGradient === gradient ? "ring-2 ring-white" : "ring-1 ring-white/20",
                )}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
