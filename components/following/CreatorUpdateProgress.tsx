import { cn } from "@/lib/utils";

export function CreatorUpdateProgress({
  index,
  total,
  className,
}: {
  index: number;
  total: number;
  className?: string;
}) {
  if (total <= 1) return null;

  return (
    <div className={cn("flex items-center gap-2", className)}>
      <div className="flex gap-1">
        {Array.from({ length: total }).map((_, i) => (
          <span
            key={i}
            aria-hidden
            className={cn(
              "h-1 rounded-full transition-all duration-200",
              i === index ? "w-5 bg-accent" : "w-1 bg-border-strong",
            )}
          />
        ))}
      </div>
      <span className="text-[11px] font-medium text-fg-subtle">
        {index + 1} of {total}
      </span>
    </div>
  );
}
