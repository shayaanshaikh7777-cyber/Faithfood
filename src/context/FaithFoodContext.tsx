'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { INITIAL_STATE } from '@/lib/seedData';
import { clearOfflineQueue, enqueueOfflineItem, getOfflineQueue } from '@/lib/offlineQueue';
import { getSupabaseClient } from '@/lib/supabase';
import {
  AlertStatus,
  CmsConfig,
  EmergencyAlert,
  FaithFoodState,
  InventoryRecord,
  MealType,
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
      claimedByBuilding: number;
      claimedByStaff: string;
      claimedByPhone?: string;
      claimedByRole?: string;
      claimedQty: number;
      etaMinutes: number;
    }
  | { type: 'ASSIGN_ALERT'; alertId: string; staffId: string; staffName: string }
  | { type: 'UPDATE_ALERT_STATUS'; alertId: string; status: AlertStatus }
  | { type: 'UPSERT_INVENTORY'; record: InventoryRecord }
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
    }
  | { type: 'UPDATE_BUILDING_COORDS'; buildingNo: number; lat: number; lng: number }
  | { type: 'TOGGLE_MINA_PAUSE'; active: boolean }
  | {
      type: 'UPDATE_COVER_PACKAGE';
      coverId: string;
      paymentStatus?: '50% Advance' | 'Paid';
      tiffinStatus?: 'Issued' | 'Pending';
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
  const channelRef = useRef<BroadcastChannel | null>(null);

  const persistLocal = useCallback((next: FaithFoodState) => {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore quota errors
    }
  }, []);

  const refreshState = useCallback(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    try {
      const res = await fetch('/api/state', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as FaithFoodState;
        setState(data);
        persistLocal(data);
      }
    } catch {
      // keep cached state
    }
  }, [persistLocal]);

  const syncOfflineQueueNow = useCallback(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    const queue = await getOfflineQueue();
    if (queue.length === 0) {
      setPendingOfflineCount(0);
      return;
    }
    setIsSyncing(true);
    try {
      const actions = queue.map((q) => q.payload as ActionPayload);
      const res = await fetch('/api/state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'SYNC_BATCH', actions }),
      });
      if (res.ok) {
        const updated = (await res.json()) as FaithFoodState;
        await clearOfflineQueue();
        setPendingOfflineCount(0);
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

  useEffect(() => {
    // Load cached state asynchronously to avoid synchronous setState in effect
    Promise.resolve().then(() => {
      try {
        const cached = localStorage.getItem(LOCAL_STORAGE_KEY);
        if (cached) {
          setState(JSON.parse(cached) as FaithFoodState);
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
      if (navigator.onLine) {
        refreshState();
      }
    }, 5000);

    // Optional Supabase Realtime Subscription (faith_food_state + emergency_alerts)
    const supabase = getSupabaseClient();
    const realtimeChannel = supabase
      ? supabase
          .channel('faith-food-global-realtime')
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'faith_food_state', filter: 'id=eq.global' },
            (payload) => {
              const nextState = (payload.new as { state?: FaithFoodState } | null)?.state;
              if (nextState) {
                setState(nextState);
                persistLocal(nextState);
              }
            }
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'emergency_alerts' },
            () => {
              refreshState();
            }
          )
          .subscribe()
      : null;

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      clearInterval(pollId);
      channelRef.current?.close();
      if (supabase && realtimeChannel) {
        supabase.removeChannel(realtimeChannel);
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
      setSimulatedOfflineState(val);
      if (!val && typeof navigator !== 'undefined' && navigator.onLine) {
        syncOfflineQueueNow();
      }
    },
    [syncOfflineQueueNow]
  );

  const dispatchAction = useCallback(
    async (action: ActionPayload) => {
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
        await enqueueOfflineItem({ type: queueType, payload: action });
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
          return { ok: false, error: data.error || 'Operation failed' };
        }
        const next = data as FaithFoodState;
        setState(next);
        persistLocal(next);
        channelRef.current?.postMessage({ type: 'STATE_UPDATED', state: next });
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
        dispatchAction,
        syncOfflineQueueNow,
        refreshState,
      }}
    >
      {children}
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
