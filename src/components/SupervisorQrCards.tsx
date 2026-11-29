'use client';

import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { ClipboardCopy, ExternalLink, Moon, Printer } from 'lucide-react';
import Link from 'next/link';

export function SupervisorQrCards() {
  const [selectedBldg, setSelectedBldg] = useState<number>(1);
  const [showAll30, setShowAll30] = useState<boolean>(false);
  const [qrMap, setQrMap] = useState<Record<number, string>>({});
  const [copied, setCopied] = useState(false);

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://faithfood.shayaanshaikh7777.workers.dev';

  const buildingsToRender = showAll30
    ? Array.from({ length: 30 }, (_, i) => i + 1)
    : [selectedBldg];

  useEffect(() => {
    let active = true;
    const targets = showAll30 ? Array.from({ length: 30 }, (_, i) => i + 1) : [selectedBldg];
    Promise.all(
      targets.map(async (num) => {
        const sup = `SUP${String(num).padStart(2, '0')}`;
        const bldg = String(num).padStart(2, '0');
        const url = `${origin}/review?sup=${sup}&bldg=${bldg}`;
        const dataUrl = await QRCode.toDataURL(url, {
          width: 220,
          margin: 1,
          color: { dark: '#240436', light: '#FFFFFF' },
        });
        return [num, dataUrl] as const;
      })
    ).then((entries) => {
      if (!active) return;
      setQrMap((prev) => {
        const next = { ...prev };
        for (const [k, v] of entries) next[k] = v;
        return next;
      });
    });
    return () => {
      active = false;
    };
  }, [selectedBldg, showAll30, origin]);

  const activeSup = `SUP${String(selectedBldg).padStart(2, '0')}`;
  const activeBldgPad = String(selectedBldg).padStart(2, '0');
  const activeUrl = `${origin}/review?sup=${activeSup}&bldg=${activeBldgPad}`;

  return (
    <div className="glass-card space-y-5 rounded-3xl p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h2 className="font-serif-display text-lg font-extrabold text-[#240436]">
            Printable Supervisor QR Code Cards (Buildings 01–30)
          </h2>
          <p className="text-xs text-[#531274]">
            Scan during meals to auto-fill Supervisor &amp; Building # on the 5-step Hajji Review form.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Select Building QR"
            value={selectedBldg}
            onChange={(e) => {
              setSelectedBldg(Number(e.target.value));
              setShowAll30(false);
            }}
            className="rounded-xl border border-[#E8DEC8] bg-white px-3 py-2 text-xs font-bold"
          >
            {Array.from({ length: 30 }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                SUP{String(n).padStart(2, '0')} • Building #{String(n).padStart(2, '0')}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setShowAll30((v) => !v)}
            className="rounded-xl border border-[#E8DEC8] bg-[#F4EFE6] px-3 py-2 text-xs font-bold text-[#240436]"
          >
            {showAll30 ? 'Show Single Card' : 'Generate All 30 Cards'}
          </button>

          <button
            type="button"
            onClick={() => {
              setShowAll30(true);
              setTimeout(() => window.print(), 350);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#240436] px-4 py-2 text-xs font-extrabold text-[#FBBF24] shadow"
          >
            <Printer className="h-4 w-4" />
            Print Laminated QR Cards
          </button>
        </div>
      </div>

      {/* Quick URL Copy Bar */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-[#F4EFE6] p-3 print:hidden">
        <code className="flex-1 truncate text-xs font-bold text-[#240436]">{activeUrl}</code>
        <button
          type="button"
          onClick={async () => {
            await navigator.clipboard.writeText(activeUrl);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}
          className="inline-flex items-center gap-1 rounded-xl bg-[#240436] px-3 py-1.5 text-xs font-extrabold text-[#FBBF24]"
        >
          <ClipboardCopy className="h-3.5 w-3.5" />
          {copied ? 'Copied!' : 'Copy URL'}
        </button>
        <Link
          href={`/review?sup=${activeSup}&bldg=${activeBldgPad}`}
          className="inline-flex items-center gap-1 rounded-xl bg-[#FBBF24] px-3 py-1.5 text-xs font-extrabold text-[#160222]"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          Open
        </Link>
      </div>

      {/* Printable Laminated Cards Grid */}
      <div className={`grid gap-4 ${showAll30 ? 'sm:grid-cols-2 lg:grid-cols-3' : 'max-w-xs'}`}>
        {buildingsToRender.map((num) => {
          const sup = `SUP${String(num).padStart(2, '0')}`;
          const pad = String(num).padStart(2, '0');
          const qrSrc = qrMap[num];

          return (
            <div
              key={num}
              className="break-inside-avoid rounded-3xl border-4 border-[#FBBF24] bg-gradient-to-b from-[#240436] to-[#3B0A54] p-5 text-center text-white shadow-xl"
            >
              <div className="mb-2 flex items-center justify-center gap-2">
                <Moon className="h-4 w-4 text-[#FBBF24]" />
                <span className="font-serif-display text-base font-extrabold text-[#FBBF24]">
                  Faith Food Industries
                </span>
              </div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-[#E8DEC8]">
                Azizia Building #{pad} • {sup}
              </p>

              <div className="mx-auto my-3 flex h-44 w-44 items-center justify-center rounded-2xl bg-white p-2 shadow-inner">
                {qrSrc ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={qrSrc} alt={`QR Code for Building ${pad}`} className="h-full w-full" />
                ) : (
                  <span className="text-xs font-bold text-[#240436]">Generating QR...</span>
                )}
              </div>

              <p className="text-xs font-extrabold text-[#FBBF24]">
                SCAN FOR HAJJI MEAL FEEDBACK
              </p>
              <p className="mt-0.5 text-[10px] text-[#F4EFE6]">
                English • हिंदी • اردو • العربية (Voice Mic Enabled)
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
