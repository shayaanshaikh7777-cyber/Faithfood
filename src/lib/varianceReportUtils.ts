import { BuildingInfo, InventoryRecord, PaxRatios } from '@/types/faithfood';
import { SimpleEmergencyAlert } from '@/hooks/useSimpleAlarms';
import { DEFAULT_PAX_RATIOS } from './seedData';

export type VarianceMealFilter = 'Full Day' | 'Breakfast' | 'Lunch' | 'Dinner';
export type VarianceStatusFilter = 'ALL' | 'SHORTAGE' | 'EXCESS' | 'BALANCED';

export interface BuildingVarianceRow {
  buildingNo: number;
  activeHajjis: number;
  dispatchedPax: number;
  shortagePax: number;
  excessLeftoverPax: number;
  actualConsumedPax: number;
  wastagePct: number;
  alarmsCount: number;
  status: 'SHORTAGE' | 'EXCESS' | 'BALANCED';
}

export interface DayWiseVarianceSummary {
  dateStr: string;
  mealFilter: VarianceMealFilter;
  totalDispatchedPax: number;
  totalShortagePax: number;
  shortageBuildingCount: number;
  totalExcessPax: number;
  excessBuildingCount: number;
  overallWastagePct: number;
  netActualConsumedPax: number;
  rows: BuildingVarianceRow[];
}

export function estimateSimpleAlertPax(
  alert: SimpleEmergencyAlert,
  ratios: PaxRatios = DEFAULT_PAX_RATIOS
): number {
  const qty = Number(alert.total_quantity || 0);
  if (qty <= 0) return 0;
  const item = (alert.item_name || '').toLowerCase();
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
  return Math.max(1, Math.round(qty * 0.5));
}

export function computeDayWiseVarianceReport(params: {
  buildings: BuildingInfo[];
  inventory: InventoryRecord[];
  simpleAlerts: SimpleEmergencyAlert[];
  dateStr: string;
  mealFilter: VarianceMealFilter;
  ratios?: PaxRatios;
}): DayWiseVarianceSummary {
  const { buildings, inventory, simpleAlerts, dateStr, mealFilter, ratios = DEFAULT_PAX_RATIOS } = params;

  const scopedAlerts = simpleAlerts.filter((a) => {
    const aDate = String(a.created_at || '').slice(0, 10);
    if (aDate !== dateStr) return false;
    if (mealFilter !== 'Full Day' && a.meal_type !== mealFilter) return false;
    return true;
  });

  const rows: BuildingVarianceRow[] = buildings.map((b) => {
    const matchingInv = inventory.filter((r) => {
      if (r.buildingNo !== b.buildingNo) return false;
      if (r.date !== dateStr) return false;
      if (mealFilter !== 'Full Day' && r.mealType !== mealFilter) return false;
      return true;
    });

    const dispatchedPax =
      matchingInv.length > 0
        ? matchingInv.reduce((s, r) => s + Number(r.dispatchedQty || 0), 0)
        : b.awayMadinah
        ? 0
        : b.activeHajjis;

    const bldgAlerts = scopedAlerts.filter((a) => a.building_no === b.buildingNo);
    const shortagePax = bldgAlerts.reduce((s, a) => s + estimateSimpleAlertPax(a, ratios), 0);

    const excessLeftoverPax = matchingInv.reduce(
      (s, r) => s + Number(r.leftoverWastageQty || 0) + Number(r.emergencyOutQty || 0),
      0
    );

    const actualConsumedPax = Math.max(0, dispatchedPax + shortagePax - excessLeftoverPax);
    const wastagePct =
      dispatchedPax > 0 ? Number(((excessLeftoverPax / dispatchedPax) * 100).toFixed(1)) : 0;

    const status: BuildingVarianceRow['status'] =
      shortagePax > 0 ? 'SHORTAGE' : excessLeftoverPax > 0 ? 'EXCESS' : 'BALANCED';

    return {
      buildingNo: b.buildingNo,
      activeHajjis: b.awayMadinah ? 0 : b.activeHajjis,
      dispatchedPax,
      shortagePax,
      excessLeftoverPax,
      actualConsumedPax,
      wastagePct,
      alarmsCount: bldgAlerts.length,
      status,
    };
  });

  // Exception-first sort: SHORTAGE first (desc), then EXCESS (desc), then BALANCED (buildingNo asc)
  rows.sort((a, b) => {
    const rank = (s: BuildingVarianceRow['status']) =>
      s === 'SHORTAGE' ? 0 : s === 'EXCESS' ? 1 : 2;
    const rDiff = rank(a.status) - rank(b.status);
    if (rDiff !== 0) return rDiff;
    if (a.status === 'SHORTAGE') return b.shortagePax - a.shortagePax;
    if (a.status === 'EXCESS') return b.excessLeftoverPax - a.excessLeftoverPax;
    return a.buildingNo - b.buildingNo;
  });

  const totalDispatchedPax = rows.reduce((s, r) => s + r.dispatchedPax, 0);
  const totalShortagePax = rows.reduce((s, r) => s + r.shortagePax, 0);
  const shortageBuildingCount = rows.filter((r) => r.status === 'SHORTAGE').length;
  const totalExcessPax = rows.reduce((s, r) => s + r.excessLeftoverPax, 0);
  const excessBuildingCount = rows.filter((r) => r.status === 'EXCESS').length;
  const netActualConsumedPax = rows.reduce((s, r) => s + r.actualConsumedPax, 0);
  const overallWastagePct =
    totalDispatchedPax > 0
      ? Number(((totalExcessPax / totalDispatchedPax) * 100).toFixed(1))
      : 0;

  return {
    dateStr,
    mealFilter,
    totalDispatchedPax,
    totalShortagePax,
    shortageBuildingCount,
    totalExcessPax,
    excessBuildingCount,
    overallWastagePct,
    netActualConsumedPax,
    rows,
  };
}

