'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BatteryCharging,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  MapPin,
  Navigation,
  Phone,
  Radio,
  Save,
  Trash2,
} from 'lucide-react';
import { useFaithFood } from '@/context/FaithFoodContext';
import { useCmsConfig } from '@/hooks/useCmsConfig';
import { formatDistanceLabel, haversineMeters } from '@/lib/seedData';
import { getActiveClaims, isAlertDelivered } from '@/lib/alertUtils';
import { computeRoleEtaMinutes, getGoogleMapsNavUrl, getGpsFreshness } from '@/lib/gpsUtils';
import { getSupabaseClient } from '@/lib/supabase';
import { EmergencyAlert, StaffMember } from '@/types/faithfood';

interface AdminLiveGpsMapProps {
  onToast: (msg: string) => void;
}

declare global {
  interface Window {
    gm_authFailure?: () => void;
    google?: {
      maps: {
        Map: new (el: HTMLElement, opts: Record<string, unknown>) => {
          fitBounds: (bounds: unknown, padding?: number) => void;
          setCenter: (pos: { lat: number; lng: number }) => void;
          setZoom: (z: number) => void;
        };
        LatLngBounds: new () => {
          extend: (pos: { lat: number; lng: number }) => void;
        };
        Marker: new (opts: Record<string, unknown>) => {
          setMap: (m: unknown) => void;
          addListener: (ev: string, cb: () => void) => void;
        };
        Polyline: new (opts: Record<string, unknown>) => {
          setMap: (m: unknown) => void;
        };
        InfoWindow: new (opts?: Record<string, unknown>) => {
          setContent: (html: string) => void;
          open: (map: unknown, anchor?: unknown) => void;
          close: () => void;
        };
        SymbolPath: { CIRCLE: unknown };
      };
    };
  }
}

