import { cn } from "@/lib/utils";
import type { User } from "@/lib/types";

const sizeClasses = {
  xs: "h-6 w-6 text-[10px]",
  sm: "h-8 w-8 text-xs",
  md: "h-11 w-11 text-sm",
  lg: "h-16 w-16 text-lg",
  xl: "h-24 w-24 text-2xl",
};

interface AvatarProps {
  user: Pick<User, "avatarColor" | "avatarInitial" | "displayName">;
  size?: keyof typeof sizeClasses;
  className?: string;
  ring?: boolean;
}

export function Avatar({ user, size = "md", className, ring = false }: AvatarProps) {
  return (
    <div
      role="img"
      aria-label={user.displayName}
      className={cn(
        "shrink-0 rounded-full bg-gradient-to-br flex items-center justify-center font-bold text-black/70",
        user.avatarColor,
        sizeClasses[size],
        ring && "ring-2 ring-accent ring-offset-2 ring-offset-bg",
        className,
      )}
    >
      {user.avatarInitial}
    </div>
  );
}
