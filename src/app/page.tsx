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
  CheckCircle2,
  ChefHat,
  Clock,
  Coffee,
  CreditCard,
  Globe,
  Info,
  Lock,
  Mail,
  MapPin,
  MessageSquareHeart,
  Moon,
  Package,
  Phone,
  Pin,
  QrCode,
  Radio,
  ShieldCheck,
  Sparkles,
  Utensils,
} from 'lucide-react';
import { useFaithFood } from '@/context/FaithFoodContext';
import { useCmsConfig } from '@/hooks/useCmsConfig';
import { DAYS_OF_WEEK, getCurrentDayName } from '@/lib/seedData';
import { DayOfWeek, MealType, ReviewGrade, ReviewLanguage } from '@/types/faithfood';
import { HajjiReviewModal } from '@/components/HajjiReviewModal';

const DAY_HINDI: Record<DayOfWeek, string> = {
  Sunday: 'रविवार',
  Monday: 'सोमवार',
  Tuesday: 'मंगलवार',
  Wednesday: 'बुधवार',
  Thursday: 'गुरुवार',
  Friday: 'शुक्रवार',
  Saturday: 'शनिवार',
};

const MEAL_FILTERS: { id: 'ALL' | 'Breakfast' | 'Lunch' | 'Dinner'; label: string }[] = [
  { id: 'ALL', label: 'All Meals' },
  { id: 'Breakfast', label: 'Breakfast (नाश्ता)' },
  { id: 'Lunch', label: 'Lunch (दोपहर का खाना)' },
  { id: 'Dinner', label: 'Dinner (रात का खाना)' },
];

const MEAL_TIMING: Record<'Breakfast' | 'Lunch' | 'Dinner', string> = {
  Breakfast: '06:30 AM – 09:00 AM',
  Lunch: '01:00 PM – 03:00 PM',
  Dinner: '08:00 PM – 10:00 PM',
};

const REGIONAL_CUISINES = [
  {
    title: 'Maharashtrian',
    desc: 'Authentic Pune & Konkan spices, Paya, Mutton Kheema, Poha, and homestyle Dal Tadka.',
    badge: 'Regional Chefs',
  },
  {
    title: 'Gujarati',
    desc: 'Mildly spiced Shabudana Khichdi, Dal-Bhaat, Kadhi, and senior-friendly light meals.',
    badge: 'Pilgrim Favorite',
  },
  {
    title: 'Keraliyan',
    desc: 'Coastal fish curry, Upma, steamed rice, and aromatic Malabar-style preparations.',
    badge: 'Fresh Daily',
  },
  {
    title: 'Lakhnawi & Mughlai',
    desc: 'Royal Nihari, Mutton Yakhni Pulao, Chicken Korma, Rumali Roti, and Shahi Biryani.',
    badge: 'Royal Heritage',
  },
];

const GRADE_STYLE: Record<ReviewGrade, { bg: string; label: string }> = {
  A: { bg: 'bg-emerald-100 text-emerald-900 border-emerald-300', label: 'A • Excellent' },
  B: { bg: 'bg-sky-100 text-sky-900 border-sky-300', label: 'B • Good' },
  C: { bg: 'bg-amber-100 text-amber-900 border-amber-300', label: 'C • Average' },
  D: { bg: 'bg-rose-100 text-rose-900 border-rose-300', label: 'D • Can Do Better' },
};

const LANG_LABEL: Record<ReviewLanguage, string> = {
  en: 'English',
  hi: 'हिंदी',
  ur: 'اردو',
  ar: 'العربية',
};

function CountUp({ target, suffix = '' }: { target: number; suffix?: string }) {
  const [val, setVal] = useState(target);
  useEffect(() => {
    let frame = 0;
    const totalFrames = 24;
    const id = setInterval(() => {
      frame += 1;
      const t = Math.min(1, frame / totalFrames);
      const eased = 1 - Math.pow(1 - t, 3);
      setVal(Math.round(target * eased));
      if (frame >= totalFrames) clearInterval(id);
    }, 22);
    return () => clearInterval(id);
  }, [target]);
  return (
    <span>
      {val}
      {suffix}
    </span>
  );
}

