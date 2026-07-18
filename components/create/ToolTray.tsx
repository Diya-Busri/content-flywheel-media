import { X } from "lucide-react";
import type { ReactNode } from "react";

export function ToolTray({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="animate-fade-up border-t border-white/10 bg-bg-elevated">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-white/60">{title}</span>
        <button type="button" onClick={onClose} aria-label="Close tool" className="p-1 text-white/60 hover:text-white">
          <X size={16} />
        </button>
      </div>
      <div className="max-h-[42vh] overflow-y-auto no-scrollbar">{children}</div>
    </div>
  );
}
