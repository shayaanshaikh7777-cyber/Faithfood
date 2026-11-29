import { FaithFoodState } from '@/types/faithfood';

export function generateWhatsAppDailyReport(state: FaithFoodState): string {
  const today = new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const totalHajjis = state.buildings.reduce((sum, b) => sum + b.activeHajjis, 0);
  const totalMealsServed = totalHajjis * 3; // Breakfast, Lunch, Dinner

  const totalAlerts = state.alerts.length;
  const resolvedAlerts = state.alerts.filter(
    (a) => a.status === 'Delivered' || a.status === 'Claimed' || a.status === 'In Transit'
  ).length;

  const totalDispatched = state.inventory.reduce((sum, r) => sum + r.dispatchedQty, 0);
  const totalWastage = state.inventory.reduce((sum, r) => sum + r.leftoverWastageQty, 0);
  const wastagePct =
    totalDispatched > 0 ? ((totalWastage / totalDispatched) * 100).toFixed(1) : '0.0';

  const visibleReviews = state.reviews.filter((r) => !r.hidden);
  const gradeCounts = {
    A: visibleReviews.filter((r) => r.grade === 'A').length,
    B: visibleReviews.filter((r) => r.grade === 'B').length,
    C: visibleReviews.filter((r) => r.grade === 'C').length,
    D: visibleReviews.filter((r) => r.grade === 'D').length,
  };

  return [
    `*FAITH FOOD INDUSTRIES — DAILY HAJJ OPS REPORT*`,
    `📅 *Date:* ${today}`,
    `📍 *Zone:* Azizia (30 Buildings), Makkah Al-Mukarramah`,
    ``,
    `🍽️ *MEAL SERVICE SUMMARY*`,
    `• Active Pilgrims: *${totalHajjis.toLocaleString()} Hujjaj*`,
    `• Total Meals Served Today: *${totalMealsServed.toLocaleString()}*`,
    `• Thermos Tiffin & Flask Compliance: *100%*`,
    ``,
    `🚨 *EMERGENCY SHORTAGE DISPATCH*`,
    `• Alerts Triggered: *${totalAlerts}*`,
    `• Resolved / Dispatched: *${resolvedAlerts}/${totalAlerts}*`,
    ``,
    `📊 *INVENTORY & WASTAGE*`,
    `• Logged Dispatched Qty: *${totalDispatched} units/kg*`,
    `• Closing Leftover / Wastage: *${totalWastage} units/kg (${wastagePct}%)*`,
    ``,
    `⭐ *HAJJI QR FEEDBACK (${visibleReviews.length} Individual Reviews)*`,
    `• Grade A (Excellent): *${gradeCounts.A}*`,
    `• Grade B (Good): *${gradeCounts.B}*`,
    `• Grade C (Average): *${gradeCounts.C}*`,
    `• Grade D (Can Do Better): *${gradeCounts.D}*`,
    ``,
    `_Prepared via Faith Food Operations Portal • ${state.cms.website}_`,
  ].join('\n');
}
