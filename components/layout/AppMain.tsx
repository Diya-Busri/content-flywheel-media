"use client";

import type { ReactNode } from "react";
import { useImmersiveMode } from "@/lib/immersive-mode-context";
import { cn } from "@/lib/utils";

export function AppMain({ children }: { children: ReactNode }) {
  const { immersive } = useImmersiveMode();

  return (
    <main className={cn("flex-1 min-w-0", immersive ? "h-dvh overflow-hidden" : "pb-20 md:pb-0")}>
      {children}
    </main>
  );
}
