'use client';

import { useEffect, useMemo, useState } from 'react';
import { useFaithFood } from '@/context/FaithFoodContext';
import { alarmEngine } from '@/lib/alarmEngine';
import {
  getActiveClaims,
  getMySentAlertIds,
  isAlertDelivered,
  isAlertUnclaimed,
  isMyOwnAlert,
  shouldAlertRing,
} from '@/lib/alertUtils';
import { EmergencyAlert } from '@/types/faithfood';

/**
 * Defensive hook for Emergency Alerts backed by FaithFoodContext's single
 * Supabase Realtime subscription + polling fallback.
 * - Fetches fresh state on mount to overwrite stale localStorage caches.
 * - Normalizes `claims` to always be an array to prevent null `.map()` crashes.
 * - Exposes `shouldAlertRing` and `isMyOwnAlert` for strict sender exclusion & stale-alert blocking.
 */
export function useEmergencyAlerts(
  currentStaffId?: string,
  currentBuilding?: number | string | null,
  currentPhone?: string
) {
  const { state, dispatchAction, refreshState, isOnline, pendingOfflineCount, dbError, realtimeStatus } =
    useFaithFood();
  const [nowMs, setNowMs] = useState<number>(0);

  // Fetch fresh rows immediately on mount to overwrite any stale localStorage cache
  useEffect(() => {
    refreshState();
    Promise.resolve().then(() => setNowMs(Date.now()));
    const id = setInterval(() => setNowMs(Date.now()), 10000);
    return () => clearInterval(id);
  }, [refreshState]);

  const alerts: EmergencyAlert[] = useMemo(() => {
    const raw = Array.isArray(state.alerts) ? state.alerts : [];
    return raw.map((alert) => ({
      ...alert,
      claims: Array.isArray(alert.claims) ? alert.claims : [],
    }));
  }, [state.alerts]);

  const mySentIds = useMemo(() => getMySentAlertIds(currentStaffId), [currentStaffId, alerts.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const currentUser = useMemo(
    () =>
      currentStaffId || currentPhone || currentBuilding !== undefined
        ? {
            staffId: currentStaffId,
            phone: currentPhone,
            building: currentBuilding,
          }
        : null,
    [currentStaffId, currentPhone, currentBuilding]
  );

  const activeAlerts = useMemo(
    () => alerts.filter((a) => !isAlertDelivered(a.status)),
    [alerts]
  );

  const mySentAlerts = useMemo(
    () => activeAlerts.filter((a) => isMyOwnAlert(a, currentUser, mySentIds)),
    [activeAlerts, currentUser, mySentIds]
  );

  const incomingAlerts = useMemo(
    () => activeAlerts.filter((a) => !isMyOwnAlert(a, currentUser, mySentIds)),
    [activeAlerts, currentUser, mySentIds]
  );

  const activeRingingAlerts = useMemo(
    () =>
      nowMs === 0
        ? []
        : incomingAlerts.filter((a) =>
            shouldAlertRing(a, currentUser, nowMs, mySentIds)
          ),
    [incomingAlerts, currentUser, mySentIds, nowMs]
  );

  // Immediately silence siren whenever there are 0 alerts that should ring
  useEffect(() => {
    if (activeRingingAlerts.length === 0) {
      alarmEngine.stopSiren();
    }
  }, [activeRingingAlerts.length]);

  const incomingUnclaimedCount = useMemo(
    () => incomingAlerts.filter((a) => isAlertUnclaimed(a.status)).length,
    [incomingAlerts]
  );

  return {
    alerts,
    activeAlerts,
    mySentAlerts,
    incomingAlerts,
    activeRingingAlerts,
    incomingUnclaimedCount,
    getActiveClaims,
    isMyOwnAlert,
    shouldAlertRing,
    dispatchAction,
    refreshAlerts: refreshState,
    isOnline,
    pendingOfflineCount,
    dbError,
    realtimeStatus,
  };
}
