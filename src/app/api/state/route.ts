import { NextRequest, NextResponse } from 'next/server';
import { readServerState, writeServerState } from '@/lib/serverStore';
import { fetchSupabaseState, pushSupabaseState } from '@/lib/supabase';
import { INITIAL_STATE } from '@/lib/seedData';
import {
  AlertStatus,
  CmsConfig,
  EmergencyAlert,
  FaithFoodState,
  HajjiReview,
  InventoryRecord,
  MealType,
  ReviewGrade,
  ReviewLanguage,
  StaffMember,
  WeeklyMenu,
} from '@/types/faithfood';

export async function GET() {
  const supaState = await fetchSupabaseState();
  if (supaState) {
    writeServerState(supaState);
    return NextResponse.json(supaState);
  }
  const state = readServerState();
  return NextResponse.json(state);
}

type ActionPayload =
  | { type: 'UPDATE_CMS'; cms: CmsConfig }
  | { type: 'UPDATE_MENU'; menu: WeeklyMenu }
  | { type: 'TRIGGER_ALERT'; alert: EmergencyAlert }
  | {
      type: 'CLAIM_ALERT';
      alertId: string;
      claimedByBuilding: number;
      claimedByStaff: string;
      claimedByPhone?: string;
      claimedByRole?: string;
      claimedQty: number;
      etaMinutes: number;
    }
  | {
      type: 'ASSIGN_ALERT';
      alertId: string;
      staffId: string;
      staffName: string;
    }
  | { type: 'UPDATE_ALERT_STATUS'; alertId: string; status: AlertStatus }
  | { type: 'UPSERT_INVENTORY'; record: InventoryRecord }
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
    }
  | { type: 'UPDATE_BUILDING_COORDS'; buildingNo: number; lat: number; lng: number }
  | { type: 'TOGGLE_MINA_PAUSE'; active: boolean }
  | {
      type: 'UPDATE_COVER_PACKAGE';
      coverId: string;
      paymentStatus?: '50% Advance' | 'Paid';
      tiffinStatus?: 'Issued' | 'Pending';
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

    case 'TRIGGER_ALERT':
      return { state: { ...state, alerts: [action.alert, ...state.alerts] } };

    case 'CLAIM_ALERT': {
      const targetAlert = state.alerts.find((a) => a.id === action.alertId);
      if (!targetAlert) {
        return { state, error: 'Alert not found.' };
      }
      // Optimistic lock: prevent race condition where two staff claim the same alert
      if (targetAlert.status !== 'Unclaimed') {
        return {
          state,
          error: `Already claimed by ${targetAlert.claimedByStaff || 'another staff member'}!`,
        };
      }

      const claimedAt = new Date().toISOString();
      const alerts = state.alerts.map((a) => {
        if (a.id !== action.alertId) return a;
        const remaining = Math.max(0, a.remainingQty - action.claimedQty);
        return {
          ...a,
          claimedByBuilding: action.claimedByBuilding,
          claimedByStaff: action.claimedByStaff,
          claimedByPhone: action.claimedByPhone,
          claimedByRole: action.claimedByRole,
          claimedQty: (a.claimedQty || 0) + action.claimedQty,
          remainingQty: remaining,
          etaMinutes: action.etaMinutes,
          claimedAt,
          status: 'Claimed' as AlertStatus,
        };
      });

      // Auto-update Emergency Transfers In (+) and Out (-) in inventory ledger
      let inventory = [...state.inventory];
      if (targetAlert) {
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
                unit: 'kg',
              },
              ...inventory,
            ];
          }
        };
        upsertTransfer(targetAlert.buildingNo, action.claimedQty, 0);
        upsertTransfer(action.claimedByBuilding, 0, action.claimedQty);
      }

      return { state: { ...state, alerts, inventory } };
    }

    case 'ASSIGN_ALERT': {
      const alerts = state.alerts.map((a) =>
        a.id === action.alertId
          ? {
              ...a,
              assignedStaffId: action.staffId,
              assignedStaffName: action.staffName,
              status: (a.status === 'Unclaimed' || a.status === 'Claimed' ? 'Assigned' : a.status) as AlertStatus,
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
      const deliveredAt = action.status === 'Delivered' ? new Date().toISOString() : undefined;
      const alerts = state.alerts.map((a) =>
        a.id === action.alertId
          ? { ...a, status: action.status, deliveredAt: deliveredAt ?? a.deliveredAt }
          : a
      );
      return { state: { ...state, alerts } };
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
        inventory[idx] = action.record;
      } else {
        inventory.unshift(action.record);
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
              lastSeen: action.isOnlineDuty === false ? 'Offline' : 'Live • Just now',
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
      return { state: { ...state, minaPauseActive: action.active } };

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
    let current = (await fetchSupabaseState()) || readServerState();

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
    return NextResponse.json(saved);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Invalid request' },
      { status: 400 }
    );
  }
}
