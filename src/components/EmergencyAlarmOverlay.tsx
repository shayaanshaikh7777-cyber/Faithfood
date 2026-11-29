'use client';

import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Building2, CheckCircle2, Truck, Volume2, VolumeX, X } from 'lucide-react';
import { useFaithFood } from '@/context/FaithFoodContext';
import { emergencySiren } from '@/lib/audioSiren';

export function EmergencyAlarmOverlay() {
  const { state, dispatchAction } = useFaithFood();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const [sirenMuted, setSirenMuted] = useState(false);
  const [claimBuilding, setClaimBuilding] = useState<number>(1);
  const [claimStaff, setClaimStaff] = useState<string>('Building Supervisor');
  const [claimQty, setClaimQty] = useState<number | null>(null);
  const [etaMinutes, setEtaMinutes] = useState<number>(8);
  const [submitting, setSubmitting] = useState(false);

  const activeAlerts = state.alerts.filter(
    (a) => a.status === 'Unclaimed' && !dismissedIds.includes(a.id)
  );
  const topAlert = activeAlerts[0] || null;
  const effectiveClaimQty = claimQty ?? topAlert?.remainingQty ?? 20;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (topAlert) {
      if (!dialog.open) {
        try {
          dialog.showModal();
        } catch {
          // ignore if already open
        }
      }
      if (!sirenMuted) {
        emergencySiren.start();
        emergencySiren.notifyEmergency(
          `URGENT: Building #${topAlert.buildingNo} Shortage`,
          `${topAlert.itemName} (${topAlert.mealType}) — ${topAlert.remainingQty} ${topAlert.unit}`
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

  const handleToggleMute = () => {
    setSirenMuted((prev) => {
      const next = !prev;
      if (next) emergencySiren.stop();
      else if (topAlert) emergencySiren.start();
      return next;
    });
  };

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
    await dispatchAction({
      type: 'CLAIM_ALERT',
      alertId: topAlert.id,
      claimedByBuilding: claimBuilding,
      claimedByStaff: claimStaff.trim() || `Building ${claimBuilding} Staff`,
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
          <div className="emergency-pulse flex items-center justify-between bg-red-600 px-5 py-4 text-white">
            <div className="flex items-center gap-3">
              <AlertTriangle className="h-7 w-7 animate-bounce text-amber-300" />
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-200">
                  30-Building Priority Food Alert • {topAlert.urgency || 'Critical'} Urgency
                </p>
                <h1 id="emergency-alarm-title" className="font-heading text-lg font-extrabold">
                  SHORTAGE AT BUILDING #{topAlert.buildingNo}
                </h1>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleToggleMute}
                className="inline-flex items-center gap-1 rounded-full bg-white/20 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/30"
              >
                {sirenMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                {sirenMuted ? 'Unmute' : 'Mute Siren'}
              </button>
              <button
                type="button"
                onClick={handleAcknowledgeDismiss}
                aria-label="Dismiss alert"
                className="rounded-full bg-white/15 p-1.5 hover:bg-white/25"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Shortage Details */}
          <div className="space-y-4 p-5">
            <div className="grid grid-cols-2 gap-3 rounded-2xl border border-red-200 bg-red-50 p-4">
              <div>
                <p className="text-xs font-semibold text-red-700">Needed Item</p>
                <p className="font-heading text-lg font-extrabold text-red-950">
                  {topAlert.itemName}
                </p>
                <p className="text-xs text-red-800">{topAlert.mealType}</p>
              </div>
              <div className="text-right">
                <p className="text-xs font-semibold text-red-700">Quantity Needed</p>
                <p className="font-heading text-2xl font-extrabold text-red-700">
                  {topAlert.remainingQty} {topAlert.unit}
                </p>
                <p className="text-xs text-red-800">Triggered by {topAlert.triggeredBy}</p>
              </div>
            </div>

            {/* Claim Form: MAIN DE RAHA HOON */}
            <form onSubmit={handleClaim} className="space-y-3">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-600">
                Can your building or van supply this shortage?
              </p>
              <div className="grid grid-cols-2 gap-3">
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

              <div className="flex flex-col gap-2 pt-2 sm:flex-row">
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3.5 text-sm font-extrabold text-white shadow-lg transition hover:bg-emerald-700"
                >
                  <Truck className="h-5 w-5" />
                  MAIN DE RAHA HOON (I WILL SUPPLY)
                </button>
                <button
                  type="button"
                  onClick={handleAcknowledgeDismiss}
                  className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-slate-300 bg-slate-100 px-4 py-3 text-xs font-bold text-slate-700 hover:bg-slate-200"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <Building2 className="h-4 w-4" />
                  Acknowledge
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </dialog>
  );
}
