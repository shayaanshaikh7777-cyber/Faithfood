'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  BellRing,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Flame,
  Lock,
  LogOut,
  MapPin,
  Navigation,
  PauseCircle,
  ShieldCheck,
  Truck,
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
import { AlertUrgency, DayOfWeek, MealType, ShortageItemEntry, StaffMember } from '@/types/faithfood';

const STAFF_SESSION_KEY = 'ffi_staff_session_id_v1';

export default function StaffFieldAppPage() {
  const { state, dispatchAction, isOnline, pendingOfflineCount } = useFaithFood();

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
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [sirenTesting, setSirenTesting] = useState(false);

  // GPS + Closing Stock (Live Duty & GPS Sharing ON by default)
  const [gpsSharing, setGpsSharing] = useState(true);
  const [demoGpsSim, setDemoGpsSim] = useState(false);
  const [closingDispatched, setClosingDispatched] = useState<number>(65);
  const [closingLeftover, setClosingLeftover] = useState<number>(3);

  // Claim inputs
  const [claimQtyMap, setClaimQtyMap] = useState<Record<string, number>>({});
  const [claimEtaMap, setClaimEtaMap] = useState<Record<string, number>>({});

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

  // Real browser navigator.geolocation.watchPosition (non-Admin staff only)
  useEffect(() => {
    if (
      !loggedInStaff ||
      loggedInStaff.role === 'Sub-Admin' ||
      !gpsSharing ||
      typeof navigator === 'undefined' ||
      !('geolocation' in navigator)
    )
      return;
    let lastPush = 0;
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const now = Date.now();
        if (now - lastPush < 10000) return;
        lastPush = now;
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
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
        });
        upsertStaffLocationSupabase({
          ...loggedInStaff,
          lat,
          lng,
          mapX: normX,
          mapY: normY,
          isOnlineDuty: true,
          assignedBuilding: myBuilding,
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

  const autoMenuDishes = state.menu[selectedDay]?.[selectedMeal] || [];
  const externalUnclaimedAlerts = state.alerts.filter(
    (a) =>
      a.status === 'Unclaimed' &&
      a.requesterStaffId !== loggedInStaff.id &&
      (a.requesterBuilding ?? a.buildingNo) !== myBuilding
  );
  const myPendingAlerts = state.alerts.filter(
    (a) =>
      a.status !== 'Delivered' &&
      (a.requesterStaffId === loggedInStaff.id || (a.requesterBuilding ?? a.buildingNo) === myBuilding)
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

    const res = await dispatchAction({
      type: 'TRIGGER_ALERT',
      alert: {
        id: `ALT-${Date.now().toString().slice(-5)}`,
        buildingNo: myBuilding,
        requesterStaffId: loggedInStaff.id,
        requesterBuilding: myBuilding,
        requesterLat: reqLat,
        requesterLng: reqLng,
        dayOfWeek: selectedDay,
        mealType: selectedMeal,
        itemName: summaryText,
        shortageQty: primary.qty,
        unit: primary.unit,
        platesCount: platesCount > 0 ? platesCount : undefined,
        items: itemsPayload,
        remainingQty: primary.qty,
        urgency,
        status: 'Unclaimed',
        triggeredBy: `${loggedInStaff.name} (Bldg #${myBuilding})`,
        triggeredAt: new Date().toISOString(),
      },
    });

    if (res.ok) {
      setSelectedItems({});
      setPlatesCount(0);
      showNotice(
        res.offlineQueued
          ? 'Offline Queued — Alarm will broadcast automatically when internet returns!'
          : `LOUD EMERGENCY ALARM SENT TO ALL 30 BUILDINGS & ADMIN!`
      );
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-6 sm:px-6">
      {/* Prominent Activate Loud Alarm & Background Alerts Banner */}
      {!audioUnlocked && (
        <button
          type="button"
          onClick={async () => {
            await emergencySiren.unlockAndArm();
            setAudioUnlocked(true);
          }}
          className="mb-4 flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#FBBF24] bg-[#240436] px-4 py-3.5 text-xs font-extrabold text-[#FBBF24] shadow-lg"
        >
          <BellRing className="h-5 w-5 animate-bounce" />
          ACTIVATE LOUD ALARM, SCREEN WAKE-LOCK &amp; BACKGROUND ALERTS
        </button>
      )}

      {/* 5-Day Mina Pause Banner */}
      {state.minaPauseActive && (
        <div className="mb-4 flex items-center gap-3 rounded-2xl border-2 border-[#F39C12] bg-amber-50 p-4 text-[#240436] shadow">
          <PauseCircle className="h-6 w-6 shrink-0 text-[#D97706]" />
          <p className="text-xs font-extrabold">
            Mina, Muzdalifah &amp; Arafat 5-Day Mode ACTIVE — Azizia dispatches paused by Admin.
          </p>
        </div>
      )}

      {/* Calm Inline Confirmation Card for Requester's Own Alerts (Sender Exclusion) */}
      {myPendingAlerts.map((myAlt) => (
        <div
          key={myAlt.id}
          className="mb-4 rounded-2xl border-2 border-emerald-400 bg-emerald-50 p-4 text-emerald-950 shadow-sm"
        >
          <p className="text-xs font-extrabold uppercase text-emerald-800">
            Alert Broadcasted! Waiting for nearby staff or Admin to accept...
          </p>
          <p className="mt-1 text-sm font-extrabold text-[#240436]">
            LOCKED REQUEST: {myAlt.itemName} • Building #{myAlt.buildingNo}
          </p>
          <p className="mt-1 text-xs font-semibold">
            Live Status: <strong>{myAlt.status.toUpperCase()}</strong>
            {myAlt.assignedStaffName ? ` — Assigned to ${myAlt.assignedStaffName}` : ''}
          </p>
          {myAlt.claimedByStaff && (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white p-2.5 text-xs font-bold text-[#240436]">
              <span>
                Supplied by: {myAlt.claimedByStaff} (
                {myAlt.claimedByRole ? `${myAlt.claimedByRole} • ` : ''}Building #{myAlt.claimedByBuilding}
                {myAlt.claimedByPhone ? ` • ${myAlt.claimedByPhone}` : ''}) • ETA {myAlt.etaMinutes}m
              </span>
              {myAlt.claimedByPhone && (
                <a
                  href={`tel:${myAlt.claimedByPhone}`}
                  className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-extrabold text-white"
                >
                  Call Supplier
                </a>
              )}
            </div>
          )}
        </div>
      ))}

      {/* Flashing Priority Banner on OTHER Staff Screens */}
      {externalUnclaimedAlerts.length > 0 && (
        <div className="emergency-pulse mb-4 rounded-2xl bg-gradient-to-r from-red-700 via-red-600 to-[#F39C12] p-4 text-white shadow-xl">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-6 w-6 animate-bounce text-[#FBBF24]" />
            <div>
              <p className="text-xs font-extrabold uppercase">
                NEEDED: {externalUnclaimedAlerts[0].itemName} • Building {externalUnclaimedAlerts[0].buildingNo} (
                {externalUnclaimedAlerts[0].dayOfWeek || selectedDay} {externalUnclaimedAlerts[0].mealType})
              </p>
              <p className="text-[11px] font-semibold">
                Tap &ldquo;MAIN DE RAHA HOON&rdquo; below if your building can supply!
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Locked Staff Header */}
      <div className="mb-5 rounded-3xl bg-[#240436] p-5 text-white shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FBBF24] px-3 py-0.5 text-[10px] font-extrabold text-[#160222]">
            <Building2 className="h-3.5 w-3.5" />
            {loggedInStaff.role.toUpperCase()}
          </span>
          <div className="flex items-center gap-2">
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
                }
              }}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-extrabold ${
                sirenTesting ? 'bg-red-600 text-white animate-pulse' : 'bg-white/15 text-[#FBBF24]'
              }`}
            >
              {sirenTesting ? <VolumeX className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
              {sirenTesting ? 'Stop Test' : 'Test Siren'}
            </button>
            <span className="inline-flex items-center gap-1 text-xs font-bold">
              {isOnline ? <Wifi className="h-3.5 w-3.5 text-emerald-400" /> : <WifiOff className="h-3.5 w-3.5 text-amber-400" />}
              {isOnline ? 'Online' : `Offline (${pendingOfflineCount})`}
            </span>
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
              className="rounded-lg bg-rose-600/80 p-1.5 text-white"
              aria-label="Logout"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <h1 className="mt-2 font-serif-display text-xl font-extrabold text-white">
          {loggedInStaff.name} • Building #{String(myBuilding).padStart(2, '0')}
        </h1>

        <div className="mt-3 flex flex-wrap gap-2">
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
            className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-bold ${
              gpsSharing ? 'bg-emerald-500 text-white' : 'bg-white/10 text-[#F4EFE6]'
            }`}
          >
            <MapPin className="h-3.5 w-3.5" />
            {gpsSharing ? 'Live Duty & GPS Sharing: ON' : 'Live Duty & GPS Sharing: OFF'}
          </button>
          <button
            type="button"
            onClick={() => setDemoGpsSim((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-bold ${
              demoGpsSim ? 'bg-[#FBBF24] text-[#160222]' : 'bg-white/10 text-[#F4EFE6]'
            }`}
          >
            <Navigation className="h-3.5 w-3.5" />
            {demoGpsSim ? 'Simulating Azizia Movement...' : 'Simulate Movement in Azizia'}
          </button>
        </div>
      </div>

      {notice && (
        <div className="mb-4 flex items-center gap-2 rounded-2xl border border-emerald-300 bg-emerald-50 p-3.5 text-xs font-bold text-emerald-900">
          <CheckCircle2 className="h-5 w-5 text-emerald-600" />
          {notice}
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

        <button
          type="submit"
          className="emergency-pulse inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-red-600 px-5 py-4 text-sm font-extrabold text-white shadow-xl hover:bg-red-700"
        >
          <AlertTriangle className="h-5 w-5 text-[#FBBF24]" />
          SEND EMERGENCY ALARM TO ALL STAFF &amp; ADMIN
        </button>
      </form>

      {/* ACTIVE ALERTS ("MAIN DE RAHA HOON" + "RECEIVED / RESOLVED") */}
      <div className="mb-6 space-y-3">
        <h2 className="font-serif-display text-lg font-extrabold text-[#240436]">
          Live 30-Building Shortage Board ({state.alerts.filter((a) => a.status !== 'Delivered').length})
        </h2>
        {state.alerts
          .filter((a) => a.status !== 'Delivered')
          .map((alert) => {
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

            return (
              <div
                key={alert.id}
                className={`glass-card rounded-2xl border-l-4 p-4 ${
                  alert.status === 'Unclaimed' ? 'border-l-red-600 bg-red-50/40' : 'border-l-emerald-600'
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
                        {distMeters}m away {distMeters <= 300 ? '• Nearest Active' : ''}
                      </span>
                    )}
                  </div>
                  <span className="text-xs font-extrabold text-red-700">
                    {alert.status.toUpperCase()}
                  </span>
                </div>
                <p className="mt-2 rounded-xl bg-[#240436] px-3 py-2 text-sm font-extrabold text-[#FBBF24]">
                  NEEDED: {alert.itemName} • Building {alert.buildingNo} ({alert.dayOfWeek || selectedDay}{' '}
                  {alert.mealType})
                </p>

                {!isMyBuildingRequest && targetLat !== undefined && targetLng !== undefined && (
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${targetLat},${targetLng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-[#F4EFE6] px-3 py-1.5 text-xs font-extrabold text-[#240436] hover:bg-[#FBBF24]"
                  >
                    <Navigation className="h-3.5 w-3.5 text-[#D97706]" />
                    Navigate to Requester (Google Maps)
                  </a>
                )}

                {alert.claimedByStaff && (
                  <p className="mt-1.5 rounded-xl bg-emerald-100 px-3 py-2 text-xs font-extrabold text-emerald-900">
                    Claimed by {alert.claimedByStaff} (Building {alert.claimedByBuilding}) — Reaching Building{' '}
                    {alert.buildingNo} in {alert.etaMinutes} mins
                  </p>
                )}

                {alert.status === 'Unclaimed' && !isMyBuildingRequest && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-[#F4EFE6] p-2.5">
                    <input
                      type="number"
                      min={1}
                      aria-label="Supply quantity"
                      value={claimQtyMap[alert.id] ?? alert.remainingQty}
                      onChange={(e) =>
                        setClaimQtyMap({ ...claimQtyMap, [alert.id]: Number(e.target.value) })
                      }
                      className="w-20 rounded-lg border border-[#E8DEC8] bg-white px-2 py-1.5 text-xs font-bold"
                    />
                    <span className="text-xs font-semibold text-[#531274]">{alert.unit} • ETA</span>
                    <input
                      type="number"
                      min={1}
                      max={60}
                      aria-label="ETA minutes"
                      value={claimEtaMap[alert.id] ?? 5}
                      onChange={(e) =>
                        setClaimEtaMap({ ...claimEtaMap, [alert.id]: Number(e.target.value) })
                      }
                      className="w-16 rounded-lg border border-[#E8DEC8] bg-white px-2 py-1.5 text-xs font-bold"
                    />
                    <span className="text-xs font-semibold text-[#531274]">min</span>
                    <button
                      type="button"
                      onClick={() => {
                        const cQty = claimQtyMap[alert.id] ?? alert.remainingQty;
                        const cEta = claimEtaMap[alert.id] ?? 5;
                        emergencySiren.stop();
                        dispatchAction({
                          type: 'CLAIM_ALERT',
                          alertId: alert.id,
                          claimedByBuilding: myBuilding,
                          claimedByStaff: loggedInStaff.name,
                          claimedByPhone: loggedInStaff.phone,
                          claimedByRole: loggedInStaff.role,
                          claimedQty: Math.min(cQty, alert.remainingQty),
                          etaMinutes: cEta,
                        });
                        showNotice(`Claimed by ${loggedInStaff.name} (Building ${myBuilding}) — ETA ${cEta} mins`);
                      }}
                      className="ml-auto inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white shadow hover:bg-emerald-700"
                    >
                      <Truck className="h-4 w-4" />
                      MAIN DE RAHA HOON (I AM SUPPLYING)
                    </button>
                  </div>
                )}

                {isMyBuildingRequest && alert.status !== 'Delivered' && (
                  <button
                    type="button"
                    onClick={() => {
                      emergencySiren.stop();
                      dispatchAction({
                        type: 'UPDATE_ALERT_STATUS',
                        alertId: alert.id,
                        status: 'Delivered',
                      });
                      showNotice(`Building #${myBuilding} marked alert as RECEIVED / RESOLVED!`);
                    }}
                    className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#240436] px-4 py-2.5 text-xs font-extrabold text-[#FBBF24]"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    RECEIVED / RESOLVED (STOP ALARM)
                  </button>
                )}
              </div>
            );
          })}
      </div>

      {/* Quick Meal Closing Leftover Entry */}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const b = state.buildings.find((x) => x.buildingNo === myBuilding);
          await dispatchAction({
            type: 'UPSERT_INVENTORY',
            record: {
              buildingNo: myBuilding,
              mealType: selectedMeal,
              date: new Date().toISOString().slice(0, 10),
              activeHajjis: b?.activeHajjis || 160,
              dispatchedQty: closingDispatched,
              emergencyInQty: 0,
              emergencyOutQty: 0,
              leftoverWastageQty: closingLeftover,
              unit: 'kg',
            },
          });
          showNotice(`Logged ${selectedMeal} closing leftover for Building #${myBuilding}!`);
        }}
        className="glass-card space-y-3 rounded-3xl p-5"
      >
        <div className="flex items-center gap-2 text-[#240436]">
          <ClipboardCheck className="h-5 w-5 text-[#D97706]" />
          <h2 className="font-serif-display text-lg font-extrabold">
            Meal Closing Leftover Entry (Bldg #{String(myBuilding).padStart(2, '0')})
          </h2>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-[11px] font-bold text-[#531274]">Dispatched (kg)</label>
            <input
              type="number"
              min={0}
              value={closingDispatched}
              onChange={(e) => setClosingDispatched(Number(e.target.value))}
              className="w-full rounded-xl border border-[#E8DEC8] bg-white px-3 py-2 text-xs font-bold"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-bold text-[#531274]">Leftover (kg)</label>
            <input
              type="number"
              min={0}
              value={closingLeftover}
              onChange={(e) => setClosingLeftover(Number(e.target.value))}
              className="w-full rounded-xl border border-[#E8DEC8] bg-white px-3 py-2 text-xs font-bold"
            />
          </div>
        </div>
        <button
          type="submit"
          className="w-full rounded-xl bg-[#240436] py-2.5 text-xs font-extrabold text-[#FBBF24] hover:bg-[#3B0A54]"
        >
          Submit Meal Closing Leftover
        </button>
      </form>

      <div className="mt-6 flex justify-between text-xs font-bold text-[#3B0A54]">
        <Link href="/" className="hover:underline">
          ← Public Site
        </Link>
        <Link href="/admin" className="inline-flex items-center gap-1 hover:underline">
          <ShieldCheck className="h-3.5 w-3.5" />
          Admin Command Center →
        </Link>
      </div>
    </div>
  );
}
