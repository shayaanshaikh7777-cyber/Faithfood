'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { AlertTriangle, Lock, MapPin, Mic, Truck, VolumeX, X } from 'lucide-react';
import { useFaithFood } from '@/context/FaithFoodContext';
import { alarmEngine, emergencySiren } from '@/lib/alarmEngine';
import { haversineMeters } from '@/lib/seedData';
import {
  getActiveClaims,
  getAlertClaimedQty,
  getAlertRemainingQty,
  getAlertTotalQty,
  getMySentAlertIds,
  isAlertDelivered,
  isMyOwnAlert,
  isStaffInActiveWave,
  shouldAlertRing,
} from '@/lib/alertUtils';

const STAFF_SESSION_KEY = 'ffi_staff_session_id_v1';
const DISMISSED_ALARM_KEY = 'dismissed_alarm_ids';

function loadDismissedAlarmIds(): string[] {
  if (typeof sessionStorage === 'undefined') return [];
  try {
    const raw = sessionStorage.getItem(DISMISSED_ALARM_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? Array.from(new Set(parsed.map(String))) : [];
  } catch {
    return [];
  }
}

function saveDismissedAlarmIds(ids: string[]) {
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.setItem(DISMISSED_ALARM_KEY, JSON.stringify(Array.from(new Set(ids))));
  } catch {
    // ignore storage errors
  }
}