export function AdminLiveGpsMap({ onToast }: AdminLiveGpsMapProps) {
  const { state, dispatchAction, refreshState } = useFaithFood();
  const { cms, menu, isSaving: isSavingKey, saveCmsConfig } = useCmsConfig();

  const resolvedApiKey =
    cms.googleMapsApiKey?.trim() || process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY?.trim() || '';

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<InstanceType<NonNullable<Window['google']>['maps']['Map']> | null>(null);
  const markersRef = useRef<Array<{ setMap: (m: unknown) => void }>>([]);
  const polylinesRef = useRef<Array<{ setMap: (m: unknown) => void }>>([]);
  const infoWindowRef = useRef<InstanceType<NonNullable<Window['google']>['maps']['InfoWindow']> | null>(null);
  const [nowMs, setNowMs] = useState<number>(0);

  useEffect(() => {
    Promise.resolve().then(() => setNowMs(Date.now()));
    const id = setInterval(() => setNowMs(Date.now()), 5000);
    return () => clearInterval(id);
  }, []);

  const [keyInput, setKeyInput] = useState<string>(cms.googleMapsApiKey || '');
  const [showKey, setShowKey] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(!resolvedApiKey);
  const [authError, setAuthError] = useState<string | null>(null);
  const [keyError, setKeyError] = useState<string | null>(null);

  const [mapsReady, setMapsReady] = useState(false);
  const [selectedStaff, setSelectedStaff] = useState<StaffMember | null>(null);
  const [selectedAlert, setSelectedAlert] = useState<EmergencyAlert | null>(null);

  // Track ONLY non-Admin online staff & riders
  const onlineNonAdminStaff = useMemo(
    () =>
      state.staff.filter(
        (s) =>
          s.active &&
          s.isOnlineDuty !== false &&
          s.role !== 'Sub-Admin'
      ),
    [state.staff]
  );

  // Active emergency alerts with live requester GPS coordinates
  const activeSosAlerts = useMemo(
    () => state.alerts.filter((a) => !isAlertDelivered(a.status)),
    [state.alerts]
  );

  const primarySos = selectedAlert || activeSosAlerts[0] || null;

  useEffect(() => {
    Promise.resolve().then(() => {
      setKeyInput(cms.googleMapsApiKey || '');
      if (cms.googleMapsApiKey?.trim() || process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY?.trim()) {
        setSettingsOpen(false);
      }
    });
  }, [cms.googleMapsApiKey]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const supabase = getSupabaseClient();
    if (!supabase) return;
    let ch: ReturnType<typeof supabase.channel> | null = null;
    try {
      ch = supabase
        .channel(`admin-gps-realtime-${Math.random().toString(36).slice(2)}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'staff_locations' },
          () => {
            refreshState();
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'emergency_alerts' },
          () => {
            refreshState();
          }
        )
        .subscribe();
    } catch (err) {
      console.error('[AdminLiveGpsMap] Realtime subscribe error:', err);
    }
    return () => {
      if (ch) {
        supabase.removeChannel(ch);
      }
    };
  }, [refreshState]);

  // Dynamic Google Maps JS Loader
  useEffect(() => {
    if (!resolvedApiKey || typeof window === 'undefined') {
      Promise.resolve().then(() => setMapsReady(false));
      return;
    }

    window.gm_authFailure = () => {
      setAuthError(
        'Invalid or Restricted Google Maps API Key — Please check Maps JavaScript API permissions'
      );
      setMapsReady(false);
    };

    const existing = document.getElementById('ffi-google-maps-script') as HTMLScriptElement | null;
    if (existing && existing.dataset.apikey === resolvedApiKey && window.google?.maps) {
      Promise.resolve().then(() => setMapsReady(true));
      return;
    }

    if (existing && existing.dataset.apikey !== resolvedApiKey) {
      existing.remove();
      mapInstanceRef.current = null;
      Promise.resolve().then(() => setMapsReady(false));
    }

    if (!document.getElementById('ffi-google-maps-script')) {
      const script = document.createElement('script');
      script.id = 'ffi-google-maps-script';
      script.dataset.apikey = resolvedApiKey;
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(resolvedApiKey)}&libraries=places`;
      script.async = true;
      script.onload = () => {
        setAuthError(null);
        setMapsReady(true);
      };
      script.onerror = () => {
        setAuthError(
          'Invalid or Restricted Google Maps API Key — Please check Maps JavaScript API permissions'
        );
      };
      document.head.appendChild(script);
    }
  }, [resolvedApiKey]);

  // Initialize Google Map, plot ONLY Online Non-Admin Staff + Flashing Red SOS Pins, and auto-fit bounds
  useEffect(() => {
    if (!mapsReady || authError || !mapContainerRef.current || !window.google?.maps) return;
    const gmaps = window.google.maps;

    if (!mapInstanceRef.current) {
      mapInstanceRef.current = new gmaps.Map(mapContainerRef.current, {
        center: { lat: 21.4045, lng: 39.8732 },
        zoom: 14,
        mapTypeControl: false,
        streetViewControl: false,
      });
    }

    markersRef.current.forEach((m) => m.setMap(null));
    markersRef.current = [];
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];

    if (!infoWindowRef.current) {
      infoWindowRef.current = new gmaps.InfoWindow();
    }

    const bounds = new gmaps.LatLngBounds();
    let pointCount = 0;

    // Track which staff are currently IN_TRANSIT on an active alert
    const inTransitStaffIds = new Set<string>();
    activeSosAlerts.forEach((a) => {
      getActiveClaims(a).forEach((c) => {
        if (c.status === 'IN_TRANSIT') inTransitStaffIds.add(c.staff_id);
      });
    });

    // 1. Online Non-Admin Staff & Riders (Green = Free Supervisor, Blue = Free Van/Rider, Amber = Delivering)
    onlineNonAdminStaff.forEach((s) => {
      const pos = { lat: s.lat, lng: s.lng };
      bounds.extend(pos);
      pointCount += 1;

      const isDelivering = s.status === 'Delivering Shortage' || inTransitStaffIds.has(s.id);
      const isVanOrRider = s.role === 'Central Kitchen Head' || s.role === 'Delivery Rider';
      const color = isDelivering ? '#F59E0B' : isVanOrRider ? '#2563EB' : '#10B981';

      const marker = new gmaps.Marker({
        position: pos,
        map: mapInstanceRef.current,
        title: `${s.name} (${s.role}) • ${s.phone}`,
        label: {
          text: isVanOrRider ? `🚐 ${s.name.split(' ')[0]}` : s.name.split(' ')[0],
          color: '#FFFFFF',
          fontSize: '10px',
          fontWeight: 'bold',
        },
        icon: {
          path: gmaps.SymbolPath.CIRCLE,
          scale: 12,
          fillColor: color,
          fillOpacity: 1,
          strokeColor: '#FFFFFF',
          strokeWeight: 2.5,
        },
      });
      marker.addListener('click', () => {
        setSelectedStaff(s);
        setSelectedAlert(null);
        const freshness = getGpsFreshness(s.updatedAt, nowMs);
        const batColor = s.batteryPct < 15 ? '#DC2626' : '#047857';
        const sosDist = primarySos
          ? haversineMeters(
              s.lat,
              s.lng,
              primarySos.requesterLat ?? state.buildings.find((b) => b.buildingNo === primarySos.buildingNo)?.lat ?? 21.4045,
              primarySos.requesterLng ?? state.buildings.find((b) => b.buildingNo === primarySos.buildingNo)?.lng ?? 39.8732
            )
          : null;
        const etaMins = sosDist !== null ? computeRoleEtaMinutes(sosDist, s.role) : null;
        infoWindowRef.current?.setContent(
          `<div style="font-family:sans-serif;font-size:12px;line-height:1.4;min-width:190px;">
            <strong style="color:#240436;">${s.name}</strong><br/>
            <span style="color:#531274;">${s.role}</span><br/>
            <span>${freshness.label}</span> • <strong style="color:${batColor};">🔋 ${s.batteryPct}%</strong><br/>
            ${sosDist !== null ? `<span>📍 ${formatDistanceLabel(sosDist)} from SOS (ETA ~${etaMins}m)</span><br/>` : ''}
            <a href="tel:${s.phone}" style="color:#059669;font-weight:bold;">📞 Call ${s.phone}</a>
          </div>`
        );
        infoWindowRef.current?.open(mapInstanceRef.current, marker);
      });
      markersRef.current.push(marker);
    });

    // 2. Flashing Red SOS Pins + Live Convergence Polylines
    activeSosAlerts.forEach((alert) => {
      const bldgFallback = state.buildings.find((b) => b.buildingNo === alert.buildingNo);
      const reqLat = alert.requesterLat ?? bldgFallback?.lat ?? 21.4045;
      const reqLng = alert.requesterLng ?? bldgFallback?.lng ?? 39.8732;
      const pos = { lat: reqLat, lng: reqLng };
      bounds.extend(pos);
      pointCount += 1;

      const marker = new gmaps.Marker({
        position: pos,
        map: mapInstanceRef.current,
        title: `🚨 SHORTAGE REQUEST: ${alert.triggeredBy} (${alert.itemName})`,
        label: {
          text: `🚨 B${alert.buildingNo}`,
          color: '#FFFFFF',
          fontSize: '10px',
          fontWeight: 'bold',
        },
        icon: {
          path: gmaps.SymbolPath.CIRCLE,
          scale: 15,
          fillColor: '#DC2626',
          fillOpacity: 1,
          strokeColor: '#FBBF24',
          strokeWeight: 3,
        },
      });
      marker.addListener('click', () => {
        setSelectedAlert(alert);
        setSelectedStaff(null);
        infoWindowRef.current?.setContent(
          `<div style="font-family:sans-serif;font-size:12px;line-height:1.4;min-width:200px;">
            <strong style="color:#DC2626;">🚨 SHORTAGE AT BLDG #${alert.buildingNo}</strong><br/>
            <span>${alert.itemName}</span><br/>
            <span style="color:#531274;">By: ${alert.triggeredBy}</span>
          </div>`
        );
        infoWindowRef.current?.open(mapInstanceRef.current, marker);
      });
      markersRef.current.push(marker);

      // Draw Live Convergence Polyline from every IN_TRANSIT supplier to this Red SOS pin
      const activeClaims = getActiveClaims(alert);
      activeClaims.forEach((claim) => {
        if (claim.status !== 'IN_TRANSIT') return;
        const supplier = onlineNonAdminStaff.find(
          (st) => st.id === claim.staff_id || st.assignedBuilding === claim.staff_building
        );
        if (!supplier) return;
        const line = new gmaps.Polyline({
          path: [
            { lat: supplier.lat, lng: supplier.lng },
            { lat: reqLat, lng: reqLng },
          ],
          geodesic: true,
          strokeColor: '#F59E0B',
          strokeOpacity: 0.85,
          strokeWeight: 4,
          map: mapInstanceRef.current,
        });
        polylinesRef.current.push(line);
      });
    });

    if (pointCount > 1) {
      mapInstanceRef.current.fitBounds(bounds, 60);
    } else if (pointCount === 1) {
      const only = onlineNonAdminStaff[0]
        ? { lat: onlineNonAdminStaff[0].lat, lng: onlineNonAdminStaff[0].lng }
        : {
            lat: activeSosAlerts[0]?.requesterLat ?? 21.4045,
            lng: activeSosAlerts[0]?.requesterLng ?? 39.8732,
          };
      mapInstanceRef.current.setCenter(only);
      mapInstanceRef.current.setZoom(15);
    }
  }, [mapsReady, authError, onlineNonAdminStaff, activeSosAlerts, state.buildings, primarySos, nowMs]);

  const handleSaveKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setKeyError(null);
    setAuthError(null);
    const trimmed = keyInput.trim();
    const res = await saveCmsConfig({ ...cms, googleMapsApiKey: trimmed }, menu);
    if (!res.ok) {
      setKeyError(res.error || 'Failed to save Google Maps API Key.');
      return;
    }
    setSettingsOpen(false);
    onToast(trimmed ? 'Google Maps API Key saved & loading live map!' : 'Google Maps API Key cleared.');
  };

  const handleClearKey = async () => {
    setKeyInput('');
    setAuthError(null);
    setKeyError(null);
    await saveCmsConfig({ ...cms, googleMapsApiKey: '' }, menu);
    mapInstanceRef.current = null;
    setMapsReady(false);
    setSettingsOpen(true);
    onToast('Google Maps API Key removed.');
  };

  const handleAssignToShortage = async (staff: StaffMember) => {
    const openAlert = primarySos || activeSosAlerts[0];
    await dispatchAction({
      type: 'ASSIGN_STAFF_GPS',
      staffId: staff.id,
      buildingNo: openAlert ? openAlert.buildingNo : staff.assignedBuilding || 1,
      status: 'Delivering Shortage',
    });

    if (openAlert) {
      await dispatchAction({
        type: 'ASSIGN_ALERT',
        alertId: openAlert.id,
        staffId: staff.id,
        staffName: staff.name,
      });
      onToast(`Assigned ${staff.name} to SOS Request at Building #${openAlert.buildingNo}`);
    } else {
      onToast(`Updated ${staff.name} status to Delivering Shortage`);
    }
  };

  const sosLat =
    primarySos?.requesterLat ??
    state.buildings.find((b) => b.buildingNo === primarySos?.buildingNo)?.lat ??
    21.4045;
  const sosLng =
    primarySos?.requesterLng ??
    state.buildings.find((b) => b.buildingNo === primarySos?.buildingNo)?.lng ??
    39.8732;

  return (
    <div className="space-y-4">
      {/* Collapsible Google Maps API Key Settings */}
      <div className="glass-card rounded-3xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[#D97706]" />
            <span className="font-heading text-xs font-extrabold text-[#240436]">
              Google Maps API Key Settings
            </span>
          </div>
          {resolvedApiKey && !settingsOpen ? (
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-extrabold text-emerald-900 hover:bg-emerald-200"
            >
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              Google Maps Connected (Edit Key)
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setSettingsOpen((v) => !v)}
              className="rounded-full bg-[#F4EFE6] px-3 py-1 text-xs font-bold text-[#240436]"
            >
              {settingsOpen ? 'Hide Settings' : 'Configure Key'}
            </button>
          )}
        </div>

        {authError && (
          <div className="mt-3 flex items-center gap-2 rounded-2xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-900">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
            {authError}
          </div>
        )}

        {settingsOpen && (
          <form onSubmit={handleSaveKey} className="mt-3 space-y-3 border-t border-[#E8DEC8] pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[220px] flex-1">
                <input
                  type={showKey ? 'text' : 'password'}
                  aria-label="Google Maps API Key"
                  placeholder="Paste Google Maps API Key (AIzaSy...)"
                  value={keyInput}
                  onChange={(e) => setKeyInput(e.target.value)}
                  className="w-full rounded-xl border border-[#E8DEC8] bg-white py-2 pl-3 pr-10 font-mono text-xs font-bold"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((v) => !v)}
                  aria-label={showKey ? 'Hide API key' : 'Show API key'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-[#240436]"
                >
                  {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <button
                type="submit"
                disabled={isSavingKey}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#240436] px-4 py-2 text-xs font-extrabold text-[#FBBF24] disabled:opacity-60"
              >
                {isSavingKey ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                Save &amp; Load Live Map
              </button>
              {resolvedApiKey && (
                <button
                  type="button"
                  onClick={handleClearKey}
                  className="inline-flex items-center gap-1 rounded-xl bg-rose-100 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-200"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear / Remove Key
                </button>
              )}
            </div>

            {keyError && <p className="text-xs font-bold text-rose-600">{keyError}</p>}

            <div className="rounded-xl bg-[#F4EFE6] p-3 text-[11px] leading-relaxed text-[#3B0A54]">
              <p className="font-bold">How to get your Google Maps Key:</p>
              <p>1. Open Google Cloud Console → APIs &amp; Services → Enable <strong>Maps JavaScript API</strong>.</p>
              <p>2. Create Credentials → API Key, and optionally restrict HTTP referrers to your domain.</p>
            </div>
          </form>
        )}
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Map Column */}
        <div className="glass-card rounded-3xl p-5 lg:col-span-8">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-serif-display text-lg font-extrabold text-[#240436]">
                Live Staff &amp; Emergency SOS GPS Map
              </h2>
              <p className="text-[11px] text-[#531274]">
                Showing {onlineNonAdminStaff.length} Online Non-Admin Staff • {activeSosAlerts.length} Active SOS Pin(s)
              </p>
            </div>
            {primarySos && (
              <button
                type="button"
                onClick={() => {
                  let nearest = onlineNonAdminStaff[0];
                  let bestDist = Infinity;
                  for (const s of onlineNonAdminStaff) {
                    const d = haversineMeters(s.lat, s.lng, sosLat, sosLng);
                    if (d < bestDist) {
                      bestDist = d;
                      nearest = s;
                    }
                  }
                  if (nearest) handleAssignToShortage(nearest);
                }}
                className="inline-flex items-center gap-1 rounded-xl bg-[#F39C12] px-3 py-1.5 text-xs font-extrabold text-[#160222]"
              >
                <Navigation className="h-3.5 w-3.5" />
                Assign Nearest Staff to SOS
              </button>
            )}
          </div>

          {resolvedApiKey && !authError ? (
            <div
              ref={mapContainerRef}
              className="h-[420px] w-full overflow-hidden rounded-2xl border border-[#E8DEC8]"
            />
          ) : (
            <div className="space-y-2">
              <div className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-950">
                Paste your Google Maps API Key above to render the live street/satellite map. Showing live non-Admin Staff &amp; SOS pins below:
              </div>
              <div className="relative h-[380px] w-full overflow-hidden rounded-2xl border border-[#E8DEC8] bg-[#FAF8F5]">
                {/* Active Flashing Red SOS Pins */}
                {activeSosAlerts.map((alert, idx) => (
                  <button
                    key={alert.id}
                    type="button"
                    onClick={() => {
                      setSelectedAlert(alert);
                      setSelectedStaff(null);
                    }}
                    style={{ left: `${30 + idx * 18}%`, top: `${35 + idx * 12}%` }}
                    className="emergency-pulse absolute z-40 inline-flex -translate-x-1/2 -translate-y-1/2 items-center gap-1 rounded-full border-2 border-[#FBBF24] bg-red-600 px-3 py-1 text-[10px] font-extrabold text-white shadow-xl"
                  >
                    🚨 B{alert.buildingNo} SOS
                  </button>
                ))}

                {/* Online Non-Admin Staff Pins */}
                {onlineNonAdminStaff.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setSelectedStaff(s);
                      setSelectedAlert(null);
                    }}
                    style={{ left: `${s.mapX}%`, top: `${s.mapY}%` }}
                    className={`absolute z-30 inline-flex -translate-x-1/2 -translate-y-1/2 items-center gap-1 rounded-full border-2 border-white px-2.5 py-1 text-[10px] font-extrabold shadow ${
                      s.status === 'Delivering Shortage'
                        ? 'animate-pulse bg-[#F59E0B] text-[#160222]'
                        : 'bg-emerald-600 text-white'
                    }`}
                  >
                    <Radio className="h-2.5 w-2.5" />
                    {s.name.split(' ')[0]}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Active SOS Card + Selected Staff Card + Live Roster */}
        <div className="space-y-4 lg:col-span-4">
          {primarySos && (
            <div className="rounded-3xl border-2 border-red-600 bg-red-50 p-4 space-y-2.5 shadow">
              <div className="flex items-center justify-between">
                <span className="rounded-full bg-red-600 px-2.5 py-0.5 text-[10px] font-extrabold text-white">
                  🚨 ACTIVE SOS PIN
                </span>
                <span className="text-[10px] font-bold text-red-900">
                  ({sosLat.toFixed(4)}, {sosLng.toFixed(4)})
                </span>
              </div>
              <p className="text-xs font-extrabold text-red-950">
                SHORTAGE REQUEST: {primarySos.triggeredBy} ({primarySos.itemName})
              </p>
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${sosLat},${sosLng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-red-600 px-3 py-2 text-xs font-extrabold text-white hover:bg-red-700"
              >
                <Navigation className="h-3.5 w-3.5" />
                Navigate to Requester (Google Maps)
              </a>
            </div>
          )}

          {selectedStaff && (() => {
            const freshness = getGpsFreshness(selectedStaff.updatedAt, nowMs);
            const sosDist = primarySos
              ? haversineMeters(selectedStaff.lat, selectedStaff.lng, sosLat, sosLng)
              : null;
            const roleEta = sosDist !== null ? computeRoleEtaMinutes(sosDist, selectedStaff.role) : null;
            return (
            <div className="glass-card space-y-3 rounded-3xl border-2 border-[#F39C12] p-4">
              <div className="flex items-center justify-between">
                <span className="rounded-full bg-[#240436] px-2.5 py-0.5 text-[10px] font-extrabold text-[#FBBF24]">
                  {selectedStaff.role}
                </span>
                <span
                  className={`text-[11px] font-bold ${
                    freshness.level === 'live'
                      ? 'text-emerald-700'
                      : freshness.level === 'weak'
                      ? 'text-amber-700'
                      : 'text-slate-500'
                  }`}
                >
                  {freshness.label}
                </span>
              </div>
              <div>
                <h3 className="font-serif-display text-lg font-extrabold text-[#240436]">
                  {selectedStaff.name}
                </h3>
                <p className="text-xs font-semibold text-[#531274]">
                  📱 {selectedStaff.phone} • {selectedStaff.status}
                </p>
                <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600">
                  <BatteryCharging
                    className={`h-3.5 w-3.5 ${
                      selectedStaff.batteryPct < 15 ? 'text-red-600' : 'text-emerald-600'
                    }`}
                  />
                  <span className={selectedStaff.batteryPct < 15 ? 'font-extrabold text-red-600' : ''}>
                    {selectedStaff.batteryPct}%
                  </span>
                  • ({selectedStaff.lat.toFixed(4)}, {selectedStaff.lng.toFixed(4)})
                  {sosDist !== null && roleEta !== null && (
                    <span className="font-bold text-[#3B0A54]">
                      • {formatDistanceLabel(sosDist)} from SOS (~{roleEta}m ETA)
                    </span>
                  )}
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
                  href={getGoogleMapsNavUrl(
                    primarySos ? sosLat : selectedStaff.lat,
                    primarySos ? sosLng : selectedStaff.lng,
                    selectedStaff.role
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-xl bg-[#F4EFE6] px-3 py-1.5 text-xs font-extrabold text-[#240436]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Open Google Maps Navigation
                </a>
                <button
                  type="button"
                  onClick={() => handleAssignToShortage(selectedStaff)}
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-[#240436] px-3 py-1.5 text-xs font-extrabold text-[#FBBF24]"
                >
                  <MapPin className="h-3.5 w-3.5" />
                  Assign to Active Shortage
                </button>
              </div>
            </div>
            );
          })()}

          <div className="glass-card max-h-[280px] space-y-2 overflow-y-auto rounded-3xl p-4">
            <h3 className="font-serif-display text-sm font-extrabold text-[#240436]">
              Online Non-Admin Staff ({onlineNonAdminStaff.length})
            </h3>
            {onlineNonAdminStaff.map((s) => {
              const distMeters = primarySos
                ? haversineMeters(s.lat, s.lng, sosLat, sosLng)
                : null;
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
                    {distMeters !== null && (
                      <span className="text-[10px] font-bold text-[#D97706]">
                        {formatDistanceLabel(distMeters)}
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] text-[#531274]">
                    {s.role} • {s.lastSeen}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
