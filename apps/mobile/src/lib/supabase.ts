import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { AppState, Platform } from 'react-native';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

/**
 * False when EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY are
 * missing (e.g. no .env set up yet). Screens should check this rather than
 * assuming `supabase` is usable, so a missing configuration fails as a clear
 * message instead of a broken client / opaque network error.
 */
export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

// SecureStore only accepts string values and has a per-item size limit on
// iOS (~2048 bytes). That's comfortable for an email/password session, but
// worth knowing if the session payload ever grows (e.g. many OAuth scopes).
const ExpoSecureStoreAdapter = {
  getItem: (key: string) => SecureStore.getItemAsync(key),
  setItem: (key: string, value: string) => SecureStore.setItemAsync(key, value),
  removeItem: (key: string) => SecureStore.deleteItemAsync(key),
};

// expo-secure-store is native-only (no web implementation). On web, leaving
// `storage` undefined makes supabase-js fall back to its own default
// (window.localStorage), which is correct there.
const authStorage = Platform.OS === 'web' ? undefined : ExpoSecureStoreAdapter;

// realtime-js resolves a WebSocket constructor eagerly in the SupabaseClient
// constructor. Browsers and the RN runtime both have a global WebSocket;
// Node does not (used for `expo start --web`'s SSR/static-render pass on
// Node <22), and that lookup throws instead of returning undefined. Nothing
// here uses Realtime yet, so a dummy constructor is enough to satisfy the
// eager check during SSR without affecting real browser/native behavior,
// where the actual WebSocket global is used instead.
const webSocketTransport: typeof WebSocket =
  typeof WebSocket !== 'undefined' ? WebSocket : (class NoopWebSocket {} as unknown as typeof WebSocket);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl as string, supabaseAnonKey as string, {
      auth: {
        storage: authStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
      realtime: {
        transport: webSocketTransport,
      },
    })
  : null;

// Supabase's token auto-refresh timer must be driven manually in React
// Native — start it while the app is foregrounded, stop it otherwise, or
// refreshes can fire (or silently fail to fire) at the wrong time.
// https://supabase.com/docs/guides/auth/quickstarts/react-native
AppState.addEventListener('change', (state) => {
  if (!supabase) return;
  if (state === 'active') {
    supabase.auth.startAutoRefresh();
  } else {
    supabase.auth.stopAutoRefresh();
  }
});
