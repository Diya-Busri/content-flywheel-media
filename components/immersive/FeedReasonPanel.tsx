"use client";

import { useEffect } from "react";
import Link from "next/link";
import { X, SlidersHorizontal } from "lucide-react";

interface FeedReasonPanelProps {
  open: boolean;
  onClose: () => void;
  reasons: string[];
}

export function FeedReasonPanel({ open, onClose, reasons }: FeedReasonPanelProps) {
  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center md:items-center">
      <button aria-label="Close" className="absolute inset-0 bg-black/70" onClick={onClose} />
      <div className="relative w-full animate-fade-up rounded-t-lg border-t border-border bg-bg-elevated p-5 md:w-full md:max-w-sm md:rounded-lg md:border">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold">Why this post?</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1 text-fg-subtle hover:text-fg">
            <X size={18} />
          </button>
        </div>
        <ul className="mb-4 flex flex-col gap-2">
          {reasons.map((reason) => (
            <li key={reason} className="flex items-center gap-2 text-sm text-fg">
              <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-accent" />
              {reason}
            </li>
          ))}
        </ul>
        <p className="mb-4 text-xs leading-relaxed text-fg-subtle">
          These signals come from your Feed Studio preferences — you decide how much each one matters.
        </p>
        <Link
          href="/feed-studio"
          className="inline-flex items-center gap-2 text-sm font-semibold text-accent hover:underline"
        >
          <SlidersHorizontal size={15} /> Adjust in Feed Studio
        </Link>
      </div>
    </div>
  );
}
