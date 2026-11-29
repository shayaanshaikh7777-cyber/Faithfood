'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useSpring,
  useTransform,
} from 'framer-motion';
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
  Radio,
  ShieldCheck,
  Sparkles,
  Utensils,
} from 'lucide-react';
import { useFaithFood } from '@/context/FaithFoodContext';
import { DAYS_OF_WEEK, getCurrentDayName, getCurrentMealType, MEAL_TYPES } from '@/lib/seedData';
import { DayOfWeek, MealType, ReviewGrade, ReviewLanguage } from '@/types/faithfood';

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

function CountUpNumber({ target, suffix = '' }: { target: number; suffix?: string }) {
  const [val, setVal] = useState(target);
  useEffect(() => {
    let frame = 0;
    const totalFrames = 26;
    const id = setInterval(() => {
      frame += 1;
      const progress = Math.min(1, frame / totalFrames);
      const eased = 1 - Math.pow(1 - progress, 3);
      setVal(Math.round(target * eased));
      if (frame >= totalFrames) clearInterval(id);
    }, 24);
    return () => clearInterval(id);
  }, [target]);

  return (
    <span>
      {val}
      {suffix}
    </span>
  );
}

function HeroShowcase3D({
  credentialRef,
  tiffinFeatureText,
  heroSubheadline,
  heroPromoImageUrl,
}: {
  credentialRef: string;
  tiffinFeatureText: string;
  heroSubheadline: string;
  heroPromoImageUrl?: string;
}) {
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const sx = useSpring(mx, { stiffness: 180, damping: 22 });
  const sy = useSpring(my, { stiffness: 180, damping: 22 });

  const rotateX = useTransform(sy, [-0.5, 0.5], ['10deg', '-10deg']);
  const rotateY = useTransform(sx, [-0.5, 0.5], ['-10deg', '10deg']);

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    mx.set((e.clientX - rect.left) / rect.width - 0.5);
    my.set((e.clientY - rect.top) / rect.height - 0.5);
  };

  const handleLeave = () => {
    mx.set(0);
    my.set(0);
  };

  return (
    <div
      className="relative"
      style={{ perspective: 1200 }}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
    >
      {/* Levitating Ambient Top Badge */}
      <motion.div
        animate={{ y: [-6, 6, -6] }}
        transition={{ duration: 4.6, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute -right-2 -top-5 z-20 hidden items-center gap-2 rounded-2xl border border-amber-300/60 bg-[#3B0A54]/95 px-3.5 py-2 text-xs font-extrabold text-amber-300 shadow-xl backdrop-blur-md sm:inline-flex"
      >
        <Radio className="h-3.5 w-3.5 animate-pulse text-emerald-400" />
        Azizia 30-Building Network Active
      </motion.div>

      <motion.div
        style={{ rotateX, rotateY, transformStyle: 'preserve-3d' }}
        className="relative rounded-3xl border border-white/25 bg-white/12 p-6 shadow-2xl backdrop-blur-xl"
      >
        {/* Depth Layer 1 */}
        <div
          style={{ transform: 'translateZ(24px)' }}
          className="mb-4 flex flex-wrap items-center justify-between gap-2"
        >
          <span className="rounded-full bg-[#F59E0B] px-3 py-1 text-xs font-extrabold text-purple-950 shadow">
            Royal Pilgrim Kit
          </span>
          <span className="text-[11px] font-semibold text-purple-200">{credentialRef}</span>
        </div>

        {/* Depth Layer 2 */}
        <div style={{ transform: 'translateZ(38px)' }}>
          {heroPromoImageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={heroPromoImageUrl}
              alt="Faith Food Royal Tiffin"
              className="mb-4 h-48 w-full rounded-2xl object-cover shadow-lg"
            />
          ) : (
            <div className="mb-5 grid grid-cols-2 gap-3 rounded-2xl border border-amber-300/35 bg-gradient-to-br from-[#240436]/85 to-[#4A0E6B]/65 p-4 shadow-inner">
              <div className="rounded-xl border border-white/10 bg-white/10 p-3 text-center">
                <Utensils className="mx-auto mb-1.5 h-6 w-6 text-amber-300" />
                <p className="text-xs font-bold text-white">Compartment 1 &amp; 2</p>
                <p className="text-[11px] text-purple-200">Hot Biryani / Curry</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/10 p-3 text-center">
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
        </div>

        {/* Depth Layer 3 */}
        <div style={{ transform: 'translateZ(18px)' }}>
          <h2 className="font-heading text-lg font-extrabold text-white">{tiffinFeatureText}</h2>
          <p className="mt-1.5 text-xs leading-relaxed text-purple-100">{heroSubheadline}</p>
        </div>
      </motion.div>

      {/* Levitating Ambient Bottom Badge */}
      <motion.div
        animate={{ y: [5, -5, 5] }}
        transition={{ duration: 5.2, repeat: Infinity, ease: 'easeInOut' }}
        className="mt-3 inline-flex items-center gap-2 rounded-2xl border border-white/20 bg-white/15 px-3.5 py-2 text-[11px] font-bold text-white backdrop-blur-md sm:absolute sm:-bottom-4 sm:-left-4 sm:mt-0"
      >
        <ShieldCheck className="h-4 w-4 text-amber-300" />
        4-Compartment Thermos Tiffin &amp; Flask
      </motion.div>
    </div>
  );
}

const heroContainerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.08, delayChildren: 0.05 },
  },
};

