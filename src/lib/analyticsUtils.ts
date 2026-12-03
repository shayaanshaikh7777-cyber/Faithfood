import {
  BuildingInfo,
  CoverPackageRecord,
  DayOfWeek,
  EmergencyAlert,
  FaithFoodState,
  HajjModeConfig,
  InventoryRecord,
  MealType,
  PaxRatios,
  WeeklyMenu,
} from '@/types/faithfood';
import { DAYS_OF_WEEK, DEFAULT_PAX_RATIOS, getSaudiTimeInfo } from './seedData';
import { estimateAlertShortagePax } from './inventoryUtils';
import { getCoverDateStatus } from './coverImportUtils';
import type { BuildingVarianceRow } from './varianceReportUtils';

export function isBuildingAwayToday(b: BuildingInfo, todayStr: string): boolean {
  if (b.awayMadinah) return true;
  if (b.awayStartDate && b.awayEndDate) {
    return todayStr >= b.awayStartDate && todayStr <= b.awayEndDate;
  }
  return false;
}

export function getEffectiveActiveHajjis(
  b: BuildingInfo,
  coverPackages: CoverPackageRecord[],
  todayStr: string
): number {
  if (isBuildingAwayToday(b, todayStr)) return 0;
  const bCovers = coverPackages.filter((c) => c.buildingNo === b.buildingNo);
  if (bCovers.length > 0) {
    return bCovers
      .filter((c) => getCoverDateStatus(c, todayStr) === 'In Azizia')
      .reduce((sum, c) => sum + Math.max(0, Number(c.groupSize || 0)), 0);
  }
  return Math.max(0, b.activeHajjis);
}

export function getEffectiveHajjMode(state: FaithFoodState, todayStr: string): HajjModeConfig {
  const base: HajjModeConfig = state.hajjMode ?? {
    active: state.minaPauseActive,
    resumePct: state.minaPauseActive ? 0 : 100,
    stayBackByBuilding: {},
  };
  const scheduledActive =
    Boolean(base.startDate && base.endDate && todayStr >= base.startDate && todayStr <= base.endDate);
  return {
    ...base,
    active: base.active || scheduledActive,
  };
}

export function getTomorrowDayName(): DayOfWeek {
  const { day } = getSaudiTimeInfo();
  const idx = DAYS_OF_WEEK.indexOf(day);
  return DAYS_OF_WEEK[(idx + 1) % 7];
}

export function isHighDemandMeal(menu: WeeklyMenu, day: DayOfWeek, meal: MealType): boolean {
  const dishes = menu[day]?.[meal] ?? [];
  return dishes.some((d) => d.demandType === 'High-Demand');
}

export interface TomorrowIndentRow {
  building: BuildingInfo;
  effectiveActiveHajjis: number;
  isAway: boolean;
  attendancePct: number;
  last3DayAvgPax: number;
  menuFactorPct: number;
  shortageCorrectionPax: number;
  suggestedPax: number;
  trays: number;
  degs: number;
  rotiPackets: number;
  teaFlasks: number;
}

export function computeBuildingMealAttendancePct(
  building: BuildingInfo,
  inventory: InventoryRecord[],
  alerts: EmergencyAlert[],
  meal: MealType,
  ratios: PaxRatios
): { attendancePct: number; last3DayAvgPax: number; shortageCorrectionPax: number } {
  const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const records = inventory
    .filter((r) => r.buildingNo === building.buildingNo && r.mealType === meal && new Date(r.date).getTime() >= sevenDaysAgo)
    .slice(0, 7);

  const recentAlerts = alerts.filter(
    (a) =>
      (a.requesterBuilding ?? a.buildingNo) === building.buildingNo &&
      a.mealType === meal &&
      new Date(a.triggeredAt).getTime() >= sevenDaysAgo
  );

  const shortagePaxTotal = recentAlerts.reduce(
    (sum, a) => sum + estimateAlertShortagePax(a, ratios),
    0
  );

  // Default realistic Saudi Hajj meal attendance patterns:
  // Breakfast ~90%, Lunch ~78% (Haram rush), Dinner ~92%
  const defaultPct = meal === 'Lunch' ? 78 : meal === 'Breakfast' ? 90 : 92;

  if (records.length === 0) {
    const avg = Math.round(building.activeHajjis * (defaultPct / 100));
    return {
      attendancePct: defaultPct,
      last3DayAvgPax: avg,
      shortageCorrectionPax: recentAlerts.length > 0 ? Math.min(25, Math.round(shortagePaxTotal * 0.6)) : 0,
    };
  }

  const consumedList = records.map((r) =>
    Math.max(0, r.dispatchedQty + r.emergencyInQty - r.emergencyOutQty - r.leftoverWastageQty)
  );
  const avgConsumed = Math.round(consumedList.reduce((s, v) => s + v, 0) / consumedList.length);
  const pct =
    building.activeHajjis > 0
      ? Math.min(105, Math.max(50, Math.round((avgConsumed / building.activeHajjis) * 100)))
      : defaultPct;

  return {
    attendancePct: pct,
    last3DayAvgPax: avgConsumed,
    shortageCorrectionPax: recentAlerts.length > 0 ? Math.min(30, Math.round(shortagePaxTotal * 0.6)) : 0,
  };
}

