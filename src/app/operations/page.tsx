'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BatteryCharging,
  Building2,
  Calculator,
  CheckCircle2,
  ClipboardCopy,
  Clock,
  FileSpreadsheet,
  Flame,
  MapPin,
  MessageCircle,
  Navigation,
  Package,
  PackageCheck,
  PauseCircle,
  PlayCircle,
  Radio,
  Search,
  ShieldCheck,
  Truck,
  UserCheck,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useFaithFood } from '@/context/FaithFoodContext';
import {
  getCurrentDayName,
  getCurrentMealType,
  MEAL_TYPES,
  QUICK_SHORTAGE_ITEMS,
} from '@/lib/seedData';
import { generateWhatsAppDailyReport } from '@/lib/whatsappReport';
import { emergencySiren } from '@/lib/audioSiren';
import { AlertStatus, AlertUrgency, MealType } from '@/types/faithfood';

type OpsRole = 'admin' | 'staff';
type OpsTab = 'emergency' | 'inventory' | 'gps' | 'tiffin' | 'report';

function EscalationTimer({ triggeredAt, status }: { triggeredAt: string; status: AlertStatus }) {
  const [nowMs, setNowMs] = useState<number>(0);

  useEffect(() => {
    Promise.resolve().then(() => setNowMs(Date.now()));
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  if (status !== 'Unclaimed') {
    return <span className="text-[11px] font-bold text-emerald-700">Resolved / Claimed</span>;
  }
  if (nowMs === 0) return <span className="text-[11px] text-slate-500">02:00</span>;

  const elapsedSec = Math.max(0, Math.floor((nowMs - new Date(triggeredAt).getTime()) / 1000));
  const remainingSec = 120 - elapsedSec;

  if (remainingSec <= 0) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-red-700 px-2 py-0.5 text-[10px] font-extrabold text-white animate-pulse">
        <Clock className="h-3 w-3" />
        ESCALATED (+{Math.abs(remainingSec)}s)
      </span>
    );
  }

  const mm = String(Math.floor(remainingSec / 60)).padStart(2, '0');
  const ss = String(remainingSec % 60).padStart(2, '0');
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-950">
      <Clock className="h-3 w-3" />
      Escalates in {mm}:{ss}
    </span>
  );
}

