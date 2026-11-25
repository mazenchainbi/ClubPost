import { createClient } from '@supabase/supabase-js';
import { useAuth } from '@clerk/expo';
import { useMemo, useRef } from 'react';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_KEY!;

export const useSupabase = () => {
  const { getToken } = useAuth();

  // Keep the latest getToken without recreating the client
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;

  return useMemo(
    () =>
      createClient(supabaseUrl, supabaseKey, {
        accessToken: async () => (await getTokenRef.current()) ?? null,
      }),
    []
  );
};