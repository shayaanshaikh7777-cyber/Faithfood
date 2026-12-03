'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Calculator,
  CheckCircle2,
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
  PackageCheck,
  PauseCircle,
  Pin,
  PlayCircle,
  Plus,
  QrCode,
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
import { AdminLiveGpsMap } from '@/components/AdminLiveGpsMap';
import { SupervisorQrCards } from '@/components/SupervisorQrCards';
import { useFaithFood } from '@/context/FaithFoodContext';
import { useCmsConfig } from '@/hooks/useCmsConfig';
import { useSimpleAlarms } from '@/hooks/useSimpleAlarms';
import { simpleSiren } from '@/lib/simpleSiren';
import {
  DAYS_OF_WEEK,
  DEFAULT_PAX_RATIOS,
  getCurrentMealType,
  MEAL_TYPES,
  QUICK_SHORTAGE_ITEMS,
} from '@/lib/seedData';
import {
  computeBuildingLedger,
  LedgerTimeframe,
} from '@/lib/inventoryUtils';
import {
  computeTomorrowIndentRows,
  generateKitchenWhatsAppSlip,
  getEffectiveActiveHajjis,
  getEffectiveHajjMode,
  getTomorrowDayName,
  isBuildingAwayToday,
} from '@/lib/analyticsUtils';
import { generateWhatsAppDailyReport } from '@/lib/whatsappReport';
import {
  compileDailyExecutiveReport,
  formatExecutiveWhatsAppReport,
} from '@/lib/dailyReportUtils';
import { emergencySiren } from '@/lib/audioSiren';
import {
  computeDayWiseVarianceReport,
  exportVarianceReportXlsx,
  formatVarianceWhatsAppSummary,
  VarianceMealFilter,
  VarianceStatusFilter,
} from '@/lib/varianceReportUtils';
import {
  generateSampleCoverCsv,
  getCoverDateStatus,
  parseCoverIdFile,
} from '@/lib/coverImportUtils';
import {
  AlertUrgency,
  CmsConfig,
  CoverPackageRecord,
  DayOfWeek,
  EmergencyAlert,
  MealType,
  MenuDish,
  ReviewGrade,
  StaffMember,
  StaffRole,
  WeeklyMenu,
} from '@/types/faithfood';

type AdminTab = 'cms' | 'emergency' | 'inventory' | 'analytics' | 'gps' | 'staff' | 'reviews' | 'reports';

const ADMIN_PIN = process.env.NEXT_PUBLIC_ADMIN_PIN || '7860';
const SESSION_KEY = 'ffi_admin_authenticated_v1';
const TAB_STORAGE_KEY = 'ffi_admin_active_tab_v1';

