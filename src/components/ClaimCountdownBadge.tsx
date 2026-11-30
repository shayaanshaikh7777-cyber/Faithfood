'use client';

import React, { useEffect, useState } from 'react';
import { AlertTriangle, Clock, MapPin, Phone, RotateCcw } from 'lucide-react';
import { AlertClaim } from '@/types/faithfood';

function formatMmSs(totalSec: number): string {
  const abs = Math.abs(Math.floor(totalSec));
  const mins = Math.floor(abs / 60);
  const secs = abs % 60;
  return `${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
}

export function ClaimCountdownBadge({
  claim,
  unit,
  canRelease,
  onRelease,
}: {
  claim: AlertClaim;
  unit: string;
  canRelease?: boolean;
  onRelease?: (claimId: string) => void;
}) {
  const [nowMs, setNowMs] = useState<number>(0);

  useEffect(() => {
    Promise.resolve().then(() => setNowMs(Date.now()));
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  if (claim.status === 'RELEASED') return null;

  const etaMs = new Date(claim.claimed_at).getTime() + claim.eta_minutes * 60000;
  const remainingSec = nowMs > 0 ? Math.floor((etaMs - nowMs) / 1000) : claim.eta_minutes * 60;
  const isOverdue = claim.status === 'IN_TRANSIT' && nowMs > 0 && remainingSec < 0;

  return (
    <div
      className={`mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-bold ${
        claim.status === 'DELIVERED'
          ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
          : isOverdue
          ? 'border-red-500 bg-red-600 text-white animate-pulse'
          : 'border-emerald-200 bg-emerald-50 text-emerald-950'
      }`}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        {isOverdue ? (
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-200" />
        ) : (
          <Clock className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
        )}
        <span>
          <strong>{claim.staff_name}</strong>
          {claim.staff_role ? ` (${claim.staff_role})` : ''} • 📍 Coming from: Building #
          {claim.staff_building}
          {claim.staff_phone ? ` • ${claim.staff_phone}` : ''} —{' '}
          <span className="underline">
            {claim.qty} {unit}
          </span>{' '}
          {claim.status === 'DELIVERED'
            ? '• ✓ Delivered'
            : isOverdue
            ? `• ⚠️ DELAYED by ${formatMmSs(remainingSec)}`
            : `• arriving in ${formatMmSs(remainingSec)}`}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {claim.staff_phone && (
          <a
            href={`tel:${claim.staff_phone}`}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-extrabold ${
              isOverdue ? 'bg-white text-red-700' : 'bg-emerald-600 text-white'
            }`}
          >
            <Phone className="h-3 w-3" />
            Call {claim.staff_phone}
          </a>
        )}
        {claim.staff_lat !== undefined && claim.staff_lng !== undefined && (
          <a
            href={`https://www.google.com/maps?q=${claim.staff_lat},${claim.staff_lng}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-lg bg-[#240436] px-2.5 py-1 text-[11px] font-extrabold text-[#FBBF24]"
          >
            <MapPin className="h-3 w-3" />
            View on Google Maps
          </a>
        )}
        {canRelease && claim.status === 'IN_TRANSIT' && onRelease && (
          <button
            type="button"
            onClick={() => onRelease(claim.claim_id)}
            className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-extrabold text-[#160222] hover:bg-amber-400"
          >
            <RotateCcw className="h-3 w-3" />
            Release Claim
          </button>
        )}
      </div>
    </div>
  );
}
