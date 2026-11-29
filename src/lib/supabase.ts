import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { FaithFoodState } from '@/types/faithfood';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

let cachedClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!supabaseUrl || !supabaseAnonKey) return null;
  if (!cachedClient) {
    cachedClient = createClient(supabaseUrl, supabaseAnonKey, {
      realtime: {
        params: { eventsPerSecond: 10 },
      },
    });
  }
  return cachedClient;
}

export async function fetchSupabaseState(): Promise<FaithFoodState | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  try {
    const { data, error } = await client
      .from('faith_food_state')
      .select('state')
      .eq('id', 'global')
      .maybeSingle();
    if (error || !data?.state) return null;
    return data.state as FaithFoodState;
  } catch {
    return null;
  }
}

export async function pushSupabaseState(state: FaithFoodState): Promise<boolean> {
  const client = getSupabaseClient();
  if (!client) return false;
  try {
    const { error } = await client
      .from('faith_food_state')
      .upsert({ id: 'global', state, updated_at: new Date().toISOString() });
    return !error;
  } catch {
    return false;
  }
}
