'use client';

import React, { useEffect, useState } from 'react';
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
  History,
  Lock,
  LogOut,
  MapPin,
  Navigation,
  PauseCircle,
  Search,
  ShieldCheck,
  Truck,
  User,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useFaithFood } from '@/context/FaithFoodContext';
import { getSaudiTimeInfo, haversineMeters } from '@/lib/seedData';
import { simpleSiren } from '@/lib/simpleSiren';
import { upsertStaffLocationSupabase } from '@/lib/supabase';
import {
  isSender,
  SimpleEmergencyAlert,
  useSimpleAlarms,
} from '@/hooks/useSimpleAlarms';
import { getEffectiveHajjMode, isBuildingAwayToday } from '@/lib/analyticsUtils';
import { LeftoverReason, MealType, StaffMember } from '@/types/faithfood';

const STAFF_SESSION_KEY = 'ffi_staff_session_id_v1';

export default function StaffFieldAppPage() {
  const { state, dispatchAction, isOnline, pendingOfflineCount } = useFaithFood();
  const {
    alerts: simpleAlerts,
    connectionStatus,
    dbError: alarmDbError,
    sendAlert,
    acceptAlert,
    markDelivered,
  } = useSimpleAlarms();

  // Auth State
  const [loggedInStaff, setLoggedInStaff] = useState<StaffMember | null>(null);
  const [phoneInput, setPhoneInput] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);

  // Saudi Time (AST) Auto Meal
  const [selectedMeal, setSelectedMeal] = useState<MealType>('Lunch');
  const [astTimeLabel, setAstTimeLabel] = useState<string>('AST');

  // Simple v2 1-Tap Shortage Form
  const [selectedItem, setSelectedItem] = useState<string>('Roti');
  const [selectedQty, setSelectedQty] = useState<number>(20);
  const [sendingAlarm, setSendingAlarm] = useState(false);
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

  // Claim ETA per alert
  const [claimEtaMap, setClaimEtaMap] = useState<Record<string, number>>({});

  // 5-Tab Mobile Dashboard Navigation + History Filters
  const [activeStaffTab, setActiveStaffTab] = useState<'emergency' | 'incoming' | 'history' | 'closing' | 'profile'>('emergency');
  const [historyFilter, setHistoryFilter] = useState<'all' | 'requested' | 'supplied'>('all');
  const [historySearch, setHistorySearch] = useState('');

  useEffect(() => {
    Promise.resolve().then(() => {
      const ast = getSaudiTimeInfo();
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
    simpleSiren.unlock();
    setAudioUnlocked(true);
  };

  const handleQuickDemoLogin = (member: StaffMember) => {
    setLoggedInStaff(member);
    sessionStorage.setItem(STAFF_SESSION_KEY, member.id);
    simpleSiren.unlock();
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

  const currentUserIdentity = {
    staffId: loggedInStaff.id,
    phone: loggedInStaff.phone,
    building: myBuilding,
  };

  const mySentAlerts: SimpleEmergencyAlert[] = simpleAlerts.filter((a) =>
    isSender(a, currentUserIdentity)
  );
  const myActiveDeliveries: SimpleEmergencyAlert[] = simpleAlerts.filter(
    (a) =>
      a.status === 'ACCEPTED' &&
      a.claims.some(
        (c) =>
          c.staff_id === loggedInStaff.id ||
          (c.staff_phone &&
            loggedInStaff.phone &&
            c.staff_phone.replace(/\D/g, '').slice(-10) ===
              loggedInStaff.phone.replace(/\D/g, '').slice(-10))
      )
  );
  const incomingAlerts: SimpleEmergencyAlert[] = simpleAlerts.filter(
    (a) => a.status === 'OPEN' && !isSender(a, currentUserIdentity)
  );

  const handleSendEmergencyAlarm = async (e: React.FormEvent) => {
    e.preventDefault();
    simpleSiren.unlock();
    setAudioUnlocked(true);
    setSendingAlarm(true);
    const unit = selectedItem.toLowerCase().includes('roti') ? 'pcs' : 'trays';
    const res = await sendAlert({
      building: myBuilding,
      item: selectedItem,
      qty: selectedQty,
      unit,
      mealType: selectedMeal,
      requesterId: loggedInStaff.id,
      requesterName: loggedInStaff.name,
      requesterPhone: loggedInStaff.phone,
    });
    setSendingAlarm(false);
    if (res.ok) {
      showNotice(`LOUD EMERGENCY ALARM SENT TO ALL 30 BUILDINGS & ADMIN!`);
    } else {
      showError(res.error || 'Failed to send emergency alert to Supabase.');
    }
  };

  const myCompletedDeliveriesCount = simpleAlerts.filter(
    (a) =>
      a.status === 'DELIVERED' &&
      a.claims.some((c) => c.staff_id === loggedInStaff.id)
  ).length;

  const renderActiveDeliveriesSection = () => {
    if (myActiveDeliveries.length === 0) return null;
    return (
      <div className="mb-5 space-y-3">
        <h2 className="font-serif-display text-base font-extrabold text-[#240436]">
          🚚 My Active Deliveries ({myActiveDeliveries.length})
        </h2>
        {myActiveDeliveries.map((alert) => {
          const myClaim = alert.claims.find((c) => c.staff_id === loggedInStaff.id) || alert.claims[0];
          return (
            <div
              key={alert.id}
              className="rounded-2xl border-2 border-amber-400 bg-amber-50 p-4 text-[#240436] shadow-md"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="rounded-lg bg-[#240436] px-2.5 py-1 text-xs font-extrabold text-[#FBBF24]">
                  Deliver To: Building #{String(alert.building_no).padStart(2, '0')}
                </span>
                <span className="text-xs font-extrabold text-amber-900">
                  Requester: {alert.requester_name}
                </span>
              </div>

              <p className="mt-2 text-sm font-extrabold text-[#240436]">
                📦 {alert.total_quantity} {alert.unit} {alert.item_name}
                {myClaim ? ` • ETA ${myClaim.eta_minutes} min` : ''}
              </p>

              {alert.requester_phone && (
                <a
                  href={`tel:${alert.requester_phone}`}
                  className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2.5 text-xs font-extrabold text-white shadow hover:bg-emerald-700"
                >
                  📞 Call Requester ({alert.requester_phone})
                </a>
              )}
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
                connectionStatus === 'LIVE'
                  ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                  : 'bg-amber-500/25 text-amber-200 border border-amber-400/40'
              }`}
            >
              {connectionStatus === 'LIVE' ? '⚡ Live' : connectionStatus === 'ERROR' ? '⚠️ Reconnecting' : '🔄 Connecting...'}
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
            onClick={() => {
              simpleSiren.unlock();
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
              simpleSiren.unlock();
              setAudioUnlocked(true);
              if (sirenTesting) {
                simpleSiren.stop();
                setSirenTesting(false);
              } else {
                simpleSiren.start();
                setSirenTesting(true);
                setTimeout(() => {
                  simpleSiren.stop();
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
      {incomingAlerts.length > 0 && (
        <button
          type="button"
          onClick={() => setActiveStaffTab('incoming')}
          className="emergency-pulse mb-4 w-full rounded-2xl bg-gradient-to-r from-red-700 via-red-600 to-[#F39C12] p-4 text-left text-white shadow-xl"
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-6 w-6 shrink-0 animate-bounce text-[#FBBF24]" />
            <div>
              <p className="text-xs font-extrabold uppercase">
                NEEDED: {incomingAlerts[0].total_quantity} {incomingAlerts[0].unit} {incomingAlerts[0].item_name} • Building #{incomingAlerts[0].building_no}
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

      {(errorNotice || alarmDbError) && (
        <div className="mb-4 flex items-center gap-2 rounded-2xl border-2 border-red-400 bg-red-50 p-3.5 text-xs font-extrabold text-red-900">
          <AlertTriangle className="h-5 w-5 shrink-0 text-red-600" />
          {errorNotice || alarmDbError}
        </div>
      )}

      {/* TAB 1: EMERGENCY HOME TAB */}
      {activeStaffTab === 'emergency' && (
        <>
          {renderActiveDeliveriesSection()}

          {/* My Sent Requests (Requester View) */}
          {mySentAlerts.length > 0 && (
            <div className="mb-5 space-y-3">
              <h2 className="font-serif-display text-base font-extrabold text-[#240436]">
                My Sent Requests ({mySentAlerts.length})
              </h2>
              {mySentAlerts.map((myAlt) => {
                const isDelivered = myAlt.status === 'DELIVERED';
                const supplier = myAlt.claims[0];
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
                          : myAlt.status === 'ACCEPTED' && supplier
                          ? `Help on the way! ETA ${supplier.eta_minutes} min`
                          : 'Waiting for nearby staff...'}
                      </p>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                          isDelivered
                            ? 'bg-emerald-600 text-white'
                            : 'bg-[#240436] text-[#FBBF24]'
                        }`}
                      >
                        {myAlt.status}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-extrabold text-[#240436]">
                      {myAlt.total_quantity} {myAlt.unit} {myAlt.item_name} • Building #{myAlt.building_no}
                    </p>

                    {supplier && (
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-300 bg-white p-3 text-xs font-bold text-[#240436]">
                        <div>
                          <p className="font-extrabold">
                            🚚 {supplier.staff_name} (Building #{supplier.staff_building})
                          </p>
                          <p className="text-[11px] text-emerald-800">
                            ETA: {supplier.eta_minutes} min
                          </p>
                        </div>
                        {supplier.staff_phone && (
                          <a
                            href={`tel:${supplier.staff_phone}`}
                            className="rounded-xl bg-emerald-600 px-3 py-2 text-[11px] font-extrabold text-white"
                          >
                            📞 Call {supplier.staff_phone}
                          </a>
                        )}
                      </div>
                    )}

                    {!isDelivered && (
                      <button
                        type="button"
                        onClick={async () => {
                          simpleSiren.stop();
                          const res = await markDelivered(myAlt.id);
                          if (res.ok) {
                            showNotice(`🟢 DELIVERED (Khana Mil Gaya)!`);
                          } else {
                            showError(res.error || 'Failed to mark delivered.');
                          }
                        }}
                        className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-3 text-xs font-extrabold text-white shadow-lg hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        ✓ MUJHE KHANA MIL GAYA (Confirm Delivered)
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

      {/* SIMPLE 1-TAP SHORTAGE REQUEST CARD */}
      <form
        onSubmit={handleSendEmergencyAlarm}
        className="glass-card mb-6 space-y-4 rounded-3xl border-2 border-red-200 p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-red-700">
            <Flame className="h-5 w-5" />
            <h2 className="font-serif-display text-lg font-extrabold">
              Send Emergency Food Request
            </h2>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#F4EFE6] px-2.5 py-1 text-[10px] font-extrabold text-[#3B0A54]">
            <Clock className="h-3 w-3 text-[#D97706]" />
            {astTimeLabel}
          </span>
        </div>

        {/* 5 Big 1-Tap Item Buttons */}
        <div>
          <p className="mb-2 text-[11px] font-extrabold uppercase text-[#531274]">
            1. Select Item Needed:
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {['Veg Sabji', 'Non-Veg Sabji', 'Roti', 'Rice', 'Dal'].map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setSelectedItem(item)}
                className={`rounded-2xl border-2 px-3 py-3 text-xs font-extrabold transition ${
                  selectedItem === item
                    ? 'border-red-600 bg-red-600 text-white shadow-md'
                    : 'border-[#E8DEC8] bg-white text-[#240436] hover:border-red-300'
                }`}
              >
                {item}
              </button>
            ))}
          </div>
        </div>

        {/* Quantity Chips */}
        <div>
          <p className="mb-2 text-[11px] font-extrabold uppercase text-[#531274]">
            2. Select Quantity ({selectedItem.toLowerCase().includes('roti') ? 'pcs' : 'trays'}):
          </p>
          <div className="grid grid-cols-4 gap-2">
            {[10, 20, 50, 100].map((qty) => (
              <button
                key={qty}
                type="button"
                onClick={() => setSelectedQty(qty)}
                className={`rounded-xl border-2 py-2.5 text-sm font-extrabold transition ${
                  selectedQty === qty
                    ? 'border-[#240436] bg-[#240436] text-[#FBBF24]'
                    : 'border-[#E8DEC8] bg-white text-[#240436]'
                }`}
              >
                {qty}
              </button>
            ))}
          </div>
        </div>

        <button
          type="submit"
          disabled={sendingAlarm}
          className="emergency-pulse inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-red-600 px-5 py-4 text-sm font-extrabold text-white shadow-xl hover:bg-red-700 disabled:opacity-60"
        >
          <AlertTriangle className="h-5 w-5 text-[#FBBF24]" />
          {sendingAlarm ? 'SENDING ALARM...' : 'SEND EMERGENCY ALARM'}
        </button>
      </form>
        </>
      )}

      {/* TAB 2: INCOMING ALERTS TAB */}
      {activeStaffTab === 'incoming' && (
      <div className="mb-6 space-y-3">
        {renderActiveDeliveriesSection()}
        <h2 className="font-serif-display text-lg font-extrabold text-[#240436]">
          Incoming Requests ({incomingAlerts.length})
        </h2>
        {incomingAlerts.length === 0 ? (
          <div className="glass-card rounded-2xl p-6 text-center text-xs font-bold text-[#531274]">
            No open shortage requests from other buildings right now.
          </div>
        ) : (
        incomingAlerts.map((alert) => (
          <div
            key={alert.id}
            className="glass-card rounded-2xl border-l-4 border-l-red-600 bg-red-50/40 p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-lg bg-[#240436] px-2.5 py-1 text-xs font-extrabold text-[#FBBF24]">
                Building #{String(alert.building_no).padStart(2, '0')}
              </span>
              <span className="text-xs font-extrabold text-red-700">{alert.status}</span>
            </div>

            <div className="mt-2 rounded-xl bg-[#240436] px-3 py-2.5 text-[#FBBF24]">
              <p className="text-sm font-extrabold">
                URGENT: {alert.total_quantity} {alert.unit} {alert.item_name} — Building #{alert.building_no}
              </p>
              <p className="mt-0.5 text-xs font-bold text-amber-200">
                Requested by {alert.requester_name} ({alert.meal_type})
              </p>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-[#F4EFE6] p-2.5">
              <span className="text-xs font-extrabold text-[#531274]">ETA:</span>
              <select
                aria-label="ETA minutes"
                value={claimEtaMap[alert.id] ?? 5}
                onChange={(e) =>
                  setClaimEtaMap({ ...claimEtaMap, [alert.id]: Number(e.target.value) })
                }
                className="rounded-lg border border-[#E8DEC8] bg-white px-2.5 py-1.5 text-xs font-bold"
              >
                <option value={5}>5 min</option>
                <option value={10}>10 min</option>
                <option value={15}>15 min</option>
              </select>
              <button
                type="button"
                onClick={async () => {
                  const cEta = claimEtaMap[alert.id] ?? 5;
                  simpleSiren.stop();
                  const res = await acceptAlert(alert.id, {
                    staffId: loggedInStaff.id,
                    staffName: loggedInStaff.name,
                    staffPhone: loggedInStaff.phone,
                    staffBuilding: myBuilding,
                    etaMinutes: cEta,
                  });
                  if (res.ok) {
                    showNotice(`Accepted! Delivering to Building #${alert.building_no} in ${cEta} min`);
                  } else {
                    showError(res.error || 'Failed to accept request.');
                  }
                }}
                className="ml-auto inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white shadow hover:bg-emerald-700"
              >
                <Truck className="h-4 w-4" />
                MAIN DE RAHA HOON (Accept)
              </button>
            </div>
          </div>
        ))
        )}
      </div>
      )}

      {/* TAB 3: COMPLETE FOOD TRANSFER HISTORY TAB */}
      {activeStaffTab === 'history' && (() => {
        const myPhoneDigits = (loggedInStaff.phone || '').replace(/\D/g, '').slice(-10);
        const isSuppliedByMe = (a: SimpleEmergencyAlert) =>
          a.claims.some(
            (c) =>
              c.staff_id === loggedInStaff.id ||
              (myPhoneDigits.length >= 7 &&
                (c.staff_phone || '').replace(/\D/g, '').slice(-10) === myPhoneDigits)
          );

        const totalTransfersCount = simpleAlerts.length;
        const maineMangayaCount = mySentAlerts.length;
        const maineDiyaCount = simpleAlerts.filter(isSuppliedByMe).length;

        const q = historySearch.trim().toLowerCase();
        const filteredHistory = simpleAlerts.filter((a) => {
          if (historyFilter === 'requested' && !isSender(a, currentUserIdentity)) return false;
          if (historyFilter === 'supplied' && !isSuppliedByMe(a)) return false;
          if (!q) return true;
          const bldgStr = `building #${a.building_no} bldg ${a.building_no} ${String(a.building_no).padStart(2, '0')}`;
          const supplierNames = a.claims.map((c) => `${c.staff_name} ${c.staff_building}`).join(' ').toLowerCase();
          return (
            a.item_name.toLowerCase().includes(q) ||
            a.requester_name.toLowerCase().includes(q) ||
            bldgStr.includes(q) ||
            supplierNames.includes(q)
          );
        });

        return (
          <div className="mb-6 space-y-4">
            <h2 className="font-serif-display text-lg font-extrabold text-[#240436]">
              Food Transfer History
            </h2>

            {/* Top Summary Counters */}
            <div className="grid grid-cols-3 gap-2">
              <div className="glass-card rounded-2xl p-3 text-center">
                <p className="text-[10px] font-extrabold uppercase text-[#531274]">Total Transfers</p>
                <p className="mt-0.5 font-serif-display text-xl font-extrabold text-[#240436]">
                  {totalTransfersCount}
                </p>
              </div>
              <div className="rounded-2xl border border-red-200 bg-red-50 p-3 text-center">
                <p className="text-[10px] font-extrabold uppercase text-red-700">Maine Mangaya</p>
                <p className="mt-0.5 font-serif-display text-xl font-extrabold text-red-700">
                  {maineMangayaCount}
                </p>
              </div>
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-center">
                <p className="text-[10px] font-extrabold uppercase text-emerald-800">Maine Diya</p>
                <p className="mt-0.5 font-serif-display text-xl font-extrabold text-emerald-800">
                  {maineDiyaCount}
                </p>
              </div>
            </div>

            {/* 3 Filter Pills + Search */}
            <div className="space-y-2">
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'all' as const, label: `All (${totalTransfersCount})` },
                    { id: 'requested' as const, label: `Maine Mangaya (${maineMangayaCount})` },
                    { id: 'supplied' as const, label: `Maine Diya (${maineDiyaCount})` },
                  ]
                ).map(({ id, label }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setHistoryFilter(id)}
                    className={`rounded-xl px-2 py-2 text-[11px] font-extrabold transition ${
                      historyFilter === id
                        ? 'bg-[#240436] text-[#FBBF24] shadow'
                        : 'border border-[#E8DEC8] bg-white text-[#240436]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#531274]" />
                <input
                  type="text"
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder="Search Building #, Staff Name, or Item..."
                  className="w-full rounded-xl border border-[#E8DEC8] bg-white py-2.5 pl-9 pr-3 text-xs font-semibold text-[#240436]"
                />
              </div>
            </div>

            {/* Transfer History Cards */}
            {filteredHistory.length === 0 ? (
              <div className="glass-card rounded-2xl p-6 text-center text-xs font-bold text-[#531274]">
                No food transfer records found for this filter.
              </div>
            ) : (
              <div className="space-y-3">
                {filteredHistory.map((alert) => {
                  const isOpen = alert.status === 'OPEN';
                  const isDelivered = alert.status === 'DELIVERED';
                  const createdDate = new Date(alert.created_at);
                  const dateLabel = createdDate.toLocaleDateString([], {
                    day: '2-digit',
                    month: 'short',
                  });
                  const timeLabel = createdDate.toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  });

                  return (
                    <div
                      key={alert.id}
                      className={`glass-card rounded-2xl border-l-4 p-4 ${
                        isOpen
                          ? 'border-l-red-600'
                          : isDelivered
                          ? 'border-l-emerald-600'
                          : 'border-l-amber-500'
                      }`}
                    >
                      {/* Header */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-extrabold text-[#240436]">
                            {alert.total_quantity} {alert.unit} {alert.item_name}
                          </p>
                          <p className="text-[11px] font-semibold text-[#531274]">
                            {dateLabel} • {timeLabel} ({alert.meal_type})
                          </p>
                        </div>
                        <span
                          className={`rounded-full px-2.5 py-1 text-[10px] font-extrabold ${
                            isOpen
                              ? 'bg-red-600 text-white'
                              : isDelivered
                              ? 'bg-emerald-600 text-white'
                              : 'bg-amber-400 text-[#160222]'
                          }`}
                        >
                          {isOpen ? 'OPEN' : isDelivered ? 'DELIVERED' : 'ACCEPTED / IN-TRANSIT'}
                        </span>
                      </div>

                      {/* From -> To Transfer Box */}
                      <div className="mt-3 space-y-2 rounded-xl border border-[#E8DEC8] bg-[#FAF8F5] p-3 text-xs">
                        {/* Kisne Mangaya (Receiver) */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-[10px] font-extrabold uppercase text-red-700">
                              Kisne Mangaya (Receiver)
                            </p>
                            <p className="font-extrabold text-[#240436]">
                              {alert.requester_name} • Building #{String(alert.building_no).padStart(2, '0')}
                            </p>
                          </div>
                          {alert.requester_phone && (
                            <a
                              href={`tel:${alert.requester_phone}`}
                              className="rounded-lg bg-[#240436] px-2.5 py-1 text-[11px] font-extrabold text-[#FBBF24]"
                            >
                              📞 {alert.requester_phone}
                            </a>
                          )}
                        </div>

                        <div className="border-t border-[#E8DEC8] pt-2">
                          <p className="text-[10px] font-extrabold uppercase text-emerald-800">
                            Kisne Diya (Supplier)
                          </p>
                          {alert.claims.length === 0 ? (
                            <p className="mt-0.5 text-[11px] font-semibold italic text-slate-600">
                              Abhi kisi ne accept nahi kiya
                            </p>
                          ) : (
                            <div className="mt-1 space-y-1.5">
                              {alert.claims.map((claim, idx) => (
                                <div
                                  key={`${alert.id}-clm-${idx}`}
                                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white p-2 border border-emerald-200"
                                >
                                  <div>
                                    <p className="font-extrabold text-[#240436]">
                                      {claim.staff_name} • Building #{String(claim.staff_building).padStart(2, '0')}
                                    </p>
                                    <p className="text-[11px] font-semibold text-emerald-800">
                                      Supplied: {alert.total_quantity} {alert.unit} • ETA {claim.eta_minutes} min
                                    </p>
                                  </div>
                                  {claim.staff_phone && (
                                    <a
                                      href={`tel:${claim.staff_phone}`}
                                      className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-extrabold text-white"
                                    >
                                      📞 {claim.staff_phone}
                                    </a>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Delivery Confirmation Timestamp */}
                      {isDelivered && alert.delivered_at && (
                        <p className="mt-2 text-[11px] font-extrabold text-emerald-700">
                          ✓ Delivered at{' '}
                          {new Date(alert.delivered_at).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      {/* TAB 4: MEAL CLOSING & CENTRAL KITCHEN DISPATCH TAB */}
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
        <div className="mx-auto grid max-w-2xl grid-cols-5 gap-1">
          {[
            {
              id: 'emergency' as const,
              label: 'Emergency',
              icon: Flame,
              badge: mySentAlerts.filter((a) => a.status !== 'DELIVERED').length,
            },
            { id: 'incoming' as const, label: 'Incoming', icon: BellRing, badge: incomingAlerts.length },
            { id: 'history' as const, label: 'History', icon: History, badge: 0 },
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
