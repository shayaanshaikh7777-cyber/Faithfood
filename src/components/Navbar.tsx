'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion, useScroll, useSpring } from 'framer-motion';
import {
  Menu,
  Moon,
  Phone,
  QrCode,
  RefreshCw,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useFaithFood } from '@/context/FaithFoodContext';
import { useCmsConfig } from '@/hooks/useCmsConfig';

export function Navbar() {
  const pathname = usePathname();
  const { state, isOnline, pendingOfflineCount, isSyncing, lastSyncNotice, syncOfflineQueueNow } =
    useFaithFood();
  const { cms } = useCmsConfig();
  const { reviews } = state;
  const [mobileOpen, setMobileOpen] = useState(false);

  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 180, damping: 28, restDelta: 0.001 });

  if (pathname?.startsWith('/admin') || pathname?.startsWith('/staff')) {
    return null;
  }

  const visibleReviewCount = reviews.filter((r) => !r.hidden).length;

  const navLinks = [
    { href: '/#about', label: 'About & Cuisine' },
    { href: '/#menu', label: '7-Day Menu' },
    { href: '/#partners', label: 'Saudi Partners' },
    { href: '/#reviews', label: 'Hajji Reviews', badge: visibleReviewCount },
    { href: '/#contact', label: 'Offices & Contact' },
  ];

  return (
    <header className="sticky top-0 z-40 w-full">
      {/* Saffron Gold Scroll Progress Bar */}
      <motion.div
        style={{ scaleX, transformOrigin: '0% 50%' }}
        className="fixed left-0 right-0 top-0 z-50 h-[3px] bg-gradient-to-r from-[#FBBF24] via-[#F39C12] to-[#D97706]"
        aria-hidden="true"
      />

      {/* Top Hajj 2026 Notice Bar */}
      <div className="border-b border-[#FBBF24]/20 bg-[#240436] px-4 py-2 text-xs text-[#FAF8F5]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="shrink-0 rounded-full bg-[#FBBF24] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#160222]">
              Hajj 2026 Notice
            </span>
            <p className="truncate text-[11px] font-medium text-[#F4EFE6] sm:text-xs">
              {cms.announcementTicker}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-[#FBBF24]">
            <Phone className="h-3.5 w-3.5" />
            <span>{cms.phones.join(' / ')}</span>
            <span
              role="status"
              className={`ml-1 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                !isOnline
                  ? 'bg-red-600 text-white'
                  : isSyncing || pendingOfflineCount > 0
                  ? 'bg-[#FBBF24] text-[#160222]'
                  : 'bg-emerald-600 text-white'
              }`}
            >
              {!isOnline
                ? `🔴 Offline — Saved Safely on Device (${pendingOfflineCount} queued)`
                : isSyncing || pendingOfflineCount > 0
                ? `🟡 Syncing (${pendingOfflineCount} items...)`
                : '🟢 Online'}
            </span>
          </div>
        </div>
      </div>

      {/* Offline / Sync Banner */}
      {(!isOnline || pendingOfflineCount > 0 || lastSyncNotice) && (
        <div
          role="status"
          aria-live="polite"
          className={`flex flex-wrap items-center justify-between gap-2 px-4 py-1.5 text-xs font-semibold ${
            !isOnline
              ? 'bg-[#FBBF24] text-[#160222]'
              : pendingOfflineCount > 0
              ? 'bg-amber-100 text-amber-950'
              : 'bg-emerald-600 text-white'
          }`}
        >
          <div className="flex items-center gap-2">
            {!isOnline ? <WifiOff className="h-4 w-4" /> : <Wifi className="h-4 w-4" />}
            <span>
              {!isOnline
                ? `Offline Queued — Auto-Syncing (${pendingOfflineCount} item(s) saved locally)`
                : pendingOfflineCount > 0
                ? `${pendingOfflineCount} offline item(s) pending sync`
                : lastSyncNotice}
            </span>
          </div>
          {isOnline && pendingOfflineCount > 0 && (
            <button
              type="button"
              onClick={syncOfflineQueueNow}
              disabled={isSyncing}
              className="inline-flex items-center gap-1 rounded-full bg-[#3B0A54] px-3 py-0.5 text-white hover:bg-[#531274]"
            >
              <RefreshCw className={`h-3 w-3 ${isSyncing ? 'animate-spin' : ''}`} />
              Sync Now
            </button>
          )}
        </div>
      )}

      {/* Sticky Glass Navbar (Clean Public Hospitality Header) */}
      <div className="glass-light border-b border-[#E8DEC8]">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* Brand Logo */}
          <Link href="/" className="group flex items-center gap-3">
            <div
              className={`relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden bg-gradient-to-br from-[#3B0A54] to-[#240436] shadow-md ring-2 ring-[#FBBF24]/50 transition-transform group-hover:scale-105 ${
                cms.logoShape === 'circle'
                  ? 'rounded-full'
                  : cms.logoShape === 'square'
                  ? 'rounded-md'
                  : 'rounded-xl'
              }`}
            >
              {cms.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={cms.logoUrl} alt={cms.brandName} className="h-full w-full object-contain bg-white" />
              ) : (
                <>
                  <Moon className="absolute right-1.5 top-1.5 h-3 w-3 text-[#FBBF24]" />
                  <span className="font-serif-display text-lg font-extrabold tracking-tight text-[#FBBF24]">
                    {cms.logoText || 'FF'}
                  </span>
                </>
              )}
            </div>
            <div>
              <p className="font-serif-display text-lg font-extrabold leading-none text-[#240436]">
                {cms.brandName}
              </p>
              <p className="mt-0.5 text-[10px] font-extrabold tracking-[0.22em] text-[#D97706]">
                INDUSTRIES
              </p>
            </div>
          </Link>

          {/* Center Public Links */}
          <nav aria-label="Primary" className="hidden items-center gap-6 lg:flex">
            {navLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#3B0A54]/85 transition-colors hover:text-[#240436]"
              >
                {item.label}
                {item.badge !== undefined && (
                  <span className="rounded-full bg-[#3B0A54] px-2 py-0.5 text-[10px] font-extrabold text-[#FBBF24]">
                    {item.badge}
                  </span>
                )}
              </Link>
            ))}
          </nav>

          {/* Public QR Review CTA */}
          <div className="hidden items-center md:flex">
            <Link
              href="/review?sup=SUP01"
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#FBBF24] to-[#F39C12] px-4 py-2.5 text-xs font-extrabold text-[#160222] shadow-md transition hover:scale-[1.03]"
            >
              <QrCode className="h-4 w-4" />
              Give Hajji Review
            </Link>
          </div>

          {/* Mobile Toggle */}
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-expanded={mobileOpen}
            aria-label="Toggle navigation menu"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E8DEC8] bg-white text-[#240436] lg:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="border-b border-[#E8DEC8] bg-white px-4 py-4 lg:hidden">
          <div className="flex flex-col gap-2.5">
            {navLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="flex items-center justify-between rounded-xl px-3 py-2 text-sm font-bold text-[#240436] hover:bg-[#F4EFE6]"
              >
                <span>{item.label}</span>
                {item.badge !== undefined && (
                  <span className="rounded-full bg-[#3B0A54] px-2 py-0.5 text-xs font-extrabold text-[#FBBF24]">
                    {item.badge}
                  </span>
                )}
              </Link>
            ))}
            <hr className="border-[#E8DEC8]" />
            <Link
              href="/review?sup=SUP01"
              onClick={() => setMobileOpen(false)}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#FBBF24] px-4 py-3 text-sm font-extrabold text-[#160222]"
            >
              <QrCode className="h-4 w-4" />
              Give Hajji Review
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
