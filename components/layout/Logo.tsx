import { cn } from "@/lib/utils";

export function Logo({ className, iconOnly }: { className?: string; iconOnly?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-extrabold text-lg tracking-tight text-fg", className)}>
      <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground text-sm">
        F
      </span>
      {!iconOnly && "Feed Forward"}
    </span>
  );
}
