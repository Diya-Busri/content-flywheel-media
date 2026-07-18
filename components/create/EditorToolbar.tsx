import {
  Scissors,
  SplitSquareHorizontal,
  ArrowUpDown,
  Gauge,
  Crop,
  Type,
  Captions,
  Wand2,
  SlidersHorizontal,
  Music,
  PenLine,
  ImageIcon,
  Vote,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { EditorTool } from "@/lib/creation-types";

const TOOLS: { id: NonNullable<EditorTool>; label: string; icon: typeof Scissors }[] = [
  { id: "trim", label: "Trim", icon: Scissors },
  { id: "split", label: "Split", icon: SplitSquareHorizontal },
  { id: "reorder", label: "Reorder", icon: ArrowUpDown },
  { id: "speed", label: "Speed", icon: Gauge },
  { id: "crop", label: "Crop", icon: Crop },
  { id: "text", label: "Text", icon: Type },
  { id: "captions", label: "Captions", icon: Captions },
  { id: "filters", label: "Filters", icon: Wand2 },
  { id: "adjust", label: "Adjust", icon: SlidersHorizontal },
  { id: "audio", label: "Audio", icon: Music },
  { id: "draw", label: "Draw", icon: PenLine },
  { id: "cover", label: "Cover", icon: ImageIcon },
  { id: "interactive", label: "Interactive", icon: Vote },
];

export function EditorToolbar({ active, onSelect }: { active: EditorTool; onSelect: (tool: EditorTool) => void }) {
  return (
    <div className="flex gap-1 overflow-x-auto border-t border-white/10 bg-black px-2 py-2 no-scrollbar">
      {TOOLS.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          type="button"
          onClick={() => onSelect(active === id ? null : id)}
          aria-pressed={active === id}
          className={cn(
            "flex shrink-0 flex-col items-center gap-1 rounded-lg px-3 py-1.5",
            active === id ? "text-accent" : "text-white/70",
          )}
        >
          <Icon size={19} />
          <span className="text-[10px] font-medium">{label}</span>
        </button>
      ))}
    </div>
  );
}
