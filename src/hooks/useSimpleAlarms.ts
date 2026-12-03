'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { getSupabaseClient } from '@/lib/supabase';

export interface SimpleClaim {
  staff_id: string;
  staff_name: string;
  staff_phone: string;
  staff_building: number;
  eta_minutes: number;
  accepted_at: string;
}

export interface SimpleEmergencyAlert {
  id: string;
  building_no: number;
  requester_staff_id: string;
  requester_name: string;
  requester_phone: string;
  requester_building: number;
  meal_type: string;
  item_name: string;
  total_quantity: number;
  unit: string;
  claimed_quantity: number;
  claims: SimpleClaim[];
  status: 'OPEN' | 'ACCEPTED' | 'DELIVERED';
  created_at: string;
  delivered_at?: string | null;
}

export interface SimpleAlarmUser {
  staffId?: string;
  phone?: string;
  building?: number | null;
}

function normalizePhoneDigits(phone?: string | null): string {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

function normalizeStatus(raw: unknown): 'OPEN' | 'ACCEPTED' | 'DELIVERED' {
  const s = String(raw || 'OPEN').toUpperCase().trim();
  if (s === 'DELIVERED' || s === 'RESOLVED') return 'DELIVERED';
  if (s === 'ACCEPTED' || s === 'FULLY_CLAIMED' || s === 'PARTIALLY_CLAIMED' || s === 'CLAIMED' || s === 'IN TRANSIT') {
    return 'ACCEPTED';
  }
  return 'OPEN';
}

export function normalizeAlertRow(row: Record<string, unknown>): SimpleEmergencyAlert {
  const rawClaims = Array.isArray(row.claims) ? row.claims : [];
  const claims: SimpleClaim[] = rawClaims.map((c: Record<string, unknown>) => ({
    staff_id: String(c.staff_id || ''),
    staff_name: String(c.staff_name || 'Staff'),
    staff_phone: String(c.staff_phone || ''),
    staff_building: Number(c.staff_building || 1),
    eta_minutes: Number(c.eta_minutes || 5),
    accepted_at: String(c.accepted_at || c.claimed_at || new Date().toISOString()),
  }));

  const qty = Number(row.total_quantity ?? row.shortage_qty ?? 1) || 1;
  const bldg = Number(row.requester_building ?? row.building_no ?? 1) || 1;

  return {
    id: String(row.id),
    building_no: bldg,
    requester_staff_id: String(row.requester_staff_id || ''),
    requester_name: String(row.requester_name || row.triggered_by || 'Supervisor'),
    requester_phone: String(row.requester_phone || ''),
    requester_building: bldg,
    meal_type: String(row.meal_type || 'Lunch'),
    item_name: String(row.item_name || ''),
    total_quantity: qty,
    unit: String(row.unit || 'pcs'),
    claimed_quantity: Number(row.claimed_quantity ?? row.claimed_qty ?? 0),
    claims,
    status: normalizeStatus(row.status),
    created_at: String(row.created_at || row.triggered_at || new Date().toISOString()),
    delivered_at: (row.delivered_at as string | null) ?? null,
  };
}

export function isSender(
  alert: SimpleEmergencyAlert,
  user: SimpleAlarmUser | null | undefined
): boolean {
  if (!user) return false;
  if (
    alert.requester_staff_id &&
    user.staffId &&
    alert.requester_staff_id.trim() === user.staffId.trim()
  ) {
    return true;
  }
  const aPhone = normalizePhoneDigits(alert.requester_phone);
  const uPhone = normalizePhoneDigits(user.phone);
  if (aPhone.length >= 7 && uPhone.length >= 7 && aPhone === uPhone) {
    return true;
  }
  return false;
}

export function shouldRing(
  alert: SimpleEmergencyAlert,
  user: SimpleAlarmUser | null | undefined,
  mutedIds: string[] = [],
  nowMs: number = Date.now()
): boolean {
  if (alert.status !== 'OPEN') return false;
  const ageMs = nowMs - new Date(alert.created_at).getTime();
  if (!Number.isNaN(ageMs) && ageMs > 2 * 60 * 60 * 1000) return false;
  if (isSender(alert, user)) return false;
  if (mutedIds.includes(alert.id)) return false;
  return true;
}

export function loadMutedAlarmIds(): string[] {
  if (typeof sessionStorage === 'undefined') return [];
  try {
    const raw = sessionStorage.getItem('muted_ids');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function saveMutedAlarmId(alertId: string): string[] {
  if (typeof sessionStorage === 'undefined') return [alertId];
  const next = Array.from(new Set([...loadMutedAlarmIds(), alertId]));
  try {
    sessionStorage.setItem('muted_ids', JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function useSimpleAlarms() {
  const [alerts, setAlerts] = useState<SimpleEmergencyAlert[]>([]);
  const [connectionStatus, setConnectionStatus] = useState<'LIVE' | 'CONNECTING' | 'ERROR'>('CONNECTING');
  const [dbError, setDbError] = useState<string | null>(null);
  const channelRef = useRef<RealtimeChannel | null>(null);

  const upsertAlertInState = useCallback((incoming: SimpleEmergencyAlert) => {
    if (!incoming?.id) return;
    setAlerts((prev) => {
      const rest = prev.filter((a) => a.id !== incoming.id);
      return [incoming, ...rest].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
    });
  }, []);

  const fetchAlerts = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      setDbError('Supabase client is not configured.');
      setConnectionStatus('ERROR');
      return;
    }
    const { data, error } = await supabase
      .from('emergency_alerts')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);

    if (error) {
      console.error('[useSimpleAlarms] select error:', error.message);
      setDbError(`${error.code ? `${error.code}: ` : ''}${error.message}`);
      return;
    }

    setDbError(null);
    if (Array.isArray(data)) {
      const normalized = data.map((row) => normalizeAlertRow(row as Record<string, unknown>));
      setAlerts(normalized);
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    Promise.resolve().then(() => {
      fetchAlerts();
    });

    const supabase = getSupabaseClient();
    if (!supabase) return;

    let unmounted = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let broadcastChannel: RealtimeChannel | null = null;
    let pgChannel: RealtimeChannel | null = null;

    const subscribe = () => {
      if (unmounted) return;
      if (broadcastChannel) {
        supabase.removeChannel(broadcastChannel);
      }
      if (pgChannel) {
        supabase.removeChannel(pgChannel);
      }
      setConnectionStatus('CONNECTING');
      try {
        const ch = supabase
          .channel('faith_alarms_v2', { config: { broadcast: { self: false } } })
          .on('broadcast', { event: 'SYNC' }, ({ payload }) => {
            const alertPayload = (payload as { alert?: Record<string, unknown> } | null)?.alert;
            if (alertPayload && alertPayload.id) {
              upsertAlertInState(normalizeAlertRow(alertPayload));
            }
          })
          .subscribe((status) => {
            if (unmounted) return;
            if (status === 'SUBSCRIBED') {
              setConnectionStatus('LIVE');
            } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
              setConnectionStatus('ERROR');
              if (!reconnectTimer) {
                reconnectTimer = setTimeout(() => {
                  reconnectTimer = null;
                  subscribe();
                }, 2000);
              }
            }
          });
        if (ch.state === 'joined') {
          setConnectionStatus('LIVE');
        }
        broadcastChannel = ch;
        channelRef.current = ch;

        pgChannel = supabase
          .channel(`faith-alarms-pg-${Math.random().toString(36).slice(2)}`)
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'emergency_alerts' },
            (payload) => {
              if (payload.eventType === 'DELETE') {
                const delId = (payload.old as { id?: string } | null)?.id;
                if (delId) {
                  setAlerts((prev) => prev.filter((a) => a.id !== delId));
                }
                return;
              }
              const row = payload.new as Record<string, unknown> | null;
              if (row && row.id) {
                upsertAlertInState(normalizeAlertRow(row));
              }
            }
          )
          .subscribe();
      } catch (err) {
        console.error('[useSimpleAlarms] Realtime subscribe error:', err);
        setConnectionStatus('ERROR');
      }
    };

    subscribe();

    const handleWakeUp = () => {
      if (document.visibilityState === 'visible') {
        fetchAlerts();
      }
    };
    document.addEventListener('visibilitychange', handleWakeUp);
    window.addEventListener('focus', handleWakeUp);

    return () => {
      unmounted = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      document.removeEventListener('visibilitychange', handleWakeUp);
      window.removeEventListener('focus', handleWakeUp);
      channelRef.current = null;
      if (broadcastChannel) {
        supabase.removeChannel(broadcastChannel);
      }
      if (pgChannel) {
        supabase.removeChannel(pgChannel);
      }
    };
  }, [fetchAlerts, upsertAlertInState]);

  const broadcastSync = useCallback(async (alert: SimpleEmergencyAlert) => {
    try {
      await channelRef.current?.send({
        type: 'broadcast',
        event: 'SYNC',
        payload: { alert },
      });
    } catch {
      // ignore broadcast send errors
    }
  }, []);

  const sendAlert = useCallback(
    async (params: {
      building: number;
      item: string;
      qty: number;
      unit?: string;
      mealType?: string;
      requesterId: string;
      requesterName: string;
      requesterPhone: string;
    }): Promise<{ ok: boolean; error?: string; alert?: SimpleEmergencyAlert }> => {
      const supabase = getSupabaseClient();
      if (!supabase) return { ok: false, error: 'Supabase not configured' };

      const nowIso = new Date().toISOString();
      const id = `ALT-${Date.now().toString().slice(-6)}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
      const unit = params.unit || (params.item.toLowerCase().includes('roti') ? 'pcs' : 'trays');
      const mealType = params.mealType || 'Lunch';

      const dbRow = {
        id,
        building_no: params.building,
        requester_staff_id: params.requesterId,
        requester_name: params.requesterName,
        requester_phone: params.requesterPhone,
        requester_building: params.building,
        meal_type: mealType,
        item_name: params.item,
        shortage_qty: params.qty,
        total_quantity: params.qty,
        unit,
        remaining_qty: params.qty,
        claimed_quantity: 0,
        claims: [],
        urgency: 'Critical',
        status: 'OPEN',
        triggered_by: params.requesterName,
        triggered_at: nowIso,
        created_at: nowIso,
      };

      const { error } = await supabase.from('emergency_alerts').insert(dbRow);
      if (error) {
        const msg = `${error.code ? `${error.code}: ` : ''}${error.message}`;
        console.error('[useSimpleAlarms.sendAlert]', msg);
        setDbError(msg);
        return { ok: false, error: msg };
      }

      setDbError(null);
      const normalized = normalizeAlertRow(dbRow);
      upsertAlertInState(normalized);
      await broadcastSync(normalized);
      return { ok: true, alert: normalized };
    },
    [broadcastSync, upsertAlertInState]
  );

  const acceptAlert = useCallback(
    async (
      alertId: string,
      supplier: {
        staffId: string;
        staffName: string;
        staffPhone: string;
        staffBuilding: number;
        etaMinutes: number;
      }
    ): Promise<{ ok: boolean; error?: string }> => {
      const supabase = getSupabaseClient();
      if (!supabase) return { ok: false, error: 'Supabase not configured' };

      const target = alerts.find((a) => a.id === alertId);
      if (!target) return { ok: false, error: 'Alert not found' };

      const newClaim: SimpleClaim = {
        staff_id: supplier.staffId,
        staff_name: supplier.staffName,
        staff_phone: supplier.staffPhone,
        staff_building: supplier.staffBuilding,
        eta_minutes: supplier.etaMinutes,
        accepted_at: new Date().toISOString(),
      };
      const updatedClaims = [...target.claims, newClaim];
      const nowIso = new Date().toISOString();

      const { error } = await supabase
        .from('emergency_alerts')
        .update({
          status: 'ACCEPTED',
          claimed_quantity: target.total_quantity,
          remaining_qty: 0,
          claims: updatedClaims,
          claimed_by_staff: supplier.staffName,
          claimed_by_phone: supplier.staffPhone,
          claimed_by_building: supplier.staffBuilding,
          claimed_qty: target.total_quantity,
          eta_minutes: supplier.etaMinutes,
          claimed_at: nowIso,
        })
        .eq('id', alertId);

      if (error) {
        const msg = `${error.code ? `${error.code}: ` : ''}${error.message}`;
        console.error('[useSimpleAlarms.acceptAlert]', msg);
        setDbError(msg);
        return { ok: false, error: msg };
      }

      setDbError(null);
      const updated: SimpleEmergencyAlert = {
        ...target,
        status: 'ACCEPTED',
        claimed_quantity: target.total_quantity,
        claims: updatedClaims,
      };
      upsertAlertInState(updated);
      await broadcastSync(updated);
      return { ok: true };
    },
    [alerts, broadcastSync, upsertAlertInState]
  );

  const markDelivered = useCallback(
    async (alertId: string): Promise<{ ok: boolean; error?: string }> => {
      const supabase = getSupabaseClient();
      if (!supabase) return { ok: false, error: 'Supabase not configured' };

      const target = alerts.find((a) => a.id === alertId);
      const deliveredAt = new Date().toISOString();

      const { error } = await supabase
        .from('emergency_alerts')
        .update({
          status: 'DELIVERED',
          delivered_at: deliveredAt,
          remaining_qty: 0,
        })
        .eq('id', alertId);

      if (error) {
        const msg = `${error.code ? `${error.code}: ` : ''}${error.message}`;
        console.error('[useSimpleAlarms.markDelivered]', msg);
        setDbError(msg);
        return { ok: false, error: msg };
      }

      setDbError(null);
      if (target) {
        const updated: SimpleEmergencyAlert = {
          ...target,
          status: 'DELIVERED',
          delivered_at: deliveredAt,
        };
        upsertAlertInState(updated);
        await broadcastSync(updated);
      }
      return { ok: true };
    },
    [alerts, broadcastSync, upsertAlertInState]
  );

  return {
    alerts,
    connectionStatus,
    dbError,
    sendAlert,
    acceptAlert,
    markDelivered,
    refreshAlerts: fetchAlerts,
  };
}
