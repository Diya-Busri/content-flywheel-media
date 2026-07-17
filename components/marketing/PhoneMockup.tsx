import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function PhoneMockup({
  children,
  className,
  label,
}: {
  children: ReactNode;
  className?: string;
  label?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center gap-3", className)}>
      <div className="relative w-[240px] h-[500px] rounded-[2.25rem] border-[6px] border-surface-2 bg-bg shadow-2xl shadow-black/40 overflow-hidden ring-1 ring-border">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 h-5 w-24 bg-surface-2 rounded-b-xl z-10" />
        <div className="h-full w-full overflow-hidden">{children}</div>
      </div>
      {label && <p className="text-xs font-medium text-fg-subtle">{label}</p>}
    </div>
  );
}
