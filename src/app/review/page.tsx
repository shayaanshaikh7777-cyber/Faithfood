'use client';

import React, { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  CheckCircle2,
  Mic,
  MicOff,
  QrCode,
  Send,
  Sparkles,
  Users,
} from 'lucide-react';
import { useFaithFood } from '@/context/FaithFoodContext';
import { getCurrentMealType, MEAL_TYPES } from '@/lib/seedData';
import { MealType, ReviewGrade, ReviewLanguage } from '@/types/faithfood';

interface Translations {
  title: string;
  subtitle: string;
  step1: string;
  coverPlaceholder: string;
  step2: string;
  step3: string;
  personLabel: string;
  step4: string;
  step5: string;
  descPlaceholder: string;
  micStart: string;
  micStop: string;
  submit: string;
  grades: Record<ReviewGrade, { title: string; sub: string }>;
}

const I18N: Record<ReviewLanguage, Translations> = {
  en: {
    title: 'Hajji Meal Feedback',
    subtitle: 'Your honest dua & feedback helps us serve the Guests of Allah even better.',
    step1: '1. Cover ID (e.g. MH-44210)',
    coverPlaceholder: 'Enter Hajj Cover ID',
    step2: '2. Azizia Building Number (1–30)',
    step3: '3. Number of Persons in Cover ID',
    personLabel: 'Pilgrim Full Name',
    step4: '4. Rate Today’s Meal Quality',
    step5: '5. Your Comments (Type or Tap Mic to Speak)',
    descPlaceholder: 'Share your experience with food taste, warmth, and service...',
    micStart: 'Speak Review',
    micStop: 'Listening... Tap to Stop',
    submit: 'Submit Hajji Feedback',
    grades: {
      A: { title: 'A — Excellent', sub: 'Fresh, hot & delicious' },
      B: { title: 'B — Good', sub: 'Satisfactory & timely' },
      C: { title: 'C — Average', sub: 'Needs minor improvement' },
      D: { title: 'D — Can Do Better', sub: 'Urgent attention needed' },
    },
  },
  hi: {
    title: 'हाजी भोजन प्रतिक्रिया',
    subtitle: 'आपकी दुआ और सुझाव हमें अल्लाह के मेहमानों की बेहतर सेवा करने में मदद करते हैं।',
    step1: '1. कवर आईडी (जैसे MH-44210)',
    coverPlaceholder: 'कवर आईडी दर्ज करें',
    step2: '2. अज़ीज़िया बिल्डिंग नंबर (1–30)',
    step3: '3. कवर आईडी में व्यक्तियों की संख्या',
    personLabel: 'हाजी का पूरा नाम',
    step4: '4. आज के भोजन की गुणवत्ता चुनें',
    step5: '5. आपकी राय (लिखें या माइक दबाकर बोलें)',
    descPlaceholder: 'खाने के स्वाद, गर्माहट और सेवा के बारे में बताएं...',
    micStart: 'बोलकर लिखें',
    micStop: 'सुन रहे हैं... रोकने के लिए दबाएं',
    submit: 'फीडबैक जमा करें',
    grades: {
      A: { title: 'A — उत्कृष्ट', sub: 'ताज़ा, गरम और स्वादिष्ट' },
      B: { title: 'B — अच्छा', sub: 'संतोषजनक और समय पर' },
      C: { title: 'C — औसत', sub: 'थोड़े सुधार की ज़रूरत' },
      D: { title: 'D — बेहतर हो सकता है', sub: 'तुरंत ध्यान दें' },
    },
  },
  ur: {
    title: 'حاجی کھانے کی رائے',
    subtitle: 'آپ کی دعا اور رائے ہمیں اللہ کے مہمانوں کی مزید بہتر خدمت کرنے میں مدد دیتی ہے۔',
    step1: '1. کور آئی ڈی (مثلاً MH-44210)',
    coverPlaceholder: 'کور آئی ڈی درج کریں',
    step2: '2. عزیزیہ بلڈنگ نمبر (1–30)',
    step3: '3. کور آئی ڈی میں افراد کی تعداد',
    personLabel: 'حاجی کا پورا نام',
    step4: '4. آج کے کھانے کا معیار منتخب کریں',
    step5: '5. آپ کے تاثرات (لکھیں یا مائیک دبا کر بولیں)',
    descPlaceholder: 'کھانے کے ذائقے، گرمائش اور خدمت کے بارے میں بتائیں...',
    micStart: 'بول کر لکھیں',
    micStop: 'سن رہے ہیں... روکنے کے لیے دبائیں',
    submit: 'رائے جمع کرائیں',
    grades: {
      A: { title: 'A — بہترین', sub: 'تازہ، گرم اور لذیذ' },
      B: { title: 'B — اچھا', sub: 'تسلی بخش اور بروقت' },
      C: { title: 'C — اوسط', sub: 'مزید بہتری کی گنجائش' },
      D: { title: 'D — بہتر ہو سکتا ہے', sub: 'فوری توجہ درکار ہے' },
    },
  },
  ar: {
    title: 'تقييم وجبات الحجاج',
    subtitle: 'رأيكم ودعاؤكم يساعدنا على خدمة ضيوف الرحمن بأفضل صورة.',
    step1: '1. رقم الغلاف / Cover ID',
    coverPlaceholder: 'أدخل رقم الغلاف',
    step2: '2. رقم المبنى في العزيزية (1–30)',
    step3: '3. عدد الأشخاص في الغلاف',
    personLabel: 'اسم الحاج الكامل',
    step4: '4. تقييم جودة الوجبة اليوم',
    step5: '5. ملاحظاتكم (اكتب أو اضغط الميكروفون للتحدث)',
    descPlaceholder: 'شاركنا رأيك في طعم الطعام وحرارته والخدمة...',
    micStart: 'تحدث للتقييم',
    micStop: 'جاري الاستماع... اضغط للإيقاف',
    submit: 'إرسال التقييم',
    grades: {
      A: { title: 'A — ممتاز', sub: 'طازج وساخن ولذيذ' },
      B: { title: 'B — جيد', sub: 'مرضٍ وفي الوقت المحدد' },
      C: { title: 'C — مقبول', sub: 'يحتاج إلى تحسين بسيط' },
      D: { title: 'D — يحتاج تطوير', sub: 'يتطلب عناية فورية' },
    },
  },
};

