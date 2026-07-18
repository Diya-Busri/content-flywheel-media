import { Users, Clock } from "lucide-react";
import { formatCountdown, getEffectiveStatus } from "@/lib/interactive-engine";
import { formatCount } from "@/lib/utils";
import type { InteractivePost } from "@/lib/types";

export function InteractiveMeta({ post }: { post: InteractivePost }) {
  const status = getEffectiveStatus(post);

  return (
    <div className="flex items-center gap-3 text-xs text-white/70">
      <span className="inline-flex items-center gap-1">
        <Users size={12} />
        {formatCount(post.participantCount)} participating
      </span>
      <span className="inline-flex items-center gap-1">
        <Clock size={12} />
        {status === "resolved" ? "Resolved" : formatCountdown(post.closesAt)}
      </span>
    </div>
  );
}
