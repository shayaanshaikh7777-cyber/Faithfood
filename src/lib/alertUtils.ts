import { AlertClaim, AlertStatus, EmergencyAlert, InventoryRecord, StaffMember } from '@/types/faithfood';
import { haversineMeters } from './seedData';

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

export function getMySentAlertIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(MY_SENT_ALERTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function saveMySentAlertId(alertId: string): void {
  if (typeof window === 'undefined' || !alertId) return;
  try {
    const existing = getMySentAlertIds();
    if (!existing.includes(alertId)) {
      localStorage.setItem(MY_SENT_ALERTS_KEY, JSON.stringify([alertId, ...existing].slice(0, 50)));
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
  if (alertPhone && userPhone && alertPhone === userPhone) {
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

/**
 * Checks if a staff member's building has available stock for the alert's mealType
 * (or is Central Kitchen / Floating Rider, who always have stock capacity).
 */
export function staffHasAvailableStock(
  staff: StaffMember,
  alert: EmergencyAlert,
  inventory: InventoryRecord[]
): boolean {
  if (staff.assignment === 'Central Kitchen' || staff.assignment === 'Floating Rider') {
    return true;
  }
  if (!staff.assignedBuilding) return true;
  const rec = inventory.find(
    (r) => r.buildingNo === staff.assignedBuilding && r.mealType === alert.mealType
  );
  if (!rec) return true; // Assume available if no negative ledger entry
  const netAvailable = rec.dispatchedQty + rec.emergencyInQty - rec.emergencyOutQty;
  return netAvailable > 0;
}

/**
 * Smart Wave 1 (0-20s): Top 5 nearest active staff with available stock + Central Kitchen.
 * Wave 2 (>20s): All active staff across 30 buildings.
 */
export function isStaffInActiveWave(
  staff: StaffMember,
  alert: EmergencyAlert,
  allStaff: StaffMember[],
  inventory: InventoryRecord[],
  reqLat: number | undefined,
  reqLng: number | undefined,
  nowMs: number
): { eligible: boolean; wave: 1 | 2; distanceMeters: number | null } {
  const dist =
    reqLat !== undefined && reqLng !== undefined
      ? haversineMeters(staff.lat, staff.lng, reqLat, reqLng)
      : null;

  const elapsedSec = Math.max(0, Math.floor((nowMs - new Date(alert.triggeredAt).getTime()) / 1000));
  if (elapsedSec >= 20) {
    return { eligible: true, wave: 2, distanceMeters: dist };
  }

  // Always include Central Kitchen Head in Wave 1
  if (staff.role === 'Central Kitchen Head' || staff.assignment === 'Central Kitchen') {
    return { eligible: true, wave: 1, distanceMeters: dist };
  }

  // Rank active non-requester staff who have available stock by distance
  const reqBldg = alert.requesterBuilding ?? alert.buildingNo;
  const candidates = allStaff
    .filter(
      (s) =>
        s.active &&
        s.id !== alert.requesterStaffId &&
        s.assignedBuilding !== reqBldg &&
        staffHasAvailableStock(s, alert, inventory)
    )
    .map((s) => ({
      id: s.id,
      dist:
        reqLat !== undefined && reqLng !== undefined
          ? haversineMeters(s.lat, s.lng, reqLat, reqLng)
          : 999999,
    }))
    .sort((a, b) => a.dist - b.dist);

  const top5Ids = new Set(candidates.slice(0, 5).map((c) => c.id));
  return {
    eligible: top5Ids.has(staff.id),
    wave: 1,
    distanceMeters: dist,
  };
}
