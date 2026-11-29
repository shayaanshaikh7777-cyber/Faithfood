'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Mic,
  MicOff,
  QrCode,
  Send,
  Users,
  X,
} from 'lucide-react';
import { useFaithFood } from '@/context/FaithFoodContext';
import { getCurrentMealType, MEAL_TYPES } from '@/lib/seedData';
import { MealType, ReviewGrade, ReviewLanguage } from '@/types/faithfood';

interface HajjiReviewModalProps {
  open: boolean;
  onClose: () => void;
}

const LANG_OPTIONS: { code: ReviewLanguage; label: string; locale: string }[] = [
  { code: 'en', label: 'English', locale: 'en-IN' },
  { code: 'hi', label: 'हिंदी', locale: 'hi-IN' },
  { code: 'ur', label: 'اردو', locale: 'ur-PK' },
  { code: 'ar', label: 'العربية', locale: 'ar-SA' },
];

export function HajjiReviewModal({ open, onClose }: HajjiReviewModalProps) {
  const { state, dispatchAction } = useFaithFood();
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  const [lang, setLang] = useState<ReviewLanguage>('en');
  const [mealType, setMealType] = useState<MealType>('Lunch');
  const [coverId, setCoverId] = useState('');
  const [buildingNo, setBuildingNo] = useState<number>(1);
  const [groupSize, setGroupSize] = useState<number>(1);
  const [names, setNames] = useState<string[]>(['']);
  const [grade, setGrade] = useState<ReviewGrade>('A');
  const [description, setDescription] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successCount, setSuccessCount] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const recognitionRef = useRef<{ stop?: () => void } | null>(null);

  useEffect(() => {
    Promise.resolve().then(() => {
      setMealType(getCurrentMealType());
    });
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleGroupSizeChange = (size: number) => {
    setGroupSize(size);
    setNames((prev) => {
      const next = [...prev];
      while (next.length < size) next.push('');
      return next.slice(0, size);
    });
  };

  const toggleMic = () => {
    setError(null);
    if (isListening) {
      recognitionRef.current?.stop?.();
      setIsListening(false);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
    };

    const Rec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Rec) {
      setError('Voice dictation is not supported in this browser.');
      return;
    }

    const locale = LANG_OPTIONS.find((l) => l.code === lang)?.locale || 'en-IN';
    const rec = new Rec();
    rec.lang = locale;
    rec.interimResults = false;
    rec.onresult = (ev) => {
      const text = Array.from(ev.results)
        .map((r) => r[0]?.transcript || '')
        .join(' ')
        .trim();
      if (text) setDescription((prev) => (prev ? `${prev} ${text}` : text));
    };
    rec.onerror = () => {
      setIsListening(false);
      setError('Microphone permission denied or no speech detected.');
    };
    rec.onend = () => setIsListening(false);
    recognitionRef.current = rec;
    setIsListening(true);
    rec.start();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessCount(null);

    if (!coverId.trim()) {
      setError('Please enter your Cover ID.');
      return;
    }
    if (names.some((n) => !n.trim())) {
      setError(`Please enter all ${groupSize} mandatory pilgrim name(s).`);
      return;
    }

    setSubmitting(true);
    const res = await dispatchAction({
      type: 'SUBMIT_REVIEW_BATCH',
      coverId: coverId.trim().toUpperCase(),
      buildingNo,
      names,
      grade,
      description: description.trim() || `Rated ${grade} for ${mealType}`,
      language: lang,
      supervisorCode: 'QR-HOME',
      mealType,
    });
    setSubmitting(false);

    if (!res.ok) {
      setError(res.error || 'Could not submit review.');
      return;
    }

    setSuccessCount(groupSize);
    setCoverId('');
    setGroupSize(1);
    setNames(['']);
    setDescription('');
  };

  const isRtl = lang === 'ur' || lang === 'ar';

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="qr-modal-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-auto w-[95vw] max-w-2xl rounded-3xl border border-[#FBBF24]/40 bg-[#FAF8F5] p-0 text-[#160222] shadow-2xl"
    >
      <div className="overflow-hidden rounded-3xl">
        {/* Header */}
        <div className="flex items-center justify-between bg-[#240436] px-6 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <QrCode className="h-5 w-5 text-[#FBBF24]" />
            <div>
              <h1 id="qr-modal-title" className="font-serif-display text-lg font-extrabold text-[#FBBF24]">
                Hajji QR Meal Review (5-Step)
              </h1>
              <p className="text-[11px] text-[#F4EFE6]">
                Multi-Person Auto-Split + Voice Dictation
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close review modal"
            className="rounded-full bg-white/10 p-1.5 text-white hover:bg-white/20"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form Body */}
        <form
          onSubmit={handleSubmit}
          dir={isRtl ? 'rtl' : 'ltr'}
          className="max-h-[80vh] space-y-4 overflow-y-auto p-6"
        >
          {/* Language & Meal Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#F4EFE6] p-3" dir="ltr">
            <div className="flex flex-wrap gap-1.5">
              {LANG_OPTIONS.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => setLang(l.code)}
                  className={`rounded-full px-3 py-1 text-xs font-bold ${
                    lang === l.code
                      ? 'bg-[#3B0A54] text-[#FBBF24]'
                      : 'bg-white text-[#240436]'
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>
            <select
              aria-label="Meal Type"
              value={mealType}
              onChange={(e) => setMealType(e.target.value as MealType)}
              className="rounded-xl border border-[#E8DEC8] bg-white px-2.5 py-1 text-xs font-bold text-[#240436]"
            >
              {MEAL_TYPES.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          {successCount !== null && (
            <div className="flex items-center gap-2 rounded-2xl border border-emerald-300 bg-emerald-50 p-3.5 text-xs font-bold text-emerald-900">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
              JazakAllahu Khairan! Split and published {successCount} individual review card(s) to the live wall.
            </div>
          )}

          {error && (
            <div className="flex items-center gap-2 rounded-2xl border border-rose-300 bg-rose-50 p-3.5 text-xs font-bold text-rose-900">
              <AlertCircle className="h-5 w-5 shrink-0 text-rose-600" />
              {error}
            </div>
          )}

          {/* Step 1 & 2 */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="m-cover" className="mb-1 block text-xs font-extrabold text-[#3B0A54]">
                1. Cover ID *
              </label>
              <input
                id="m-cover"
                type="text"
                required
                placeholder="e.g. MH-44210"
                value={coverId}
                onChange={(e) => setCoverId(e.target.value)}
                className="min-h-[46px] w-full rounded-xl border border-[#E8DEC8] bg-white px-3.5 py-2 text-sm font-bold uppercase"
              />
            </div>
            <div>
              <label htmlFor="m-bldg" className="mb-1 block text-xs font-extrabold text-[#3B0A54]">
                2. Azizia Building (01–30) *
              </label>
              <select
                id="m-bldg"
                value={buildingNo}
                onChange={(e) => setBuildingNo(Number(e.target.value))}
                className="min-h-[46px] w-full rounded-xl border border-[#E8DEC8] bg-white px-3.5 py-2 text-sm font-bold"
              >
                {state.buildings.map((b) => (
                  <option key={b.buildingNo} value={b.buildingNo}>
                    Building {String(b.buildingNo).padStart(2, '0')}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Step 3: Group Size 1-6 */}
          <div className="rounded-2xl border border-[#E8DEC8] bg-[#F4EFE6]/70 p-4">
            <label htmlFor="m-group" className="mb-1.5 flex items-center gap-1.5 text-xs font-extrabold text-[#3B0A54]">
              <Users className="h-4 w-4 text-[#D97706]" />
              3. Group Size (1–6 Persons) — Auto-Splits into Individual Cards *
            </label>
            <select
              id="m-group"
              value={groupSize}
              onChange={(e) => handleGroupSizeChange(Number(e.target.value))}
              className="min-h-[44px] w-full rounded-xl border border-[#E8DEC8] bg-white px-3 py-2 text-sm font-bold"
            >
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? 'Person' : 'Persons'}
                </option>
              ))}
            </select>

            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {names.map((val, idx) => (
                <input
                  key={idx}
                  type="text"
                  required
                  placeholder={`Pilgrim #${idx + 1} Full Name *`}
                  value={val}
                  onChange={(e) => {
                    const next = [...names];
                    next[idx] = e.target.value;
                    setNames(next);
                  }}
                  className="min-h-[44px] w-full rounded-xl border border-[#E8DEC8] bg-white px-3 py-2 text-sm"
                />
              ))}
            </div>
          </div>

          {/* Step 4: Grade Cards */}
          <div>
            <p className="mb-1.5 text-xs font-extrabold text-[#3B0A54]">4. Meal Grade *</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(
                [
                  { g: 'A', label: 'A • Excellent' },
                  { g: 'B', label: 'B • Good' },
                  { g: 'C', label: 'C • Average' },
                  { g: 'D', label: 'D • Improve' },
                ] as { g: ReviewGrade; label: string }[]
              ).map((item) => (
                <button
                  key={item.g}
                  type="button"
                  onClick={() => setGrade(item.g)}
                  className={`min-h-[48px] rounded-xl border-2 px-3 py-2 text-xs font-extrabold transition ${
                    grade === item.g
                      ? 'border-[#3B0A54] bg-[#3B0A54] text-[#FBBF24]'
                      : 'border-[#E8DEC8] bg-white text-[#240436]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Step 5: Voice Mic + Description */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label htmlFor="m-desc" className="text-xs font-extrabold text-[#3B0A54]">
                5. Feedback / Dua (Type or Tap Mic)
              </label>
              <button
                type="button"
                onClick={toggleMic}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-extrabold ${
                  isListening
                    ? 'animate-pulse bg-red-600 text-white'
                    : 'bg-[#FBBF24] text-[#160222]'
                }`}
              >
                {isListening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                {isListening ? 'Listening...' : 'Google Mic'}
              </button>
            </div>
            <textarea
              id="m-desc"
              rows={3}
              placeholder="Share your feedback on food taste, warmth, and service..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-[#E8DEC8] bg-white p-3 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#3B0A54] px-5 py-3 text-sm font-extrabold text-[#FBBF24] shadow-lg hover:bg-[#531274]"
          >
            <Send className="h-4 w-4" />
            {submitting ? 'Publishing...' : `Publish ${groupSize} Individual Review(s)`}
          </button>
        </form>
      </div>
    </dialog>
  );
}
