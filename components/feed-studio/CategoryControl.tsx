import { cn } from "@/lib/utils";

const levels = [
  { label: "Less", value: 20 },
  { label: "Normal", value: 50 },
  { label: "More", value: 85 },
];

function nearestLevel(value: number) {
  return levels.reduce((closest, level) =>
    Math.abs(level.value - value) < Math.abs(closest.value - value) ? level : closest,
  );
}

export function CategoryControl({
  label,
  emoji,
  value,
  onChange,
}: {
  label: string;
  emoji: string;
  value: number;
  onChange: (value: number) => void;
}) {
  const active = nearestLevel(value);

  return (
    <div className="rounded-md border border-border bg-surface p-3">
      <div className="flex items-center gap-2 mb-2.5">
        <span aria-hidden className="text-base">
          {emoji}
        </span>
        <span className="text-sm font-medium text-fg truncate">{label}</span>
      </div>
      <div className="flex rounded-full border border-border bg-bg p-0.5 gap-0.5" role="radiogroup" aria-label={`${label} amount`}>
        {levels.map((level) => (
          <button
            key={level.label}
            type="button"
            role="radio"
            aria-checked={active.label === level.label}
            onClick={() => onChange(level.value)}
            className={cn(
              "flex-1 rounded-full py-1.5 text-[11px] font-semibold transition-colors duration-150",
              active.label === level.label
                ? "bg-accent text-accent-foreground"
                : "text-fg-subtle hover:text-fg",
            )}
          >
            {level.label}
          </button>
        ))}
      </div>
    </div>
  );
}
