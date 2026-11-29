'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion, useMotionValueEvent, useScroll, useSpring } from 'framer-motion';
import {
  AlertTriangle,
  Menu,
  QrCode,
  RefreshCw,
  Settings,
  ShieldCheck,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useFaithFood } from '@/context/FaithFoodContext';

export function Navbar() {
  const { state, isOnline, pendingOfflineCount, isSyncing, lastSyncNotice, syncOfflineQueueNow } =
    useFaithFood();
  const { cms, alerts } = state;
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const { scrollY, scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 180, damping: 28, restDelta: 0.001 });

  useMotionValueEvent(scrollY, 'change', (latest) => {
    setScrolled(latest > 24);
  });

  const unclaimedCount = alerts.filter((a) => a.status === 'Unclaimed').length;

  const shapeClass =
    cms.logoShape === 'circle'
      ? 'rounded-full'
      : cms.logoShape === 'square'
      ? 'rounded-md'
      : 'rounded-2xl';

  const navLinks = [
    { href: '/', label: 'Home' },
    { href: '/#menu', label: '7-Day Menu' },
    { href: '/#partners', label: 'Partners' },
    { href: '/#reviews', label: 'Hajji Reviews' },
  ];

  return (
    <header className="sticky top-0 z-40 w-full border-b border-purple-900/10 bg-white/80 backdrop-blur-xl transition-shadow duration-300">
      {/* Saffron Gold Scroll Progress Bar */}
      <motion.div
        style={{ scaleX, transformOrigin: '0% 50%' }}
        className="fixed left-0 right-0 top-0 z-50 h-[3px] bg-gradient-to-r from-[#F59E0B] via-amber-300 to-[#F59E0B]"
        aria-hidden="true"
      />

      {/* Announcement Ticker */}
      <div
        className="w-full overflow-hidden py-1.5 text-xs font-semibold text-white"
        style={{ backgroundColor: cms.primaryColor }}
      >
        <div className="animate-marquee gap-12 whitespace-nowrap px-4">
          <span>{cms.announcementTicker}</span>
          <span aria-hidden="true">•</span>
          <span>{cms.announcementTicker}</span>
        </div>
      </div>

      {/* Offline / Sync Banner */}
      {(!isOnline || pendingOfflineCount > 0 || lastSyncNotice) && (
        <div
          role="status"
          aria-live="polite"
          className={`flex flex-wrap items-center justify-between gap-2 px-4 py-1.5 text-xs font-semibold ${
            !isOnline
              ? 'bg-amber-500 text-purple-950'
              : pendingOfflineCount > 0
              ? 'bg-amber-100 text-amber-950'
              : 'bg-emerald-600 text-white'
          }`}
        >
          <div className="flex items-center gap-2">
            {!isOnline ? <WifiOff className="h-4 w-4" /> : <Wifi className="h-4 w-4" />}
            <span>
              {!isOnline
                ? `Offline Mode Active — ${pendingOfflineCount} item(s) saved locally, will auto-sync on reconnect`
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
              className="inline-flex items-center gap-1 rounded-full bg-purple-900 px-3 py-0.5 text-white hover:bg-purple-800"
            >
              <RefreshCw className={`h-3 w-3 ${isSyncing ? 'animate-spin' : ''}`} />
              Sync Now
            </button>
          )}
        </div>
      )}

      <motion.div
        animate={{ paddingTop: scrolled ? 8 : 12, paddingBottom: scrolled ? 8 : 12 }}
        transition={{ type: 'spring', stiffness: 260, damping: 28 }}
        className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 sm:px-6"
      >
        {/* Dynamic Logo from CMS */}
        <Link href="/" className="group flex items-center gap-3">
          <div
            className={`flex shrink-0 items-center justify-center overflow-hidden shadow-md transition-transform duration-300 group-hover:scale-105 ${shapeClass}`}
            style={{
              width: `${scrolled ? Math.max(36, cms.logoSize - 4) : cms.logoSize}px`,
              height: `${scrolled ? Math.max(36, cms.logoSize - 4) : cms.logoSize}px`,
              background: cms.logoUrl
                ? '#ffffff'
                : `linear-gradient(135deg, ${cms.primaryColor}, #5B1482)`,
              border: `2px solid ${cms.accentColor}`,
            }}
          >
            {cms.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={cms.logoUrl}
                alt={cms.brandName}
                className="h-full w-full object-contain"
              />
            ) : (
              <span
                className="font-heading text-sm font-extrabold tracking-tight"
                style={{ color: cms.accentColor }}
              >
                {cms.logoText || 'FFI'}
              </span>
            )}
          </div>
          <div>
            <p
              className="font-heading text-base font-extrabold leading-tight sm:text-lg"
              style={{ color: cms.primaryColor }}
            >
              {cms.brandName}
            </p>
            <p className="text-[11px] font-medium text-slate-600">
              30 Azizia Buildings • Makkah &amp; Madinah
            </p>
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav aria-label="Primary" className="hidden items-center gap-6 lg:flex">
          {navLinks.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="text-sm font-semibold text-slate-700 transition-colors hover:text-[#3B0A54]"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        {/* Action CTAs */}
        <div className="hidden items-center gap-2.5 md:flex">
          <Link
            href="/review?sup=SUP01"
            className="relative inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold text-purple-950 shadow-md ring-2 ring-amber-300/60 transition-all hover:scale-[1.03] hover:shadow-amber-400/40"
            style={{ backgroundColor: cms.accentColor }}
          >
            <span className="h-2 w-2 animate-ping rounded-full bg-purple-950/60" />
            <QrCode className="h-4 w-4" />
            Scan / Give Hajji Review
          </Link>

          <Link
            href="/operations"
            className={`relative inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold text-white shadow-sm transition-all hover:opacity-95 ${
              pathname === '/operations' || pathname === '/ops'
                ? 'ring-2 ring-amber-400 ring-offset-2'
                : ''
            }`}
            style={{ backgroundColor: cms.primaryColor }}
          >
            {unclaimedCount > 0 ? (
              <AlertTriangle className="h-4 w-4 animate-bounce text-amber-300" />
            ) : (
              <ShieldCheck className="h-4 w-4 text-amber-300" />
            )}
            Operations
            {unclaimedCount > 0 && (
              <span className="ml-1 rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                {unclaimedCount}
              </span>
            )}
          </Link>

          <Link
            href="/admin/cms"
            className={`inline-flex items-center gap-1 rounded-full border border-purple-900/20 bg-white px-3 py-2 text-xs font-bold text-purple-950 hover:bg-purple-50 ${
              pathname === '/admin/cms' ? 'ring-2 ring-purple-700' : ''
            }`}
          >
            <Settings className="h-3.5 w-3.5" />
            CMS
          </Link>
        </div>

        {/* Mobile menu toggle */}
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          aria-expanded={mobileOpen}
          aria-label="Toggle navigation menu"
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-purple-900/15 bg-white text-purple-950 md:hidden"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </motion.div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="border-t border-purple-900/10 bg-white px-4 py-4 md:hidden">
          <div className="flex flex-col gap-3">
            {navLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-purple-50"
              >
                {item.label}
              </Link>
            ))}
            <hr className="border-purple-900/10" />
            <Link
              href="/review?sup=SUP01"
              onClick={() => setMobileOpen(false)}
              className="inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold text-purple-950"
              style={{ backgroundColor: cms.accentColor }}
            >
              <QrCode className="h-4 w-4" />
              Scan / Give Hajji Review
            </Link>
            <Link
              href="/operations"
              onClick={() => setMobileOpen(false)}
              className="inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold text-white"
              style={{ backgroundColor: cms.primaryColor }}
            >
              <ShieldCheck className="h-4 w-4 text-amber-300" />
              Staff &amp; Ops Portal ({unclaimedCount} Alerts)
            </Link>
            <Link
              href="/admin/cms"
              onClick={() => setMobileOpen(false)}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-purple-900/20 bg-purple-50 px-4 py-2.5 text-sm font-bold text-purple-950"
            >
              <Settings className="h-4 w-4" />
              Admin CMS Editor
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
