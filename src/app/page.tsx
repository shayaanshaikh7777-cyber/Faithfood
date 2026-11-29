'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  Award,
  Building2,
  CalendarDays,
  ChefHat,
  Clock,
  Globe,
  Info,
  Mail,
  MapPin,
  MessageSquareHeart,
  Phone,
  Pin,
  QrCode,
  ShieldCheck,
  Sparkles,
  Utensils,
} from 'lucide-react';
import { useFaithFood } from '@/context/FaithFoodContext';
import { DAYS_OF_WEEK, getCurrentDayName, getCurrentMealType, MEAL_TYPES } from '@/lib/seedData';
import { DayOfWeek, MealType, ReviewGrade, ReviewLanguage } from '@/types/faithfood';
import { TiltCard3D } from '@/components/TiltCard3D';

const GRADE_STYLE: Record<ReviewGrade, { bg: string; label: string }> = {
  A: { bg: 'bg-emerald-100 text-emerald-900 border-emerald-300', label: 'A • Excellent' },
  B: { bg: 'bg-sky-100 text-sky-900 border-sky-300', label: 'B • Good' },
  C: { bg: 'bg-amber-100 text-amber-900 border-amber-300', label: 'C • Average' },
  D: { bg: 'bg-rose-100 text-rose-900 border-rose-300', label: 'D • Can Do Better' },
};

const LANG_LABEL: Record<ReviewLanguage, string> = {
  en: 'English',
  hi: 'हिन्दी',
  ur: 'اردو',
  ar: 'العربية',
};

