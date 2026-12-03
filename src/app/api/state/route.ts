import { NextRequest, NextResponse } from 'next/server';
import { readServerState, writeServerState } from '@/lib/serverStore';
import { fetchEmergencyAlertsSupabase, fetchSupabaseState, pushSupabaseState, upsertEmergencyAlertSupabase, upsertHajjiReviewsSupabase } from '@/lib/supabase';
import { INITIAL_STATE } from '@/lib/seedData';
import {
  getActiveClaims,
  getAlertClaimedQty,
  getAlertTotalQty,
  isAlertDelivered,
} from '@/lib/alertUtils';
import {
  AlertClaim,
  AlertStatus,
  CmsConfig,
  CoverPackageRecord,
  DayOfWeek,
  EmergencyAlert,
  FaithFoodState,
  HajjModeConfig,
  HajjiReview,
  InventoryRecord,
  MealType,
  PaxRatios,
  ReviewGrade,
  ReviewLanguage,
  StaffMember,
  WeeklyMenu,
} from '@/types/faithfood';
import { recomputeBuildingHeadcounts } from '@/lib/coverImportUtils';

export async function GET() {
  const [supaState, supaAlerts] = await Promise.all([
    fetchSupabaseState(),
    fetchEmergencyAlertsSupabase(),
  ]);
  if (supaState) {
    const merged: FaithFoodState = {
      ...supaState,
      alerts:
        supaAlerts !== null
          ? supaAlerts
          : (supaState.alerts || []).filter((a) => a.id !== 'ALT-1001'),
    };
    writeServerState(merged);
    return NextResponse.json(merged);
  }
  const state = readServerState();
  const cleaned: FaithFoodState = {
    ...state,
    alerts:
      supaAlerts !== null
        ? supaAlerts
        : (state.alerts || []).filter((a) => a.id !== 'ALT-1001'),
  };
  return NextResponse.json(cleaned);
}

type ActionPayload =
  | { type: 'UPDATE_CMS'; cms: CmsConfig }
  | { type: 'UPDATE_MENU'; menu: WeeklyMenu }
  | { type: 'TRIGGER_ALERT'; alert: EmergencyAlert }
  | {
      type: 'CLAIM_ALERT';
      alertId: string;
      claimedByStaffId?: string;
      claimedByBuilding: number;
      claimedByStaff: string;
      claimedByPhone?: string;
      claimedByRole?: string;
      claimedByLat?: number;
      claimedByLng?: number;
      claimedQty: number;
      etaMinutes: number;
    }
  | { type: 'RELEASE_CLAIM'; alertId: string; claimId: string }
  | {
      type: 'ASSIGN_ALERT';
      alertId: string;
      staffId: string;
      staffName: string;
    }
  | { type: 'UPDATE_ALERT_STATUS'; alertId: string; status: AlertStatus }
  | { type: 'UPSERT_INVENTORY'; record: InventoryRecord }
  | { type: 'UPDATE_PAX_RATIOS'; paxRatios: PaxRatios }
  | {
      type: 'DISPATCH_KITCHEN_PAX';
      buildingNo: number;
      mealType: MealType;
      pax: number;
      dispatchedBy?: string;
    }
  | {
      type: 'SUBMIT_REVIEW_BATCH';
      coverId: string;
      buildingNo: number;
      names: string[];
      grade: ReviewGrade;
      description: string;
      language: ReviewLanguage;
      supervisorCode?: string;
      mealType: MealType;
    }
  | { type: 'MODERATE_REVIEW'; reviewId: string; pinned?: boolean; hidden?: boolean }
  | {
      type: 'ASSIGN_STAFF_GPS';
      staffId: string;
      buildingNo: number;
      status: 'Available' | 'Delivering Shortage' | 'At Building';
    }
  | {
      type: 'UPDATE_STAFF_LOCATION';
      staffId: string;
      mapX: number;
      mapY: number;
      lat?: number;
      lng?: number;
      isOnlineDuty?: boolean;
      assignedBuilding?: number;
      batteryPct?: number;
      accuracyMeters?: number;
    }
  | { type: 'UPDATE_BUILDING_COORDS'; buildingNo: number; lat: number; lng: number }
  | { type: 'TOGGLE_MINA_PAUSE'; active: boolean }
  | { type: 'UPDATE_HAJJ_MODE'; hajjMode: HajjModeConfig }
  | {
      type: 'TOGGLE_BUILDING_AWAY';
      buildingNo: number;
      awayMadinah: boolean;
      awayStartDate?: string;
      awayEndDate?: string;
    }
  | {
      type: 'TOGGLE_COVER_AWAY';
      coverId: string;
      awayMadinah: boolean;
      arrivalDate?: string;
      departureDate?: string;
    }
  | {
      type: 'UPDATE_COVER_PACKAGE';
      coverId: string;
      paymentStatus?: '50% Advance' | 'Paid';
      tiffinStatus?: 'Issued' | 'Pending';
    }
  | { type: 'IMPORT_COVER_PACKAGES'; records: CoverPackageRecord[]; replace?: boolean }
  | { type: 'UPSERT_COVER_PACKAGE'; record: CoverPackageRecord }
  | { type: 'DELETE_COVER_PACKAGE'; coverId: string }
  | {
      type: 'TOGGLE_DISH_DEMAND_TYPE';
      day: DayOfWeek;
      meal: MealType;
      dishId: string;
      demandType: 'Regular' | 'High-Demand';
    }
  | { type: 'UPSERT_STAFF'; member: StaffMember }
  | { type: 'TOGGLE_STAFF_ACTIVE'; staffId: string }
  | { type: 'DELETE_STAFF'; staffId: string }
  | { type: 'RESET_DEMO' };

