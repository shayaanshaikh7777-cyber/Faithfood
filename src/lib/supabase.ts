import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { CmsConfig, FaithFoodState, StaffMember, WeeklyMenu } from '@/types/faithfood';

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

export interface CmsConfigPayload {
  cms: CmsConfig;
  menu: WeeklyMenu;
  updatedAt?: string;
}

export async function fetchCmsConfigRow(): Promise<CmsConfigPayload | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  try {
    const { data, error } = await client
      .from('faith_food_state')
      .select('state')
      .eq('id', 'cms_config')
      .maybeSingle();
    if (error || !data?.state) return null;
    const payload = data.state as Partial<CmsConfigPayload>;
    if (!payload.cms || !payload.menu) return null;
    return payload as CmsConfigPayload;
  } catch {
    return null;
  }
}

export async function upsertCmsConfigRow(
  payload: CmsConfigPayload
): Promise<{ ok: boolean; error?: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: true }; // Offline/local mode when Supabase env vars are not set
  }
  try {
    const { error } = await client.from('faith_food_state').upsert(
      {
        id: 'cms_config',
        state: { ...payload, updatedAt: new Date().toISOString() },
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );
    if (error) {
      return { ok: false, error: error.message };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Supabase upsert failed' };
  }
}

export async function upsertStaffLocationSupabase(member: StaffMember): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  try {
    await client.from('staff_locations').upsert({
      id: member.id,
      name: member.name,
      role: member.role,
      phone: member.phone,
      active: member.isOnlineDuty ?? member.active,
      assignment: member.assignment,
      assigned_building: member.assignedBuilding ?? null,
      status: member.status,
      lat: member.lat,
      lng: member.lng,
      map_x: member.mapX,
      map_y: member.mapY,
      battery_pct: member.batteryPct,
      last_seen: member.lastSeen,
      updated_at: new Date().toISOString(),
    });
  } catch {
    // ignore network errors
  }
}
