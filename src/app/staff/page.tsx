'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Flame,
  ShieldCheck,
  Truck,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useFaithFood } from '@/context/FaithFoodContext';
import { getCurrentDayName, getCurrentMealType, MEAL_TYPES } from '@/lib/seedData';
import { emergencySiren } from '@/lib/audioSiren';
import { AlertUrgency, MealType } from '@/types/faithfood';

const ONE_TAP_STAPLES = [
  { label: '+50 Rumali Roti', item: 'Rumali Roti', qty: 50, unit: 'pcs' },
  { label: '+100 Rumali Roti', item: 'Rumali Roti', qty: 100, unit: 'pcs' },
  { label: '+1 Flask Tea', item: 'Tea', qty: 1, unit: 'flask' },
  { label: '+1 Tray Sabzi/Dal/Rice', item: 'Sabzi / Dal / Rice', qty: 1, unit: 'tray' },
];

export default function StaffFieldAppPage() {
  const { state, dispatchAction, isOnline, pendingOfflineCount } = useFaithFood();

  const [myBuilding, setMyBuilding] = useState<number>(4);
  const [currentDay, setCurrentDay] = useState(() => 'Sunday' as ReturnType<typeof getCurrentDayName>);
  const [mealType, setMealType] = useState<MealType>('Lunch');
  const [itemName, setItemName] = useState('Rumali Roti');
  const [qty, setQty] = useState(50);
  const [unit, setUnit] = useState('pcs');
  const [urgency, setUrgency] = useState<AlertUrgency>('Critical');
  const [notice, setNotice] = useState<string | null>(null);
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [sirenTesting, setSirenTesting] = useState(false);

  // Per-alert self-claim inputs
  const [claimQtyMap, setClaimQtyMap] = useState<Record<string, number>>({});
  const [claimEtaMap, setClaimEtaMap] = useState<Record<string, number>>({});

  useEffect(() => {
    Promise.resolve().then(() => {
      setCurrentDay(getCurrentDayName());
      setMealType(getCurrentMealType());
    });
  }, []);

  const todaysItems = state.menu[currentDay]?.[mealType] || [];
  const unclaimedAlerts = state.alerts.filter((a) => a.status === 'Unclaimed');

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-6 sm:px-6">
      {/* Flashing Priority Banner on Staff Screens */}
      {unclaimedAlerts.length > 0 && (
        <div className="emergency-pulse mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-gradient-to-r from-red-700 via-red-600 to-[#F39C12] p-4 text-white shadow-xl">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-6 w-6 animate-bounce text-[#FBBF24]" />
            <div>
              <p className="text-xs font-extrabold uppercase">
                URGENT: {unclaimedAlerts.length} BUILDING SHORTAGE(S)
              </p>
              <p className="text-[11px] font-semibold">
                Building #{unclaimedAlerts.map((a) => a.buildingNo).join(', #')} needs immediate help!
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Staff Mobile Header */}
      <div className="mb-5 rounded-3xl bg-[#240436] p-5 text-white shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FBBF24] px-3 py-0.5 text-[10px] font-extrabold text-[#160222]">
            <Building2 className="h-3.5 w-3.5" />
            STAFF FIELD APP
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                emergencySiren.unlock();
                setAudioUnlocked(true);
                if (sirenTesting) {
                  emergencySiren.stop();
                  setSirenTesting(false);
                } else {
                  emergencySiren.start();
                  setSirenTesting(true);
                }
              }}
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[10px] font-extrabold ${
                sirenTesting
                  ? 'bg-red-600 text-white animate-pulse'
                  : audioUnlocked
                  ? 'bg-emerald-600 text-white'
                  : 'bg-[#FBBF24] text-[#160222]'
              }`}
            >
              {sirenTesting ? <VolumeX className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
              {sirenTesting ? 'Stop Siren' : audioUnlocked ? 'Audio Armed' : 'Enable Audio / Test Siren'}
            </button>
            <span className="inline-flex items-center gap-1 text-xs font-bold text-[#F4EFE6]">
              {isOnline ? <Wifi className="h-3.5 w-3.5 text-emerald-400" /> : <WifiOff className="h-3.5 w-3.5 text-amber-400" />}
              {isOnline ? 'Online' : `Offline (${pendingOfflineCount})`}
            </span>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-serif-display text-xl font-extrabold text-white">
            Building #{String(myBuilding).padStart(2, '0')} Supervisor
          </h1>
          <select
            aria-label="Select Your Building"
            value={myBuilding}
            onChange={(e) => setMyBuilding(Number(e.target.value))}
            className="rounded-xl border border-[#FBBF24]/50 bg-[#160222] px-3 py-2 text-xs font-extrabold text-[#FBBF24]"
          >
            {state.buildings.map((b) => (
              <option key={b.buildingNo} value={b.buildingNo}>
                Building #{String(b.buildingNo).padStart(2, '0')}
              </option>
            ))}
          </select>
        </div>
      </div>

      {notice && (
        <div className="mb-4 flex items-center gap-2 rounded-2xl border border-emerald-300 bg-emerald-50 p-3.5 text-xs font-bold text-emerald-900">
          <CheckCircle2 className="h-5 w-5 text-emerald-600" />
          {notice}
        </div>
      )}

      {/* Trigger Shortage Alert */}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          emergencySiren.unlock();
          const res = await dispatchAction({
            type: 'TRIGGER_ALERT',
            alert: {
              id: `ALT-${Date.now().toString().slice(-5)}`,
              buildingNo: myBuilding,
              mealType,
              itemName,
              shortageQty: qty,
              unit,
              remainingQty: qty,
              urgency,
              status: 'Unclaimed',
              triggeredBy: `Building #${myBuilding} Supervisor`,
              triggeredAt: new Date().toISOString(),
            },
          });
          if (res.ok) {
            showNotice(
              res.offlineQueued
                ? 'Saved offline — will broadcast alarm when internet returns!'
                : `Emergency Alarm broadcasted for Building #${myBuilding}!`
            );
          }
        }}
        className="glass-card mb-6 space-y-4 rounded-3xl border-2 border-red-200 p-5"
      >
        <div className="flex items-center gap-2 text-red-700">
          <Flame className="h-5 w-5" />
          <h2 className="font-serif-display text-lg font-extrabold">Send Food Shortage Alarm</h2>
        </div>

        {/* 1-Tap Staples */}
        <div>
          <p className="mb-1.5 text-[11px] font-extrabold uppercase text-[#531274]">
            1-Tap Quick Staples:
          </p>
          <div className="flex flex-wrap gap-1.5">
            {ONE_TAP_STAPLES.map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => {
                  setItemName(s.item);
                  setQty(s.qty);
                  setUnit(s.unit);
                }}
                className={`rounded-full px-3 py-1.5 text-xs font-extrabold transition ${
                  itemName === s.item && qty === s.qty
                    ? 'bg-red-600 text-white'
                    : 'bg-[#FBBF24]/25 text-[#240436] hover:bg-[#FBBF24]'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        {/* Auto-Loaded Today's Menu Items */}
        <div>
          <p className="mb-1.5 text-[11px] font-extrabold uppercase text-[#531274]">
            Today&apos;s {currentDay} {mealType} Menu:
          </p>
          <div className="flex flex-wrap gap-1.5">
            {todaysItems.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => {
                  setItemName(d.name);
                  setQty(1);
                  setUnit('tray');
                }}
                className={`rounded-full px-3 py-1 text-xs font-bold ${
                  itemName === d.name ? 'bg-red-600 text-white' : 'bg-purple-100 text-[#3B0A54]'
                }`}
              >
                {d.name}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <select
            aria-label="Meal"
            value={mealType}
            onChange={(e) => setMealType(e.target.value as MealType)}
            className="rounded-xl border border-[#E8DEC8] bg-white px-3 py-2.5 text-xs font-bold"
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
            className="rounded-xl border border-[#E8DEC8] bg-white px-3 py-2.5 text-xs font-bold"
          >
            <option value="Critical">Critical Urgency</option>
            <option value="High">High Urgency</option>
          </select>
          <input
            type="text"
            required
            value={itemName}
            onChange={(e) => setItemName(e.target.value)}
            className="rounded-xl border border-[#E8DEC8] bg-white px-3 py-2.5 text-sm font-bold"
          />
          <div className="flex gap-2">
            <input
              type="number"
              min={1}
              required
              value={qty}
              onChange={(e) => setQty(Number(e.target.value))}
              className="w-1/2 rounded-xl border border-[#E8DEC8] bg-white px-3 py-2.5 text-sm font-bold"
            />
            <input
              type="text"
              required
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              className="w-1/2 rounded-xl border border-[#E8DEC8] bg-white px-3 py-2.5 text-sm"
            />
          </div>
        </div>

        <button
          type="submit"
          className="emergency-pulse inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-red-600 px-5 py-4 text-sm font-extrabold text-white shadow-xl hover:bg-red-700"
        >
          <AlertTriangle className="h-5 w-5 text-[#FBBF24]" />
          SEND EMERGENCY ALARM
        </button>
      </form>

      {/* Active Alerts to Claim ("MAIN DE RAHA HOON") */}
      <div className="space-y-3">
        <h2 className="font-serif-display text-lg font-extrabold text-[#240436]">
          Active 30-Building Alerts ({state.alerts.filter((a) => a.status !== 'Delivered').length})
        </h2>
        {state.alerts
          .filter((a) => a.status !== 'Delivered')
          .map((alert) => (
            <div key={alert.id} className="glass-card rounded-2xl p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-lg bg-[#240436] px-2.5 py-1 text-xs font-extrabold text-[#FBBF24]">
                  Building #{String(alert.buildingNo).padStart(2, '0')}
                </span>
                <span className="text-xs font-extrabold text-red-700">
                  {alert.status === 'Claimed' && alert.claimedByBuilding
                    ? `CLAIMED BY BLDG #${alert.claimedByBuilding}`
                    : alert.status.toUpperCase()}
                </span>
              </div>
              <p className="mt-2 font-bold text-[#160222]">
                {alert.remainingQty} {alert.unit} — {alert.itemName} ({alert.mealType})
              </p>

              {alert.status === 'Unclaimed' && (
                <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-[#F4EFE6] p-2.5">
                  <input
                    type="number"
                    min={1}
                    max={alert.remainingQty}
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
                        claimedByStaff: `Building #${myBuilding} Supervisor`,
                        claimedQty: Math.min(cQty, alert.remainingQty),
                        etaMinutes: cEta,
                      });
                      showNotice(
                        `Claimed ${Math.min(cQty, alert.remainingQty)} ${alert.unit} for Building #${alert.buildingNo} (ETA ${cEta}m)`
                      );
                    }}
                    className="ml-auto inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white shadow hover:bg-emerald-700"
                  >
                    <Truck className="h-4 w-4" />
                    MAIN DE RAHA HOON (I WILL SUPPLY)
                  </button>
                </div>
              )}
            </div>
          ))}
      </div>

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
