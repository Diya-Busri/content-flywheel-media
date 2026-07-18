import { Check, X } from "lucide-react";
import { getEffectiveStatus, optionPercentage, totalVotes } from "@/lib/interactive-engine";
import { cn } from "@/lib/utils";
import type { InteractivePost } from "@/lib/types";

interface PredictionPanelProps {
  post: InteractivePost;
  userPrediction?: string;
  onPredict: (outcomeId: string) => void;
  creatorFirstName: string;
}

export function PredictionPanel({ post, userPrediction, onPredict, creatorFirstName }: PredictionPanelProps) {
  const options = post.predictionOptions ?? [];
  const status = getEffectiveStatus(post);
  const total = totalVotes(options);
  const showResults = status !== "open";
  const wasCorrect = status === "resolved" && userPrediction === post.correctOutcomeId;

  return (
    <div className="flex flex-col gap-2">
      {options.map((opt) => {
        const pct = optionPercentage(opt.voteCount, total);
        const isPicked = userPrediction === opt.id;
        const isCorrect = status === "resolved" && post.correctOutcomeId === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            disabled={status !== "open"}
            onClick={() => onPredict(opt.id)}
            aria-pressed={isPicked}
            className={cn(
              "relative overflow-hidden rounded-lg border px-3.5 py-2.5 text-left text-sm font-medium transition-colors",
              isPicked ? "border-accent text-white" : "border-white/25 text-white/90",
              status === "resolved" && isCorrect && "border-accent",
              status !== "open" ? "cursor-default" : "hover:border-white/50",
            )}
          >
            {showResults && (
              <span
                aria-hidden
                className={cn(
                  "absolute inset-y-0 left-0 transition-all duration-300",
                  isCorrect ? "bg-accent/30" : "bg-white/15",
                )}
                style={{ width: `${pct}%` }}
              />
            )}
            <span className="relative flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5">
                {opt.label}
                {isPicked && status !== "resolved" && <Check size={14} className="text-accent" />}
                {status === "resolved" && isCorrect && (
                  <span className="rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-bold text-accent-foreground">
                    What happened
                  </span>
                )}
              </span>
              {showResults && <span className="shrink-0 text-xs text-white/70">{pct}%</span>}
            </span>
          </button>
        );
      })}

      {status === "resolved" && userPrediction && (
        <div
          className={cn(
            "mt-1 flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold",
            wasCorrect ? "bg-accent/20 text-accent" : "bg-white/10 text-white/80",
          )}
        >
          {wasCorrect ? (
            <>
              <Check size={16} /> You called it!
            </>
          ) : (
            <>
              <X size={16} /> Not quite this time.
            </>
          )}
        </div>
      )}
      {status === "closed" && (
        <p className="text-xs italic text-white/60">
          {`Predictions locked — result coming once ${creatorFirstName} posts it.`}
        </p>
      )}
    </div>
  );
}
