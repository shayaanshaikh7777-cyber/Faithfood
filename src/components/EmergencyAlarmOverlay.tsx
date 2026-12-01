'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { AlertTriangle, Truck, Volume2, VolumeX, X } from 'lucide-react';
import { useFaithFood } from '@/context/FaithFoodContext';
import { simpleSiren } from '@/lib/simpleSiren';
import {
  loadMutedAlarmIds,
  saveMutedAlarmId,
  shouldRing,
  useSimpleAlarms,
} from '@/hooks/useSimpleAlarms';

const STAFF_SESSION_KEY = 'ffi_staff_session_id_v1';

export function EmergencyAlarmOverlay() {
  const { state } = useFaithFood();
  const { alerts, acceptAlert } = useSimpleAlarms();
  const pathname = usePathname();
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  const [mutedIds, setMutedIds] = useState<string[]>([]);
  const [sirenMuted, setSirenMuted] = useState(false);
  const [nowMs, setNowMs] = useState<number>(0);
  const [staffSessionId, setStaffSessionId] = useState<string | null>(null);
  const [etaMinutes, setEtaMinutes] = useState<number>(5);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    simpleSiren.attachAutoUnlock();
    Promise.resolve().then(() => {
      setNowMs(Date.now());
      setMutedIds(loadMutedAlarmIds());
      if (typeof sessionStorage !== 'undefined') {
        setStaffSessionId(sessionStorage.getItem(STAFF_SESSION_KEY));
      }
    });
  }, []);

  const currentStaff = useMemo(() => {
    if (!staffSessionId) return null;
    return state.staff.find((s) => s.id === staffSessionId && s.active) || null;
  }, [state.staff, staffSessionId]);

  const isStaffScreen = pathname?.startsWith('/staff');
  const isAdminScreen = pathname?.startsWith('/admin') || pathname?.startsWith('/operations');

  const ringingAlerts = useMemo(() => {
    if (!isStaffScreen && !isAdminScreen) return [];
    if (nowMs === 0) return [];
    const user = currentStaff
      ? {
          staffId: currentStaff.id,
          phone: currentStaff.phone,
          building: currentStaff.assignedBuilding ?? null,
        }
      : null;

    return alerts.filter((a) => shouldRing(a, user, mutedIds, nowMs));
  }, [alerts, isStaffScreen, isAdminScreen, currentStaff, mutedIds, nowMs]);

  const topAlert = ringingAlerts[0] || null;
  const topAlertId = topAlert?.id ?? null;

  // Single useEffect driving simpleSiren + <dialog>
  useEffect(() => {
    const dialog = dialogRef.current;
    if (ringingAlerts.length > 0) {
      if (dialog && !dialog.open) {
        try {
          dialog.showModal();
        } catch {
          // ignore
        }
      }
      if (!sirenMuted) {
        simpleSiren.start();
      } else {
        simpleSiren.stop();
      }
    } else {
      simpleSiren.stop();
      if (dialog && dialog.open) {
        dialog.close();
      }
    }
    return () => {
      simpleSiren.stop();
    };
  }, [ringingAlerts.length, topAlertId, sirenMuted]);

  const handleMuteOrDismiss = () => {
    simpleSiren.stop();
    if (topAlertId) {
      setMutedIds(saveMutedAlarmId(topAlertId));
    }
    dialogRef.current?.close();
  };

  const handleAccept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topAlert) return;
    setSubmitting(true);
    setErrorMsg(null);
    const res = await acceptAlert(topAlert.id, {
      staffId: currentStaff?.id || 'ADMIN',
      staffName: currentStaff?.name || 'Admin Dispatch',
      staffPhone: currentStaff?.phone || '',
      staffBuilding: currentStaff?.assignedBuilding || 1,
      etaMinutes,
    });
    setSubmitting(false);
    if (!res.ok) {
      setErrorMsg(res.error || 'Failed to accept request.');
      return;
    }
    simpleSiren.stop();
    setMutedIds(saveMutedAlarmId(topAlert.id));
    dialogRef.current?.close();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="emergency-alarm-title"
      onCancel={(e) => {
        e.preventDefault();
        handleMuteOrDismiss();
      }}
      className="m-auto w-[94vw] max-w-lg rounded-3xl border-4 border-red-600 bg-white p-0 text-slate-900 shadow-2xl"
    >
      {topAlert && (
        <div key={topAlert.id} className="overflow-hidden rounded-[20px]">
          <div className="emergency-pulse flex items-center justify-between bg-gradient-to-r from-red-700 via-red-600 to-[#F39C12] px-5 py-4 text-white">
            <div className="flex items-center gap-3">
              <AlertTriangle className="h-7 w-7 animate-bounce text-[#FBBF24]" />
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-100">
                  INSTANT 30-BUILDING EMERGENCY ALARM
                </p>
                <h1 id="emergency-alarm-title" className="font-heading text-lg font-extrabold">
                  SHORTAGE AT BUILDING #{topAlert.building_no}
                </h1>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  simpleSiren.unlock();
                  setSirenMuted((v) => !v);
                }}
                className="inline-flex items-center gap-1 rounded-full bg-white/20 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/30"
              >
                {sirenMuted ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
                {sirenMuted ? '🔊 Unmute' : 'Mute'}
              </button>
              <button
                type="button"
                onClick={handleMuteOrDismiss}
                aria-label="Close"
                className="rounded-full bg-white/15 p-1.5 hover:bg-white/25"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="space-y-4 p-5">
            <div className="rounded-2xl border-2 border-red-200 bg-red-50 p-4">
              <p className="text-xs font-extrabold uppercase text-red-700">
                Requested by {topAlert.requester_name} • {topAlert.meal_type}
              </p>
              <p className="mt-1 text-lg font-extrabold text-[#240436]">
                {topAlert.total_quantity} {topAlert.unit} {topAlert.item_name}
              </p>
              {topAlert.requester_phone && (
                <p className="mt-1 text-xs font-bold text-slate-700">
                  📞 {topAlert.requester_phone}
                </p>
              )}
            </div>

            {errorMsg && (
              <p className="rounded-xl bg-red-100 px-3 py-2 text-xs font-extrabold text-red-800">
                {errorMsg}
              </p>
            )}

            <form onSubmit={handleAccept} className="space-y-3">
              <div>
                <p className="mb-1.5 text-xs font-extrabold text-[#240436]">
                  Kitne Minute Me Pahunchaoge? (ETA)
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {[5, 10, 15].map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setEtaMinutes(mins)}
                      className={`rounded-xl py-2.5 text-xs font-extrabold transition ${
                        etaMinutes === mins
                          ? 'bg-[#240436] text-[#FBBF24]'
                          : 'bg-[#F4EFE6] text-[#240436]'
                      }`}
                    >
                      {mins} min
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3.5 text-sm font-extrabold text-white shadow-lg hover:bg-emerald-700 disabled:opacity-60"
              >
                <Truck className="h-5 w-5" />
                {submitting ? 'Saving...' : 'MAIN DE RAHA HOON (Accept)'}
              </button>
            </form>
          </div>
        </div>
      )}
    </dialog>
  );
}
