import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getServerEnv } from "../env";

const globalForSupabase = globalThis as unknown as {
  __coreforgeSupabaseClient?: SupabaseClient | null;
};

export function getSupabaseClient(): SupabaseClient | null {
  if (globalForSupabase.__coreforgeSupabaseClient !== undefined) {
    return globalForSupabase.__coreforgeSupabaseClient;
  }

  const { supabase } = getServerEnv();
  if (supabase.url && supabase.serviceRoleKey) {
    globalForSupabase.__coreforgeSupabaseClient = createClient(
      supabase.url,
      supabase.serviceRoleKey,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    );
  } else {
    globalForSupabase.__coreforgeSupabaseClient = null;
  }

  return globalForSupabase.__coreforgeSupabaseClient;
}

export function getPersistenceBackendName(): "supabase-postgres" | "ephemeral-memory" {
  return getSupabaseClient() ? "supabase-postgres" : "ephemeral-memory";
}
