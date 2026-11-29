'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion, useScroll, useSpring } from 'framer-motion';
import {
  AlertTriangle,
  Check,
  Menu,
  Moon,
  Phone,
  QrCode,
  RefreshCw,
  RotateCcw,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useFaithFood } from '@/context/FaithFoodContext';

export function Navbar() {
  const { state, dispatchAction, isOnline, pendingOfflineCount, isSyncing, lastSyncNotice, syncOfflineQueueNow } =
    useFaithFood();
  const { cms, alerts, reviews } = state;
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [cmsDrawerOpen, setCmsDrawerOpen] = useState(false);

  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 180, damping: 28, restDelta: 0.001 });

  const unclaimedCount = alerts.filter((a) => a.status === 'Unclaimed').length;
  const visibleReviewCount = reviews.filter((r) => !r.hidden).length;

  const navLinks = [
    { href: '/#about', label: 'About & Cuisine' },
    { href: '/#menu', label: '7-Day Menu' },
    { href: '/#partners', label: 'Saudi Partners' },
    { href: '/#reviews', label: 'Hajji Reviews', badge: visibleReviewCount },
    { href: '/#contact', label: 'Offices & Contact' },
    { href: '/operations', label: '30-Bldg Ops' },
  ];

  const handleQuickCmsChange = (patch: Partial<typeof cms>) => {
    dispatchAction({
      type: 'UPDATE_CMS',
      cms: { ...cms, ...patch },
    });
  };

  return (
    <header className="sticky top-0 z-40 w-full">
      {/* Saffron Gold Scroll Progress Bar */}
      <motion.div
        style={{ scaleX, transformOrigin: '0% 50%' }}
        className="fixed left-0 right-0 top-0 z-50 h-[3px] bg-gradient-to-r from-[#FBBF24] via-[#F39C12] to-[#D97706]"
        aria-hidden="true"
      />

      {/* Top Announcement Bar */}
      <div className="bg-[#240436] px-4 py-2 text-xs text-[#FAF8F5] border-b border-[#FBBF24]/20">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="shrink-0 rounded-full bg-[#FBBF24] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#160222]">
              Hajj 2026 Notice
            </span>
            <p className="truncate text-[11px] font-medium text-[#F4EFE6] sm:text-xs">
              {cms.announcementTicker}
            </p>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-bold text-[#FBBF24]">
            <Phone className="h-3.5 w-3.5" />
            <span>{cms.phones.join(' / ')}</span>
          </div>
        </div>
      </div>

      {/* Collapsible Dark Royal Purple Admin No-Code CMS Drawer */}
      <AnimatePresence>
        {cmsDrawerOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="overflow-hidden bg-[#160222] text-white border-b border-[#FBBF24]/30"
          >
            <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <SlidersHorizontal className="h-4 w-4 text-[#FBBF24]" />
                  <h2 className="font-heading text-sm font-extrabold text-[#FBBF24]">
                    Admin No-Code CMS Quick Editor
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  <Link
                    href="/admin/cms"
                    onClick={() => setCmsDrawerOpen(false)}
                    className="rounded-lg border border-[#FBBF24]/40 px-3 py-1.5 text-[11px] font-bold text-[#FBBF24] hover:bg-[#3B0A54]"
                  >
                    Open Full CMS Studio →
                  </Link>
                  <button
                    type="button"
                    onClick={() => dispatchAction({ type: 'RESET_DEMO' })}
                    className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-white/20"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Reset Defaults
                  </button>
                  <button
                    type="button"
                    onClick={() => setCmsDrawerOpen(false)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#FBBF24] px-3 py-1.5 text-[11px] font-extrabold text-[#160222] hover:bg-[#F39C12]"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Done Editing
                  </button>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label htmlFor="qcms-head" className="mb-1 block text-[11px] font-bold text-[#E8DEC8]">
                    Hero Main Headline
                  </label>
                  <input
                    id="qcms-head"
                    type="text"
                    value={cms.heroHeadline}
                    onChange={(e) => handleQuickCmsChange({ heroHeadline: e.target.value })}
                    className="w-full rounded-xl border border-[#FBBF24]/30 bg-[#240436] px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label htmlFor="qcms-sub" className="mb-1 block text-[11px] font-bold text-[#E8DEC8]">
                    Hero Royal Sub-Tagline
                  </label>
                  <input
                    id="qcms-sub"
                    type="text"
                    value={cms.secondaryTagline}
                    onChange={(e) => handleQuickCmsChange({ secondaryTagline: e.target.value })}
                    className="w-full rounded-xl border border-[#FBBF24]/30 bg-[#240436] px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label htmlFor="qcms-notice" className="mb-1 block text-[11px] font-bold text-[#E8DEC8]">
                    Top Notice Banner
                  </label>
                  <input
                    id="qcms-notice"
                    type="text"
                    value={cms.announcementTicker}
                    onChange={(e) => handleQuickCmsChange({ announcementTicker: e.target.value })}
                    className="w-full rounded-xl border border-[#FBBF24]/30 bg-[#240436] px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label htmlFor="qcms-phones" className="mb-1 block text-[11px] font-bold text-[#E8DEC8]">
                    Helpline Numbers
                  </label>
                  <input
                    id="qcms-phones"
                    type="text"
                    value={cms.phones.join(' / ')}
                    onChange={(e) =>
                      handleQuickCmsChange({
                        phones: e.target.value.split('/').map((s) => s.trim()).filter(Boolean),
                      })
                    }
                    className="w-full rounded-xl border border-[#FBBF24]/30 bg-[#240436] px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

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
              className="inline-flex items-center gap-1 rounded-full bg-[#3B0A54] px-3 py-0.5 text-white hover:bg-[#531274]"
            >
              <RefreshCw className={`h-3 w-3 ${isSyncing ? 'animate-spin' : ''}`} />
              Sync Now
            </button>
          )}
        </div>
      )}

      {/* Sticky Glass Navbar */}
      <div className="glass-light border-b border-[#E8DEC8]">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* Left: Royal Purple Rounded Logo Box + Crescent + FF Monogram */}
          <Link href="/" className="group flex items-center gap-3">
            <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#3B0A54] to-[#240436] shadow-md ring-2 ring-[#FBBF24]/50 transition-transform group-hover:scale-105">
              <Moon className="absolute right-1.5 top-1.5 h-3 w-3 text-[#FBBF24]" />
              <span className="font-serif-display text-lg font-extrabold tracking-tight text-[#FBBF24]">
                FF
              </span>
            </div>
            <div>
              <p className="font-serif-display text-lg font-extrabold leading-none text-[#240436]">
                Faith Food
              </p>
              <p className="mt-0.5 text-[10px] font-extrabold tracking-[0.22em] text-[#D97706]">
                INDUSTRIES
              </p>
            </div>
          </Link>

          {/* Center Links */}
          <nav aria-label="Primary" className="hidden items-center gap-5 xl:flex">
            {navLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex items-center gap-1.5 text-xs font-bold transition-colors hover:text-[#3B0A54] ${
                  pathname === item.href ? 'text-[#3B0A54]' : 'text-[#3B0A54]/80'
                }`}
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

          {/* Right Buttons */}
          <div className="hidden items-center gap-2 md:flex">
            <button
              type="button"
              onClick={() => setCmsDrawerOpen((v) => !v)}
              aria-expanded={cmsDrawerOpen}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                cmsDrawerOpen
                  ? 'border-[#3B0A54] bg-[#3B0A54] text-[#FBBF24]'
                  : 'border-[#E8DEC8] bg-white text-[#240436] hover:border-[#F39C12]'
              }`}
            >
              <Settings className="h-3.5 w-3.5" />
              Admin CMS
            </button>

            <Link
              href="/operations"
              className={`inline-flex items-center gap-1.5 rounded-xl border border-[#3B0A54]/20 bg-[#F4EFE6] px-3 py-2 text-xs font-bold text-[#240436] hover:bg-[#E8DEC8] ${
                pathname === '/operations' ? 'ring-2 ring-[#F39C12]' : ''
              }`}
            >
              {unclaimedCount > 0 ? (
                <AlertTriangle className="h-3.5 w-3.5 animate-bounce text-red-600" />
              ) : (
                <ShieldCheck className="h-3.5 w-3.5 text-[#3B0A54]" />
              )}
              Ops
              {unclaimedCount > 0 && (
                <span className="rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                  {unclaimedCount}
                </span>
              )}
            </Link>

            <Link
              href="/review?sup=SUP01"
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#FBBF24] to-[#F39C12] px-4 py-2 text-xs font-extrabold text-[#160222] shadow-md transition hover:scale-[1.03]"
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
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E8DEC8] bg-white text-[#240436] xl:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="border-b border-[#E8DEC8] bg-white px-4 py-4 xl:hidden">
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
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  setCmsDrawerOpen((v) => !v);
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E8DEC8] bg-[#FAF8F5] px-3 py-2.5 text-xs font-bold text-[#240436]"
              >
                <Settings className="h-4 w-4" />
                Admin CMS
              </button>
              <Link
                href="/review?sup=SUP01"
                onClick={() => setMobileOpen(false)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#FBBF24] px-3 py-2.5 text-xs font-extrabold text-[#160222]"
              >
                <QrCode className="h-4 w-4" />
                Give Review
              </Link>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
