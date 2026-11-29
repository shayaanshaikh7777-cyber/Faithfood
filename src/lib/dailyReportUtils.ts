import { FaithFoodState, HajjiReview } from '@/types/faithfood';
import { getActiveClaims, isAlertDelivered } from './alertUtils';
import { computeTomorrowIndentRows, getEffectiveActiveHajjis, getTomorrowDayName } from './analyticsUtils';

export interface DailyExecutiveReport {
  dateStr: string;
  executiveSnapshot: {
    totalActiveHajjis: number;
    breakfastPax: number;
    lunchPax: number;
    dinnerPax: number;
    totalMealsDispatched: number;
    overallWastagePct: string;
  };
  redFlagBuildings: {
    topShortageBuildings: Array<{ buildingNo: number; alarmsCount: number }>;
    highWastageBuildings: Array<{ buildingNo: number; wastePct: number; reason?: string }>;
  };
  emergencySla: {
    totalAlarms: number;
    avgDeliveryLabel: string;
    delayedCount: number;
    starStaff: { name: string; count: number } | null;
  };
  reviewScorecard: {
    totalReviews: number;
    grades: Record<'A' | 'B' | 'C' | 'D', number>;
    urgentFollowUps: HajjiReview[];
  };
  tomorrowIndentPreview: {
    tomorrowDay: string;
    totalPax: number;
    trays: number;
    degs: number;
    rotiPackets: number;
  };
}

