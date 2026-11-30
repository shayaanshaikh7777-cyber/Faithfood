'use client';

import { useMemo } from 'react';
import { useFaithFood } from '@/context/FaithFoodContext';
import { getActiveClaims, isAlertDelivered, isAlertUnclaimed } from '@/lib/alertUtils';
import { EmergencyAlert } from '@/types/faithfood';

/**
 * Defensive hook for Emergency Alerts backed by FaithFoodContext's single
 * Supabase Realtime subscription + 10-second polling fallback.
 * Normalizes `claims` to always be an array to prevent null `.map()` crashes.
 */
export function useEmergencyAlerts(currentStaffId?: string, currentBuilding?: number) {
  const { state, dispatchAction, refreshState, isOnline, pendingOfflineCount } = useFaithFood();

  const alerts: EmergencyAlert[] = useMemo(() => {
    const raw = Array.isArray(state.alerts) ? state.alerts : [];
    return raw.map((alert) => ({
      ...alert,
      claims: Array.isArray(alert.claims) ? alert.claims : [],
    }));
  }, [state.alerts]);

  const activeAlerts = useMemo(
    () => alerts.filter((a) => !isAlertDelivered(a.status)),
    [alerts]
  );

  const mySentAlerts = useMemo(
    () =>
      activeAlerts.filter(
        (a) =>
          (currentStaffId && a.requesterStaffId === currentStaffId) ||
          (currentBuilding !== undefined && (a.requesterBuilding ?? a.buildingNo) === currentBuilding)
      ),
    [activeAlerts, currentStaffId, currentBuilding]
  );

  const incomingAlerts = useMemo(
    () =>
      activeAlerts.filter(
        (a) =>
          !(
            (currentStaffId && a.requesterStaffId === currentStaffId) ||
            (currentBuilding !== undefined && (a.requesterBuilding ?? a.buildingNo) === currentBuilding)
          )
      ),
    [activeAlerts, currentStaffId, currentBuilding]
  );

  const incomingUnclaimedCount = useMemo(
    () => incomingAlerts.filter((a) => isAlertUnclaimed(a.status)).length,
    [incomingAlerts]
  );

  return {
    alerts,
    activeAlerts,
    mySentAlerts,
    incomingAlerts,
    incomingUnclaimedCount,
    getActiveClaims,
    dispatchAction,
    refreshAlerts: refreshState,
    isOnline,
    pendingOfflineCount,
  };
}