export function EmergencyAlarmOverlay() {
  const { state, dispatchAction } = useFaithFood();
  const pathname = usePathname();
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const [sirenMuted, setSirenMuted] = useState(false);
  const [nowMs, setNowMs] = useState<number>(0);

  const [claimBuilding, setClaimBuilding] = useState<number>(1);
  const [claimStaff, setClaimStaff] = useState<string>('Building Supervisor');
  const [claimQty, setClaimQty] = useState<number | null>(null);
  const [etaMinutes, setEtaMinutes] = useState<number>(5);
  const [submitting, setSubmitting] = useState(false);

  // Tick every 1s for Wave 1 (0-20s) -> Wave 2 (20s+) & Overdue ETA detection
  useEffect(() => {
    Promise.resolve().then(() => {
      setNowMs(Date.now());
      setDismissedIds(loadDismissedAlarmIds());
    });
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const persistDismissAlert = (alertId: string) => {
    setDismissedIds((prev) => {
      const next = Array.from(new Set([...prev, alertId]));
      saveDismissedAlarmIds(next);
      return next;
    });
  };

  const currentStaff = useMemo(() => {
    if (typeof sessionStorage === 'undefined') return null;
    const savedId = sessionStorage.getItem(STAFF_SESSION_KEY);
    return savedId ? state.staff.find((s) => s.id === savedId && s.active) || null : null;
  }, [state.staff]);

  const isStaffScreen = pathname?.startsWith('/staff');
  const isAdminScreen = pathname?.startsWith('/admin') || pathname?.startsWith('/operations');

  const matchingAlerts = useMemo(() => {
    if (!isStaffScreen && !isAdminScreen) return [];
    if (nowMs === 0) return [];
    const mySentIds = getMySentAlertIds();
    const userIdentity = currentStaff
      ? {
          staffId: currentStaff.id,
          phone: currentStaff.phone,
          building: currentStaff.assignedBuilding,
        }
      : null;

    return state.alerts
      .map((alert) => {
        if (isAlertDelivered(alert.status)) return null;
        if (dismissedIds.includes(alert.id)) return null;

        const remaining = getAlertRemainingQty(alert);
        const activeClaims = getActiveClaims(alert);
        const overdueClaims = activeClaims.filter(
          (c) =>
            c.status === 'IN_TRANSIT' &&
            nowMs > 0 &&
            nowMs > new Date(c.claimed_at).getTime() + c.eta_minutes * 60000
        );

        // 1. SENDER EXCLUSION & STALE/FULFILLED GUARD
        if (isStaffScreen && currentStaff) {
          if (isMyOwnAlert(alert, userIdentity, mySentIds)) return null;

          // Check if this staff member already has an active IN_TRANSIT claim
          const myActiveClaim = activeClaims.find(
            (c) => c.staff_id === currentStaff.id && c.status === 'IN_TRANSIT'
          );
          const isMyClaimOverdue = overdueClaims.some((c) => c.staff_id === currentStaff.id);

          // If I already claimed and it's NOT overdue, keep my siren silent
          if (myActiveClaim && !isMyClaimOverdue) return null;

          // Strictly block ringing for fulfilled, delivered, >2h stale, or own alerts
          if (!isMyClaimOverdue && !shouldAlertRing(alert, userIdentity, nowMs, mySentIds)) {
            return null;
          }

          // Smart Wave Routing (0-20s top 5 nearest with stock + Central Kitchen; 20s+ all active)
          const reqBldg = state.buildings.find((b) => b.buildingNo === alert.buildingNo);
          const tLat = alert.requesterLat ?? reqBldg?.lat;
          const tLng = alert.requesterLng ?? reqBldg?.lng;
          if (!isMyClaimOverdue && nowMs > 0) {
            const waveInfo = isStaffInActiveWave(
              currentStaff,
              alert,
              state.staff,
              state.inventory,
              tLat,
              tLng,
              nowMs
            );
            if (!waveInfo.eligible) return null;
            return { alert, overdueClaims, isMyClaimOverdue, wave: waveInfo.wave };
          }
          return { alert, overdueClaims, isMyClaimOverdue: true, wave: 1 as const };
        }

        // Admin Screen: ring only for active/unfulfilled alerts (<2h old) OR overdue claims
        const canRingAdmin =
          shouldAlertRing(alert, null, nowMs, []) || overdueClaims.length > 0;
        if (canRingAdmin && (remaining > 0 || overdueClaims.length > 0)) {
          return { alert, overdueClaims, isMyClaimOverdue: false, wave: 1 as const };
        }
        return null;
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
  }, [state.alerts, state.buildings, state.staff, state.inventory, dismissedIds, isStaffScreen, isAdminScreen, currentStaff, nowMs]);

  const topItem = matchingAlerts[0] || null;
  const topAlert = topItem?.alert || null;
  const topTotal = topAlert ? getAlertTotalQty(topAlert) : 0;
  const topClaimed = topAlert ? getAlertClaimedQty(topAlert) : 0;
  const topRemaining = topAlert ? getAlertRemainingQty(topAlert) : 0;
  const effectiveClaimQty = claimQty ?? (topRemaining > 0 ? topRemaining : 1);

  const distanceToAlert = useMemo(() => {
    if (!topAlert || !currentStaff) return null;
    const reqBldg = state.buildings.find((b) => b.buildingNo === topAlert.buildingNo);
    const tLat = topAlert.requesterLat ?? reqBldg?.lat;
    const tLng = topAlert.requesterLng ?? reqBldg?.lng;
    if (tLat === undefined || tLng === undefined) return null;
    return haversineMeters(currentStaff.lat, currentStaff.lng, tLat, tLng);
  }, [topAlert, currentStaff, state.buildings]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (topAlert) {
      if (!dialog.open) {
        try {
          dialog.showModal();
        } catch {
          // ignore
        }
      }
      if (!sirenMuted) {
        emergencySiren.start();
        const isOverdue = (topItem?.overdueClaims.length ?? 0) > 0;
        emergencySiren.notifyEmergency(
          isOverdue
            ? `OVERDUE ETA: Building ${topAlert.buildingNo} (${topAlert.itemName})`
            : `NEEDED: ${topAlert.itemName} • Building ${topAlert.buildingNo}`,
          `${topClaimed}/${topTotal} Claimed • ${topRemaining} ${topAlert.unit} still needed`,
          topAlert.id
        );
      } else {
        alarmEngine.stopSiren();
      }
    } else {
      alarmEngine.stopSiren();
      if (dialog.open) {
        dialog.close();
      }
    }

    return () => {
      alarmEngine.stopSiren();
    };
  }, [topAlert, topItem, topClaimed, topTotal, topRemaining, sirenMuted]);

  const handleAcknowledgeDismiss = () => {
    if (!topAlert) return;
    alarmEngine.stopSiren();
    persistDismissAlert(topAlert.id);
    dialogRef.current?.close();
  };

  const handleClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topAlert || topRemaining <= 0) return;
    setSubmitting(true);
    const myBldg = currentStaff?.assignedBuilding || claimBuilding;
    const myName = currentStaff?.name || claimStaff.trim() || `Building ${myBldg} Staff`;

    await dispatchAction({
      type: 'CLAIM_ALERT',
      alertId: topAlert.id,
      claimedByStaffId: currentStaff?.id,
      claimedByBuilding: myBldg,
      claimedByStaff: myName,
      claimedByPhone: currentStaff?.phone,
      claimedByRole: currentStaff?.role,
      claimedByLat: currentStaff?.lat,
      claimedByLng: currentStaff?.lng,
      claimedQty: Math.max(1, Math.min(effectiveClaimQty, topRemaining)),
      etaMinutes,
    });
    alarmEngine.stopSiren();
    setSubmitting(false);
    setClaimQty(null);
    persistDismissAlert(topAlert.id);
    dialogRef.current?.close();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="emergency-alarm-title"
      onCancel={(e) => {
        e.preventDefault();
        handleAcknowledgeDismiss();
      }}
      className="m-auto w-[94vw] max-w-xl rounded-3xl border-4 border-red-600 bg-white p-0 text-slate-900 shadow-2xl"
    >
      {topAlert && (
        <div className="overflow-hidden rounded-[20px]">
          <div className="emergency-pulse flex items-center justify-between bg-gradient-to-r from-red-700 via-red-600 to-[#F39C12] px-5 py-4 text-white">
            <div className="flex items-center gap-3">
              <AlertTriangle className="h-7 w-7 animate-bounce text-[#FBBF24]" />
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-100">
                  {topItem && topItem.overdueClaims.length > 0
                    ? '⚠️ OVERDUE SUPPLIER ALARM • '
                    : `${topAlert.urgency || 'Critical'} Priority • `}
                  {distanceToAlert !== null
                    ? `${distanceToAlert}m away • ${topItem?.wave === 1 ? 'Wave 1 Nearest Active' : 'Wave 2 All-Staff Broadcast'}`
                    : '30-Building Broadcast'}
                </p>
                <h1 id="emergency-alarm-title" className="font-heading text-lg font-extrabold">
                  SHORTAGE AT BUILDING #{topAlert.buildingNo}
                </h1>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  alarmEngine.stopSiren();
                  setSirenMuted(true);
                  if (topAlert) persistDismissAlert(topAlert.id);
                  dialogRef.current?.close();
                }}
                className="inline-flex items-center gap-1 rounded-full bg-white/20 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/30"
              >
                <VolumeX className="h-4 w-4" />
                Mute
              </button>
              <button
                type="button"
                onClick={handleAcknowledgeDismiss}
                aria-label="Dismiss"
                className="rounded-full bg-white/15 p-1.5 hover:bg-white/25"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="space-y-4 p-5">
            {/* Immutable Locked Card */}
            <div className="rounded-2xl border-2 border-red-500 bg-[#240436] p-4 text-white shadow-inner">
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-[#FBBF24] px-2.5 py-0.5 text-[10px] font-extrabold text-[#160222]">
                  <Lock className="h-3 w-3" />
                  IMMUTABLE LOCKED REQUEST
                </span>
                {distanceToAlert !== null && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-300">
                    <MapPin className="h-3 w-3" />
                    {distanceToAlert}m away
                  </span>
                )}
              </div>
              <p className="font-serif-display text-lg font-extrabold text-[#FBBF24]">
                URGENT: {topAlert.itemName} — Building {topAlert.buildingNo} (
                {topAlert.dayOfWeek || 'Today'} {topAlert.mealType})
              </p>
              <p className="mt-1 text-xs font-bold text-amber-200">
                {topClaimed} / {topTotal} Claimed • {topRemaining} {topAlert.unit} Still Needed
              </p>
              <p className="mt-0.5 text-xs text-[#F4EFE6]">Requested by {topAlert.triggeredBy}</p>

              {topAlert.voiceNoteData && (
                <div className="mt-3 rounded-xl bg-white/10 p-2.5">
                  <p className="mb-1 flex items-center gap-1 text-[11px] font-bold text-[#FBBF24]">
                    <Mic className="h-3.5 w-3.5" />
                    Supervisor 5s Urgent Voice Note:
                  </p>
                  <audio controls src={topAlert.voiceNoteData} className="h-8 w-full" />
                </div>
              )}
            </div>

            {topRemaining > 0 ? (
              <form onSubmit={handleClaim} className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  {!currentStaff && (
                    <>
                      <div>
                        <label htmlFor="claim-bldg" className="mb-1 block text-xs font-semibold text-slate-700">
                          Your Building (1–30)
                        </label>
                        <select
                          id="claim-bldg"
                          value={claimBuilding}
                          onChange={(e) => setClaimBuilding(Number(e.target.value))}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold"
                        >
                          {Array.from({ length: 30 }, (_, i) => i + 1).map((n) => (
                            <option key={n} value={n} disabled={n === topAlert.buildingNo}>
                              Building #{n}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="claim-staff" className="mb-1 block text-xs font-semibold text-slate-700">
                          Your Name
                        </label>
                        <input
                          id="claim-staff"
                          type="text"
                          required
                          value={claimStaff}
                          onChange={(e) => setClaimStaff(e.target.value)}
                          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                    </>
                  )}
                  <div>
                    <label htmlFor="claim-qty" className="mb-1 block text-xs font-semibold text-slate-700">
                      Supply Qty (Max {topRemaining} {topAlert.unit})
                    </label>
                    <input
                      id="claim-qty"
                      type="number"
                      min={1}
                      max={topRemaining}
                      required
                      value={effectiveClaimQty}
                      onChange={(e) => setClaimQty(Number(e.target.value))}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold"
                    />
                  </div>
                  <div>
                    <label htmlFor="claim-eta" className="mb-1 block text-xs font-semibold text-slate-700">
                      ETA (Minutes)
                    </label>
                    <div className="flex gap-1.5">
                      {[5, 10, 15].map((mins) => (
                        <button
                          key={mins}
                          type="button"
                          onClick={() => setEtaMinutes(mins)}
                          className={`flex-1 rounded-xl border py-2 text-xs font-extrabold ${
                            etaMinutes === mins
                              ? 'border-[#240436] bg-[#240436] text-[#FBBF24]'
                              : 'border-slate-300 bg-white text-slate-700'
                          }`}
                        >
                          {mins}m
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-4 text-sm font-extrabold text-white shadow-lg transition hover:bg-emerald-700"
                >
                  <Truck className="h-5 w-5" />
                  MAIN DE RAHA HOON (I WILL SUPPLY)
                </button>
              </form>
            ) : (
              <div className="rounded-xl bg-red-50 p-3 text-center text-xs font-bold text-red-800">
                ⚠️ Supplier ETA is overdue! Please check your transit status or release claim if stuck.
              </div>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}