export function compileDailyExecutiveReport(
  state: FaithFoodState,
  dateStr: string
): DailyExecutiveReport {
  const totalActiveHajjis = state.buildings.reduce(
    (s, b) => s + getEffectiveActiveHajjis(b, state.coverPackages, dateStr),
    0
  );

  const dayInv = state.inventory.filter((r) => r.date === dateStr);
  const sumMeal = (meal: 'Breakfast' | 'Lunch' | 'Dinner') => {
    const recs = dayInv.filter((r) => r.mealType === meal);
    return recs.length > 0 ? recs.reduce((s, r) => s + r.dispatchedQty, 0) : totalActiveHajjis;
  };

  const breakfastPax = sumMeal('Breakfast');
  const lunchPax = sumMeal('Lunch');
  const dinnerPax = sumMeal('Dinner');
  const totalMealsDispatched = breakfastPax + lunchPax + dinnerPax;

  const totalInvDispatched = dayInv.reduce((s, r) => s + r.dispatchedQty, 0);
  const totalInvLeftover = dayInv.reduce((s, r) => s + r.leftoverWastageQty, 0);
  const overallWastagePct =
    totalInvDispatched > 0 ? ((totalInvLeftover / totalInvDispatched) * 100).toFixed(1) : '0.0';

  const dayAlerts = state.alerts.filter((a) => a.triggeredAt.slice(0, 10) === dateStr);
  const alarmCountMap: Record<number, number> = {};
  dayAlerts.forEach((a) => {
    const bNo = a.requesterBuilding ?? a.buildingNo;
    alarmCountMap[bNo] = (alarmCountMap[bNo] || 0) + 1;
  });
  const topShortageBuildings = Object.entries(alarmCountMap)
    .map(([b, count]) => ({ buildingNo: Number(b), alarmsCount: count }))
    .sort((a, b) => b.alarmsCount - a.alarmsCount)
    .slice(0, 5);

  const highWastageBuildings = dayInv
    .filter((r) => r.dispatchedQty > 0 && (r.leftoverWastageQty / r.dispatchedQty) * 100 > 15)
    .map((r) => ({
      buildingNo: r.buildingNo,
      wastePct: Number(((r.leftoverWastageQty / r.dispatchedQty) * 100).toFixed(1)),
      reason: r.leftoverReason,
    }))
    .sort((a, b) => b.wastePct - a.wastePct);

  const deliveredAlerts = dayAlerts.filter((a) => isAlertDelivered(a.status) && a.deliveredAt);
  const avgSec =
    deliveredAlerts.length > 0
      ? Math.round(
          deliveredAlerts.reduce(
            (sum, a) =>
              sum + Math.max(1, (new Date(a.deliveredAt!).getTime() - new Date(a.triggeredAt).getTime()) / 1000),
            0
          ) / deliveredAlerts.length
        )
      : 0;
  const avgDeliveryLabel =
    avgSec > 0 ? `${Math.floor(avgSec / 60)}m ${avgSec % 60}s` : 'N/A';

  let delayedCount = 0;
  const staffTransferCounts: Record<string, number> = {};
  dayAlerts.forEach((a) => {
    const claims = getActiveClaims(a);
    claims.forEach((c) => {
      staffTransferCounts[c.staff_name] = (staffTransferCounts[c.staff_name] || 0) + 1;
      const etaEnd = new Date(c.claimed_at).getTime() + c.eta_minutes * 60000;
      const resolvedMs = a.deliveredAt ? new Date(a.deliveredAt).getTime() : Date.now();
      if (resolvedMs > etaEnd) delayedCount += 1;
    });
  });

  const starEntry = Object.entries(staffTransferCounts).sort((a, b) => b[1] - a[1])[0];
  const starStaff = starEntry ? { name: starEntry[0], count: starEntry[1] } : null;

  const dayReviews = state.reviews.filter((r) => !r.hidden && r.createdAt.slice(0, 10) === dateStr);
  const reviewPool = dayReviews.length > 0 ? dayReviews : state.reviews.filter((r) => !r.hidden);
  const grades = {
    A: reviewPool.filter((r) => r.grade === 'A').length,
    B: reviewPool.filter((r) => r.grade === 'B').length,
    C: reviewPool.filter((r) => r.grade === 'C').length,
    D: reviewPool.filter((r) => r.grade === 'D').length,
  };
  const urgentFollowUps = reviewPool.filter((r) => r.grade === 'C' || r.grade === 'D');

  const tomorrowDay = getTomorrowDayName();
  const indentRows = computeTomorrowIndentRows(state, 'Lunch', tomorrowDay);
  const tomorrowIndentPreview = {
    tomorrowDay,
    totalPax: indentRows.reduce((s, r) => s + r.suggestedPax, 0),
    trays: indentRows.reduce((s, r) => s + r.trays, 0),
    degs: indentRows.reduce((s, r) => s + r.degs, 0),
    rotiPackets: indentRows.reduce((s, r) => s + r.rotiPackets, 0),
  };

  return {
    dateStr,
    executiveSnapshot: {
      totalActiveHajjis,
      breakfastPax,
      lunchPax,
      dinnerPax,
      totalMealsDispatched,
      overallWastagePct,
    },
    redFlagBuildings: {
      topShortageBuildings,
      highWastageBuildings,
    },
    emergencySla: {
      totalAlarms: dayAlerts.length,
      avgDeliveryLabel,
      delayedCount,
      starStaff,
    },
    reviewScorecard: {
      totalReviews: reviewPool.length,
      grades,
      urgentFollowUps,
    },
    tomorrowIndentPreview,
  };
}

