'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  BellRing,
  Building2,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Flame,
  Lock,
  LogOut,
  MapPin,
  Mic,
  Navigation,
  PauseCircle,
  ShieldCheck,
  Square,
  Trash2,
  Truck,
  User,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useFaithFood } from '@/context/FaithFoodContext';
import { DAYS_OF_WEEK, getSaudiTimeInfo, haversineMeters, MEAL_TYPES } from '@/lib/seedData';
import { emergencySiren } from '@/lib/audioSiren';
import { upsertStaffLocationSupabase } from '@/lib/supabase';
import { ClaimCountdownBadge } from '@/components/ClaimCountdownBadge';
import {
  getActiveClaims,
  getAlertClaimedQty,
  getAlertRemainingQty,
  getAlertTotalQty,
  getMySentAlertIds,
  isAlertDelivered,
  isAlertUnclaimed,
  isMyOwnAlert,
  normalizePhone,
  saveMySentAlertId,
} from '@/lib/alertUtils';
import { getEffectiveHajjMode, isBuildingAwayToday } from '@/lib/analyticsUtils';
import {
  formatDistanceLabel,
  formatDistanceWithEta,
  getGoogleMapsNavUrl,
} from '@/lib/gpsUtils';
import { AlertUrgency, DayOfWeek, EmergencyAlert, LeftoverReason, MealType, ShortageItemEntry, StaffMember } from '@/types/faithfood';

const STAFF_SESSION_KEY = 'ffi_staff_session_id_v1';

