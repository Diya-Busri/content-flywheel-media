"use client";

import Link from "next/link";
import { useState } from "react";
import { SlidersHorizontal, Menu, X, Mail, Hourglass } from "lucide-react";
import { useImmersiveMode } from "@/lib/immersive-mode-context";
import { Logo } from "./Logo";

export function MobileTopBar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { immersive } = useImmersiveMode();

  if (immersive) return null;

  return (
    <header className="sticky top-0 z-40 flex items-center justify-between border-b border-border bg-bg/95 backdrop-blur px-4 py-3 md:hidden">
      <Logo className="text-base" />
      <div className="flex items-center gap-1">
        <Link
          href="/feed-studio"
          aria-label="Open Feed Studio"
          className="flex items-center justify-center h-10 w-10 rounded-full text-accent hover:bg-surface-2"
        >
          <SlidersHorizontal size={20} />
        </Link>
        <Link
          href="/messages"
          aria-label="Messages"
          className="flex items-center justify-center h-10 w-10 rounded-full text-fg hover:bg-surface-2"
        >
          <Mail size={20} />
        </Link>
        <button
          type="button"
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((v) => !v)}
          className="flex items-center justify-center h-10 w-10 rounded-full text-fg hover:bg-surface-2"
        >
          {menuOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>
      {menuOpen && (
        <div className="absolute top-full right-4 mt-2 w-56 rounded-md border border-border bg-surface shadow-xl p-2 flex flex-col animate-fade-up">
          <Link
            href="/profile/maya.codes"
            className="rounded-sm px-3 py-2.5 text-sm text-fg hover:bg-surface-2"
            onClick={() => setMenuOpen(false)}
          >
            Your profile
          </Link>
          <Link
            href="/feed-studio"
            className="rounded-sm px-3 py-2.5 text-sm text-accent hover:bg-surface-2"
            onClick={() => setMenuOpen(false)}
          >
            Feed Studio
          </Link>
          <Link
            href="/pending-results"
            className="flex items-center gap-2 rounded-sm px-3 py-2.5 text-sm text-fg hover:bg-surface-2"
            onClick={() => setMenuOpen(false)}
          >
            <Hourglass size={15} /> Pending results
          </Link>
          <Link
            href="/onboarding"
            className="rounded-sm px-3 py-2.5 text-sm text-fg-muted hover:bg-surface-2"
            onClick={() => setMenuOpen(false)}
          >
            Restart onboarding
          </Link>
          <Link
            href="/"
            className="rounded-sm px-3 py-2.5 text-sm text-fg-muted hover:bg-surface-2"
            onClick={() => setMenuOpen(false)}
          >
            Back to landing page
          </Link>
        </div>
      )}
    </header>
  );
}
