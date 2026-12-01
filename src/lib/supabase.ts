import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { CmsConfig, EmergencyAlert, FaithFoodState, HajjiReview, StaffMember, WeeklyMenu } from '@/types/faithfood';

const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
const supabaseAnonKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();

let cachedBrowserClient: SupabaseClient | null = null;
let cachedServerClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!supabaseUrl.startsWith('http') || supabaseAnonKey.length <= 10) {
    return null;
  }
  const isBrowser = typeof window !== 'undefined';
  if (isBrowser && cachedBrowserClient) return cachedBrowserClient;
  if (!isBrowser && cachedServerClient) return cachedServerClient;

  try {
    const client = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: isBrowser,
        autoRefreshToken: isBrowser,
        detectSessionInUrl: isBrowser,
      },
      ...(isBrowser
        ? {
            realtime: {
              params: { eventsPerSecond: 10 },
            },
          }
        : {}),
    });
    if (isBrowser) {
      cachedBrowserClient = client;
    } else {
      cachedServerClient = client;
    }
    return client;
  } catch (err) {
    console.error('[getSupabaseClient] Failed to initialize Supabase client:', err);
    return null;
  }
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
      is_active: member.isOnlineDuty ?? member.active,
      assignment: member.assignment,
      assigned_building: member.assignedBuilding ?? null,
      status: member.status,
      lat: member.lat,
      lng: member.lng,
      map_x: member.mapX,
      map_y: member.mapY,
      battery_pct: member.batteryPct,
      battery_level: member.batteryPct,
      accuracy_meters: member.accuracyMeters ?? null,
      last_seen: member.lastSeen,
      updated_at: new Date().toISOString(),
    });
  } catch {
    // ignore network errors
  }
}

export function mapSupabaseAlertRow(row: Record<string, unknown>): EmergencyAlert {
  return {
    id: String(row.id),
    buildingNo: Number(row.building_no ?? row.requester_building ?? 1),
    requesterStaffId: (row.requester_staff_id as string | null) ?? undefined,
    requesterName: (row.requester_name as string | null) ?? undefined,
    requesterPhone: (row.requester_phone as string | null) ?? undefined,
    requesterBuilding: (row.requester_building as number | null) ?? (row.building_no as number | null) ?? undefined,
    requesterLat: (row.requester_lat as number | null) ?? undefined,
    requesterLng: (row.requester_lng as number | null) ?? undefined,
    dayOfWeek: ((row.day_name ?? row.day_of_week) as EmergencyAlert['dayOfWeek']) ?? undefined,
    mealType: (row.meal_type as EmergencyAlert['mealType']) || 'Lunch',
    itemName: String(row.item_name || ''),
    shortageQty: Number(row.shortage_qty ?? row.total_quantity ?? 0),
    totalQuantity: Number(row.total_quantity ?? row.shortage_qty ?? 0),
    unit: String(row.unit || 'pcs'),
    platesCount: (row.plates_count as number | null) ?? undefined,
    items: Array.isArray(row.items) ? (row.items as EmergencyAlert['items']) : undefined,
    remainingQty: Number(row.remaining_qty ?? 0),
    claimedQuantity: Number(row.claimed_quantity ?? row.claimed_qty ?? 0),
    claims: Array.isArray(row.claims) ? (row.claims as EmergencyAlert['claims']) : [],
    voiceNoteData: (row.voice_note_data as string | null) ?? undefined,
    urgency: (row.urgency as EmergencyAlert['urgency']) || 'Critical',
    status: (row.status as EmergencyAlert['status']) || 'UNCLAIMED',
    triggeredBy: String(row.triggered_by || row.requester_name || 'Supervisor'),
    triggeredAt: String(row.triggered_at || row.created_at || new Date().toISOString()),
    claimedByBuilding: (row.claimed_by_building as number | null) ?? undefined,
    claimedByStaff: (row.claimed_by_staff as string | null) ?? undefined,
    claimedByPhone: (row.claimed_by_phone as string | null) ?? undefined,
    claimedByRole: (row.claimed_by_role as string | null) ?? undefined,
    claimedQty: (row.claimed_qty as number | null) ?? undefined,
    etaMinutes: (row.eta_minutes as number | null) ?? undefined,
    claimedAt: (row.claimed_at as string | null) ?? undefined,
    deliveredAt: (row.delivered_at as string | null) ?? undefined,
    assignedStaffId: (row.assigned_staff_id as string | null) ?? undefined,
    assignedStaffName: (row.assigned_staff_name as string | null) ?? undefined,
  };
}