function AziziaOpsHub3DCard() {
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const sx = useSpring(mx, { stiffness: 180, damping: 22 });
  const sy = useSpring(my, { stiffness: 180, damping: 22 });

  const rotateX = useTransform(sy, [-0.5, 0.5], ['9deg', '-9deg']);
  const rotateY = useTransform(sx, [-0.5, 0.5], ['-9deg', '9deg']);

  return (
    <div
      className="relative"
      style={{ perspective: 1200 }}
      onMouseMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        mx.set((e.clientX - r.left) / r.width - 0.5);
        my.set((e.clientY - r.top) / r.height - 0.5);
      }}
      onMouseLeave={() => {
        mx.set(0);
        my.set(0);
      }}
    >
      {/* Floating Green Live Ping Badge */}
      <motion.div
        animate={{ y: [-5, 5, -5] }}
        transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute -right-2 -top-4 z-20 inline-flex items-center gap-2 rounded-full border border-emerald-400/50 bg-[#160222]/95 px-3.5 py-1.5 text-[11px] font-extrabold text-emerald-300 shadow-xl backdrop-blur-md"
      >
        <span className="h-2 w-2 animate-ping rounded-full bg-emerald-400" />
        MAKKAH &amp; MADINAH LIVE
      </motion.div>

      <motion.div
        style={{ rotateX, rotateY, transformStyle: 'preserve-3d' }}
        className="glass-purple rounded-3xl p-6 shadow-2xl"
      >
        <div style={{ transform: 'translateZ(24px)' }} className="mb-5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#FBBF24]">
            <Radio className="h-4 w-4" />
            Azizia Operations Hub
          </div>
          <h2 className="mt-1 font-serif-display text-2xl font-extrabold text-white">
            30-Building Catering Grid
          </h2>
          <p className="mt-1 text-xs text-[#E8DEC8]">
            Synchronized central kitchen dispatch &amp; real-time pilgrim service.
          </p>
        </div>

        <div style={{ transform: 'translateZ(34px)' }} className="space-y-3">
          <div className="flex items-center justify-between rounded-2xl border border-[#FBBF24]/25 bg-[#160222]/60 px-4 py-3">
            <div className="flex items-center gap-3">
              <Building2 className="h-5 w-5 text-[#FBBF24]" />
              <div>
                <p className="text-sm font-extrabold text-white">30 Buildings Active</p>
                <p className="text-[11px] text-[#E8DEC8]">Azizia North, Central &amp; South</p>
              </div>
            </div>
            <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-300">
              ONLINE
            </span>
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-[#FBBF24]/25 bg-[#160222]/60 px-4 py-3">
            <div className="flex items-center gap-3">
              <Clock className="h-5 w-5 text-[#FBBF24]" />
              <div>
                <p className="text-sm font-extrabold text-white">5-Day Hajj Auto-Pause</p>
                <p className="text-[11px] text-[#E8DEC8]">Mina, Muzdalifah &amp; Arafat Protocol</p>
              </div>
            </div>
            <span className="rounded-full bg-[#FBBF24]/20 px-2.5 py-0.5 text-[10px] font-extrabold text-[#FBBF24]">
              SCHEDULED
            </span>
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-[#FBBF24]/25 bg-[#160222]/60 px-4 py-3">
            <div className="flex items-center gap-3">
              <Package className="h-5 w-5 text-[#FBBF24]" />
              <div>
                <p className="text-sm font-extrabold text-white">4-Container Thermos Tiffin</p>
                <p className="text-[11px] text-[#E8DEC8]">+ Insulated Water Flask Included</p>
              </div>
            </div>
            <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-300">
              VERIFIED
            </span>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

const heroStagger = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { staggerChildren: 0.08 } },
};

const heroItem = {
  hidden: { opacity: 0, y: 24 },
  visible: { opacity: 1, y: 0, transition: { type: 'spring' as const, stiffness: 140, damping: 20 } },
};

export default function HomePage() {
  const { state } = useFaithFood();
  const { cms, menu } = useCmsConfig();
  const { reviews } = state;

  const [selectedDay, setSelectedDay] = useState<DayOfWeek>('Sunday');
  const [mealFilter, setMealFilter] = useState<'ALL' | 'Breakfast' | 'Lunch' | 'Dinner'>('ALL');
  const [buildingFilter, setBuildingFilter] = useState<number | 'ALL'>('ALL');
  const [reviewModalOpen, setReviewModalOpen] = useState(false);

  useEffect(() => {
    Promise.resolve().then(() => {
      setSelectedDay(getCurrentDayName());
    });
  }, []);

  const visibleReviews = reviews
    .filter((r) => !r.hidden)
    .filter((r) => (buildingFilter === 'ALL' ? true : r.buildingNo === buildingFilter))
    .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));

  const gradeCounts = {
    A: reviews.filter((r) => !r.hidden && r.grade === 'A').length,
    B: reviews.filter((r) => !r.hidden && r.grade === 'B').length,
    C: reviews.filter((r) => !r.hidden && r.grade === 'C').length,
    D: reviews.filter((r) => !r.hidden && r.grade === 'D').length,
  };

  const mealsToDisplay: ('Breakfast' | 'Lunch' | 'Dinner')[] =
    mealFilter === 'ALL' ? ['Breakfast', 'Lunch', 'Dinner'] : [mealFilter];

  // Ensure strictly ONLY the 2 Directors are displayed
  const directors = cms.team.slice(0, 2);

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#160222]">
      <HajjiReviewModal open={reviewModalOpen} onClose={() => setReviewModalOpen(false)} />

      {/* 1. 3D HERO SECTION (ROYAL PURPLE ISLAMIC PATTERN) */}
      <section className="islamic-pattern relative overflow-hidden text-white">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:py-20">
          {/* Left Hero */}
          <motion.div
            variants={heroStagger}
            initial="hidden"
            animate="visible"
            className="space-y-6 lg:col-span-7"
          >
            <motion.div variants={heroItem}>
              <span className="inline-flex items-center gap-2 rounded-full border border-[#FBBF24]/40 bg-[#3B0A54]/80 px-4 py-1.5 text-xs font-bold text-[#FBBF24]">
                <Sparkles className="h-3.5 w-3.5" />
                {cms.heroBadgeText}
              </span>
            </motion.div>

            <motion.h1
              variants={heroItem}
              className="font-serif-display text-3xl font-extrabold leading-tight tracking-tight text-white sm:text-5xl"
            >
              {cms.heroHeadline}
            </motion.h1>

            <motion.blockquote
              variants={heroItem}
              className="border-l-4 border-[#FBBF24] pl-4 text-sm italic leading-relaxed text-[#F4EFE6] sm:text-base"
            >
              &ldquo;{cms.secondaryTagline}&rdquo;
            </motion.blockquote>

            {/* 3 Glass Stat Cards */}
            <motion.div variants={heroItem} className="grid grid-cols-3 gap-3 sm:max-w-xl">
              <div className="glass-purple rounded-2xl p-4">
                <p className="font-serif-display text-2xl font-extrabold text-[#FBBF24]">
                  <CountUp target={30} />
                </p>
                <p className="mt-0.5 text-xs font-bold text-white">Azizia Buildings</p>
              </div>
              <div className="glass-purple rounded-2xl p-4">
                <p className="font-serif-display text-2xl font-extrabold text-[#FBBF24]">35–45</p>
                <p className="mt-0.5 text-xs font-bold text-white">Days Hajj Schedule</p>
              </div>
              <div className="glass-purple rounded-2xl p-4">
                <p className="font-serif-display text-2xl font-extrabold text-[#FBBF24]">
                  <CountUp target={100} suffix="%" />
                </p>
                <p className="mt-0.5 text-xs font-bold text-white">Indian State Chefs</p>
              </div>
            </motion.div>

            <motion.div variants={heroItem} className="flex flex-wrap gap-3 pt-1">
              <motion.a
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                href="#menu"
                className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-[#FBBF24] to-[#F39C12] px-6 py-3.5 text-sm font-extrabold text-[#160222] shadow-xl"
              >
                <Utensils className="h-4 w-4" />
                Explore 7-Day Menu
              </motion.a>
              <motion.button
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                type="button"
                onClick={() => setReviewModalOpen(true)}
                className="inline-flex items-center gap-2 rounded-2xl border border-[#FBBF24]/50 bg-[#3B0A54]/70 px-6 py-3.5 text-sm font-bold text-[#FBBF24] backdrop-blur-md hover:bg-[#531274]"
              >
                <QrCode className="h-4 w-4" />
                Open Hajji QR Review
              </motion.button>
            </motion.div>
          </motion.div>

          {/* Right 3D Operations Hub Card */}
          <div className="lg:col-span-5">
            <AziziaOpsHub3DCard />
          </div>
        </div>
      </section>

      {/* 2. ABOUT, 4 REGIONAL CUISINES & LEADERSHIP CREDIBILITY */}
      <section id="about" className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="mb-8 text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#3B0A54] px-3.5 py-1 text-xs font-extrabold text-[#FBBF24]">
            <ChefHat className="h-3.5 w-3.5" />
            Authentic State-Wise Indian Culinary Team
          </span>
          <h2 className="mt-3 font-serif-display text-2xl font-extrabold text-[#240436] sm:text-4xl">
            Four Regional Cuisines Crafted for Hujjaj
          </h2>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {REGIONAL_CUISINES.map((c, i) => (
            <motion.div
              key={c.title}
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ delay: i * 0.06, duration: 0.35 }}
              whileHover={{ y: -6 }}
              className="glass-card rounded-2xl p-5 transition-all hover:border-[#F39C12] hover:shadow-xl"
            >
              <span className="rounded-full bg-[#F4EFE6] px-2.5 py-0.5 text-[10px] font-extrabold text-[#3B0A54]">
                {c.badge}
              </span>
              <h3 className="mt-3 font-serif-display text-lg font-extrabold text-[#240436]">
                {c.title}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#3B0A54]/80">{c.desc}</p>
            </motion.div>
          ))}
        </div>

        {/* Credibility Card + ONLY 2 Directors */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          className="mt-10 rounded-3xl border border-[#E8DEC8] bg-white p-6 shadow-lg sm:p-8"
        >
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-[#E8DEC8] pb-4">
            <span className="inline-flex items-center gap-2 rounded-full bg-[#F4EFE6] px-4 py-1.5 text-xs font-extrabold text-[#3B0A54] border border-[#F39C12]/40">
              <Award className="h-4 w-4 text-[#D97706]" />
              {cms.credentialRef}
            </span>
            <span className="text-xs font-bold text-[#531274]">Board of Directors</span>
          </div>

          <div className="mx-auto grid max-w-3xl gap-5 sm:grid-cols-2">
            {directors.map((dir) => (
              <motion.div
                key={dir.id}
                whileHover={{ y: -4 }}
                className="rounded-2xl border border-[#E8DEC8] bg-[#FAF8F5] p-5 text-center transition-colors hover:border-[#F39C12]"
              >
                <span className="inline-block rounded-full bg-[#3B0A54] px-3 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#FBBF24]">
                  Director
                </span>
                <h3 className="mt-2.5 font-serif-display text-lg font-extrabold text-[#240436]">
                  {dir.name}
                </h3>
                <p className="mt-1 text-xs font-bold text-[#D97706]">{dir.role}</p>
              </motion.div>
            ))}
          </div>
        </motion.div>
      </section>

      {/* 3. INTERACTIVE 7-DAY HEALTHY HAJJ MEAL MENU EXPLORER */}
      <section id="menu" className="border-y border-[#E8DEC8] bg-[#F4EFE6]/60 py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="mb-6 text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#3B0A54] px-3.5 py-1 text-xs font-extrabold text-[#FBBF24]">
              <CalendarDays className="h-3.5 w-3.5" />
              7-Day Healthy Hajj Meal Schedule
            </span>
            <h2 className="mt-2 font-serif-display text-2xl font-extrabold text-[#240436] sm:text-4xl">
              Sunday to Saturday Authentic Menu
            </h2>
          </div>

          {/* Mina/Muzdalifah/Arafat 5-Day Notice Box */}
          <div
            role="note"
            className="mb-6 flex items-start gap-3 rounded-2xl border border-[#F39C12]/50 bg-white p-4 text-xs font-semibold text-[#240436] shadow-sm sm:text-sm"
          >
            <Info className="mt-0.5 h-5 w-5 shrink-0 text-[#D97706]" />
            <p>{cms.minaPauseNotice}</p>
          </div>

          {/* Day Selector Tabs */}
          <div className="mb-4 flex flex-wrap justify-center gap-2" role="tablist" aria-label="Days">
            {DAYS_OF_WEEK.map((day) => {
              const active = day === selectedDay;
              return (
                <button
                  key={day}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedDay(day)}
                  className={`relative rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
                    active ? 'text-[#FBBF24]' : 'border border-[#E8DEC8] bg-white text-[#240436] hover:bg-[#FAF8F5]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="dayPill"
                      transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                      className="absolute inset-0 rounded-xl bg-[#3B0A54] shadow-md"
                    />
                  )}
                  <span className="relative z-10">
                    {day} / <span className="font-hindi">{DAY_HINDI[day]}</span>
                  </span>
                </button>
              );
            })}
          </div>

          {/* Meal Filter Pills */}
          <div className="mb-8 flex flex-wrap justify-center gap-2" role="tablist" aria-label="Meals">
            {MEAL_FILTERS.map((mf) => {
              const active = mealFilter === mf.id;
              return (
                <button
                  key={mf.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setMealFilter(mf.id)}
                  className={`relative rounded-full px-4 py-2 text-xs font-bold transition-colors ${
                    active ? 'text-[#160222]' : 'border border-[#E8DEC8] bg-white text-[#3B0A54]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="mealPill"
                      transition={{ type: 'spring', stiffness: 340, damping: 28 }}
                      className="absolute inset-0 rounded-full bg-[#FBBF24] shadow-sm"
                    />
                  )}
                  <span className="relative z-10">{mf.label}</span>
                </button>
              );
            })}
          </div>

          {/* Meal Cards Grid with AnimatePresence */}
          <AnimatePresence mode="wait">
            <motion.div
              key={`${selectedDay}-${mealFilter}`}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22 }}
              className={`grid gap-6 ${
                mealsToDisplay.length === 1 ? 'mx-auto max-w-xl' : 'lg:grid-cols-3'
              }`}
            >
              {mealsToDisplay.map((mealKey: MealType & ('Breakfast' | 'Lunch' | 'Dinner')) => {
                const items = menu[selectedDay]?.[mealKey] || [];
                return (
                  <div
                    key={mealKey}
                    className="rounded-3xl border border-[#E8DEC8] bg-white p-6 shadow-md transition-all hover:border-[#F39C12]"
                  >
                    <div className="mb-4 flex items-center justify-between border-b border-[#E8DEC8] pb-3">
                      <div>
                        <h3 className="font-serif-display text-xl font-extrabold text-[#240436]">
                          {mealKey}
                        </h3>
                        <p className="text-[11px] font-bold text-[#D97706]">
                          {MEAL_TIMING[mealKey]}
                        </p>
                      </div>
                      <span className="rounded-xl bg-[#3B0A54] px-3 py-1 text-[10px] font-extrabold text-[#FBBF24]">
                        {selectedDay}
                      </span>
                    </div>

                    <ul className="space-y-2">
                      {items.map((dish, idx) => {
                        const isSpecial = idx < 2;
                        return (
                          <li
                            key={dish.id}
                            className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-bold ${
                              isSpecial
                                ? 'bg-[#F4EFE6] text-[#240436] border border-[#F39C12]/30'
                                : 'text-[#3B0A54]/85'
                            }`}
                          >
                            <span className="flex items-center gap-2">
                              <CheckCircle2
                                className={`h-3.5 w-3.5 shrink-0 ${
                                  isSpecial ? 'text-[#D97706]' : 'text-[#6D1D96]/50'
                                }`}
                              />
                              {dish.name}
                            </span>
                            {isSpecial && (
                              <span className="rounded-full bg-[#FBBF24] px-2 py-0.5 text-[9px] font-extrabold text-[#160222]">
                                SPECIAL
                              </span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })}
            </motion.div>
          </AnimatePresence>

          {/* Daily Evening Refreshment Royal Purple Banner */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-[#240436] via-[#3B0A54] to-[#240436] px-6 py-4 text-white shadow-lg">
            <div className="flex items-center gap-3">
              <Coffee className="h-6 w-6 text-[#FBBF24]" />
              <div>
                <p className="font-serif-display text-base font-extrabold text-[#FBBF24]">
                  Daily Evening Refreshment
                </p>
                <p className="text-xs text-[#F4EFE6]">
                  Hot Masala Chai, Biscuits, Dates &amp; Evening Snacks served daily across all 30 Azizia Buildings.
                </p>
              </div>
            </div>
            <span className="rounded-full bg-[#FBBF24] px-3.5 py-1 text-xs font-extrabold text-[#160222]">
              05:00 PM – 06:30 PM
            </span>
          </div>
        </div>
      </section>

      {/* 4. SAUDI CATERING PARTNERS & PACKAGES */}
      <section id="partners" className="islamic-pattern py-14 text-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="mb-10 text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FBBF24]/40 bg-[#3B0A54] px-3.5 py-1 text-xs font-extrabold text-[#FBBF24]">
              <ShieldCheck className="h-3.5 w-3.5" />
              Authorized KSA Partners &amp; Hajj 2026 Packages
            </span>
            <h2 className="mt-3 font-serif-display text-2xl font-extrabold sm:text-4xl">
              Saudi Catering Partners &amp; Pilgrim Packages
            </h2>
          </div>

          {/* 2 Saudi Partners */}
          <div className="mb-10 grid gap-6 md:grid-cols-2">
            {cms.partners.map((p) => (
              <motion.div
                key={p.id}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                whileHover={{ y: -4 }}
                className="glass-purple rounded-3xl p-6"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-[#FBBF24] px-3 py-0.5 text-[10px] font-extrabold text-[#160222]">
                    Verified Saudi Partner
                  </span>
                  <ShieldCheck className="h-5 w-5 text-emerald-400" />
                </div>
                <h3 className="mt-3 font-serif-display text-xl font-extrabold text-white">
                  {p.name}
                </h3>
                <p className="mt-1 text-xs font-semibold text-[#FBBF24]">{p.role}</p>
                <p className="mt-2 flex items-center gap-1.5 text-xs text-[#F4EFE6]">
                  <MapPin className="h-3.5 w-3.5 text-[#FBBF24]" />
                  {p.city}
                </p>
              </motion.div>
            ))}
          </div>

          {/* 2 Package Cards */}
          <div className="mx-auto grid max-w-4xl gap-6 md:grid-cols-2">
            <motion.div
              whileHover={{ y: -6 }}
              className="relative rounded-3xl border-2 border-[#FBBF24] bg-white p-6 text-[#160222] shadow-2xl"
            >
              <span className="absolute -top-3 right-6 rounded-full bg-gradient-to-r from-[#FBBF24] to-[#F39C12] px-3.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-[#160222] shadow">
                BEST VALUE
              </span>
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#531274]">
                Advance Booking in India
              </p>
              <p className="mt-2 font-serif-display text-4xl font-extrabold text-[#240436]">
                {cms.indiaPackagePrice || '₹42,000/-'}
              </p>
              <p className="mt-2 text-xs text-[#3B0A54]/80">
                Complete 35–45 Days Azizia Meals + 4-Container Thermos Tiffin &amp; Water Flask included.
              </p>
            </motion.div>

            <motion.div
              whileHover={{ y: -6 }}
              className="glass-purple rounded-3xl p-6 text-white shadow-xl"
            >
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#FBBF24]">
                On-Arrival Booking in Saudi Arabia
              </p>
              <p className="mt-2 font-serif-display text-4xl font-extrabold text-white">
                {cms.saudiPackagePrice || '₹47,000/-'}
              </p>
              <p className="mt-2 text-xs text-[#F4EFE6]">
                Full Hajj 2026 Azizia Meal Plan + 4-Container Thermos Tiffin &amp; Insulated Flask.
              </p>
            </motion.div>
          </div>
        </div>
      </section>

      {/* 5. HAJJI QR REVIEW WALL */}
      <section id="reviews" className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#3B0A54] px-3.5 py-1 text-xs font-extrabold text-[#FBBF24]">
              <MessageSquareHeart className="h-3.5 w-3.5" />
              Verified Pilgrim Feedback
            </span>
            <h2 className="mt-2 font-serif-display text-2xl font-extrabold text-[#240436] sm:text-4xl">
              Live Hajji Review Wall ({visibleReviews.length})
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter reviews by building"
              value={buildingFilter}
              onChange={(e) =>
                setBuildingFilter(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))
              }
              className="rounded-xl border border-[#E8DEC8] bg-white px-3.5 py-2 text-xs font-bold text-[#240436]"
            >
              <option value="ALL">All 30 Azizia Buildings</option>
              {state.buildings.map((b) => (
                <option key={b.buildingNo} value={b.buildingNo}>
                  Building {String(b.buildingNo).padStart(2, '0')}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setReviewModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#FBBF24] px-4 py-2 text-xs font-extrabold text-[#160222] shadow hover:bg-[#F39C12]"
            >
              <QrCode className="h-4 w-4" />
              Open 5-Step QR Review
            </button>
          </div>
        </div>

        {/* A/B/C/D Grade Summary Strip */}
        <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {(['A', 'B', 'C', 'D'] as ReviewGrade[]).map((g) => (
            <div key={g} className="rounded-2xl border border-[#E8DEC8] bg-white p-3.5 text-center shadow-sm">
              <p className="font-serif-display text-2xl font-extrabold text-[#240436]">
                {gradeCounts[g]}
              </p>
              <p className="text-xs font-bold text-[#531274]">{GRADE_STYLE[g].label}</p>
            </div>
          ))}
        </div>

        {/* Individual Review Cards */}
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {visibleReviews.map((rev, idx) => {
            const gs = GRADE_STYLE[rev.grade];
            const isRtl = rev.language === 'ur' || rev.language === 'ar';
            const fontCls =
              rev.language === 'ur'
                ? 'font-urdu text-right'
                : rev.language === 'ar'
                ? 'font-arabic text-right'
                : rev.language === 'hi'
                ? 'font-hindi'
                : '';

            return (
              <motion.article
                key={rev.id}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ delay: Math.min(idx * 0.04, 0.2) }}
                whileHover={{ y: -4 }}
                className={`glass-card flex flex-col justify-between rounded-2xl p-5 ${
                  rev.pinned ? 'ring-2 ring-[#F39C12]' : ''
                }`}
              >
                <div>
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <span className={`rounded-full border px-2.5 py-0.5 text-xs font-extrabold ${gs.bg}`}>
                      {gs.label}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {rev.pinned && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#F4EFE6] px-2 py-0.5 text-[10px] font-bold text-[#D97706]">
                          <Pin className="h-3 w-3" />
                          Pinned
                        </span>
                      )}
                      <span className="rounded-full bg-[#F4EFE6] px-2 py-0.5 text-[10px] font-bold text-[#3B0A54]">
                        {LANG_LABEL[rev.language]}
                      </span>
                    </div>
                  </div>
                  <p dir={isRtl ? 'rtl' : 'ltr'} className={`text-sm leading-relaxed text-[#160222] ${fontCls}`}>
                    &ldquo;{rev.description}&rdquo;
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#E8DEC8] pt-3 text-xs">
                  <div>
                    <p className="font-extrabold text-[#240436]">{rev.personName}</p>
                    <p className="text-[11px] text-[#531274]">
                      {rev.mealType} • Person {rev.personIndex} of {rev.totalPersonsInCover}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="rounded-lg bg-[#3B0A54] px-2 py-1 text-[10px] font-extrabold text-[#FBBF24]">
                      Bldg {String(rev.buildingNo).padStart(2, '0')}
                    </span>
                    <span className="rounded-lg bg-[#F4EFE6] px-2 py-1 text-[10px] font-extrabold text-[#240436]">
                      {rev.coverId}
                    </span>
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>
      </section>

      {/* 6. OFFICIAL FOOTER */}
      <footer id="contact" className="bg-[#160222] py-12 text-[#F4EFE6]">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 sm:px-6 md:grid-cols-4">
          <div>
            <div className="flex items-center gap-3">
              <div
                className={`relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden bg-gradient-to-br from-[#3B0A54] to-[#240436] shadow-md ring-2 ring-[#FBBF24]/50 ${
                  cms.logoShape === 'circle'
                    ? 'rounded-full'
                    : cms.logoShape === 'square'
                    ? 'rounded-md'
                    : 'rounded-xl'
                }`}
              >
                {cms.logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={cms.logoUrl} alt={cms.brandName} className="h-full w-full bg-white object-contain" />
                ) : (
                  <>
                    <Moon className="absolute right-1.5 top-1.5 h-3 w-3 text-[#FBBF24]" />
                    <span className="font-serif-display text-lg font-extrabold tracking-tight text-[#FBBF24]">
                      {cms.logoText || 'FF'}
                    </span>
                  </>
                )}
              </div>
              <h3 className="font-serif-display text-xl font-extrabold text-[#FBBF24]">
                {cms.brandName}
              </h3>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#E8DEC8]">{cms.heroTagline}</p>
            <div className="mt-4 space-y-1.5 text-xs">
              {cms.phones.map((ph) => (
                <p key={ph} className="flex items-center gap-2">
                  <Phone className="h-3.5 w-3.5 text-[#FBBF24]" />
                  {ph}
                </p>
              ))}
              <p className="flex items-center gap-2">
                <Mail className="h-3.5 w-3.5 text-[#FBBF24]" />
                {cms.email}
              </p>
              <p className="flex items-center gap-2">
                <Globe className="h-3.5 w-3.5 text-[#FBBF24]" />
                {cms.website}
              </p>
            </div>
          </div>

          {cms.offices.map((o) => (
            <div key={o.id}>
              <h4 className="font-heading text-sm font-extrabold text-[#FBBF24]">{o.label}</h4>
              <p className="mt-2 text-xs leading-relaxed text-[#E8DEC8]">{o.address}</p>
              <p className="mt-2 text-xs font-bold text-white">Tel: {o.phone}</p>
            </div>
          ))}

          <div>
            <h4 className="flex items-center gap-1.5 font-heading text-sm font-extrabold text-[#FBBF24]">
              <CreditCard className="h-4 w-4" />
              Official Bank Details
            </h4>
            <div className="mt-2 space-y-1 text-xs text-[#E8DEC8]">
              <p className="font-bold text-white">{cms.bankDetails.bankName}</p>
              <p>A/C Name: {cms.bankDetails.accountName}</p>
              <p>A/C No: {cms.bankDetails.accountNumber}</p>
              <p>IFSC: {cms.bankDetails.ifscOrIban}</p>
            </div>
          </div>
        </div>

        {/* Subtle Bottom Copyright & Admin Login Padlock Link */}
        <div className="mx-auto mt-10 flex max-w-7xl flex-wrap items-center justify-between gap-3 border-t border-white/10 px-4 pt-6 text-[11px] text-[#E8DEC8]/70 sm:px-6">
          <p>© 2026 Faith Food Industries. All rights reserved.</p>
          <Link
            href="/admin"
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-[#E8DEC8]/70 transition hover:bg-white/5 hover:text-[#FBBF24]"
          >
            <Lock className="h-3 w-3" />
            Admin Login
          </Link>
        </div>
      </footer>
    </div>
  );
}