const SPEECH_LOCALES = [
  { code: 'en-IN', label: 'English (IN)' },
  { code: 'hi-IN', label: 'Hindi' },
  { code: 'ur-PK', label: 'Urdu' },
  { code: 'ar-SA', label: 'Arabic' },
  { code: 'gu-IN', label: 'Gujarati' },
];

function ReviewFormInner() {
  const searchParams = useSearchParams();
  const supervisorCode = searchParams.get('sup') || 'SUP01';
  const bldgParam = Number(searchParams.get('bldg'));
  const initialBldg = bldgParam >= 1 && bldgParam <= 30 ? bldgParam : 1;
  const { state, dispatchAction } = useFaithFood();

  const [lang, setLang] = useState<ReviewLanguage>('en');
  const [speechLocale, setSpeechLocale] = useState<string>('en-IN');
  const [mealType, setMealType] = useState<MealType>('Lunch');

  useEffect(() => {
    Promise.resolve().then(() => {
      setMealType(getCurrentMealType());
    });
  }, []);
  const [coverId, setCoverId] = useState('');
  const [buildingNo, setBuildingNo] = useState<number>(initialBldg);
  const [personCount, setPersonCount] = useState<number>(1);
  const [names, setNames] = useState<string[]>(['']);
  const [grade, setGrade] = useState<ReviewGrade>('A');
  const [description, setDescription] = useState('');

  const [isListening, setIsListening] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedCount, setSubmittedCount] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const recognitionRef = useRef<unknown>(null);

  const t = I18N[lang];
  const isRtl = lang === 'ur' || lang === 'ar';
  const fontClass =
    lang === 'ur' ? 'font-urdu' : lang === 'ar' ? 'font-arabic' : lang === 'hi' ? 'font-hindi' : '';

  const handlePersonCountChange = (count: number) => {
    setPersonCount(count);
    setNames((prev) => {
      const next = [...prev];
      while (next.length < count) next.push('');
      return next.slice(0, count);
    });
  };

  const handleLanguageChange = (nextLang: ReviewLanguage) => {
    setLang(nextLang);
    const map: Record<ReviewLanguage, string> = {
      en: 'en-IN',
      hi: 'hi-IN',
      ur: 'ur-PK',
      ar: 'ar-SA',
    };
    setSpeechLocale(map[nextLang]);
  };

  const toggleVoiceMic = () => {
    setMicError(null);
    if (isListening) {
      const rec = recognitionRef.current as { stop?: () => void } | null;
      rec?.stop?.();
      setIsListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
    };

    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setMicError('Voice typing is not supported in this browser. Please type your review.');
      return;
    }

    const recognition = new SpeechRec();
    recognition.lang = speechLocale;
    recognition.interimResults = false;
    recognition.continuous = false;

    recognition.onresult = (event) => {
      const transcript = Array.from(event.results)
        .map((r) => r[0]?.transcript || '')
        .join(' ')
        .trim();
      if (transcript) {
        setDescription((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    recognition.onerror = () => {
      setIsListening(false);
      setMicError('Microphone permission denied or no speech detected.');
    };
    recognition.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    setIsListening(true);
    recognition.start();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSubmittedCount(null);

    if (!coverId.trim()) {
      setSubmitError('Please enter your Cover ID.');
      return;
    }
    if (names.some((n) => !n.trim())) {
      setSubmitError(`Please enter all ${personCount} pilgrim name(s).`);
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
      supervisorCode,
      mealType,
    });
    setSubmitting(false);

    if (!res.ok) {
      setSubmitError(res.error || 'Could not submit review.');
      return;
    }

    setSubmittedCount(personCount);
    setCoverId('');
    setPersonCount(1);
    setNames(['']);
    setDescription('');
  };

  return (
    <div className={`mx-auto max-w-2xl px-4 py-8 sm:px-6 ${fontClass}`} dir={isRtl ? 'rtl' : 'ltr'}>
      {/* Header & Language Switcher */}
      <div className="mb-6 rounded-3xl bg-gradient-to-br from-[#3B0A54] to-[#5B1482] p-6 text-white shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-3 py-1 text-xs font-extrabold text-purple-950">
            <QrCode className="h-3.5 w-3.5" />
            QR Verified • {supervisorCode}
          </span>
          <div className="flex flex-wrap gap-1.5" dir="ltr">
            {(['en', 'hi', 'ur', 'ar'] as ReviewLanguage[]).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => handleLanguageChange(code)}
                className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                  lang === code
                    ? 'bg-amber-400 text-purple-950'
                    : 'bg-white/15 text-white hover:bg-white/25'
                }`}
              >
                {code === 'en' ? 'English' : code === 'hi' ? 'हिन्दी' : code === 'ur' ? 'اردو' : 'العربية'}
              </button>
            ))}
          </div>
        </div>
        <h1 className="mt-4 font-heading text-2xl font-extrabold sm:text-3xl">{t.title}</h1>
        <p className="mt-1 text-xs text-purple-100 sm:text-sm">{t.subtitle}</p>
      </div>

      {submittedCount !== null && (
        <div
          role="status"
          aria-live="polite"
          className="mb-6 rounded-2xl border border-emerald-300 bg-emerald-50 p-5 text-emerald-950 shadow-sm"
        >
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600" />
            <div>
              <p className="font-heading text-base font-extrabold">
                JazakAllahu Khairan! {submittedCount} Individual Review Card(s) Published
              </p>
              <p className="mt-1 text-xs text-emerald-800">
                Your submission was automatically split into {submittedCount} separate pilgrim review(s) on the live wall.
              </p>
              <Link
                href="/#reviews"
                className="mt-3 inline-flex items-center gap-1 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800"
              >
                <Sparkles className="h-3.5 w-3.5" />
                View Live Review Wall →
              </Link>
            </div>
          </div>
        </div>
      )}

      {submitError && (
        <div
          role="alert"
          aria-live="assertive"
          className="mb-5 flex items-center gap-2 rounded-2xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-900"
        >
          <AlertCircle className="h-5 w-5 shrink-0 text-rose-600" />
          {submitError}
        </div>
      )}

      {/* 5-Step Form */}
      <form onSubmit={handleSubmit} className="glass-card space-y-6 rounded-3xl p-6">
        {/* Meal Type Selector */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-purple-50 p-3">
          <span className="text-xs font-bold text-purple-950">Current Meal:</span>
          <div className="flex flex-wrap gap-1.5">
            {MEAL_TYPES.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMealType(m)}
                className={`rounded-full px-3 py-1 text-xs font-bold ${
                  mealType === m ? 'bg-[#3B0A54] text-white' : 'bg-white text-slate-700'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        {/* Step 1: Cover ID */}
        <div>
          <label htmlFor="rev-cover" className="mb-1.5 block text-sm font-extrabold text-[#3B0A54]">
            {t.step1} <span aria-hidden="true">*</span>
          </label>
          <input
            id="rev-cover"
            name="coverId"
            type="text"
            required
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            placeholder={t.coverPlaceholder}
            value={coverId}
            onChange={(e) => setCoverId(e.target.value)}
            className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base font-bold uppercase tracking-wide"
          />
        </div>

        {/* Step 2: Building Number (1-30) */}
        <div>
          <label htmlFor="rev-bldg" className="mb-1.5 block text-sm font-extrabold text-[#3B0A54]">
            {t.step2} <span aria-hidden="true">*</span>
          </label>
          <select
            id="rev-bldg"
            name="buildingNo"
            value={buildingNo}
            onChange={(e) => setBuildingNo(Number(e.target.value))}
            className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base font-bold"
          >
            {state.buildings.map((b) => (
              <option key={b.buildingNo} value={b.buildingNo}>
                Building #{b.buildingNo} — {b.zone}
              </option>
            ))}
          </select>
        </div>

        {/* Step 3: Number of Persons (1-8) -> Dynamic Name Fields */}
        <div className="space-y-3 rounded-2xl border border-purple-900/10 bg-purple-50/60 p-4">
          <label htmlFor="rev-persons" className="flex items-center gap-2 text-sm font-extrabold text-[#3B0A54]">
            <Users className="h-4 w-4 text-amber-600" />
            {t.step3} <span aria-hidden="true">*</span>
          </label>
          <select
            id="rev-persons"
            name="personCount"
            value={personCount}
            onChange={(e) => handlePersonCountChange(Number(e.target.value))}
            className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base font-bold"
          >
            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
              <option key={n} value={n}>
                {n} {n === 1 ? 'Person' : 'Persons'} (Creates {n} Individual Review{n > 1 ? 's' : ''})
              </option>
            ))}
          </select>

          <div className="space-y-2.5 pt-2">
            {names.map((val, idx) => (
              <div key={idx}>
                <label
                  htmlFor={`person-name-${idx}`}
                  className="mb-1 block text-xs font-bold text-slate-700"
                >
                  {t.personLabel} #{idx + 1} <span aria-hidden="true">*</span>
                </label>
                <input
                  id={`person-name-${idx}`}
                  name={`personName_${idx}`}
                  type="text"
                  required
                  autoComplete="name"
                  placeholder={`${t.personLabel} #${idx + 1}`}
                  value={val}
                  onChange={(e) => {
                    const next = [...names];
                    next[idx] = e.target.value;
                    setNames(next);
                  }}
                  className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-base"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Step 4: Rating Selector (A, B, C, D) */}
        <fieldset>
          <legend className="mb-2.5 text-sm font-extrabold text-[#3B0A54]">
            {t.step4} <span aria-hidden="true">*</span>
          </legend>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {(['A', 'B', 'C', 'D'] as ReviewGrade[]).map((g) => {
              const selected = grade === g;
              return (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGrade(g)}
                  aria-pressed={selected}
                  className={`flex min-h-[60px] flex-col items-start justify-center rounded-2xl border-2 px-4 py-3 text-left transition ${
                    selected
                      ? 'border-[#3B0A54] bg-[#3B0A54] text-white shadow-md'
                      : 'border-slate-200 bg-white text-slate-800 hover:border-purple-300'
                  }`}
                >
                  <span className="font-heading text-sm font-extrabold">{t.grades[g].title}</span>
                  <span className={`text-xs ${selected ? 'text-amber-300' : 'text-slate-500'}`}>
                    {t.grades[g].sub}
                  </span>
                </button>
              );
            })}
          </div>
        </fieldset>

        {/* Step 5: Description + Google Web Speech Mic */}
        <div>
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="rev-desc" className="text-sm font-extrabold text-[#3B0A54]">
              {t.step5}
            </label>
            <div className="flex items-center gap-2" dir="ltr">
              <select
                aria-label="Voice Microphone Language"
                value={speechLocale}
                onChange={(e) => setSpeechLocale(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
              >
                {SPEECH_LOCALES.map((loc) => (
                  <option key={loc.code} value={loc.code}>
                    {loc.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={toggleVoiceMic}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-extrabold shadow-sm transition ${
                  isListening
                    ? 'animate-pulse bg-red-600 text-white'
                    : 'bg-amber-400 text-purple-950 hover:bg-amber-300'
                }`}
              >
                {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                {isListening ? t.micStop : t.micStart}
              </button>
            </div>
          </div>

          {micError && <p className="mb-2 text-xs font-semibold text-rose-600">{micError}</p>}

          <textarea
            id="rev-desc"
            name="description"
            rows={4}
            placeholder={t.descPlaceholder}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-2xl border border-slate-300 bg-white p-4 text-base"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#3B0A54] px-6 py-4 text-base font-extrabold text-white shadow-lg transition hover:bg-purple-900 disabled:opacity-60"
        >
          <Send className="h-5 w-5 text-amber-300" />
          {submitting ? 'Submitting...' : t.submit}
        </button>
      </form>
    </div>
  );
}

export default function ReviewPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm font-semibold">Loading Hajji Review Form...</div>}>
      <ReviewFormInner />
    </Suspense>
  );
}