export async function fetchEmergencyAlertsSupabase(): Promise<EmergencyAlert[] | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  try {
    const { data, error } = await client
      .from('emergency_alerts')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) {
      console.error('[fetchEmergencyAlertsSupabase]', error.message);
      return null;
    }
    if (!Array.isArray(data)) return [];
    return data
      .filter((row) => row.id !== 'ALT-1001')
      .map((row) => mapSupabaseAlertRow(row as Record<string, unknown>));
  } catch (err) {
    console.error('[fetchEmergencyAlertsSupabase]', err);
    return null;
  }
}

export async function upsertEmergencyAlertSupabase(alert: EmergencyAlert): Promise<{ ok: boolean; error?: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: true };
  try {
    const payload: Record<string, unknown> = {
      id: alert.id,
      building_no: alert.buildingNo,
      requester_staff_id: alert.requesterStaffId ?? null,
      requester_name: alert.requesterName ?? alert.triggeredBy ?? null,
      requester_phone: alert.requesterPhone ?? null,
      requester_building: alert.requesterBuilding ?? alert.buildingNo,
      requester_lat: alert.requesterLat ?? null,
      requester_lng: alert.requesterLng ?? null,
      day_of_week: alert.dayOfWeek ?? null,
      day_name: alert.dayOfWeek ?? null,
      meal_type: alert.mealType,
      item_name: alert.itemName,
      shortage_qty: alert.shortageQty,
      total_quantity: alert.totalQuantity ?? alert.shortageQty,
      unit: alert.unit,
      plates_count: alert.platesCount ?? null,
      items: alert.items ?? null,
      remaining_qty: alert.remainingQty,
      claimed_quantity: alert.claimedQuantity ?? alert.claimedQty ?? 0,
      claims: alert.claims ?? [],
      voice_note_data: alert.voiceNoteData ?? null,
      urgency: alert.urgency,
      status: alert.status,
      triggered_by: alert.triggeredBy,
      triggered_at: alert.triggeredAt,
      created_at: alert.triggeredAt,
      claimed_by_building: alert.claimedByBuilding ?? null,
      claimed_by_staff: alert.claimedByStaff ?? null,
      claimed_by_phone: alert.claimedByPhone ?? null,
      claimed_by_role: alert.claimedByRole ?? null,
      claimed_qty: alert.claimedQty ?? null,
      eta_minutes: alert.etaMinutes ?? null,
      claimed_at: alert.claimedAt ?? null,
      delivered_at: alert.deliveredAt ?? null,
      assigned_staff_id: alert.assignedStaffId ?? null,
      assigned_staff_name: alert.assignedStaffName ?? null,
    };

    const { error } = await client.from('emergency_alerts').upsert(payload, { onConflict: 'id' });
    if (error) {
      const formatted = `${error.code ? `${error.code}: ` : ''}${error.message}`;
      console.error('[upsertEmergencyAlertSupabase]', formatted);
      return { ok: false, error: formatted };
    }
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Supabase upsert failed';
    console.error('[upsertEmergencyAlertSupabase]', msg);
    return { ok: false, error: msg };
  }
}

export async function upsertHajjiReviewsSupabase(reviews: HajjiReview[]): Promise<void> {
  const client = getSupabaseClient();
  if (!client || reviews.length === 0) return;
  try {
    await client.from('hajji_reviews').upsert(
      reviews.map((r) => ({
        id: r.id,
        cover_id: r.coverId,
        building_no: r.buildingNo,
        person_name: r.personName,
        person_index: r.personIndex,
        total_persons_in_cover: r.totalPersonsInCover,
        grade: r.grade,
        description: r.description,
        language: r.language,
        supervisor_code: r.supervisorCode ?? null,
        meal_type: r.mealType,
        pinned: Boolean(r.pinned),
        hidden: Boolean(r.hidden),
        created_at: r.createdAt,
      })),
      { onConflict: 'id' }
    );
  } catch {
    // ignore network errors
  }
}
