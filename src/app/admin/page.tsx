'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BatteryCharging,
  Calculator,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Flame,
  Loader2,
  Lock,
  LogOut,
  MapPin,
  MessageCircle,
  Moon,
  Navigation,
  Package,
  PackageCheck,
  PauseCircle,
  Phone,
  Pin,
  PlayCircle,
  Plus,
  QrCode,
  Radio,
  RotateCcw,
  Save,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
  Upload,
  UserCog,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { SupervisorQrCards } from '@/components/SupervisorQrCards';
import { useFaithFood } from '@/context/FaithFoodContext';
import { useCmsConfig } from '@/hooks/useCmsConfig';
import {
  DAYS_OF_WEEK,
  getCurrentMealType,
  haversineMeters,
  MEAL_TYPES,
  QUICK_SHORTAGE_ITEMS,
} from '@/lib/seedData';
import { generateWhatsAppDailyReport } from '@/lib/whatsappReport';
import { emergencySiren } from '@/lib/audioSiren';
import {
  AlertStatus,
  AlertUrgency,
  CmsConfig,
  DayOfWeek,
  MealType,
  MenuDish,
  ReviewGrade,
  StaffMember,
  StaffRole,
  WeeklyMenu,
} from '@/types/faithfood';

type AdminTab = 'cms' | 'emergency' | 'inventory' | 'headcount' | 'gps' | 'staff' | 'reviews';

const ADMIN_PIN = process.env.NEXT_PUBLIC_ADMIN_PIN || '7860';
const SESSION_KEY = 'ffi_admin_authenticated_v1';
const TAB_STORAGE_KEY = 'ffi_admin_active_tab_v1';

const TAB_QUERY_MAP: Record<AdminTab, string> = {
  emergency: 'alarms',
  cms: 'cms',
  inventory: 'inventory',
  headcount: 'headcount',
  gps: 'gps',
  staff: 'staff',
  reviews: 'reviews',
};

function parseTabFromQueryOrStorage(): AdminTab {
  if (typeof window === 'undefined') return 'emergency';
  const param = new URLSearchParams(window.location.search).get('tab');
  const entries = Object.entries(TAB_QUERY_MAP) as [AdminTab, string][];
  const fromParam = entries.find(([, q]) => q === param || (param === 'emergency' && q === 'alarms'));
  if (fromParam) return fromParam[0];

  if (typeof sessionStorage !== 'undefined') {
    const saved = sessionStorage.getItem(TAB_STORAGE_KEY) as AdminTab | null;
    if (saved && saved in TAB_QUERY_MAP) return saved;
  }
  return 'emergency';
}

function DeliveryCountdownTimer({
  claimedAt,
  etaMinutes,
  triggeredAt,
  deliveredAt,
  status,
}: {
  claimedAt?: string;
  etaMinutes?: number;
  triggeredAt: string;
  deliveredAt?: string;
  status: AlertStatus;
}) {
  const [nowMs, setNowMs] = useState<number>(0);

  useEffect(() => {
    Promise.resolve().then(() => setNowMs(Date.now()));
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  if (status === 'Delivered') {
    const endMs = deliveredAt ? new Date(deliveredAt).getTime() : nowMs;
    const totalMins = Math.max(
      1,
      Math.round((endMs - new Date(triggeredAt).getTime()) / 60000)
    );
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-900">
        ✓ Delivered in {totalMins} mins
      </span>
    );
  }

  if (nowMs === 0) return <span className="text-[11px] text-slate-500">...</span>;

  if (status === 'Unclaimed') {
    const elapsedSec = Math.max(0, Math.floor((nowMs - new Date(triggeredAt).getTime()) / 1000));
    const remainingSec = 120 - elapsedSec;
    if (remainingSec <= 0) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-red-700 px-2.5 py-0.5 text-[10px] font-extrabold text-white animate-pulse">
          <Clock className="h-3 w-3" />
          ESCALATED (+{Math.abs(remainingSec)}s)
        </span>
      );
    }
    const mm = String(Math.floor(remainingSec / 60)).padStart(2, '0');
    const ss = String(remainingSec % 60).padStart(2, '0');
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-950">
        <Clock className="h-3 w-3" />
        Escalates in {mm}:{ss}
      </span>
    );
  }

  // Claimed / Assigned / In Transit live delivery countdown
  const startMs = claimedAt ? new Date(claimedAt).getTime() : new Date(triggeredAt).getTime();
  const targetMs = startMs + (etaMinutes || 5) * 60 * 1000;
  const diffSec = Math.floor((targetMs - nowMs) / 1000);

  if (diffSec >= 0) {
    const mm = String(Math.floor(diffSec / 60)).padStart(2, '0');
    const ss = String(diffSec % 60).padStart(2, '0');
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-950">
        ⏱ Arriving in {mm}m {ss}s
      </span>
    );
  }

  const overdueSec = Math.abs(diffSec);
  const omm = String(Math.floor(overdueSec / 60)).padStart(2, '0');
  const oss = String(overdueSec % 60).padStart(2, '0');
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-red-700 px-2.5 py-0.5 text-[10px] font-extrabold text-white animate-pulse">
      ⚠️ Delayed by {omm}m {oss}s
    </span>
  );
}

