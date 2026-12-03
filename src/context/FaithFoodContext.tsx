'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { INITIAL_STATE } from '@/lib/seedData';
import {
  enqueueOfflineItem,
  generateDeterministicUuid,
  getOfflineQueue,
  removeOfflineItem,
  sortQueueByPriority,
} from '@/lib/offlineQueue';
import { getSupabaseClient, mapSupabaseAlertRow } from '@/lib/supabase';
import type { RealtimeChannel } from '@supabase/supabase-js';
import {
  AlertStatus,
  CmsConfig,
  CoverPackageRecord,
  DayOfWeek,
  EmergencyAlert,
  FaithFoodState,
  HajjModeConfig,
  InventoryRecord,
  MealType,
  OfflineQueueItem,
  PaxRatios,
  ReviewGrade,
  ReviewLanguage,
  StaffMember,
  WeeklyMenu,
} from '@/types/faithfood';

const LOCAL_STORAGE_KEY = 'ffi_cached_state_v1';
const BROADCAST_CHANNEL_NAME = 'faith-food-realtime';

type ActionPayload =
  | { type: 'UPDATE_CMS'; cms: CmsConfig }
  | { type: 'UPDATE_MENU'; menu: WeeklyMenu }
  | { type: 'TRIGGER_ALERT'; alert: EmergencyAlert }
  | {
      type: 'CLAIM_ALERT';
      alertId: string;
      claimedByStaffId?: string;
      claimedByBuilding: number;
      claimedByStaff: string;
      claimedByPhone?: string;
      claimedByRole?: string;
      claimedByLat?: number;
      claimedByLng?: number;
      claimedQty: number;
      etaMinutes: number;
    }
  | { type: 'RELEASE_CLAIM'; alertId: string; claimId: string }
  | { type: 'ASSIGN_ALERT'; alertId: string; staffId: string; staffName: string }
  | { type: 'UPDATE_ALERT_STATUS'; alertId: string; status: AlertStatus }
  | { type: 'UPSERT_INVENTORY'; record: InventoryRecord }
  | { type: 'UPDATE_PAX_RATIOS'; paxRatios: PaxRatios }
  | {
      type: 'DISPATCH_KITCHEN_PAX';
      buildingNo: number;
      mealType: MealType;
      pax: number;
      dispatchedBy?: string;
    }
  | {
      type: 'SUBMIT_REVIEW_BATCH';
      coverId: string;
      buildingNo: number;
      names: string[];
      grade: ReviewGrade;
      description: string;
      language: ReviewLanguage;
      supervisorCode?: string;
      mealType: MealType;
    }
  | { type: 'MODERATE_REVIEW'; reviewId: string; pinned?: boolean; hidden?: boolean }
  | {
      type: 'ASSIGN_STAFF_GPS';
      staffId: string;
      buildingNo: number;
      status: 'Available' | 'Delivering Shortage' | 'At Building';
    }
  | {
      type: 'UPDATE_STAFF_LOCATION';
      staffId: string;
      mapX: number;
      mapY: number;
      lat?: number;
      lng?: number;
      isOnlineDuty?: boolean;
      assignedBuilding?: number;
      batteryPct?: number;
      accuracyMeters?: number;
    }
  | { type: 'UPDATE_BUILDING_COORDS'; buildingNo: number; lat: number; lng: number }
  | { type: 'TOGGLE_MINA_PAUSE'; active: boolean }
  | { type: 'UPDATE_HAJJ_MODE'; hajjMode: HajjModeConfig }
  | {
      type: 'TOGGLE_BUILDING_AWAY';
      buildingNo: number;
      awayMadinah: boolean;
      awayStartDate?: string;
      awayEndDate?: string;
    }
  | {
      type: 'TOGGLE_COVER_AWAY';
      coverId: string;
      awayMadinah: boolean;
      arrivalDate?: string;
      departureDate?: string;
    }
  | {
      type: 'UPDATE_COVER_PACKAGE';
      coverId: string;
      paymentStatus?: '50% Advance' | 'Paid';
      tiffinStatus?: 'Issued' | 'Pending';
    }
  | { type: 'IMPORT_COVER_PACKAGES'; records: CoverPackageRecord[]; replace?: boolean }
  | { type: 'UPSERT_COVER_PACKAGE'; record: CoverPackageRecord }
  | { type: 'DELETE_COVER_PACKAGE'; coverId: string }
  | {
      type: 'TOGGLE_DISH_DEMAND_TYPE';
      day: DayOfWeek;
      meal: MealType;
      dishId: string;
      demandType: 'Regular' | 'High-Demand';
    }
  | { type: 'UPSERT_STAFF'; member: StaffMember }
  | { type: 'TOGGLE_STAFF_ACTIVE'; staffId: string }
  | { type: 'DELETE_STAFF'; staffId: string }
  | { type: 'RESET_DEMO' };

