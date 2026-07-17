"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Compass, PlusSquare, Bell, User, Mail, SlidersHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";
import { Logo } from "./Logo";

const items = [
  { href: "/feed", label: "Home", icon: Home },
  { href: "/discover", label: "Discover", icon: Compass },
  { href: "/create", label: "Create", icon: PlusSquare },
  { href: "/messages", label: "Messages", icon: Mail },
  { href: "/notifications", label: "Notifications", icon: Bell },
  { href: "/feed-studio", label: "Feed Studio", icon: SlidersHorizontal },
  { href: "/profile/maya.codes", label: "Profile", icon: User },
];

export function SideNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Primary"
      className="hidden md:flex md:flex-col md:w-64 md:shrink-0 md:h-dvh md:sticky md:top-0 border-r border-border px-4 py-6"
    >
      <Link href="/" className="px-2 mb-8">
        <Logo />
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
                className={cn(
                  "flex items-center gap-3 rounded-full px-4 py-3 text-sm font-medium transition-colors duration-150",
                  active
                    ? "bg-surface-2 text-fg"
                    : "text-fg-muted hover:bg-surface hover:text-fg",
                  isStudio && !active && "text-accent",
                )}
              >
                <Icon size={20} strokeWidth={active ? 2.5 : 2} />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="mt-auto px-2 pt-6 text-xs text-fg-subtle leading-relaxed">
        Feed Forward prototype
        <br />
        Social media that works for you.
      </div>
    </nav>
  );
}
