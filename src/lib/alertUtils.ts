import { AlertClaim, AlertStatus, EmergencyAlert } from '@/types/faithfood';

export function isAlertDelivered(status: AlertStatus): boolean {
  const s = String(status || '').toUpperCase().trim();
  return s === 'DELIVERED' || s === 'RESOLVED' || s === 'CANCELLED';
}

export function isAlertUnclaimed(status: AlertStatus): boolean {
  const s = String(status || '').toUpperCase().trim();
  return s === 'UNCLAIMED';
}

export function isAlertPartiallyClaimed(status: AlertStatus): boolean {
  const s = String(status || '').toUpperCase().trim();
  return s === 'PARTIALLY_CLAIMED';
}

export function isAlertFullyClaimed(status: AlertStatus): boolean {
  const s = String(status || '').toUpperCase().trim();
  return s === 'FULLY_CLAIMED' || s === 'CLAIMED' || s === 'ASSIGNED' || s === 'IN TRANSIT';
}

export const MY_SENT_ALERTS_KEY = 'my_sent_alert_ids';

export function normalizePhone(phone?: string | null): string {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length >= 10) return digits.slice(-10);
  return digits;
}

export function extractBuildingNum(val?: string | number | null): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  const match = String(val || '').match(/\d+/);
  return match ? Number(match[0]) : null;
}

export function getMySentAlertIds(staffId?: string): string[] {
  if (typeof sessionStorage === 'undefined') return [];
  try {
    const key = staffId ? `${MY_SENT_ALERTS_KEY}_${staffId}` : MY_SENT_ALERTS_KEY;
    const raw = sessionStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function saveMySentAlertId(alertId: string, staffId?: string): void {
  if (typeof sessionStorage === 'undefined' || !alertId) return;
  try {
    const key = staffId ? `${MY_SENT_ALERTS_KEY}_${staffId}` : MY_SENT_ALERTS_KEY;
    const existing = getMySentAlertIds(staffId);
    if (!existing.includes(alertId)) {
      sessionStorage.setItem(key, JSON.stringify([alertId, ...existing].slice(0, 50)));
    }
  } catch {
    // ignore storage errors
  }
}

export interface AlertUserIdentity {
  staffId?: string;
  phone?: string;
  building?: number | string | null;
}

export function isMyOwnAlert(
  alert: EmergencyAlert,
  currentUser: AlertUserIdentity | null | undefined,
  mySentAlertIds: string[] = []
): boolean {
  if (mySentAlertIds.includes(alert.id)) return true;
  if (!currentUser) return false;
  if (
    alert.requesterStaffId &&
    currentUser.staffId &&
    String(alert.requesterStaffId) === String(currentUser.staffId)
  ) {
    return true;
  }
  const alertPhone = normalizePhone(alert.requesterPhone);
  const userPhone = normalizePhone(currentUser.phone);
  if (alertPhone.length >= 7 && userPhone.length >= 7 && alertPhone === userPhone) {
    return true;
  }
  const alertBldg = extractBuildingNum(alert.requesterBuilding ?? alert.buildingNo);
  const userBldg = extractBuildingNum(currentUser.building);
  if (alertBldg !== null && userBldg !== null && alertBldg === userBldg) {
    return true;
  }
  return false;
}

export function shouldAlertRing(
  alert: EmergencyAlert,
  currentUser: AlertUserIdentity | null | undefined,
  nowMs: number = Date.now(),
  mySentAlertIds: string[] = []
): boolean {
  const s = String(alert.status || '').toUpperCase().trim();
  if (
    s === 'DELIVERED' ||
    s === 'FULLY_CLAIMED' ||
    s === 'CLAIMED' ||
    s === 'RESOLVED' ||
    s === 'CANCELLED'
  ) {
    return false;
  }

  const total = getAlertTotalQty(alert);
  const claimed = getAlertClaimedQty(alert);
  if (total > 0 && claimed >= total) {
    return false;
  }

  // Never ring for stale/abandoned alerts older than 2 hours
  const createdMs = new Date(alert.triggeredAt).getTime();
  if (!Number.isNaN(createdMs) && nowMs - createdMs > 2 * 60 * 60 * 1000) {
    return false;
  }

  // Strict sender exclusion
  if (currentUser && isMyOwnAlert(alert, currentUser, mySentAlertIds)) {
    return false;
  }

  return true;
}

export function getAlertTotalQty(alert: EmergencyAlert): number {
  return alert.totalQuantity ?? alert.shortageQty ?? 0;
}

export function getActiveClaims(alert: EmergencyAlert): AlertClaim[] {
  if (Array.isArray(alert.claims) && alert.claims.length > 0) {
    return alert.claims.filter((c) => c.status !== 'RELEASED');
  }
  // Legacy single-claim fallback
  if (alert.claimedByStaff && alert.claimedQty) {
    return [
      {
        claim_id: `LEGACY-${alert.id}`,
        staff_id: alert.assignedStaffId || 'LEGACY',
        staff_name: alert.claimedByStaff,
        staff_phone: alert.claimedByPhone || '',
        staff_building: alert.claimedByBuilding ?? alert.buildingNo,
        qty: alert.claimedQty,
        eta_minutes: alert.etaMinutes ?? 5,
        claimed_at: alert.claimedAt || alert.triggeredAt,
        status: isAlertDelivered(alert.status) ? 'DELIVERED' : 'IN_TRANSIT',
      },
    ];
  }
  return [];
}

export function getAlertClaimedQty(alert: EmergencyAlert): number {
  if (typeof alert.claimedQuantity === 'number') return alert.claimedQuantity;
  if (Array.isArray(alert.claims) && alert.claims.length > 0) {
    return alert.claims
      .filter((c) => c.status !== 'RELEASED')
      .reduce((sum, c) => sum + (c.qty || 0), 0);
  }
  return alert.claimedQty ?? 0;
}

export function getAlertRemainingQty(alert: EmergencyAlert): number {
  const total = getAlertTotalQty(alert);
  const claimed = getAlertClaimedQty(alert);
  return Math.max(0, total - claimed);
}
