import type { ReactNode } from "react";
import { SideNav } from "@/components/layout/SideNav";
import { BottomNav } from "@/components/layout/BottomNav";
import { MobileTopBar } from "@/components/layout/MobileTopBar";
import { AppMain } from "@/components/layout/AppMain";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh">
      <SideNav />
      <div className="flex-1 min-w-0 flex flex-col">
        <MobileTopBar />
        <AppMain>{children}</AppMain>
      </div>
      <BottomNav />
    </div>
  );
}