export default function StaffFieldAppPage() {
  const { state, dispatchAction, isOnline, pendingOfflineCount, dbError, realtimeStatus } = useFaithFood();

  // Auth State
  const [loggedInStaff, setLoggedInStaff] = useState<StaffMember | null>(null);
  const [phoneInput, setPhoneInput] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);

  // Saudi Time (AST) Auto Day/Meal + Manual Override
  const [selectedDay, setSelectedDay] = useState<DayOfWeek>('Sunday');
  const [selectedMeal, setSelectedMeal] = useState<MealType>('Lunch');
  const [astTimeLabel, setAstTimeLabel] = useState<string>('AST');

  // Smart Multi-Item & Plates Shortage Trigger
  const [platesCount, setPlatesCount] = useState<number>(0);
  const [selectedItems, setSelectedItems] = useState<Record<string, ShortageItemEntry>>({});
  const [urgency, setUrgency] = useState<AlertUrgency>('Critical');
  const [notice, setNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [sirenTesting, setSirenTesting] = useState(false);

  // GPS + 30-Second Zero-Typing Meal Closing (Pax)
  const [gpsSharing, setGpsSharing] = useState(true);
  const [demoGpsSim, setDemoGpsSim] = useState(false);
  const [closingLeftoverPax, setClosingLeftoverPax] = useState<number>(0);
  const [closingReason, setClosingReason] = useState<LeftoverReason | ''>('');
  const [closingPhotoUrl, setClosingPhotoUrl] = useState<string>('');
  const [kitchenPaxMap, setKitchenPaxMap] = useState<Record<number, number>>({});

  // Claim inputs
  const [claimQtyMap, setClaimQtyMap] = useState<Record<string, number>>({});
  const [claimEtaMap, setClaimEtaMap] = useState<Record<string, number>>({});

  // 5-Second Urgent Voice Note
  const [voiceRecording, setVoiceRecording] = useState(false);
  const [voiceNoteData, setVoiceNoteData] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Duplicate Alert Guard Modal
  const [duplicateConflict, setDuplicateConflict] = useState<{
    existing: EmergencyAlert;
    pendingAlert: EmergencyAlert;
    minsAgo: number;
  } | null>(null);

  // 4-Tab Mobile Dashboard Navigation
  const [activeStaffTab, setActiveStaffTab] = useState<'emergency' | 'incoming' | 'closing' | 'profile'>('emergency');

  useEffect(() => {
    Promise.resolve().then(() => {
      const ast = getSaudiTimeInfo();
      setSelectedDay(ast.day);
      setSelectedMeal(ast.meal);
      setAstTimeLabel(ast.timeLabel);

      if (typeof sessionStorage !== 'undefined') {
        const savedId = sessionStorage.getItem(STAFF_SESSION_KEY);
        if (savedId) {
          const found = state.staff.find((s) => s.id === savedId && s.active);
          if (found) setLoggedInStaff(found);
        }
      }
    });
  }, [state.staff]);

  const myBuilding = loggedInStaff?.assignedBuilding || 4;

  // Battery-safe GPS broadcast with indoor drift filter (>60m) & 15m / 25s throttle (non-Admin only)
  useEffect(() => {
    if (
      !loggedInStaff ||
      loggedInStaff.role === 'Sub-Admin' ||
      !gpsSharing ||
      typeof navigator === 'undefined' ||
      !('geolocation' in navigator)
    )
      return;

    let lastPushMs = 0;
    let lastLat: number | null = null;
    let lastLng: number | null = null;

    const readBatteryPct = async (): Promise<number> => {
      try {
        const nav = navigator as unknown as {
          getBattery?: () => Promise<{ level: number }>;
        };
        if (nav.getBattery) {
          const bat = await nav.getBattery();
          return Math.round(bat.level * 100);
        }
      } catch {
        // ignore if unsupported
      }
      return loggedInStaff.batteryPct ?? 95;
    };

    const watchId = navigator.geolocation.watchPosition(
      async (pos) => {
        // Indoor concrete drift filter: discard noisy readings > 60m accuracy
        const accuracy = Math.round(pos.coords.accuracy || 0);
        if (accuracy > 60) return;

        const now = Date.now();
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const movedMeters =
          lastLat !== null && lastLng !== null
            ? haversineMeters(lastLat, lastLng, lat, lng)
            : 999;

        // Only push if moved >= 15m OR >= 25s heartbeat elapsed
        if (movedMeters < 15 && now - lastPushMs < 25000) return;

        lastPushMs = now;
        lastLat = lat;
        lastLng = lng;

        const batteryPct = await readBatteryPct();
        const normX = Math.abs(Math.round((lng * 1000) % 80)) + 10;
        const normY = Math.abs(Math.round((lat * 1000) % 80)) + 10;

        dispatchAction({
          type: 'UPDATE_STAFF_LOCATION',
          staffId: loggedInStaff.id,
          mapX: normX,
          mapY: normY,
          lat,
          lng,
          isOnlineDuty: true,
          assignedBuilding: myBuilding,
          batteryPct,
          accuracyMeters: accuracy,
        });
        upsertStaffLocationSupabase({
          ...loggedInStaff,
          lat,
          lng,
          mapX: normX,
          mapY: normY,
          isOnlineDuty: true,
          assignedBuilding: myBuilding,
          batteryPct,
          accuracyMeters: accuracy,
          lastSeen: 'Live • Just now',
        });
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 10000 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, [gpsSharing, loggedInStaff, myBuilding, dispatchAction]);

  // Simulate Movement in Azizia (Desktop Testing Toggle)
  useEffect(() => {
    if (!loggedInStaff || !demoGpsSim) return;
    const id = setInterval(() => {
      const b = state.buildings.find((x) => x.buildingNo === myBuilding);
      const lat = (b?.lat || 21.4045) + (Math.random() * 0.0012 - 0.0006);
      const lng = (b?.lng || 39.8732) + (Math.random() * 0.0012 - 0.0006);
      const mapX = Math.round((b?.latOffset || 50) + (Math.random() * 8 - 4));
      const mapY = Math.round((b?.lngOffset || 50) + (Math.random() * 8 - 4));
      dispatchAction({
        type: 'UPDATE_STAFF_LOCATION',
        staffId: loggedInStaff.id,
        mapX,
        mapY,
        lat,
        lng,
        assignedBuilding: myBuilding,
      });
      upsertStaffLocationSupabase({
        ...loggedInStaff,
        lat,
        lng,
        mapX,
        mapY,
        assignedBuilding: myBuilding,
        lastSeen: 'Simulated Azizia GPS',
      });
    }, 5000);
    return () => clearInterval(id);
  }, [demoGpsSim, loggedInStaff, myBuilding, state.buildings, dispatchAction]);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  };

  const showError = (msg: string) => {
    setErrorNotice(msg);
    setTimeout(() => setErrorNotice(null), 6000);
  };

  const handleStaffLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const found = state.staff.find(
      (s) => s.active && s.phone.trim() === phoneInput.trim() && s.pin === pinInput.trim()
    );
    if (!found) {
      setLoginError('Invalid Mobile Number or 4-Digit PIN (or account inactive).');
      return;
    }
    setLoggedInStaff(found);
    setLoginError(null);
    sessionStorage.setItem(STAFF_SESSION_KEY, found.id);
    emergencySiren.unlockAndArm();
    setAudioUnlocked(true);
  };

  const handleQuickDemoLogin = (member: StaffMember) => {
    setLoggedInStaff(member);
    sessionStorage.setItem(STAFF_SESSION_KEY, member.id);
    emergencySiren.unlockAndArm();
    setAudioUnlocked(true);
  };

  // Staff Login Gate
  if (!loggedInStaff) {
    return (
      <div className="islamic-pattern flex min-h-[82vh] items-center justify-center px-4 py-10">
        <div className="glass-purple w-full max-w-md rounded-3xl p-7 text-white shadow-2xl">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FBBF24] text-[#160222]">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="text-center font-serif-display text-2xl font-extrabold text-[#FBBF24]">
            Staff Field App Login
          </h1>
          <p className="mt-1 text-center text-xs text-[#F4EFE6]">
            Login with your Mobile Number &amp; 4-Digit PIN
          </p>

          <form onSubmit={handleStaffLogin} className="mt-5 space-y-3">
            <input
              type="tel"
              required
              placeholder="Mobile Number (e.g. 0582995201)"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              className="min-h-[46px] w-full rounded-xl border border-[#FBBF24]/40 bg-[#160222] px-4 py-2.5 text-sm font-bold text-white"
            />
            <input
              type="password"
              inputMode="numeric"
              required
              maxLength={4}
              placeholder="4-Digit PIN (e.g. 1111)"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
              className="min-h-[46px] w-full rounded-xl border border-[#FBBF24]/40 bg-[#160222] px-4 py-2.5 text-center text-lg font-extrabold tracking-[0.4em] text-[#FBBF24]"
            />
            {loginError && <p className="text-center text-xs font-bold text-rose-300">{loginError}</p>}
            <button
              type="submit"
              className="w-full rounded-xl bg-gradient-to-r from-[#FBBF24] to-[#F39C12] py-3 text-sm font-extrabold text-[#160222]"
            >
              Login to Staff Portal
            </button>
          </form>

          {/* Quick Demo Role Selector */}
          <div className="mt-5 border-t border-white/15 pt-4">
            <p className="mb-2 text-center text-[10px] font-extrabold uppercase tracking-wider text-[#FBBF24]">
              Quick Demo Role Login (For Testing)
            </p>
            <div className="grid gap-1.5">
              {state.staff
                .filter((s) => s.active)
                .slice(0, 4)
                .map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => handleQuickDemoLogin(s)}
                    className="flex items-center justify-between rounded-xl bg-white/10 px-3 py-2 text-left text-xs font-bold hover:bg-white/20"
                  >
                    <span>
                      {s.name} ({s.role})
                    </span>
                    <span className="text-[10px] text-[#FBBF24]">
                      {s.assignedBuilding ? `Bldg #${s.assignedBuilding}` : s.assignment}
                    </span>
                  </button>
                ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const mySentIds = getMySentAlertIds(loggedInStaff.id);
  const currentUserIdentity = {
    staffId: loggedInStaff.id,
    phone: loggedInStaff.phone,
    building: myBuilding,
  };
  const todayIsoDate = new Date().toISOString().slice(0, 10);
  const autoMenuDishes = state.menu[selectedDay]?.[selectedMeal] || [];
  const externalUnclaimedAlerts = state.alerts.filter(
    (a) =>
      isAlertUnclaimed(a.status) &&
      !isMyOwnAlert(a, currentUserIdentity, mySentIds)
  );
  const myPendingAlerts = state.alerts.filter(
    (a) =>
      !isAlertDelivered(a.status) &&
      isMyOwnAlert(a, currentUserIdentity, mySentIds)
  );
  const mySentAlerts = state.alerts.filter(
    (a) =>
      isMyOwnAlert(a, currentUserIdentity, mySentIds) &&
      (!isAlertDelivered(a.status) ||
        String(a.deliveredAt || a.triggeredAt).slice(0, 10) === todayIsoDate)
  );
  const myActiveDeliveries = state.alerts
    .filter((a) => !isAlertDelivered(a.status))
    .map((a) => {
      const myClaim = getActiveClaims(a).find(
        (c) =>
          c.status === 'IN_TRANSIT' &&
          (c.staff_id === loggedInStaff.id ||
            (normalizePhone(c.staff_phone) !== '' &&
              normalizePhone(c.staff_phone) === normalizePhone(loggedInStaff.phone)))
      );
      return myClaim ? { alert: a, claim: myClaim } : null;
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);
  const incomingAlerts = state.alerts.filter(
    (a) =>
      !isAlertDelivered(a.status) &&
      !isMyOwnAlert(a, currentUserIdentity, mySentIds)
  );

  const adjustItemQty = (name: string, delta: number, unit = 'pcs') => {
    setSelectedItems((prev) => {
      const current = prev[name]?.qty || 0;
      const nextQty = Math.max(0, current + delta);
      if (nextQty === 0) {
        const copy = { ...prev };
        delete copy[name];
        return copy;
      }
      return { ...prev, [name]: { name, qty: nextQty, unit } };
    });
  };

  const selectedEntries = Object.values(selectedItems);

  const stopVoiceRecording = () => {
    if (recordTimerRef.current) {
      clearTimeout(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setVoiceRecording(false);
  };

  const startVoiceRecording = async () => {
    if (voiceRecording) {
      stopVoiceRecording();
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      showNotice('Voice recording is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : undefined;
      const recorder = new MediaRecorder(stream, {
        ...(mimeType ? { mimeType } : {}),
        audioBitsPerSecond: 24000,
      });
      const chunks: Blob[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onloadend = () => {
          if (typeof reader.result === 'string') {
            setVoiceNoteData(reader.result);
          }
        };
        reader.readAsDataURL(blob);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setVoiceRecording(true);
      recordTimerRef.current = setTimeout(() => {
        if (recorder.state !== 'inactive') recorder.stop();
        setVoiceRecording(false);
      }, 5000);
    } catch {
      showNotice('Microphone permission denied or unavailable.');
    }
  };

  const dispatchNewAlert = async (alertObj: EmergencyAlert) => {
    saveMySentAlertId(alertObj.id, loggedInStaff.id);
    const res = await dispatchAction({
      type: 'TRIGGER_ALERT',
      alert: alertObj,
    });

    if (res.ok) {
      setSelectedItems({});
      setPlatesCount(0);
      setVoiceNoteData(null);
      setDuplicateConflict(null);
      showNotice(
        res.offlineQueued
          ? 'Offline Queued — Alarm will broadcast automatically when internet returns!'
          : `LOUD EMERGENCY ALARM SENT TO ALL 30 BUILDINGS & ADMIN!`
      );
    } else {
      showError(res.error || 'Failed to send emergency alert to Supabase.');
    }
  };

  const handleSendEmergencyAlarm = async (e: React.FormEvent) => {
    e.preventDefault();
    await emergencySiren.unlockAndArm();
    setAudioUnlocked(true);

    const itemsPayload: ShortageItemEntry[] = [...selectedEntries];
    if (platesCount > 0) {
      itemsPayload.unshift({ name: 'Full Meal Plates', qty: platesCount, unit: 'plates' });
    }
    if (itemsPayload.length === 0) {
      itemsPayload.push({ name: 'Rumali Roti', qty: 50, unit: 'pcs' });
    }

    const summaryText = itemsPayload.map((i) => `${i.qty} ${i.unit} ${i.name}`).join(' & ');
    const primary = itemsPayload[0];

    // Capture requester's exact current device GPS coordinates
    let reqLat = loggedInStaff.lat;
    let reqLng = loggedInStaff.lng;
    if (typeof navigator !== 'undefined' && 'geolocation' in navigator) {
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, 2000);
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            clearTimeout(timer);
            reqLat = pos.coords.latitude;
            reqLng = pos.coords.longitude;
            resolve();
          },
          () => {
            clearTimeout(timer);
            resolve();
          },
          { enableHighAccuracy: true, timeout: 1800 }
        );
      });
    }

    const newAlert: EmergencyAlert = {
      id: `ALT-${Date.now().toString().slice(-5)}`,
      buildingNo: myBuilding,
      requesterStaffId: loggedInStaff.id,
      requesterName: loggedInStaff.name,
      requesterPhone: loggedInStaff.phone,
      requesterBuilding: myBuilding,
      requesterLat: reqLat,
      requesterLng: reqLng,
      dayOfWeek: selectedDay,
      mealType: selectedMeal,
      itemName: summaryText,
      shortageQty: primary.qty,
      totalQuantity: primary.qty,
      unit: primary.unit,
      platesCount: platesCount > 0 ? platesCount : undefined,
      items: itemsPayload,
      claimedQuantity: 0,
      remainingQty: primary.qty,
      claims: [],
      voiceNoteData: voiceNoteData || undefined,
      urgency,
      status: 'UNCLAIMED',
      triggeredBy: `${loggedInStaff.name} (Bldg #${myBuilding})`,
      triggeredAt: new Date().toISOString(),
    };

    // Duplicate Alert Guard: active alert for same building + item within last 10 mins
    const tenMinsAgo = Date.now() - 10 * 60 * 1000;
    const duplicate = state.alerts.find((a) => {
      if (isAlertDelivered(a.status)) return false;
      if ((a.requesterBuilding ?? a.buildingNo) !== myBuilding) return false;
      const createdMs = new Date(a.triggeredAt).getTime();
      if (createdMs < tenMinsAgo) return false;
      const aNorm = a.itemName.toLowerCase();
      return itemsPayload.some((it) => aNorm.includes(it.name.toLowerCase())) || aNorm === summaryText.toLowerCase();
    });

    if (duplicate) {
      const minsAgo = Math.max(
        1,
        Math.round((Date.now() - new Date(duplicate.triggeredAt).getTime()) / 60000)
      );
      setDuplicateConflict({ existing: duplicate, pendingAlert: newAlert, minsAgo });
      return;
    }

    await dispatchNewAlert(newAlert);
  };

  const myCompletedDeliveriesCount = state.alerts.filter((a) =>
    getActiveClaims(a).some((c) => c.staff_id === loggedInStaff.id) && isAlertDelivered(a.status)
  ).length;

  const renderActiveDeliveriesSection = () => {
    if (myActiveDeliveries.length === 0) return null;
    return (
      <div className="mb-5 space-y-3">
        <h2 className="font-serif-display text-base font-extrabold text-[#240436]">
          🚚 Meri Active Deliveries (Jo Main De Raha Hoon) ({myActiveDeliveries.length})
        </h2>
        {myActiveDeliveries.map(({ alert, claim }) => {
          const reqBldg = state.buildings.find((b) => b.buildingNo === alert.buildingNo);
          const reqLat = alert.requesterLat ?? reqBldg?.lat;
          const reqLng = alert.requesterLng ?? reqBldg?.lng;
          return (
            <div
              key={`${alert.id}-${claim.claim_id}`}
              className="rounded-2xl border-2 border-amber-400 bg-amber-50 p-4 text-[#240436] shadow-md"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="rounded-lg bg-[#240436] px-2.5 py-1 text-xs font-extrabold text-[#FBBF24]">
                  Deliver To: Building #{String(alert.buildingNo).padStart(2, '0')}
                </span>
                <span className="text-xs font-extrabold text-amber-900">
                  Requester: {alert.requesterName || alert.triggeredBy || 'Supervisor'}
                </span>
              </div>

              <p className="mt-2 text-sm font-extrabold text-[#240436]">
                📦 {alert.itemName} — Your Supply: {claim.qty} {alert.unit}
              </p>

              <ClaimCountdownBadge
                claim={claim}
                unit={alert.unit}
                canRelease={true}
                onRelease={async (claimId) => {
                  const res = await dispatchAction({
                    type: 'RELEASE_CLAIM',
                    alertId: alert.id,
                    claimId,
                  });
                  if (res.ok) {
                    showNotice('Claim released — nearby staff have been re-alerted!');
                  } else {
                    showError(res.error || 'Failed to release claim.');
                  }
                }}
              />

              <div className="mt-3 flex flex-wrap gap-2">
                {alert.requesterPhone && (
                  <a
                    href={`tel:${alert.requesterPhone}`}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2.5 text-xs font-extrabold text-white shadow hover:bg-emerald-700"
                  >
                    📞 Call Requester ({alert.requesterPhone})
                  </a>
                )}
                {reqLat !== undefined && reqLng !== undefined && (
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${reqLat},${reqLng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#240436] px-3 py-2.5 text-xs font-extrabold text-[#FBBF24] shadow hover:bg-[#3B0A54]"
                  >
                    <Navigation className="h-3.5 w-3.5" />
                    📍 Open Google Maps
                  </a>
                )}
              </div>

              <button
                type="button"
                onClick={async () => {
                  const res = await dispatchAction({
                    type: 'RELEASE_CLAIM',
                    alertId: alert.id,
                    claimId: claim.claim_id,
                  });
                  if (res.ok) {
                    showNotice('Claim released — nearby staff have been re-alerted!');
                  } else {
                    showError(res.error || 'Failed to release claim.');
                  }
                }}
                className="mt-2 w-full rounded-xl border border-amber-400 bg-white px-3 py-2 text-xs font-extrabold text-amber-950 hover:bg-amber-100"
              >
                Release Claim (Nahi De Paunga)
              </button>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-2xl px-4 pb-28 pt-3 sm:px-6">
      {/* TOP STICKY STATUS BAR */}
      <div className="sticky top-2 z-30 mb-4 rounded-2xl border border-[#FBBF24]/40 bg-[#240436]/95 p-3 text-white shadow-xl backdrop-blur">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FBBF24] px-2 py-0.5 text-[10px] font-extrabold text-[#160222]">
                <Building2 className="h-3 w-3" />
                Bldg #{String(myBuilding).padStart(2, '0')}
              </span>
              <span className="truncate text-xs font-extrabold text-white">{loggedInStaff.name}</span>
            </div>
            <p className="mt-0.5 text-[10px] font-semibold text-amber-200">{loggedInStaff.role}</p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                realtimeStatus === 'SUBSCRIBED'
                  ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                  : 'bg-amber-500/25 text-amber-200 border border-amber-400/40'
              }`}
            >
              {realtimeStatus === 'SUBSCRIBED' ? '⚡ Live Connected' : '🔄 Reconnecting...'}
            </span>

            {/* Network Status Pill */}
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                !isOnline
                  ? 'bg-rose-600 text-white'
                  : pendingOfflineCount > 0
                  ? 'bg-amber-500 text-[#160222]'
                  : 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
              }`}
            >
              {isOnline ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
              {!isOnline
                ? `🔴 Offline (${pendingOfflineCount})`
                : pendingOfflineCount > 0
                ? `🟡 Syncing (${pendingOfflineCount})`
                : '🟢 Online'}
            </span>

            {/* Live GPS Duty Toggle */}
            <button
              type="button"
              onClick={() => {
                const next = !gpsSharing;
                setGpsSharing(next);
                dispatchAction({
                  type: 'UPDATE_STAFF_LOCATION',
                  staffId: loggedInStaff.id,
                  mapX: loggedInStaff.mapX,
                  mapY: loggedInStaff.mapY,
                  isOnlineDuty: next,
                });
                upsertStaffLocationSupabase({
                  ...loggedInStaff,
                  isOnlineDuty: next,
                  lastSeen: next ? 'Live • Just now' : 'Offline',
                });
              }}
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                gpsSharing ? 'bg-emerald-600 text-white' : 'bg-white/15 text-amber-100'
              }`}
            >
              <MapPin className="h-3 w-3" />
              {gpsSharing ? 'GPS ON' : 'GPS OFF'}
            </button>
          </div>
        </div>

        {/* Alarm Sound Unlock + 2-Second Test Siren */}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2">
          <button
            type="button"
            onClick={async () => {
              await emergencySiren.unlockAndArm();
              setAudioUnlocked(true);
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-[10px] font-extrabold ${
              audioUnlocked
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                : 'animate-pulse bg-[#FBBF24] text-[#160222]'
            }`}
          >
            <BellRing className="h-3.5 w-3.5" />
            {audioUnlocked ? '🔊 Alarm Sound: ACTIVE' : '🔊 Alarm Sound: TAP TO ENABLE'}
          </button>

          <button
            type="button"
            onClick={() => {
              emergencySiren.unlockAndArm();
              setAudioUnlocked(true);
              if (sirenTesting) {
                emergencySiren.stop();
                setSirenTesting(false);
              } else {
                emergencySiren.start();
                setSirenTesting(true);
                setTimeout(() => {
                  emergencySiren.stop();
                  setSirenTesting(false);
                }, 2000);
              }
            }}
            className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-[10px] font-extrabold ${
              sirenTesting ? 'bg-red-600 text-white animate-pulse' : 'bg-white/15 text-[#FBBF24]'
            }`}
          >
            {sirenTesting ? <VolumeX className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
            {sirenTesting ? 'Stop Test' : 'Test Siren (2s)'}
          </button>
        </div>
      </div>

      {/* Flashing Priority Banner on OTHER Staff Screens */}
      {externalUnclaimedAlerts.length > 0 && (
        <button
          type="button"
          onClick={() => setActiveStaffTab('incoming')}
          className="emergency-pulse mb-4 w-full rounded-2xl bg-gradient-to-r from-red-700 via-red-600 to-[#F39C12] p-4 text-left text-white shadow-xl"
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-6 w-6 shrink-0 animate-bounce text-[#FBBF24]" />
            <div>
              <p className="text-xs font-extrabold uppercase">
                NEEDED: {externalUnclaimedAlerts[0].itemName} • Building {externalUnclaimedAlerts[0].buildingNo} (
                {externalUnclaimedAlerts[0].dayOfWeek || selectedDay} {externalUnclaimedAlerts[0].mealType})
              </p>
              <p className="text-[11px] font-semibold">
                Tap here to open Incoming Alerts &amp; reply &ldquo;MAIN DE RAHA HOON&rdquo;!
              </p>
            </div>
          </div>
        </button>
      )}

      {notice && (
        <div className="mb-4 flex items-center gap-2 rounded-2xl border border-emerald-300 bg-emerald-50 p-3.5 text-xs font-bold text-emerald-900">
          <CheckCircle2 className="h-5 w-5 text-emerald-600" />
          {notice}
        </div>
      )}

      {(errorNotice || dbError) && (
        <div className="mb-4 flex items-center gap-2 rounded-2xl border-2 border-red-400 bg-red-50 p-3.5 text-xs font-extrabold text-red-900">
          <AlertTriangle className="h-5 w-5 shrink-0 text-red-600" />
          {errorNotice || dbError}
        </div>
      )}

      {/* TAB 1: EMERGENCY HOME TAB */}
      {activeStaffTab === 'emergency' && (
        <>
          {renderActiveDeliveriesSection()}

          {/* Calm Inline Confirmation Card for Requester's Own Alerts (Sender Exclusion) */}
          {mySentAlerts.length > 0 && (
            <div className="mb-5 space-y-3">
              <h2 className="font-serif-display text-base font-extrabold text-[#240436]">
                My Sent Requests (Live Status Tracker) ({mySentAlerts.length})
              </h2>
              {mySentAlerts.map((myAlt) => {
                const claims = getActiveClaims(myAlt);
                const totalQty = getAlertTotalQty(myAlt);
                const claimedQty = getAlertClaimedQty(myAlt);
                const isDelivered = isAlertDelivered(myAlt.status);
                return (
                  <div
                    key={myAlt.id}
                    className={`rounded-2xl border-2 p-4 shadow-sm ${
                      isDelivered
                        ? 'border-emerald-300 bg-emerald-50/70 text-emerald-950'
                        : 'border-emerald-400 bg-emerald-50 text-emerald-950'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-extrabold uppercase text-emerald-800">
                        {isDelivered
                          ? '🟢 DELIVERED (Khana Mil Gaya)'
                          : claims.length > 0
                          ? `Help on the way! (${claimedQty}/${totalQty} ${myAlt.unit})`
                          : 'Alert Broadcasted! Waiting for response...'}
                      </p>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                          isDelivered
                            ? 'bg-emerald-600 text-white'
                            : 'bg-[#240436] text-[#FBBF24]'
                        }`}
                      >
                        {isDelivered ? '🟢 DELIVERED' : myAlt.status.toUpperCase()}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-extrabold text-[#240436]">
                      LOCKED REQUEST: {myAlt.itemName} • Building #{myAlt.buildingNo}
                    </p>
                    {claims.length > 0 && (
                      <div className="mt-2.5 rounded-xl border border-emerald-300 bg-white p-2.5">
                        <p className="text-[11px] font-extrabold uppercase text-[#240436]">
                          🚚 Kaun De Raha Hai (Supplier Details)
                        </p>
                        {claims.map((claim) => (
                          <ClaimCountdownBadge
                            key={claim.claim_id}
                            claim={claim}
                            unit={myAlt.unit}
                            canRelease={false}
                          />
                        ))}
                      </div>
                    )}
                    {claims.length === 0 && myAlt.claimedByStaff && (
                      <div className="mt-2 rounded-xl border border-emerald-300 bg-white p-2.5 text-xs font-bold text-[#240436]">
                        <p className="text-[11px] font-extrabold uppercase text-emerald-800">
                          🚚 Kaun De Raha Hai (Supplier Details)
                        </p>
                        <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                          <span>
                            {myAlt.claimedByStaff} ({myAlt.claimedByRole || 'Staff'}) • 📍 Coming from: Building #
                            {myAlt.claimedByBuilding} • ETA {myAlt.etaMinutes}m
                          </span>
                          {myAlt.claimedByPhone && (
                            <a
                              href={`tel:${myAlt.claimedByPhone}`}
                              className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-extrabold text-white"
                            >
                              📞 Call {myAlt.claimedByPhone}
                            </a>
                          )}
                        </div>
                      </div>
                    )}
                    {!isDelivered && (
                      <button
                        type="button"
                        onClick={async () => {
                          emergencySiren.stop();
                          const res = await dispatchAction({
                            type: 'UPDATE_ALERT_STATUS',
                            alertId: myAlt.id,
                            status: 'DELIVERED',
                          });
                          if (res.ok) {
                            showNotice(`🟢 DELIVERED (Khana Mil Gaya) — Building #${myBuilding} inventory synced!`);
                          } else {
                            showError(res.error || 'Failed to mark delivered in Supabase.');
                          }
                        }}
                        className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-3 text-xs font-extrabold text-white shadow-lg hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        ✓ MUJHE KHANA MIL GAYA (Confirm Received)
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

      {/* SMART DAY & MEAL AUTO-MENU SHORTAGE TRIGGER */}
      <form
        onSubmit={handleSendEmergencyAlarm}
        className="glass-card mb-6 space-y-4 rounded-3xl border-2 border-red-200 p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-red-700">
            <Flame className="h-5 w-5" />
            <h2 className="font-serif-display text-lg font-extrabold">
              Smart Day/Meal Shortage Trigger
            </h2>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#F4EFE6] px-2.5 py-1 text-[10px] font-extrabold text-[#3B0A54]">
            <Clock className="h-3 w-3 text-[#D97706]" />
            {astTimeLabel}
          </span>
        </div>

        {/* Auto-Detected Day & Meal Override */}
        <div className="grid grid-cols-3 gap-2">
          <select
            aria-label="Day of Week"
            value={selectedDay}
            onChange={(e) => setSelectedDay(e.target.value as DayOfWeek)}
            className="rounded-xl border border-[#E8DEC8] bg-white px-2.5 py-2 text-xs font-bold"
          >
            {DAYS_OF_WEEK.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          <select
            aria-label="Meal Window"
            value={selectedMeal}
            onChange={(e) => setSelectedMeal(e.target.value as MealType)}
            className="rounded-xl border border-[#E8DEC8] bg-white px-2.5 py-2 text-xs font-bold"
          >
            {MEAL_TYPES.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
          <select
            aria-label="Urgency"
            value={urgency}
            onChange={(e) => setUrgency(e.target.value as AlertUrgency)}
            className="rounded-xl border border-[#E8DEC8] bg-white px-2.5 py-2 text-xs font-bold"
          >
            <option value="Critical">Critical</option>
            <option value="High">High</option>
          </select>
        </div>

        {/* Headcount / Plates Option */}
        <div className="rounded-2xl border border-[#F39C12]/40 bg-[#F4EFE6] p-3.5">
          <label htmlFor="plates-cnt" className="mb-1 flex items-center gap-1.5 text-xs font-extrabold text-[#240436]">
            <Users className="h-4 w-4 text-[#D97706]" />
            Full Meal Plates — Kitne Logon Ka Khana Kam Pada?
          </label>
          <div className="flex items-center gap-2">
            <input
              id="plates-cnt"
              type="number"
              min={0}
              placeholder="e.g. 15 Plates"
              value={platesCount || ''}
              onChange={(e) => setPlatesCount(Math.max(0, Number(e.target.value)))}
              className="w-28 rounded-xl border border-[#E8DEC8] bg-white px-3 py-2 text-sm font-extrabold"
            />
            {[10, 15, 25, 50].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setPlatesCount(n)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-bold ${
                  platesCount === n ? 'bg-[#240436] text-[#FBBF24]' : 'bg-white text-[#240436]'
                }`}
              >
                {n}
              </button>
            ))}
          </div>
          {platesCount > 0 && (
            <p className="mt-1.5 text-[11px] font-bold text-[#531274]">
              Auto-Calculated: ~{platesCount * 3} Rumali Roti + {(platesCount * 0.25).toFixed(1)} kg Rice &amp; Gravy
            </p>
          )}
        </div>

        {/* ── 5 STAPLE QUICK-SELECT BUTTONS (always visible, independent of CMS) ── */}
        <div className="rounded-2xl border-2 border-red-300 bg-red-50 p-3">
          <p className="mb-2 text-[11px] font-extrabold uppercase text-red-800">
            🚨 Jaldi 1-Tap Select — Common Shortages:
          </p>
          <div className="grid grid-cols-1 gap-2">
            {(
              [
                { name: 'Veg Sabji', unit: 'trays', increments: [1, 2, 5, 10] },
                { name: 'Non-Veg Sabji', unit: 'trays', increments: [1, 2, 5, 10] },
                { name: 'Rumali Roti', unit: 'pcs', increments: [25, 50, 100, 200] },
                { name: 'Rice (Chawal)', unit: 'trays', increments: [1, 2, 5, 10] },
                { name: 'Dal (Daal)', unit: 'trays', increments: [1, 2, 5, 10] },
              ] as { name: string; unit: string; increments: number[] }[]
            ).map(({ name, unit, increments }) => {
              const cur = selectedItems[name]?.qty || 0;
              return (
                <div
                  key={name}
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 p-2.5 transition ${
                    cur > 0
                      ? 'border-red-500 bg-red-100'
                      : 'border-red-200 bg-white'
                  }`}
                >
                  <span className="min-w-[90px] text-xs font-extrabold text-[#240436]">
                    {name}
                    {cur > 0 && (
                      <span className="ml-1 text-red-700">
                        ({cur} {unit})
                      </span>
                    )}
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {increments.map((inc) => (
                      <button
                        key={inc}
                        type="button"
                        onClick={() => adjustItemQty(name, inc, unit)}
                        className="rounded-lg bg-red-600 px-2.5 py-1.5 text-[11px] font-extrabold text-white hover:bg-red-700"
                      >
                        +{inc}
                      </button>
                    ))}
                    {cur > 0 && (
                      <button
                        type="button"
                        onClick={() => adjustItemQty(name, -cur, unit)}
                        className="rounded-lg bg-slate-200 px-2 py-1.5 text-[11px] font-bold text-slate-700"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Dynamic Auto-Loaded CMS Menu Dishes for Selected Day + Meal */}
        <div className="space-y-2">
          <p className="text-[11px] font-extrabold uppercase text-[#531274]">
            {selectedDay} {selectedMeal} Menu Items (Tap +10 / +25 / +50 / +100):
          </p>
          <div className="space-y-2">
            {autoMenuDishes.map((dish) => {
              const cur = selectedItems[dish.name]?.qty || 0;
              const isRoti = dish.name.toLowerCase().includes('roti');
              const unitLabel = isRoti ? 'pcs' : dish.name.toLowerCase().includes('tea') ? 'flasks' : 'trays';
              const increments = isRoti ? [10, 25, 50, 100] : [1, 2, 5];

              return (
                <div
                  key={dish.id}
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border p-2.5 ${
                    cur > 0 ? 'border-red-400 bg-red-50' : 'border-[#E8DEC8] bg-white'
                  }`}
                >
                  <span className="text-xs font-extrabold text-[#240436]">
                    {dish.name} {cur > 0 && <span className="text-red-700">({cur} {unitLabel})</span>}
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {increments.map((inc) => (
                      <button
                        key={inc}
                        type="button"
                        onClick={() => adjustItemQty(dish.name, inc, unitLabel)}
                        className="rounded-lg bg-[#F4EFE6] px-2 py-1 text-[11px] font-extrabold text-[#240436] hover:bg-[#FBBF24]"
                      >
                        +{inc}
                      </button>
                    ))}
                    {cur > 0 && (
                      <button
                        type="button"
                        onClick={() => adjustItemQty(dish.name, -cur, unitLabel)}
                        className="rounded-lg bg-rose-100 px-2 py-1 text-[11px] font-bold text-rose-700"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Optional 5-Second Urgent Voice Note */}
        <div className="rounded-2xl border border-[#E8DEC8] bg-[#F4EFE6]/70 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-[#240436]">
              Optional 5-Second Urgent Voice Note
            </span>
            <button
              type="button"
              onClick={startVoiceRecording}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold shadow transition ${
                voiceRecording
                  ? 'animate-pulse bg-red-600 text-white'
                  : 'bg-[#240436] text-[#FBBF24] hover:bg-[#3B0A54]'
              }`}
            >
              {voiceRecording ? <Square className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
              {voiceRecording ? 'Recording (Auto-stops 5s)...' : 'Hold / Tap to Record 5s Voice Note'}
            </button>
          </div>
          {voiceNoteData && (
            <div className="mt-2 flex items-center gap-2">
              <audio controls src={voiceNoteData} className="h-8 flex-1" />
              <button
                type="button"
                onClick={() => setVoiceNoteData(null)}
                aria-label="Remove voice note"
                className="rounded-lg bg-rose-100 p-1.5 text-rose-700 hover:bg-rose-200"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        <button
          type="submit"
          className="emergency-pulse inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-red-600 px-5 py-4 text-sm font-extrabold text-white shadow-xl hover:bg-red-700"
        >
          <AlertTriangle className="h-5 w-5 text-[#FBBF24]" />
          SEND EMERGENCY ALARM TO ALL STAFF &amp; ADMIN
        </button>
      </form>

      {/* Duplicate Alert Guard Inline Warning Modal */}
      {duplicateConflict && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-3xl border-2 border-amber-400 bg-white p-5 shadow-2xl">
            <div className="flex items-center gap-2 text-amber-700">
              <AlertTriangle className="h-6 w-6 shrink-0" />
              <h3 className="font-serif-display text-base font-extrabold text-[#240436]">
                Duplicate Shortage Request Detected
              </h3>
            </div>
            <p className="mt-2 text-xs font-semibold text-slate-700">
              Building #{myBuilding} already requested{' '}
              <strong>{duplicateConflict.existing.itemName}</strong>{' '}
              {duplicateConflict.minsAgo}{' '}
              mins ago (
              {duplicateConflict.existing.claimedByStaff
                ? `Being supplied by ${duplicateConflict.existing.claimedByStaff}`
                : 'Currently Unclaimed'}
              ). Do you still want to send an additional request?
            </p>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setDuplicateConflict(null)}
                className="flex-1 rounded-xl border border-slate-300 bg-slate-100 py-2.5 text-xs font-extrabold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => dispatchNewAlert(duplicateConflict.pendingAlert)}
                className="flex-1 rounded-xl bg-red-600 py-2.5 text-xs font-extrabold text-white hover:bg-red-700"
              >
                Proceed Anyway
              </button>
            </div>
          </div>
        </div>
      )}
        </>
      )}

      {/* TAB 2: INCOMING ALERTS TAB */}
      {activeStaffTab === 'incoming' && (
      <div className="mb-6 space-y-3">
        {renderActiveDeliveriesSection()}
        <h2 className="font-serif-display text-lg font-extrabold text-[#240436]">
          Incoming Alerts from Other Buildings ({incomingAlerts.length})
        </h2>
        {incomingAlerts.length === 0 ? (
          <div className="glass-card rounded-2xl p-6 text-center text-xs font-bold text-[#531274]">
            No active shortage requests from other buildings right now.
          </div>
        ) : (
        incomingAlerts.map((alert) => {
            const isMyBuildingRequest =
              alert.requesterStaffId === loggedInStaff.id ||
              (alert.requesterBuilding ?? alert.buildingNo) === myBuilding;
            const reqBldg = state.buildings.find((b) => b.buildingNo === alert.buildingNo);
            const targetLat = alert.requesterLat ?? reqBldg?.lat;
            const targetLng = alert.requesterLng ?? reqBldg?.lng;
            const distMeters =
              targetLat !== undefined && targetLng !== undefined
                ? haversineMeters(loggedInStaff.lat, loggedInStaff.lng, targetLat, targetLng)
                : null;
            const totalQty = getAlertTotalQty(alert);
            const claimedQty = getAlertClaimedQty(alert);
            const remainingQty = getAlertRemainingQty(alert);
            const activeClaims = getActiveClaims(alert);
            const myActiveClaim = activeClaims.find(
              (c) => c.staff_id === loggedInStaff.id && c.status === 'IN_TRANSIT'
            );

            return (
              <div
                key={alert.id}
                className={`glass-card rounded-2xl border-l-4 p-4 ${
                  remainingQty > 0 ? 'border-l-red-600 bg-red-50/40' : 'border-l-emerald-600'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="rounded-lg bg-[#240436] px-2.5 py-1 text-xs font-extrabold text-[#FBBF24]">
                      Building #{String(alert.buildingNo).padStart(2, '0')}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#F4EFE6] px-2 py-0.5 text-[10px] font-extrabold text-[#240436]">
                      <Lock className="h-2.5 w-2.5" />
                      LOCKED
                    </span>
                    {!isMyBuildingRequest && distMeters !== null && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-900">
                        <MapPin className="h-2.5 w-2.5" />
                        {formatDistanceLabel(distMeters)}
                      </span>
                    )}
                  </div>
                  <span className="text-xs font-extrabold text-red-700">
                    {alert.status.toUpperCase()}
                  </span>
                </div>

                {/* Immutable Request Banner */}
                <div className="mt-2 rounded-xl bg-[#240436] px-3 py-2.5 text-[#FBBF24]">
                  <p className="text-sm font-extrabold">
                    URGENT: {alert.itemName} — Building {alert.buildingNo} ({alert.dayOfWeek || selectedDay}{' '}
                    {alert.mealType})
                  </p>
                  <p className="mt-0.5 text-xs font-bold text-amber-200">
                    {claimedQty} / {totalQty} Claimed • {remainingQty} {alert.unit} Still Needed
                  </p>
                  {alert.voiceNoteData && (
                    <div className="mt-2 rounded-lg bg-white/10 p-2">
                      <p className="mb-1 flex items-center gap-1 text-[10px] font-bold text-[#FBBF24]">
                        <Mic className="h-3 w-3" />
                        Supervisor 5s Voice Note:
                      </p>
                      <audio controls src={alert.voiceNoteData} className="h-8 w-full" />
                    </div>
                  )}
                </div>

                {!isMyBuildingRequest && targetLat !== undefined && targetLng !== undefined && (
                  <a
                    href={getGoogleMapsNavUrl(targetLat, targetLng, loggedInStaff.role)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-[#F4EFE6] px-3 py-1.5 text-xs font-extrabold text-[#240436] hover:bg-[#FBBF24]"
                  >
                    <Navigation className="h-3.5 w-3.5 text-[#D97706]" />
                    Open Google Maps Navigation ({formatDistanceWithEta(distMeters, loggedInStaff.role)})
                  </a>
                )}

                {/* Active Claims with 1s Live Countdown & 1-Tap Release Claim */}
                {activeClaims.map((claim) => (
                  <ClaimCountdownBadge
                    key={claim.claim_id}
                    claim={claim}
                    unit={alert.unit}
                    canRelease={claim.staff_id === loggedInStaff.id || claim.staff_building === myBuilding}
                    onRelease={(claimId) => {
                      dispatchAction({
                        type: 'RELEASE_CLAIM',
                        alertId: alert.id,
                        claimId,
                      });
                      showNotice('Claim released — nearby staff have been re-alerted!');
                    }}
                  />
                ))}

                {/* Partial Claim Form ("MAIN DE RAHA HOON") */}
                {remainingQty > 0 && !isMyBuildingRequest && !myActiveClaim && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-[#F4EFE6] p-2.5">
                    <input
                      type="number"
                      min={1}
                      max={remainingQty}
                      aria-label="Supply quantity"
                      value={claimQtyMap[alert.id] ?? remainingQty}
                      onChange={(e) =>
                        setClaimQtyMap({ ...claimQtyMap, [alert.id]: Number(e.target.value) })
                      }
                      className="w-20 rounded-lg border border-[#E8DEC8] bg-white px-2 py-1.5 text-xs font-bold"
                    />
                    <span className="text-xs font-semibold text-[#531274]">{alert.unit} • ETA</span>
                    <select
                      aria-label="ETA minutes"
                      value={claimEtaMap[alert.id] ?? 5}
                      onChange={(e) =>
                        setClaimEtaMap({ ...claimEtaMap, [alert.id]: Number(e.target.value) })
                      }
                      className="rounded-lg border border-[#E8DEC8] bg-white px-2 py-1.5 text-xs font-bold"
                    >
                      <option value={5}>5 min</option>
                      <option value={10}>10 min</option>
                      <option value={15}>15 min</option>
                    </select>
                    <button
                      type="button"
                      onClick={async () => {
                        const cQty = claimQtyMap[alert.id] ?? remainingQty;
                        const cEta = claimEtaMap[alert.id] ?? 5;
                        emergencySiren.stop();
                        const res = await dispatchAction({
                          type: 'CLAIM_ALERT',
                          alertId: alert.id,
                          claimedByStaffId: loggedInStaff.id,
                          claimedByBuilding: myBuilding,
                          claimedByStaff: loggedInStaff.name,
                          claimedByPhone: loggedInStaff.phone,
                          claimedByRole: loggedInStaff.role,
                          claimedByLat: loggedInStaff.lat,
                          claimedByLng: loggedInStaff.lng,
                          claimedQty: Math.max(1, Math.min(cQty, remainingQty)),
                          etaMinutes: cEta,
                        });
                        if (res.ok) {
                          showNotice(`Claimed ${Math.min(cQty, remainingQty)} ${alert.unit} — ETA ${cEta} mins`);
                        } else {
                          showError(res.error || 'Failed to save claim to Supabase.');
                        }
                      }}
                      className="ml-auto inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white shadow hover:bg-emerald-700"
                    >
                      <Truck className="h-4 w-4" />
                      MAIN DE RAHA HOON (I WILL SUPPLY)
                    </button>
                  </div>
                )}

                {isMyBuildingRequest && !isAlertDelivered(alert.status) && (
                  <button
                    type="button"
                    onClick={() => {
                      emergencySiren.stop();
                      dispatchAction({
                        type: 'UPDATE_ALERT_STATUS',
                        alertId: alert.id,
                        status: 'DELIVERED',
                      });
                      showNotice(`Building #${myBuilding} confirmed: Khana Mil Gaya! Inventory synced.`);
                    }}
                    className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white shadow hover:bg-emerald-700"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    ✓ Khana Mil Gaya (Confirm Received)
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>
      )}

      {/* TAB 3: MEAL CLOSING & CENTRAL KITCHEN DISPATCH TAB */}
      {activeStaffTab === 'closing' && (
        <>
      {/* Central Kitchen 1-Tap Dispatch (Shown to Central Kitchen Head) */}
      {loggedInStaff.role === 'Central Kitchen Head' && (
        <div className="glass-card mb-6 space-y-3 rounded-3xl border-2 border-[#F39C12]/40 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-serif-display text-lg font-extrabold text-[#240436]">
                Central Kitchen 1-Tap Dispatch ({selectedMeal})
              </h2>
              <p className="text-[11px] font-semibold text-[#531274]">
                Pre-filled by Active Hajji Headcount (Pax) • Tap ✓ Dispatch in 1 tap
              </p>
            </div>
          </div>
          <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
            {state.buildings.map((b) => {
              const todayStr = new Date().toISOString().slice(0, 10);
              const inv = state.inventory.find(
                (r) => r.buildingNo === b.buildingNo && r.mealType === selectedMeal && r.date === todayStr
              );
              const pax = kitchenPaxMap[b.buildingNo] ?? inv?.dispatchedQty ?? b.activeHajjis;
              const isDispatched = Boolean(inv?.dispatchedAt);
              return (
                <div
                  key={b.buildingNo}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E8DEC8] bg-white p-2.5"
                >
                  <div>
                    <p className="text-xs font-extrabold text-[#240436]">
                      Bldg #{String(b.buildingNo).padStart(2, '0')} ({b.activeHajjis} Hajjis)
                    </p>
                    <p className="text-[11px] font-bold text-[#531274]">{pax} Pax</p>
                  </div>
                  <div className="flex items-center gap-1">
                    {[-5, 5, 10].map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() =>
                          setKitchenPaxMap({ ...kitchenPaxMap, [b.buildingNo]: Math.max(0, pax + d) })
                        }
                        className="rounded-lg bg-[#F4EFE6] px-2 py-1 text-[11px] font-extrabold text-[#240436]"
                      >
                        {d > 0 ? `+${d}` : d}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={async () => {
                        await dispatchAction({
                          type: 'DISPATCH_KITCHEN_PAX',
                          buildingNo: b.buildingNo,
                          mealType: selectedMeal,
                          pax,
                          dispatchedBy: loggedInStaff.name,
                        });
                        showNotice(`Dispatched ${pax} Pax (${selectedMeal}) to Building #${b.buildingNo}`);
                      }}
                      className={`ml-1 rounded-xl px-3 py-1.5 text-[11px] font-extrabold ${
                        isDispatched
                          ? 'bg-emerald-100 text-emerald-900'
                          : 'bg-[#240436] text-[#FBBF24]'
                      }`}
                    >
                      {isDispatched ? '✓ Dispatched' : '✓ Dispatch'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 30-Second Zero-Typing Meal Closing Leftover Entry */}
      {(() => {
        const myBldgObj = state.buildings.find((x) => x.buildingNo === myBuilding);
        const todayStr = new Date().toISOString().slice(0, 10);
        const existingInv = state.inventory.find(
          (r) => r.buildingNo === myBuilding && r.mealType === selectedMeal && r.date === todayStr
        );
        const activeHeadcount = myBldgObj?.activeHajjis || 160;
        const dispatchedPax = existingInv?.dispatchedQty ?? activeHeadcount;
        const needsReason = dispatchedPax > 0 && closingLeftoverPax > dispatchedPax * 0.1;

        const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
          const file = e.target.files?.[0];
          if (!file) return;
          const img = new Image();
          const url = URL.createObjectURL(file);
          img.onload = () => {
            const maxW = 640;
            const scale = Math.min(1, maxW / img.width);
            const canvas = document.createElement('canvas');
            canvas.width = Math.round(img.width * scale);
            canvas.height = Math.round(img.height * scale);
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
              let dataUrl = canvas.toDataURL('image/jpeg', 0.65);
              if (dataUrl.length > 150000) {
                dataUrl = canvas.toDataURL('image/jpeg', 0.45);
              }
              setClosingPhotoUrl(dataUrl);
            }
            URL.revokeObjectURL(url);
          };
          img.src = url;
        };

        return (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await dispatchAction({
                type: 'UPSERT_INVENTORY',
                record: {
                  buildingNo: myBuilding,
                  mealType: selectedMeal,
                  date: todayStr,
                  activeHajjis: activeHeadcount,
                  dispatchedQty: dispatchedPax,
                  emergencyInQty: existingInv?.emergencyInQty ?? 0,
                  emergencyOutQty: existingInv?.emergencyOutQty ?? 0,
                  leftoverWastageQty: closingLeftoverPax,
                  unit: 'Pax',
                  leftoverReason: needsReason && closingReason ? closingReason : undefined,
                  leftoverPhotoUrl: closingPhotoUrl || undefined,
                },
              });
              showNotice(`Logged ${selectedMeal} closing (${closingLeftoverPax} Pax leftover) for Bldg #${myBuilding}!`);
            }}
            className="glass-card space-y-3.5 rounded-3xl p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#240436]">
                <ClipboardCheck className="h-5 w-5 text-[#D97706]" />
                <h2 className="font-serif-display text-lg font-extrabold">
                  30-Sec Meal Closing (Bldg #{String(myBuilding).padStart(2, '0')})
                </h2>
              </div>
              <span className="rounded-full bg-[#F4EFE6] px-2.5 py-1 text-[11px] font-extrabold text-[#3B0A54]">
                Dispatched: {dispatchedPax} Pax
              </span>
            </div>

            {/* Step 1: Visual Quick Leftover Buttons */}
            <div className="space-y-2">
              <p className="text-xs font-extrabold text-[#531274]">
                1. Kitna Khana Bacha? (Selected: <span className="text-[#240436]">{closingLeftoverPax} Pax</span>)
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={() => {
                    setClosingLeftoverPax(0);
                    setClosingReason('');
                  }}
                  className={`rounded-xl border px-3 py-2.5 text-xs font-extrabold transition ${
                    closingLeftoverPax === 0
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-emerald-300 bg-emerald-50 text-emerald-900'
                  }`}
                >
                  🟢 Sab Khatam (0 Pax)
                </button>
                <div className="flex items-center gap-1 rounded-xl border border-amber-300 bg-amber-50 p-1.5">
                  <span className="px-1 text-[10px] font-extrabold text-amber-950">🟡 Thoda</span>
                  {[5, 10, 15].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setClosingLeftoverPax(n)}
                      className={`flex-1 rounded-lg py-1.5 text-[11px] font-extrabold ${
                        closingLeftoverPax === n ? 'bg-amber-600 text-white' : 'bg-white text-amber-950'
                      }`}
                    >
                      +{n}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1 rounded-xl border border-rose-300 bg-rose-50 p-1.5">
                  <span className="px-1 text-[10px] font-extrabold text-rose-950">🔴 Zyada</span>
                  {[20, 30, 50].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setClosingLeftoverPax(n)}
                      className={`flex-1 rounded-lg py-1.5 text-[11px] font-extrabold ${
                        closingLeftoverPax === n ? 'bg-rose-600 text-white' : 'bg-white text-rose-950'
                      }`}
                    >
                      +{n}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Step 2: 1-Tap Reason Pill if Leftover > 10% */}
            {needsReason && (
              <div className="space-y-1.5 rounded-2xl border border-amber-300 bg-amber-50/70 p-3">
                <p className="text-[11px] font-extrabold text-amber-950">
                  2. Leftover &gt; 10% — Reason chunein (1-Tap):
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      'Hajji Haram mein the',
                      'Late Delivery',
                      'Taste/Spice Issue',
                      'Kitchen se zyada aaya',
                    ] as const
                  ).map((reason) => (
                    <button
                      key={reason}
                      type="button"
                      onClick={() => setClosingReason(reason)}
                      className={`rounded-full px-3 py-1.5 text-[11px] font-extrabold transition ${
                        closingReason === reason
                          ? 'bg-[#240436] text-[#FBBF24]'
                          : 'bg-white text-[#240436] border border-[#E8DEC8]'
                      }`}
                    >
                      {reason}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Step 3: Optional 1-Tap Compressed Photo Proof */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E8DEC8] bg-[#F4EFE6] px-3 py-2 text-xs font-extrabold text-[#240436] hover:bg-[#FBBF24]">
                <Camera className="h-4 w-4 text-[#D97706]" />
                {closingPhotoUrl ? '✓ Photo Attached (Retake)' : 'Optional Photo Proof (<120 KB)'}
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handlePhotoSelect}
                  className="hidden"
                />
              </label>
              {closingPhotoUrl && (
                <button
                  type="button"
                  onClick={() => setClosingPhotoUrl('')}
                  className="text-xs font-bold text-rose-700 hover:underline"
                >
                  Remove Photo
                </button>
              )}
            </div>

            <button
              type="submit"
              className="w-full rounded-xl bg-[#240436] py-3 text-xs font-extrabold text-[#FBBF24] hover:bg-[#3B0A54]"
            >
              ✓ Submit {selectedMeal} Closing ({closingLeftoverPax} Pax Leftover)
            </button>
          </form>
        );
      })()}
        </>
      )}

      {/* TAB 4: PROFILE & SHIFT TAB */}
      {activeStaffTab === 'profile' && (
        <div className="space-y-4">
          {(() => {
            const todayStr = new Date().toISOString().slice(0, 10);
            const hajjMode = getEffectiveHajjMode(state, todayStr);
            const myBldgObj = state.buildings.find((b) => b.buildingNo === myBuilding);
            const bldgAway = myBldgObj ? isBuildingAwayToday(myBldgObj, todayStr) : false;
            const stayBackPax = hajjMode.stayBackByBuilding[myBuilding] ?? 0;

            return (
              <>
                <div className="rounded-3xl bg-[#240436] p-5 text-white shadow-xl">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#FBBF24]">
                    Staff Shift Summary
                  </p>
                  <h2 className="mt-1 font-serif-display text-xl font-extrabold">
                    {loggedInStaff.name}
                  </h2>
                  <p className="text-xs font-semibold text-amber-100">
                    {loggedInStaff.role} • Building #{String(myBuilding).padStart(2, '0')} • {loggedInStaff.phone}
                  </p>
                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <div className="rounded-2xl bg-white/10 p-3">
                      <p className="text-[10px] font-bold uppercase text-amber-200">Deliveries Completed</p>
                      <p className="mt-1 text-2xl font-extrabold text-[#FBBF24]">{myCompletedDeliveriesCount}</p>
                    </div>
                    <div className="rounded-2xl bg-white/10 p-3">
                      <p className="text-[10px] font-bold uppercase text-amber-200">Building Headcount</p>
                      <p className="mt-1 text-2xl font-extrabold text-white">
                        {bldgAway ? 0 : myBldgObj?.activeHajjis ?? 0} Pax
                      </p>
                    </div>
                  </div>
                </div>

                {hajjMode.active && (
                  <div className="flex items-center gap-3 rounded-2xl border-2 border-[#FBBF24] bg-[#240436] p-4 text-[#FBBF24] shadow-lg">
                    <PauseCircle className="h-6 w-6 shrink-0 text-[#FBBF24]" />
                    <div>
                      <p className="text-xs font-extrabold uppercase tracking-wide">
                        5-Day Hajj Mode ACTIVE ({hajjMode.resumePct}% Dispatch)
                      </p>
                      <p className="mt-0.5 text-[11px] font-semibold text-amber-100">
                        {hajjMode.resumePct === 0
                          ? `Azizia normal dispatches paused. Building #${myBuilding} Stay-Back Override: ${stayBackPax} Pax.`
                          : `Nafar-e-Awwal / Sani Ramp-Up at ${hajjMode.resumePct}% active headcount.`}
                      </p>
                    </div>
                  </div>
                )}

                <div className="glass-card flex flex-wrap items-center justify-between gap-2 rounded-2xl p-4">
                  <span className="text-xs font-extrabold text-[#240436]">
                    Building #{String(myBuilding).padStart(2, '0')} Status:{' '}
                    <span className={bldgAway ? 'text-amber-700' : 'text-emerald-700'}>
                      {bldgAway ? 'Away — Madinah / Ziyarat (0 Pax)' : 'Active in Azizia'}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      await dispatchAction({
                        type: 'TOGGLE_BUILDING_AWAY',
                        buildingNo: myBuilding,
                        awayMadinah: !bldgAway,
                      });
                      showNotice(
                        !bldgAway
                          ? `Building #${myBuilding} marked Away — Madinah / Ziyarat (0 Pax)`
                          : `Building #${myBuilding} marked Active in Azizia`
                      );
                    }}
                    className={`rounded-xl px-3 py-1.5 text-[11px] font-extrabold transition ${
                      bldgAway
                        ? 'bg-emerald-600 text-white'
                        : 'bg-amber-100 text-amber-950 border border-amber-300'
                    }`}
                  >
                    {bldgAway ? 'Mark Active in Azizia' : 'Away — Madinah / Ziyarat'}
                  </button>
                </div>

                <div className="glass-card space-y-2.5 rounded-2xl p-4">
                  <button
                    type="button"
                    onClick={() => setDemoGpsSim((v) => !v)}
                    className={`flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-extrabold ${
                      demoGpsSim ? 'bg-[#FBBF24] text-[#160222]' : 'bg-[#F4EFE6] text-[#240436]'
                    }`}
                  >
                    <Navigation className="h-4 w-4" />
                    {demoGpsSim ? 'Simulating Azizia Movement...' : 'Simulate Movement in Azizia'}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      dispatchAction({
                        type: 'UPDATE_STAFF_LOCATION',
                        staffId: loggedInStaff.id,
                        mapX: loggedInStaff.mapX,
                        mapY: loggedInStaff.mapY,
                        isOnlineDuty: false,
                      });
                      upsertStaffLocationSupabase({
                        ...loggedInStaff,
                        isOnlineDuty: false,
                        lastSeen: 'Offline',
                      });
                      sessionStorage.removeItem(STAFF_SESSION_KEY);
                      setLoggedInStaff(null);
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-3 text-xs font-extrabold text-white hover:bg-rose-700"
                  >
                    <LogOut className="h-4 w-4" />
                    Logout &amp; End Duty Shift
                  </button>
                </div>
              </>
            );
          })()}

          <div className="mt-4 flex justify-between text-xs font-bold text-[#3B0A54]">
            <Link href="/" className="hover:underline">
              ← Public Site
            </Link>
            <Link href="/admin" className="inline-flex items-center gap-1 hover:underline">
              <ShieldCheck className="h-3.5 w-3.5" />
              Admin Command Center →
            </Link>
          </div>
        </div>
      )}

      {/* FIXED MOBILE BOTTOM NAVIGATION BAR */}
      <nav
        aria-label="Staff Dashboard Navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[#E8DEC8] bg-white/95 px-2 py-2 shadow-[0_-4px_20px_rgba(22,2,34,0.12)] backdrop-blur"
      >
        <div className="mx-auto grid max-w-2xl grid-cols-4 gap-1">
          {[
            { id: 'emergency' as const, label: 'Emergency', icon: Flame, badge: myPendingAlerts.length },
            { id: 'incoming' as const, label: 'Incoming', icon: BellRing, badge: incomingAlerts.length },
            { id: 'closing' as const, label: 'Closing', icon: ClipboardCheck, badge: 0 },
            { id: 'profile' as const, label: 'Profile', icon: User, badge: 0 },
          ].map(({ id, label, icon: Icon, badge }) => {
            const active = activeStaffTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveStaffTab(id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-extrabold transition ${
                  active ? 'bg-[#240436] text-[#FBBF24]' : 'text-[#531274] hover:bg-[#F4EFE6]'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{label}</span>
                {badge > 0 && (
                  <span className="absolute right-2 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[9px] font-extrabold text-white">
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
