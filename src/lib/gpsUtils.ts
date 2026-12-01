import { StaffRole } from '@/types/faithfood';

export function computeRoleEtaMinutes(distanceMeters: number, role: StaffRole): number {
  if (distanceMeters <= 0) return 1;
  // Building Supervisor: walking ~4.5 km/h = 75 m/min
  // Delivery Rider / Central Kitchen Head: Azizia traffic ~20 km/h = 333 m/min
  const metersPerMin = role === 'Building Supervisor' ? 75 : 333;
  return Math.max(1, Math.round(distanceMeters / metersPerMin));
}

export function formatDistanceLabel(distanceMeters: number | null): string {
  if (distanceMeters === null || !Number.isFinite(distanceMeters) || distanceMeters > 50000) {
    return '📍 Live GPS Active';
  }
  if (distanceMeters < 1000) {
    return `${Math.round(distanceMeters)}m away`;
  }
  return `${(distanceMeters / 1000).toFixed(1)} km away`;
}

export function formatDistanceWithEta(distanceMeters: number | null, role: StaffRole): string {
  if (distanceMeters === null || !Number.isFinite(distanceMeters) || distanceMeters > 50000) {
    return '📍 Live GPS Active';
  }
  const distStr = formatDistanceLabel(distanceMeters);
  const eta = computeRoleEtaMinutes(distanceMeters, role);
  const mode = role === 'Building Supervisor' ? 'walk' : 'drive';
  return `${distStr} • ~${eta} min ${mode}`;
}

export function getGoogleMapsNavUrl(lat: number, lng: number, role: StaffRole): string {
  const mode = role === 'Building Supervisor' ? 'walking' : 'driving';
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=${mode}`;
}

export function getGpsFreshness(
  updatedAt: string | undefined,
  nowMs: number
): { label: string; level: 'live' | 'weak' | 'offline' } {
  if (!updatedAt || nowMs <= 0) {
    return { label: '🟢 Live • Just now', level: 'live' };
  }
  const ageSec = Math.max(0, Math.floor((nowMs - new Date(updatedAt).getTime()) / 1000));
  if (ageSec < 60) {
    return { label: `🟢 Live • ${ageSec}s ago`, level: 'live' };
  }
  const ageMin = Math.floor(ageSec / 60);
  if (ageMin <= 10) {
    return { label: `🟡 Weak Signal • ${ageMin}m ago`, level: 'weak' };
  }
  return { label: `⚫ Offline • >10m`, level: 'offline' };
}
