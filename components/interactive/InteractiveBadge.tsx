import { Vote, TrendingUp, PenLine } from "lucide-react";
import { cn } from "@/lib/utils";
import type { InteractiveFormat } from "@/lib/types";

const formatMeta: Record<InteractiveFormat, { label: string; icon: typeof Vote }> = {
  choose: { label: "Choose", icon: Vote },
  predict: { label: "Predict", icon: TrendingUp },
  continue: { label: "Continue", icon: PenLine },
};

export function InteractiveBadge({ format, className }: { format: InteractiveFormat; className?: string }) {
  const { label, icon: Icon } = formatMeta[format];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-accent/15 px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-accent backdrop-blur",
        className,
      )}
    >
      <Icon size={12} />
      {label} · Interactive
    </span>
  );
}
