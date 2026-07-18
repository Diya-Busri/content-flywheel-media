"use client";

import { cn } from "@/lib/utils";

interface SliderProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  label: string;
  leftLabel?: string;
  rightLabel?: string;
  hint?: string;
  id?: string;
}

export function Slider({
  value,
  onChange,
  min = 0,
  max = 100,
  step = 1,
  label,
  leftLabel,
  rightLabel,
  hint,
  id,
}: SliderProps) {
  const inputId = id ?? `slider-${label.replace(/\s+/g, "-").toLowerCase()}`;
  const percent = ((value - min) / (max - min)) * 100;

  return (
    <div className="w-full">
      <div className="flex items-baseline justify-between mb-1.5">
        <label htmlFor={inputId} className="text-sm font-semibold text-fg">
          {label}
        </label>
        <span className="text-xs font-mono text-fg-subtle">{value}</span>
      </div>
      {hint && <p className="text-xs text-fg-muted mb-3 leading-relaxed">{hint}</p>}
      <input
        id={inputId}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={label}
        className={cn(
          "w-full h-2 rounded-full appearance-none cursor-pointer bg-surface-2",
          "[&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:w-5",
          "[&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-accent [&::-webkit-slider-thumb]:cursor-pointer",
          "[&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-bg [&::-webkit-slider-thumb]:shadow-[0_0_0_1px_var(--color-accent)]",
          "[&::-moz-range-thumb]:h-5 [&::-moz-range-thumb]:w-5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-accent [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:cursor-pointer",
        )}
        style={{
          background: `linear-gradient(to right, var(--color-accent) ${percent}%, var(--color-surface-2) ${percent}%)`,
        }}
      />
      {(leftLabel || rightLabel) && (
        <div className="flex justify-between mt-1.5 text-xs text-fg-subtle">
          <span>{leftLabel}</span>
          <span>{rightLabel}</span>
        </div>
      )}
    </div>
  );
}
