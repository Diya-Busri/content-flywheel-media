"use client";

import { Vote, TrendingUp, PenLine, Plus, Trash2, X } from "lucide-react";
import { useCreation } from "@/lib/creation-context";
import { cn } from "@/lib/utils";
import type { InteractiveDraftFormat, InteractiveDraftStyle } from "@/lib/creation-types";

const FORMATS: { id: NonNullable<InteractiveDraftFormat>; label: string; icon: typeof Vote; hint: string }[] = [
  { id: "choose", label: "Choose", icon: Vote, hint: "Viewers vote between 2–4 options" },
  { id: "predict", label: "Predict", icon: TrendingUp, hint: "Viewers predict an outcome before a deadline" },
  { id: "continue", label: "Continue", icon: PenLine, hint: "Viewers submit and support ideas for what's next" },
];

const DEADLINES = [
  { minutes: 30, label: "30m" },
  { minutes: 60, label: "1h" },
  { minutes: 360, label: "6h" },
  { minutes: 1440, label: "24h" },
];

const STYLES: InteractiveDraftStyle[] = ["light", "dark", "accent"];

export function InteractiveTool() {
  const { draft, setInteractive } = useCreation();
  const { interactive } = draft;

  function patchList(list: "chooseOptions" | "predictionOptions", next: string[]) {
    if (list === "chooseOptions") setInteractive({ chooseOptions: next });
    else setInteractive({ predictionOptions: next });
  }

  function updateOption(list: "chooseOptions" | "predictionOptions", index: number, value: string) {
    const next = [...interactive[list]];
    next[index] = value;
    patchList(list, next);
  }

  function addOption(list: "chooseOptions" | "predictionOptions") {
    if (interactive[list].length >= 4) return;
    patchList(list, [...interactive[list], ""]);
  }

  function removeOption(list: "chooseOptions" | "predictionOptions", index: number) {
    if (interactive[list].length <= 2) return;
    patchList(list, interactive[list].filter((_, i) => i !== index));
  }

  if (!interactive.format) {
    return (
      <div className="flex flex-col gap-2 px-4 py-3">
        <p className="mb-1 text-sm text-white/60">
          Add an interactive mechanic viewers can act on — Feed Forward&apos;s signature format.
        </p>
        {FORMATS.map(({ id, label, icon: Icon, hint }) => (
          <button
            key={id}
            type="button"
            onClick={() => setInteractive({ format: id })}
            className="flex items-center gap-3 rounded-lg border border-white/10 p-3 text-left hover:border-white/25"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-accent/15 text-accent">
              <Icon size={17} />
            </span>
            <span>
              <span className="block text-sm font-semibold text-white">{label}</span>
              <span className="block text-xs text-white/50">{hint}</span>
            </span>
          </button>
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 px-4 py-3">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-sm font-semibold text-accent">
          {interactive.format === "choose" && <Vote size={15} />}
          {interactive.format === "predict" && <TrendingUp size={15} />}
          {interactive.format === "continue" && <PenLine size={15} />}
          {interactive.format[0].toUpperCase() + interactive.format.slice(1)}
        </span>
        <button
          type="button"
          onClick={() => setInteractive({ format: null })}
          className="flex items-center gap-1 text-xs font-medium text-white/50"
        >
          <X size={12} /> Remove
        </button>
      </div>

      <textarea
        value={interactive.prompt}
        onChange={(e) => setInteractive({ prompt: e.target.value })}
        rows={2}
        placeholder={
          interactive.format === "choose"
            ? "What should I do next?"
            : interactive.format === "predict"
              ? "What do you think will happen?"
              : "What should happen next in this story?"
        }
        className="w-full resize-none rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-sm text-white placeholder:text-white/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      />

      {interactive.format === "choose" && (
        <OptionList
          options={interactive.chooseOptions}
          onChange={(i, v) => updateOption("chooseOptions", i, v)}
          onAdd={() => addOption("chooseOptions")}
          onRemove={(i) => removeOption("chooseOptions", i)}
          placeholder="Option"
        />
      )}

      {interactive.format === "predict" && (
        <>
          <OptionList
            options={interactive.predictionOptions}
            onChange={(i, v) => updateOption("predictionOptions", i, v)}
            onAdd={() => addOption("predictionOptions")}
            onRemove={(i) => removeOption("predictionOptions", i)}
            placeholder="Possible outcome"
          />
          <div>
            <p className="mb-1.5 text-xs font-semibold text-white/70">Prediction deadline</p>
            <div className="flex gap-2">
              {DEADLINES.map((d) => (
                <button
                  key={d.minutes}
                  type="button"
                  onClick={() => setInteractive({ deadlineMinutes: d.minutes })}
                  aria-pressed={interactive.deadlineMinutes === d.minutes}
                  className={cn(
                    "rounded-full px-3 py-1.5 text-xs font-semibold",
                    interactive.deadlineMinutes === d.minutes ? "bg-accent text-accent-foreground" : "bg-white/10 text-white",
                  )}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      {interactive.format === "continue" && (
        <p className="text-xs text-white/50">
          Viewers will be able to submit ideas and support each other&apos;s once this posts — no setup needed here
          beyond the prompt.
        </p>
      )}

      <label className="flex flex-col gap-1">
        <span className="text-xs text-white/70">Appears at — {interactive.appearAtSec.toFixed(1)}s</span>
        <input
          type="range"
          min={0}
          max={30}
          step={0.5}
          value={interactive.appearAtSec}
          onChange={(e) => setInteractive({ appearAtSec: Number(e.target.value) })}
          aria-label="Interactive card appears at"
          className="h-1.5 w-full accent-accent"
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-xs text-white/70">Visible for — {interactive.durationSec.toFixed(0)}s</span>
        <input
          type="range"
          min={3}
          max={60}
          value={interactive.durationSec}
          onChange={(e) => setInteractive({ durationSec: Number(e.target.value) })}
          aria-label="Interactive card duration"
          className="h-1.5 w-full accent-accent"
        />
      </label>

      <div>
        <p className="mb-1.5 text-xs font-semibold text-white/70">Style</p>
        <div className="flex gap-2">
          {STYLES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setInteractive({ style: s })}
              aria-pressed={interactive.style === s}
              className={cn(
                "rounded-full px-3 py-1.5 text-xs font-semibold capitalize",
                interactive.style === s ? "bg-accent text-accent-foreground" : "bg-white/10 text-white",
              )}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      <p className="text-xs text-white/40">Drag the card directly on the preview above to position it.</p>
    </div>
  );
}

function OptionList({
  options,
  onChange,
  onAdd,
  onRemove,
  placeholder,
}: {
  options: string[];
  onChange: (index: number, value: string) => void;
  onAdd: () => void;
  onRemove: (index: number) => void;
  placeholder: string;
}) {
  return (
    <div className="flex flex-col gap-2">
      {options.map((opt, i) => (
        <div key={i} className="flex items-center gap-2">
          <input
            value={opt}
            onChange={(e) => onChange(i, e.target.value)}
            placeholder={`${placeholder} ${i + 1}`}
            className="min-w-0 flex-1 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-sm text-white placeholder:text-white/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          />
          {options.length > 2 && (
            <button type="button" onClick={() => onRemove(i)} aria-label="Remove option" className="p-1.5 text-white/40 hover:text-danger">
              <Trash2 size={14} />
            </button>
          )}
        </div>
      ))}
      {options.length < 4 && (
        <button type="button" onClick={onAdd} className="flex items-center gap-1.5 self-start text-xs font-medium text-accent">
          <Plus size={13} /> Add option
        </button>
      )}
    </div>
  );
}