export async function exportVarianceReportXlsx(summary: DayWiseVarianceSummary): Promise<void> {
  if (typeof window === 'undefined') return;
  const XLSX = await import('xlsx');
  const data = summary.rows.map((r) => ({
    Building: `Bldg #${String(r.buildingNo).padStart(2, '0')}`,
    'Active Hajjis': r.activeHajjis,
    'Dispatched (Pax)': r.dispatchedPax,
    'Shortage (+Pax)': r.shortagePax,
    'Excess / Leftover (-Pax)': r.excessLeftoverPax,
    'Actual Consumed (Pax)': r.actualConsumedPax,
    'Wastage %': `${r.wastagePct}%`,
    Alarms: r.alarmsCount,
    Status:
      r.status === 'SHORTAGE'
        ? `Shortage (+${r.shortagePax} Pax)`
        : r.status === 'EXCESS'
        ? `Excess (-${r.excessLeftoverPax} Pax)`
        : 'Balanced',
  }));

  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Daily Variance');
  XLSX.writeFile(wb, `faithfood-variance-${summary.dateStr}-${summary.mealFilter.replace(/\s+/g, '')}.xlsx`);
}

export function formatVarianceWhatsAppSummary(summary: DayWiseVarianceSummary): string {
  const shortageLines = summary.rows
    .filter((r) => r.status === 'SHORTAGE')
    .map((r) => `  • Bldg #${String(r.buildingNo).padStart(2, '0')}: +${r.shortagePax} Pax (${r.alarmsCount} alarm)`)
    .join('\n');

  const excessLines = summary.rows
    .filter((r) => r.status === 'EXCESS')
    .map((r) => `  • Bldg #${String(r.buildingNo).padStart(2, '0')}: -${r.excessLeftoverPax} Pax (${r.wastagePct}%)`)
    .join('\n');

  return [
    `*FAITH FOOD INDUSTRIES — DAY-WISE VARIANCE REPORT*`,
    `Date: *${summary.dateStr}* (${summary.mealFilter})`,
    `Dispatched: *${summary.totalDispatchedPax} Pax* | Actual Consumed: *${summary.netActualConsumedPax} Pax*`,
    `Total Shortage: *+${summary.totalShortagePax} Pax* (${summary.shortageBuildingCount} Bldgs)`,
    `Total Excess/Leftover: *-${summary.totalExcessPax} Pax* (*${summary.overallWastagePct}%* Wastage)`,
    '',
    `*🔴 Shortage Buildings:*`,
    shortageLines || '  • None (Zero Shortages)',
    '',
    `*🟡 Excess / Leftover Buildings:*`,
    excessLines || '  • None (Zero Excess)',
  ].join('\n');
}
