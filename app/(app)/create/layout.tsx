import type { ReactNode } from "react";
import { CreationProvider } from "@/lib/creation-context";

export default function CreateLayout({ children }: { children: ReactNode }) {
  return <CreationProvider>{children}</CreationProvider>;
}
