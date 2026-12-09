import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { useAuth } from '@clerk/expo';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_KEY;

type ClerkTokenGetter = () => Promise<string | null>;

// Keep one client for the entire app. Creating a client inside each hook instance
// creates multiple Realtime sockets and can make navigation/data loading heavier.
let currentGetToken: ClerkTokenGetter | null = null;
let sharedClient: SupabaseClient | null = null;

function getOrCreateClient(): SupabaseClient {
  if (!supabaseUrl || !supabaseKey) {
    throw new Error('Missing EXPO_PUBLIC_SUPABASE_URL or EXPO_PUBLIC_SUPABASE_KEY.');
  }

  if (!sharedClient) {
    sharedClient = createClient(supabaseUrl, supabaseKey, {
      accessToken: async () => (await currentGetToken?.()) ?? null,
    });
  }

  return sharedClient;
}

export const useSupabase = () => {
  const { getToken } = useAuth();

  // The callback always reads the latest Clerk function, including after auth changes.
  currentGetToken = getToken;
  return getOrCreateClient();
};

/**
 * Access the same Clerk-authenticated client from Expo background tasks.
 * The regular React hook remains the source of the live Clerk token callback.
 */
export function getSharedSupabaseClient(): SupabaseClient {
  return getOrCreateClient();
}
