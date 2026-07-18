"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Compass, PlusSquare, Bell, User } from "lucide-react";
import { cn } from "@/lib/utils";
import { useImmersiveMode } from "@/lib/immersive-mode-context";

const items = [
  { href: "/feed", label: "Home", icon: Home },
  { href: "/discover", label: "Discover", icon: Compass },
  { href: "/create", label: "Create", icon: PlusSquare },
  { href: "/notifications", label: "Alerts", icon: Bell },
  { href: "/profile/maya.codes", label: "Profile", icon: User },
];

export function BottomNav() {
  const pathname = usePathname();
  const { immersive } = useImmersiveMode();

  return (
    <nav
      aria-label="Primary"
      className={cn(
        "fixed bottom-0 left-0 right-0 z-40 md:hidden transition-colors duration-300",
        immersive
          ? "border-t-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent"
          : "border-t border-border bg-bg-elevated/95 backdrop-blur supports-[backdrop-filter]:bg-bg-elevated/80",
      )}
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <ul className="flex items-stretch justify-between px-2">
        {items.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || (href !== "/feed" && pathname.startsWith(href));
          const iconColor = active ? "text-accent" : immersive ? "text-white/80" : "text-fg-subtle";
          const labelColor = active ? "text-accent" : immersive ? "text-white/80" : "text-fg-subtle";
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className="flex flex-col items-center justify-center gap-1 py-2.5"
              >
                <Icon size={22} strokeWidth={active ? 2.5 : 2} className={iconColor} />
                <span className={cn("text-[10px] font-medium", labelColor)}>{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
