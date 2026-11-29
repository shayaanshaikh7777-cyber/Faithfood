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
import { AlertUrgency, MealType } from '@/types/faithfood';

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

  useEffect(() => {
    Promise.resolve().then(() => {
      setCurrentDay(getCurrentDayName());
      setMealType(getCurrentMealType());
    });
  }, []);

  const todaysItems = state.menu[currentDay]?.[mealType] || [];

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-6 sm:px-6">
      {/* Staff Mobile Header */}
      <div className="mb-5 rounded-3xl bg-[#240436] p-5 text-white shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FBBF24] px-3 py-0.5 text-[10px] font-extrabold text-[#160222]">
            <Building2 className="h-3.5 w-3.5" />
            STAFF FIELD APP
          </span>
          <span className="inline-flex items-center gap-1 text-xs font-bold text-[#F4EFE6]">
            {isOnline ? <Wifi className="h-3.5 w-3.5 text-emerald-400" /> : <WifiOff className="h-3.5 w-3.5 text-amber-400" />}
            {isOnline ? 'Online' : `Offline (${pendingOfflineCount} queued)`}
          </span>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-serif-display text-xl font-extrabold text-white">
            Building #{myBuilding} Supervisor
          </h1>
          <select
            aria-label="Select Your Building"
            value={myBuilding}
            onChange={(e) => setMyBuilding(Number(e.target.value))}
            className="rounded-xl border border-[#FBBF24]/50 bg-[#160222] px-3 py-2 text-xs font-extrabold text-[#FBBF24]"
          >
            {state.buildings.map((b) => (
              <option key={b.buildingNo} value={b.buildingNo}>
                Building #{b.buildingNo}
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

        <div className="flex flex-wrap gap-1.5">
          {QUICK_SHORTAGE_ITEMS.map((q) => (
            <button
              key={q.name}
              type="button"
              onClick={() => {
                setItemName(q.name);
                setQty(q.defaultQty);
                setUnit(q.unit);
              }}
              className={`rounded-full px-3 py-1 text-xs font-bold ${
                itemName === q.name ? 'bg-red-600 text-white' : 'bg-[#F4EFE6] text-[#240436]'
              }`}
            >
              {q.name}
            </button>
          ))}
          {todaysItems.slice(0, 4).map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => {
                setItemName(d.name);
                setQty(2);
                setUnit('trays');
              }}
              className={`rounded-full px-3 py-1 text-xs font-bold ${
                itemName === d.name ? 'bg-red-600 text-white' : 'bg-purple-100 text-[#3B0A54]'
              }`}
            >
              {d.name}
            </button>
          ))}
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

      {/* Active Alerts to Claim */}
      <div className="space-y-3">
        <h2 className="font-serif-display text-lg font-extrabold text-[#240436]">
          Active Building Alerts ({state.alerts.filter((a) => a.status !== 'Delivered').length})
        </h2>
        {state.alerts
          .filter((a) => a.status !== 'Delivered')
          .map((alert) => (
            <div key={alert.id} className="glass-card rounded-2xl p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-lg bg-[#240436] px-2.5 py-1 text-xs font-extrabold text-[#FBBF24]">
                  Building #{alert.buildingNo}
                </span>
                <span className="text-xs font-extrabold text-red-700">{alert.status}</span>
              </div>
              <p className="mt-2 font-bold text-[#160222]">
                {alert.remainingQty} {alert.unit} — {alert.itemName}
              </p>
              {alert.status === 'Unclaimed' && (
                <button
                  type="button"
                  onClick={() => {
                    dispatchAction({
                      type: 'CLAIM_ALERT',
                      alertId: alert.id,
                      claimedByBuilding: myBuilding,
                      claimedByStaff: `Building #${myBuilding} Supervisor`,
                      claimedQty: alert.remainingQty,
                      etaMinutes: 5,
                    });
                    showNotice(`You claimed ${alert.remainingQty} ${alert.unit} for Building #${alert.buildingNo}`);
                  }}
                  className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-700"
                >
                  <Truck className="h-4 w-4" />
                  MAIN DE RAHA HOON (I WILL SUPPLY)
                </button>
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