function applyAction(state: FaithFoodState, action: ActionPayload): { state: FaithFoodState; error?: string } {
  switch (action.type) {
    case 'UPDATE_CMS':
      return { state: { ...state, cms: action.cms } };

    case 'UPDATE_MENU':
      return { state: { ...state, menu: action.menu } };

    case 'TRIGGER_ALERT': {
      if (state.alerts.some((a) => a.id === action.alert.id)) {
        return { state };
      }
      return { state: { ...state, alerts: [action.alert, ...state.alerts] } };
    }

    case 'CLAIM_ALERT': {
      const targetAlert = state.alerts.find((a) => a.id === action.alertId);
      if (!targetAlert) {
        return { state, error: 'Alert not found.' };
      }
      if (isAlertDelivered(targetAlert.status)) {
        return { state, error: 'This alert has already been delivered.' };
      }

      const totalQty = getAlertTotalQty(targetAlert);
      const currentClaimed = getAlertClaimedQty(targetAlert);
      const remainingBefore = Math.max(0, totalQty - currentClaimed);
      if (remainingBefore <= 0 || targetAlert.status === 'FULLY_CLAIMED') {
        return {
          state,
          error: `Already fully claimed (${currentClaimed}/${totalQty})!`,
        };
      }

      const qtyToClaim = Math.max(1, Math.min(action.claimedQty, remainingBefore));
      const claimedAt = new Date().toISOString();
      const newClaim: AlertClaim = {
        claim_id: `CLM-${Date.now().toString().slice(-6)}-${Math.random().toString(36).slice(2, 5)}`,
        staff_id: action.claimedByStaffId || `BLDG-${action.claimedByBuilding}`,
        staff_name: action.claimedByStaff,
        staff_phone: action.claimedByPhone || '',
        staff_role: action.claimedByRole || 'Staff',
        staff_building: action.claimedByBuilding,
        staff_lat: action.claimedByLat,
        staff_lng: action.claimedByLng,
        qty: qtyToClaim,
        eta_minutes: action.etaMinutes,
        claimed_at: claimedAt,
        status: 'IN_TRANSIT',
      };

      const alerts = state.alerts.map((a) => {
        if (a.id !== action.alertId) return a;
        const existingClaims = getActiveClaims(a).length > 0 || (a.claims && a.claims.length > 0)
          ? [...(a.claims || getActiveClaims(a))]
          : [];
        const updatedClaims = [...existingClaims, newClaim];
        const newClaimedQty = updatedClaims
          .filter((c) => c.status !== 'RELEASED')
          .reduce((sum, c) => sum + c.qty, 0);
        const newRemaining = Math.max(0, totalQty - newClaimedQty);
        const nextStatus: AlertStatus = newRemaining <= 0 ? 'FULLY_CLAIMED' : 'PARTIALLY_CLAIMED';

        return {
          ...a,
          totalQuantity: totalQty,
          claimedQuantity: newClaimedQty,
          claims: updatedClaims,
          claimedByBuilding: action.claimedByBuilding,
          claimedByStaff: action.claimedByStaff,
          claimedByPhone: action.claimedByPhone,
          claimedByRole: action.claimedByRole,
          claimedQty: newClaimedQty,
          remainingQty: newRemaining,
          etaMinutes: action.etaMinutes,
          claimedAt,
          status: nextStatus,
        };
      });

      return { state: { ...state, alerts } };
    }

    case 'RELEASE_CLAIM': {
      const targetAlert = state.alerts.find((a) => a.id === action.alertId);
      if (!targetAlert) {
        return { state, error: 'Alert not found.' };
      }
      if (isAlertDelivered(targetAlert.status)) {
        return { state, error: 'Alert already delivered.' };
      }

      const totalQty = getAlertTotalQty(targetAlert);
      const alerts = state.alerts.map((a) => {
        if (a.id !== action.alertId) return a;
        const baseClaims = a.claims && a.claims.length > 0 ? a.claims : getActiveClaims(a);
        const updatedClaims = baseClaims.map((c) =>
          c.claim_id === action.claimId ? { ...c, status: 'RELEASED' as const } : c
        );
        const active = updatedClaims.filter((c) => c.status !== 'RELEASED');
        const newClaimedQty = active.reduce((sum, c) => sum + c.qty, 0);
        const newRemaining = Math.max(0, totalQty - newClaimedQty);
        const nextStatus: AlertStatus =
          newClaimedQty <= 0 ? 'UNCLAIMED' : newRemaining <= 0 ? 'FULLY_CLAIMED' : 'PARTIALLY_CLAIMED';
        const latest = active[active.length - 1];

        return {
          ...a,
          totalQuantity: totalQty,
          claimedQuantity: newClaimedQty,
          claims: updatedClaims,
          remainingQty: newRemaining,
          claimedQty: newClaimedQty,
          claimedByStaff: latest?.staff_name,
          claimedByBuilding: latest?.staff_building,
          claimedByPhone: latest?.staff_phone,
          etaMinutes: latest?.eta_minutes,
          claimedAt: latest?.claimed_at,
          status: nextStatus,
        };
      });

      return { state: { ...state, alerts } };
    }

    case 'ASSIGN_ALERT': {
      const alerts = state.alerts.map((a) =>
        a.id === action.alertId
          ? {
              ...a,
              assignedStaffId: action.staffId,
              assignedStaffName: action.staffName,
              status: (a.status === 'UNCLAIMED' || a.status === 'Unclaimed' ? 'Assigned' : a.status) as AlertStatus,
            }
          : a
      );
      const staff = state.staff.map((s) =>
        s.id === action.staffId
          ? { ...s, status: 'Delivering Shortage' as const }
          : s
      );
      return { state: { ...state, alerts, staff } };
    }

    case 'UPDATE_ALERT_STATUS': {
      const targetAlert = state.alerts.find((a) => a.id === action.alertId);
      const markingDelivered = isAlertDelivered(action.status);
      const wasAlreadyDelivered = targetAlert ? isAlertDelivered(targetAlert.status) : false;
      const deliveredAt = markingDelivered ? new Date().toISOString() : undefined;

      const alerts = state.alerts.map((a) => {
        if (a.id !== action.alertId) return a;
        const updatedClaims =
          markingDelivered && a.claims
            ? a.claims.map((c) => (c.status === 'IN_TRANSIT' ? { ...c, status: 'DELIVERED' as const } : c))
            : a.claims;
        return {
          ...a,
          status: markingDelivered ? ('DELIVERED' as AlertStatus) : action.status,
          claims: updatedClaims,
          deliveredAt: deliveredAt ?? a.deliveredAt,
        };
      });

      // 2-Way Inventory Sync on Delivery Confirmation
      let inventory = [...state.inventory];
      if (targetAlert && markingDelivered && !wasAlreadyDelivered) {
        const today = new Date().toISOString().slice(0, 10);
        const upsertTransfer = (bldgNo: number, deltaIn: number, deltaOut: number) => {
          const idx = inventory.findIndex(
            (r) => r.buildingNo === bldgNo && r.mealType === targetAlert.mealType
          );
          if (idx >= 0) {
            inventory[idx] = {
              ...inventory[idx],
              emergencyInQty: inventory[idx].emergencyInQty + deltaIn,
              emergencyOutQty: inventory[idx].emergencyOutQty + deltaOut,
            };
          } else {
            const b = state.buildings.find((x) => x.buildingNo === bldgNo);
            inventory = [
              {
                buildingNo: bldgNo,
                mealType: targetAlert.mealType,
                date: today,
                activeHajjis: b?.activeHajjis || 160,
                dispatchedQty: Math.round((b?.activeHajjis || 160) * 0.35),
                emergencyInQty: deltaIn,
                emergencyOutQty: deltaOut,
                leftoverWastageQty: 2,
                unit: targetAlert.unit || 'pcs',
              },
              ...inventory,
            ];
          }
        };

        const activeClaims = getActiveClaims(targetAlert);
        if (activeClaims.length > 0) {
          for (const claim of activeClaims) {
            upsertTransfer(targetAlert.buildingNo, claim.qty, 0);
            if (claim.staff_building) {
              upsertTransfer(claim.staff_building, 0, claim.qty);
            }
          }
        } else if (targetAlert.claimedByBuilding && targetAlert.claimedQty) {
          upsertTransfer(targetAlert.buildingNo, targetAlert.claimedQty, 0);
          upsertTransfer(targetAlert.claimedByBuilding, 0, targetAlert.claimedQty);
        }
      }

      return { state: { ...state, alerts, inventory } };
    }

    case 'UPSERT_INVENTORY': {
      const idx = state.inventory.findIndex(
        (r) =>
          r.buildingNo === action.record.buildingNo &&
          r.mealType === action.record.mealType &&
          r.date === action.record.date
      );
      const inventory = [...state.inventory];
      if (idx >= 0) {
        inventory[idx] = {
          ...inventory[idx],
          ...action.record,
          emergencyInQty: action.record.emergencyInQty || inventory[idx].emergencyInQty,
          emergencyOutQty: action.record.emergencyOutQty || inventory[idx].emergencyOutQty,
        };
      } else {
        inventory.unshift(action.record);
      }
      return { state: { ...state, inventory } };
    }

    case 'UPDATE_PAX_RATIOS':
      return { state: { ...state, paxRatios: action.paxRatios } };

    case 'DISPATCH_KITCHEN_PAX': {
      const today = new Date().toISOString().slice(0, 10);
      const idx = state.inventory.findIndex(
        (r) =>
          r.buildingNo === action.buildingNo &&
          r.mealType === action.mealType &&
          r.date === today
      );
      const inventory = [...state.inventory];
      const nowIso = new Date().toISOString();
      if (idx >= 0) {
        inventory[idx] = {
          ...inventory[idx],
          dispatchedQty: action.pax,
          unit: 'Pax',
          dispatchedAt: nowIso,
          dispatchedBy: action.dispatchedBy,
        };
      } else {
        const b = state.buildings.find((x) => x.buildingNo === action.buildingNo);
        inventory.unshift({
          buildingNo: action.buildingNo,
          mealType: action.mealType,
          date: today,
          activeHajjis: b?.activeHajjis || 160,
          dispatchedQty: action.pax,
          emergencyInQty: 0,
          emergencyOutQty: 0,
          leftoverWastageQty: 0,
          unit: 'Pax',
          dispatchedAt: nowIso,
          dispatchedBy: action.dispatchedBy,
        });
      }
      return { state: { ...state, inventory } };
    }

    case 'SUBMIT_REVIEW_BATCH': {
      const normalizedCover = action.coverId.trim().toUpperCase();
      const duplicate = state.reviews.some(
        (r) =>
          r.coverId.trim().toUpperCase() === normalizedCover &&
          r.mealType === action.mealType
      );
      if (duplicate) {
        return {
          state,
          error: `Cover ID ${normalizedCover} has already submitted feedback for ${action.mealType} today.`,
        };
      }

      const now = new Date().toISOString();
      const cleanNames = action.names.map((n) => n.trim()).filter(Boolean);
      const splitReviews: HajjiReview[] = cleanNames.map((personName, idx) => ({
        id: `REV-${Date.now()}-${idx + 1}-${Math.random().toString(36).slice(2, 5)}`,
        coverId: normalizedCover,
        buildingNo: action.buildingNo,
        personName,
        personIndex: idx + 1,
        totalPersonsInCover: cleanNames.length,
        grade: action.grade,
        description: action.description.trim(),
        language: action.language,
        supervisorCode: action.supervisorCode || undefined,
        mealType: action.mealType,
        createdAt: now,
        pinned: false,
        hidden: false,
      }));

      return {
        state: {
          ...state,
          reviews: [...splitReviews, ...state.reviews],
        },
      };
    }

    case 'MODERATE_REVIEW': {
      const reviews = state.reviews.map((r) =>
        r.id === action.reviewId
          ? {
              ...r,
              pinned: action.pinned !== undefined ? action.pinned : r.pinned,
              hidden: action.hidden !== undefined ? action.hidden : r.hidden,
            }
          : r
      );
      return { state: { ...state, reviews } };
    }

    case 'ASSIGN_STAFF_GPS': {
      const building = state.buildings.find((b) => b.buildingNo === action.buildingNo);
      const staff = state.staff.map((s) =>
        s.id === action.staffId
          ? {
              ...s,
              assignedBuilding: action.buildingNo,
              status: action.status,
              lastSeen: 'Just now',
              mapX: building ? building.latOffset : s.mapX,
              mapY: building ? building.lngOffset : s.mapY,
            }
          : s
      );
      return { state: { ...state, staff } };
    }

    case 'UPDATE_STAFF_LOCATION': {
      const staff = state.staff.map((s) =>
        s.id === action.staffId
          ? {
              ...s,
              mapX: Math.max(5, Math.min(95, action.mapX)),
              mapY: Math.max(5, Math.min(95, action.mapY)),
              lat: action.lat ?? s.lat,
              lng: action.lng ?? s.lng,
              isOnlineDuty: action.isOnlineDuty ?? s.isOnlineDuty ?? true,
              assignedBuilding: action.assignedBuilding ?? s.assignedBuilding,
              batteryPct: action.batteryPct ?? s.batteryPct,
              accuracyMeters: action.accuracyMeters ?? s.accuracyMeters,
              lastSeen: action.isOnlineDuty === false ? 'Offline' : 'Live • Just now',
              updatedAt: new Date().toISOString(),
            }
          : s
      );
      return { state: { ...state, staff } };
    }

    case 'UPDATE_BUILDING_COORDS': {
      const buildings = state.buildings.map((b) =>
        b.buildingNo === action.buildingNo
          ? { ...b, lat: action.lat, lng: action.lng }
          : b
      );
      return { state: { ...state, buildings } };
    }

    case 'TOGGLE_MINA_PAUSE':
      return {
        state: {
          ...state,
          minaPauseActive: action.active,
          hajjMode: {
            active: action.active,
            startDate: state.hajjMode?.startDate,
            endDate: state.hajjMode?.endDate,
            resumePct: action.active ? 0 : 100,
            stayBackByBuilding: state.hajjMode?.stayBackByBuilding ?? {},
          },
        },
      };

    case 'UPDATE_HAJJ_MODE':
      return {
        state: {
          ...state,
          hajjMode: action.hajjMode,
          minaPauseActive: action.hajjMode.active && action.hajjMode.resumePct < 100,
        },
      };

    case 'TOGGLE_BUILDING_AWAY': {
      const buildings = state.buildings.map((b) =>
        b.buildingNo === action.buildingNo
          ? {
              ...b,
              awayMadinah: action.awayMadinah,
              awayStartDate: action.awayStartDate,
              awayEndDate: action.awayEndDate,
            }
          : b
      );
      return { state: { ...state, buildings } };
    }

    case 'TOGGLE_COVER_AWAY': {
      const coverPackages = state.coverPackages.map((c) =>
        c.coverId === action.coverId
          ? {
              ...c,
              awayMadinah: action.awayMadinah,
              arrivalDate: action.arrivalDate ?? c.arrivalDate,
              departureDate: action.departureDate ?? c.departureDate,
            }
          : c
      );
      const buildings = recomputeBuildingHeadcounts(state.buildings, coverPackages);
      return { state: { ...state, coverPackages, buildings } };
    }

    case 'UPDATE_COVER_PACKAGE': {
      const coverPackages = state.coverPackages.map((c) =>
        c.coverId === action.coverId
          ? {
              ...c,
              paymentStatus: action.paymentStatus ?? c.paymentStatus,
              tiffinStatus: action.tiffinStatus ?? c.tiffinStatus,
            }
          : c
      );
      return { state: { ...state, coverPackages } };
    }

    case 'IMPORT_COVER_PACKAGES': {
      const map = new Map<string, CoverPackageRecord>();
      if (!action.replace) {
        state.coverPackages.forEach((c) => map.set(c.coverId, c));
      }
      action.records.forEach((c) => map.set(c.coverId, c));
      const coverPackages = Array.from(map.values());
      const buildings = recomputeBuildingHeadcounts(state.buildings, coverPackages);
      return { state: { ...state, coverPackages, buildings } };
    }

    case 'UPSERT_COVER_PACKAGE': {
      const idx = state.coverPackages.findIndex((c) => c.coverId === action.record.coverId);
      const coverPackages = [...state.coverPackages];
      if (idx >= 0) {
        coverPackages[idx] = action.record;
      } else {
        coverPackages.unshift(action.record);
      }
      const buildings = recomputeBuildingHeadcounts(state.buildings, coverPackages);
      return { state: { ...state, coverPackages, buildings } };
    }

    case 'DELETE_COVER_PACKAGE': {
      const coverPackages = state.coverPackages.filter((c) => c.coverId !== action.coverId);
      const buildings = recomputeBuildingHeadcounts(state.buildings, coverPackages);
      return { state: { ...state, coverPackages, buildings } };
    }

    case 'TOGGLE_DISH_DEMAND_TYPE': {
      const dayMenu = state.menu[action.day];
      if (!dayMenu) return { state };
      const mealList = (dayMenu[action.meal] || []).map((d) =>
        d.id === action.dishId ? { ...d, demandType: action.demandType } : d
      );
      return {
        state: {
          ...state,
          menu: {
            ...state.menu,
            [action.day]: {
              ...dayMenu,
              [action.meal]: mealList,
            },
          },
        },
      };
    }

    case 'UPSERT_STAFF': {
      const idx = state.staff.findIndex((s) => s.id === action.member.id);
      const staff = [...state.staff];
      if (idx >= 0) {
        staff[idx] = action.member;
      } else {
        staff.unshift(action.member);
      }
      return { state: { ...state, staff } };
    }

    case 'TOGGLE_STAFF_ACTIVE': {
      const staff = state.staff.map((s) =>
        s.id === action.staffId ? { ...s, active: !s.active } : s
      );
      return { state: { ...state, staff } };
    }

    case 'DELETE_STAFF': {
      const staff = state.staff.filter((s) => s.id !== action.staffId);
      return { state: { ...state, staff } };
    }

    case 'RESET_DEMO':
      return { state: structuredClone(INITIAL_STATE) };

    default:
      return { state };
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as ActionPayload | { type: 'SYNC_BATCH'; actions: ActionPayload[] };
    const [supaState, supaAlerts] = await Promise.all([
      fetchSupabaseState(),
      fetchEmergencyAlertsSupabase(),
    ]);
    const baseState = supaState || readServerState();
    let current: FaithFoodState = {
      ...baseState,
      alerts:
        supaAlerts !== null
          ? supaAlerts
          : (baseState.alerts || []).filter((a) => a.id !== 'ALT-1001'),
    };

    if (body.type === 'SYNC_BATCH') {
      for (const act of body.actions) {
        const res = applyAction(current, act);
        if (!res.error) {
          current = res.state;
        }
      }
      const saved = writeServerState(current);
      await pushSupabaseState(saved);
      return NextResponse.json(saved);
    }

    const res = applyAction(current, body);
    if (res.error) {
      return NextResponse.json({ error: res.error }, { status: 409 });
    }
    const saved = writeServerState(res.state);
    await pushSupabaseState(saved);

    // Sync emergency_alerts table row for real-time postgres_changes
    if (
      body.type === 'TRIGGER_ALERT' ||
      body.type === 'CLAIM_ALERT' ||
      body.type === 'RELEASE_CLAIM' ||
      body.type === 'ASSIGN_ALERT' ||
      body.type === 'UPDATE_ALERT_STATUS'
    ) {
      const alertId = body.type === 'TRIGGER_ALERT' ? body.alert.id : body.alertId;
      const updatedAlert = saved.alerts.find((a) => a.id === alertId);
      if (updatedAlert) {
        const upRes = await upsertEmergencyAlertSupabase(updatedAlert);
        if (!upRes.ok) {
          return NextResponse.json(
            { error: `Supabase emergency_alerts sync failed: ${upRes.error}` },
            { status: 500 }
          );
        }
      }
    }

    if (body.type === 'SUBMIT_REVIEW_BATCH') {
      const normalized = body.coverId.trim().toUpperCase();
      const inserted = saved.reviews.filter(
        (r) => r.coverId.trim().toUpperCase() === normalized && r.mealType === body.mealType
      );
      if (inserted.length > 0) {
        await upsertHajjiReviewsSupabase(inserted);
      }
    }

    return NextResponse.json(saved);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Invalid request' },
      { status: 400 }
    );
  }
}