const heroItemVariants = {
  hidden: { opacity: 0, y: 28 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { type: 'spring' as const, stiffness: 140, damping: 20 },
  },
};

const dishGridVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.04 },
  },
  exit: { opacity: 0, transition: { duration: 0.15 } },
};

const dishCardVariants = {
  hidden: { opacity: 0, y: 16, scale: 0.98 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { type: 'spring' as const, stiffness: 200, damping: 22 },
  },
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

  // Only show the 2 Directors in Leadership section
  const directors = cms.team.slice(0, 2);

  return (
    <div className="min-h-screen bg-[#FAFAFC]">
      {/* 3D MULTI-LAYER HERO SECTION */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#3B0A54] via-[#4D106D] to-[#240436] text-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-amber-400/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 right-0 h-96 w-96 rounded-full bg-fuchsia-400/15 blur-3xl"
        />

        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:py-20">
          {/* Left Column: Staggered Reveal */}
          <motion.div
            variants={heroContainerVariants}
            initial="hidden"
            animate="visible"
            className="space-y-5 lg:col-span-7"
          >
            <motion.div variants={heroItemVariants}>
              <span className="inline-flex items-center gap-2 rounded-full border border-amber-400/40 bg-amber-400/15 px-4 py-1.5 text-xs font-bold text-amber-200 backdrop-blur-md">
                <span className="h-2 w-2 animate-ping rounded-full bg-amber-400" />
                {cms.heroBadgeText}
              </span>
            </motion.div>

            <motion.h1
              variants={heroItemVariants}
              className="font-heading text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl"
            >
              {cms.heroHeadline}
            </motion.h1>

            <motion.p
              variants={heroItemVariants}
              className="max-w-2xl text-base leading-relaxed text-purple-100 sm:text-lg"
            >
              {cms.heroTagline}
            </motion.p>

            <motion.p
              variants={heroItemVariants}
              className="max-w-2xl text-sm italic text-amber-200/90"
            >
              &ldquo;{cms.secondaryTagline}&rdquo;
            </motion.p>

            {/* Count-Up Trust Metrics */}
            <motion.div
              variants={heroItemVariants}
              className="grid grid-cols-3 gap-3 pt-2 sm:max-w-lg"
            >
              <div className="rounded-2xl border border-white/15 bg-white/10 p-3.5 backdrop-blur-md">
                <Building2 className="mb-1 h-5 w-5 text-amber-300" />
                <p className="font-heading text-xl font-extrabold">
                  <CountUpNumber target={30} suffix="+" />
                </p>
                <p className="text-[11px] text-purple-200">Azizia Buildings</p>
              </div>
              <div className="rounded-2xl border border-white/15 bg-white/10 p-3.5 backdrop-blur-md">
                <Clock className="mb-1 h-5 w-5 text-amber-300" />
                <p className="font-heading text-xl font-extrabold">35–45 Days</p>
                <p className="text-[11px] text-purple-200">Continuous Service</p>
              </div>
              <div className="rounded-2xl border border-white/15 bg-white/10 p-3.5 backdrop-blur-md">
                <ChefHat className="mb-1 h-5 w-5 text-amber-300" />
                <p className="font-heading text-xl font-extrabold">
                  <CountUpNumber target={100} suffix="%" />
                </p>
                <p className="text-[11px] text-purple-200">
                  State Chefs • {totalHajjis.toLocaleString()} Hujjaj
                </p>
              </div>
            </motion.div>

            {/* Magnetic Tactile CTAs */}
            <motion.div variants={heroItemVariants} className="flex flex-wrap gap-3 pt-2">
              <motion.div whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}>
                <Link
                  href="/review?sup=SUP01"
                  className="inline-flex items-center gap-2 rounded-2xl bg-[#F59E0B] px-6 py-3.5 text-sm font-extrabold text-purple-950 shadow-xl transition hover:bg-amber-400"
                >
                  <QrCode className="h-5 w-5" />
                  Scan / Give Hajji Review
                </Link>
              </motion.div>
              <motion.div whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}>
                <Link
                  href="/operations"
                  className="inline-flex items-center gap-2 rounded-2xl border border-white/25 bg-white/10 px-6 py-3.5 text-sm font-bold text-white backdrop-blur-md transition hover:bg-white/20"
                >
                  <ShieldCheck className="h-5 w-5 text-amber-300" />
                  Staff &amp; Admin Operations
                </Link>
              </motion.div>
            </motion.div>
          </motion.div>

          {/* Right Column: Interactive Mouse-Tracking 3D Showcase */}
          <div className="lg:col-span-5">
            <HeroShowcase3D
              credentialRef={cms.credentialRef}
              tiffinFeatureText={cms.tiffinFeatureText}
              heroSubheadline={cms.heroSubheadline}
              heroPromoImageUrl={cms.heroPromoImageUrl}
            />
          </div>
        </div>
      </section>

      {/* ANIMATED 7-DAY INTERACTIVE MEAL MENU EXPLORER */}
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

        {/* Mina / Arafat 5-Day Exclusion Notice Banner with Animated Gradient Border */}
        <div className="mb-6 rounded-2xl bg-gradient-to-r from-[#3B0A54] via-[#F59E0B] to-[#3B0A54] p-[1.5px] shadow-sm">
          <div
            role="note"
            className="flex items-start gap-3 rounded-[14px] bg-amber-50/95 p-4 text-amber-950"
          >
            <Info className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <p className="text-xs font-medium leading-relaxed sm:text-sm">{cms.minaPauseNotice}</p>
          </div>
        </div>

        {/* Day Selector with Framer Motion layoutId="dayPill" */}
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
                className={`relative rounded-xl px-4 py-2.5 text-xs font-bold transition-colors sm:text-sm ${
                  active ? 'text-white' : 'border border-purple-900/10 bg-white text-slate-700 hover:bg-purple-50'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="dayPill"
                    transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                    className="absolute inset-0 rounded-xl bg-[#3B0A54] shadow-md"
                  />
                )}
                <span className="relative z-10">{day}</span>
              </button>
            );
          })}
        </div>

        {/* Meal Type Tabs with Framer Motion layoutId="mealPill" */}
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
                className={`relative rounded-full px-4 py-2 text-xs font-bold transition-colors ${
                  active ? 'text-purple-950' : 'bg-purple-50 text-purple-900 hover:bg-purple-100'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="mealPill"
                    transition={{ type: 'spring', stiffness: 340, damping: 30 }}
                    className="absolute inset-0 rounded-full bg-[#F59E0B] shadow-sm"
                  />
                )}
                <span className="relative z-10">{meal}</span>
              </button>
            );
          })}
        </div>

        {/* Dish Cards with AnimatePresence Crossfade & Stagger */}
        <AnimatePresence mode="wait">
          <motion.div
            key={`${selectedDay}-${selectedMeal}`}
            variants={dishGridVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
          >
            {currentDishes.map((dish) => (
              <motion.div
                key={dish.id}
                variants={dishCardVariants}
                whileHover={{ y: -5, transition: { duration: 0.2 } }}
                className="glass-card group rounded-2xl border border-purple-900/10 p-5 transition-colors hover:border-[#F59E0B]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-purple-100 text-[#3B0A54] transition-colors group-hover:bg-[#3B0A54] group-hover:text-amber-300">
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
              </motion.div>
            ))}
          </motion.div>
        </AnimatePresence>
      </section>

      {/* VERIFIED SAUDI PARTNERS & DIRECTORS (2 DIRECTORS ONLY) */}
      <section id="partners" className="border-y border-purple-900/10 bg-white py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.45 }}
            className="mb-10 max-w-2xl"
          >
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">
              <Award className="h-3.5 w-3.5" />
              Official Credentials &amp; Saudi Partners
            </span>
            <h2 className="mt-2 font-heading text-2xl font-extrabold text-[#3B0A54] sm:text-3xl">
              Trusted Across India &amp; Kingdom of Saudi Arabia
            </h2>
            <p className="mt-1 text-sm font-semibold text-slate-600">{cms.credentialRef}</p>
          </motion.div>

          {/* Saudi Partners */}
          <div className="mb-12">
            <h3 className="mb-4 font-heading text-xs font-extrabold uppercase tracking-wider text-slate-500">
              Verified Saudi Partners (Hajj 2026)
            </h3>
            <div className="grid gap-5 md:grid-cols-2">
              {cms.partners.map((partner, idx) => (
                <motion.div
                  key={partner.id}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ delay: idx * 0.08, duration: 0.4 }}
                  whileHover={{ y: -4 }}
                  className="glass-card rounded-2xl p-6 transition-all hover:border-[#F59E0B]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="font-heading text-lg font-extrabold text-[#3B0A54]">
                      {partner.name}
                    </h4>
                    {partner.verified && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-800">
                        <ShieldCheck className="h-3 w-3" />
                        Verified Partner
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-xs font-medium text-slate-700">{partner.role}</p>
                  <p className="mt-2 flex items-center gap-1 text-xs text-slate-500">
                    <MapPin className="h-3.5 w-3.5 text-amber-600" />
                    {partner.city}
                  </p>
                </motion.div>
              ))}
            </div>
          </div>

          {/* Centered 2-Column Directors Grid with Animated Gold Border Shimmer */}
          <div className="mx-auto max-w-3xl text-center">
            <h3 className="mb-5 font-heading text-xs font-extrabold uppercase tracking-wider text-slate-500">
              Board of Directors
            </h3>
            <div className="grid gap-5 sm:grid-cols-2">
              {directors.map((director, idx) => (
                <motion.div
                  key={director.id}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ delay: idx * 0.1, duration: 0.4 }}
                  whileHover={{ y: -5 }}
                  className="group relative rounded-2xl bg-gradient-to-br from-purple-900/15 via-transparent to-amber-500/20 p-[1.5px] transition-all duration-300 hover:from-[#F59E0B] hover:via-amber-300 hover:to-[#3B0A54] hover:shadow-xl"
                >
                  <div className="glass-card flex h-full flex-col items-center justify-center rounded-[14px] p-6">
                    <span className="inline-flex items-center gap-1 rounded-full bg-purple-100 px-3 py-1 text-[11px] font-extrabold text-[#3B0A54] transition-colors group-hover:bg-[#F59E0B] group-hover:text-purple-950">
                      <Award className="h-3.5 w-3.5" />
                      {director.role}
                    </span>
                    <h4 className="mt-3 font-heading text-lg font-extrabold text-slate-900">
                      {director.name}
                    </h4>
                    <p className="mt-1 text-xs font-medium text-slate-500">
                      Faith Food Industries
                    </p>
                  </div>
                </motion.div>
              ))}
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

          <div className="flex flex-wrap items-center gap-2">
            {(['ALL', 'A', 'B', 'C', 'D'] as const).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGradeFilter(g)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                  gradeFilter === g
                    ? 'bg-[#3B0A54] text-white'
                    : 'border border-purple-900/15 bg-white text-slate-700 hover:bg-purple-50'
                }`}
              >
                {g === 'ALL' ? 'All Grades' : `Grade ${g}`}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {visibleReviews.map((rev, idx) => {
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
              <motion.article
                key={rev.id}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ delay: Math.min(idx * 0.05, 0.25), duration: 0.35 }}
                whileHover={{ y: -4 }}
                className={`glass-card flex flex-col justify-between rounded-2xl p-5 transition-shadow hover:shadow-xl ${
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
              </motion.article>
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