interface FaithFoodContextValue {
  state: FaithFoodState;
  isOnline: boolean;
  simulatedOffline: boolean;
  setSimulatedOffline: (val: boolean) => void;
  pendingOfflineCount: number;
  isSyncing: boolean;
  lastSyncNotice: string | null;
  dbError: string | null;
  realtimeStatus: 'SUBSCRIBED' | 'CONNECTING' | 'RECONNECTING';
  dispatchAction: (action: ActionPayload) => Promise<{ ok: boolean; error?: string; offlineQueued?: boolean }>;
  syncOfflineQueueNow: () => Promise<void>;
  refreshState: () => Promise<void>;
}

const FaithFoodContext = createContext<FaithFoodContextValue | null>(null);

export function FaithFoodProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<FaithFoodState>(INITIAL_STATE);
  const [browserOnline, setBrowserOnline] = useState<boolean>(true);
  const [simulatedOffline, setSimulatedOfflineState] = useState<boolean>(false);
  const isOnline = browserOnline && !simulatedOffline;
  const [pendingOfflineCount, setPendingOfflineCount] = useState<number>(0);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [lastSyncNotice, setLastSyncNotice] = useState<string | null>(null);
  const [dbError, setDbError] = useState<string | null>(null);
  const [realtimeStatus, setRealtimeStatus] = useState<'SUBSCRIBED' | 'CONNECTING' | 'RECONNECTING'>('CONNECTING');
  const [staleOfflineAlerts, setStaleOfflineAlerts] = useState<Array<OfflineQueueItem & { ageMins: number }>>([]);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const instantChannelRef = useRef<RealtimeChannel | null>(null);
  const simulatedOfflineRef = useRef<boolean>(false);
  const optimisticDeliveredRef = useRef<Map<string, number>>(new Map());
  const lastSerializedRef = useRef<string>('');

  const persistLocal = useCallback((next: FaithFoodState) => {
    try {
      const sanitized: FaithFoodState = {
        ...next,
        alerts: (next.alerts || []).filter((a) => a.id !== 'ALT-1001'),
      };
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(sanitized));
    } catch {
      // ignore quota errors
    }
  }, []);

  const refreshState = useCallback(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    try {
      const res = await fetch('/api/state', { cache: 'no-store' });
      if (!res.ok) {
        setDbError(`Sync failed (${res.status})`);
        return;
      }
      setDbError(null);
      const data = (await res.json()) as FaithFoodState;
      const now = Date.now();
      const cleanedAlerts = (Array.isArray(data.alerts) ? data.alerts : [])
        .filter((a) => a.id !== 'ALT-1001')
        .map((a) => {
          const optTs = optimisticDeliveredRef.current.get(a.id);
          if (optTs && now - optTs < 20000 && a.status !== 'DELIVERED') {
            return { ...a, status: 'DELIVERED' as const };
          }
          return a;
        });

      setState((prev) => {
        // Never wipe existing alerts if a transient empty array comes back while we have optimistic/recent alerts <5s old
        const prevAlertFingerprint = prev.alerts
          .map((a) => `${a.id}:${a.status}:${a.claimedQuantity ?? a.claimedQty ?? 0}:${(a.claims || []).length}`)
          .join('|');
        const nextAlertFingerprint = cleanedAlerts
          .map((a) => `${a.id}:${a.status}:${a.claimedQuantity ?? a.claimedQty ?? 0}:${(a.claims || []).length}`)
          .join('|');

        const cleaned: FaithFoodState = { ...data, alerts: cleanedAlerts };
        const serialized = JSON.stringify(cleaned);
        if (serialized === lastSerializedRef.current && prevAlertFingerprint === nextAlertFingerprint) {
          return prev;
        }
        lastSerializedRef.current = serialized;
        persistLocal(cleaned);
        return cleaned;
      });
    } catch {
      // keep existing state untouched on network hiccup
    }
  }, [persistLocal]);

  const syncOfflineQueueNow = useCallback(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    const rawQueue = await getOfflineQueue();
    if (rawQueue.length === 0) {
      setPendingOfflineCount(0);
      return;
    }

    const sorted = sortQueueByPriority(rawQueue);
    const fifteenMinsMs = 15 * 60 * 1000;
    const nowMs = Date.now();

    const readyToFlush: OfflineQueueItem[] = [];
    const staleAlerts: Array<OfflineQueueItem & { ageMins: number }> = [];

    for (const item of sorted) {
      const payload = item.payload as ActionPayload;
      const ageMs = nowMs - new Date(item.createdAt).getTime();
      if (payload?.type === 'TRIGGER_ALERT' && ageMs > fifteenMinsMs) {
        staleAlerts.push({ ...item, ageMins: Math.max(16, Math.round(ageMs / 60000)) });
      } else {
        readyToFlush.push(item);
      }
    }

    if (staleAlerts.length > 0) {
      setStaleOfflineAlerts(staleAlerts);
    }

    if (readyToFlush.length === 0) {
      setPendingOfflineCount(rawQueue.length);
      return;
    }

    setIsSyncing(true);
    try {
      const actions = readyToFlush.map((q) => q.payload as ActionPayload);
      const res = await fetch('/api/state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'SYNC_BATCH', actions }),
      });
      if (res.ok) {
        const updated = (await res.json()) as FaithFoodState;
        for (const flushed of readyToFlush) {
          await removeOfflineItem(flushed.id);
        }
        const remaining = await getOfflineQueue();
        setPendingOfflineCount(remaining.length);
        setState(updated);
        persistLocal(updated);
        setLastSyncNotice(`Synced ${actions.length} offline item(s)`);
        channelRef.current?.postMessage({ type: 'STATE_UPDATED', state: updated });
        setTimeout(() => setLastSyncNotice(null), 4000);
      }
    } catch {
      // retain queue
    } finally {
      setIsSyncing(false);
    }
  }, [persistLocal]);

  const resolveStaleOfflineAlert = useCallback(
    async (itemId: string, sendNow: boolean) => {
      const item = staleOfflineAlerts.find((x) => x.id === itemId);
      if (!item) return;
      if (sendNow) {
        try {
          const res = await fetch('/api/state', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(item.payload),
          });
          if (res.ok) {
            const updated = (await res.json()) as FaithFoodState;
            setState(updated);
            persistLocal(updated);
          }
        } catch {
          return;
        }
      }
      await removeOfflineItem(itemId);
      setStaleOfflineAlerts((prev) => prev.filter((x) => x.id !== itemId));
      const remaining = await getOfflineQueue();
      setPendingOfflineCount(remaining.length);
    },
    [staleOfflineAlerts, persistLocal]
  );

  useEffect(() => {
    // Load cached state asynchronously to avoid synchronous setState in effect
    Promise.resolve().then(() => {
      try {
        const cached = localStorage.getItem(LOCAL_STORAGE_KEY);
        if (cached) {
          const parsed = JSON.parse(cached) as FaithFoodState;
          const sanitized: FaithFoodState = {
            ...parsed,
            alerts: (parsed.alerts || []).filter((a) => a.id !== 'ALT-1001'),
          };
          setState(sanitized);
        }
      } catch {
        // ignore
      }
      setBrowserOnline(typeof navigator !== 'undefined' ? navigator.onLine : true);
      refreshState();
    });
    getOfflineQueue().then((q) => setPendingOfflineCount(q.length));

    // Cross-tab realtime BroadcastChannel
    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      bc.onmessage = (event) => {
        if (event.data?.type === 'STATE_UPDATED' && event.data.state) {
          setState(event.data.state as FaithFoodState);
          persistLocal(event.data.state as FaithFoodState);
        }
      };
      channelRef.current = bc;
    }

    const handleOnline = () => {
      setBrowserOnline(true);
      syncOfflineQueueNow();
    };
    const handleOffline = () => {
      setBrowserOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const pollId = setInterval(() => {
      if (navigator.onLine && document.visibilityState === 'visible') {
        refreshState();
      }
    }, 2500);

    // Instant wake-up on mobile screen resume / tab focus
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        refreshState();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);

    // 15-second background connectivity heartbeat to auto-flush IndexedDB outbox
    const heartbeatId = setInterval(() => {
      if (navigator.onLine && !simulatedOfflineRef.current) {
        syncOfflineQueueNow();
      }
    }, 15000);

    const mergeSingleAlertIntoState = (incoming: EmergencyAlert) => {
      if (!incoming || !incoming.id || incoming.id === 'ALT-1001') return;
      const normalized: EmergencyAlert = {
        ...incoming,
        claims: Array.isArray(incoming.claims) ? incoming.claims : [],
      };
      const optTs = optimisticDeliveredRef.current.get(normalized.id);
      if (optTs && Date.now() - optTs < 20000 && normalized.status !== 'DELIVERED') {
        normalized.status = 'DELIVERED';
      }
      setState((prev) => {
        const filtered = prev.alerts.filter((a) => a.id !== normalized.id);
        const nextAlerts = [normalized, ...filtered].sort(
          (a, b) => new Date(b.triggeredAt).getTime() - new Date(a.triggeredAt).getTime()
        );
        const next = { ...prev, alerts: nextAlerts };
        lastSerializedRef.current = JSON.stringify(next);
        persistLocal(next);
        return next;
      });
    };

    // Single Shared Supabase Realtime Channel for Broadcast + Unique Channel for postgres_changes
    const supabase = getSupabaseClient();
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let activeChannel: RealtimeChannel | null = null;
    let pgChannel: RealtimeChannel | null = null;
    let unmounted = false;

    const subscribeChannel = () => {
      if (!supabase || unmounted) return;
      if (activeChannel) {
        supabase.removeChannel(activeChannel);
      }
      if (pgChannel) {
        supabase.removeChannel(pgChannel);
      }
      setRealtimeStatus('CONNECTING');
      try {
        const ch = supabase
          .channel('faith_food_instant_alarms', { config: { broadcast: { self: false } } })
          .on('broadcast', { event: 'ALERT_SYNC' }, ({ payload }) => {
            const alertPayload = (payload as { alert?: EmergencyAlert } | null)?.alert;
            if (alertPayload) {
              mergeSingleAlertIntoState(alertPayload);
            }
          })
          .subscribe((status) => {
            if (unmounted) return;
            if (status === 'SUBSCRIBED') {
              setRealtimeStatus('SUBSCRIBED');
            } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
              setRealtimeStatus('RECONNECTING');
              if (!reconnectTimer) {
                reconnectTimer = setTimeout(() => {
                  reconnectTimer = null;
                  subscribeChannel();
                }, 2000);
              }
            }
          });
        activeChannel = ch;
        instantChannelRef.current = ch;

        pgChannel = supabase
          .channel(`faith-food-pg-${Math.random().toString(36).slice(2)}`)
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'faith_food_state', filter: 'id=eq.global' },
            (payload) => {
              const nextState = (payload.new as { state?: FaithFoodState } | null)?.state;
              if (nextState) {
                setState((prev) => {
                  const cleaned: FaithFoodState = {
                    ...nextState,
                    alerts: prev.alerts,
                  };
                  persistLocal(cleaned);
                  return cleaned;
                });
              }
            }
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'emergency_alerts' },
            (payload) => {
              if (payload.eventType === 'DELETE') {
                const deletedId = (payload.old as { id?: string } | null)?.id;
                if (deletedId) {
                  setState((prev) => {
                    const next = {
                      ...prev,
                      alerts: prev.alerts.filter((a) => a.id !== deletedId),
                    };
                    persistLocal(next);
                    return next;
                  });
                }
                return;
              }
              const row = payload.new as Record<string, unknown> | null;
              if (row && row.id && row.id !== 'ALT-1001') {
                mergeSingleAlertIntoState(mapSupabaseAlertRow(row));
              }
            }
          )
          .subscribe();
      } catch (err) {
        console.error('[FaithFoodContext] Realtime subscribe error:', err);
        setRealtimeStatus('RECONNECTING');
      }
    };

    subscribeChannel();

    return () => {
      unmounted = true;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      clearInterval(pollId);
      clearInterval(heartbeatId);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      channelRef.current?.close();
      instantChannelRef.current = null;
      if (supabase && activeChannel) {
        supabase.removeChannel(activeChannel);
      }
      if (supabase && pgChannel) {
        supabase.removeChannel(pgChannel);
      }
    };
  }, [persistLocal, refreshState, syncOfflineQueueNow]);

  const applyOptimisticLocal = (prev: FaithFoodState, action: ActionPayload): FaithFoodState => {
    switch (action.type) {
      case 'UPDATE_CMS':
        return { ...prev, cms: action.cms };
      case 'UPDATE_MENU':
        return { ...prev, menu: action.menu };
      case 'TRIGGER_ALERT':
        return { ...prev, alerts: [action.alert, ...prev.alerts] };
      case 'CLAIM_ALERT': {
        const claimedAt = new Date().toISOString();
        return {
          ...prev,
          alerts: prev.alerts.map((a) => {
            if (a.id !== action.alertId) return a;
            const total = a.totalQuantity ?? a.shortageQty;
            const prevClaims = a.claims || [];
            const newClaim = {
              claim_id: `CLM-OFF-${Date.now().toString().slice(-5)}`,
              staff_id: action.claimedByStaffId || `BLDG-${action.claimedByBuilding}`,
              staff_name: action.claimedByStaff,
              staff_phone: action.claimedByPhone || '',
              staff_role: action.claimedByRole || 'Staff',
              staff_building: action.claimedByBuilding,
              staff_lat: action.claimedByLat,
              staff_lng: action.claimedByLng,
              qty: action.claimedQty,
              eta_minutes: action.etaMinutes,
              claimed_at: claimedAt,
              status: 'IN_TRANSIT' as const,
            };
            const updatedClaims = [...prevClaims, newClaim];
            const claimedQty = updatedClaims
              .filter((c) => c.status !== 'RELEASED')
              .reduce((sum, c) => sum + c.qty, 0);
            const remaining = Math.max(0, total - claimedQty);
            return {
              ...a,
              claims: updatedClaims,
              claimedQuantity: claimedQty,
              claimedQty,
              remainingQty: remaining,
              status: remaining <= 0 ? ('FULLY_CLAIMED' as const) : ('PARTIALLY_CLAIMED' as const),
              claimedByStaff: action.claimedByStaff,
              claimedByBuilding: action.claimedByBuilding,
              etaMinutes: action.etaMinutes,
              claimedAt,
            };
          }),
        };
      }
      case 'RELEASE_CLAIM': {
        return {
          ...prev,
          alerts: prev.alerts.map((a) => {
            if (a.id !== action.alertId) return a;
            const total = a.totalQuantity ?? a.shortageQty;
            const updatedClaims = (a.claims || []).map((c) =>
              c.claim_id === action.claimId ? { ...c, status: 'RELEASED' as const } : c
            );
            const active = updatedClaims.filter((c) => c.status !== 'RELEASED');
            const claimedQty = active.reduce((sum, c) => sum + c.qty, 0);
            const remaining = Math.max(0, total - claimedQty);
            return {
              ...a,
              claims: updatedClaims,
              claimedQuantity: claimedQty,
              claimedQty,
              remainingQty: remaining,
              status: claimedQty <= 0 ? ('UNCLAIMED' as const) : ('PARTIALLY_CLAIMED' as const),
            };
          }),
        };
      }
      case 'SUBMIT_REVIEW_BATCH': {
        const now = new Date().toISOString();
        const cleanNames = action.names.map((n) => n.trim()).filter(Boolean);
        const splitReviews = cleanNames.map((personName, idx) => ({
          id: `REV-OFF-${Date.now()}-${idx + 1}`,
          coverId: action.coverId.trim().toUpperCase(),
          buildingNo: action.buildingNo,
          personName,
          personIndex: idx + 1,
          totalPersonsInCover: cleanNames.length,
          grade: action.grade,
          description: action.description.trim(),
          language: action.language,
          supervisorCode: action.supervisorCode,
          mealType: action.mealType,
          createdAt: now,
        }));
        return { ...prev, reviews: [...splitReviews, ...prev.reviews] };
      }
      case 'UPSERT_INVENTORY': {
        const idx = prev.inventory.findIndex(
          (r) =>
            r.buildingNo === action.record.buildingNo &&
            r.mealType === action.record.mealType &&
            r.date === action.record.date
        );
        const inv = [...prev.inventory];
        if (idx >= 0) inv[idx] = action.record;
        else inv.unshift(action.record);
        return { ...prev, inventory: inv };
      }
      default:
        return prev;
    }
  };

  const setSimulatedOffline = useCallback(
    (val: boolean) => {
      simulatedOfflineRef.current = val;
      setSimulatedOfflineState(val);
      if (!val && typeof navigator !== 'undefined' && navigator.onLine) {
        syncOfflineQueueNow();
      }
    },
    [syncOfflineQueueNow]
  );

  const dispatchAction = useCallback(
    async (action: ActionPayload) => {
      if (action.type === 'UPDATE_ALERT_STATUS' && action.status === 'DELIVERED') {
        optimisticDeliveredRef.current.set(action.alertId, Date.now());
      }
      const onlineNow = (typeof navigator !== 'undefined' ? navigator.onLine : true) && !simulatedOffline;

      if (!onlineNow) {
        const queueType =
          action.type === 'TRIGGER_ALERT' || action.type === 'CLAIM_ALERT'
            ? 'alert'
            : action.type === 'UPSERT_INVENTORY'
            ? 'inventory'
            : action.type === 'SUBMIT_REVIEW_BATCH'
            ? 'review'
            : 'cms';
        const deterministicId =
          action.type === 'TRIGGER_ALERT'
            ? action.alert.id
            : generateDeterministicUuid();
        await enqueueOfflineItem({ id: deterministicId, type: queueType, payload: action });
        const q = await getOfflineQueue();
        setPendingOfflineCount(q.length);
        setState((prev) => {
          const next = applyOptimisticLocal(prev, action);
          persistLocal(next);
          channelRef.current?.postMessage({ type: 'STATE_UPDATED', state: next });
          return next;
        });
        return { ok: true, offlineQueued: true };
      }

      try {
        const res = await fetch('/api/state', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(action),
        });
        const data = await res.json();
        if (!res.ok) {
          const errMsg = data.error || 'Operation failed';
          console.error('[dispatchAction] Server error:', errMsg);
          setDbError(errMsg);
          return { ok: false, error: errMsg };
        }
        setDbError(null);
        const rawNext = data as FaithFoodState;
        const next: FaithFoodState = {
          ...rawNext,
          alerts: (rawNext.alerts || []).filter((a) => a.id !== 'ALT-1001'),
        };
        lastSerializedRef.current = JSON.stringify(next);
        setState(next);
        persistLocal(next);
        channelRef.current?.postMessage({ type: 'STATE_UPDATED', state: next });

        // Instant <150ms WebSocket Broadcast to all other connected devices
        if (
          action.type === 'TRIGGER_ALERT' ||
          action.type === 'CLAIM_ALERT' ||
          action.type === 'RELEASE_CLAIM' ||
          action.type === 'ASSIGN_ALERT' ||
          action.type === 'UPDATE_ALERT_STATUS'
        ) {
          const targetId = action.type === 'TRIGGER_ALERT' ? action.alert.id : action.alertId;
          const syncedAlert = next.alerts.find((a) => a.id === targetId);
          if (syncedAlert && instantChannelRef.current) {
            instantChannelRef.current
              .send({
                type: 'broadcast',
                event: 'ALERT_SYNC',
                payload: { alert: syncedAlert },
              })
              .catch(() => {});
          }
        }
        return { ok: true };
      } catch {
        // Network error while online -> queue offline
        await enqueueOfflineItem({ type: 'cms', payload: action });
        const q = await getOfflineQueue();
        setPendingOfflineCount(q.length);
        setState((prev) => {
          const next = applyOptimisticLocal(prev, action);
          persistLocal(next);
          return next;
        });
        return { ok: true, offlineQueued: true };
      }
    },
    [persistLocal, simulatedOffline]
  );

  return (
    <FaithFoodContext.Provider
      value={{
        state,
        isOnline,
        simulatedOffline,
        setSimulatedOffline,
        pendingOfflineCount,
        isSyncing,
        lastSyncNotice,
        dbError,
        realtimeStatus,
        dispatchAction,
        syncOfflineQueueNow,
        refreshState,
      }}
    >
      {children}
      {staleOfflineAlerts[0] && (() => {
        const stale = staleOfflineAlerts[0];
        const stalePayload = stale.payload as Extract<ActionPayload, { type: 'TRIGGER_ALERT' }>;
        const ageMins = stale.ageMins;
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="w-full max-w-md rounded-3xl border-2 border-amber-400 bg-white p-5 shadow-2xl">
              <h3 className="font-serif-display text-base font-extrabold text-[#240436]">
                Stale Offline Shortage Request ({ageMins} mins old)
              </h3>
              <p className="mt-2 text-xs font-semibold text-slate-700">
                This shortage request (<strong>{stalePayload.alert.itemName}</strong> for Building #
                {stalePayload.alert.buildingNo}) is <strong>{ageMins} mins old</strong>. Do you still
                want to send the alarm now, or cancel it?
              </p>
              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  onClick={() => resolveStaleOfflineAlert(stale.id, false)}
                  className="flex-1 rounded-xl border border-slate-300 bg-slate-100 py-2.5 text-xs font-extrabold text-slate-700"
                >
                  Cancel &amp; Discard
                </button>
                <button
                  type="button"
                  onClick={() => resolveStaleOfflineAlert(stale.id, true)}
                  className="flex-1 rounded-xl bg-red-600 py-2.5 text-xs font-extrabold text-white hover:bg-red-700"
                >
                  Send Alarm Now
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </FaithFoodContext.Provider>
  );
}

export function useFaithFood() {
  const ctx = useContext(FaithFoodContext);
  if (!ctx) {
    throw new Error('useFaithFood must be used inside FaithFoodProvider');
  }
  return ctx;
}
