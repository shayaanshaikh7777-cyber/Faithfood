'use client';

import React, { useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Palette,
  Pin,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { useFaithFood } from '@/context/FaithFoodContext';
import { DAYS_OF_WEEK, MEAL_TYPES } from '@/lib/seedData';
import { CmsConfig, DayOfWeek, MealType, MenuDish, WeeklyMenu } from '@/types/faithfood';

type CmsTab = 'branding' | 'hero' | 'menu' | 'contacts' | 'reviews';

export default function AdminCmsPage() {
  const { state, dispatchAction } = useFaithFood();
  const [activeTab, setActiveTab] = useState<CmsTab>('branding');
  const [cmsDraft, setCmsDraft] = useState<CmsConfig>(state.cms);
  const [menuDraft, setMenuDraft] = useState<WeeklyMenu>(state.menu);
  const [editDay, setEditDay] = useState<DayOfWeek>('Sunday');
  const [editMeal, setEditMeal] = useState<MealType>('Lunch');
  const [newDishName, setNewDishName] = useState('');
  const [newDishDesc, setNewDishDesc] = useState('');
  const [newDishTag, setNewDishTag] = useState<MenuDish['tag']>('Signature');
  const [savedToast, setSavedToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setSavedToast(msg);
    setTimeout(() => setSavedToast(null), 3500);
  };

  const handleSaveCms = async () => {
    const res = await dispatchAction({ type: 'UPDATE_CMS', cms: cmsDraft });
    if (res.ok) {
      showToast(res.offlineQueued ? 'Saved offline — will sync automatically' : 'CMS Branding & Content published live!');
    }
  };

  const handleSaveMenu = async (updatedMenu: WeeklyMenu) => {
    setMenuDraft(updatedMenu);
    const res = await dispatchAction({ type: 'UPDATE_MENU', menu: updatedMenu });
    if (res.ok) {
      showToast('7-Day Menu updated live!');
    }
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCmsDraft((prev) => ({ ...prev, logoUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAddDish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDishName.trim()) return;
    const dish: MenuDish = {
      id: `dish-${Date.now()}`,
      name: newDishName.trim(),
      description: newDishDesc.trim() || undefined,
      tag: newDishTag,
    };
    const nextMenu: WeeklyMenu = {
      ...menuDraft,
      [editDay]: {
        ...menuDraft[editDay],
        [editMeal]: [...menuDraft[editDay][editMeal], dish],
      },
    };
    setNewDishName('');
    setNewDishDesc('');
    await handleSaveMenu(nextMenu);
  };

  const handleDeleteDish = async (dishId: string) => {
    const nextMenu: WeeklyMenu = {
      ...menuDraft,
      [editDay]: {
        ...menuDraft[editDay],
        [editMeal]: menuDraft[editDay][editMeal].filter((d) => d.id !== dishId),
      },
    };
    await handleSaveMenu(nextMenu);
  };

  const tabs: { id: CmsTab; label: string }[] = [
    { id: 'branding', label: 'Logo & Branding' },
    { id: 'hero', label: 'Hero & Banners' },
    { id: 'menu', label: '7-Day Menu Editor' },
    { id: 'contacts', label: 'Offices, Partners & Bank' },
    { id: 'reviews', label: 'Review Moderation' },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-extrabold text-[#3B0A54] sm:text-3xl">
            No-Code Admin CMS Panel
          </h1>
          <p className="text-sm text-slate-600">
            Update logo, colors, headlines, 7-day menu dishes, offices, and moderate Hajji reviews live.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={async () => {
              await dispatchAction({ type: 'RESET_DEMO' });
              showToast('Demo data restored to defaults.');
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Defaults
          </button>
          <button
            type="button"
            onClick={handleSaveCms}
            className="inline-flex items-center gap-2 rounded-xl bg-[#3B0A54] px-5 py-2.5 text-xs font-extrabold text-white shadow-md hover:bg-purple-900"
          >
            <Save className="h-4 w-4 text-amber-300" />
            Publish CMS Changes
          </button>
        </div>
      </div>

      {savedToast && (
        <div
          role="status"
          className="mb-5 flex items-center gap-2 rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-900"
        >
          <CheckCircle2 className="h-5 w-5 text-emerald-600" />
          {savedToast}
        </div>
      )}

      {/* CMS Section Tabs */}
      <div className="mb-6 flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`rounded-xl px-4 py-2.5 text-xs font-bold transition ${
              activeTab === t.id
                ? 'bg-[#3B0A54] text-white shadow-sm'
                : 'bg-white border border-purple-900/15 text-slate-700 hover:bg-purple-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: LOGO & BRANDING */}
      {activeTab === 'branding' && (
        <div className="glass-card grid gap-6 rounded-3xl p-6 lg:grid-cols-2">
          <div className="space-y-4">
            <h2 className="font-heading text-lg font-extrabold text-[#3B0A54]">
              Logo &amp; Theme Palette
            </h2>

            <div>
              <label htmlFor="cms-brand" className="mb-1 block text-xs font-bold text-slate-700">
                Brand Name
              </label>
              <input
                id="cms-brand"
                type="text"
                value={cmsDraft.brandName}
                onChange={(e) => setCmsDraft({ ...cmsDraft, brandName: e.target.value })}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="cms-primary" className="mb-1 flex items-center gap-1 text-xs font-bold text-slate-700">
                  <Palette className="h-3.5 w-3.5" /> Primary Color
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="cms-primary"
                    type="color"
                    value={cmsDraft.primaryColor}
                    onChange={(e) => setCmsDraft({ ...cmsDraft, primaryColor: e.target.value })}
                    className="h-10 w-14 cursor-pointer rounded-lg border border-slate-300"
                  />
                  <span className="text-xs font-mono text-slate-600">{cmsDraft.primaryColor}</span>
                </div>
              </div>

              <div>
                <label htmlFor="cms-accent" className="mb-1 flex items-center gap-1 text-xs font-bold text-slate-700">
                  <Palette className="h-3.5 w-3.5" /> Accent Gold
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="cms-accent"
                    type="color"
                    value={cmsDraft.accentColor}
                    onChange={(e) => setCmsDraft({ ...cmsDraft, accentColor: e.target.value })}
                    className="h-10 w-14 cursor-pointer rounded-lg border border-slate-300"
                  />
                  <span className="text-xs font-mono text-slate-600">{cmsDraft.accentColor}</span>
                </div>
              </div>
            </div>

            <div>
              <label htmlFor="cms-logo-url" className="mb-1 block text-xs font-bold text-slate-700">
                Logo Image URL (or upload PNG/SVG below)
              </label>
              <input
                id="cms-logo-url"
                type="url"
                placeholder="https://example.com/logo.png"
                value={cmsDraft.logoUrl}
                onChange={(e) => setCmsDraft({ ...cmsDraft, logoUrl: e.target.value })}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-purple-100 px-4 py-2.5 text-xs font-bold text-purple-950 hover:bg-purple-200">
                <Upload className="h-4 w-4" />
                Upload PNG / SVG Logo
                <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
              </label>
              {cmsDraft.logoUrl && (
                <button
                  type="button"
                  onClick={() => setCmsDraft({ ...cmsDraft, logoUrl: '' })}
                  className="text-xs font-bold text-rose-600 hover:underline"
                >
                  Remove Uploaded Logo
                </button>
              )}
            </div>
          </div>

          <div className="space-y-4">
            <h3 className="font-heading text-sm font-extrabold text-slate-700">
              Logo Size, Shape &amp; Live Preview
            </h3>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="cms-shape" className="mb-1 block text-xs font-bold text-slate-700">
                  Logo Shape
                </label>
                <select
                  id="cms-shape"
                  value={cmsDraft.logoShape}
                  onChange={(e) =>
                    setCmsDraft({
                      ...cmsDraft,
                      logoShape: e.target.value as CmsConfig['logoShape'],
                    })
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
                >
                  <option value="rounded">Rounded</option>
                  <option value="circle">Circle</option>
                  <option value="square">Square</option>
                </select>
              </div>
              <div>
                <label htmlFor="cms-size" className="mb-1 block text-xs font-bold text-slate-700">
                  Logo Size ({cmsDraft.logoSize}px)
                </label>
                <input
                  id="cms-size"
                  type="range"
                  min={32}
                  max={72}
                  value={cmsDraft.logoSize}
                  onChange={(e) => setCmsDraft({ ...cmsDraft, logoSize: Number(e.target.value) })}
                  className="w-full accent-[#3B0A54]"
                />
              </div>
            </div>

            <div className="flex items-center gap-4 rounded-2xl border border-purple-900/15 bg-white p-6">
              <div
                className={`flex items-center justify-center overflow-hidden shadow-md ${
                  cmsDraft.logoShape === 'circle'
                    ? 'rounded-full'
                    : cmsDraft.logoShape === 'square'
                    ? 'rounded-md'
                    : 'rounded-2xl'
                }`}
                style={{
                  width: `${cmsDraft.logoSize}px`,
                  height: `${cmsDraft.logoSize}px`,
                  background: cmsDraft.logoUrl
                    ? '#ffffff'
                    : `linear-gradient(135deg, ${cmsDraft.primaryColor}, #5B1482)`,
                  border: `2px solid ${cmsDraft.accentColor}`,
                }}
              >
                {cmsDraft.logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={cmsDraft.logoUrl} alt="Preview" className="h-full w-full object-contain" />
                ) : (
                  <span className="font-heading text-sm font-extrabold" style={{ color: cmsDraft.accentColor }}>
                    {cmsDraft.logoText}
                  </span>
                )}
              </div>
              <div>
                <p className="font-heading text-lg font-extrabold" style={{ color: cmsDraft.primaryColor }}>
                  {cmsDraft.brandName}
                </p>
                <p className="text-xs text-slate-500">Live Navbar Emblem Preview</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: HERO & BANNERS */}
      {activeTab === 'hero' && (
        <div className="glass-card space-y-4 rounded-3xl p-6">
          <h2 className="font-heading text-lg font-extrabold text-[#3B0A54]">
            Hero Headlines, Taglines &amp; Ticker
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label htmlFor="hero-headline" className="mb-1 block text-xs font-bold text-slate-700">
                Main Headline
              </label>
              <input
                id="hero-headline"
                type="text"
                value={cmsDraft.heroHeadline}
                onChange={(e) => setCmsDraft({ ...cmsDraft, heroHeadline: e.target.value })}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="hero-badge" className="mb-1 block text-xs font-bold text-slate-700">
                Operational Live Badge
              </label>
              <input
                id="hero-badge"
                type="text"
                value={cmsDraft.heroBadgeText}
                onChange={(e) => setCmsDraft({ ...cmsDraft, heroBadgeText: e.target.value })}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="hero-tagline" className="mb-1 block text-xs font-bold text-slate-700">
              Primary Tagline
            </label>
            <textarea
              id="hero-tagline"
              rows={2}
              value={cmsDraft.heroTagline}
              onChange={(e) => setCmsDraft({ ...cmsDraft, heroTagline: e.target.value })}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label htmlFor="hero-ticker" className="mb-1 block text-xs font-bold text-slate-700">
              Top Announcement Ticker
            </label>
            <input
              id="hero-ticker"
              type="text"
              value={cmsDraft.announcementTicker}
              onChange={(e) => setCmsDraft({ ...cmsDraft, announcementTicker: e.target.value })}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label htmlFor="hero-promo" className="mb-1 flex items-center gap-1 text-xs font-bold text-slate-700">
              <ImageIcon className="h-3.5 w-3.5" /> Hero Promo Image URL (Optional)
            </label>
            <input
              id="hero-promo"
              type="url"
              placeholder="https://..."
              value={cmsDraft.heroPromoImageUrl}
              onChange={(e) => setCmsDraft({ ...cmsDraft, heroPromoImageUrl: e.target.value })}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
            />
          </div>
        </div>
      )}

      {/* TAB 3: 7-DAY MENU EDITOR */}
      {activeTab === 'menu' && (
        <div className="glass-card space-y-6 rounded-3xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="font-heading text-lg font-extrabold text-[#3B0A54]">
              7-Day Menu Editor
            </h2>
            <div className="flex flex-wrap gap-2">
              <select
                aria-label="Select Day"
                value={editDay}
                onChange={(e) => setEditDay(e.target.value as DayOfWeek)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
              >
                {DAYS_OF_WEEK.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <select
                aria-label="Select Meal"
                value={editMeal}
                onChange={(e) => setEditMeal(e.target.value as MealType)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
              >
                {MEAL_TYPES.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Add New Dish Form */}
          <form onSubmit={handleAddDish} className="grid gap-3 rounded-2xl bg-purple-50 p-4 sm:grid-cols-12">
            <input
              type="text"
              required
              placeholder="Dish Name (e.g., Hyderabadi Haleem)"
              value={newDishName}
              onChange={(e) => setNewDishName(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm sm:col-span-4"
            />
            <input
              type="text"
              placeholder="Short description (optional)"
              value={newDishDesc}
              onChange={(e) => setNewDishDesc(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm sm:col-span-4"
            />
            <select
              aria-label="Dish Tag"
              value={newDishTag}
              onChange={(e) => setNewDishTag(e.target.value as MenuDish['tag'])}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm sm:col-span-2"
            >
              <option value="Signature">Signature</option>
              <option value="High Protein">High Protein</option>
              <option value="Light">Light</option>
              <option value="Beverage">Beverage</option>
            </select>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#3B0A54] px-4 py-2 text-xs font-bold text-white hover:bg-purple-900 sm:col-span-2"
            >
              <Plus className="h-4 w-4" />
              Add Dish
            </button>
          </form>

          {/* Existing Dishes List */}
          <div className="space-y-2">
            {menuDraft[editDay][editMeal].map((dish) => (
              <div
                key={dish.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-purple-900/10 bg-white px-4 py-3"
              >
                <div>
                  <p className="font-heading text-sm font-bold text-slate-900">{dish.name}</p>
                  {dish.description && <p className="text-xs text-slate-500">{dish.description}</p>}
                </div>
                <div className="flex items-center gap-2">
                  {dish.tag && (
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-900">
                      {dish.tag}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDeleteDish(dish.id)}
                    aria-label={`Delete ${dish.name}`}
                    className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: OFFICES, CONTACTS & BANK */}
      {activeTab === 'contacts' && (
        <div className="glass-card space-y-5 rounded-3xl p-6">
          <h2 className="font-heading text-lg font-extrabold text-[#3B0A54]">
            Offices, Contacts &amp; Bank Details
          </h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="cms-email" className="mb-1 block text-xs font-bold text-slate-700">
                Official Email
              </label>
              <input
                id="cms-email"
                type="email"
                value={cmsDraft.email}
                onChange={(e) => setCmsDraft({ ...cmsDraft, email: e.target.value })}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="cms-web" className="mb-1 block text-xs font-bold text-slate-700">
                Website
              </label>
              <input
                id="cms-web"
                type="text"
                value={cmsDraft.website}
                onChange={(e) => setCmsDraft({ ...cmsDraft, website: e.target.value })}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {cmsDraft.offices.map((office, idx) => (
              <div key={office.id} className="space-y-2 rounded-2xl border border-purple-900/10 bg-white p-4">
                <p className="font-heading text-sm font-bold text-[#3B0A54]">{office.label}</p>
                <textarea
                  rows={3}
                  value={office.address}
                  onChange={(e) => {
                    const next = [...cmsDraft.offices];
                    next[idx] = { ...office, address: e.target.value };
                    setCmsDraft({ ...cmsDraft, offices: next });
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  value={office.phone}
                  onChange={(e) => {
                    const next = [...cmsDraft.offices];
                    next[idx] = { ...office, phone: e.target.value };
                    setCmsDraft({ ...cmsDraft, offices: next });
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
            ))}
          </div>

          <div className="grid gap-3 rounded-2xl bg-purple-50 p-4 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-700">Bank Name</label>
              <input
                type="text"
                value={cmsDraft.bankDetails.bankName}
                onChange={(e) =>
                  setCmsDraft({
                    ...cmsDraft,
                    bankDetails: { ...cmsDraft.bankDetails, bankName: e.target.value },
                  })
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-700">Account Name</label>
              <input
                type="text"
                value={cmsDraft.bankDetails.accountName}
                onChange={(e) =>
                  setCmsDraft({
                    ...cmsDraft,
                    bankDetails: { ...cmsDraft.bankDetails, accountName: e.target.value },
                  })
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-700">Account Number</label>
              <input
                type="text"
                value={cmsDraft.bankDetails.accountNumber}
                onChange={(e) =>
                  setCmsDraft({
                    ...cmsDraft,
                    bankDetails: { ...cmsDraft.bankDetails, accountNumber: e.target.value },
                  })
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-700">IFSC / IBAN</label>
              <input
                type="text"
                value={cmsDraft.bankDetails.ifscOrIban}
                onChange={(e) =>
                  setCmsDraft({
                    ...cmsDraft,
                    bankDetails: { ...cmsDraft.bankDetails, ifscOrIban: e.target.value },
                  })
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: REVIEW MODERATION */}
      {activeTab === 'reviews' && (
        <div className="glass-card space-y-4 rounded-3xl p-6">
          <h2 className="font-heading text-lg font-extrabold text-[#3B0A54]">
            Hajji Review Moderation ({state.reviews.length} Total)
          </h2>
          <div className="space-y-3">
            {state.reviews.map((rev) => (
              <div
                key={rev.id}
                className={`flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-4 ${
                  rev.hidden ? 'border-slate-200 bg-slate-100 opacity-60' : 'border-purple-900/10 bg-white'
                }`}
              >
                <div className="max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-heading font-extrabold text-[#3B0A54]">{rev.personName}</span>
                    <span className="rounded bg-purple-100 px-2 py-0.5 font-bold text-purple-900">
                      Bldg #{rev.buildingNo}
                    </span>
                    <span className="rounded bg-amber-100 px-2 py-0.5 font-bold text-amber-950">
                      {rev.coverId}
                    </span>
                    <span className="rounded bg-slate-100 px-2 py-0.5 font-bold">Grade {rev.grade}</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-700">{rev.description}</p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      dispatchAction({ type: 'MODERATE_REVIEW', reviewId: rev.id, pinned: !rev.pinned })
                    }
                    className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold ${
                      rev.pinned ? 'bg-amber-400 text-purple-950' : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    <Pin className="h-3.5 w-3.5" />
                    {rev.pinned ? 'Pinned' : 'Pin'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      dispatchAction({ type: 'MODERATE_REVIEW', reviewId: rev.id, hidden: !rev.hidden })
                    }
                    className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold ${
                      rev.hidden ? 'bg-rose-600 text-white' : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {rev.hidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                    {rev.hidden ? 'Unhide' : 'Hide'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
