import { Zap, Rows3, Star, PlayCircle } from "lucide-react";
import { cn } from "@/lib/utils";

export type FollowingMode = "quick" | "everything" | "close-friends" | "continue";

interface FollowingModeSwitcherProps {
  value: FollowingMode;
  onChange: (mode: FollowingMode) => void;
  hasContinuePoint: boolean;
}

const options: { value: FollowingMode; label: string; icon: typeof Zap }[] = [
  { value: "quick", label: "Quick Catch Up", icon: Zap },
  { value: "everything", label: "Everything", icon: Rows3 },
  { value: "close-friends", label: "Close Friends", icon: Star },
  { value: "continue", label: "Continue", icon: PlayCircle },
];

export function FollowingModeSwitcher({ value, onChange, hasContinuePoint }: FollowingModeSwitcherProps) {
  return (
    <div
      role="radiogroup"
      aria-label="Following feed mode"
      className="flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 md:mx-0 md:px-0"
    >
      {options.map((opt) => {
        if (opt.value === "continue" && !hasContinuePoint) return null;
        const Icon = opt.icon;
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(opt.value)}
            className={cn(
              "flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors duration-150 whitespace-nowrap",
              active
                ? "bg-accent text-accent-foreground border-accent"
                : "bg-surface text-fg-muted border-border hover:border-border-strong hover:text-fg",
            )}
          >
            <Icon size={13} />
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