export default function MasterAdminPage() {
  const { state, dispatchAction, isOnline, pendingOfflineCount } = useFaithFood();
  const { cms: liveCms, menu: liveMenu, isLoading: isCmsLoading, isSaving: isCmsSaving, saveCmsConfig } = useCmsConfig();

  // Auth State
  const [authenticated, setAuthenticated] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);

  const [activeTab, setActiveTabState] = useState<AdminTab>('emergency');
  const [alertStatusFilter, setAlertStatusFilter] = useState<'ALL' | 'UNCLAIMED' | 'CLAIMED' | 'DELIVERED'>('ALL');
  const [toast, setToast] = useState<string | null>(null);

  const setActiveTab = (tab: AdminTab) => {
    setActiveTabState(tab);
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(TAB_STORAGE_KEY, tab);
    }
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', TAB_QUERY_MAP[tab]);
      window.history.replaceState({}, '', url.toString());
    }
  };

  // Tab 1: CMS State
  const [cmsDraft, setCmsDraftState] = useState<CmsConfig>(liveCms);
  const [menuDraft, setMenuDraftState] = useState<WeeklyMenu>(liveMenu);
  const [isCmsDirty, setIsCmsDirty] = useState(false);
  const [cmsError, setCmsError] = useState<string | null>(null);
  const [editDay, setEditDay] = useState<DayOfWeek>('Sunday');
  const [editMeal, setEditMeal] = useState<MealType>('Lunch');
  const [newDishName, setNewDishName] = useState('');

  const setCmsDraft = (updater: CmsConfig | ((prev: CmsConfig) => CmsConfig)) => {
    setIsCmsDirty(true);
    setCmsDraftState(updater);
  };

  const setMenuDraft = (updater: WeeklyMenu | ((prev: WeeklyMenu) => WeeklyMenu)) => {
    setIsCmsDirty(true);
    setMenuDraftState(updater);
  };

  // Hydrate Admin CMS form inputs from saved Supabase / localStorage data when not dirty
  useEffect(() => {
    if (!isCmsDirty) {
      Promise.resolve().then(() => {
        setCmsDraftState(liveCms);
        setMenuDraftState(liveMenu);
      });
    }
  }, [liveCms, liveMenu, isCmsDirty]);

  // Tab 2: Emergency State
  const [sirenTesting, setSirenTesting] = useState(false);
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [alertBuilding, setAlertBuilding] = useState(1);
  const [alertItem, setAlertItem] = useState('Rumali Roti');
  const [alertQty, setAlertQty] = useState(100);
  const [alertUnit, setAlertUnit] = useState('pcs');
  const [alertUrgency, setAlertUrgency] = useState<AlertUrgency>('Critical');

  // Tab 3: Inventory State
  const [ledgerMealFilter, setLedgerMealFilter] = useState<'Breakfast' | 'Lunch' | 'Dinner'>('Lunch');
  const [invBuilding, setInvBuilding] = useState(1);
  const [invMeal, setInvMeal] = useState<MealType>('Lunch');
  const [invDispatched, setInvDispatched] = useState(65);
  const [invWastage, setInvWastage] = useState(2);

  // Tab 4: Cover ID Search
  const [coverSearch, setCoverSearch] = useState('');

  // Tab 5: GPS State
  const [targetGpsBuilding, setTargetGpsBuilding] = useState(7);

  // Staff & Roles Management State
  const [staffEditId, setStaffEditId] = useState<string | null>(null);
  const [stName, setStName] = useState('');
  const [stPhone, setStPhone] = useState('');
  const [stRole, setStRole] = useState<StaffRole>('Building Supervisor');
  const [stAssignment, setStAssignment] = useState<StaffMember['assignment']>('Building');
  const [stBuilding, setStBuilding] = useState<number>(1);
  const [stPin, setStPin] = useState('1234');

  // Tab 6: Reviews Filter & WhatsApp Report
  const [revBldgFilter, setRevBldgFilter] = useState<number | 'ALL'>('ALL');
  const [revGradeFilter, setRevGradeFilter] = useState<ReviewGrade | 'ALL'>('ALL');
  const [revCoverSearch, setRevCoverSearch] = useState('');
  const [reportText, setReportText] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    Promise.resolve().then(() => {
      if (typeof sessionStorage !== 'undefined' && sessionStorage.getItem(SESSION_KEY) === 'true') {
        setAuthenticated(true);
      }
      setActiveTabState(parseTabFromQueryOrStorage());
      setInvMeal(getCurrentMealType());
    });
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput.trim() === ADMIN_PIN) {
      setAuthenticated(true);
      setPinError(null);
      sessionStorage.setItem(SESSION_KEY, 'true');
      emergencySiren.unlock();
      setAudioUnlocked(true);
    } else {
      setPinError('Invalid Admin PIN. Default demo PIN is 7860.');
    }
  };

  const handleLogout = () => {
    sessionStorage.removeItem(SESSION_KEY);
    setAuthenticated(false);
    setPinInput('');
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // SVG can be read directly if under 150 KB
    if (file.type === 'image/svg+xml') {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setCmsDraft((prev) => ({ ...prev, logoUrl: reader.result as string }));
        }
      };
      reader.readAsDataURL(file);
      return;
    }

    // Resize & compress PNG/JPG/WebP on offscreen HTML5 <canvas> (max height 120px, <150 KB)
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const maxH = 120;
      const scale = img.height > maxH ? maxH / img.height : 1;
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, w, h);
        let dataUrl = canvas.toDataURL('image/webp', 0.86);
        if (dataUrl.length > 150 * 1024) {
          dataUrl = canvas.toDataURL('image/webp', 0.65);
        }
        setCmsDraft((prev) => ({ ...prev, logoUrl: dataUrl }));
      }
      URL.revokeObjectURL(objectUrl);
    };
    img.onerror = () => URL.revokeObjectURL(objectUrl);
    img.src = objectUrl;
  };

  const handlePublishAllCms = async () => {
    setCmsError(null);
    const res = await saveCmsConfig(cmsDraft, menuDraft);
    if (!res.ok) {
      setCmsError(res.error || 'Failed to publish to Supabase.');
      return;
    }
    setIsCmsDirty(false);
    showToast('Published Live to Website!');
  };

  const saveMenu = async (next: WeeklyMenu, msg?: string) => {
    setMenuDraftState(next);
    const res = await saveCmsConfig(cmsDraft, next);
    if (res.ok) {
      setIsCmsDirty(false);
      if (msg) showToast(msg);
    } else if (res.error) {
      setCmsError(res.error);
    }
  };

  const moveDish = async (index: number, dir: -1 | 1) => {
    const list = [...menuDraft[editDay][editMeal]];
    const target = index + dir;
    if (target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    const next: WeeklyMenu = {
      ...menuDraft,
      [editDay]: { ...menuDraft[editDay], [editMeal]: list },
    };
    await saveMenu(next, 'Reordered menu items!');
  };

  const updateDishName = async (dishId: string, name: string) => {
    const list = menuDraft[editDay][editMeal].map((d) =>
      d.id === dishId ? { ...d, name } : d
    );
    const next: WeeklyMenu = {
      ...menuDraft,
      [editDay]: { ...menuDraft[editDay], [editMeal]: list },
    };
    setMenuDraft(next);
  };

  const indentMetrics = useMemo(() => {
    const totalHajjis = state.buildings.reduce((s, b) => s + b.activeHajjis, 0);
    const loggedHajjis = state.inventory.reduce((s, r) => s + r.activeHajjis, 0) || 1;
    const totalConsumed = state.inventory.reduce(
      (s, r) => s + Math.max(0, r.dispatchedQty + r.emergencyInQty - r.emergencyOutQty - r.leftoverWastageQty),
      0
    );
    const perHeadKg = totalConsumed > 0 ? totalConsumed / loggedHajjis : 0.34;
    const recommendedTomorrowKg = state.minaPauseActive ? 0 : Math.round(totalHajjis * perHeadKg * 1.03);
    const totalWastage = state.inventory.reduce((s, r) => s + r.leftoverWastageQty, 0);
    const totalDispatched = state.inventory.reduce((s, r) => s + r.dispatchedQty, 0) || 1;
    return {
      totalHajjis,
      perHeadGrams: Math.round(perHeadKg * 1000),
      recommendedTomorrowKg,
      wastagePct: ((totalWastage / totalDispatched) * 100).toFixed(1),
    };
  }, [state.buildings, state.inventory, state.minaPauseActive]);

  const filteredCovers = useMemo(() => {
    const q = coverSearch.trim().toLowerCase();
    return state.coverPackages.filter(
      (c) => !q || c.coverId.toLowerCase().includes(q) || c.headName.toLowerCase().includes(q)
    );
  }, [state.coverPackages, coverSearch]);

  const filteredReviews = useMemo(() => {
    const q = revCoverSearch.trim().toLowerCase();
    return state.reviews.filter((r) => {
      const matchBldg = revBldgFilter === 'ALL' || r.buildingNo === revBldgFilter;
      const matchGrade = revGradeFilter === 'ALL' || r.grade === revGradeFilter;
      const matchCover =
        !q || r.coverId.toLowerCase().includes(q) || r.personName.toLowerCase().includes(q);
      return matchBldg && matchGrade && matchCover;
    });
  }, [state.reviews, revBldgFilter, revGradeFilter, revCoverSearch]);

  const handleExportReviewsCsv = () => {
    const headers = ['ID', 'Cover ID', 'Building', 'Person Name', 'Person Index', 'Total Persons', 'Grade', 'Meal', 'Language', 'Description', 'Created At'];
    const rows = filteredReviews.map((r) => [
      r.id,
      r.coverId,
      r.buildingNo,
      `"${r.personName.replace(/"/g, '""')}"`,
      r.personIndex,
      r.totalPersonsInCover,
      r.grade,
      r.mealType,
      r.language,
      `"${r.description.replace(/"/g, '""')}"`,
      r.createdAt,
    ]);
    const csv = [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'faithfood-hajji-reviews.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const unclaimedAlerts = state.alerts.filter((a) => a.status === 'Unclaimed');

  if (!authenticated) {
    return (
      <div className="islamic-pattern flex min-h-[82vh] items-center justify-center px-4 py-12">
        <div className="glass-purple w-full max-w-md rounded-3xl p-8 text-white shadow-2xl">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F39C12] text-[#160222] shadow-lg">
            <Lock className="h-7 w-7" />
          </div>
          <h1 className="text-center font-serif-display text-2xl font-extrabold text-[#FBBF24]">
            Master Admin Command Center
          </h1>
          <p className="mt-1 text-center text-xs text-[#F4EFE6]">
            Faith Food Industries • 30-Building Operations &amp; CMS
          </p>

          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            <div>
              <label htmlFor="admin-pin" className="mb-1.5 block text-xs font-bold text-[#E8DEC8]">
                Enter Admin PIN (Default: 7860)
              </label>
              <input
                id="admin-pin"
                type="password"
                inputMode="numeric"
                required
                autoFocus
                placeholder="••••"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border border-[#FBBF24]/40 bg-[#160222] px-4 py-3 text-center text-lg font-extrabold tracking-[0.4em] text-[#FBBF24]"
              />
            </div>
            {pinError && <p className="text-center text-xs font-bold text-rose-300">{pinError}</p>}
            <button
              type="submit"
              className="w-full rounded-xl bg-gradient-to-r from-[#FBBF24] to-[#F39C12] py-3.5 text-sm font-extrabold text-[#160222] shadow-lg hover:opacity-95"
            >
              Unlock Admin Command Center
            </button>
          </form>

          <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-4 text-xs text-[#E8DEC8]">
            <Link href="/" className="hover:text-[#FBBF24]">
              ← Back to Public Site
            </Link>
            <Link href="/staff" className="font-bold text-[#FBBF24] hover:underline">
              Staff Field App →
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const tabs: { id: AdminTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    {
      id: 'emergency',
      label: 'Emergency Alarms & Dispatch',
      icon: <AlertTriangle className="h-4 w-4" />,
      badge: state.alerts.filter((a) => a.status === 'Unclaimed').length,
    },
    { id: 'cms', label: 'Website & Menu CMS', icon: <Settings className="h-4 w-4" /> },
    { id: 'inventory', label: 'Inventory & Wastage', icon: <FileSpreadsheet className="h-4 w-4" /> },
    { id: 'headcount', label: 'Headcount & 5-Day Mode', icon: <Users className="h-4 w-4" /> },
    { id: 'gps', label: 'Live GPS Map', icon: <MapPin className="h-4 w-4" /> },
    { id: 'staff', label: 'Staff & Roles', icon: <UserCog className="h-4 w-4" /> },
    { id: 'reviews', label: 'Reviews, QR & WhatsApp', icon: <QrCode className="h-4 w-4" /> },
  ];

  return (
    <div className="min-h-screen bg-[#FAF8F5]">
      {/* Global Flashing Red/Gold Banner when Unclaimed Alerts exist */}
      {unclaimedAlerts.length > 0 && (
        <div className="emergency-pulse flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-red-700 via-red-600 to-[#F39C12] px-4 py-3 text-white shadow-lg sm:px-6">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-6 w-6 animate-bounce text-[#FBBF24]" />
            <span className="font-heading text-xs font-extrabold uppercase tracking-wide sm:text-sm">
              PRIORITY ALERT: {unclaimedAlerts.length} UNCLAIMED BUILDING SHORTAGE(S) — BLDG #
              {unclaimedAlerts.map((a) => a.buildingNo).join(', #')}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('emergency')}
            className="rounded-xl bg-[#160222] px-3.5 py-1.5 text-xs font-extrabold text-[#FBBF24]"
          >
            Open Emergency Board →
          </button>
        </div>
      )}

      {/* Admin Top Header */}
      <div className="bg-[#240436] px-4 py-4 text-white shadow-lg sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F39C12] px-3 py-0.5 text-[10px] font-extrabold text-[#160222]">
              <ShieldCheck className="h-3.5 w-3.5" />
              MASTER ADMIN COMMAND CENTER
            </span>
            <h1 className="mt-1 font-serif-display text-xl font-extrabold text-white sm:text-2xl">
              {cmsDraft.brandName} — Azizia 30-Building Control
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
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
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold ${
                sirenTesting
                  ? 'bg-red-600 text-white animate-pulse'
                  : audioUnlocked
                  ? 'bg-emerald-600/80 text-white'
                  : 'bg-[#FBBF24] text-[#160222]'
              }`}
            >
              {sirenTesting ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              {sirenTesting ? 'Stop Siren' : audioUnlocked ? 'Audio Armed / Test' : 'Enable Audio / Test Siren'}
            </button>

            <span className="rounded-xl bg-white/10 px-3 py-1.5 text-xs font-bold">
              {isOnline ? '🟢 Online' : `🟡 Offline (${pendingOfflineCount})`}
            </span>
            <Link
              href="/staff"
              className="rounded-xl border border-[#FBBF24]/40 px-3 py-1.5 text-xs font-bold text-[#FBBF24] hover:bg-white/10"
            >
              Staff Field App →
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600/90 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
            >
              <LogOut className="h-3.5 w-3.5" />
              Logout
            </button>
          </div>
        </div>
      </div>

      <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-12">
        {/* Sidebar Navigation */}
        <aside className="space-y-2 lg:col-span-3">
          <div className="rounded-3xl bg-[#240436] p-3 text-white shadow-xl">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`mb-1 flex w-full items-center justify-between rounded-2xl px-3.5 py-3 text-left text-xs font-bold transition ${
                  activeTab === t.id
                    ? 'bg-[#F39C12] text-[#160222] shadow'
                    : 'text-[#F4EFE6] hover:bg-white/10'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  {t.icon}
                  {t.label}
                </span>
                {t.badge !== undefined && t.badge > 0 && (
                  <span className="rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                    {t.badge}
                  </span>
                )}
              </button>
            ))}
          </div>
        </aside>

        {/* Main Panel Content */}
        <section className="space-y-6 lg:col-span-9">
          {toast && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-900"
            >
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              {toast}
            </div>
          )}

          {/* TAB 1: WEBSITE & MENU CMS */}
          {activeTab === 'cms' && (
            <div className="space-y-6">
              {isCmsLoading && (
                <div className="flex items-center gap-2 rounded-2xl border border-[#F39C12]/40 bg-white px-4 py-3 text-xs font-bold text-[#240436] shadow-sm">
                  <Loader2 className="h-4 w-4 animate-spin text-[#D97706]" />
                  Loading saved CMS settings...
                </div>
              )}
              {/* Brand & Logo Manager */}
              <div className="glass-card space-y-5 rounded-3xl p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-serif-display text-xl font-extrabold text-[#240436]">
                      Brand, Logo &amp; Hero Manager
                    </h2>
                    <p className="text-xs text-[#531274]">
                      Changes immediately update the live public website (/).
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (
                          typeof window !== 'undefined' &&
                          !window.confirm('Reset all CMS content, logo, and 7-day menu back to factory defaults?')
                        ) {
                          return;
                        }
                        setIsCmsDirty(false);
                        dispatchAction({ type: 'RESET_DEMO' });
                        showToast('Restored default CMS & demo data.');
                      }}
                      className="inline-flex items-center gap-1 rounded-xl border border-[#E8DEC8] bg-white px-3 py-2 text-xs font-bold text-[#240436]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reset to Factory Defaults
                    </button>
                    <button
                      type="button"
                      disabled={isCmsSaving}
                      onClick={handlePublishAllCms}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#240436] px-4 py-2 text-xs font-extrabold text-[#FBBF24] shadow disabled:opacity-60"
                    >
                      {isCmsSaving ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Save className="h-4 w-4" />
                      )}
                      {isCmsSaving ? 'Publishing...' : 'Save & Publish Changes'}
                    </button>
                  </div>
                </div>
                {cmsError && (
                  <p className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-800">
                    {cmsError}
                  </p>
                )}

                {/* Live Emblem Preview + Logo Upload */}
                <div className="grid gap-4 rounded-2xl border border-[#E8DEC8] bg-[#F4EFE6]/60 p-4 sm:grid-cols-2">
                  <div className="flex items-center gap-4">
                    <div
                      className={`relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden bg-gradient-to-br from-[#3B0A54] to-[#240436] shadow-md ring-2 ring-[#FBBF24] ${
                        cmsDraft.logoShape === 'circle'
                          ? 'rounded-full'
                          : cmsDraft.logoShape === 'square'
                          ? 'rounded-md'
                          : 'rounded-xl'
                      }`}
                    >
                      {cmsDraft.logoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={cmsDraft.logoUrl}
                          alt="Logo Preview"
                          className="h-full w-full bg-white object-contain"
                        />
                      ) : (
                        <>
                          <Moon className="absolute right-1.5 top-1.5 h-3.5 w-3.5 text-[#FBBF24]" />
                          <span className="font-serif-display text-xl font-extrabold text-[#FBBF24]">
                            {cmsDraft.logoText || 'FF'}
                          </span>
                        </>
                      )}
                    </div>
                    <div>
                      <p className="font-serif-display text-base font-extrabold text-[#240436]">
                        {cmsDraft.brandName}
                      </p>
                      <p className="text-[11px] font-bold text-[#D97706]">Live Header Preview</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#240436] px-3.5 py-2 text-xs font-bold text-[#FBBF24]">
                      <Upload className="h-3.5 w-3.5" />
                      Upload Logo (Base64)
                      <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
                    </label>
                    <select
                      aria-label="Logo Emblem Style"
                      value={cmsDraft.logoShape}
                      onChange={(e) =>
                        setCmsDraft({
                          ...cmsDraft,
                          logoShape: e.target.value as CmsConfig['logoShape'],
                        })
                      }
                      className="rounded-xl border border-[#E8DEC8] bg-white px-3 py-2 text-xs font-bold"
                    >
                      <option value="rounded">Rounded Emblem</option>
                      <option value="circle">Circle Emblem</option>
                      <option value="square">Square Emblem</option>
                    </select>
                    {cmsDraft.logoUrl && (
                      <button
                        type="button"
                        onClick={() => setCmsDraft({ ...cmsDraft, logoUrl: '' })}
                        className="rounded-xl bg-rose-100 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-200"
                      >
                        Remove Custom Logo
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#3B0A54]">Company Name</label>
                    <input
                      type="text"
                      value={cmsDraft.brandName}
                      onChange={(e) => setCmsDraft({ ...cmsDraft, brandName: e.target.value })}
                      className="w-full rounded-xl border border-[#E8DEC8] bg-white px-3 py-2 text-sm font-bold"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#3B0A54]">Logo URL (Optional)</label>
                    <input
                      type="url"
                      placeholder="https://..."
                      value={cmsDraft.logoUrl}
                      onChange={(e) => setCmsDraft({ ...cmsDraft, logoUrl: e.target.value })}
                      className="w-full rounded-xl border border-[#E8DEC8] bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#3B0A54]">Hero Headline</label>
                    <input
                      type="text"
                      value={cmsDraft.heroHeadline}
                      onChange={(e) => setCmsDraft({ ...cmsDraft, heroHeadline: e.target.value })}
                      className="w-full rounded-xl border border-[#E8DEC8] bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#3B0A54]">Top Hajj Notice Banner</label>
                    <input
                      type="text"
                      value={cmsDraft.announcementTicker}
                      onChange={(e) => setCmsDraft({ ...cmsDraft, announcementTicker: e.target.value })}
                      className="w-full rounded-xl border border-[#E8DEC8] bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#3B0A54]">Hero Sub-Tagline</label>
                    <input
                      type="text"
                      value={cmsDraft.secondaryTagline}
                      onChange={(e) => setCmsDraft({ ...cmsDraft, secondaryTagline: e.target.value })}
                      className="w-full rounded-xl border border-[#E8DEC8] bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#3B0A54]">
                      India &amp; KSA Helplines (separated by /)
                    </label>
                    <input
                      type="text"
                      value={cmsDraft.phones.join(' / ')}
                      onChange={(e) =>
                        setCmsDraft({
                          ...cmsDraft,
                          phones: e.target.value
                            .split('/')
                            .map((s) => s.trim())
                            .filter(Boolean),
                        })
                      }
                      className="w-full rounded-xl border border-[#E8DEC8] bg-white px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              </div>

              {/* 7-Day Menu Editor (Add, Edit, Reorder, Delete) */}
              <div className="glass-card space-y-4 rounded-3xl p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-serif-display text-lg font-extrabold text-[#240436]">
                    7-Day Menu Editor (Add, Edit, Reorder &amp; Remove)
                  </h3>
                  <div className="flex gap-2">
                    <select
                      aria-label="Day"
                      value={editDay}
                      onChange={(e) => setEditDay(e.target.value as DayOfWeek)}
                      className="rounded-xl border border-[#E8DEC8] bg-white px-3 py-1.5 text-xs font-bold"
                    >
                      {DAYS_OF_WEEK.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Meal"
                      value={editMeal}
                      onChange={(e) => setEditMeal(e.target.value as MealType)}
                      className="rounded-xl border border-[#E8DEC8] bg-white px-3 py-1.5 text-xs font-bold"
                    >
                      {MEAL_TYPES.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!newDishName.trim()) return;
                    const dish: MenuDish = { id: `d-${Date.now()}`, name: newDishName.trim() };
                    const next: WeeklyMenu = {
                      ...menuDraft,
                      [editDay]: {
                        ...menuDraft[editDay],
                        [editMeal]: [...menuDraft[editDay][editMeal], dish],
                      },
                    };
                    setNewDishName('');
                    await saveMenu(next, `Added ${dish.name} to ${editDay} ${editMeal}`);
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    required
                    placeholder="Add new dish name..."
                    value={newDishName}
                    onChange={(e) => setNewDishName(e.target.value)}
                    className="flex-1 rounded-xl border border-[#E8DEC8] bg-white px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded-xl bg-[#240436] px-4 py-2 text-xs font-extrabold text-[#FBBF24]"
                  >
                    <Plus className="h-4 w-4" />
                    Add Dish
                  </button>
                </form>

                <div className="space-y-2">
                  {menuDraft[editDay][editMeal].map((dish, idx) => (
                    <div
                      key={dish.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E8DEC8] bg-white px-3 py-2"
                    >
                      <input
                        type="text"
                        aria-label={`Edit ${dish.name}`}
                        value={dish.name}
                        onChange={(e) => updateDishName(dish.id, e.target.value)}
                        onBlur={() => saveMenu(menuDraft)}
                        className="flex-1 bg-transparent text-xs font-bold text-[#240436] focus:outline-none"
                      />
                      <div className="flex items-center gap-1">
                        {idx < 2 && (
                          <span className="rounded-full bg-[#FBBF24] px-2 py-0.5 text-[9px] font-extrabold text-[#160222]">
                            SPECIAL
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => moveDish(idx, -1)}
                          aria-label="Move up"
                          className="rounded p-1 text-slate-600 hover:bg-[#F4EFE6]"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveDish(idx, 1)}
                          aria-label="Move down"
                          className="rounded p-1 text-slate-600 hover:bg-[#F4EFE6]"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const next: WeeklyMenu = {
                              ...menuDraft,
                              [editDay]: {
                                ...menuDraft[editDay],
                                [editMeal]: menuDraft[editDay][editMeal].filter((d) => d.id !== dish.id),
                              },
                            };
                            await saveMenu(next, 'Dish removed.');
                          }}
                          aria-label={`Delete ${dish.name}`}
                          className="rounded p-1 text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Partners, Packages & Offices Editor */}
              <div className="glass-card space-y-4 rounded-3xl p-6">
                <div className="flex items-center justify-between">
                  <h3 className="font-serif-display text-lg font-extrabold text-[#240436]">
                    Directors, Saudi Partners, Package Pricing &amp; Offices Editor
                  </h3>
                  <button
                    type="button"
                    disabled={isCmsSaving}
                    onClick={handlePublishAllCms}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#240436] px-4 py-2 text-xs font-extrabold text-[#FBBF24] disabled:opacity-60"
                  >
                    {isCmsSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                    Save &amp; Publish Changes
                  </button>
                </div>

                {/* Directors Editor */}
                <div className="grid gap-4 sm:grid-cols-2">
                  {cmsDraft.team.slice(0, 2).map((dir, idx) => (
                    <div key={dir.id} className="space-y-2 rounded-2xl border border-[#E8DEC8] bg-white p-4">
                      <p className="text-[11px] font-extrabold text-[#3B0A54]">Director #{idx + 1}</p>
                      <input
                        type="text"
                        value={dir.name}
                        onChange={(e) => {
                          const next = [...cmsDraft.team];
                          next[idx] = { ...dir, name: e.target.value };
                          setCmsDraft({ ...cmsDraft, team: next });
                        }}
                        className="w-full rounded-lg border border-[#E8DEC8] px-2.5 py-1.5 text-xs font-bold"
                      />
                      <input
                        type="text"
                        value={dir.role}
                        onChange={(e) => {
                          const next = [...cmsDraft.team];
                          next[idx] = { ...dir, role: e.target.value };
                          setCmsDraft({ ...cmsDraft, team: next });
                        }}
                        className="w-full rounded-lg border border-[#E8DEC8] px-2.5 py-1.5 text-xs"
                      />
                    </div>
                  ))}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#3B0A54]">
                      India Advance Package Price
                    </label>
                    <input
                      type="text"
                      value={cmsDraft.indiaPackagePrice}
                      onChange={(e) => setCmsDraft({ ...cmsDraft, indiaPackagePrice: e.target.value })}
                      className="w-full rounded-xl border border-[#E8DEC8] bg-white px-3 py-2 text-sm font-bold"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#3B0A54]">
                      Saudi On-Arrival Package Price
                    </label>
                    <input
                      type="text"
                      value={cmsDraft.saudiPackagePrice}
                      onChange={(e) => setCmsDraft({ ...cmsDraft, saudiPackagePrice: e.target.value })}
                      className="w-full rounded-xl border border-[#E8DEC8] bg-white px-3 py-2 text-sm font-bold"
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  {cmsDraft.partners.map((p, idx) => (
                    <div key={p.id} className="space-y-2 rounded-2xl border border-[#E8DEC8] bg-white p-4">
                      <p className="text-[11px] font-extrabold text-[#D97706]">Saudi Partner #{idx + 1}</p>
                      <input
                        type="text"
                        value={p.name}
                        onChange={(e) => {
                          const next = [...cmsDraft.partners];
                          next[idx] = { ...p, name: e.target.value };
                          setCmsDraft({ ...cmsDraft, partners: next });
                        }}
                        className="w-full rounded-lg border border-[#E8DEC8] px-2.5 py-1.5 text-xs font-bold"
                      />
                      <input
                        type="text"
                        value={p.role}
                        onChange={(e) => {
                          const next = [...cmsDraft.partners];
                          next[idx] = { ...p, role: e.target.value };
                          setCmsDraft({ ...cmsDraft, partners: next });
                        }}
                        className="w-full rounded-lg border border-[#E8DEC8] px-2.5 py-1.5 text-xs"
                      />
                      <input
                        type="text"
                        value={p.city}
                        onChange={(e) => {
                          const next = [...cmsDraft.partners];
                          next[idx] = { ...p, city: e.target.value };
                          setCmsDraft({ ...cmsDraft, partners: next });
                        }}
                        className="w-full rounded-lg border border-[#E8DEC8] px-2.5 py-1.5 text-xs"
                      />
                    </div>
                  ))}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  {cmsDraft.offices.map((o, idx) => (
                    <div key={o.id} className="space-y-2 rounded-2xl border border-[#E8DEC8] bg-white p-4">
                      <p className="text-[11px] font-extrabold text-[#3B0A54]">{o.label}</p>
                      <textarea
                        rows={2}
                        value={o.address}
                        onChange={(e) => {
                          const next = [...cmsDraft.offices];
                          next[idx] = { ...o, address: e.target.value };
                          setCmsDraft({ ...cmsDraft, offices: next });
                        }}
                        className="w-full rounded-lg border border-[#E8DEC8] px-2.5 py-1.5 text-xs"
                      />
                      <input
                        type="text"
                        value={o.phone}
                        onChange={(e) => {
                          const next = [...cmsDraft.offices];
                          next[idx] = { ...o, phone: e.target.value };
                          setCmsDraft({ ...cmsDraft, offices: next });
                        }}
                        className="w-full rounded-lg border border-[#E8DEC8] px-2.5 py-1.5 text-xs font-bold"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: EMERGENCY SHORTAGE & LOUD ALARM CONTROL */}
          {activeTab === 'emergency' && (
            <div className="space-y-6">
              <div className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-3xl p-5">
                <div>
                  <h2 className="font-serif-display text-xl font-extrabold text-[#240436]">
                    30-Building Emergency Command Board
                  </h2>
                  <p className="text-xs text-[#531274]">
                    2-minute auto-escalation timer • Silent-mode Web Audio siren + vibration • Admin override
                  </p>
                </div>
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
                  className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold ${
                    sirenTesting ? 'bg-red-600 text-white animate-pulse' : 'bg-[#240436] text-[#FBBF24]'
                  }`}
                >
                  {sirenTesting ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                  {sirenTesting ? 'Stop Test Siren' : 'Enable Audio / Test Siren'}
                </button>
              </div>

              {/* Admin Quick Trigger */}
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await dispatchAction({
                    type: 'TRIGGER_ALERT',
                    alert: {
                      id: `ALT-${Date.now().toString().slice(-5)}`,
                      buildingNo: alertBuilding,
                      mealType: getCurrentMealType(),
                      itemName: alertItem,
                      shortageQty: alertQty,
                      unit: alertUnit,
                      remainingQty: alertQty,
                      urgency: alertUrgency,
                      status: 'Unclaimed',
                      triggeredBy: `Admin Dispatch (Bldg #${alertBuilding})`,
                      triggeredAt: new Date().toISOString(),
                    },
                  });
                  showToast(`Emergency Alarm broadcasted for Building #${alertBuilding}`);
                }}
                className="glass-card grid gap-3 rounded-3xl border-2 border-red-200 p-5 sm:grid-cols-6"
              >
                <select
                  aria-label="Building"
                  value={alertBuilding}
                  onChange={(e) => setAlertBuilding(Number(e.target.value))}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
                >
                  {state.buildings.map((b) => (
                    <option key={b.buildingNo} value={b.buildingNo}>
                      Bldg #{String(b.buildingNo).padStart(2, '0')}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={alertItem}
                  onChange={(e) => setAlertItem(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold sm:col-span-2"
                />
                <input
                  type="number"
                  min={1}
                  value={alertQty}
                  onChange={(e) => setAlertQty(Number(e.target.value))}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
                />
                <select
                  aria-label="Urgency"
                  value={alertUrgency}
                  onChange={(e) => setAlertUrgency(e.target.value as AlertUrgency)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
                >
                  <option value="Critical">Critical</option>
                  <option value="High">High</option>
                </select>
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1 rounded-xl bg-red-600 px-3 py-2 text-xs font-extrabold text-white hover:bg-red-700"
                >
                  <Flame className="h-4 w-4" />
                  Send Alarm
                </button>
                <div className="flex flex-wrap gap-1.5 sm:col-span-6">
                  {QUICK_SHORTAGE_ITEMS.map((q) => (
                    <button
                      key={q.name}
                      type="button"
                      onClick={() => {
                        setAlertItem(q.name);
                        setAlertQty(q.defaultQty);
                        setAlertUnit(q.unit);
                      }}
                      className="rounded-full bg-[#F4EFE6] px-3 py-1 text-[11px] font-bold text-[#240436] hover:bg-[#FBBF24]"
                    >
                      + {q.defaultQty} {q.name}
                    </button>
                  ))}
                </div>
              </form>

              {/* Live Request Counters & Status Filters */}
              {(() => {
                const totalCount = state.alerts.length;
                const unclaimedCount = state.alerts.filter((a) => a.status === 'Unclaimed').length;
                const claimedCount = state.alerts.filter(
                  (a) => a.status === 'Claimed' || a.status === 'Assigned' || a.status === 'In Transit'
                ).length;
                const deliveredCount = state.alerts.filter((a) => a.status === 'Delivered').length;

                const sortedAlerts = [...state.alerts]
                  .sort((a, b) => new Date(b.triggeredAt).getTime() - new Date(a.triggeredAt).getTime())
                  .filter((a) => {
                    if (alertStatusFilter === 'UNCLAIMED') return a.status === 'Unclaimed';
                    if (alertStatusFilter === 'CLAIMED')
                      return a.status === 'Claimed' || a.status === 'Assigned' || a.status === 'In Transit';
                    if (alertStatusFilter === 'DELIVERED') return a.status === 'Delivered';
                    return true;
                  });

                return (
                  <>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <button
                        type="button"
                        onClick={() => setAlertStatusFilter('ALL')}
                        className={`glass-card rounded-2xl p-3.5 text-left transition ${
                          alertStatusFilter === 'ALL' ? 'ring-2 ring-[#240436]' : ''
                        }`}
                      >
                        <p className="text-[11px] font-bold text-[#531274]">Total Requests Today</p>
                        <p className="font-serif-display text-2xl font-extrabold text-[#240436]">
                          {totalCount}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => setAlertStatusFilter('UNCLAIMED')}
                        className={`rounded-2xl border border-red-300 bg-red-50 p-3.5 text-left transition ${
                          alertStatusFilter === 'UNCLAIMED' ? 'ring-2 ring-red-600' : ''
                        }`}
                      >
                        <p className="text-[11px] font-bold text-red-700">Unclaimed / Ringing</p>
                        <p className="font-serif-display text-2xl font-extrabold text-red-700">
                          {unclaimedCount}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => setAlertStatusFilter('CLAIMED')}
                        className={`rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-left transition ${
                          alertStatusFilter === 'CLAIMED' ? 'ring-2 ring-[#F39C12]' : ''
                        }`}
                      >
                        <p className="text-[11px] font-bold text-amber-900">Claimed / On The Way</p>
                        <p className="font-serif-display text-2xl font-extrabold text-amber-900">
                          {claimedCount}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => setAlertStatusFilter('DELIVERED')}
                        className={`rounded-2xl border border-emerald-300 bg-emerald-50 p-3.5 text-left transition ${
                          alertStatusFilter === 'DELIVERED' ? 'ring-2 ring-emerald-600' : ''
                        }`}
                      >
                        <p className="text-[11px] font-bold text-emerald-800">Delivered / Resolved</p>
                        <p className="font-serif-display text-2xl font-extrabold text-emerald-800">
                          {deliveredCount}
                        </p>
                      </button>
                    </div>

                    {/* Alerts List with Supplier Details, Live Countdown & Admin Override */}
                    <div className="space-y-3">
                      {sortedAlerts.map((alert) => (
                        <div
                          key={alert.id}
                          className={`glass-card rounded-2xl border-l-4 p-4 ${
                            alert.status === 'Unclaimed'
                              ? 'border-l-red-600 bg-red-50/40'
                              : alert.status === 'Delivered'
                              ? 'border-l-emerald-600'
                              : 'border-l-[#F39C12]'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-lg bg-[#240436] px-2.5 py-1 text-xs font-extrabold text-[#FBBF24]">
                                Building #{String(alert.buildingNo).padStart(2, '0')}
                              </span>
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#F4EFE6] px-2 py-0.5 text-[10px] font-extrabold text-[#240436]">
                                <Lock className="h-2.5 w-2.5" />
                                LOCKED
                              </span>
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                                  alert.status === 'Unclaimed'
                                    ? 'bg-red-600 text-white'
                                    : alert.status === 'Delivered'
                                    ? 'bg-emerald-100 text-emerald-900'
                                    : 'bg-amber-200 text-amber-950'
                                }`}
                              >
                                {alert.status === 'Claimed' && alert.claimedByBuilding
                                  ? `CLAIMED BY BLDG #${alert.claimedByBuilding}`
                                  : alert.status.toUpperCase()}
                              </span>
                            </div>
                            <DeliveryCountdownTimer
                              claimedAt={alert.claimedAt}
                              etaMinutes={alert.etaMinutes}
                              triggeredAt={alert.triggeredAt}
                              deliveredAt={alert.deliveredAt}
                              status={alert.status}
                            />
                          </div>

                          <p className="mt-2 rounded-xl bg-[#240436] px-3 py-2 text-sm font-extrabold text-[#FBBF24]">
                            NEEDED: {alert.itemName} • Building {alert.buildingNo} (
                            {alert.dayOfWeek || 'Today'} {alert.mealType})
                          </p>

                          {/* Supplier Details ("KAUN DE RAHA HAI") + 1-Tap Call */}
                          {alert.claimedByStaff && (
                            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-950">
                              <span>
                                Supplied by: <strong>{alert.claimedByStaff}</strong> (
                                {alert.claimedByRole ? `${alert.claimedByRole} • ` : ''}Building #
                                {alert.claimedByBuilding}
                                {alert.claimedByPhone ? ` • ${alert.claimedByPhone}` : ''}) • ETA{' '}
                                {alert.etaMinutes} mins
                              </span>
                              {alert.claimedByPhone && (
                                <a
                                  href={`tel:${alert.claimedByPhone}`}
                                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-extrabold text-white"
                                >
                                  <Phone className="h-3 w-3" />
                                  Call Supplier
                                </a>
                              )}
                            </div>
                          )}

                          {alert.assignedStaffName && (
                            <p className="mt-1.5 text-xs font-bold text-[#3B0A54]">
                              Admin Appointed: {alert.assignedStaffName}
                            </p>
                          )}

                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#E8DEC8] pt-3">
                      <select
                        aria-label="Admin Override Appoint or Reassign Staff"
                        value={alert.assignedStaffId || ''}
                        onChange={(e) => {
                          const st = state.staff.find((s) => s.id === e.target.value);
                          if (st) {
                            dispatchAction({
                              type: 'ASSIGN_ALERT',
                              alertId: alert.id,
                              staffId: st.id,
                              staffName: st.name,
                            });
                            showToast(`Appointed ${st.name} to Building #${alert.buildingNo}`);
                          }
                        }}
                        className="rounded-xl border border-[#E8DEC8] bg-white px-3 py-1.5 text-xs font-bold"
                      >
                        <option value="">Manual Appoint (Sorted Nearest Active First)...</option>
                        {(() => {
                          const reqBldg = state.buildings.find((b) => b.buildingNo === alert.buildingNo);
                          return [...state.staff]
                            .map((s) => ({
                              ...s,
                              dist: reqBldg
                                ? haversineMeters(s.lat, s.lng, reqBldg.lat, reqBldg.lng)
                                : 0,
                            }))
                            .sort((a, b) => {
                              if (a.active !== b.active) return a.active ? -1 : 1;
                              return a.dist - b.dist;
                            })
                            .map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name} ({s.dist}m away • {s.active ? 'Active' : 'Inactive'})
                              </option>
                            ));
                        })()}
                      </select>

                      <div className="ml-auto flex gap-1.5">
                        {alert.status !== 'In Transit' && alert.status !== 'Delivered' && (
                          <button
                            type="button"
                            onClick={() =>
                              dispatchAction({
                                type: 'UPDATE_ALERT_STATUS',
                                alertId: alert.id,
                                status: 'In Transit',
                              })
                            }
                            className="rounded-xl bg-[#FBBF24] px-3 py-1.5 text-xs font-extrabold text-[#160222]"
                          >
                            Mark In Transit
                          </button>
                        )}
                        {alert.status !== 'Delivered' && (
                          <button
                            type="button"
                            onClick={() => {
                              emergencySiren.stop();
                              dispatchAction({
                                type: 'UPDATE_ALERT_STATUS',
                                alertId: alert.id,
                                status: 'Delivered',
                              });
                            }}
                            className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-extrabold text-white"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Mark Resolved
                          </button>
                        )}
                      </div>
                    </div>
                    </div>
                  ))}
                </div>
              </>
                );
              })()}
            </div>
          )}

          {/* TAB 3: 30-BUILDING FOOD INVENTORY & WASTAGE LEDGER */}
          {activeTab === 'inventory' && (
            <div className="space-y-6">
              <div className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-3xl p-5">
                <div>
                  <h2 className="font-serif-display text-xl font-extrabold text-[#240436]">
                    30-Building Food Inventory &amp; Wastage Ledger
                  </h2>
                  <p className="text-xs text-[#531274]">
                    Auto-syncs Emergency Transfers (+ / -) &amp; Supervisor Meal Closing Leftover entries
                  </p>
                </div>
                <div className="flex gap-1.5">
                  {(['Breakfast', 'Lunch', 'Dinner'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setLedgerMealFilter(m)}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-extrabold transition ${
                        ledgerMealFilter === m
                          ? 'bg-[#240436] text-[#FBBF24]'
                          : 'bg-white text-[#240436] border border-[#E8DEC8]'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const b = state.buildings.find((x) => x.buildingNo === invBuilding);
                  await dispatchAction({
                    type: 'UPSERT_INVENTORY',
                    record: {
                      buildingNo: invBuilding,
                      mealType: invMeal,
                      date: new Date().toISOString().slice(0, 10),
                      activeHajjis: b?.activeHajjis || 160,
                      dispatchedQty: invDispatched,
                      emergencyInQty: 0,
                      emergencyOutQty: 0,
                      leftoverWastageQty: invWastage,
                      unit: 'kg',
                    },
                  });
                  showToast(`Saved inventory log for Building #${invBuilding}`);
                }}
                className="glass-card grid gap-3 rounded-3xl p-5 sm:grid-cols-5"
              >
                <select
                  aria-label="Building"
                  value={invBuilding}
                  onChange={(e) => setInvBuilding(Number(e.target.value))}
                  className="rounded-xl border border-[#E8DEC8] bg-white px-3 py-2 text-xs font-bold"
                >
                  {state.buildings.map((b) => (
                    <option key={b.buildingNo} value={b.buildingNo}>
                      Bldg #{String(b.buildingNo).padStart(2, '0')}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Meal"
                  value={invMeal}
                  onChange={(e) => setInvMeal(e.target.value as MealType)}
                  className="rounded-xl border border-[#E8DEC8] bg-white px-3 py-2 text-xs font-bold"
                >
                  {MEAL_TYPES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  placeholder="Dispatched (kg)"
                  value={invDispatched}
                  onChange={(e) => setInvDispatched(Number(e.target.value))}
                  className="rounded-xl border border-[#E8DEC8] bg-white px-3 py-2 text-xs font-bold"
                />
                <input
                  type="number"
                  placeholder="Wastage (kg)"
                  value={invWastage}
                  onChange={(e) => setInvWastage(Number(e.target.value))}
                  className="rounded-xl border border-[#E8DEC8] bg-white px-3 py-2 text-xs font-bold"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-[#240436] px-4 py-2 text-xs font-extrabold text-[#FBBF24]"
                >
                  Save Stock Entry
                </button>
              </form>

              <div tabIndex={0} role="region" aria-label="30-Building Stock Ledger" className="table-wrapper glass-card rounded-3xl p-2">
                <table className="text-left text-xs">
                  <thead className="bg-[#240436] text-[#FBBF24]">
                    <tr>
                      <th className="px-3 py-3">Building</th>
                      <th className="px-3 py-3">Hajjis</th>
                      <th className="px-3 py-3">Dispatched</th>
                      <th className="px-3 py-3">Emg. In (+)</th>
                      <th className="px-3 py-3">Emg. Out (-)</th>
                      <th className="px-3 py-3">Leftover / Wastage</th>
                      <th className="px-3 py-3">Net Consumed</th>
                      <th className="px-3 py-3">Wastage %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8DEC8] bg-white">
                    {state.buildings.map((b) => {
                      const rec = state.inventory.find(
                        (r) => r.buildingNo === b.buildingNo && r.mealType === ledgerMealFilter
                      );
                      const dispatched = rec?.dispatchedQty ?? Math.round(b.activeHajjis * 0.35);
                      const emgIn = rec?.emergencyInQty ?? 0;
                      const emgOut = rec?.emergencyOutQty ?? 0;
                      const leftover = rec?.leftoverWastageQty ?? ((b.buildingNo % 5) + 1);
                      const netConsumed = Math.max(0, dispatched + emgIn - emgOut - leftover);
                      const wastePct = dispatched > 0 ? (leftover / dispatched) * 100 : 0;
                      const badgeCls =
                        wastePct < 5
                          ? 'bg-emerald-100 text-emerald-900'
                          : wastePct <= 12
                          ? 'bg-amber-100 text-amber-950'
                          : 'bg-rose-100 text-rose-900';

                      return (
                        <tr key={b.buildingNo} className="hover:bg-[#FAF8F5]">
                          <th className="px-3 py-2.5 font-extrabold text-[#240436]">
                            Bldg #{String(b.buildingNo).padStart(2, '0')}
                          </th>
                          <td className="px-3 py-2.5">{b.activeHajjis}</td>
                          <td className="px-3 py-2.5 font-bold">{dispatched} kg</td>
                          <td className="px-3 py-2.5 font-bold text-emerald-700">+{emgIn}</td>
                          <td className="px-3 py-2.5 font-bold text-amber-700">-{emgOut}</td>
                          <td className="px-3 py-2.5 font-bold text-rose-700">{leftover} kg</td>
                          <td className="px-3 py-2.5 font-extrabold text-[#240436]">{netConsumed} kg</td>
                          <td className="px-3 py-2.5">
                            <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${badgeCls}`}>
                              {wastePct.toFixed(1)}%
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 4: HAJJI HEADCOUNT, CONSUMPTION ANALYTICS & 5-DAY HAJJ PAUSE */}
          {activeTab === 'headcount' && (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-4">
                <div className="glass-card rounded-2xl p-4">
                  <Users className="mb-1 h-5 w-5 text-[#3B0A54]" />
                  <p className="text-[11px] font-bold text-[#531274]">Active Hajjis (30 Bldgs)</p>
                  <p className="font-serif-display text-2xl font-extrabold text-[#240436]">
                    {indentMetrics.totalHajjis.toLocaleString()}
                  </p>
                </div>
                <div className="glass-card rounded-2xl p-4">
                  <Calculator className="mb-1 h-5 w-5 text-[#D97706]" />
                  <p className="text-[11px] font-bold text-[#531274]">Per-Person Consumption Avg</p>
                  <p className="font-serif-display text-lg font-extrabold text-[#240436]">
                    3.2 Rotis/Hajji • {((indentMetrics.perHeadGrams / 1000) * 100).toFixed(1)} kg/100
                  </p>
                </div>
                <div className="glass-card rounded-2xl border-2 border-[#F39C12] p-4">
                  <PackageCheck className="mb-1 h-5 w-5 text-emerald-600" />
                  <p className="text-[11px] font-bold text-[#531274]">Wastage Rate</p>
                  <p className="font-serif-display text-2xl font-extrabold text-emerald-700">
                    {indentMetrics.wastagePct}%
                  </p>
                </div>
                <div className="glass-card flex flex-col justify-between rounded-2xl p-4">
                  <p className="text-[11px] font-bold text-[#531274]">5-Day Mina/Arafat Switch</p>
                  <button
                    type="button"
                    onClick={() =>
                      dispatchAction({ type: 'TOGGLE_MINA_PAUSE', active: !state.minaPauseActive })
                    }
                    className={`mt-2 inline-flex items-center justify-center gap-1 rounded-xl px-3 py-2 text-xs font-extrabold ${
                      state.minaPauseActive
                        ? 'bg-[#FBBF24] text-[#160222]'
                        : 'bg-[#240436] text-white'
                    }`}
                  >
                    {state.minaPauseActive ? <PlayCircle className="h-4 w-4" /> : <PauseCircle className="h-4 w-4" />}
                    {state.minaPauseActive ? '5-Day Mode: ON (Paused)' : 'Enable 5-Day Pause'}
                  </button>
                </div>
              </div>

              {/* Tomorrow's Smart Kitchen Auto-Indent Card (Breakfast, Lunch, Dinner) */}
              <div className="glass-card rounded-3xl border-2 border-[#F39C12] p-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-serif-display text-xl font-extrabold text-[#240436]">
                      Tomorrow&apos;s Smart Kitchen Auto-Indent (All 30 Buildings)
                    </h3>
                    <p className="text-xs text-[#531274]">
                      Recommended cooking quantities for tomorrow&apos;s Breakfast, Lunch &amp; Dinner (+3% buffer)
                    </p>
                  </div>
                  {state.minaPauseActive && (
                    <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-extrabold text-amber-950">
                      PAUSED FOR 5-DAY HAJJ
                    </span>
                  )}
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="rounded-2xl bg-[#F4EFE6] p-4">
                    <p className="text-xs font-extrabold uppercase text-[#531274]">Breakfast</p>
                    <p className="mt-1 font-serif-display text-2xl font-extrabold text-[#240436]">
                      {state.minaPauseActive
                        ? '0'
                        : `${Math.round(indentMetrics.totalHajjis * 2.5).toLocaleString()} Rotis`}
                    </p>
                    <p className="text-xs font-bold text-[#D97706]">
                      {state.minaPauseActive
                        ? 'Paused'
                        : `${Math.round(indentMetrics.totalHajjis * 0.18).toLocaleString()} kg Nihari / Paya / Tea`}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-[#F4EFE6] p-4">
                    <p className="text-xs font-extrabold uppercase text-[#531274]">Lunch</p>
                    <p className="mt-1 font-serif-display text-2xl font-extrabold text-[#240436]">
                      {state.minaPauseActive
                        ? '0 kg'
                        : `${indentMetrics.recommendedTomorrowKg.toLocaleString()} kg`}
                    </p>
                    <p className="text-xs font-bold text-[#D97706]">
                      Rice, Gravy &amp; {Math.round(indentMetrics.totalHajjis * 3.2).toLocaleString()} Rotis
                    </p>
                  </div>
                  <div className="rounded-2xl bg-[#F4EFE6] p-4">
                    <p className="text-xs font-extrabold uppercase text-[#531274]">Dinner</p>
                    <p className="mt-1 font-serif-display text-2xl font-extrabold text-[#240436]">
                      {state.minaPauseActive
                        ? '0 kg'
                        : `${Math.round(indentMetrics.recommendedTomorrowKg * 0.95).toLocaleString()} kg`}
                    </p>
                    <p className="text-xs font-bold text-[#D97706]">
                      Dal, Sabzi, Chicken &amp; {Math.round(indentMetrics.totalHajjis * 3.0).toLocaleString()} Rotis
                    </p>
                  </div>
                </div>
              </div>

              <div className="glass-card space-y-4 rounded-3xl p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-serif-display text-lg font-extrabold text-[#240436]">
                    Cover ID, Package &amp; Thermos Tiffin Tracker
                  </h3>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="search"
                      placeholder="Search Cover ID..."
                      value={coverSearch}
                      onChange={(e) => setCoverSearch(e.target.value)}
                      className="rounded-xl border border-[#E8DEC8] bg-white py-1.5 pl-9 pr-3 text-xs font-bold"
                    />
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#240436] text-[#FBBF24]">
                      <tr>
                        <th className="px-3 py-2.5">Cover ID</th>
                        <th className="px-3 py-2.5">Head Pilgrim</th>
                        <th className="px-3 py-2.5">Bldg</th>
                        <th className="px-3 py-2.5">Package</th>
                        <th className="px-3 py-2.5">Payment</th>
                        <th className="px-3 py-2.5">Thermos Tiffin</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E8DEC8] bg-white">
                      {filteredCovers.map((c) => (
                        <tr key={c.coverId}>
                          <th className="px-3 py-2.5 font-extrabold text-[#240436]">{c.coverId}</th>
                          <td className="px-3 py-2.5">{c.headName} ({c.groupSize})</td>
                          <td className="px-3 py-2.5">#{c.buildingNo}</td>
                          <td className="px-3 py-2.5">{c.packageType}</td>
                          <td className="px-3 py-2.5">
                            <button
                              type="button"
                              onClick={() =>
                                dispatchAction({
                                  type: 'UPDATE_COVER_PACKAGE',
                                  coverId: c.coverId,
                                  paymentStatus: c.paymentStatus === 'Paid' ? '50% Advance' : 'Paid',
                                })
                              }
                              className="rounded-full bg-[#F4EFE6] px-2.5 py-0.5 font-bold"
                            >
                              {c.paymentStatus}
                            </button>
                          </td>
                          <td className="px-3 py-2.5">
                            <button
                              type="button"
                              onClick={() =>
                                dispatchAction({
                                  type: 'UPDATE_COVER_PACKAGE',
                                  coverId: c.coverId,
                                  tiffinStatus: c.tiffinStatus === 'Issued' ? 'Pending' : 'Issued',
                                })
                              }
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-bold ${
                                c.tiffinStatus === 'Issued'
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-rose-100 text-rose-800'
                              }`}
                            >
                              <Package className="h-3 w-3" />
                              {c.tiffinStatus}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: STAFF LIVE GPS TRACKING MAP */}
          {activeTab === 'gps' && (
            <div className="grid gap-5 lg:grid-cols-12">
              <div className="glass-card rounded-3xl p-5 lg:col-span-8">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-serif-display text-lg font-extrabold text-[#240436]">
                      Azizia Live Staff &amp; Van GPS Map
                    </h2>
                    <p className="text-[11px] text-[#531274]">
                      Synced with /staff watchPosition &amp; Desktop GPS Simulator
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      aria-label="Target Building"
                      value={targetGpsBuilding}
                      onChange={(e) => setTargetGpsBuilding(Number(e.target.value))}
                      className="rounded-xl border border-[#E8DEC8] bg-white px-2.5 py-1.5 text-xs font-bold"
                    >
                      {state.buildings.map((b) => (
                        <option key={b.buildingNo} value={b.buildingNo}>
                          Target: Bldg #{b.buildingNo}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        const targetBldg = state.buildings.find((b) => b.buildingNo === targetGpsBuilding);
                        const pool = state.staff.filter((s) => s.status === 'Available');
                        const candidates = pool.length > 0 ? pool : state.staff;
                        let nearest = candidates[0];
                        let bestDist = Infinity;
                        if (targetBldg) {
                          for (const c of candidates) {
                            const d = Math.hypot(c.mapX - targetBldg.latOffset, c.mapY - targetBldg.lngOffset);
                            if (d < bestDist) {
                              bestDist = d;
                              nearest = c;
                            }
                          }
                        }
                        if (nearest) {
                          dispatchAction({
                            type: 'ASSIGN_STAFF_GPS',
                            staffId: nearest.id,
                            buildingNo: targetGpsBuilding,
                            status: 'Delivering Shortage',
                          });
                          const openAlert = state.alerts.find(
                            (a) => a.buildingNo === targetGpsBuilding && a.status !== 'Delivered'
                          );
                          if (openAlert) {
                            dispatchAction({
                              type: 'ASSIGN_ALERT',
                              alertId: openAlert.id,
                              staffId: nearest.id,
                              staffName: nearest.name,
                            });
                          }
                          showToast(`Assigned nearest staff (${nearest.name}) to Building #${targetGpsBuilding}`);
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#F39C12] px-3 py-1.5 text-xs font-extrabold text-[#160222]"
                    >
                      <Navigation className="h-3.5 w-3.5" />
                      1-Click Assign Nearest Staff
                    </button>
                  </div>
                </div>
                <div className="relative h-[380px] w-full overflow-hidden rounded-2xl border border-[#E8DEC8] bg-[#FAF8F5]">
                  {state.buildings.map((b) => (
                    <button
                      key={b.buildingNo}
                      type="button"
                      onClick={() => setTargetGpsBuilding(b.buildingNo)}
                      style={{ left: `${b.latOffset}%`, top: `${b.lngOffset}%` }}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 rounded px-1.5 py-0.5 text-[10px] font-extrabold ${
                        targetGpsBuilding === b.buildingNo
                          ? 'z-20 bg-red-600 text-white'
                          : 'bg-[#3B0A54]/80 text-white'
                      }`}
                    >
                      B{b.buildingNo}
                    </button>
                  ))}
                  {state.staff.map((s) => (
                    <div
                      key={s.id}
                      style={{ left: `${s.mapX}%`, top: `${s.mapY}%` }}
                      className={`absolute z-30 inline-flex -translate-x-1/2 -translate-y-1/2 items-center gap-1 rounded-full border-2 border-white px-2 py-0.5 text-[10px] font-extrabold shadow ${
                        s.status === 'Delivering Shortage'
                          ? 'bg-[#F39C12] text-[#160222]'
                          : 'bg-emerald-600 text-white'
                      }`}
                    >
                      <Radio className="h-2.5 w-2.5" />
                      {s.id}
                    </div>
                  ))}
                </div>
              </div>

              <div className="glass-card space-y-2.5 rounded-3xl p-4 lg:col-span-4">
                <h3 className="font-serif-display text-base font-extrabold text-[#240436]">
                  Live Field Staff &amp; Distance
                </h3>
                {state.staff.map((s) => {
                  const targetBldg = state.buildings.find((b) => b.buildingNo === targetGpsBuilding);
                  const distMeters = targetBldg
                    ? Math.round(Math.hypot(s.mapX - targetBldg.latOffset, s.mapY - targetBldg.lngOffset) * 28)
                    : 0;
                  return (
                    <div key={s.id} className="rounded-xl border border-[#E8DEC8] bg-white p-3 text-xs">
                      <div className="flex items-center justify-between gap-1">
                        <p className="font-extrabold text-[#240436]">{s.name}</p>
                        <span className="text-[10px] font-bold text-[#D97706]">{distMeters}m away</span>
                      </div>
                      <p className="text-[11px] text-[#531274]">
                        {s.status} {s.assignedBuilding ? `• At Bldg #${s.assignedBuilding}` : ''}
                      </p>
                      <p className="mt-1 flex items-center gap-2 text-[10px] text-slate-500">
                        <BatteryCharging className="h-3 w-3 text-emerald-600" /> {s.batteryPct}% • {s.lastSeen}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* STAFF & ROLES MANAGEMENT TAB */}
          {activeTab === 'staff' && (
            <div className="space-y-6">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!stName.trim() || !stPhone.trim() || stPin.trim().length !== 4) return;
                  const bldgObj = state.buildings.find((b) => b.buildingNo === stBuilding);
                  const member: StaffMember = {
                    id: staffEditId || `STF-${Date.now().toString().slice(-4)}`,
                    name: stName.trim(),
                    phone: stPhone.trim(),
                    role: stRole,
                    pin: stPin.trim(),
                    active: true,
                    assignment: stAssignment,
                    assignedBuilding: stAssignment === 'Building' ? stBuilding : undefined,
                    status: stAssignment === 'Building' ? 'At Building' : 'Available',
                    lat: stAssignment === 'Building' && bldgObj ? bldgObj.lat : 21.4045,
                    lng: stAssignment === 'Building' && bldgObj ? bldgObj.lng : 39.8770,
                    mapX: stAssignment === 'Building' && bldgObj ? bldgObj.latOffset : 50,
                    mapY: stAssignment === 'Building' && bldgObj ? bldgObj.lngOffset : 50,
                    batteryPct: 95,
                    lastSeen: 'Just now',
                  };
                  await dispatchAction({ type: 'UPSERT_STAFF', member });
                  showToast(staffEditId ? `Updated ${member.name}` : `Added ${member.name} (PIN: ${member.pin})`);
                  setStaffEditId(null);
                  setStName('');
                  setStPhone('');
                  setStPin('1234');
                }}
                className="glass-card space-y-4 rounded-3xl p-6"
              >
                <div className="flex items-center justify-between">
                  <h2 className="font-serif-display text-xl font-extrabold text-[#240436]">
                    {staffEditId ? 'Edit Staff Member' : 'Add Staff Member & Role'}
                  </h2>
                  {staffEditId && (
                    <button
                      type="button"
                      onClick={() => {
                        setStaffEditId(null);
                        setStName('');
                        setStPhone('');
                      }}
                      className="text-xs font-bold text-rose-600"
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#3B0A54]">Full Name *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Bilal Qureshi"
                      value={stName}
                      onChange={(e) => setStName(e.target.value)}
                      className="w-full rounded-xl border border-[#E8DEC8] bg-white px-3 py-2 text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#3B0A54]">Mobile Number *</label>
                    <input
                      type="tel"
                      required
                      placeholder="0582995202"
                      value={stPhone}
                      onChange={(e) => setStPhone(e.target.value)}
                      className="w-full rounded-xl border border-[#E8DEC8] bg-white px-3 py-2 text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#3B0A54]">4-Digit Login PIN *</label>
                    <input
                      type="text"
                      required
                      maxLength={4}
                      pattern="\d{4}"
                      value={stPin}
                      onChange={(e) => setStPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      className="w-full rounded-xl border border-[#E8DEC8] bg-white px-3 py-2 text-xs font-extrabold tracking-widest"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#3B0A54]">Role</label>
                    <select
                      aria-label="Role"
                      value={stRole}
                      onChange={(e) => setStRole(e.target.value as StaffRole)}
                      className="w-full rounded-xl border border-[#E8DEC8] bg-white px-3 py-2 text-xs font-bold"
                    >
                      <option value="Building Supervisor">Building Supervisor</option>
                      <option value="Central Kitchen Head">Central Kitchen Head</option>
                      <option value="Delivery Rider">Delivery Rider</option>
                      <option value="Sub-Admin">Sub-Admin</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#3B0A54]">Assignment</label>
                    <select
                      aria-label="Assignment"
                      value={stAssignment}
                      onChange={(e) => setStAssignment(e.target.value as StaffMember['assignment'])}
                      className="w-full rounded-xl border border-[#E8DEC8] bg-white px-3 py-2 text-xs font-bold"
                    >
                      <option value="Building">Assigned Building (01–30)</option>
                      <option value="Central Kitchen">Central Kitchen</option>
                      <option value="Floating Rider">Floating Rider</option>
                    </select>
                  </div>
                  {stAssignment === 'Building' && (
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[#3B0A54]">Building #</label>
                      <select
                        aria-label="Building Number"
                        value={stBuilding}
                        onChange={(e) => setStBuilding(Number(e.target.value))}
                        className="w-full rounded-xl border border-[#E8DEC8] bg-white px-3 py-2 text-xs font-bold"
                      >
                        {state.buildings.map((b) => (
                          <option key={b.buildingNo} value={b.buildingNo}>
                            Building {String(b.buildingNo).padStart(2, '0')}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#240436] px-5 py-2.5 text-xs font-extrabold text-[#FBBF24]"
                >
                  <Plus className="h-4 w-4" />
                  {staffEditId ? 'Update Staff Member' : 'Add Staff Member'}
                </button>
              </form>

              <div className="glass-card space-y-3 rounded-3xl p-6">
                <h3 className="font-serif-display text-lg font-extrabold text-[#240436]">
                  Active &amp; Inactive Staff Directory ({state.staff.length})
                </h3>
                <div className="space-y-2.5">
                  {state.staff.map((s) => (
                    <div
                      key={s.id}
                      className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5 ${
                        s.active ? 'border-[#E8DEC8] bg-white' : 'bg-slate-100 opacity-60'
                      }`}
                    >
                      <div className="text-xs">
                        <p className="font-extrabold text-[#240436]">
                          {s.name} <span className="rounded bg-[#F4EFE6] px-2 py-0.5 text-[10px]">{s.role}</span>
                        </p>
                        <p className="mt-0.5 text-[#531274]">
                          📱 {s.phone} • PIN: <strong>{s.pin}</strong> •{' '}
                          {s.assignment === 'Building'
                            ? `Building #${String(s.assignedBuilding || 1).padStart(2, '0')}`
                            : s.assignment}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setStaffEditId(s.id);
                            setStName(s.name);
                            setStPhone(s.phone);
                            setStRole(s.role);
                            setStAssignment(s.assignment);
                            setStBuilding(s.assignedBuilding || 1);
                            setStPin(s.pin);
                          }}
                          className="rounded-lg bg-[#F4EFE6] px-2.5 py-1 text-xs font-bold text-[#240436]"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => dispatchAction({ type: 'TOGGLE_STAFF_ACTIVE', staffId: s.id })}
                          className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                            s.active ? 'bg-emerald-100 text-emerald-900' : 'bg-amber-200 text-amber-950'
                          }`}
                        >
                          {s.active ? 'Active' : 'Inactive'}
                        </button>
                        <button
                          type="button"
                          onClick={() => dispatchAction({ type: 'DELETE_STAFF', staffId: s.id })}
                          aria-label={`Delete ${s.name}`}
                          className="rounded-lg bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 6: HAJJI REVIEWS, SUPERVISOR QR GENERATOR & WHATSAPP REPORT */}
          {activeTab === 'reviews' && (
            <div className="space-y-6">
              {/* Printable Supervisor QR Code Cards */}
              <SupervisorQrCards />

              {/* 1-Click Daily WhatsApp Report */}
              <div className="glass-card space-y-3 rounded-3xl p-6 print:hidden">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-serif-display text-lg font-extrabold text-[#240436]">
                    1-Click Daily Admin WhatsApp Summary Report
                  </h3>
                  <button
                    type="button"
                    onClick={() => setReportText(generateWhatsAppDailyReport(state))}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#240436] px-4 py-2 text-xs font-extrabold text-[#FBBF24]"
                  >
                    <MessageCircle className="h-4 w-4" />
                    Generate Daily Report
                  </button>
                </div>
                {reportText && (
                  <>
                    <textarea
                      rows={10}
                      value={reportText}
                      onChange={(e) => setReportText(e.target.value)}
                      className="w-full rounded-2xl border border-[#E8DEC8] bg-white p-3 font-mono text-xs"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await navigator.clipboard.writeText(reportText);
                          setCopiedKey('wa');
                          setTimeout(() => setCopiedKey(null), 2000);
                        }}
                        className="rounded-xl bg-[#FBBF24] px-4 py-2 text-xs font-extrabold text-[#160222]"
                      >
                        {copiedKey === 'wa' ? 'Copied!' : 'Copy / Send to WhatsApp'}
                      </button>
                      <a
                        href={`https://wa.me/?text=${encodeURIComponent(reportText)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white"
                      >
                        Open WhatsApp
                      </a>
                    </div>
                  </>
                )}
              </div>

              {/* Auto-Split Reviews Dashboard + Filters + CSV Export */}
              <div className="glass-card space-y-4 rounded-3xl p-6 print:hidden">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-serif-display text-lg font-extrabold text-[#240436]">
                      Auto-Split Hajji Reviews Dashboard ({filteredReviews.length})
                    </h3>
                    <p className="text-xs text-[#531274]">
                      Filterable by Building (#01–#30), Cover ID, and Grade (A/B/C/D)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleExportReviewsCsv}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#240436] px-4 py-2 text-xs font-extrabold text-[#FBBF24]"
                  >
                    <Download className="h-4 w-4" />
                    Export CSV
                  </button>
                </div>

                <div className="grid gap-2 sm:grid-cols-3">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="search"
                      placeholder="Search Cover ID or Name..."
                      value={revCoverSearch}
                      onChange={(e) => setRevCoverSearch(e.target.value)}
                      className="w-full rounded-xl border border-[#E8DEC8] bg-white py-2 pl-9 pr-3 text-xs font-bold"
                    />
                  </div>
                  <select
                    aria-label="Filter by Building"
                    value={revBldgFilter}
                    onChange={(e) =>
                      setRevBldgFilter(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))
                    }
                    className="rounded-xl border border-[#E8DEC8] bg-white px-3 py-2 text-xs font-bold"
                  >
                    <option value="ALL">All 30 Buildings</option>
                    {state.buildings.map((b) => (
                      <option key={b.buildingNo} value={b.buildingNo}>
                        Building #{String(b.buildingNo).padStart(2, '0')}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Filter by Grade"
                    value={revGradeFilter}
                    onChange={(e) => setRevGradeFilter(e.target.value as ReviewGrade | 'ALL')}
                    className="rounded-xl border border-[#E8DEC8] bg-white px-3 py-2 text-xs font-bold"
                  >
                    <option value="ALL">All Grades (A / B / C / D)</option>
                    <option value="A">Grade A — Excellent</option>
                    <option value="B">Grade B — Good</option>
                    <option value="C">Grade C — Average</option>
                    <option value="D">Grade D — Can Do Better</option>
                  </select>
                </div>

                <div className="space-y-2.5">
                  {filteredReviews.map((rev) => (
                    <div
                      key={rev.id}
                      className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5 ${
                        rev.hidden ? 'bg-slate-100 opacity-60' : 'border-[#E8DEC8] bg-white'
                      }`}
                    >
                      <div className="max-w-xl text-xs">
                        <p className="font-extrabold text-[#240436]">
                          {rev.personName}{' '}
                          <span className="font-normal text-[#531274]">
                            (Person {rev.personIndex} of {rev.totalPersonsInCover})
                          </span>{' '}
                          • Bldg #{String(rev.buildingNo).padStart(2, '0')} • {rev.coverId} • Grade {rev.grade}
                        </p>
                        <p className="mt-0.5 text-slate-600">{rev.description}</p>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            dispatchAction({ type: 'MODERATE_REVIEW', reviewId: rev.id, pinned: !rev.pinned })
                          }
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold ${
                            rev.pinned ? 'bg-[#FBBF24] text-[#160222]' : 'bg-[#F4EFE6] text-[#240436]'
                          }`}
                        >
                          <Pin className="h-3 w-3" />
                          {rev.pinned ? 'Pinned' : 'Pin'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            dispatchAction({ type: 'MODERATE_REVIEW', reviewId: rev.id, hidden: !rev.hidden })
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-[#F4EFE6] px-2.5 py-1 text-xs font-bold text-[#240436]"
                        >
                          {rev.hidden ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                          {rev.hidden ? 'Unhide' : 'Hide'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
