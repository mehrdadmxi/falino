import { useMemo, useState } from 'react';
import { BookOpen, Check, Copy, RefreshCw, Compass } from 'lucide-react';
import {
  HAFEZ_COLLECTION,
  HAFEZ_TOPICS,
  PERSIAN_MONTHS,
  getDailyFortuneForMonth,
  type HafezTopic,
} from '../data/faalinoData';
import type { UserProfile } from '../types/auth';

const HERO_IMAGE = '/src/assets/images/faalino_hafez_hero_1798827943447.jpg';
const ASTROLABE_IMAGE = '/src/assets/images/faalino_brass_astrolabe_1798827943578.jpg';

interface HomePageProps {
  user: UserProfile | null;
}

export function HomePage({ user }: HomePageProps) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [astroImgFailed, setAstroImgFailed] = useState(false);

  const [selectedTopic, setSelectedTopic] = useState<HafezTopic>('all');
  const [falIndex, setFalIndex] = useState(0);
  const [copied, setCopied] = useState(false);
  const [selectedMonthIndex, setSelectedMonthIndex] = useState(0);

  const filteredCollection = useMemo(() => {
    if (selectedTopic === 'all') return HAFEZ_COLLECTION;
    return HAFEZ_COLLECTION.filter((item) => item.topic === selectedTopic);
  }, [selectedTopic]);

  const activeFal = filteredCollection[falIndex % filteredCollection.length] ?? HAFEZ_COLLECTION[0];
  const selectedMonth = PERSIAN_MONTHS[selectedMonthIndex] ?? PERSIAN_MONTHS[0];
  const dailyFortune = useMemo(() => getDailyFortuneForMonth(selectedMonth), [selectedMonth]);

  const handleDrawAnother = () => {
    if (filteredCollection.length <= 1) return;
    setCopied(false);
    setFalIndex((prev) => {
      const next = (prev + 1) % filteredCollection.length;
      return next === prev ? (prev + 1) % filteredCollection.length : next;
    });
  };

  const handleSelectTopic = (topic: HafezTopic) => {
    setSelectedTopic(topic);
    setFalIndex(0);
    setCopied(false);
  };

  const handleCopyFal = async () => {
    const coupletText = activeFal.couplets.map(([a, b]) => `${a}\n${b}`).join('\n');
    const fullText = `فال حافظ (${activeFal.ghazalNumber} - ${activeFal.title})\n\n${coupletText}\n\nتعبیر: ${activeFal.interpretation}`;
    try {
      await navigator.clipboard.writeText(fullText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const firstName = user?.fullName.trim().split(/\s+/)[0] || '';

  return (
    <div className="space-y-14 sm:space-y-20">
      {/* Hero Banner */}
      <section
        id="home"
        className="relative overflow-hidden rounded-2xl border border-[#C9A45C]/20 bg-[#101216] min-h-[380px] sm:min-h-[440px] lg:min-h-[490px] flex items-end sm:items-center"
      >
        {!heroImgFailed ? (
          <img
            src={HERO_IMAGE}
            alt="دیوان حافظ و شمع روشن روی سنگ مرمر تیره"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="absolute inset-0 h-full w-full object-cover object-left sm:object-center opacity-85"
          />
        ) : (
          <div
            aria-hidden="true"
            className="absolute inset-0 flex items-center justify-start p-10 bg-gradient-to-br from-[#191B22] via-[#0F1116] to-[#1E1910]"
          >
            <BookOpen className="h-28 w-28 text-[#C9A45C]/20" />
          </div>
        )}

        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#090A0D]/96 via-[#0B0C0F]/84 to-[#0B0C0F]/58 sm:bg-gradient-to-l sm:from-[#090A0D]/96 sm:via-[#0B0C0F]/80 sm:to-[#0B0C0F]/24"
        />

        <div className="relative z-10 w-full p-5 sm:p-10 lg:p-14">
          <div className="max-w-xl space-y-4 sm:space-y-5">
            <p className="text-xs sm:text-sm font-medium text-[#DFC07A]">
              {user && firstName
                ? `سلام ${firstName} · خوش آمدید به فالینو`
                : 'فالینو · ادب، تأمل و آرامش'}
            </p>

            <h1 className="font-display text-[28px] sm:text-5xl lg:text-[54px] font-bold leading-[1.3] text-[#F8F3E8]">
              نیتی کنید و دیوان حافظ را بگشایید
            </h1>

            <p className="text-sm sm:text-base leading-7 sm:leading-8 text-[#DCD5C8] max-w-lg">
              لحظه‌ای درنگ کنید، پرسش خود را در ذهن مرور نمایید و در فضای آرام فالینو به فال حافظ و پیام روزانه ماه خود سر بزنید.
            </p>

            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-4 pt-2">
              <button
                type="button"
                onClick={() => scrollToSection('hafez')}
                className="inline-flex w-full sm:w-auto min-h-[46px] items-center justify-center rounded-lg bg-[#C9A45C] px-6 py-2.5 text-sm font-semibold text-[#0B0C0F] hover:bg-[#DFC07A] cursor-pointer whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DFC07A]"
              >
                گرفتن فال حافظ
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('daily')}
                className="inline-flex w-full sm:w-auto min-h-[46px] items-center justify-center rounded-lg border border-white/25 bg-[#0B0C0F]/60 px-5 py-2.5 text-sm font-medium text-[#F3EFE6] hover:border-[#C9A45C]/50 hover:text-[#DFC07A] cursor-pointer whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A45C]/60"
              >
                فال روزانه
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Hafez Fal Sanctuary */}
      <section id="hafez" className="scroll-mt-28 md:scroll-mt-20 space-y-6 sm:space-y-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between border-b border-white/[0.08] pb-5">
          <div className="space-y-2">
            <p className="text-xs font-medium text-[#C9A45C]">دیوان لسان‌الغیب</p>
            <h2 className="font-display text-2xl sm:text-4xl font-bold text-[#F6F1E6]">
              فال حافظ
            </h2>
          </div>

          <div
            role="tablist"
            aria-label="انتخاب موضوع نیت"
            className="flex flex-wrap items-center gap-1.5"
          >
            {HAFEZ_TOPICS.map((topic) => {
              const active = selectedTopic === topic.id;
              return (
                <button
                  key={topic.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleSelectTopic(topic.id)}
                  className={`min-h-[38px] px-3 sm:px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap cursor-pointer transition-colors duration-150 ${
                    active
                      ? 'bg-[#C9A45C]/18 text-[#DFC07A] border border-[#C9A45C]/45'
                      : 'text-[#A8A295] border border-transparent hover:text-[#F3EFE6] hover:bg-white/[0.04]'
                  }`}
                >
                  {topic.label}
                </button>
              );
            })}
          </div>
        </div>

        <article className="rounded-2xl border border-[#C9A45C]/20 bg-[#121419] p-5 sm:p-9 lg:p-12">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#9E988C] pb-6 border-b border-white/[0.07]">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <span className="text-[#DFC07A] font-medium tabular-nums">{activeFal.ghazalNumber}</span>
              <span aria-hidden="true">·</span>
              <span>{activeFal.title}</span>
              <span aria-hidden="true">·</span>
              <span>{activeFal.topicLabel}</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopyFal()}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/12 px-3 py-1.5 text-xs text-[#D8D2C5] hover:border-[#C9A45C]/40 hover:text-[#DFC07A] cursor-pointer whitespace-nowrap transition-colors"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#DFC07A]" aria-hidden="true" />
                    <span>کپی شد</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>کپی متن</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleDrawAnother}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#C9A45C] px-3.5 py-1.5 text-xs font-semibold text-[#0B0C0F] hover:bg-[#DFC07A] cursor-pointer whitespace-nowrap transition-colors"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>فال دیگر</span>
              </button>
            </div>
          </div>

          <div className="py-7 sm:py-10 space-y-5 sm:space-y-6 text-center">
            {activeFal.couplets.map(([hemistichA, hemistichB], idx) => (
              <div
                key={`${activeFal.id}-${idx}`}
                className="grid grid-cols-1 lg:grid-cols-2 gap-2 lg:gap-10 font-display text-lg sm:text-2xl lg:text-[25px] leading-[1.9] text-[#F6F1E6] max-w-4xl mx-auto"
              >
                <p className="lg:text-left">{hemistichA}</p>
                <p className="lg:text-right">{hemistichB}</p>
              </div>
            ))}
          </div>

          <div className="border-t border-white/[0.07] pt-6 grid grid-cols-1 md:grid-cols-12 gap-6 max-w-4xl mx-auto">
            <div className="md:col-span-8 space-y-2">
              <p className="text-xs font-medium text-[#C9A45C]">تعبیر و پیام غزل</p>
              <p className="text-sm sm:text-[15px] leading-8 text-[#D8D2C5]">
                {activeFal.interpretation}
              </p>
            </div>
            <div className="md:col-span-4 space-y-2 md:border-r md:border-white/[0.07] md:pr-6">
              <p className="text-xs font-medium text-[#A8A295]">پیشنهاد امروز</p>
              <p className="text-sm leading-7 text-[#CFC9BC]">{activeFal.advice}</p>
            </div>
          </div>
        </article>
      </section>

      {/* Daily Month Fortune */}
      <section id="daily" className="scroll-mt-28 md:scroll-mt-20 space-y-6 sm:space-y-8">
        <div className="space-y-2 border-b border-white/[0.08] pb-5">
          <p className="text-xs font-medium text-[#C9A45C]">تأمل روزانه</p>
          <h2 className="font-display text-2xl sm:text-4xl font-bold text-[#F6F1E6]">
            فال روزانه ماه تولد
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
          <div className="lg:col-span-7 rounded-2xl border border-white/10 bg-[#121419] p-5 sm:p-8 flex flex-col justify-between gap-7 min-w-0">
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2" role="tablist" aria-label="انتخاب ماه تولد">
              {PERSIAN_MONTHS.map((month) => {
                const active = selectedMonthIndex === month.index;
                return (
                  <button
                    key={month.name}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedMonthIndex(month.index)}
                    className={`min-h-[42px] rounded-lg px-2 py-2 text-xs sm:text-sm font-medium whitespace-nowrap cursor-pointer transition-colors duration-150 ${
                      active
                        ? 'bg-[#C9A45C] text-[#0B0C0F]'
                        : 'border border-white/10 bg-[#0E1014] text-[#CFC9BC] hover:border-[#C9A45C]/40 hover:text-[#DFC07A]'
                    }`}
                  >
                    {month.name}
                  </button>
                );
              })}
            </div>

            <div className="space-y-5 border-t border-white/[0.08] pt-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-display text-2xl sm:text-3xl font-bold text-[#F6F1E6]">
                  متولدین {selectedMonth.name}
                </h3>
                <p className="text-xs text-[#9E988C]">
                  {selectedMonth.season} · عنصر {selectedMonth.element}
                </p>
              </div>

              <p className="text-sm sm:text-[15px] leading-8 text-[#D8D2C5]">
                {dailyFortune.message}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-white/[0.06] text-sm">
                <div>
                  <p className="text-xs text-[#9E988C]">پیشنهاد همراه روز</p>
                  <p className="mt-1 text-[#F3EFE6] leading-6">{dailyFortune.suggestion}</p>
                </div>
                <div>
                  <p className="text-xs text-[#9E988C]">رنگ هم‌نوا</p>
                  <p className="mt-1 text-[#DFC07A]">{dailyFortune.tone}</p>
                </div>
              </div>
            </div>
          </div>

          <aside className="lg:col-span-5 relative overflow-hidden rounded-2xl border border-[#C9A45C]/20 bg-[#101216] min-h-[260px] lg:min-h-full">
            {!astroImgFailed ? (
              <img
                src={ASTROLABE_IMAGE}
                alt="اسطرلاب برنجی ایرانی و فنجان روی سنگ تیره"
                referrerPolicy="no-referrer"
                onError={() => setAstroImgFailed(true)}
                className="absolute inset-0 h-full w-full object-cover object-center opacity-90"
              />
            ) : (
              <div
                aria-hidden="true"
                className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-[#17191F] via-[#0F1116] to-[#1D1810]"
              >
                <Compass className="h-20 w-20 text-[#C9A45C]/25" />
              </div>
            )}
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#090A0D]/96 via-[#0B0C0F]/60 to-transparent"
            />
            <div className="relative z-10 flex h-full flex-col justify-end p-6 sm:p-8 space-y-2">
              <p className="text-xs text-[#DFC07A]">یادداشت امروز</p>
              <p className="font-display text-xl sm:text-2xl leading-relaxed text-[#F6F1E6]">
                آرامش در تصمیم‌های آگاهانه و گام‌های پیوسته نهفته است.
              </p>
            </div>
          </aside>
        </div>
      </section>

      {/* Editorial Guide Strip */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-8 pt-8 border-t border-white/[0.08]">
        <div className="space-y-2">
          <p className="text-xs font-medium text-[#C9A45C] tabular-nums">۰۱</p>
          <h3 className="text-base font-semibold text-[#F6F1E6]">آداب نیت کردن</h3>
          <p className="text-sm leading-7 text-[#A8A295]">
            پیش از گشودن دیوان، ذهن خود را از شتاب روزمره دور کرده و پرسشی روشن و صادقانه در دل مرور کنید.
          </p>
        </div>
        <div className="space-y-2">
          <p className="text-xs font-medium text-[#C9A45C] tabular-nums">۰۲</p>
          <h3 className="text-base font-semibold text-[#F6F1E6]">نگاه تأملی به فال</h3>
          <p className="text-sm leading-7 text-[#A8A295]">
            اشعار حافظ و پیام‌های روزانه با هدف الهام و آرامش ذهن گردآوری شده‌اند تا تصمیم‌های بهتری بگیرید.
          </p>
        </div>
        <div className="space-y-2">
          <p className="text-xs font-medium text-[#C9A45C] tabular-nums">۰۳</p>
          <h3 className="text-base font-semibold text-[#F6F1E6]">حساب کاربری ساده</h3>
          <p className="text-sm leading-7 text-[#A8A295]">
            پس از ورود می‌توانید هر زمان از منوی نام خود در بالای صفحه رمز عبور را تغییر دهید یا از حساب خارج شوید.
          </p>
        </div>
      </section>
    </div>
  );
}