const TAB_QUERY_MAP: Record<AdminTab, string> = {
  emergency: 'alarms',
  cms: 'cms',
  inventory: 'inventory',
  analytics: 'analytics',
  gps: 'gps',
  staff: 'staff',
  reviews: 'reviews',
  reports: 'reports',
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

export default function MasterAdminPage() {
  const { state, dispatchAction, isOnline, pendingOfflineCount } = useFaithFood();
  const { cms: liveCms, menu: liveMenu, isLoading: isCmsLoading, isSaving: isCmsSaving, saveCmsConfig } = useCmsConfig();
  const {
    alerts: simpleAlerts,
    connectionStatus,
    dbError: alarmDbError,
    sendAlert,
    markDelivered,
  } = useSimpleAlarms();

  // Auth State
  const [authenticated, setAuthenticated] = useState(false);
  const [authHydrated, setAuthHydrated] = useState(false);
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

  // Tab 3: Person-First Inventory & Shortage/Alarm Ledger State
  const [ledgerMealFilter, setLedgerMealFilter] = useState<'Breakfast' | 'Lunch' | 'Dinner'>('Lunch');
  const [ledgerTimeframe, setLedgerTimeframe] = useState<LedgerTimeframe>('MEAL');
  const [showShortageOnly, setShowShortageOnly] = useState(false);
  const [showKitchenDispatch, setShowKitchenDispatch] = useState(false);
  const [kitchenPaxAdjust, setKitchenPaxAdjust] = useState<Record<number, number>>({});
  const [alarmDrawerBuilding, setAlarmDrawerBuilding] = useState<number | null>(null);
  const [paxRatiosDraft, setPaxRatiosDraft] = useState(state.paxRatios ?? DEFAULT_PAX_RATIOS);

  // Tab 4: Analytics, Hajj Mode & Tomorrow's Auto-Indent
  const [coverSearch, setCoverSearch] = useState('');
  const [indentMeal, setIndentMeal] = useState<MealType>('Lunch');
  const [indentOverrides, setIndentOverrides] = useState<Record<number, number>>({});
  const [showStayBackGrid, setShowStayBackGrid] = useState(false);
  const [showBuildingAwayGrid, setShowBuildingAwayGrid] = useState(false);
  const [kitchenSlipPreview, setKitchenSlipPreview] = useState<string | null>(null);
  const [reportDate, setReportDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [varianceMealFilter, setVarianceMealFilter] = useState<VarianceMealFilter>('Full Day');
  const [varianceStatusFilter, setVarianceStatusFilter] = useState<VarianceStatusFilter>('ALL');

  // Cover ID Universal Importer & Manual Add State
  const [coverImportPreview, setCoverImportPreview] = useState<CoverPackageRecord[] | null>(null);
  const [coverImportWarnings, setCoverImportWarnings] = useState<string[]>([]);
  const [coverImporting, setCoverImporting] = useState(false);
  const [showAddCoverModal, setShowAddCoverModal] = useState(false);
  const [newCoverId, setNewCoverId] = useState('');
  const [newCoverName, setNewCoverName] = useState('');
  const [newCoverPax, setNewCoverPax] = useState(4);
  const [newCoverBldg, setNewCoverBldg] = useState(1);
  const [newCoverArr, setNewCoverArr] = useState(() => new Date().toISOString().slice(0, 10));
  const [newCoverDep, setNewCoverDep] = useState(() => new Date(Date.now() + 30 * 86400 * 1000).toISOString().slice(0, 10));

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
      setAuthHydrated(true);
      setActiveTabState(parseTabFromQueryOrStorage());
      const curMeal = getCurrentMealType();
      setLedgerMealFilter(curMeal === 'Evening Refreshment' ? 'Lunch' : curMeal);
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

  const unclaimedAlerts = simpleAlerts.filter((a) => a.status === 'OPEN');

  if (!authHydrated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#160222] text-[#FBBF24]">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#FBBF24] border-t-transparent" />
      </div>
    );
  }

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
      badge: simpleAlerts.filter((a) => a.status === 'OPEN').length,
    },
    { id: 'cms', label: 'Website & Menu CMS', icon: <Settings className="h-4 w-4" /> },
    { id: 'inventory', label: 'Inventory & Wastage', icon: <FileSpreadsheet className="h-4 w-4" /> },
    { id: 'analytics', label: 'Headcount & Analytics', icon: <Users className="h-4 w-4" /> },
    { id: 'gps', label: 'Live GPS Map', icon: <MapPin className="h-4 w-4" /> },
    { id: 'staff', label: 'Staff & Roles', icon: <UserCog className="h-4 w-4" /> },
    { id: 'reviews', label: 'Reviews, QR & WhatsApp', icon: <QrCode className="h-4 w-4" /> },
    { id: 'reports', label: 'Daily Report', icon: <FileSpreadsheet className="h-4 w-4" /> },
  ];

  return (
    <div className="min-h-screen bg-[#FAF8F5]">
      {/* Global Flashing Red/Gold Banner when Unclaimed Alerts exist */}
      {unclaimedAlerts.length > 0 && (
        <div className="emergency-pulse flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-red-700 via-red-600 to-[#F39C12] px-4 py-3 text-white shadow-lg sm:px-6">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-6 w-6 animate-bounce text-[#FBBF24]" />
            <span className="font-heading text-xs font-extrabold uppercase tracking-wide sm:text-sm">
              PRIORITY ALERT: {unclaimedAlerts.length} OPEN BUILDING SHORTAGE(S) — BLDG #
              {unclaimedAlerts.map((a) => a.building_no).join(', #')}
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

            <span
              className={`rounded-xl px-3 py-1.5 text-xs font-extrabold ${
                connectionStatus === 'LIVE'
                  ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                  : 'bg-amber-500/25 text-amber-200 border border-amber-400/40'
              }`}
            >
              {connectionStatus === 'LIVE' ? '⚡ Live' : connectionStatus === 'ERROR' ? '⚠️ Reconnecting' : '🔄 Connecting...'}
            </span>

            <span className="rounded-xl bg-white/10 px-3 py-1.5 text-xs font-bold">
              {isOnline ? '🟢 Online' : `🟡 Offline (${pendingOfflineCount})`}
            </span>

            <span
              className={`rounded-xl px-3 py-1.5 text-xs font-extrabold ${
                alarmDbError ? 'bg-red-600 text-white' : 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
              }`}
            >
              {alarmDbError ? 'DB Error' : `DB: ${simpleAlerts.length} rows`}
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
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-bold text-[#3B0A54]">
                      Google Maps JavaScript API Key (Optional — also editable in Live GPS tab)
                    </label>
                    <input
                      type="password"
                      placeholder="AIzaSy..."
                      value={cmsDraft.googleMapsApiKey || ''}
                      onChange={(e) =>
                        setCmsDraft({ ...cmsDraft, googleMapsApiKey: e.target.value })
                      }
                      className="w-full rounded-xl border border-[#E8DEC8] bg-white px-3 py-2 font-mono text-sm"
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

                {/* Bank Details Editor */}
                <div className="glass-card space-y-3 rounded-3xl p-6">
                  <h3 className="font-serif-display text-base font-extrabold text-[#240436]">
                    Official Bank Details Editor
                  </h3>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[#3B0A54]">Bank Name</label>
                      <input
                        type="text"
                        value={cmsDraft.bankDetails.bankName}
                        onChange={(e) =>
                          setCmsDraft({
                            ...cmsDraft,
                            bankDetails: { ...cmsDraft.bankDetails, bankName: e.target.value },
                          })
                        }
                        className="w-full rounded-xl border border-[#E8DEC8] bg-white px-3 py-2 text-sm font-bold"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[#3B0A54]">Account Name</label>
                      <input
                        type="text"
                        value={cmsDraft.bankDetails.accountName}
                        onChange={(e) =>
                          setCmsDraft({
                            ...cmsDraft,
                            bankDetails: { ...cmsDraft.bankDetails, accountName: e.target.value },
                          })
                        }
                        className="w-full rounded-xl border border-[#E8DEC8] bg-white px-3 py-2 text-sm font-bold"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[#3B0A54]">Account Number</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={cmsDraft.bankDetails.accountNumber}
                        onChange={(e) =>
                          setCmsDraft({
                            ...cmsDraft,
                            bankDetails: { ...cmsDraft.bankDetails, accountNumber: e.target.value },
                          })
                        }
                        className="w-full rounded-xl border border-[#E8DEC8] bg-white px-3 py-2 text-sm font-bold tracking-widest"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[#3B0A54]">IFSC Code</label>
                      <input
                        type="text"
                        value={cmsDraft.bankDetails.ifscOrIban}
                        onChange={(e) =>
                          setCmsDraft({
                            ...cmsDraft,
                            bankDetails: {
                              ...cmsDraft.bankDetails,
                              ifscOrIban: e.target.value.toUpperCase(),
                            },
                          })
                        }
                        className="w-full rounded-xl border border-[#E8DEC8] bg-white px-3 py-2 text-sm font-bold tracking-widest uppercase"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={isCmsSaving}
                    onClick={handlePublishAllCms}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#240436] px-4 py-2 text-xs font-extrabold text-[#FBBF24] disabled:opacity-60"
                  >
                    {isCmsSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                    Save Bank Details
                  </button>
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
                    Sub-second Supabase Realtime Broadcast • Single source of truth (`emergency_alerts`)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    simpleSiren.unlock();
                    setAudioUnlocked(true);
                    if (sirenTesting) {
                      simpleSiren.stop();
                      setSirenTesting(false);
                    } else {
                      simpleSiren.start();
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

              {alarmDbError && (
                <div className="flex items-center gap-2 rounded-2xl border-2 border-red-400 bg-red-50 p-4 text-xs font-extrabold text-red-900 shadow-sm">
                  <AlertTriangle className="h-5 w-5 shrink-0 text-red-600" />
                  <span>Supabase Database Error: {alarmDbError}</span>
                </div>
              )}

              {/* Admin Quick Trigger */}
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await sendAlert({
                    building: alertBuilding,
                    item: alertItem,
                    qty: alertQty,
                    unit: alertUnit,
                    mealType: getCurrentMealType(),
                    requesterId: 'ADMIN',
                    requesterName: `Admin Dispatch (Bldg #${alertBuilding})`,
                    requesterPhone: '',
                  });
                  if (res.ok) {
                    showToast(`Emergency Alarm broadcasted for Building #${alertBuilding}`);
                  } else {
                    showToast(`DB Error: ${res.error || 'Failed to broadcast alarm'}`);
                  }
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
                const totalCount = simpleAlerts.length;
                const openCount = simpleAlerts.filter((a) => a.status === 'OPEN').length;
                const acceptedCount = simpleAlerts.filter((a) => a.status === 'ACCEPTED').length;
                const deliveredCount = simpleAlerts.filter((a) => a.status === 'DELIVERED').length;

                const filteredAlerts = simpleAlerts.filter((a) => {
                  if (alertStatusFilter === 'UNCLAIMED') return a.status === 'OPEN';
                  if (alertStatusFilter === 'CLAIMED') return a.status === 'ACCEPTED';
                  if (alertStatusFilter === 'DELIVERED') return a.status === 'DELIVERED';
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
                        <p className="text-[11px] font-bold text-[#531274]">Total History</p>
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
                        <p className="text-[11px] font-bold text-red-700">Open / Ringing</p>
                        <p className="font-serif-display text-2xl font-extrabold text-red-700">
                          {openCount}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => setAlertStatusFilter('CLAIMED')}
                        className={`rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-left transition ${
                          alertStatusFilter === 'CLAIMED' ? 'ring-2 ring-[#F39C12]' : ''
                        }`}
                      >
                        <p className="text-[11px] font-bold text-amber-900">Accepted / In-Transit</p>
                        <p className="font-serif-display text-2xl font-extrabold text-amber-900">
                          {acceptedCount}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => setAlertStatusFilter('DELIVERED')}
                        className={`rounded-2xl border border-emerald-300 bg-emerald-50 p-3.5 text-left transition ${
                          alertStatusFilter === 'DELIVERED' ? 'ring-2 ring-emerald-600' : ''
                        }`}
                      >
                        <p className="text-[11px] font-bold text-emerald-800">Delivered</p>
                        <p className="font-serif-display text-2xl font-extrabold text-emerald-800">
                          {deliveredCount}
                        </p>
                      </button>
                    </div>

                    <div className="space-y-3">
                      {filteredAlerts.length === 0 ? (
                        <div className="glass-card rounded-2xl p-6 text-center text-xs font-bold text-[#531274]">
                          No emergency alerts in this category yet.
                        </div>
                      ) : (
                        filteredAlerts.map((alert) => {
                          const supplier = alert.claims[0];
                          const isDelivered = alert.status === 'DELIVERED';
                          const isOpen = alert.status === 'OPEN';
                          return (
                            <div
                              key={alert.id}
                              className={`glass-card rounded-2xl border-l-4 p-4 ${
                                isOpen
                                  ? 'border-l-red-600 bg-red-50/40'
                                  : isDelivered
                                  ? 'border-l-emerald-600'
                                  : 'border-l-[#F39C12]'
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="rounded-lg bg-[#240436] px-2.5 py-1 text-xs font-extrabold text-[#FBBF24]">
                                    Building #{String(alert.building_no).padStart(2, '0')}
                                  </span>
                                  <span
                                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                                      isOpen
                                        ? 'bg-red-600 text-white'
                                        : isDelivered
                                        ? 'bg-emerald-100 text-emerald-900'
                                        : 'bg-amber-200 text-amber-950'
                                    }`}
                                  >
                                    {isOpen ? '🔴 OPEN' : isDelivered ? '🟢 DELIVERED' : '🟡 ACCEPTED'}
                                  </span>
                                  <span className="text-[11px] font-semibold text-[#531274]">
                                    By: {alert.requester_name} •{' '}
                                    {new Date(alert.created_at).toLocaleTimeString([], {
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })}
                                  </span>
                                </div>
                                {alert.requester_phone && (
                                  <a
                                    href={`tel:${alert.requester_phone}`}
                                    className="rounded-lg bg-[#240436] px-2.5 py-1 text-[11px] font-extrabold text-[#FBBF24]"
                                  >
                                    📞 Call Requester ({alert.requester_phone})
                                  </a>
                                )}
                              </div>

                              <div className="mt-2 rounded-xl bg-[#240436] px-3 py-2.5 text-[#FBBF24]">
                                <p className="text-sm font-extrabold">
                                  {alert.total_quantity} {alert.unit} {alert.item_name} — Building #{alert.building_no} ({alert.meal_type})
                                </p>
                              </div>

                              {supplier && (
                                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-xs font-bold text-[#240436]">
                                  <div>
                                    <p className="font-extrabold">
                                      🚚 Supplier: {supplier.staff_name} (Building #{supplier.staff_building})
                                    </p>
                                    <p className="text-[11px] text-emerald-800">
                                      ETA: {supplier.eta_minutes} min
                                    </p>
                                  </div>
                                  {supplier.staff_phone && (
                                    <a
                                      href={`tel:${supplier.staff_phone}`}
                                      className="rounded-xl bg-emerald-600 px-3 py-1.5 text-[11px] font-extrabold text-white"
                                    >
                                      📞 Call Supplier ({supplier.staff_phone})
                                    </a>
                                  )}
                                </div>
                              )}

                              {!isDelivered && (
                                <div className="mt-3 flex justify-end border-t border-[#E8DEC8] pt-3">
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      simpleSiren.stop();
                                      const res = await markDelivered(alert.id);
                                      if (res.ok) {
                                        showToast(`Alert ${alert.id} marked DELIVERED!`);
                                      } else {
                                        showToast(`DB Error: ${res.error || 'Failed to mark delivered'}`);
                                      }
                                    }}
                                    className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-emerald-700"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    Mark Delivered
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </>
                );
              })()}
            </div>
          )}

          {/* TAB 3: PERSON-FIRST LIVE FOOD INVENTORY, WASTAGE & SHORTAGE/ALARM LEDGER */}
          {activeTab === 'inventory' && (() => {
            const activeRatios = state.paxRatios ?? DEFAULT_PAX_RATIOS;
            const liveEmergencyAlerts: EmergencyAlert[] = simpleAlerts.map((a) => ({
              id: a.id,
              buildingNo: a.building_no,
              requesterStaffId: a.requester_staff_id,
              requesterName: a.requester_name,
              requesterPhone: a.requester_phone,
              requesterBuilding: a.requester_building,
              mealType: (a.meal_type as MealType) || 'Lunch',
              itemName: a.item_name,
              shortageQty: a.total_quantity,
              totalQuantity: a.total_quantity,
              unit: a.unit,
              claimedQuantity: a.claimed_quantity,
              remainingQty: Math.max(0, a.total_quantity - a.claimed_quantity),
              urgency: 'Critical',
              status: a.status === 'DELIVERED' ? 'DELIVERED' : a.status === 'ACCEPTED' ? 'FULLY_CLAIMED' : 'UNCLAIMED',
              triggeredBy: a.requester_name,
              triggeredAt: a.created_at,
              claimedByStaff: a.claims[0]?.staff_name,
              claimedByBuilding: a.claims[0]?.staff_building,
              deliveredAt: a.delivered_at ?? undefined,
            }));
            const ledgerRows = computeBuildingLedger(
              state.buildings,
              state.inventory,
              liveEmergencyAlerts,
              ledgerTimeframe,
              ledgerMealFilter,
              activeRatios
            );

            const totalDispatchedPax = ledgerRows.reduce((s, r) => s + r.dispatchedPax, 0);
            const shortageBuildingsCount = ledgerRows.filter((r) => r.status === 'SHORTAGE').length;
            const totalAlarmsCount = ledgerRows.reduce((s, r) => s + r.alarmsRaisedCount, 0);
            const topAlarmRow = [...ledgerRows].sort((a, b) => b.alarmsRaisedCount - a.alarmsRaisedCount)[0];
            const totalLeftoverPax = ledgerRows.reduce((s, r) => s + r.leftoverPax, 0);
            const overallWastePct =
              totalDispatchedPax > 0 ? ((totalLeftoverPax / totalDispatchedPax) * 100).toFixed(1) : '0.0';

            const displayedRows = showShortageOnly
              ? ledgerRows.filter((r) => r.status === 'SHORTAGE')
              : ledgerRows;

            const drawerRow =
              alarmDrawerBuilding !== null
                ? ledgerRows.find((r) => r.building.buildingNo === alarmDrawerBuilding) || null
                : null;

            return (
              <div className="space-y-6">
                {/* Header & Timeframe / Meal Filters */}
                <div className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-3xl p-5">
                  <div>
                    <h2 className="font-serif-display text-xl font-extrabold text-[#240436]">
                      Person-First Food Inventory, Wastage &amp; Alarm Ledger
                    </h2>
                    <p className="text-xs text-[#531274]">
                      Auto-syncs Module 2 Alarms, Emergency Transfers (+/-), and 30-Sec Supervisor Meal Closings
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex rounded-full border border-[#E8DEC8] bg-white p-0.5">
                      {(
                        [
                          { id: 'MEAL', label: "Today's Meal" },
                          { id: 'DAY', label: 'Full Day' },
                          { id: 'WEEK', label: 'Last 7 Days' },
                        ] as const
                      ).map((tf) => (
                        <button
                          key={tf.id}
                          type="button"
                          onClick={() => setLedgerTimeframe(tf.id)}
                          className={`rounded-full px-3 py-1 text-xs font-extrabold transition ${
                            ledgerTimeframe === tf.id
                              ? 'bg-[#FBBF24] text-[#160222]'
                              : 'text-[#240436]'
                          }`}
                        >
                          {tf.label}
                        </button>
                      ))}
                    </div>
                    {ledgerTimeframe === 'MEAL' && (
                      <div className="flex gap-1">
                        {(['Breakfast', 'Lunch', 'Dinner'] as const).map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setLedgerMealFilter(m)}
                            className={`rounded-full px-3 py-1.5 text-xs font-extrabold transition ${
                              ledgerMealFilter === m
                                ? 'bg-[#240436] text-[#FBBF24]'
                                : 'border border-[#E8DEC8] bg-white text-[#240436]'
                            }`}
                          >
                            {m}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Top 4 Live KPI Cards */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="glass-card rounded-2xl p-4">
                    <p className="text-[11px] font-bold text-[#531274]">Total Dispatched (Pax)</p>
                    <p className="font-serif-display text-2xl font-extrabold text-[#240436]">
                      {totalDispatchedPax.toLocaleString()} Pax
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowShortageOnly((v) => !v)}
                    className={`rounded-2xl border p-4 text-left transition ${
                      showShortageOnly
                        ? 'border-red-600 bg-red-100 ring-2 ring-red-600'
                        : 'border-red-300 bg-red-50 hover:bg-red-100/70'
                    }`}
                  >
                    <p className="text-[11px] font-bold text-red-700">
                      Buildings With Shortage {showShortageOnly ? '(Filtered)' : '(Click to Filter)'}
                    </p>
                    <p className="font-serif-display text-2xl font-extrabold text-red-700">
                      {shortageBuildingsCount} / 30
                    </p>
                  </button>
                  <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4">
                    <p className="text-[11px] font-bold text-amber-950">Total Alarms Raised</p>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-serif-display text-2xl font-extrabold text-amber-950">
                        {totalAlarmsCount}
                      </p>
                      {topAlarmRow && topAlarmRow.alarmsRaisedCount > 0 && (
                        <span className="rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                          Most Alarms: Bldg {topAlarmRow.building.buildingNo} — {topAlarmRow.alarmsRaisedCount}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="glass-card rounded-2xl p-4">
                    <p className="text-[11px] font-bold text-[#531274]">Total Leftover / Wastage %</p>
                    <p className="font-serif-display text-2xl font-extrabold text-[#240436]">
                      {totalLeftoverPax} Pax ({overallWastePct}%)
                    </p>
                  </div>
                </div>

                {/* Editable Per-Person (Pax) Ratios + Kitchen 1-Tap Dispatch Toggle */}
                <div className="glass-card space-y-3 rounded-3xl p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-extrabold text-[#240436]">
                      Per-Person (Pax) Conversion Ratios
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowKitchenDispatch((v) => !v)}
                      className="rounded-xl bg-[#240436] px-3.5 py-2 text-xs font-extrabold text-[#FBBF24]"
                    >
                      {showKitchenDispatch ? 'Hide 1-Tap Kitchen Dispatch' : 'Open 1-Tap Kitchen Dispatch (30 Bldgs)'}
                    </button>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-5">
                    <label className="text-[11px] font-bold text-[#531274]">
                      1 Tray Sabzi (Pax)
                      <input
                        type="number"
                        min={1}
                        value={paxRatiosDraft.traySabziPax}
                        onChange={(e) =>
                          setPaxRatiosDraft({ ...paxRatiosDraft, traySabziPax: Number(e.target.value) })
                        }
                        className="mt-1 w-full rounded-xl border border-[#E8DEC8] bg-white px-2.5 py-1.5 text-xs font-bold"
                      />
                    </label>
                    <label className="text-[11px] font-bold text-[#531274]">
                      1 Deg Biryani (Pax)
                      <input
                        type="number"
                        min={1}
                        value={paxRatiosDraft.degBiryaniPax}
                        onChange={(e) =>
                          setPaxRatiosDraft({ ...paxRatiosDraft, degBiryaniPax: Number(e.target.value) })
                        }
                        className="mt-1 w-full rounded-xl border border-[#E8DEC8] bg-white px-2.5 py-1.5 text-xs font-bold"
                      />
                    </label>
                    <label className="text-[11px] font-bold text-[#531274]">
                      1 Pkt Roti (Rotis)
                      <input
                        type="number"
                        min={1}
                        value={paxRatiosDraft.packetRotiCount}
                        onChange={(e) =>
                          setPaxRatiosDraft({ ...paxRatiosDraft, packetRotiCount: Number(e.target.value) })
                        }
                        className="mt-1 w-full rounded-xl border border-[#E8DEC8] bg-white px-2.5 py-1.5 text-xs font-bold"
                      />
                    </label>
                    <label className="text-[11px] font-bold text-[#531274]">
                      1 Pkt Roti (Pax)
                      <input
                        type="number"
                        min={1}
                        value={paxRatiosDraft.packetRotiPax}
                        onChange={(e) =>
                          setPaxRatiosDraft({ ...paxRatiosDraft, packetRotiPax: Number(e.target.value) })
                        }
                        className="mt-1 w-full rounded-xl border border-[#E8DEC8] bg-white px-2.5 py-1.5 text-xs font-bold"
                      />
                    </label>
                    <div className="flex items-end">
                      <button
                        type="button"
                        onClick={async () => {
                          await dispatchAction({ type: 'UPDATE_PAX_RATIOS', paxRatios: paxRatiosDraft });
                          showToast('Saved Per-Person (Pax) Ratios!');
                        }}
                        className="w-full rounded-xl bg-emerald-600 py-2 text-xs font-extrabold text-white hover:bg-emerald-700"
                      >
                        Save Ratios
                      </button>
                    </div>
                  </div>
                </div>

                {/* Central Kitchen 1-Tap Dispatch View */}
                {showKitchenDispatch && (
                  <div className="glass-card space-y-3 rounded-3xl border-2 border-[#F39C12]/40 p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="font-serif-display text-base font-extrabold text-[#240436]">
                          Central Kitchen 1-Tap Dispatch ({ledgerMealFilter})
                        </h3>
                        <p className="text-[11px] text-[#531274]">
                          Pre-filled by each building&apos;s Active Hajji Headcount
                        </p>
                      </div>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {ledgerRows.map((row) => {
                        const pax = kitchenPaxAdjust[row.building.buildingNo] ?? row.dispatchedPax;
                        return (
                          <div
                            key={row.building.buildingNo}
                            className="flex items-center justify-between gap-2 rounded-xl border border-[#E8DEC8] bg-white p-2.5"
                          >
                            <div>
                              <p className="text-xs font-extrabold text-[#240436]">
                                Bldg #{String(row.building.buildingNo).padStart(2, '0')}
                              </p>
                              <p className="text-[11px] font-bold text-[#531274]">
                                {pax} Pax ({row.building.activeHajjis} Hajjis)
                              </p>
                            </div>
                            <div className="flex items-center gap-1">
                              {[-5, 5, 10].map((d) => (
                                <button
                                  key={d}
                                  type="button"
                                  onClick={() =>
                                    setKitchenPaxAdjust({
                                      ...kitchenPaxAdjust,
                                      [row.building.buildingNo]: Math.max(0, pax + d),
                                    })
                                  }
                                  className="rounded-lg bg-[#F4EFE6] px-1.5 py-1 text-[10px] font-extrabold text-[#240436]"
                                >
                                  {d > 0 ? `+${d}` : d}
                                </button>
                              ))}
                              <button
                                type="button"
                                onClick={async () => {
                                  await dispatchAction({
                                    type: 'DISPATCH_KITCHEN_PAX',
                                    buildingNo: row.building.buildingNo,
                                    mealType: ledgerMealFilter,
                                    pax,
                                    dispatchedBy: 'Admin / Central Kitchen',
                                  });
                                  showToast(`Dispatched ${pax} Pax to Bldg #${row.building.buildingNo}`);
                                }}
                                className={`rounded-xl px-2.5 py-1.5 text-[11px] font-extrabold ${
                                  row.dispatchedAt
                                    ? 'bg-emerald-100 text-emerald-900'
                                    : 'bg-[#240436] text-[#FBBF24]'
                                }`}
                              >
                                {row.dispatchedAt ? '✓ Sent' : '✓ Dispatch'}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 30-Building Live Ledger Table */}
                <div
                  tabIndex={0}
                  role="region"
                  aria-label="30-Building Person-First Ledger"
                  className="table-wrapper glass-card rounded-3xl p-2"
                >
                  <table className="text-left text-xs">
                    <thead className="bg-[#240436] text-[#FBBF24]">
                      <tr>
                        <th className="px-3 py-3">Building</th>
                        <th className="px-3 py-3">Active Hajji</th>
                        <th className="px-3 py-3">Kitchen Dispatched</th>
                        <th className="px-3 py-3">🚨 Alarms Raised</th>
                        <th className="px-3 py-3">Shortage / Transfer (+/-)</th>
                        <th className="px-3 py-3">Closing Leftover</th>
                        <th className="px-3 py-3">Net Consumed</th>
                        <th className="px-3 py-3">Status Badge</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E8DEC8] bg-white">
                      {displayedRows.map((row) => (
                        <tr key={row.building.buildingNo} className="hover:bg-[#FAF8F5]">
                          <th className="whitespace-nowrap px-3 py-2.5 font-extrabold text-[#240436]">
                            Bldg #{String(row.building.buildingNo).padStart(2, '0')}
                          </th>
                          <td className="px-3 py-2.5">{row.building.activeHajjis}</td>
                          <td className="px-3 py-2.5 font-bold">{row.dispatchedPax} Pax</td>
                          <td className="px-3 py-2.5">
                            {row.alarmsRaisedCount > 0 ? (
                              <button
                                type="button"
                                onClick={() => setAlarmDrawerBuilding(row.building.buildingNo)}
                                className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-1 text-[11px] font-extrabold text-red-800 hover:bg-red-200"
                              >
                                🚨 {row.alarmsRaisedCount} Alarm{row.alarmsRaisedCount > 1 ? 's' : ''}
                              </button>
                            ) : (
                              <span className="text-slate-400">0</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="flex flex-wrap items-center gap-1.5 font-bold">
                              {row.shortagePax > 0 && (
                                <span className="text-red-700">Shortage: {row.shortageSummary}</span>
                              )}
                              {row.emgIn > 0 && <span className="text-emerald-700">+{row.emgIn}</span>}
                              {row.emgOut > 0 && <span className="text-amber-700">-{row.emgOut}</span>}
                              {row.shortagePax === 0 && row.emgIn === 0 && row.emgOut === 0 && (
                                <span className="text-slate-400">—</span>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 font-bold text-rose-700">
                            {row.leftoverPax} Pax ({row.wastePct.toFixed(1)}%)
                            {row.leftoverReason && (
                              <span className="block text-[10px] font-semibold text-slate-600">
                                {row.leftoverReason}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 font-extrabold text-[#240436]">
                            {row.netConsumedPax} Pax
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5">
                            {row.status === 'SHORTAGE' ? (
                              <span className="inline-block whitespace-nowrap rounded-full bg-red-100 px-2.5 py-0.5 text-[10px] font-extrabold text-red-800">
                                🔴 Shortage
                              </span>
                            ) : row.status === 'HIGH_WASTAGE' ? (
                              <span className="inline-block whitespace-nowrap rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-950">
                                🟡 Excess
                              </span>
                            ) : (
                              <span className="inline-block whitespace-nowrap rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-900">
                                🟢 Balanced
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Next-Day Smart Auto-Indent Card */}
                <div className="glass-card space-y-3 rounded-3xl border-2 border-emerald-300 bg-emerald-50/40 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-serif-display text-lg font-extrabold text-[#240436]">
                        Next-Day Smart Auto-Indent Recommendations
                      </h3>
                      <p className="text-xs text-[#531274]">
                        Automatically increases tomorrow&apos;s Pax for shortage buildings and trims &gt;15% leftover buildings
                      </p>
                    </div>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-5">
                    {ledgerRows
                      .filter((r) => r.indentDelta !== 0)
                      .slice(0, 10)
                      .map((r) => (
                        <div
                          key={r.building.buildingNo}
                          className="rounded-2xl border border-[#E8DEC8] bg-white p-3 text-xs"
                        >
                          <p className="font-extrabold text-[#240436]">
                            Bldg #{String(r.building.buildingNo).padStart(2, '0')}
                          </p>
                          <p className="text-[11px] text-slate-600">Base: {r.building.activeHajjis} Pax</p>
                          <p
                            className={`mt-1 font-extrabold ${
                              r.indentDelta > 0 ? 'text-red-700' : 'text-amber-800'
                            }`}
                          >
                            Tomorrow: {r.recommendedTomorrowPax} Pax (
                            {r.indentDelta > 0 ? `+${r.indentDelta}` : r.indentDelta})
                          </p>
                        </div>
                      ))}
                    {ledgerRows.every((r) => r.indentDelta === 0) && (
                      <p className="text-xs font-semibold text-emerald-900 sm:col-span-3">
                        All 30 buildings are balanced — tomorrow&apos;s dispatch matches Active Hajji headcount!
                      </p>
                    )}
                  </div>
                </div>

                {/* Building Alarm History Drawer Modal */}
                {drawerRow && (
                  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
                    <div className="w-full max-w-lg rounded-3xl border-2 border-[#240436] bg-white p-5 shadow-2xl">
                      <div className="flex items-center justify-between">
                        <h3 className="font-serif-display text-lg font-extrabold text-[#240436]">
                          🚨 Building #{String(drawerRow.building.buildingNo).padStart(2, '0')} Alarm History
                        </h3>
                        <button
                          type="button"
                          onClick={() => setAlarmDrawerBuilding(null)}
                          className="rounded-lg bg-slate-100 px-3 py-1 text-xs font-extrabold text-slate-700"
                        >
                          Close
                        </button>
                      </div>
                      <div className="mt-3 max-h-80 space-y-2 overflow-y-auto">
                        {drawerRow.buildingAlerts.map((a) => (
                          <div
                            key={a.id}
                            className="rounded-xl border border-[#E8DEC8] bg-[#FAF8F5] p-3 text-xs"
                          >
                            <div className="flex justify-between font-extrabold text-[#240436]">
                              <span>{a.itemName}</span>
                              <span>{a.status}</span>
                            </div>
                            <p className="mt-1 text-[11px] text-slate-600">
                              Triggered: {new Date(a.triggeredAt).toLocaleTimeString()} • Supplier:{' '}
                              {a.claimedByStaff || 'Pending'}
                              {a.deliveredAt
                                ? ` • Delivered: ${new Date(a.deliveredAt).toLocaleTimeString()}`
                                : ''}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {/* TAB 4: HAJJI HEADCOUNT, CONSUMPTION ANALYTICS, 5-DAY HAJJ MODE & AUTO-INDENT */}
          {activeTab === 'analytics' && (() => {
            const todayStr = new Date().toISOString().slice(0, 10);
            const hajjMode = getEffectiveHajjMode(state, todayStr);
            const tomorrowDay = getTomorrowDayName();
            const todayVariance = computeDayWiseVarianceReport({
              buildings: state.buildings,
              inventory: state.inventory,
              simpleAlerts,
              dateStr: todayStr,
              mealFilter: 'Full Day',
              ratios: state.paxRatios ?? DEFAULT_PAX_RATIOS,
            });
            const indentRows = computeTomorrowIndentRows(
              state,
              indentMeal,
              tomorrowDay,
              indentOverrides,
              todayVariance.rows
            );

            const totalEffectiveHajjis = state.buildings.reduce(
              (s, b) => s + getEffectiveActiveHajjis(b, state.coverPackages, todayStr),
              0
            );
            const awayBuildingsCount = state.buildings.filter((b) => isBuildingAwayToday(b, todayStr)).length;
            const totalSuggestedPax = indentRows.reduce((s, r) => s + r.suggestedPax, 0);
            const totalTrays = indentRows.reduce((s, r) => s + r.trays, 0);
            const totalDegs = indentRows.reduce((s, r) => s + r.degs, 0);
            const totalRotiPkts = indentRows.reduce((s, r) => s + r.rotiPackets, 0);
            const totalFlasks = indentRows.reduce((s, r) => s + r.teaFlasks, 0);

            const tomorrowDishes = state.menu[tomorrowDay]?.[indentMeal] ?? [];

            return (
              <div className="space-y-6">
                {/* 5-Day Hajj Pause Control Card */}
                <div className="glass-card space-y-4 rounded-3xl border-2 border-[#F39C12] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-serif-display text-xl font-extrabold text-[#240436]">
                        5-Day Hajj Pause Control Card (Mina, Muzdalifah &amp; Arafat: 8–12/13 Zil-Hijjah)
                      </h2>
                      <p className="text-xs text-[#531274]">
                        Scheduled auto-pause, Stay-Back Pax override for elderly/staff, and 12th/13th return ramp-up
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        dispatchAction({
                          type: 'UPDATE_HAJJ_MODE',
                          hajjMode: {
                            ...hajjMode,
                            active: !hajjMode.active,
                            resumePct: !hajjMode.active ? 0 : 100,
                          },
                        })
                      }
                      className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold ${
                        hajjMode.active ? 'bg-[#FBBF24] text-[#160222]' : 'bg-[#240436] text-white'
                      }`}
                    >
                      {hajjMode.active ? <PlayCircle className="h-4 w-4" /> : <PauseCircle className="h-4 w-4" />}
                      {hajjMode.active ? `5-Day Mode: ON (${hajjMode.resumePct}%)` : 'Enable 5-Day Pause'}
                    </button>
                  </div>

                  {/* Schedule Dates & Return Ramp-Up Presets */}
                  <div className="grid gap-3 sm:grid-cols-5">
                    <label className="text-[11px] font-bold text-[#531274]">
                      Auto-Pause Start Date
                      <input
                        type="date"
                        value={hajjMode.startDate || ''}
                        onChange={(e) =>
                          dispatchAction({
                            type: 'UPDATE_HAJJ_MODE',
                            hajjMode: { ...hajjMode, startDate: e.target.value },
                          })
                        }
                        className="mt-1 w-full rounded-xl border border-[#E8DEC8] bg-white px-2.5 py-1.5 text-xs font-bold"
                      />
                    </label>
                    <label className="text-[11px] font-bold text-[#531274]">
                      Auto-Pause End Date
                      <input
                        type="date"
                        value={hajjMode.endDate || ''}
                        onChange={(e) =>
                          dispatchAction({
                            type: 'UPDATE_HAJJ_MODE',
                            hajjMode: { ...hajjMode, endDate: e.target.value },
                          })
                        }
                        className="mt-1 w-full rounded-xl border border-[#E8DEC8] bg-white px-2.5 py-1.5 text-xs font-bold"
                      />
                    </label>
                    <div className="flex flex-wrap items-end gap-1.5 sm:col-span-3">
                      <button
                        type="button"
                        onClick={() => {
                          dispatchAction({
                            type: 'UPDATE_HAJJ_MODE',
                            hajjMode: { ...hajjMode, active: true, resumePct: 0 },
                          });
                          showToast('Hajj Mode: Pause (0% + Stay-Back Pax)');
                        }}
                        className={`rounded-xl px-3 py-2 text-xs font-extrabold ${
                          hajjMode.active && hajjMode.resumePct === 0
                            ? 'bg-red-600 text-white'
                            : 'bg-[#F4EFE6] text-[#240436]'
                        }`}
                      >
                        Pause (0% + Stay-Back)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          dispatchAction({
                            type: 'UPDATE_HAJJ_MODE',
                            hajjMode: { ...hajjMode, active: true, resumePct: 50 },
                          });
                          showToast('Nafar-e-Awwal: 12th Return (50% Resume)');
                        }}
                        className={`rounded-xl px-3 py-2 text-xs font-extrabold ${
                          hajjMode.active && hajjMode.resumePct === 50
                            ? 'bg-[#FBBF24] text-[#160222]'
                            : 'bg-[#F4EFE6] text-[#240436]'
                        }`}
                      >
                        12th Return (50% Resume)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          dispatchAction({
                            type: 'UPDATE_HAJJ_MODE',
                            hajjMode: { ...hajjMode, active: false, resumePct: 100 },
                          });
                          showToast('Nafar-e-Sani: 13th Full Return (100% Resume)');
                        }}
                        className={`rounded-xl px-3 py-2 text-xs font-extrabold ${
                          !hajjMode.active || hajjMode.resumePct === 100
                            ? 'bg-emerald-600 text-white'
                            : 'bg-[#F4EFE6] text-[#240436]'
                        }`}
                      >
                        13th Full Return (100% Resume)
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowStayBackGrid((v) => !v)}
                        className="rounded-xl border border-[#E8DEC8] bg-white px-3 py-2 text-xs font-extrabold text-[#240436]"
                      >
                        {showStayBackGrid ? 'Hide Stay-Back Pax' : 'Edit Stay-Back Pax (30 Bldgs)'}
                      </button>
                    </div>
                  </div>

                  {showStayBackGrid && (
                    <div className="grid grid-cols-3 gap-2 rounded-2xl bg-[#F4EFE6] p-3 sm:grid-cols-6">
                      {state.buildings.map((b) => (
                        <label key={b.buildingNo} className="text-[10px] font-bold text-[#240436]">
                          Bldg #{String(b.buildingNo).padStart(2, '0')} Stay-Back
                          <input
                            type="number"
                            min={0}
                            value={hajjMode.stayBackByBuilding[b.buildingNo] ?? 0}
                            onChange={(e) =>
                              dispatchAction({
                                type: 'UPDATE_HAJJ_MODE',
                                hajjMode: {
                                  ...hajjMode,
                                  stayBackByBuilding: {
                                    ...hajjMode.stayBackByBuilding,
                                    [b.buildingNo]: Math.max(0, Number(e.target.value)),
                                  },
                                },
                              })
                            }
                            className="mt-0.5 w-full rounded-lg border border-[#E8DEC8] bg-white px-2 py-1 text-xs font-bold"
                          />
                        </label>
                      ))}
                    </div>
                  )}
                </div>

                {/* Top KPI Summary & Madinah/Ziyarat Away Toggle */}
                <div className="grid gap-4 sm:grid-cols-4">
                  <div className="glass-card rounded-2xl p-4">
                    <Users className="mb-1 h-5 w-5 text-[#3B0A54]" />
                    <p className="text-[11px] font-bold text-[#531274]">Effective Active Hajjis</p>
                    <p className="font-serif-display text-2xl font-extrabold text-[#240436]">
                      {totalEffectiveHajjis.toLocaleString()}
                    </p>
                    <p className="text-[10px] font-bold text-amber-700">
                      {awayBuildingsCount} Bldg(s) Away in Madinah/Ziyarat
                    </p>
                  </div>
                  <div className="glass-card rounded-2xl p-4">
                    <Calculator className="mb-1 h-5 w-5 text-[#D97706]" />
                    <p className="text-[11px] font-bold text-[#531274]">Meal Attendance Pattern</p>
                    <p className="font-serif-display text-sm font-extrabold text-[#240436]">
                      B: 90% • L: 78% (Haram) • D: 92%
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
                    <p className="text-[11px] font-bold text-[#531274]">Madinah / Ziyarat Movement</p>
                    <button
                      type="button"
                      onClick={() => setShowBuildingAwayGrid((v) => !v)}
                      className="mt-2 rounded-xl bg-[#240436] px-3 py-2 text-xs font-extrabold text-[#FBBF24]"
                    >
                      {showBuildingAwayGrid ? 'Hide Building Away Toggles' : 'Mark Buildings Away (30 Bldgs)'}
                    </button>
                  </div>
                </div>

                {showBuildingAwayGrid && (
                  <div className="glass-card grid grid-cols-2 gap-2 rounded-3xl p-4 sm:grid-cols-5">
                    {state.buildings.map((b) => {
                      const away = isBuildingAwayToday(b, todayStr);
                      return (
                        <button
                          key={b.buildingNo}
                          type="button"
                          onClick={() => {
                            dispatchAction({
                              type: 'TOGGLE_BUILDING_AWAY',
                              buildingNo: b.buildingNo,
                              awayMadinah: !away,
                            });
                            showToast(
                              !away
                                ? `Bldg #${b.buildingNo} marked Away — Madinah / Ziyarat`
                                : `Bldg #${b.buildingNo} marked Active in Azizia`
                            );
                          }}
                          className={`rounded-xl border px-3 py-2 text-left text-xs font-extrabold ${
                            away
                              ? 'border-amber-400 bg-amber-100 text-amber-950'
                              : 'border-[#E8DEC8] bg-white text-[#240436]'
                          }`}
                        >
                          Bldg #{String(b.buildingNo).padStart(2, '0')} ({b.activeHajjis})
                          <span className="block text-[10px] font-bold">
                            {away ? '✈️ Away (Madinah/Ziyarat)' : '✓ Active Azizia'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Tomorrow's Smart Kitchen Auto-Indent Engine */}
                <div className="glass-card space-y-4 rounded-3xl border-2 border-[#F39C12] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-serif-display text-xl font-extrabold text-[#240436]">
                        Tomorrow&apos;s Smart Kitchen Auto-Indent ({tomorrowDay} • {indentMeal})
                      </h3>
                      <p className="text-xs text-[#531274]">
                        Formula: (Active Hajji × Meal Attendance %) + Special Dish Buffer (+12%) + Shortage Correction
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(['Breakfast', 'Lunch', 'Dinner'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setIndentMeal(m)}
                          className={`rounded-full px-3.5 py-1.5 text-xs font-extrabold ${
                            indentMeal === m
                              ? 'bg-[#240436] text-[#FBBF24]'
                              : 'border border-[#E8DEC8] bg-white text-[#240436]'
                          }`}
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Dish-Type Demand Tagging for Tomorrow's Menu */}
                  <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-[#F4EFE6] p-3">
                    <span className="text-[11px] font-extrabold text-[#240436]">
                      {tomorrowDay} {indentMeal} Dish Demand Tags:
                    </span>
                    {tomorrowDishes.map((dish) => {
                      const isHigh = dish.demandType === 'High-Demand';
                      return (
                        <button
                          key={dish.id}
                          type="button"
                          onClick={async () => {
                            const nextType = isHigh ? ('Regular' as const) : ('High-Demand' as const);
                            await dispatchAction({
                              type: 'TOGGLE_DISH_DEMAND_TYPE',
                              day: tomorrowDay,
                              meal: indentMeal,
                              dishId: dish.id,
                              demandType: nextType,
                            });
                            showToast(`${dish.name} tagged as ${isHigh ? 'Regular (0%)' : 'Special (+12%)'}`);
                          }}
                          className={`whitespace-nowrap rounded-full px-3 py-1 text-[11px] font-extrabold ${
                            isHigh ? 'bg-red-600 text-white' : 'bg-white text-[#240436] border border-[#E8DEC8]'
                          }`}
                        >
                          {dish.name} • {isHigh ? 'Special (+12%)' : 'Regular (0%)'}
                        </button>
                      );
                    })}
                  </div>

                  {/* Interactive Tomorrow's Kitchen Indent Table */}
                  <div tabIndex={0} role="region" aria-label="Tomorrow Kitchen Indent Table" className="table-wrapper">
                    <table className="text-left text-xs">
                      <thead className="bg-[#240436] text-[#FBBF24]">
                        <tr>
                          <th className="px-3 py-2.5">Building</th>
                          <th className="px-3 py-2.5">Active Hajji</th>
                          <th className="px-3 py-2.5">Last 3-Day Avg</th>
                          <th className="px-3 py-2.5">Menu Factor</th>
                          <th className="px-3 py-2.5">Suggested Pax (+/-5)</th>
                          <th className="px-3 py-2.5">Kitchen Equivalent</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E8DEC8] bg-white">
                        {indentRows.map((row) => (
                          <tr key={row.building.buildingNo} className="hover:bg-[#FAF8F5]">
                            <th className="whitespace-nowrap px-3 py-2 font-extrabold text-[#240436]">
                              Bldg #{String(row.building.buildingNo).padStart(2, '0')}
                              {row.isAway && (
                                <span className="ml-1 rounded bg-amber-100 px-1.5 py-0.5 text-[9px] text-amber-900">
                                  Away
                                </span>
                              )}
                            </th>
                            <td className="px-3 py-2">{row.effectiveActiveHajjis}</td>
                            <td className="px-3 py-2">
                              {row.last3DayAvgPax} Pax ({row.attendancePct}%)
                            </td>
                            <td className="px-3 py-2">
                              {row.menuFactorPct > 0 ? (
                                <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-extrabold text-red-800">
                                  +{row.menuFactorPct}% Special
                                </span>
                              ) : (
                                <span className="text-slate-500">Regular (0%)</span>
                              )}
                            </td>
                            <td className="px-3 py-2">
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setIndentOverrides({
                                      ...indentOverrides,
                                      [row.building.buildingNo]: Math.max(0, row.suggestedPax - 5),
                                    })
                                  }
                                  className="rounded bg-[#F4EFE6] px-2 py-0.5 font-extrabold text-[#240436]"
                                >
                                  -5
                                </button>
                                <span className="min-w-[52px] text-center font-extrabold text-[#240436]">
                                  {row.suggestedPax} Pax
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setIndentOverrides({
                                      ...indentOverrides,
                                      [row.building.buildingNo]: row.suggestedPax + 5,
                                    })
                                  }
                                  className="rounded bg-[#F4EFE6] px-2 py-0.5 font-extrabold text-[#240436]"
                                >
                                  +5
                                </button>
                              </div>
                            </td>
                            <td className="px-3 py-2 font-bold text-[#531274]">
                              {row.trays} Trays • {row.degs} Degs • {row.rotiPackets} Roti Pkts
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Grand Total & 1-Click Approve & Send */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#240436] p-4 text-white">
                    <div className="text-xs">
                      <p className="font-extrabold text-[#FBBF24]">
                        GRAND TOTAL ({tomorrowDay} {indentMeal}): {totalSuggestedPax.toLocaleString()} Pax
                      </p>
                      <p className="mt-0.5 text-amber-100">
                        {totalTrays} Trays • {totalDegs} Degs • {totalRotiPkts} Rumali Roti Packets • {totalFlasks} Tea Flasks
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {Object.keys(indentOverrides).length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setIndentOverrides({});
                            showToast('Reset tomorrow indent to automatic calculation!');
                          }}
                          className="inline-flex items-center gap-1 rounded-xl bg-white/15 px-3 py-2 text-xs font-extrabold text-white hover:bg-white/25"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Reset to Auto
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          const slip = generateKitchenWhatsAppSlip(indentRows, indentMeal, tomorrowDay);
                          setKitchenSlipPreview(slip);
                          if (typeof navigator !== 'undefined' && navigator.clipboard) {
                            navigator.clipboard.writeText(slip).catch(() => {});
                          }
                          showToast('Copied 4:00 AM Chef WhatsApp Slip!');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-extrabold text-[#160222] hover:bg-emerald-400"
                      >
                        <MessageCircle className="h-4 w-4" />
                        📲 Copy for Chef WhatsApp
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (typeof window !== 'undefined') window.print();
                        }}
                        className="rounded-xl bg-[#FBBF24] px-4 py-2 text-xs font-extrabold text-[#160222]"
                      >
                        Print Kitchen Sheet
                      </button>
                    </div>
                  </div>

                  {kitchenSlipPreview && (
                    <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-xs font-extrabold text-emerald-950">
                          WhatsApp Kitchen Slip (Copied to Clipboard)
                        </span>
                        <a
                          href={`https://wa.me/?text=${encodeURIComponent(kitchenSlipPreview)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-lg bg-emerald-600 px-3 py-1 text-[11px] font-extrabold text-white"
                        >
                          Open WhatsApp Share →
                        </a>
                      </div>
                      <pre className="whitespace-pre-wrap text-[11px] font-semibold text-slate-800">
                        {kitchenSlipPreview}
                      </pre>
                    </div>
                  )}
                </div>

                {/* Cover ID & Pilgrim Arrival/Departure Buffet Tracker (Direct Buffet — Zero Tiffin) */}
                <div className="glass-card space-y-4 rounded-3xl p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-serif-display text-lg font-extrabold text-[#240436]">
                        Cover ID &amp; Pilgrim Arrival/Departure Buffet Tracker
                      </h3>
                      <p className="text-xs text-[#531274]">
                        100% Direct Building Buffet • Auto-syncs Building #01–#30 Active Hajji headcounts from `In Azizia` covers
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const csv = generateSampleCoverCsv();
                          const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = 'faithfood-sample-covers.csv';
                          a.click();
                          URL.revokeObjectURL(url);
                        }}
                        className="inline-flex items-center gap-1 rounded-xl border border-[#E8DEC8] bg-white px-3 py-1.5 text-xs font-extrabold text-[#240436] hover:bg-[#F4EFE6]"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download Sample CSV
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowAddCoverModal(true)}
                        className="inline-flex items-center gap-1 rounded-xl bg-[#240436] px-3 py-1.5 text-xs font-extrabold text-[#FBBF24]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        + Add Cover
                      </button>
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
                  </div>

                  {/* Universal Excel / CSV / PDF Cover ID Dropzone */}
                  <label
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={async (e) => {
                      e.preventDefault();
                      const file = e.dataTransfer.files?.[0];
                      if (!file) return;
                      setCoverImporting(true);
                      const res = await parseCoverIdFile(file);
                      setCoverImporting(false);
                      setCoverImportWarnings(res.warnings);
                      if (res.records.length > 0) setCoverImportPreview(res.records);
                      else if (res.warnings[0]) showToast(res.warnings[0]);
                    }}
                    className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#F39C12] bg-[#FAF8F5] p-5 text-center transition hover:bg-[#F4EFE6]"
                  >
                    <Upload className="h-6 w-6 text-[#D97706]" />
                    <p className="mt-1.5 text-xs font-extrabold text-[#240436]">
                      {coverImporting
                        ? 'Parsing Cover IDs...'
                        : '📥 Upload Cover ID File (Excel .xlsx/.xls, CSV, or PDF)'}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#531274]">
                      Drag &amp; drop or click to browse • Auto-extracts Cover ID, Head Pilgrim, Pax, Building # (1–30), Arrival &amp; Departure
                    </p>
                    <input
                      type="file"
                      accept=".xlsx,.xls,.csv,.pdf"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setCoverImporting(true);
                        const res = await parseCoverIdFile(file);
                        setCoverImporting(false);
                        setCoverImportWarnings(res.warnings);
                        if (res.records.length > 0) setCoverImportPreview(res.records);
                        else if (res.warnings[0]) showToast(res.warnings[0]);
                        e.target.value = '';
                      }}
                    />
                  </label>

                  {/* Preview & Confirm Modal for Imported Cover IDs */}
                  {coverImportPreview && (
                    <div className="rounded-2xl border-2 border-emerald-500 bg-emerald-50 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-extrabold text-emerald-950">
                            Detected {coverImportPreview.length} Covers •{' '}
                            {coverImportPreview.reduce((s, r) => s + r.groupSize, 0)} Total Hajjis across{' '}
                            {new Set(coverImportPreview.map((r) => r.buildingNo)).size} Buildings
                          </p>
                          {coverImportWarnings.map((w, i) => (
                            <p key={i} className="text-[11px] font-bold text-amber-800">{w}</p>
                          ))}
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => setCoverImportPreview(null)}
                            className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-extrabold text-slate-700"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await dispatchAction({
                                type: 'IMPORT_COVER_PACKAGES',
                                records: coverImportPreview,
                                replace: false,
                              });
                              showToast(
                                `Imported ${coverImportPreview.length} Cover IDs & synced 30-Building headcounts!`
                              );
                              setCoverImportPreview(null);
                            }}
                            className="rounded-xl bg-emerald-600 px-4 py-1.5 text-xs font-extrabold text-white hover:bg-emerald-700"
                          >
                            ✓ Confirm &amp; Sync to Supabase
                          </button>
                        </div>
                      </div>
                      <div className="max-h-48 overflow-y-auto rounded-xl border border-emerald-200 bg-white">
                        <table className="w-full text-left text-[11px]">
                          <thead className="bg-[#240436] text-[#FBBF24]">
                            <tr>
                              <th className="px-2.5 py-1.5">Cover ID</th>
                              <th className="px-2.5 py-1.5">Head Pilgrim</th>
                              <th className="px-2.5 py-1.5">Pax</th>
                              <th className="px-2.5 py-1.5">Bldg</th>
                              <th className="px-2.5 py-1.5">Arrival</th>
                              <th className="px-2.5 py-1.5">Departure</th>
                              <th className="px-2.5 py-1.5">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E8DEC8]">
                            {coverImportPreview.slice(0, 50).map((c) => (
                              <tr key={c.coverId}>
                                <td className="px-2.5 py-1.5 font-extrabold">{c.coverId}</td>
                                <td className="px-2.5 py-1.5">{c.headName}</td>
                                <td className="px-2.5 py-1.5 font-bold">{c.groupSize}</td>
                                <td className="whitespace-nowrap px-2.5 py-1.5">Bldg #{String(c.buildingNo).padStart(2, '0')}</td>
                                <td className="px-2.5 py-1.5">{c.arrivalDate || '—'}</td>
                                <td className="px-2.5 py-1.5">{c.departureDate || '—'}</td>
                                <td className="whitespace-nowrap px-2.5 py-1.5 font-bold">{getCoverDateStatus(c, todayStr)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* Manual + Add Cover Form */}
                  {showAddCoverModal && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!newCoverId.trim() || !newCoverName.trim()) return;
                        await dispatchAction({
                          type: 'UPSERT_COVER_PACKAGE',
                          record: {
                            coverId: newCoverId.trim().toUpperCase(),
                            headName: newCoverName.trim(),
                            buildingNo: newCoverBldg,
                            groupSize: Math.max(1, newCoverPax),
                            packageType: '₹42,000 India Booking',
                            paymentStatus: 'Paid',
                            tiffinStatus: 'Issued',
                            arrivalDate: newCoverArr || undefined,
                            departureDate: newCoverDep || undefined,
                            awayMadinah: false,
                          },
                        });
                        setNewCoverId('');
                        setNewCoverName('');
                        setShowAddCoverModal(false);
                        showToast('Cover ID added & Building headcount synced!');
                      }}
                      className="grid gap-2 rounded-2xl border border-[#E8DEC8] bg-[#FAF8F5] p-3.5 sm:grid-cols-6"
                    >
                      <input
                        type="text"
                        required
                        placeholder="Cover ID (e.g. COV-2610)"
                        value={newCoverId}
                        onChange={(e) => setNewCoverId(e.target.value)}
                        className="rounded-xl border border-[#E8DEC8] bg-white px-2.5 py-1.5 text-xs font-bold"
                      />
                      <input
                        type="text"
                        required
                        placeholder="Head Pilgrim Name"
                        value={newCoverName}
                        onChange={(e) => setNewCoverName(e.target.value)}
                        className="rounded-xl border border-[#E8DEC8] bg-white px-2.5 py-1.5 text-xs font-bold"
                      />
                      <input
                        type="number"
                        min={1}
                        required
                        placeholder="Pax"
                        value={newCoverPax}
                        onChange={(e) => setNewCoverPax(Number(e.target.value))}
                        className="rounded-xl border border-[#E8DEC8] bg-white px-2.5 py-1.5 text-xs font-bold"
                      />
                      <select
                        aria-label="Cover Building"
                        value={newCoverBldg}
                        onChange={(e) => setNewCoverBldg(Number(e.target.value))}
                        className="rounded-xl border border-[#E8DEC8] bg-white px-2.5 py-1.5 text-xs font-bold"
                      >
                        {state.buildings.map((b) => (
                          <option key={b.buildingNo} value={b.buildingNo}>
                            Bldg #{String(b.buildingNo).padStart(2, '0')}
                          </option>
                        ))}
                      </select>
                      <input
                        type="date"
                        aria-label="Arrival Date"
                        value={newCoverArr}
                        onChange={(e) => setNewCoverArr(e.target.value)}
                        className="rounded-xl border border-[#E8DEC8] bg-white px-2 py-1.5 text-xs font-bold"
                      />
                      <div className="flex gap-1.5">
                        <input
                          type="date"
                          aria-label="Departure Date"
                          value={newCoverDep}
                          onChange={(e) => setNewCoverDep(e.target.value)}
                          className="flex-1 rounded-xl border border-[#E8DEC8] bg-white px-2 py-1.5 text-xs font-bold"
                        />
                        <button
                          type="submit"
                          className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-extrabold text-white"
                        >
                          Save
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#240436] text-[#FBBF24]">
                        <tr>
                          <th className="px-3 py-2.5">Cover ID</th>
                          <th className="px-3 py-2.5">Head Pilgrim (Pax)</th>
                          <th className="px-3 py-2.5">Building</th>
                          <th className="px-3 py-2.5">Dates (Arr → Dep)</th>
                          <th className="px-3 py-2.5">Buffet Status</th>
                          <th className="px-3 py-2.5">Payment</th>
                          <th className="px-3 py-2.5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E8DEC8] bg-white">
                        {filteredCovers.map((c) => {
                          const coverStatus = getCoverDateStatus(c, todayStr);
                          return (
                          <tr key={c.coverId}>
                            <th className="whitespace-nowrap px-3 py-2.5 font-extrabold text-[#240436]">{c.coverId}</th>
                            <td className="px-3 py-2.5 font-semibold">{c.headName} ({c.groupSize} Pax)</td>
                            <td className="whitespace-nowrap px-3 py-2.5 font-bold">Bldg #{String(c.buildingNo).padStart(2, '0')}</td>
                            <td className="whitespace-nowrap px-3 py-2.5 text-[11px] text-slate-600">
                              {c.arrivalDate || '—'} → {c.departureDate || '—'}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2.5">
                              <button
                                type="button"
                                onClick={() =>
                                  dispatchAction({
                                    type: 'TOGGLE_COVER_AWAY',
                                    coverId: c.coverId,
                                    awayMadinah: !c.awayMadinah,
                                  })
                                }
                                className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                  coverStatus === 'In Madinah / Ziyarat'
                                    ? 'bg-amber-100 text-amber-950'
                                    : coverStatus === 'Upcoming'
                                    ? 'bg-sky-100 text-sky-900'
                                    : coverStatus === 'Departed'
                                    ? 'bg-slate-200 text-slate-700'
                                    : 'bg-emerald-100 text-emerald-900'
                                }`}
                              >
                                {coverStatus === 'In Madinah / Ziyarat'
                                  ? '✈️ In Madinah / Ziyarat'
                                  : coverStatus === 'Upcoming'
                                  ? '🗓️ Upcoming'
                                  : coverStatus === 'Departed'
                                  ? '✓ Departed'
                                  : '🟢 In Azizia'}
                              </button>
                            </td>
                            <td className="whitespace-nowrap px-3 py-2.5">
                              <button
                                type="button"
                                onClick={() =>
                                  dispatchAction({
                                    type: 'UPDATE_COVER_PACKAGE',
                                    coverId: c.coverId,
                                    paymentStatus: c.paymentStatus === 'Paid' ? '50% Advance' : 'Paid',
                                  })
                                }
                                className="whitespace-nowrap rounded-full bg-[#F4EFE6] px-2.5 py-0.5 font-bold"
                              >
                                {c.paymentStatus}
                              </button>
                            </td>
                            <td className="whitespace-nowrap px-3 py-2.5 text-right">
                              <button
                                type="button"
                                aria-label={`Delete ${c.coverId}`}
                                onClick={() =>
                                  dispatchAction({ type: 'DELETE_COVER_PACKAGE', coverId: c.coverId })
                                }
                                className="rounded-lg bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* TAB 5: STAFF LIVE GPS TRACKING MAP (GOOGLE MAPS) */}
          {activeTab === 'gps' && <AdminLiveGpsMap onToast={showToast} />}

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

          {/* TAB 7: 1-CLICK DAILY ADMIN EXECUTIVE & DAY-WISE VARIANCE REPORT (/admin?tab=reports) */}
          {activeTab === 'reports' && (() => {
            const report = compileDailyExecutiveReport(state, reportDate);
            const variance = computeDayWiseVarianceReport({
              buildings: state.buildings,
              inventory: state.inventory,
              simpleAlerts,
              dateStr: reportDate,
              mealFilter: varianceMealFilter,
              ratios: state.paxRatios ?? DEFAULT_PAX_RATIOS,
            });
            const varianceWhatsApp = formatVarianceWhatsAppSummary(variance);
            const whatsappText = formatExecutiveWhatsAppReport(report, cmsDraft.brandName);
            const todayIso = new Date().toISOString().slice(0, 10);
            const yesterdayDateObj = new Date(`${todayIso}T00:00:00Z`);
            yesterdayDateObj.setUTCDate(yesterdayDateObj.getUTCDate() - 1);
            const yesterdayIso = yesterdayDateObj.toISOString().slice(0, 10);

            const filteredVarianceRows = variance.rows.filter((r) => {
              if (varianceStatusFilter === 'ALL') return true;
              return r.status === varianceStatusFilter;
            });

            return (
              <div className="space-y-6">
                {/* Report Header, Date Picker, Meal Filter & 3 One-Tap Export Controls */}
                <div className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-3xl border-2 border-[#240436] p-5">
                  <div>
                    <span className="rounded-full bg-[#FBBF24] px-2.5 py-0.5 text-[10px] font-extrabold text-[#160222]">
                      {cmsDraft.brandName.toUpperCase()} • DIRECT BUFFET VARIANCE REPORT
                    </span>
                    <h2 className="mt-1 font-serif-display text-xl font-extrabold text-[#240436]">
                      Automated Day-Wise Shortage &amp; Excess Report
                    </h2>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setReportDate(todayIso)}
                      className={`rounded-xl px-2.5 py-1.5 text-xs font-extrabold ${
                        reportDate === todayIso ? 'bg-[#240436] text-[#FBBF24]' : 'border border-[#E8DEC8] bg-white text-[#240436]'
                      }`}
                    >
                      Today
                    </button>
                    <button
                      type="button"
                      onClick={() => setReportDate(yesterdayIso)}
                      className={`rounded-xl px-2.5 py-1.5 text-xs font-extrabold ${
                        reportDate === yesterdayIso ? 'bg-[#240436] text-[#FBBF24]' : 'border border-[#E8DEC8] bg-white text-[#240436]'
                      }`}
                    >
                      Yesterday
                    </button>
                    <input
                      type="date"
                      aria-label="Report Date"
                      value={reportDate}
                      onChange={(e) => setReportDate(e.target.value)}
                      className="rounded-xl border border-[#E8DEC8] bg-white px-3 py-1.5 text-xs font-bold"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        await exportVarianceReportXlsx(variance);
                        showToast(`Exported Excel (.xlsx) variance report for ${reportDate}`);
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-extrabold text-white hover:bg-emerald-700"
                    >
                      <Download className="h-4 w-4" />
                      📊 Export Excel (.xlsx)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (typeof window !== 'undefined') window.print();
                      }}
                      className="rounded-xl bg-[#FBBF24] px-3 py-2 text-xs font-extrabold text-[#160222]"
                    >
                      🖨️ Print / Save PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (typeof navigator !== 'undefined' && navigator.clipboard) {
                          navigator.clipboard.writeText(varianceWhatsApp).catch(() => {});
                        }
                        showToast('Copied Day-Wise WhatsApp Variance Summary!');
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#240436] px-3 py-2 text-xs font-extrabold text-[#FBBF24]"
                    >
                      <MessageCircle className="h-4 w-4" />
                      📲 Copy WhatsApp Summary
                    </button>
                  </div>
                </div>

                {/* Meal Filter + 4 Top Summary Cards */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {(['Full Day', 'Breakfast', 'Lunch', 'Dinner'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setVarianceMealFilter(m)}
                        className={`rounded-full px-3.5 py-1.5 text-xs font-extrabold transition ${
                          varianceMealFilter === m
                            ? 'bg-[#240436] text-[#FBBF24]'
                            : 'border border-[#E8DEC8] bg-white text-[#240436]'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: 'ALL' as const, label: 'All 30' },
                        { id: 'SHORTAGE' as const, label: `Shortage Only (${variance.shortageBuildingCount})` },
                        { id: 'EXCESS' as const, label: `Excess Only (${variance.excessBuildingCount})` },
                        { id: 'BALANCED' as const, label: 'Balanced' },
                      ]
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setVarianceStatusFilter(f.id)}
                        className={`rounded-full px-3 py-1 text-[11px] font-extrabold ${
                          varianceStatusFilter === f.id
                            ? 'bg-[#FBBF24] text-[#160222]'
                            : 'border border-[#E8DEC8] bg-white text-[#240436]'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 4 Top Summary Cards */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="glass-card rounded-2xl p-4">
                    <p className="text-[11px] font-bold text-[#531274]">Total Dispatched (Pax)</p>
                    <p className="font-serif-display text-2xl font-extrabold text-[#240436]">
                      {variance.totalDispatchedPax.toLocaleString()}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-red-300 bg-red-50 p-4">
                    <p className="text-[11px] font-bold text-red-700">Total Shortage (+Pax)</p>
                    <p className="font-serif-display text-2xl font-extrabold text-red-700">
                      +{variance.totalShortagePax.toLocaleString()}
                    </p>
                    <p className="text-[10px] font-bold text-red-800">
                      {variance.shortageBuildingCount} Building(s)
                    </p>
                  </div>
                  <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4">
                    <p className="text-[11px] font-bold text-amber-900">Total Excess / Leftover</p>
                    <p className="font-serif-display text-2xl font-extrabold text-amber-900">
                      -{variance.totalExcessPax.toLocaleString()}
                    </p>
                    <p className="text-[10px] font-bold text-amber-900">
                      {variance.overallWastagePct.toFixed(1)}% Wastage
                    </p>
                  </div>
                  <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4">
                    <p className="text-[11px] font-bold text-emerald-800">Net Actual Consumed (Pax)</p>
                    <p className="font-serif-display text-2xl font-extrabold text-emerald-800">
                      {variance.netActualConsumedPax.toLocaleString()}
                    </p>
                  </div>
                </div>

                {/* Exception-First 30-Building Variance Table */}
                <div className="table-wrapper glass-card rounded-3xl p-2">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#240436] text-[#FBBF24]">
                      <tr>
                        <th className="px-3 py-3">Building</th>
                        <th className="px-3 py-3">Active Hajjis</th>
                        <th className="px-3 py-3">Dispatched (Pax)</th>
                        <th className="px-3 py-3">Shortage (+Pax)</th>
                        <th className="px-3 py-3">Excess / Leftover (-Pax)</th>
                        <th className="px-3 py-3">Actual Consumed</th>
                        <th className="px-3 py-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E8DEC8] bg-white">
                      {filteredVarianceRows.map((r) => (
                        <tr key={r.buildingNo} className="hover:bg-[#FAF8F5]">
                          <th className="whitespace-nowrap px-3 py-2.5 font-extrabold text-[#240436]">
                            Bldg #{String(r.buildingNo).padStart(2, '0')}
                          </th>
                          <td className="px-3 py-2.5">{r.activeHajjis}</td>
                          <td className="px-3 py-2.5 font-bold">{r.dispatchedPax} Pax</td>
                          <td className="px-3 py-2.5 font-extrabold text-red-700">
                            {r.shortagePax > 0 ? `+${r.shortagePax} Pax` : '0'}
                          </td>
                          <td className="px-3 py-2.5 font-extrabold text-amber-800">
                            {r.excessLeftoverPax > 0 ? `-${r.excessLeftoverPax} Pax (${r.wastagePct}%)` : '0'}
                          </td>
                          <td className="px-3 py-2.5 font-extrabold text-[#240436]">
                            {r.actualConsumedPax} Pax
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5">
                            {r.status === 'SHORTAGE' ? (
                              <span className="inline-block whitespace-nowrap rounded-full bg-red-100 px-2.5 py-0.5 text-[10px] font-extrabold text-red-800">
                                🔴 Shortage (+{r.shortagePax} Pax)
                              </span>
                            ) : r.status === 'EXCESS' ? (
                              <span className="inline-block whitespace-nowrap rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-950">
                                🟡 Excess (-{r.excessLeftoverPax} Pax)
                              </span>
                            ) : (
                              <span className="inline-block whitespace-nowrap rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-900">
                                🟢 Balanced
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Section 1: Executive Snapshot */}
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="glass-card rounded-2xl p-4">
                    <p className="text-[11px] font-bold text-[#531274]">Total Active Hajjis (30 Bldgs)</p>
                    <p className="font-serif-display text-2xl font-extrabold text-[#240436]">
                      {report.executiveSnapshot.totalActiveHajjis.toLocaleString()}
                    </p>
                  </div>
                  <div className="glass-card rounded-2xl p-4">
                    <p className="text-[11px] font-bold text-[#531274]">Total Meals Dispatched Today</p>
                    <p className="font-serif-display text-2xl font-extrabold text-[#240436]">
                      {report.executiveSnapshot.totalMealsDispatched.toLocaleString()}
                    </p>
                    <p className="text-[10px] font-semibold text-slate-600">
                      B: {report.executiveSnapshot.breakfastPax} • L: {report.executiveSnapshot.lunchPax} • D:{' '}
                      {report.executiveSnapshot.dinnerPax}
                    </p>
                  </div>
                  <div className="glass-card rounded-2xl p-4">
                    <p className="text-[11px] font-bold text-[#531274]">Overall Wastage %</p>
                    <p className="font-serif-display text-2xl font-extrabold text-emerald-700">
                      {variance.overallWastagePct.toFixed(1)}%
                    </p>
                    <div className="mt-1 flex gap-2">
                      <a
                        href={`https://wa.me/?text=${encodeURIComponent(whatsappText)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[10px] font-extrabold text-emerald-700 underline"
                      >
                        Share Full Executive Brief →
                      </a>
                    </div>
                  </div>
                </div>

                {/* Section 2 & 3: Red-Flag Buildings + Emergency Dispatch SLA */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="glass-card space-y-2 rounded-3xl p-5">
                    <h3 className="font-serif-display text-base font-extrabold text-[#240436]">
                      🚩 Red-Flag Buildings
                    </h3>
                    <p className="text-xs font-bold text-red-700">
                      Top Shortage Buildings:{' '}
                      {report.redFlagBuildings.topShortageBuildings.length > 0
                        ? report.redFlagBuildings.topShortageBuildings
                            .map((b) => `Bldg #${b.buildingNo} (${b.alarmsCount} alarms)`)
                            .join(', ')
                        : 'None today'}
                    </p>
                    <p className="text-xs font-bold text-amber-800">
                      High Wastage (&gt;15%):{' '}
                      {report.redFlagBuildings.highWastageBuildings.length > 0
                        ? report.redFlagBuildings.highWastageBuildings
                            .map((b) => `Bldg #${b.buildingNo} (${b.wastePct}%${b.reason ? ` • ${b.reason}` : ''})`)
                            .join(', ')
                        : 'None today'}
                    </p>
                  </div>

                  <div className="glass-card space-y-2 rounded-3xl p-5">
                    <h3 className="font-serif-display text-base font-extrabold text-[#240436]">
                      🚨 Emergency Dispatch SLA
                    </h3>
                    <p className="text-xs font-semibold text-slate-700">
                      Alarms Raised: <strong>{report.emergencySla.totalAlarms}</strong> • Avg Delivery Time:{' '}
                      <strong>{report.emergencySla.avgDeliveryLabel}</strong> • Delayed:{' '}
                      <strong className="text-red-700">{report.emergencySla.delayedCount}</strong>
                    </p>
                    <p className="text-xs font-extrabold text-emerald-800">
                      ⭐ Star Staff of the Day:{' '}
                      {report.emergencySla.starStaff
                        ? `${report.emergencySla.starStaff.name} (${report.emergencySla.starStaff.count} transfers)`
                        : 'No transfers logged yet'}
                    </p>
                  </div>
                </div>

                {/* Section 4: Hajji Review Scorecard + Urgent Follow-Up List */}
                <div className="glass-card space-y-3 rounded-3xl p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-serif-display text-base font-extrabold text-[#240436]">
                      ⭐ Hajji Review Scorecard ({report.reviewScorecard.totalReviews} Reviews)
                    </h3>
                    <div className="flex gap-2 text-xs font-extrabold">
                      <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-emerald-900">
                        A: {report.reviewScorecard.grades.A}
                      </span>
                      <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-blue-900">
                        B: {report.reviewScorecard.grades.B}
                      </span>
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-amber-900">
                        C: {report.reviewScorecard.grades.C}
                      </span>
                      <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-red-900">
                        D: {report.reviewScorecard.grades.D}
                      </span>
                    </div>
                  </div>
                  {report.reviewScorecard.urgentFollowUps.length > 0 ? (
                    <div className="space-y-1.5">
                      <p className="text-xs font-extrabold text-red-700">
                        Urgent Morning Follow-Up List (Grade C &amp; D):
                      </p>
                      {report.reviewScorecard.urgentFollowUps.map((r) => (
                        <div
                          key={r.id}
                          className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs"
                        >
                          <strong>Grade {r.grade}</strong> • Bldg #{String(r.buildingNo).padStart(2, '0')} •{' '}
                          Cover {r.coverId} • <strong>{r.personName}</strong>: {r.description}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs font-semibold text-emerald-700">
                      Zero Grade C/D complaints requiring morning follow-up!
                    </p>
                  )}
                </div>

                {/* Section 5: Tomorrow's Kitchen Indent Preview */}
                <div className="rounded-3xl bg-[#240436] p-5 text-white">
                  <p className="text-xs font-extrabold uppercase text-[#FBBF24]">
                    🍳 Tomorrow&apos;s Kitchen Indent Preview ({report.tomorrowIndentPreview.tomorrowDay} Lunch)
                  </p>
                  <p className="mt-1 font-serif-display text-xl font-extrabold">
                    {report.tomorrowIndentPreview.totalPax.toLocaleString()} Pax •{' '}
                    {report.tomorrowIndentPreview.trays} Trays • {report.tomorrowIndentPreview.degs} Degs •{' '}
                    {report.tomorrowIndentPreview.rotiPackets} Rumali Roti Packets
                  </p>
                </div>
              </div>
            );
          })()}
        </section>
      </div>
    </div>
  );
}