export default function HomePage() {
  const { state } = useFaithFood();
  const { cms, menu, reviews, buildings } = state;

  const [selectedDay, setSelectedDay] = useState<DayOfWeek>('Sunday');
  const [selectedMeal, setSelectedMeal] = useState<MealType>('Lunch');
  const [gradeFilter, setGradeFilter] = useState<ReviewGrade | 'ALL'>('ALL');

  useEffect(() => {
    Promise.resolve().then(() => {
      setSelectedDay(getCurrentDayName());
      setSelectedMeal(getCurrentMealType());
    });
  }, []);

  const visibleReviews = reviews
    .filter((r) => !r.hidden)
    .filter((r) => (gradeFilter === 'ALL' ? true : r.grade === gradeFilter))
    .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));

  const totalHajjis = buildings.reduce((sum, b) => sum + b.activeHajjis, 0);
  const currentDishes = menu[selectedDay]?.[selectedMeal] || [];

  return (
    <div className="min-h-screen bg-[#FAFAFC]">
      {/* 3D HERO SECTION */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#3B0A54] via-[#4D106D] to-[#240436] text-white">
        {/* Ambient 3D Glow Orbs */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-amber-400/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 right-0 h-96 w-96 rounded-full bg-fuchsia-400/15 blur-3xl"
        />

        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:py-20">
          {/* Left Hero Copy */}
          <div className="space-y-6 lg:col-span-7">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45 }}
              className="inline-flex items-center gap-2 rounded-full border border-amber-400/40 bg-amber-400/15 px-4 py-1.5 text-xs font-bold text-amber-200 backdrop-blur-md"
            >
              <span className="h-2 w-2 animate-ping rounded-full bg-amber-400" />
              {cms.heroBadgeText}
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.05 }}
              className="font-heading text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl"
            >
              {cms.heroHeadline}
            </motion.h1>

            <p className="max-w-2xl text-base leading-relaxed text-purple-100 sm:text-lg">
              {cms.heroTagline}
            </p>
            <p className="max-w-2xl text-sm italic text-amber-200/90">
              &ldquo;{cms.secondaryTagline}&rdquo;
            </p>

            {/* Trust Metrics */}
            <div className="grid grid-cols-3 gap-3 pt-2 sm:max-w-lg">
              <div className="rounded-2xl border border-white/15 bg-white/10 p-3.5 backdrop-blur-md">
                <Building2 className="mb-1 h-5 w-5 text-amber-300" />
                <p className="font-heading text-xl font-extrabold">30 Buildings</p>
                <p className="text-[11px] text-purple-200">Azizia, Makkah</p>
              </div>
              <div className="rounded-2xl border border-white/15 bg-white/10 p-3.5 backdrop-blur-md">
                <Clock className="mb-1 h-5 w-5 text-amber-300" />
                <p className="font-heading text-xl font-extrabold">35–45 Days</p>
                <p className="text-[11px] text-purple-200">Continuous Service</p>
              </div>
              <div className="rounded-2xl border border-white/15 bg-white/10 p-3.5 backdrop-blur-md">
                <ChefHat className="mb-1 h-5 w-5 text-amber-300" />
                <p className="font-heading text-xl font-extrabold">State Chefs</p>
                <p className="text-[11px] text-purple-200">{totalHajjis.toLocaleString()} Hujjaj</p>
              </div>
            </div>

            {/* CTAs */}
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                href="/review?sup=SUP01"
                className="inline-flex items-center gap-2 rounded-2xl bg-[#F59E0B] px-6 py-3.5 text-sm font-extrabold text-purple-950 shadow-xl transition hover:scale-[1.02] hover:bg-amber-400"
              >
                <QrCode className="h-5 w-5" />
                Scan / Give Hajji Review
              </Link>
              <Link
                href="/operations"
                className="inline-flex items-center gap-2 rounded-2xl border border-white/25 bg-white/10 px-6 py-3.5 text-sm font-bold text-white backdrop-blur-md transition hover:bg-white/20"
              >
                <ShieldCheck className="h-5 w-5 text-amber-300" />
                Staff &amp; Admin Operations
              </Link>
            </div>
          </div>

          {/* Right 3D Floating Tiffin Showcase Card */}
          <div className="lg:col-span-5" style={{ perspective: 1100 }}>
            <TiltCard3D>
              <motion.div
                animate={{ y: [0, -8, 0] }}
                transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
                className="relative rounded-3xl border border-white/20 bg-white/12 p-6 shadow-2xl backdrop-blur-xl"
              >
                <div className="mb-4 flex items-center justify-between">
                  <span className="rounded-full bg-amber-400 px-3 py-1 text-xs font-extrabold text-purple-950">
                    Royal Pilgrim Kit
                  </span>
                  <span className="text-xs font-semibold text-purple-200">{cms.credentialRef}</span>
                </div>

                {cms.heroPromoImageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={cms.heroPromoImageUrl}
                    alt="Faith Food Royal Tiffin"
                    className="mb-4 h-48 w-full rounded-2xl object-cover shadow-lg"
                  />
                ) : (
                  <div className="mb-5 grid grid-cols-2 gap-3 rounded-2xl border border-amber-300/30 bg-gradient-to-br from-purple-950/70 to-purple-900/50 p-4">
                    <div className="rounded-xl bg-white/10 p-3 text-center">
                      <Utensils className="mx-auto mb-1.5 h-6 w-6 text-amber-300" />
                      <p className="text-xs font-bold text-white">Compartment 1 &amp; 2</p>
                      <p className="text-[11px] text-purple-200">Hot Biryani / Curry</p>
                    </div>
                    <div className="rounded-xl bg-white/10 p-3 text-center">
                      <Sparkles className="mx-auto mb-1.5 h-6 w-6 text-amber-300" />
                      <p className="text-xs font-bold text-white">Compartment 3 &amp; 4</p>
                      <p className="text-[11px] text-purple-200">Rumali Roti &amp; Dal</p>
                    </div>
                    <div className="col-span-2 flex items-center justify-between rounded-xl bg-amber-400/20 px-4 py-2.5">
                      <span className="text-xs font-bold text-amber-200">
                        + Insulated Water Flask Included
                      </span>
                      <span className="rounded-full bg-emerald-500 px-2.5 py-0.5 text-[10px] font-extrabold text-white">
                        HYGIENIC
                      </span>
                    </div>
                  </div>
                )}

                <h2 className="font-heading text-lg font-extrabold text-white">
                  {cms.tiffinFeatureText}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-purple-100">
                  {cms.heroSubheadline}
                </p>
              </motion.div>
            </TiltCard3D>
          </div>
        </div>
      </section>

      {/* 7-DAY INTERACTIVE MEAL MENU EXPLORER */}
      <section id="menu" className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-purple-100 px-3 py-1 text-xs font-bold text-purple-900">
              <CalendarDays className="h-3.5 w-3.5" />
              Weekly Catering Schedule
            </span>
            <h2 className="mt-2 font-heading text-2xl font-extrabold text-[#3B0A54] sm:text-3xl">
              7-Day Authentic Indian Hajj Menu
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Prepared fresh by regional Indian master chefs in licensed Makkah central kitchens.
            </p>
          </div>
          <Link
            href="/admin/cms"
            className="text-xs font-bold text-[#3B0A54] underline decoration-amber-500 underline-offset-4 hover:text-purple-700"
          >
            Edit Dishes in Admin CMS →
          </Link>
        </div>

        {/* Mina / Arafat 5-Day Exclusion Notice Banner */}
        <div
          role="note"
          className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950 shadow-sm"
        >
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <p className="text-xs font-medium leading-relaxed sm:text-sm">{cms.minaPauseNotice}</p>
        </div>

        {/* Day Selector (Sunday to Saturday) */}
        <div className="mb-5 flex flex-wrap gap-2" role="tablist" aria-label="Days of the week">
          {DAYS_OF_WEEK.map((day) => {
            const active = day === selectedDay;
            return (
              <button
                key={day}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedDay(day)}
                className={`rounded-xl px-4 py-2.5 text-xs font-bold transition-all sm:text-sm ${
                  active
                    ? 'bg-[#3B0A54] text-white shadow-md scale-[1.02]'
                    : 'bg-white text-slate-700 border border-purple-900/10 hover:bg-purple-50'
                }`}
              >
                {day}
              </button>
            );
          })}
        </div>

        {/* Meal Type Tabs */}
        <div className="mb-6 flex flex-wrap gap-2" role="tablist" aria-label="Meal types">
          {MEAL_TYPES.map((meal) => {
            const active = meal === selectedMeal;
            return (
              <button
                key={meal}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedMeal(meal)}
                className={`rounded-full px-4 py-2 text-xs font-bold transition-all ${
                  active
                    ? 'bg-[#F59E0B] text-purple-950 shadow-sm'
                    : 'bg-purple-50 text-purple-900 hover:bg-purple-100'
                }`}
              >
                {meal}
              </button>
            );
          })}
        </div>

        {/* Dish Cards */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {currentDishes.map((dish) => (
            <TiltCard3D key={dish.id} className="glass-card rounded-2xl p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-purple-100 text-[#3B0A54]">
                  <Utensils className="h-5 w-5" />
                </div>
                {dish.tag && (
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                    {dish.tag}
                  </span>
                )}
              </div>
              <h3 className="mt-3 font-heading text-lg font-bold text-slate-900">{dish.name}</h3>
              {dish.description && (
                <p className="mt-1 text-xs leading-relaxed text-slate-600">{dish.description}</p>
              )}
              <p className="mt-3 text-[11px] font-semibold text-purple-800">
                {selectedDay} • {selectedMeal}
              </p>
            </TiltCard3D>
          ))}
        </div>
      </section>

      {/* VERIFIED SAUDI PARTNERS, LEADERSHIP & CREDIBILITY */}
      <section id="partners" className="border-y border-purple-900/10 bg-white py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="mb-8 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">
              <Award className="h-3.5 w-3.5" />
              Official Credentials &amp; Saudi Partners
            </span>
            <h2 className="mt-2 font-heading text-2xl font-extrabold text-[#3B0A54] sm:text-3xl">
              Trusted Across India &amp; Kingdom of Saudi Arabia
            </h2>
            <p className="mt-1 text-sm text-slate-600">{cms.credentialRef}</p>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Saudi Partners */}
            <div className="space-y-4">
              <h3 className="font-heading text-sm font-extrabold uppercase tracking-wider text-slate-500">
                Verified Saudi Partners (Hajj 2026)
              </h3>
              {cms.partners.map((partner) => (
                <div
                  key={partner.id}
                  className="glass-card flex items-start justify-between gap-4 rounded-2xl p-5"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="font-heading text-base font-extrabold text-[#3B0A54]">
                        {partner.name}
                      </h4>
                      {partner.verified && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-800">
                          <ShieldCheck className="h-3 w-3" />
                          Verified
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs font-medium text-slate-700">{partner.role}</p>
                    <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                      <MapPin className="h-3.5 w-3.5 text-amber-600" />
                      {partner.city}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {/* Leadership & Team */}
            <div className="space-y-4">
              <h3 className="font-heading text-sm font-extrabold uppercase tracking-wider text-slate-500">
                Directors &amp; Operations Leadership
              </h3>
              <div className="grid gap-3 sm:grid-cols-2">
                {cms.team.map((member) => (
                  <div key={member.id} className="glass-card rounded-2xl p-4">
                    {member.badge && (
                      <span className="inline-block rounded-full bg-purple-100 px-2.5 py-0.5 text-[10px] font-bold text-purple-900">
                        {member.badge}
                      </span>
                    )}
                    <h4 className="mt-2 font-heading text-sm font-extrabold text-slate-900">
                      {member.name}
                    </h4>
                    <p className="mt-0.5 text-xs text-slate-600">{member.role}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* LIVE HAJJI REVIEW WALL */}
      <section id="reviews" className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-purple-100 px-3 py-1 text-xs font-bold text-purple-900">
              <MessageSquareHeart className="h-3.5 w-3.5" />
              Verified Pilgrim Feedback
            </span>
            <h2 className="mt-2 font-heading text-2xl font-extrabold text-[#3B0A54] sm:text-3xl">
              Live Hajji Review Wall ({visibleReviews.length})
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Every pilgrim in a Cover ID gets an individual verified review card.
            </p>
          </div>

          {/* Grade Filter */}
          <div className="flex flex-wrap items-center gap-2">
            {(['ALL', 'A', 'B', 'C', 'D'] as const).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGradeFilter(g)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                  gradeFilter === g
                    ? 'bg-[#3B0A54] text-white'
                    : 'bg-white border border-purple-900/15 text-slate-700 hover:bg-purple-50'
                }`}
              >
                {g === 'ALL' ? 'All Grades' : `Grade ${g}`}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {visibleReviews.map((rev) => {
            const gradeStyle = GRADE_STYLE[rev.grade];
            const langFont =
              rev.language === 'ur'
                ? 'font-urdu text-right'
                : rev.language === 'ar'
                ? 'font-arabic text-right'
                : rev.language === 'hi'
                ? 'font-hindi'
                : '';
            const isRtl = rev.language === 'ur' || rev.language === 'ar';

            return (
              <article
                key={rev.id}
                className={`glass-card flex flex-col justify-between rounded-2xl p-5 ${
                  rev.pinned ? 'ring-2 ring-amber-400' : ''
                }`}
              >
                <div>
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-extrabold ${gradeStyle.bg}`}
                    >
                      {gradeStyle.label}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {rev.pinned && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                          <Pin className="h-3 w-3" />
                          Featured
                        </span>
                      )}
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                        {LANG_LABEL[rev.language]}
                      </span>
                    </div>
                  </div>

                  <p
                    dir={isRtl ? 'rtl' : 'ltr'}
                    className={`text-sm leading-relaxed text-slate-800 ${langFont}`}
                  >
                    &ldquo;{rev.description}&rdquo;
                  </p>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-purple-900/10 pt-3 text-xs">
                  <div>
                    <p className="font-heading font-extrabold text-[#3B0A54]">{rev.personName}</p>
                    <p className="text-[11px] text-slate-500">
                      {rev.mealType} • Person {rev.personIndex} of {rev.totalPersonsInCover}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="rounded-lg bg-purple-100 px-2 py-1 text-[11px] font-bold text-purple-900">
                      Bldg #{rev.buildingNo}
                    </span>
                    <span className="rounded-lg bg-amber-100 px-2 py-1 text-[11px] font-bold text-amber-950">
                      {rev.coverId}
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* OFFICES & FOOTER */}
      <footer className="bg-[#240436] py-12 text-purple-100">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 sm:px-6 md:grid-cols-3">
          <div>
            <h3 className="font-heading text-lg font-extrabold text-white">{cms.brandName}</h3>
            <p className="mt-2 text-xs leading-relaxed text-purple-200">{cms.heroTagline}</p>
            <div className="mt-4 space-y-1.5 text-xs">
              {cms.phones.map((ph) => (
                <p key={ph} className="flex items-center gap-2">
                  <Phone className="h-3.5 w-3.5 text-amber-400" />
                  {ph}
                </p>
              ))}
              <p className="flex items-center gap-2">
                <Mail className="h-3.5 w-3.5 text-amber-400" />
                {cms.email}
              </p>
              <p className="flex items-center gap-2">
                <Globe className="h-3.5 w-3.5 text-amber-400" />
                {cms.website}
              </p>
            </div>
          </div>

          {cms.offices.map((office) => (
            <div key={office.id}>
              <h4 className="font-heading text-sm font-bold text-amber-300">{office.label}</h4>
              <p className="mt-2 text-xs leading-relaxed text-purple-200">{office.address}</p>
              <p className="mt-2 text-xs font-semibold text-white">Tel: {office.phone}</p>
            </div>
          ))}
        </div>
      </footer>
    </div>
  );
}