export default function OperationsCommandCenterPage() {
  const {
    state,
    dispatchAction,
    isOnline,
    simulatedOffline,
    setSimulatedOffline,
    pendingOfflineCount,
    syncOfflineQueueNow,
  } = useFaithFood();

  // Role-based access state
  const [role, setRole] = useState<OpsRole>('admin');
  const [staffBuildingNo, setStaffBuildingNo] = useState<number>(4);
  const [activeTab, setActiveTab] = useState<OpsTab>('emergency');

  // Module B: Emergency Shortage Trigger State
  const [currentDay, setCurrentDay] = useState(() => 'Sunday' as ReturnType<typeof getCurrentDayName>);
  const [alertBuilding, setAlertBuilding] = useState<number>(1);
  const [alertMeal, setAlertMeal] = useState<MealType>('Lunch');
  const [alertItem, setAlertItem] = useState<string>('Rumali Roti');
  const [alertQty, setAlertQty] = useState<number>(100);
  const [alertUnit, setAlertUnit] = useState<string>('pcs');
  const [alertUrgency, setAlertUrgency] = useState<AlertUrgency>('Critical');
  const [triggeredBy, setTriggeredBy] = useState<string>('Building Supervisor');
  const [opsNotice, setOpsNotice] = useState<string | null>(null);
  const [sirenTesting, setSirenTesting] = useState(false);

  // Claim inline inputs per alert
  const [claimQtyMap, setClaimQtyMap] = useState<Record<string, number>>({});
  const [claimEtaMap, setClaimEtaMap] = useState<Record<string, number>>({});

  // Module C: Inventory Log State
  const [invBuilding, setInvBuilding] = useState<number>(1);
  const [invMeal, setInvMeal] = useState<MealType>('Lunch');
  const [invDispatched, setInvDispatched] = useState<number>(65);
  const [invWastage, setInvWastage] = useState<number>(2);
  const [invUnit, setInvUnit] = useState<string>('kg');

  // Module D: GPS Map State
  const [selectedStaffId, setSelectedStaffId] = useState<string>(state.staff[0]?.id || 'SUP01');
  const [targetGpsBuilding, setTargetGpsBuilding] = useState<number>(7);

  // Module E: Cover ID & Tiffin Tracker Search
  const [coverSearch, setCoverSearch] = useState<string>('');
  const [coverBuildingFilter, setCoverBuildingFilter] = useState<number | 'ALL'>('ALL');

  // Module F: WhatsApp Report State
  const [reportText, setReportText] = useState<string>('');
  const [copiedReport, setCopiedReport] = useState(false);

  useEffect(() => {
    Promise.resolve().then(() => {
      const meal = getCurrentMealType();
      setCurrentDay(getCurrentDayName());
      setAlertMeal(meal);
      setInvMeal(meal);
    });
  }, []);

  const effectiveAlertBuilding = role === 'staff' ? staffBuildingNo : alertBuilding;
  const todaysMealItems = state.menu[currentDay]?.[alertMeal] || [];

  const showNotice = (msg: string) => {
    setOpsNotice(msg);
    setTimeout(() => setOpsNotice(null), 4000);
  };

  const handleTestSiren = () => {
    if (sirenTesting) {
      emergencySiren.stop();
      setSirenTesting(false);
    } else {
      emergencySiren.start();
      setSirenTesting(true);
    }
  };

  const handleTriggerAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await dispatchAction({
      type: 'TRIGGER_ALERT',
      alert: {
        id: `ALT-${Date.now().toString().slice(-5)}`,
        buildingNo: effectiveAlertBuilding,
        mealType: alertMeal,
        itemName: alertItem,
        shortageQty: alertQty,
        unit: alertUnit,
        remainingQty: alertQty,
        urgency: alertUrgency,
        status: 'Unclaimed',
        triggeredBy: `${triggeredBy} (Bldg #${effectiveAlertBuilding})`,
        triggeredAt: new Date().toISOString(),
      },
    });
    if (res.ok) {
      showNotice(
        res.offlineQueued
          ? 'Offline Mode: Emergency Alert queued in IndexedDB — will auto-sync on reconnect!'
          : `PRIORITY ${alertUrgency.toUpperCase()} ALARM BROADCASTED for Building #${effectiveAlertBuilding}!`
      );
    }
  };

  const handleSelfClaim = async (alertId: string, remainingQty: number) => {
    const qty = claimQtyMap[alertId] ?? remainingQty;
    const eta = claimEtaMap[alertId] ?? 5;
    const myBldg = role === 'staff' ? staffBuildingNo : 5;
    const res = await dispatchAction({
      type: 'CLAIM_ALERT',
      alertId,
      claimedByBuilding: myBldg,
      claimedByStaff: role === 'staff' ? `Building #${myBldg} Supervisor` : 'Central Dispatch',
      claimedQty: Math.min(qty, remainingQty),
      etaMinutes: eta,
    });
    if (res.ok) {
      emergencySiren.stop();
      showNotice(`Claimed ${Math.min(qty, remainingQty)} units from Building #${myBldg} (ETA ${eta} mins)`);
    }
  };

  const handleSaveInventory = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetBldg = role === 'staff' ? staffBuildingNo : invBuilding;
    const bldg = state.buildings.find((b) => b.buildingNo === targetBldg);
    const inQty = state.alerts
      .filter((a) => a.buildingNo === targetBldg && a.claimedQty)
      .reduce((s, a) => s + (a.claimedQty || 0), 0);
    const outQty = state.alerts
      .filter((a) => a.claimedByBuilding === targetBldg && a.claimedQty)
      .reduce((s, a) => s + (a.claimedQty || 0), 0);

    const res = await dispatchAction({
      type: 'UPSERT_INVENTORY',
      record: {
        buildingNo: targetBldg,
        mealType: invMeal,
        date: new Date().toISOString().slice(0, 10),
        activeHajjis: bldg?.activeHajjis || 160,
        dispatchedQty: invDispatched,
        emergencyInQty: inQty,
        emergencyOutQty: outQty,
        leftoverWastageQty: invWastage,
        unit: invUnit,
      },
    });
    if (res.ok) {
      showNotice(
        res.offlineQueued
          ? `Offline Mode: Closing stock for Building #${targetBldg} queued!`
          : `Meal Closing Stock updated for Building #${targetBldg} (${invMeal})`
      );
    }
  };

  // Auto-Indent Calculator Metrics
  const indentMetrics = useMemo(() => {
    const totalHajjis = state.buildings.reduce((s, b) => s + b.activeHajjis, 0);
    const loggedHajjis = state.inventory.reduce((s, r) => s + r.activeHajjis, 0) || 1;
    const totalConsumed = state.inventory.reduce(
      (s, r) => s + Math.max(0, r.dispatchedQty + r.emergencyInQty - r.emergencyOutQty - r.leftoverWastageQty),
      0
    );
    const perHeadKg = totalConsumed > 0 ? totalConsumed / loggedHajjis : 0.34;
    const recommendedTomorrowKg = state.minaPauseActive ? 0 : Math.round(totalHajjis * perHeadKg * 1.03);
    const totalWastage = state.inventory.reduce((s, r) => s + r.leftoverWastageQty, 0);
    const totalDispatched = state.inventory.reduce((s, r) => s + r.dispatchedQty, 0) || 1;
    const wastagePct = ((totalWastage / totalDispatched) * 100).toFixed(1);

    return {
      totalHajjis,
      perHeadGrams: Math.round(perHeadKg * 1000),
      recommendedTomorrowKg,
      wastagePct,
    };
  }, [state.buildings, state.inventory, state.minaPauseActive]);

  const handleAssignNearestStaff = async (buildingNo: number) => {
    const bldg = state.buildings.find((b) => b.buildingNo === buildingNo);
    if (!bldg) return;
    const available = state.staff.filter((s) => s.status === 'Available');
    const pool = available.length > 0 ? available : state.staff;
    let nearest = pool[0];
    let bestDist = Infinity;
    for (const s of pool) {
      const d = Math.hypot(s.mapX - bldg.latOffset, s.mapY - bldg.lngOffset);
      if (d < bestDist) {
        bestDist = d;
        nearest = s;
      }
    }
    if (!nearest) return;

    await dispatchAction({
      type: 'ASSIGN_STAFF_GPS',
      staffId: nearest.id,
      buildingNo,
      status: 'Delivering Shortage',
    });

    const activeUnclaimed = state.alerts.find(
      (a) => a.buildingNo === buildingNo && a.status !== 'Delivered'
    );
    if (activeUnclaimed) {
      await dispatchAction({
        type: 'ASSIGN_ALERT',
        alertId: activeUnclaimed.id,
        staffId: nearest.id,
        staffName: nearest.name,
      });
    }
    showNotice(`Assigned nearest staff (${nearest.name}) to Building #${buildingNo}`);
  };

  const filteredCovers = useMemo(() => {
    return state.coverPackages.filter((c) => {
      const matchesBldg = coverBuildingFilter === 'ALL' || c.buildingNo === coverBuildingFilter;
      const q = coverSearch.trim().toLowerCase();
      const matchesSearch =
        !q ||
        c.coverId.toLowerCase().includes(q) ||
        c.headName.toLowerCase().includes(q) ||
        String(c.buildingNo) === q;
      return matchesBldg && matchesSearch;
    });
  }, [state.coverPackages, coverBuildingFilter, coverSearch]);

  const handleGenerateReport = () => {
    setReportText(generateWhatsAppDailyReport(state));
  };

  const handleCopyReport = async () => {
    if (!reportText) return;
    await navigator.clipboard.writeText(reportText);
    setCopiedReport(true);
    setTimeout(() => setCopiedReport(false), 2500);
  };

  const tabs: { id: OpsTab; label: string; badge?: number }[] = [
    {
      id: 'emergency',
      label: 'Emergency Alarm',
      badge: state.alerts.filter((a) => a.status !== 'Delivered').length,
    },
    { id: 'inventory', label: 'Inventory & 5-Day Mode' },
    { id: 'gps', label: 'Live GPS Map' },
    { id: 'tiffin', label: 'Cover ID & Tiffin Tracker' },
    { id: 'report', label: 'Offline & WhatsApp Report' },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      {/* ROLE-BASED ACCESS & NETWORK TOP BAR */}
      <div className="mb-6 rounded-3xl bg-gradient-to-r from-[#3B0A54] via-[#4E1070] to-[#3B0A54] p-5 text-white shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-3 py-0.5 text-[11px] font-extrabold text-purple-950">
              <Radio className="h-3.5 w-3.5" />
              FAITH FOOD OPERATIONS COMMAND CENTER
            </span>
            <h1 className="mt-1.5 font-heading text-xl font-extrabold sm:text-2xl">
              {role === 'admin'
                ? 'Admin Command Center (All 30 Azizia Buildings)'
                : `Building #${staffBuildingNo} Staff / Supervisor View`}
            </h1>
          </div>

          {/* Role Switcher + Building Assignment */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-2xl bg-white/15 p-1">
              <button
                type="button"
                onClick={() => setRole('admin')}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                  role === 'admin' ? 'bg-[#F59E0B] text-purple-950 shadow' : 'text-white hover:bg-white/10'
                }`}
              >
                <ShieldCheck className="h-4 w-4" />
                Admin Command Center
              </button>
              <button
                type="button"
                onClick={() => setRole('staff')}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                  role === 'staff' ? 'bg-[#F59E0B] text-purple-950 shadow' : 'text-white hover:bg-white/10'
                }`}
              >
                <UserCheck className="h-4 w-4" />
                Building Staff
              </button>
            </div>

            {role === 'staff' && (
              <select
                aria-label="Assigned Building"
                value={staffBuildingNo}
                onChange={(e) => setStaffBuildingNo(Number(e.target.value))}
                className="rounded-xl border border-amber-300 bg-purple-950 px-3 py-2 text-xs font-extrabold text-amber-300"
              >
                {state.buildings.map((b) => (
                  <option key={b.buildingNo} value={b.buildingNo}>
                    Assigned: Bldg #{b.buildingNo}
                  </option>
                ))}
              </select>
            )}

            {/* Sound Test & Network Sim */}
            <button
              type="button"
              onClick={handleTestSiren}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                sirenTesting ? 'bg-red-600 text-white animate-pulse' : 'bg-white/15 text-white hover:bg-white/25'
              }`}
            >
              {sirenTesting ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              {sirenTesting ? 'Stop Test Siren' : 'Test Alarm'}
            </button>

            <button
              type="button"
              onClick={() => setSimulatedOffline(!simulatedOffline)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                !isOnline ? 'bg-amber-400 text-purple-950' : 'bg-emerald-500/25 text-emerald-100 hover:bg-emerald-500/35'
              }`}
            >
              {!isOnline ? <WifiOff className="h-4 w-4" /> : <Wifi className="h-4 w-4" />}
              {!isOnline ? `Offline (${pendingOfflineCount} Queued)` : 'Online • Sim Offline'}
            </button>
          </div>
        </div>
      </div>

      {/* Mina 5-Day Exclusion Active Banner */}
      {state.minaPauseActive && (
        <div
          role="status"
          className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-amber-400 bg-amber-50 px-4 py-3 text-amber-950"
        >
          <div className="flex items-center gap-2.5">
            <PauseCircle className="h-6 w-6 text-amber-600" />
            <div>
              <p className="font-heading text-sm font-extrabold">
                Mina, Muzdalifah &amp; Arafat 5-Day Mode ACTIVE
              </p>
              <p className="text-xs">
                Regular Azizia 30-building meal dispatches are paused during the 5 Hajj days.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => dispatchAction({ type: 'TOGGLE_MINA_PAUSE', active: false })}
            className="rounded-xl bg-[#3B0A54] px-3.5 py-2 text-xs font-bold text-white"
          >
            Resume Azizia Service
          </button>
        </div>
      )}

      {opsNotice && (
        <div
          role="status"
          className="mb-5 flex items-center gap-2 rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-900"
        >
          <CheckCircle2 className="h-5 w-5 text-emerald-600" />
          {opsNotice}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="mb-6 flex flex-wrap gap-2">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition sm:text-sm ${
              activeTab === tab.id
                ? 'bg-[#3B0A54] text-white shadow-md'
                : 'border border-purple-900/15 bg-white text-slate-700 hover:bg-purple-50'
            }`}
          >
            {tab.label}
            {tab.badge !== undefined && tab.badge > 0 && (
              <span className="rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                {tab.badge}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* MODULE B: 30-BUILDING EMERGENCY FOOD SHORTAGE & LOUD ALARM */}
      {activeTab === 'emergency' && (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Trigger Shortage Alert Form */}
          <form
            onSubmit={handleTriggerAlert}
            className="glass-card space-y-4 rounded-3xl border-2 border-red-200 p-6 lg:col-span-5"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-red-700">
                <Flame className="h-5 w-5" />
                <h2 className="font-heading text-lg font-extrabold">Trigger Shortage Alert</h2>
              </div>
              <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-extrabold text-red-800">
                Bldg #{effectiveAlertBuilding}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="ops-bldg" className="mb-1 block text-xs font-bold text-slate-700">
                  Building (#1–#30)
                </label>
                <select
                  id="ops-bldg"
                  disabled={role === 'staff'}
                  value={effectiveAlertBuilding}
                  onChange={(e) => setAlertBuilding(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-bold disabled:bg-slate-100"
                >
                  {state.buildings.map((b) => (
                    <option key={b.buildingNo} value={b.buildingNo}>
                      Building #{b.buildingNo}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="ops-meal" className="mb-1 block text-xs font-bold text-slate-700">
                  Meal ({currentDay})
                </label>
                <select
                  id="ops-meal"
                  value={alertMeal}
                  onChange={(e) => setAlertMeal(e.target.value as MealType)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-bold"
                >
                  {MEAL_TYPES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Today's Menu Auto-Loaded + 1-Tap Staples */}
            <div>
              <p className="mb-1.5 text-xs font-bold text-slate-700">
                1-Tap Staples &amp; Today&apos;s {alertMeal} Menu:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_SHORTAGE_ITEMS.map((q) => (
                  <button
                    key={q.name}
                    type="button"
                    onClick={() => {
                      setAlertItem(q.name);
                      setAlertQty(q.defaultQty);
                      setAlertUnit(q.unit);
                    }}
                    className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                      alertItem === q.name
                        ? 'bg-red-600 text-white'
                        : 'bg-amber-100 text-amber-950 hover:bg-amber-200'
                    }`}
                  >
                    {q.name}
                  </button>
                ))}
                {todaysMealItems.map((dish) => (
                  <button
                    key={dish.id}
                    type="button"
                    onClick={() => {
                      setAlertItem(dish.name);
                      setAlertUnit('trays');
                      setAlertQty(2);
                    }}
                    className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                      alertItem === dish.name
                        ? 'bg-red-600 text-white'
                        : 'bg-purple-100 text-purple-950 hover:bg-purple-200'
                    }`}
                  >
                    {dish.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-3 sm:col-span-1">
                <label htmlFor="ops-item" className="mb-1 block text-xs font-bold text-slate-700">
                  Item Name
                </label>
                <input
                  id="ops-item"
                  type="text"
                  required
                  value={alertItem}
                  onChange={(e) => setAlertItem(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="ops-qty" className="mb-1 block text-xs font-bold text-slate-700">
                  Shortage Qty
                </label>
                <input
                  id="ops-qty"
                  type="number"
                  min={1}
                  required
                  value={alertQty}
                  onChange={(e) => setAlertQty(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold"
                />
              </div>
              <div>
                <label htmlFor="ops-unit" className="mb-1 block text-xs font-bold text-slate-700">
                  Unit
                </label>
                <input
                  id="ops-unit"
                  type="text"
                  required
                  value={alertUnit}
                  onChange={(e) => setAlertUnit(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className="mb-1 block text-xs font-bold text-slate-700">Urgency Level</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['Critical', 'High'] as AlertUrgency[]).map((urg) => (
                    <button
                      key={urg}
                      type="button"
                      onClick={() => setAlertUrgency(urg)}
                      className={`rounded-xl py-2 text-xs font-extrabold transition ${
                        alertUrgency === urg
                          ? urg === 'Critical'
                            ? 'bg-red-700 text-white'
                            : 'bg-amber-500 text-purple-950'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {urg}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label htmlFor="ops-trig" className="mb-1 block text-xs font-bold text-slate-700">
                  Supervisor Name
                </label>
                <input
                  id="ops-trig"
                  type="text"
                  value={triggeredBy}
                  onChange={(e) => setTriggeredBy(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>
            </div>

            <button
              type="submit"
              className="emergency-pulse inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-red-600 px-5 py-4 text-sm font-extrabold text-white shadow-xl hover:bg-red-700"
            >
              <AlertTriangle className="h-5 w-5 text-amber-300" />
              SEND EMERGENCY ALARM
            </button>
          </form>

          {/* Self-Claim Cards & Admin Live Control Table */}
          <div className="space-y-4 lg:col-span-7">
            <h2 className="font-heading text-lg font-extrabold text-[#3B0A54]">
              {role === 'admin'
                ? `Admin Live Shortage Control Table (${state.alerts.length})`
                : `Active 30-Building Shortage Requests (${state.alerts.length})`}
            </h2>

            {/* Mobile-Friendly Action Cards for Self-Claim */}
            {state.alerts.map((alert) => (
              <div
                key={alert.id}
                className={`glass-card rounded-2xl border-l-4 p-4 ${
                  alert.status === 'Unclaimed'
                    ? 'border-l-red-600 bg-red-50/70'
                    : alert.status === 'Delivered'
                    ? 'border-l-emerald-600'
                    : 'border-l-amber-500'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-lg bg-[#3B0A54] px-2.5 py-1 text-xs font-extrabold text-white">
                      Building #{alert.buildingNo}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                        alert.urgency === 'Critical'
                          ? 'bg-red-700 text-white'
                          : 'bg-amber-200 text-amber-950'
                      }`}
                    >
                      {alert.urgency || 'Critical'}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                        alert.status === 'Unclaimed'
                          ? 'bg-red-600 text-white'
                          : alert.status === 'Delivered'
                          ? 'bg-emerald-100 text-emerald-900'
                          : 'bg-amber-200 text-amber-950'
                      }`}
                    >
                      {alert.status === 'Claimed' && alert.claimedByBuilding
                        ? `CLAIMED BY BLDG #${alert.claimedByBuilding}`
                        : alert.status.toUpperCase()}
                    </span>
                  </div>
                  <EscalationTimer triggeredAt={alert.triggeredAt} status={alert.status} />
                </div>

                <h3 className="mt-2 font-heading text-base font-extrabold text-slate-900">
                  {alert.shortageQty} {alert.unit} — {alert.itemName} ({alert.mealType})
                </h3>
                <p className="text-xs text-slate-600">
                  Triggered by {alert.triggeredBy} • Remaining: {alert.remainingQty} {alert.unit}
                </p>
                {alert.claimedByStaff && (
                  <p className="mt-1 text-xs font-bold text-emerald-800">
                    Supplied by {alert.claimedByStaff} (Bldg #{alert.claimedByBuilding}) • ETA{' '}
                    {alert.etaMinutes} mins
                  </p>
                )}
                {alert.assignedStaffName && (
                  <p className="mt-0.5 text-xs font-bold text-purple-900">
                    Assigned Rider/Van: {alert.assignedStaffName}
                  </p>
                )}

                {/* Self-Claim Controls */}
                {alert.status === 'Unclaimed' && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-white p-2.5 border border-emerald-200">
                    <input
                      type="number"
                      min={1}
                      max={alert.remainingQty}
                      aria-label="Quantity to supply"
                      value={claimQtyMap[alert.id] ?? alert.remainingQty}
                      onChange={(e) =>
                        setClaimQtyMap({ ...claimQtyMap, [alert.id]: Number(e.target.value) })
                      }
                      className="w-20 rounded-lg border border-slate-300 px-2 py-1.5 text-xs font-bold"
                    />
                    <span className="text-xs text-slate-500">{alert.unit} • ETA</span>
                    <input
                      type="number"
                      min={1}
                      max={60}
                      aria-label="ETA in minutes"
                      value={claimEtaMap[alert.id] ?? 5}
                      onChange={(e) =>
                        setClaimEtaMap({ ...claimEtaMap, [alert.id]: Number(e.target.value) })
                      }
                      className="w-16 rounded-lg border border-slate-300 px-2 py-1.5 text-xs font-bold"
                    />
                    <span className="text-xs text-slate-500">min</span>
                    <button
                      type="button"
                      onClick={() => handleSelfClaim(alert.id, alert.remainingQty)}
                      className="ml-auto inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white shadow hover:bg-emerald-700"
                    >
                      <Truck className="h-4 w-4" />
                      MAIN DE RAHA HOON (I WILL SUPPLY)
                    </button>
                  </div>
                )}

                {/* Admin Override Controls */}
                {role === 'admin' && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3">
                    <select
                      aria-label="Admin Appoint or Reassign Staff"
                      value={alert.assignedStaffId || ''}
                      onChange={(e) => {
                        const st = state.staff.find((s) => s.id === e.target.value);
                        if (st) {
                          dispatchAction({
                            type: 'ASSIGN_ALERT',
                            alertId: alert.id,
                            staffId: st.id,
                            staffName: st.name,
                          });
                        }
                      }}
                      className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold"
                    >
                      <option value="">Admin Override: Appoint / Reassign Rider...</option>
                      {state.staff.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.role})
                        </option>
                      ))}
                    </select>

                    {alert.status !== 'Delivered' && (
                      <button
                        type="button"
                        onClick={() => {
                          emergencySiren.stop();
                          dispatchAction({
                            type: 'UPDATE_ALERT_STATUS',
                            alertId: alert.id,
                            status: 'Delivered',
                          });
                        }}
                        className="ml-auto inline-flex items-center gap-1 rounded-xl bg-emerald-700 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-emerald-800"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Resolved / Received
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MODULE C: LIVE FOOD INVENTORY, WASTAGE, PER-HEAD & 5-DAY TOGGLE */}
      {activeTab === 'inventory' && (
        <div className="space-y-6">
          {/* 5-Day Hajj Exclusion Toggle + Auto-Indent KPIs */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="glass-card rounded-2xl p-4">
              <Users className="mb-1.5 h-5 w-5 text-[#3B0A54]" />
              <p className="text-[11px] font-bold text-slate-500">Active Hajjis (30 Bldgs)</p>
              <p className="font-heading text-xl font-extrabold text-[#3B0A54]">
                {indentMetrics.totalHajjis.toLocaleString()}
              </p>
            </div>
            <div className="glass-card rounded-2xl p-4">
              <Calculator className="mb-1.5 h-5 w-5 text-amber-600" />
              <p className="text-[11px] font-bold text-slate-500">Avg Consumption / Hajji</p>
              <p className="font-heading text-xl font-extrabold text-slate-900">
                {indentMetrics.perHeadGrams} g
              </p>
            </div>
            <div className="glass-card rounded-2xl border-2 border-amber-400 p-4">
              <PackageCheck className="mb-1.5 h-5 w-5 text-emerald-600" />
              <p className="text-[11px] font-bold text-slate-500">Tomorrow&apos;s Recommended Prep</p>
              <p className="font-heading text-xl font-extrabold text-emerald-700">
                {state.minaPauseActive ? 'PAUSED (0 kg)' : `${indentMetrics.recommendedTomorrowKg.toLocaleString()} kg`}
              </p>
            </div>
            <div className="glass-card rounded-2xl p-4">
              <FileSpreadsheet className="mb-1.5 h-5 w-5 text-rose-600" />
              <p className="text-[11px] font-bold text-slate-500">Wastage Rate</p>
              <p className="font-heading text-xl font-extrabold text-rose-700">
                {indentMetrics.wastagePct}%
              </p>
            </div>
            <div className="glass-card flex flex-col justify-between rounded-2xl p-4">
              <p className="text-[11px] font-bold text-slate-600">Mina, Muzdalifah &amp; Arafat</p>
              <button
                type="button"
                onClick={() =>
                  dispatchAction({ type: 'TOGGLE_MINA_PAUSE', active: !state.minaPauseActive })
                }
                className={`mt-2 inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold transition ${
                  state.minaPauseActive
                    ? 'bg-amber-500 text-purple-950'
                    : 'bg-[#3B0A54] text-white hover:bg-purple-900'
                }`}
              >
                {state.minaPauseActive ? (
                  <>
                    <PlayCircle className="h-4 w-4" />
                    5-Day Mode: ON
                  </>
                ) : (
                  <>
                    <PauseCircle className="h-4 w-4" />
                    Enable 5-Day Mode
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Meal Closing Entry Form */}
          <form
            onSubmit={handleSaveInventory}
            className="glass-card grid gap-3 rounded-3xl p-5 sm:grid-cols-6"
          >
            <div>
              <label htmlFor="inv-bldg" className="mb-1 block text-xs font-bold text-slate-700">
                Building
              </label>
              <select
                id="inv-bldg"
                disabled={role === 'staff'}
                value={role === 'staff' ? staffBuildingNo : invBuilding}
                onChange={(e) => setInvBuilding(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold disabled:bg-slate-100"
              >
                {state.buildings.map((b) => (
                  <option key={b.buildingNo} value={b.buildingNo}>
                    Bldg #{b.buildingNo}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="inv-meal" className="mb-1 block text-xs font-bold text-slate-700">
                Meal
              </label>
              <select
                id="inv-meal"
                value={invMeal}
                onChange={(e) => setInvMeal(e.target.value as MealType)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold"
              >
                {MEAL_TYPES.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="inv-disp" className="mb-1 block text-xs font-bold text-slate-700">
                Kitchen Dispatched
              </label>
              <input
                id="inv-disp"
                type="number"
                min={0}
                value={invDispatched}
                onChange={(e) => setInvDispatched(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold"
              />
            </div>
            <div>
              <label htmlFor="inv-waste" className="mb-1 block text-xs font-bold text-slate-700">
                Meal Closing Leftover
              </label>
              <input
                id="inv-waste"
                type="number"
                min={0}
                value={invWastage}
                onChange={(e) => setInvWastage(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold"
              />
            </div>
            <div>
              <label htmlFor="inv-unit" className="mb-1 block text-xs font-bold text-slate-700">
                Unit
              </label>
              <input
                id="inv-unit"
                type="text"
                value={invUnit}
                onChange={(e) => setInvUnit(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                className="w-full rounded-xl bg-[#3B0A54] px-4 py-2.5 text-xs font-extrabold text-white hover:bg-purple-900"
              >
                Log Meal Closing
              </button>
            </div>
          </form>

          {/* 30-Building Live Stock Ledger */}
          <div
            tabIndex={0}
            role="region"
            aria-labelledby="inv-ledger-caption"
            className="table-wrapper glass-card rounded-3xl p-2"
          >
            <table className="text-left text-xs sm:text-sm">
              <caption id="inv-ledger-caption" className="sr-only">
                30-Building Live Food Stock Ledger
              </caption>
              <thead className="bg-[#3B0A54] text-white">
                <tr>
                  <th className="rounded-tl-2xl px-4 py-3 font-bold">Building</th>
                  <th className="px-4 py-3 font-bold">Meal</th>
                  <th className="px-4 py-3 font-bold">Active Hajjis</th>
                  <th className="px-4 py-3 font-bold">Dispatched</th>
                  <th className="px-4 py-3 font-bold">Transfers In (+)</th>
                  <th className="px-4 py-3 font-bold">Transfers Out (-)</th>
                  <th className="px-4 py-3 font-bold">Leftover / Wastage</th>
                  <th className="rounded-tr-2xl px-4 py-3 font-bold">Net Consumed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-purple-900/10 bg-white">
                {state.inventory.map((row, idx) => {
                  const netConsumed = Math.max(
                    0,
                    row.dispatchedQty + row.emergencyInQty - row.emergencyOutQty - row.leftoverWastageQty
                  );
                  return (
                    <tr key={`${row.buildingNo}-${row.mealType}-${idx}`} className="hover:bg-purple-50/50">
                      <th className="px-4 py-3 font-heading font-extrabold text-[#3B0A54]">
                        Building #{row.buildingNo}
                      </th>
                      <td className="px-4 py-3 font-semibold text-slate-700">{row.mealType}</td>
                      <td className="px-4 py-3">{row.activeHajjis}</td>
                      <td className="px-4 py-3 font-bold">
                        {row.dispatchedQty} {row.unit}
                      </td>
                      <td className="px-4 py-3 font-bold text-emerald-700">+{row.emergencyInQty}</td>
                      <td className="px-4 py-3 font-bold text-amber-700">-{row.emergencyOutQty}</td>
                      <td className="px-4 py-3 font-bold text-rose-700">
                        {row.leftoverWastageQty} {row.unit}
                      </td>
                      <td className="px-4 py-3 font-extrabold text-[#3B0A54]">
                        {netConsumed} {row.unit}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODULE D: STAFF LIVE GPS TRACKING MAP */}
      {activeTab === 'gps' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="glass-card relative overflow-hidden rounded-3xl p-5 lg:col-span-8">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-heading text-lg font-extrabold text-[#3B0A54]">
                  Azizia (Makkah) Sector — 30-Building &amp; Fleet GPS
                </h2>
                <p className="text-xs text-slate-600">
                  Live markers with battery % &amp; last-seen status across Azizia North, Central &amp; South
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  aria-label="Target Building"
                  value={targetGpsBuilding}
                  onChange={(e) => setTargetGpsBuilding(Number(e.target.value))}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold"
                >
                  {state.buildings.map((b) => (
                    <option key={b.buildingNo} value={b.buildingNo}>
                      Target: Bldg #{b.buildingNo}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => handleAssignNearestStaff(targetGpsBuilding)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#F59E0B] px-3.5 py-2 text-xs font-extrabold text-purple-950 shadow hover:bg-amber-400"
                >
                  <Navigation className="h-3.5 w-3.5" />
                  1-Click Assign Nearest Staff
                </button>
              </div>
            </div>

            <div className="relative h-[430px] w-full overflow-hidden rounded-2xl border border-purple-900/15 bg-gradient-to-br from-purple-50 via-white to-amber-50">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-20"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, #3B0A54 1px, transparent 1px), linear-gradient(to bottom, #3B0A54 1px, transparent 1px)',
                  backgroundSize: '48px 48px',
                }}
              />

              {state.buildings.map((b) => (
                <button
                  key={b.buildingNo}
                  type="button"
                  onClick={() => setTargetGpsBuilding(b.buildingNo)}
                  title={`${b.name} (${b.activeHajjis} Hajjis)`}
                  style={{ left: `${b.latOffset}%`, top: `${b.lngOffset}%` }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-lg px-1.5 py-0.5 text-[10px] font-extrabold shadow transition ${
                    targetGpsBuilding === b.buildingNo
                      ? 'z-20 scale-125 bg-red-600 text-white ring-2 ring-amber-300'
                      : 'bg-purple-900/80 text-white hover:bg-[#3B0A54]'
                  }`}
                >
                  B{b.buildingNo}
                </button>
              ))}

              {state.staff.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSelectedStaffId(s.id)}
                  style={{ left: `${s.mapX}%`, top: `${s.mapY}%` }}
                  className={`absolute z-30 -translate-x-1/2 -translate-y-1/2 flex items-center gap-1 rounded-full border-2 border-white px-2.5 py-1 text-[10px] font-extrabold shadow-lg transition ${
                    s.status === 'Delivering Shortage'
                      ? 'bg-amber-500 text-purple-950'
                      : s.status === 'Available'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-sky-600 text-white'
                  } ${selectedStaffId === s.id ? 'ring-4 ring-[#3B0A54]/40 scale-110' : ''}`}
                >
                  <MapPin className="h-3 w-3" />
                  {s.id}
                </button>
              ))}
            </div>
          </div>

          <div className="glass-card space-y-3 rounded-3xl p-5 lg:col-span-4">
            <h3 className="font-heading text-base font-extrabold text-[#3B0A54]">
              Live Field Staff &amp; Vans
            </h3>
            <div className="max-h-[430px] space-y-2.5 overflow-y-auto pr-1">
              {state.staff.map((s) => (
                <div
                  key={s.id}
                  onClick={() => setSelectedStaffId(s.id)}
                  className={`cursor-pointer rounded-2xl border p-3.5 transition ${
                    selectedStaffId === s.id
                      ? 'border-[#3B0A54] bg-purple-50'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-heading text-xs font-extrabold text-[#3B0A54]">
                      {s.name}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        s.status === 'Available'
                          ? 'bg-emerald-100 text-emerald-900'
                          : s.status === 'Delivering Shortage'
                          ? 'bg-amber-200 text-amber-950'
                          : 'bg-sky-100 text-sky-900'
                      }`}
                    >
                      {s.status}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-600">
                    {s.role} {s.vehicle ? `• ${s.vehicle}` : ''}{' '}
                    {s.assignedBuilding ? `• Bldg #${s.assignedBuilding}` : '• Central Kitchen'}
                  </p>
                  <div className="mt-1.5 flex items-center gap-3 text-[10px] font-semibold text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <BatteryCharging className="h-3.5 w-3.5 text-emerald-600" />
                      {s.batteryPct}%
                    </span>
                    <span>Last seen: {s.lastSeen}</span>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      dispatchAction({
                        type: 'ASSIGN_STAFF_GPS',
                        staffId: s.id,
                        buildingNo: targetGpsBuilding,
                        status: 'Delivering Shortage',
                      });
                      showNotice(`Assigned ${s.name} to Building #${targetGpsBuilding}`);
                    }}
                    className="mt-2 inline-flex items-center gap-1 rounded-lg bg-[#3B0A54] px-2.5 py-1 text-[10px] font-bold text-white hover:bg-purple-900"
                  >
                    <Building2 className="h-3 w-3" />
                    Assign to Bldg #{targetGpsBuilding}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MODULE E: COVER ID, PACKAGE & THERMOS TIFFIN TRACKER */}
      {activeTab === 'tiffin' && (
        <div className="space-y-5">
          <div className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-3xl p-5">
            <div>
              <h2 className="font-heading text-lg font-extrabold text-[#3B0A54]">
                Cover ID, Package &amp; 4-Compartment Thermos Tiffin Tracker
              </h2>
              <p className="text-xs text-slate-600">
                Track ₹42,000 India Booking vs. ₹47,000 Saudi Booking, payment status, and Thermos Tiffin + Water Flask handover.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  aria-label="Search Cover ID or Pilgrim Name"
                  placeholder="Search Cover ID or Name..."
                  value={coverSearch}
                  onChange={(e) => setCoverSearch(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs font-semibold"
                />
              </div>
              <select
                aria-label="Filter by Building"
                value={coverBuildingFilter}
                onChange={(e) =>
                  setCoverBuildingFilter(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))
                }
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
              >
                <option value="ALL">All 30 Buildings</option>
                {state.buildings.map((b) => (
                  <option key={b.buildingNo} value={b.buildingNo}>
                    Building #{b.buildingNo}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div
            tabIndex={0}
            role="region"
            aria-labelledby="cover-table-caption"
            className="table-wrapper glass-card rounded-3xl p-2"
          >
            <table className="text-left text-xs sm:text-sm">
              <caption id="cover-table-caption" className="sr-only">
                Hajji Cover ID Package and Thermos Tiffin Tracker
              </caption>
              <thead className="bg-[#3B0A54] text-white">
                <tr>
                  <th className="rounded-tl-2xl px-4 py-3 font-bold">Cover ID</th>
                  <th className="px-4 py-3 font-bold">Head Pilgrim</th>
                  <th className="px-4 py-3 font-bold">Building</th>
                  <th className="px-4 py-3 font-bold">Group</th>
                  <th className="px-4 py-3 font-bold">Package Type</th>
                  <th className="px-4 py-3 font-bold">Payment</th>
                  <th className="rounded-tr-2xl px-4 py-3 font-bold">Thermos Tiffin &amp; Flask</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-purple-900/10 bg-white">
                {filteredCovers.map((c) => (
                  <tr key={c.coverId} className="hover:bg-purple-50/50">
                    <th className="px-4 py-3 font-heading font-extrabold text-[#3B0A54]">
                      {c.coverId}
                    </th>
                    <td className="px-4 py-3 font-semibold text-slate-800">{c.headName}</td>
                    <td className="px-4 py-3 font-bold">Bldg #{c.buildingNo}</td>
                    <td className="px-4 py-3">{c.groupSize} Hujjaj</td>
                    <td className="px-4 py-3 text-xs font-bold text-purple-900">{c.packageType}</td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() =>
                          dispatchAction({
                            type: 'UPDATE_COVER_PACKAGE',
                            coverId: c.coverId,
                            paymentStatus: c.paymentStatus === 'Paid' ? '50% Advance' : 'Paid',
                          })
                        }
                        className={`rounded-full px-3 py-1 text-[11px] font-extrabold ${
                          c.paymentStatus === 'Paid'
                            ? 'bg-emerald-100 text-emerald-900'
                            : 'bg-amber-100 text-amber-950'
                        }`}
                      >
                        {c.paymentStatus}
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() =>
                          dispatchAction({
                            type: 'UPDATE_COVER_PACKAGE',
                            coverId: c.coverId,
                            tiffinStatus: c.tiffinStatus === 'Issued' ? 'Pending' : 'Issued',
                          })
                        }
                        className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-extrabold ${
                          c.tiffinStatus === 'Issued'
                            ? 'bg-emerald-600 text-white'
                            : 'bg-rose-100 text-rose-900'
                        }`}
                      >
                        <Package className="h-3 w-3" />
                        {c.tiffinStatus}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODULE F: OFFLINE QUEUE & 1-CLICK DAILY WHATSAPP REPORT */}
      {activeTab === 'report' && (
        <div className="space-y-6">
          <div className="glass-card flex flex-wrap items-center justify-between gap-4 rounded-3xl p-6">
            <div>
              <h2 className="font-heading text-lg font-extrabold text-[#3B0A54]">
                Offline Sync Queue &amp; Resilience
              </h2>
              <p className="text-xs text-slate-600">
                Status: <strong>{isOnline ? 'Online' : 'Offline'}</strong> • Queued offline actions:{' '}
                <strong>{pendingOfflineCount}</strong>
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setSimulatedOffline(!simulatedOffline)}
                className="rounded-xl border border-purple-900/20 bg-white px-4 py-2 text-xs font-bold text-[#3B0A54] hover:bg-purple-50"
              >
                {simulatedOffline ? 'Go Back Online (Auto-Sync)' : 'Simulate Offline Mode'}
              </button>
              {pendingOfflineCount > 0 && isOnline && (
                <button
                  type="button"
                  onClick={syncOfflineQueueNow}
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white"
                >
                  Flush {pendingOfflineCount} Queued Item(s)
                </button>
              )}
            </div>
          </div>

          <div className="glass-card space-y-5 rounded-3xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-heading text-lg font-extrabold text-[#3B0A54]">
                  1-Click Daily WhatsApp Summary
                </h2>
                <p className="text-xs text-slate-600">
                  Formats today&apos;s meals served, shortages resolved, leftover/wastage stats, and A/B/C/D Hajji review scores.
                </p>
              </div>
              <button
                type="button"
                onClick={handleGenerateReport}
                className="inline-flex items-center gap-2 rounded-2xl bg-[#3B0A54] px-5 py-3 text-xs font-extrabold text-white shadow hover:bg-purple-900"
              >
                <MessageCircle className="h-4 w-4 text-amber-300" />
                Generate Daily WhatsApp Summary
              </button>
            </div>

            {reportText && (
              <div className="space-y-3">
                <textarea
                  aria-label="WhatsApp Daily Report"
                  rows={15}
                  value={reportText}
                  onChange={(e) => setReportText(e.target.value)}
                  className="w-full rounded-2xl border border-slate-300 bg-white p-4 font-mono text-xs leading-relaxed text-slate-800"
                />
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={handleCopyReport}
                    className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-extrabold text-purple-950 hover:bg-amber-300"
                  >
                    <ClipboardCopy className="h-4 w-4" />
                    {copiedReport ? 'Copied to Clipboard!' : 'Copy / Share to WhatsApp'}
                  </button>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(reportText)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-700"
                  >
                    <MessageCircle className="h-4 w-4" />
                    Open in WhatsApp
                  </a>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