export function formatExecutiveWhatsAppReport(
  report: DailyExecutiveReport,
  brandName: string
): string {
  const { executiveSnapshot, redFlagBuildings, emergencySla, reviewScorecard, tomorrowIndentPreview } =
    report;
  return [
    `*${brandName.toUpperCase()} — DAILY EXECUTIVE REPORT*`,
    `📅 *Date:* ${report.dateStr}`,
    `📍 *30 Azizia Buildings, Makkah*`,
    ``,
    `📊 *1. EXECUTIVE SNAPSHOT*`,
    `• Active Hajjis: *${executiveSnapshot.totalActiveHajjis.toLocaleString()}*`,
    `• Dispatched Today: *${executiveSnapshot.totalMealsDispatched.toLocaleString()} Meals* (B:${executiveSnapshot.breakfastPax} / L:${executiveSnapshot.lunchPax} / D:${executiveSnapshot.dinnerPax})`,
    `• Overall Wastage: *${executiveSnapshot.overallWastagePct}%*`,
    ``,
    `🚩 *2. RED-FLAG BUILDINGS*`,
    `• Top Shortage: ${
      redFlagBuildings.topShortageBuildings.length > 0
        ? redFlagBuildings.topShortageBuildings
            .map((b) => `Bldg #${b.buildingNo} (${b.alarmsCount} alarms)`)
            .join(', ')
        : 'None'
    }`,
    `• High Wastage (>15%): ${
      redFlagBuildings.highWastageBuildings.length > 0
        ? redFlagBuildings.highWastageBuildings
            .map((b) => `Bldg #${b.buildingNo} (${b.wastePct}%${b.reason ? ` - ${b.reason}` : ''})`)
            .join(', ')
        : 'None'
    }`,
    ``,
    `🚨 *3. EMERGENCY DISPATCH SLA*`,
    `• Alarms Raised: *${emergencySla.totalAlarms}* | Avg Delivery: *${emergencySla.avgDeliveryLabel}* | Delayed: *${emergencySla.delayedCount}*`,
    `• ⭐ Star Staff: *${emergencySla.starStaff ? `${emergencySla.starStaff.name} (${emergencySla.starStaff.count} transfers)` : 'N/A'}*`,
    ``,
    `⭐ *4. HAJJI REVIEW SCORECARD (${reviewScorecard.totalReviews})*`,
    `• A: *${reviewScorecard.grades.A}* | B: *${reviewScorecard.grades.B}* | C: *${reviewScorecard.grades.C}* | D: *${reviewScorecard.grades.D}*`,
    `• Urgent Follow-Ups (C/D): *${reviewScorecard.urgentFollowUps.length}*`,
    ``,
    `🍳 *5. TOMORROW'S INDENT PREVIEW (${tomorrowIndentPreview.tomorrowDay} Lunch)*`,
    `• *${tomorrowIndentPreview.totalPax.toLocaleString()} Pax* (${tomorrowIndentPreview.trays} Trays • ${tomorrowIndentPreview.degs} Degs • ${tomorrowIndentPreview.rotiPackets} Roti Pkts)`,
  ].join('\n');
}

export function generateExecutiveCsv(state: FaithFoodState, dateStr: string): string {
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines: string[] = [];

  lines.push('SECTION,BUILDING,MEAL_OR_GRADE,QTY_OR_COVER,DETAIL,STATUS_OR_REASON');
  state.buildings.forEach((b) => {
    const rec = state.inventory.find((r) => r.buildingNo === b.buildingNo && r.date === dateStr);
    lines.push(
      [
        'INVENTORY',
        b.buildingNo,
        rec?.mealType ?? 'Lunch',
        rec?.dispatchedQty ?? b.activeHajjis,
        `Leftover: ${rec?.leftoverWastageQty ?? 0} Pax`,
        rec?.leftoverReason ?? 'Balanced',
      ]
        .map(esc)
        .join(',')
    );
  });

  state.alerts
    .filter((a) => a.triggeredAt.slice(0, 10) === dateStr)
    .forEach((a) => {
      lines.push(
        ['EMERGENCY_ALERT', a.buildingNo, a.mealType, a.shortageQty, a.itemName, a.status]
          .map(esc)
          .join(',')
      );
    });

  state.reviews
    .filter((r) => !r.hidden)
    .forEach((r) => {
      lines.push(
        ['HAJJI_REVIEW', r.buildingNo, r.grade, r.coverId, `${r.personName}: ${r.description}`, r.mealType]
          .map(esc)
          .join(',')
      );
    });

  return lines.join('\n');
}
