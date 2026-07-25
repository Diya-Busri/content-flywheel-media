"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Compass, PlusSquare, Bell, User, Mail, SlidersHorizontal, Hourglass } from "lucide-react";
import { cn } from "@/lib/utils";
import { useImmersiveMode } from "@/lib/immersive-mode-context";
import { Logo } from "./Logo";

const items = [
  { href: "/feed", label: "Home", icon: Home },
  { href: "/discover", label: "Discover", icon: Compass },
  { href: "/create", label: "Create", icon: PlusSquare },
  { href: "/messages", label: "Messages", icon: Mail },
  { href: "/notifications", label: "Notifications", icon: Bell },
  { href: "/pending-results", label: "Pending Results", icon: Hourglass },
  { href: "/feed-studio", label: "Feed Studio", icon: SlidersHorizontal },
  { href: "/profile/maya.codes", label: "Profile", icon: User },
];

export function SideNav() {
  const pathname = usePathname();
  const { immersive } = useImmersiveMode();

  return (
    <nav
      aria-label="Primary"
      className={cn(
        "hidden md:flex md:flex-col md:shrink-0 md:h-dvh md:sticky md:top-0 border-r border-border py-6 transition-[width,opacity] duration-300",
        immersive ? "md:w-20 px-2 opacity-75 hover:opacity-100" : "md:w-64 px-4 opacity-100",
      )}
    >
      <Link href="/" className={cn("mb-8", immersive ? "px-1 flex justify-center" : "px-2")}>
        <Logo iconOnly={immersive} />
      </Link>
      <ul className="flex flex-col gap-1">
        {items.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || (href !== "/feed" && pathname.startsWith(href) && href !== "/");
          const isStudio = href === "/feed-studio";
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                aria-label={immersive ? label : undefined}
                title={immersive ? label : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-full text-sm font-medium transition-colors duration-150",
                  immersive ? "justify-center px-0 py-3" : "px-4 py-3",
                  active
                    ? "bg-surface-2 text-fg"
                    : "text-fg-muted hover:bg-surface hover:text-fg",
                  isStudio && !active && "text-accent",
                )}
              >
                <Icon size={20} strokeWidth={active ? 2.5 : 2} />
                {!immersive && label}
              </Link>
            </li>
          );
        })}
      </ul>
      {!immersive && (
        <div className="mt-auto px-2 pt-6 text-xs text-fg-subtle leading-relaxed">
          Zolop prototype
          <br />
          <span style={{ backgroundImage: "var(--gradient-brand)", backgroundClip: "text", WebkitBackgroundClip: "text", color: "transparent" }}>
            Discover
          </span>{" "}
          what&apos;s next.
        </div>
      )}
    </nav>
  );
}
