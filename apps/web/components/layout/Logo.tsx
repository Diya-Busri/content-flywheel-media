"use client";

import { useId } from "react";

import { cn } from "@/lib/utils";

/**
 * The gradient "Z" mark is the standalone brand mark (used alone for
 * compact contexts via `iconOnly`); paired with the "olop" wordmark it
 * reads as the full "Zolop" lockup. The gradient is theme-independent — the
 * fixed brand identity, not something that adapts to light/dark mode.
 */
export function Logo({ className, iconOnly }: { className?: string; iconOnly?: boolean }) {
  const gradientId = useId();

  return (
    <span className={cn("inline-flex items-center gap-1 font-extrabold tracking-tight text-fg", className)}>
      <svg viewBox="0 0 100 100" className="h-7 w-7 shrink-0" aria-hidden="true">
        <defs>
          <linearGradient id={gradientId} x1="10%" y1="0%" x2="90%" y2="100%">
            <stop offset="0%" stopColor="#7C3AED" />
            <stop offset="50%" stopColor="#3B82F6" />
            <stop offset="100%" stopColor="#22D3EE" />
          </linearGradient>
        </defs>
        <path
          d="M 24 26 L 78 20 L 24 80 L 80 74"
          fill="none"
          stroke={`url(#${gradientId})`}
          strokeWidth="16"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {!iconOnly && <span className="text-lg">olop</span>}
    </span>
  );
}
