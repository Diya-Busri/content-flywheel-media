import { Check } from "lucide-react";
import { getEffectiveStatus, optionPercentage, totalVotes } from "@/lib/interactive-engine";
import { cn } from "@/lib/utils";
import type { InteractivePost } from "@/lib/types";

interface ChoicePollProps {
  post: InteractivePost;
  userVote?: string;
  onVote: (optionId: string) => void;
}

export function ChoicePoll({ post, userVote, onVote }: ChoicePollProps) {
  const options = post.chooseOptions ?? [];
  const status = getEffectiveStatus(post);
  const total = totalVotes(options);
  const showResults = status !== "open" || Boolean(userVote);

  return (
    <div className="flex flex-col gap-2">
      {options.map((opt) => {
        const pct = optionPercentage(opt.voteCount, total);
        const isPicked = userVote === opt.id;
        const isChosen = status === "resolved" && post.correctOutcomeId === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            disabled={status !== "open"}
            onClick={() => onVote(opt.id)}
            aria-pressed={isPicked}
            className={cn(
              "relative overflow-hidden rounded-lg border px-3.5 py-2.5 text-left text-sm font-medium transition-colors",
              isPicked ? "border-accent text-white" : "border-white/25 text-white/90",
              status !== "open" ? "cursor-default" : "hover:border-white/50",
            )}
          >
            {showResults && (
              <span
                aria-hidden
                className={cn(
                  "absolute inset-y-0 left-0 transition-all duration-300",
                  isChosen ? "bg-accent/30" : "bg-white/15",
                )}
                style={{ width: `${pct}%` }}
              />
            )}
            <span className="relative flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5">
                {opt.label}
                {isPicked && <Check size={14} className="text-accent" />}
                {isChosen && (
                  <span className="rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-bold text-accent-foreground">
                    Chosen
                  </span>
                )}
              </span>
              {showResults && <span className="shrink-0 text-xs text-white/70">{pct}%</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}
