import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/**
 * False when NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY are
 * missing. No web auth UI exists yet this phase — this client is wired up
 * for future use, not consumed by any page yet.
 */
export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

// realtime-js resolves a WebSocket constructor eagerly in the SupabaseClient
// constructor. Browsers have a global WebSocket; Node (Next.js SSR/build on
// Node <22) does not, and that lookup throws instead of returning
// undefined. Nothing here uses Realtime yet, so a dummy constructor is
// enough to satisfy the eager check server-side without affecting real
// browser behavior, where the actual WebSocket global is used instead.
const webSocketTransport: typeof WebSocket =
  typeof WebSocket !== "undefined" ? WebSocket : (class NoopWebSocket {} as unknown as typeof WebSocket);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl as string, supabaseAnonKey as string, {
      realtime: {
        transport: webSocketTransport,
      },
    })
  : null;
