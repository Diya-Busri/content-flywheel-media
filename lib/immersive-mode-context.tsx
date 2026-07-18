"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

interface ImmersiveModeContextValue {
  immersive: boolean;
  setImmersive: (value: boolean) => void;
}

const ImmersiveModeContext = createContext<ImmersiveModeContextValue | null>(null);

export function ImmersiveModeProvider({ children }: { children: ReactNode }) {
  const [immersive, setImmersive] = useState(false);
  const value = useMemo(() => ({ immersive, setImmersive }), [immersive]);
  return <ImmersiveModeContext.Provider value={value}>{children}</ImmersiveModeContext.Provider>;
}

export function useImmersiveMode() {
  const ctx = useContext(ImmersiveModeContext);
  if (!ctx) throw new Error("useImmersiveMode must be used within ImmersiveModeProvider");
  return ctx;
}
