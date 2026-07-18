import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { AppState } from 'react-native';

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

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl as string, supabaseAnonKey as string, {
      auth: {
        storage: ExpoSecureStoreAdapter,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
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
