import { BuildingInfo, EmergencyAlert, InventoryRecord, MealType, PaxRatios } from '@/types/faithfood';
import { DEFAULT_PAX_RATIOS } from './seedData';
import { getAlertTotalQty } from './alertUtils';

export type LedgerTimeframe = 'MEAL' | 'DAY' | 'WEEK';

export function filterAlertsByTimeframe(
  alerts: EmergencyAlert[],
  timeframe: LedgerTimeframe,
  mealFilter: MealType
): EmergencyAlert[] {
  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  const sevenDaysAgoMs = now.getTime() - 7 * 24 * 60 * 60 * 1000;

  return alerts.filter((a) => {
    const tDate = a.triggeredAt.slice(0, 10);
    const tMs = new Date(a.triggeredAt).getTime();
    if (timeframe === 'MEAL') {
      return tDate === todayStr && a.mealType === mealFilter;
    }
    if (timeframe === 'DAY') {
      return tDate === todayStr;
    }
    return tMs >= sevenDaysAgoMs;
  });
}

export function estimateAlertShortagePax(alert: EmergencyAlert, ratios: PaxRatios = DEFAULT_PAX_RATIOS): number {
  if (alert.platesCount && alert.platesCount > 0) return alert.platesCount;
  const qty = getAlertTotalQty(alert);
  const item = alert.itemName.toLowerCase();
  const unit = (alert.unit || '').toLowerCase();
  if (unit.includes('plate') || unit.includes('pax')) return qty;
  if (item.includes('roti')) {
    const paxPerRoti = ratios.packetRotiPax / Math.max(1, ratios.packetRotiCount);
    return Math.max(1, Math.round(qty * paxPerRoti));
  }
  if (item.includes('biryani') || unit.includes('deg')) {
    return Math.max(1, qty * (unit.includes('deg') ? ratios.degBiryaniPax : 15));
  }
  if (unit.includes('tray')) {
    return Math.max(1, qty * ratios.traySabziPax);
  }
  return Math.max(1, Math.round(qty * 0.4));
}

export interface BuildingLedgerRow {
  building: BuildingInfo;
  dispatchedPax: number;
  dispatchedAt?: string;
  alarmsRaisedCount: number;
  buildingAlerts: EmergencyAlert[];
  shortagePax: number;
  shortageSummary: string;
  emgIn: number;
  emgOut: number;
  leftoverPax: number;
  leftoverReason?: string;
  leftoverPhotoUrl?: string;
  netConsumedPax: number;
  wastePct: number;
  status: 'SHORTAGE' | 'HIGH_WASTAGE' | 'BALANCED';
  recommendedTomorrowPax: number;
  indentDelta: number;
}

export function computeBuildingLedger(
  buildings: BuildingInfo[],
  inventory: InventoryRecord[],
  alerts: EmergencyAlert[],
  timeframe: LedgerTimeframe,
  mealFilter: MealType,
  ratios: PaxRatios = DEFAULT_PAX_RATIOS
): BuildingLedgerRow[] {
  const scopedAlerts = filterAlertsByTimeframe(alerts, timeframe, mealFilter);
  const todayStr = new Date().toISOString().slice(0, 10);
  const weekAgoMs = Date.now() - 7 * 24 * 60 * 60 * 1000;

  return buildings.map((b) => {
    const matchingInv = inventory.filter((r) => {
      if (r.buildingNo !== b.buildingNo) return false;
      if (timeframe === 'MEAL') return r.mealType === mealFilter;
      if (timeframe === 'DAY') return r.date === todayStr;
      return new Date(r.date).getTime() >= weekAgoMs;
    });

    const latestInv = matchingInv[0];
    const dispatchedPax =
      matchingInv.length > 0
        ? matchingInv.reduce((sum, r) => sum + r.dispatchedQty, 0)
        : b.activeHajjis;
    const emgIn = matchingInv.reduce((sum, r) => sum + r.emergencyInQty, 0);
    const emgOut = matchingInv.reduce((sum, r) => sum + r.emergencyOutQty, 0);
    const leftoverPax =
      matchingInv.length > 0
        ? matchingInv.reduce((sum, r) => sum + r.leftoverWastageQty, 0)
        : 0;

    const buildingAlerts = scopedAlerts.filter(
      (a) => (a.requesterBuilding ?? a.buildingNo) === b.buildingNo
    );
    const alarmsRaisedCount = buildingAlerts.length;
    const shortagePax = buildingAlerts.reduce(
      (sum, a) => sum + estimateAlertShortagePax(a, ratios),
      0
    );
    const shortageSummary =
      buildingAlerts.length > 0
        ? `${shortagePax} Pax (${buildingAlerts.map((a) => a.itemName).slice(0, 2).join(', ')})`
        : '';

    const netConsumedPax = Math.max(0, dispatchedPax + emgIn - emgOut - leftoverPax);
    const wastePct = dispatchedPax > 0 ? (leftoverPax / dispatchedPax) * 100 : 0;

    const status: BuildingLedgerRow['status'] =
      alarmsRaisedCount > 0 || shortagePax > 0
        ? 'SHORTAGE'
        : wastePct > 12
        ? 'HIGH_WASTAGE'
        : 'BALANCED';

    // Smart Next-Day Auto-Indent recommendation
    let indentDelta = 0;
    if (alarmsRaisedCount > 0) {
      indentDelta = Math.min(35, Math.max(10, Math.round(shortagePax * 0.8)));
    } else if (wastePct > 15) {
      indentDelta = -Math.min(30, Math.max(10, Math.round(leftoverPax * 0.6)));
    }
    const recommendedTomorrowPax = Math.max(20, b.activeHajjis + indentDelta);

    return {
      building: b,
      dispatchedPax,
      dispatchedAt: latestInv?.dispatchedAt,
      alarmsRaisedCount,
      buildingAlerts,
      shortagePax,
      shortageSummary,
      emgIn,
      emgOut,
      leftoverPax,
      leftoverReason: latestInv?.leftoverReason,
      leftoverPhotoUrl: latestInv?.leftoverPhotoUrl,
      netConsumedPax,
      wastePct,
      status,
      recommendedTomorrowPax,
      indentDelta,
    };
  });
}
