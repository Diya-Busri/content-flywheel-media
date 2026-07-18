import { cn } from "@/lib/utils";

export type FeedMode = "following" | "discover";

interface FeedModeSwitcherProps {
  value: FeedMode;
  onChange: (value: FeedMode) => void;
  overlay?: boolean;
}

const options: { value: FeedMode; label: string }[] = [
  { value: "following", label: "Following" },
  { value: "discover", label: "Discover" },
];

export function FeedModeSwitcher({ value, onChange, overlay }: FeedModeSwitcherProps) {
  return (
    <div
      role="radiogroup"
      aria-label="Feed mode"
      className={cn(
        "inline-flex rounded-full p-1 gap-1",
        overlay ? "bg-black/40 backdrop-blur border border-white/15" : "border border-border bg-surface",
      )}
    >
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          role="radio"
          aria-checked={value === opt.value}
          onClick={() => onChange(opt.value)}
          className={cn(
            "rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors duration-150",
            value === opt.value
              ? "bg-accent text-accent-foreground"
              : overlay
                ? "text-white/85 hover:text-white"
                : "text-fg-muted hover:text-fg",
          )}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}
