import { AlertClaim, AlertStatus, EmergencyAlert, InventoryRecord, StaffMember } from '@/types/faithfood';
import { haversineMeters } from './seedData';

export function isAlertDelivered(status: AlertStatus): boolean {
  return status === 'DELIVERED' || status === 'Delivered';
}

export function isAlertUnclaimed(status: AlertStatus): boolean {
  return status === 'UNCLAIMED' || status === 'Unclaimed';
}

export function isAlertPartiallyClaimed(status: AlertStatus): boolean {
  return status === 'PARTIALLY_CLAIMED';
}

export function isAlertFullyClaimed(status: AlertStatus): boolean {
  return status === 'FULLY_CLAIMED' || status === 'Claimed' || status === 'Assigned' || status === 'In Transit';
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
