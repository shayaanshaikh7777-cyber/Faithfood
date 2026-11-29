'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  BatteryCharging,
  Building2,
  ExternalLink,
  MapPin,
  Navigation,
  Phone,
  Radio,
  Save,
} from 'lucide-react';
import { useFaithFood } from '@/context/FaithFoodContext';
import { haversineMeters } from '@/lib/seedData';
import { getSupabaseClient } from '@/lib/supabase';
import { BuildingInfo, StaffMember } from '@/types/faithfood';

interface AdminLiveGpsMapProps {
  onToast: (msg: string) => void;
}

declare global {
  interface Window {
    google?: {
      maps: {
        Map: new (el: HTMLElement, opts: Record<string, unknown>) => unknown;
        Marker: new (opts: Record<string, unknown>) => {
          setMap: (m: unknown) => void;
          addListener: (ev: string, cb: () => void) => void;
        };
        SymbolPath: { CIRCLE: unknown };
      };
    };
  }
}

export function AdminLiveGpsMap({ onToast }: AdminLiveGpsMapProps) {
  const { state, dispatchAction, refreshState } = useFaithFood();
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<unknown>(null);
  const markersRef = useRef<Array<{ setMap: (m: unknown) => void }>>([]);

  const [mapsReady, setMapsReady] = useState(false);
  const [targetBuildingNo, setTargetBuildingNo] = useState<number>(7);
  const [selectedStaff, setSelectedStaff] = useState<StaffMember | null>(state.staff[0] || null);
  const [selectedBldg, setSelectedBldg] = useState<BuildingInfo | null>(null);
  const [editLat, setEditLat] = useState<string>('');
  const [editLng, setEditLng] = useState<string>('');

  // Subscribe to Supabase Realtime staff_locations
  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    const ch = supabase
      .channel('admin-staff-locations-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'staff_locations' },
        () => {
          refreshState();
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [refreshState]);

  // Load Google Maps JavaScript API if key is configured
  useEffect(() => {
    if (!apiKey || typeof window === 'undefined') return;
    if (window.google?.maps) {
      Promise.resolve().then(() => setMapsReady(true));
      return;
    }
    const existing = document.getElementById('ffi-google-maps-script');
    if (existing) return;
    const script = document.createElement('script');
    script.id = 'ffi-google-maps-script';
    script.src = `https://maps.googleapis.com/maps/api/js?key=${apiKey}`;
    script.async = true;
    script.onload = () => setMapsReady(true);
    document.head.appendChild(script);
  }, [apiKey]);

  // Initialize Google Map & Plot 30 Buildings + Live Staff Markers
  useEffect(() => {
    if (!mapsReady || !mapContainerRef.current || !window.google?.maps) return;
    const gmaps = window.google.maps;

    if (!mapInstanceRef.current) {
      mapInstanceRef.current = new gmaps.Map(mapContainerRef.current, {
        center: { lat: 21.4045, lng: 39.8732 },
        zoom: 15,
        mapTypeControl: false,
        streetViewControl: false,
      });
    }

    // Clear old markers
    markersRef.current.forEach((m) => m.setMap(null));
    markersRef.current = [];

    // 30 Building Pins (Royal Purple / Saffron Gold)
    state.buildings.forEach((b) => {
      const marker = new gmaps.Marker({
        position: { lat: b.lat, lng: b.lng },
        map: mapInstanceRef.current,
        title: `Building #${String(b.buildingNo).padStart(2, '0')} (${b.activeHajjis} Hajjis)`,
        label: {
          text: `${b.buildingNo}`,
          color: '#FBBF24',
          fontSize: '10px',
          fontWeight: 'bold',
        },
        icon: {
          path: gmaps.SymbolPath.CIRCLE,
          scale: b.buildingNo === targetBuildingNo ? 11 : 8,
          fillColor: b.buildingNo === targetBuildingNo ? '#DC2626' : '#3B0A54',
          fillOpacity: 1,
          strokeColor: '#FBBF24',
          strokeWeight: 2,
        },
      });
      marker.addListener('click', () => {
        setTargetBuildingNo(b.buildingNo);
        setSelectedBldg(b);
        setEditLat(String(b.lat));
        setEditLng(String(b.lng));
      });
      markersRef.current.push(marker);
    });

    // Live Staff & Rider Pins
    state.staff.forEach((s) => {
      const color = !s.active
        ? '#64748B'
        : s.status === 'Delivering Shortage'
        ? '#F59E0B'
        : '#10B981';

      const marker = new gmaps.Marker({
        position: { lat: s.lat, lng: s.lng },
        map: mapInstanceRef.current,
        title: `${s.name} (${s.role})`,
        label: {
          text: s.id,
          color: '#FFFFFF',
          fontSize: '9px',
          fontWeight: 'bold',
        },
        icon: {
          path: gmaps.SymbolPath.CIRCLE,
          scale: 11,
          fillColor: color,
          fillOpacity: 1,
          strokeColor: '#FFFFFF',
          strokeWeight: 2.5,
        },
      });
      marker.addListener('click', () => {
        setSelectedStaff(s);
        setSelectedBldg(null);
      });
      markersRef.current.push(marker);
    });
  }, [mapsReady, state.buildings, state.staff, targetBuildingNo]);

  const handleAssignToShortage = async (staff: StaffMember) => {
    const openAlert =
      state.alerts.find((a) => a.buildingNo === targetBuildingNo && a.status !== 'Delivered') ||
      state.alerts.find((a) => a.status === 'Unclaimed');

    await dispatchAction({
      type: 'ASSIGN_STAFF_GPS',
      staffId: staff.id,
      buildingNo: openAlert ? openAlert.buildingNo : targetBuildingNo,
      status: 'Delivering Shortage',
    });

    if (openAlert) {
      await dispatchAction({
        type: 'ASSIGN_ALERT',
        alertId: openAlert.id,
        staffId: staff.id,
        staffName: staff.name,
      });
      onToast(`Assigned ${staff.name} to active shortage at Building #${openAlert.buildingNo}`);
    } else {
      onToast(`Dispatched ${staff.name} to Building #${targetBuildingNo}`);
    }
  };

  const targetBldgObj = state.buildings.find((b) => b.buildingNo === targetBuildingNo);

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      {/* Map Column */}
      <div className="glass-card rounded-3xl p-5 lg:col-span-8">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-serif-display text-lg font-extrabold text-[#240436]">
              Azizia Live Google Maps GPS Tracking
            </h2>
            <p className="text-[11px] text-[#531274]">
              Center: Azizia, Makkah (21.4045, 39.8732) • Click any Building or Staff pin
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              aria-label="Target Building"
              value={targetBuildingNo}
              onChange={(e) => setTargetBuildingNo(Number(e.target.value))}
              className="rounded-xl border border-[#E8DEC8] bg-white px-2.5 py-1.5 text-xs font-bold"
            >
              {state.buildings.map((b) => (
                <option key={b.buildingNo} value={b.buildingNo}>
                  Target: Bldg #{String(b.buildingNo).padStart(2, '0')}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                const candidates = state.staff.filter((s) => s.active);
                let nearest = candidates[0] || state.staff[0];
                let bestDist = Infinity;
                if (targetBldgObj) {
                  for (const c of candidates) {
                    const d = haversineMeters(c.lat, c.lng, targetBldgObj.lat, targetBldgObj.lng);
                    if (d < bestDist) {
                      bestDist = d;
                      nearest = c;
                    }
                  }
                }
                if (nearest) handleAssignToShortage(nearest);
              }}
              className="inline-flex items-center gap-1 rounded-xl bg-[#F39C12] px-3 py-1.5 text-xs font-extrabold text-[#160222]"
            >
              <Navigation className="h-3.5 w-3.5" />
              Assign Nearest Staff
            </button>
          </div>
        </div>

        {/* Google Map Canvas OR Clean Fallback Grid */}
        {apiKey ? (
          <div
            ref={mapContainerRef}
            className="h-[420px] w-full overflow-hidden rounded-2xl border border-[#E8DEC8]"
          />
        ) : (
          <div className="space-y-2">
            <div className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-950">
              Google Maps API Key not set (`NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`). Showing interactive Azizia Sector Map fallback.
            </div>
            <div className="relative h-[380px] w-full overflow-hidden rounded-2xl border border-[#E8DEC8] bg-[#FAF8F5]">
              {state.buildings.map((b) => (
                <button
                  key={b.buildingNo}
                  type="button"
                  onClick={() => {
                    setTargetBuildingNo(b.buildingNo);
                    setSelectedBldg(b);
                    setEditLat(String(b.lat));
                    setEditLng(String(b.lng));
                  }}
                  style={{ left: `${b.latOffset}%`, top: `${b.lngOffset}%` }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 rounded px-1.5 py-0.5 text-[10px] font-extrabold ${
                    targetBuildingNo === b.buildingNo
                      ? 'z-20 bg-red-600 text-white'
                      : 'bg-[#3B0A54]/85 text-[#FBBF24]'
                  }`}
                >
                  B{b.buildingNo}
                </button>
              ))}
              {state.staff.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setSelectedStaff(s);
                    setSelectedBldg(null);
                  }}
                  style={{ left: `${s.mapX}%`, top: `${s.mapY}%` }}
                  className={`absolute z-30 inline-flex -translate-x-1/2 -translate-y-1/2 items-center gap-1 rounded-full border-2 border-white px-2 py-0.5 text-[10px] font-extrabold shadow ${
                    !s.active
                      ? 'bg-slate-500 text-white'
                      : s.status === 'Delivering Shortage'
                      ? 'animate-pulse bg-[#F59E0B] text-[#160222]'
                      : 'bg-emerald-600 text-white'
                  }`}
                >
                  <Radio className="h-2.5 w-2.5" />
                  {s.id}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Building Coordinate Editor when a Building Marker is Clicked */}
        {selectedBldg && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await dispatchAction({
                type: 'UPDATE_BUILDING_COORDS',
                buildingNo: selectedBldg.buildingNo,
                lat: Number(editLat),
                lng: Number(editLng),
              });
              onToast(`Saved GPS coordinates for Building #${selectedBldg.buildingNo}`);
            }}
            className="mt-3 flex flex-wrap items-end gap-2 rounded-2xl border border-[#E8DEC8] bg-[#F4EFE6] p-3"
          >
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#240436]">
              <Building2 className="h-4 w-4 text-[#D97706]" />
              Edit Building #{String(selectedBldg.buildingNo).padStart(2, '0')} GPS:
            </div>
            <input
              type="text"
              aria-label="Latitude"
              value={editLat}
              onChange={(e) => setEditLat(e.target.value)}
              className="w-28 rounded-lg border border-[#E8DEC8] bg-white px-2 py-1 text-xs font-bold"
            />
            <input
              type="text"
              aria-label="Longitude"
              value={editLng}
              onChange={(e) => setEditLng(e.target.value)}
              className="w-28 rounded-lg border border-[#E8DEC8] bg-white px-2 py-1 text-xs font-bold"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-lg bg-[#240436] px-3 py-1.5 text-xs font-extrabold text-[#FBBF24]"
            >
              <Save className="h-3.5 w-3.5" />
              Save Coords
            </button>
          </form>
        )}
      </div>

      {/* Right Column: Rich Staff InfoWindow Card + Roster */}
      <div className="space-y-4 lg:col-span-4">
        {selectedStaff && (
          <div className="glass-card rounded-3xl border-2 border-[#F39C12] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="rounded-full bg-[#240436] px-2.5 py-0.5 text-[10px] font-extrabold text-[#FBBF24]">
                {selectedStaff.role}
              </span>
              <span className="text-[11px] font-bold text-emerald-700">
                {selectedStaff.lastSeen}
              </span>
            </div>
            <div>
              <h3 className="font-serif-display text-lg font-extrabold text-[#240436]">
                {selectedStaff.name}
              </h3>
              <p className="text-xs font-semibold text-[#531274]">
                {selectedStaff.assignedBuilding
                  ? `Assigned: Building #${selectedStaff.assignedBuilding}`
                  : selectedStaff.assignment}{' '}
                • {selectedStaff.status}
              </p>
              <p className="mt-1 flex items-center gap-1 text-[11px] text-slate-600">
                <BatteryCharging className="h-3.5 w-3.5 text-emerald-600" />
                {selectedStaff.batteryPct}% • ({selectedStaff.lat.toFixed(4)}, {selectedStaff.lng.toFixed(4)})
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <a
                href={`tel:${selectedStaff.phone}`}
                className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-extrabold text-white"
              >
                <Phone className="h-3.5 w-3.5" />
                Call
              </a>
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${selectedStaff.lat},${selectedStaff.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-xl bg-[#F4EFE6] px-3 py-1.5 text-xs font-extrabold text-[#240436]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Directions
              </a>
              <button
                type="button"
                onClick={() => handleAssignToShortage(selectedStaff)}
                className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-[#240436] px-3 py-1.5 text-xs font-extrabold text-[#FBBF24]"
              >
                <MapPin className="h-3.5 w-3.5" />
                Assign to Shortage
              </button>
            </div>
          </div>
        )}

        <div className="glass-card max-h-[300px] space-y-2 overflow-y-auto rounded-3xl p-4">
          <h3 className="font-serif-display text-sm font-extrabold text-[#240436]">
            Live Field Staff &amp; Distance
          </h3>
          {state.staff.map((s) => {
            const distMeters = targetBldgObj
              ? haversineMeters(s.lat, s.lng, targetBldgObj.lat, targetBldgObj.lng)
              : 0;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setSelectedStaff(s)}
                className={`w-full rounded-xl border p-2.5 text-left text-xs transition ${
                  selectedStaff?.id === s.id
                    ? 'border-[#3B0A54] bg-[#F4EFE6]'
                    : 'border-[#E8DEC8] bg-white hover:bg-[#FAF8F5]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-[#240436]">{s.name}</span>
                  <span className="text-[10px] font-bold text-[#D97706]">{distMeters}m</span>
                </div>
                <p className="text-[10px] text-[#531274]">
                  {s.active ? '🟢 Active' : '⚪ Offline'} • {s.status}
                </p>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