export function computeTomorrowIndentRows(
  state: FaithFoodState,
  meal: MealType,
  tomorrowDay: DayOfWeek,
  manualOverrides: Record<number, number> = {},
  todayVarianceRows?: BuildingVarianceRow[]
): TomorrowIndentRow[] {
  const todayStr = new Date().toISOString().slice(0, 10);
  const ratios = state.paxRatios ?? DEFAULT_PAX_RATIOS;
  const hajjMode = getEffectiveHajjMode(state, todayStr);
  const highDemand = isHighDemandMeal(state.menu, tomorrowDay, meal);
  const menuFactorPct = highDemand ? 12 : 0;

  return state.buildings.map((b) => {
    const isAway = isBuildingAwayToday(b, todayStr);
    const effectiveActiveHajjis = getEffectiveActiveHajjis(b, state.coverPackages, todayStr);
    const { attendancePct, last3DayAvgPax, shortageCorrectionPax: invShortage } =
      computeBuildingMealAttendancePct(b, state.inventory, state.alerts, meal, ratios);

    const varRow = todayVarianceRows?.find((v) => v.buildingNo === b.buildingNo);
    const varianceAdjustment = varRow
      ? varRow.shortagePax > 0
        ? Math.min(30, Math.round(varRow.shortagePax * 0.7))
        : varRow.wastagePct > 10 && varRow.excessLeftoverPax > 5
        ? -Math.min(25, Math.round(varRow.excessLeftoverPax * 0.5))
        : 0
      : 0;
    const shortageCorrectionPax = varianceAdjustment !== 0 ? varianceAdjustment : invShortage;

    let calculatedPax = 0;
    if (isAway) {
      calculatedPax = 0;
    } else if (hajjMode.active && hajjMode.resumePct === 0) {
      calculatedPax = hajjMode.stayBackByBuilding[b.buildingNo] ?? 0;
    } else if (hajjMode.active && hajjMode.resumePct === 50) {
      const stayBack = hajjMode.stayBackByBuilding[b.buildingNo] ?? 0;
      calculatedPax = Math.max(stayBack, Math.round(effectiveActiveHajjis * 0.5));
    } else {
      const base = effectiveActiveHajjis * (attendancePct / 100);
      const buffer = base * (menuFactorPct / 100);
      calculatedPax = Math.max(0, Math.round(base + buffer + shortageCorrectionPax));
    }

    const suggestedPax = manualOverrides[b.buildingNo] ?? calculatedPax;
    const trays = Math.ceil(suggestedPax / Math.max(1, ratios.traySabziPax));
    const degs = Math.ceil(suggestedPax / Math.max(1, ratios.degBiryaniPax));
    const rotiPackets = Math.ceil((suggestedPax * 3) / Math.max(1, ratios.packetRotiCount));
    const teaFlasks = Math.ceil(suggestedPax / 25);

    return {
      building: b,
      effectiveActiveHajjis,
      isAway,
      attendancePct,
      last3DayAvgPax,
      menuFactorPct,
      shortageCorrectionPax,
      suggestedPax,
      trays,
      degs,
      rotiPackets,
      teaFlasks,
    };
  });
}

export function generateKitchenWhatsAppSlip(
  rows: TomorrowIndentRow[],
  meal: MealType,
  tomorrowDay: DayOfWeek
): string {
  const totalPax = rows.reduce((s, r) => s + r.suggestedPax, 0);
  const totalTrays = rows.reduce((s, r) => s + r.trays, 0);
  const totalDegs = rows.reduce((s, r) => s + r.degs, 0);
  const totalRotiPkts = rows.reduce((s, r) => s + r.rotiPackets, 0);
  const totalFlasks = rows.reduce((s, r) => s + r.teaFlasks, 0);

  const lines = [
    `*FAITH FOOD INDUSTRIES — 4:00 AM KITCHEN INDENT*`,
    `Day: *${tomorrowDay}* | Meal: *${meal}*`,
    `--------------------------------`,
    `Grand Total: *${totalPax.toLocaleString()} Pax*`,
    `• Sabzi/Korma Trays: *${totalTrays}*`,
    `• Biryani/Rice Degs: *${totalDegs}*`,
    `• Rumali Roti Packets: *${totalRotiPkts}*`,
    `• Tea Flasks: *${totalFlasks}*`,
    `--------------------------------`,
    `*Building-Wise Breakdown:*`,
    ...rows
      .filter((r) => r.suggestedPax > 0)
      .map(
        (r) =>
          `Bldg #${String(r.building.buildingNo).padStart(2, '0')}: *${r.suggestedPax} Pax* (${r.trays}T / ${r.degs}D / ${r.rotiPackets}P)`
      ),
  ];
  return lines.join('\n');
}
