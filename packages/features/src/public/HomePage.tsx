import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  ChevronDown,
  Clock,
  ExternalLink,
  Globe,
  HeartHandshake,
  Layers,
  Menu,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  X,
} from 'lucide-react';
import { formatMinutes, formatNumber, t, STUDY_CAKE_LIVE_URL } from '../../../core/src';
import { EditorialDivider, EditorialReveal, StudyCakeWordmark } from '../../../design-system/src';
import { useStudyCakeStore } from '../../../../apps/web/src/store/useStudyCakeStore';

export const HomePage: React.FC = () => {
  const { uid, language, setLanguage } = useStudyCakeStore();
  const copy = t(language);
  const [activeFeatureId, setActiveFeatureId] = useState(copy.home.featuresList[0].id);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [doneMap, setDoneMap] = useState<Record<string, boolean>>({ p1: true, p2: false, p3: false });

  useEffect(() => {
    setActiveFeatureId((prev) =>
      copy.home.featuresList.some((f) => f.id === prev) ? prev : copy.home.featuresList[0].id
    );
  }, [copy.home.featuresList]);

  const activeFeature =
    copy.home.featuresList.find((f) => f.id === activeFeatureId) ?? copy.home.featuresList[0];

  const previewTasks = copy.home.previewSampleTasks.map((task) => ({
    ...task,
    done: doneMap[task.id] ?? task.done,
  }));

  const remainingMins = previewTasks.filter((x) => !x.done).reduce((a, b) => a + b.mins, 0);

  const togglePreviewTask = (id: string) => {
    setDoneMap((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="min-h-screen overflow-x-clip bg-[#FAF8F1] text-[#24231F] dark:bg-[#1B1A17] dark:text-[#FAF8F1]">
      {/* Top Bar Contract: 3 zones only */}
      <header className="sticky top-0 z-40 border-b border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1]/95 dark:bg-[#1B1A17]/95 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-4 lg:gap-8">
          <Link to="/" aria-label={copy.nav.homeAria} className="shrink-0">
            <StudyCakeWordmark />
          </Link>

          <nav
            className="hidden lg:flex items-center gap-7 text-sm font-medium text-[#34322D] dark:text-[#C8C0AA]"
            aria-label={copy.nav.primaryAria}
          >
            <a href="#philosophy" className="hover:text-[#24231F] dark:hover:text-[#FAF8F1] hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              {copy.nav.philosophy}
            </a>
            <a href="#features" className="hover:text-[#24231F] dark:hover:text-[#FAF8F1] hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              {copy.nav.features}
            </a>
            <a href="#how-it-works" className="hover:text-[#24231F] dark:hover:text-[#FAF8F1] hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              {copy.nav.howItWorks}
            </a>
            <Link to="/get-app" className="hover:text-[#24231F] dark:hover:text-[#FAF8F1] hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              {copy.nav.getApp}
            </Link>
            {!uid && (
              <Link to="/auth?mode=login" className="hover:text-[#24231F] dark:hover:text-[#FAF8F1] hover:underline underline-offset-4 whitespace-nowrap shrink-0">
                {copy.nav.login}
              </Link>
            )}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <Link
              to={uid ? '/app' : '/auth?mode=signup'}
              className="hidden sm:inline-flex items-center justify-center px-5 py-2.5 text-sm font-medium rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
            >
              {uid ? copy.nav.dashboard : copy.nav.getStarted}
            </Link>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? copy.nav.closeMenuAria : copy.nav.openMenuAria}
              aria-expanded={mobileMenuOpen}
              className="lg:hidden min-w-[44px] min-h-[44px] inline-flex items-center justify-center border border-[#D8D0B9] dark:border-[#3F3C34] rounded-lg"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17] px-6 py-4 space-y-3">
            <a href="#philosophy" onClick={() => setMobileMenuOpen(false)} className="block py-2 text-sm font-medium">
              {copy.nav.philosophy}
            </a>
            <a href="#features" onClick={() => setMobileMenuOpen(false)} className="block py-2 text-sm font-medium">
              {copy.nav.features}
            </a>
            <a href="#how-it-works" onClick={() => setMobileMenuOpen(false)} className="block py-2 text-sm font-medium">
              {copy.nav.howItWorks}
            </a>
            <Link to="/get-app" onClick={() => setMobileMenuOpen(false)} className="block py-2 text-sm font-medium">
              {copy.nav.getApp}
            </Link>
            {!uid && (
              <Link to="/auth?mode=login" onClick={() => setMobileMenuOpen(false)} className="block py-2 text-sm font-medium">
                {copy.nav.login}
              </Link>
            )}
            <Link
              to={uid ? '/app' : '/auth?mode=signup'}
              onClick={() => setMobileMenuOpen(false)}
              className="block w-full text-center py-2.5 text-sm font-medium rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F]"
            >
              {uid ? copy.nav.dashboard : copy.nav.getStarted}
            </Link>
          </div>
        )}
      </header>

      <main>
        {/* SECTION 1: ASYMMETRICAL EDITORIAL HERO */}
        <section className="relative overflow-hidden bg-editorial-grid border-b border-[#D8D0B9] dark:border-[#3F3C34]">
          <div className="max-w-7xl mx-auto px-6 py-16 lg:py-24">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
              <div className="lg:col-span-7 flex flex-col justify-between gap-8">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
                    <p className="text-xs font-medium tracking-wide text-[#5C584D] dark:text-[#C8C0AA]">
                      {copy.tagline}
                    </p>
                    <div className="inline-flex items-center border border-[#D8D0B9] dark:border-[#3F3C34] rounded-lg p-0.5 bg-[#F2E8C8]/60 dark:bg-[#24231F]">
                      <button
                        type="button"
                        onClick={() => setLanguage('en')}
                        className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                          language === 'en'
                            ? 'bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F]'
                            : 'text-[#34322D] dark:text-[#C8C0AA]'
                        }`}
                      >
                        EN
                      </button>
                      <button
                        type="button"
                        onClick={() => setLanguage('bn')}
                        className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                          language === 'bn'
                            ? 'bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F]'
                            : 'text-[#34322D] dark:text-[#C8C0AA]'
                        }`}
                      >
                        বাংলা
                      </button>
                    </div>
                  </div>

                  <h1 className="font-editorial text-[clamp(2.6rem,5vw,4.5rem)] leading-[1.06] tracking-tight text-[#24231F] dark:text-[#FAF8F1] text-balance max-w-2xl">
                    {copy.hero.headline}
                  </h1>
                  <p className="mt-6 text-base sm:text-lg leading-relaxed text-[#34322D] dark:text-[#C8C0AA] max-w-xl">
                    {copy.hero.subtext}
                  </p>

                  <div className="mt-9 flex flex-wrap items-center gap-4">
                    <Link
                      to={uid ? '/app' : '/auth?mode=signup'}
                      className="inline-flex items-center gap-2.5 px-6 py-3.5 text-sm font-semibold rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F] hover:opacity-90 transition-opacity whitespace-nowrap"
                    >
                      <span>{uid ? copy.nav.dashboard : copy.hero.primaryCta}</span>
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                    <a
                      href="#features"
                      className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-medium rounded-lg border border-[#24231F] dark:border-[#D8D0B9] text-[#24231F] dark:text-[#FAF8F1] hover:bg-[#F2E8C8]/70 dark:hover:bg-[#2E2C26] transition-colors whitespace-nowrap"
                    >
                      <span>{copy.hero.secondaryCta}</span>
                    </a>
                  </div>
                </div>

                {/* Unboxed quiet audience strip */}
                <div className="pt-8 border-t border-[#D8D0B9] dark:border-[#3F3C34] flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#5C584D] dark:text-[#C8C0AA]">
                  <span>{copy.hero.audienceSchool}</span>
                  <span aria-hidden="true">·</span>
                  <span>{copy.hero.audienceCollege}</span>
                  <span aria-hidden="true">·</span>
                  <span>{copy.hero.audienceUniversity}</span>
                </div>
              </div>

              {/* Right Column: Layered butter-yellow & photographic editorial composition */}
              <div className="lg:col-span-5 relative flex flex-col justify-center">
                <div className="relative rounded-xl border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#E8D99C] dark:bg-[#2E2C26] p-4 sm:p-5">
                  <div className="aspect-[4/3] w-full overflow-hidden rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#F2E8C8]">
                    <img
                      src="/src/assets/images/hero_study_desk_1796773220165.jpg"
                      alt={copy.hero.imageAlt}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="mt-4 flex items-center justify-between text-xs text-[#24231F] dark:text-[#FAF8F1] px-1">
                    <span className="font-accent italic text-base">{copy.hero.imageCaption}</span>
                    <span className="tabular-nums text-[#34322D] dark:text-[#C8C0AA]">{copy.hero.imageBadge}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 2: PRODUCT INTRODUCTION */}
        <section id="philosophy" className="bg-[#F2E8C8]/55 dark:bg-[#24231F] border-b border-[#D8D0B9] dark:border-[#3F3C34]">
          <div className="max-w-7xl mx-auto px-6 py-20 lg:py-24">
            <EditorialReveal>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
                <div className="lg:col-span-5">
                  <p className="text-xs font-medium text-[#5C584D] dark:text-[#C8C0AA] mb-3">
                    {copy.home.philosophyEyebrow}
                  </p>
                  <h2 className="font-editorial text-3xl sm:text-4xl leading-tight text-[#24231F] dark:text-[#FAF8F1] text-balance">
                    {copy.home.philosophyTitle}
                  </h2>
                </div>
                <div className="lg:col-span-7 space-y-5 text-base leading-relaxed text-[#34322D] dark:text-[#C8C0AA]">
                  <p>{copy.home.philosophyP1}</p>
                  <p>{copy.home.philosophyP2}</p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-6 border-t border-[#D8D0B9] dark:border-[#3F3C34]">
                    <div>
                      <p className="font-editorial text-2xl text-[#24231F] dark:text-[#E8D99C] tabular-nums">
                        {copy.home.stat1Value}
                      </p>
                      <p className="mt-1 text-xs text-[#5C584D] dark:text-[#C8C0AA]">{copy.home.stat1Desc}</p>
                    </div>
                    <div>
                      <p className="font-editorial text-2xl text-[#24231F] dark:text-[#E8D99C]">
                        {copy.home.stat2Value}
                      </p>
                      <p className="mt-1 text-xs text-[#5C584D] dark:text-[#C8C0AA]">{copy.home.stat2Desc}</p>
                    </div>
                    <div>
                      <p className="font-editorial text-2xl text-[#24231F] dark:text-[#E8D99C]">
                        {copy.home.stat3Value}
                      </p>
                      <p className="mt-1 text-xs text-[#5C584D] dark:text-[#C8C0AA]">{copy.home.stat3Desc}</p>
                    </div>
                  </div>
                </div>
              </div>
            </EditorialReveal>
          </div>
        </section>

        {/* SECTION 3: INTERACTIVE FEATURE SHOWCASE */}
        <section id="features" className="bg-[#FAF8F1] dark:bg-[#1B1A17] border-b border-[#D8D0B9] dark:border-[#3F3C34]">
          <div className="max-w-7xl mx-auto px-6 py-20 lg:py-24">
            <div className="max-w-2xl mb-12">
              <p className="text-xs font-medium text-[#5C584D] dark:text-[#C8C0AA] mb-3">
                {copy.home.featuresEyebrow}
              </p>
              <h2 className="font-editorial text-3xl sm:text-4xl text-[#24231F] dark:text-[#FAF8F1] text-balance">
                {copy.home.featuresTitle}
              </h2>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-5 space-y-2">
                {copy.home.featuresList.map((feat) => {
                  const selected = feat.id === activeFeature.id;
                  return (
                    <button
                      key={feat.id}
                      type="button"
                      onClick={() => setActiveFeatureId(feat.id)}
                      className={`w-full text-left p-5 rounded-xl border transition-colors ${
                        selected
                          ? 'bg-[#E8D99C] border-[#24231F] text-[#24231F] dark:bg-[#2E2C26] dark:border-[#E8D99C] dark:text-[#FAF8F1]'
                          : 'bg-white dark:bg-[#24231F] border-[#D8D0B9] dark:border-[#3F3C34] hover:bg-[#F2E8C8]/50 dark:hover:bg-[#2E2C26]/70'
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-4">
                        <span className="font-editorial text-xl">
                          {feat.index}. {feat.title}
                        </span>
                        <span className="text-xs text-[#5C584D] dark:text-[#C8C0AA] shrink-0">{feat.subtitle}</span>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="lg:col-span-7 border border-[#D8D0B9] dark:border-[#3F3C34] rounded-xl bg-white dark:bg-[#24231F] p-8 sm:p-10">
                <div className="flex items-center justify-between text-xs text-[#5C584D] dark:text-[#C8C0AA] pb-5 border-b border-[#D8D0B9] dark:border-[#3F3C34]">
                  <span>
                    {copy.home.modulePrefix} {activeFeature.index}
                  </span>
                  <span>{activeFeature.subtitle}</span>
                </div>
                <h3 className="mt-6 font-editorial text-3xl text-[#24231F] dark:text-[#FAF8F1]">
                  {activeFeature.title}
                </h3>
                <p className="mt-4 text-base leading-relaxed text-[#34322D] dark:text-[#C8C0AA]">
                  {activeFeature.summary}
                </p>
                <p className="mt-4 text-sm leading-relaxed text-[#5C584D] dark:text-[#C8C0AA]">
                  {activeFeature.detail}
                </p>
                <div className="mt-8 pt-6 border-t border-[#D8D0B9] dark:border-[#3F3C34] flex flex-wrap items-center justify-between gap-4">
                  <span className="font-accent italic text-lg text-[#34322D] dark:text-[#E8D99C]">
                    {copy.home.featuresAvailability}
                  </span>
                  <Link
                    to={uid ? '/app' : '/auth?mode=signup'}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F] hover:opacity-90"
                  >
                    <span>{copy.home.tryInWorkspace}</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 4: REALISTIC PRODUCT PREVIEW (CHARCOAL CONTRAST SECTION) */}
        <section className="bg-[#24231F] text-[#FAF8F1] border-b border-[#34322D]">
          <div className="max-w-7xl mx-auto px-6 py-20 lg:py-24">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
              <div>
                <p className="text-xs font-medium text-[#E8D99C] mb-3">{copy.home.previewEyebrow}</p>
                <h2 className="font-editorial text-3xl sm:text-4xl text-[#FAF8F1] text-balance max-w-2xl">
                  {copy.home.previewTitle}
                </h2>
              </div>
              <p className="text-xs text-[#C8C0AA] max-w-xs">{copy.home.previewHint}</p>
            </div>

            <div className="rounded-xl border border-[#3F3C34] bg-[#FAF8F1] text-[#24231F] p-6 sm:p-8">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                <div className="lg:col-span-7 space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-[#D8D0B9]">
                    <h3 className="font-editorial text-xl">{copy.home.previewPlanTitle}</h3>
                    <span className="text-xs text-[#5C584D] tabular-nums">
                      {formatMinutes(remainingMins, language, copy.common.minuteUnitShort)}{' '}
                      {copy.home.previewRemainingSuffix}
                    </span>
                  </div>
                  <div className="divide-y divide-[#D8D0B9]">
                    {previewTasks.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => togglePreviewTask(item.id)}
                        className="w-full py-3.5 flex items-center justify-between gap-4 text-left hover:bg-[#F2E8C8]/40 px-2 rounded-lg transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`w-5 h-5 rounded border flex items-center justify-center shrink-0 text-xs ${
                              item.done
                                ? 'bg-[#24231F] border-[#24231F] text-[#FAF8F1]'
                                : 'border-[#24231F] bg-white'
                            }`}
                          >
                            {item.done ? '✓' : ''}
                          </span>
                          <div className="min-w-0">
                            <p className={`text-sm font-medium truncate ${item.done ? 'line-through text-[#5C584D]' : ''}`}>
                              {item.title}
                            </p>
                            <p className="text-xs text-[#5C584D]">{item.subject}</p>
                          </div>
                        </div>
                        <span className="text-xs font-medium tabular-nums text-[#34322D] shrink-0">
                          {formatMinutes(item.mins, language, copy.common.minuteUnitShort)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-5 bg-[#F2E8C8]/65 border border-[#D8D0B9] rounded-xl p-6 flex flex-col justify-between gap-6">
                  <div>
                    <p className="text-xs text-[#5C584D]">{copy.home.previewMetricNote}</p>
                    <h4 className="mt-1 font-editorial text-xl">{copy.home.previewMetricTitle}</h4>
                    <div className="mt-5 grid grid-cols-2 gap-4">
                      <div className="bg-white border border-[#D8D0B9] rounded-lg p-3.5">
                        <p className="text-xs text-[#5C584D]">{copy.home.previewPlannedLoad}</p>
                        <p className="mt-1 font-editorial text-2xl tabular-nums">
                          {formatMinutes(remainingMins, language, copy.common.minuteUnitShort)}
                        </p>
                        <p className="text-xs text-[#5C584D]">
                          {copy.home.previewCapacityPrefix}{' '}
                          {formatMinutes(180, language, copy.common.minuteUnitShort)}
                        </p>
                      </div>
                      <div className="bg-white border border-[#D8D0B9] rounded-lg p-3.5">
                        <p className="text-xs text-[#5C584D]">{copy.home.previewSelfCheckin}</p>
                        <p className="mt-1 font-editorial text-2xl">{copy.home.previewSteady}</p>
                        <p className="text-xs text-[#5C584D]">{copy.home.previewPrivateReflection}</p>
                      </div>
                    </div>
                  </div>
                  <p className="text-xs text-[#34322D] leading-relaxed">{copy.home.previewFooterNote}</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 5: HOW IT WORKS */}
        <section id="how-it-works" className="bg-[#FAF8F1] dark:bg-[#1B1A17] border-b border-[#D8D0B9] dark:border-[#3F3C34]">
          <div className="max-w-7xl mx-auto px-6 py-20 lg:py-24">
            <div className="max-w-2xl mb-14">
              <p className="text-xs font-medium text-[#5C584D] dark:text-[#C8C0AA] mb-3">{copy.home.howEyebrow}</p>
              <h2 className="font-editorial text-3xl sm:text-4xl text-[#24231F] dark:text-[#FAF8F1] text-balance">
                {copy.home.howTitle}
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {[Calendar, Clock, Layers].map((Icon, idx) => {
                const step = copy.home.steps[idx];
                return (
                  <div
                    key={step.label}
                    className={`border border-[#D8D0B9] dark:border-[#3F3C34] rounded-xl p-7 ${
                      idx === 1 ? 'bg-[#F2E8C8]/65 dark:bg-[#2E2C26]' : 'bg-white dark:bg-[#24231F]'
                    }`}
                  >
                    <Icon className="w-5 h-5 text-[#24231F] dark:text-[#E8D99C]" aria-hidden="true" />
                    <p className="mt-5 text-xs text-[#5C584D] dark:text-[#C8C0AA]">{step.label}</p>
                    <h3 className="mt-1 font-editorial text-2xl text-[#24231F] dark:text-[#FAF8F1]">{step.title}</h3>
                    <p className="mt-3 text-sm leading-relaxed text-[#34322D] dark:text-[#C8C0AA]">{step.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* SECTION 6: WELLBEING PHILOSOPHY */}
        <section className="bg-[#E8D99C]/55 dark:bg-[#24231F] border-b border-[#D8D0B9] dark:border-[#3F3C34]">
          <div className="max-w-7xl mx-auto px-6 py-20 lg:py-24">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
              <div className="lg:col-span-5">
                <div className="rounded-xl border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17] p-3">
                  <div className="aspect-[4/3] overflow-hidden rounded-lg">
                    <img
                      src="/src/assets/images/wellbeing_quiet_pause_1796773220124.jpg"
                      alt={copy.home.wellbeingImageAlt}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
              </div>
              <div className="lg:col-span-7">
                <p className="text-xs font-medium text-[#5C584D] dark:text-[#C8C0AA] mb-3">
                  {copy.home.wellbeingEyebrow}
                </p>
                <h2 className="font-editorial text-3xl sm:text-4xl text-[#24231F] dark:text-[#FAF8F1] text-balance">
                  {copy.home.wellbeingTitle}
                </h2>
                <p className="mt-5 text-base leading-relaxed text-[#34322D] dark:text-[#C8C0AA]">
                  {copy.home.wellbeingBody}
                </p>
                <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-6">
                  <div className="flex items-start gap-3">
                    <HeartHandshake className="w-5 h-5 mt-0.5 text-[#24231F] dark:text-[#E8D99C] shrink-0" aria-hidden="true" />
                    <div>
                      <h3 className="text-sm font-semibold">{copy.home.wellbeingPillar1Title}</h3>
                      <p className="mt-1 text-xs leading-relaxed text-[#5C584D] dark:text-[#C8C0AA]">
                        {copy.home.wellbeingPillar1Desc}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <ShieldCheck className="w-5 h-5 mt-0.5 text-[#24231F] dark:text-[#E8D99C] shrink-0" aria-hidden="true" />
                    <div>
                      <h3 className="text-sm font-semibold">{copy.home.wellbeingPillar2Title}</h3>
                      <p className="mt-1 text-xs leading-relaxed text-[#5C584D] dark:text-[#C8C0AA]">
                        {copy.home.wellbeingPillar2Desc}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 7: PROMINENT GET THE APP SECTION */}
        <section className="bg-[#FAF8F1] dark:bg-[#1B1A17] border-b border-[#D8D0B9] dark:border-[#3F3C34]">
          <div className="max-w-7xl mx-auto px-6 py-20 lg:py-24">
            <div className="rounded-xl border border-[#24231F] dark:border-[#E8D99C] bg-[#F2E8C8]/75 dark:bg-[#2E2C26] p-8 sm:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-8">
                <p className="text-xs font-medium text-[#5C584D] dark:text-[#C8C0AA] mb-2">{copy.home.ctaEyebrow}</p>
                <h2 className="font-editorial text-3xl sm:text-4xl text-[#24231F] dark:text-[#FAF8F1]">
                  {copy.home.ctaTitle}
                </h2>
                <p className="mt-4 text-base text-[#34322D] dark:text-[#C8C0AA] max-w-2xl leading-relaxed">
                  {copy.home.ctaBody}
                </p>
              </div>
              <div className="lg:col-span-4 flex flex-col sm:flex-row lg:flex-col gap-3">
                <Link
                  to="/get-app"
                  className="inline-flex items-center justify-center gap-2.5 px-6 py-3.5 text-sm font-semibold rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F] hover:opacity-90 whitespace-nowrap"
                >
                  <Smartphone className="w-4 h-4" />
                  <span>{copy.home.ctaPrimary}</span>
                </Link>
                <Link
                  to="/auth?mode=signup"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 text-sm font-medium rounded-lg border border-[#24231F] dark:border-[#D8D0B9] hover:bg-white/60 dark:hover:bg-[#24231F] whitespace-nowrap"
                >
                  <span>{copy.home.ctaSecondary}</span>
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 8: FAQ */}
        <section className="bg-[#FAF8F1] dark:bg-[#1B1A17] border-b border-[#D8D0B9] dark:border-[#3F3C34]">
          <div className="max-w-4xl mx-auto px-6 py-20 lg:py-24">
            <div className="mb-12">
              <p className="text-xs font-medium text-[#5C584D] dark:text-[#C8C0AA] mb-3">{copy.home.faqEyebrow}</p>
              <h2 className="font-editorial text-3xl sm:text-4xl text-[#24231F] dark:text-[#FAF8F1]">
                {copy.home.faqTitle}
              </h2>
            </div>

            <div className="divide-y divide-[#D8D0B9] dark:divide-[#3F3C34] border-y border-[#D8D0B9] dark:border-[#3F3C34]">
              {copy.home.faqs.map((item, idx) => {
                const isOpen = openFaqIdx === idx;
                return (
                  <div key={item.q}>
                    <button
                      type="button"
                      onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="w-full py-5 flex items-center justify-between gap-6 text-left"
                    >
                      <span className="font-medium text-base text-[#24231F] dark:text-[#FAF8F1]">{item.q}</span>
                      <ChevronDown
                        className={`w-4 h-4 shrink-0 text-[#5C584D] transition-transform duration-200 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <p className="pb-5 text-sm leading-relaxed text-[#34322D] dark:text-[#C8C0AA] max-w-2xl">
                        {item.a}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* SECTION 9: MINIMAL EDITORIAL FOOTER */}
      <footer className="bg-[#24231F] text-[#FAF8F1]">
        <div className="max-w-7xl mx-auto px-6 py-14">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
            <div className="md:col-span-5">
              <span className="font-editorial text-2xl text-[#FAF8F1]">{copy.brand}</span>
              <p className="mt-3 text-sm text-[#C8C0AA] max-w-sm leading-relaxed">
                {copy.tagline} {copy.home.footerDesc}
              </p>
              <div className="mt-4">
                <a
                  href={STUDY_CAKE_LIVE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#FAF8F1]/10 text-[#FAF8F1] hover:bg-[#FAF8F1]/20 transition-colors"
                >
                  <Globe className="w-3.5 h-3.5 text-[#E8D99C]" />
                  <span>studycak.netlify.app</span>
                  <ExternalLink className="w-3 h-3 text-[#C8C0AA]" />
                </a>
              </div>
            </div>
            <div className="md:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-8 text-sm">
              <div className="space-y-2.5">
                <p className="text-xs font-medium text-[#E8D99C]">{copy.home.footerColProduct}</p>
                <a
                  href={STUDY_CAKE_LIVE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[#E8D99C] hover:underline"
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>{copy.common.liveWebsite}</span>
                </a>
                <Link to="/auth?mode=signup" className="block text-[#C8C0AA] hover:text-white">
                  {copy.home.footerLinkCreateAccount}
                </Link>
                <Link to="/auth?mode=login" className="block text-[#C8C0AA] hover:text-white">
                  {copy.home.footerLinkSignIn}
                </Link>
                <Link to="/get-app" className="block text-[#C8C0AA] hover:text-white">
                  {copy.home.footerLinkGetApp}
                </Link>
              </div>
              <div className="space-y-2.5">
                <p className="text-xs font-medium text-[#E8D99C]">{copy.home.footerColDocs}</p>
                <Link to="/docs" className="block text-[#C8C0AA] hover:text-white">
                  {copy.home.footerLinkArchitecture}
                </Link>
                <Link to="/privacy" className="block text-[#C8C0AA] hover:text-white">
                  {copy.home.footerLinkPrivacy}
                </Link>
              </div>
              <div className="space-y-2.5">
                <p className="text-xs font-medium text-[#E8D99C]">{copy.home.footerColLegal}</p>
                <Link to="/terms" className="block text-[#C8C0AA] hover:text-white">
                  {copy.home.footerLinkTerms}
                </Link>
                <Link to="/contact" className="block text-[#C8C0AA] hover:text-white">
                  {copy.home.footerLinkContact}
                </Link>
              </div>
            </div>
          </div>

          <EditorialDivider className="my-10 border-[#3F3C34]" />

          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#C8C0AA]">
            <span>
              © {formatNumber(new Date().getFullYear(), language)} {copy.home.footerCopyright}
            </span>
            <div className="flex items-center gap-4">
              <BookOpen className="w-3.5 h-3.5 text-[#E8D99C]" aria-hidden="true" />
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#E8D99C]" aria-hidden="true" />
              <span>{copy.home.footerLanguages}</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};
