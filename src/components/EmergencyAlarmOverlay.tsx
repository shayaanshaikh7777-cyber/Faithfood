'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { AlertTriangle, Lock, MapPin, Truck, Volume2, VolumeX, X } from 'lucide-react';
import { useFaithFood } from '@/context/FaithFoodContext';
import { emergencySiren } from '@/lib/audioSiren';
import { haversineMeters } from '@/lib/seedData';

const STAFF_SESSION_KEY = 'ffi_staff_session_id_v1';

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

  // Tick every 1s for Wave 1 (0-15s) -> Wave 2 (15s+) geofence expansion
  useEffect(() => {
    Promise.resolve().then(() => setNowMs(Date.now()));
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // Determine current logged-in staff on /staff
  const currentStaff = useMemo(() => {
    if (typeof sessionStorage === 'undefined') return null;
    const savedId = sessionStorage.getItem(STAFF_SESSION_KEY);
    return savedId ? state.staff.find((s) => s.id === savedId && s.active) || null : null;
  }, [state.staff]);

  const isStaffScreen = pathname?.startsWith('/staff');
  const isAdminScreen = pathname?.startsWith('/admin') || pathname?.startsWith('/operations');

  // Filter alerts with Sender Exclusion + Geofence Wave 1 (<=300m) / Wave 2 (>15s)
  const matchingAlerts = useMemo(() => {
    if (!isStaffScreen && !isAdminScreen) return [];

    return state.alerts.filter((alert) => {
      if (alert.status !== 'Unclaimed') return false;
      if (dismissedIds.includes(alert.id)) return false;

      // 1. SENDER EXCLUSION: Do NOT ring on requester's own phone
      if (isStaffScreen && currentStaff) {
        if (
          currentStaff.id === alert.requesterStaffId ||
          (currentStaff.assignedBuilding !== undefined &&
            currentStaff.assignedBuilding === (alert.requesterBuilding ?? alert.buildingNo))
        ) {
          return false;
        }

        // 2. ZOMATO-STYLE GEOFENCING (0-300m Wave 1, 15s Wave 2 expansion)
        const reqBldg = state.buildings.find((b) => b.buildingNo === alert.buildingNo);
        const tLat = alert.requesterLat ?? reqBldg?.lat;
        const tLng = alert.requesterLng ?? reqBldg?.lng;
        const dist =
          tLat !== undefined && tLng !== undefined
            ? haversineMeters(currentStaff.lat, currentStaff.lng, tLat, tLng)
            : 0;
        const elapsedSec = nowMs > 0 ? Math.floor((nowMs - new Date(alert.triggeredAt).getTime()) / 1000) : 0;

        if (elapsedSec < 15 && dist > 300) {
          return false; // Wave 1: only staff within 300m (and Admin) receive immediate alarm
        }
      }

      return true;
    });
  }, [state.alerts, state.buildings, dismissedIds, isStaffScreen, isAdminScreen, currentStaff, nowMs]);

  const topAlert = matchingAlerts[0] || null;
  const effectiveClaimQty = claimQty ?? topAlert?.remainingQty ?? 50;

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
        emergencySiren.notifyEmergency(
          `NEEDED: ${topAlert.itemName} • Building ${topAlert.buildingNo}`,
          `${topAlert.dayOfWeek || ''} ${topAlert.mealType}`
        );
      } else {
        emergencySiren.stop();
      }
    } else {
      emergencySiren.stop();
      if (dialog.open) {
        dialog.close();
      }
    }

    return () => {
      emergencySiren.stop();
    };
  }, [topAlert, sirenMuted]);

  const handleAcknowledgeDismiss = () => {
    if (!topAlert) return;
    emergencySiren.stop();
    setDismissedIds((prev) => [...prev, topAlert.id]);
    dialogRef.current?.close();
  };

  const handleClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topAlert) return;
    setSubmitting(true);
    const myBldg = currentStaff?.assignedBuilding || claimBuilding;
    const myName = currentStaff?.name || claimStaff.trim() || `Building ${myBldg} Staff`;

    await dispatchAction({
      type: 'CLAIM_ALERT',
      alertId: topAlert.id,
      claimedByBuilding: myBldg,
      claimedByStaff: myName,
      claimedByPhone: currentStaff?.phone,
      claimedByRole: currentStaff?.role,
      claimedQty: Math.min(effectiveClaimQty, topAlert.remainingQty),
      etaMinutes,
    });
    emergencySiren.stop();
    setSubmitting(false);
    setClaimQty(null);
    setDismissedIds((prev) => [...prev, topAlert.id]);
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
          {/* Flashing Priority Header */}
          <div className="emergency-pulse flex items-center justify-between bg-gradient-to-r from-red-700 via-red-600 to-[#F39C12] px-5 py-4 text-white">
            <div className="flex items-center gap-3">
              <AlertTriangle className="h-7 w-7 animate-bounce text-[#FBBF24]" />
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-100">
                  {topAlert.urgency || 'Critical'} Priority •{' '}
                  {distanceToAlert !== null
                    ? `${distanceToAlert}m away • ${distanceToAlert <= 300 ? 'Nearest Active' : 'Wave 2 Broadcast'}`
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
                onClick={() => setSirenMuted((v) => !v)}
                className="inline-flex items-center gap-1 rounded-full bg-white/20 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/30"
              >
                {sirenMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                {sirenMuted ? 'Unmute' : 'Mute'}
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

          {/* Highlighted Immutable (Locked) Request Message */}
          <div className="space-y-4 p-5">
            <div className="rounded-2xl border-2 border-red-500 bg-[#240436] p-4 text-white shadow-inner">
              <div className="mb-1.5 flex items-center justify-between gap-2">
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
                NEEDED: {topAlert.itemName} • Building {topAlert.buildingNo} (
                {topAlert.dayOfWeek || 'Today'} {topAlert.mealType})
              </p>
              <p className="mt-1 text-xs text-[#F4EFE6]">Requested by {topAlert.triggeredBy}</p>
            </div>

            {/* Claim Form: MAIN DE RAHA HOON */}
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
                    Supply Qty ({topAlert.unit})
                  </label>
                  <input
                    id="claim-qty"
                    type="number"
                    min={1}
                    max={topAlert.remainingQty}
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
                  <input
                    id="claim-eta"
                    type="number"
                    min={1}
                    max={60}
                    required
                    value={etaMinutes}
                    onChange={(e) => setEtaMinutes(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-4 text-sm font-extrabold text-white shadow-lg transition hover:bg-emerald-700"
              >
                <Truck className="h-5 w-5" />
                MAIN DE RAHA HOON (I AM SUPPLYING)
              </button>
            </form>
          </div>
        </div>
      )}
    </dialog>
  );
}
