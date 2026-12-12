import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bookmark,
  Check,
  Copy,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import {
  formatMinutes,
  formatNumber,
  formatPercent,
  formatTemplate,
  getSavedQuotes,
  t,
  toggleSavedQuote,
  type AppLanguage,
  type DailyMotivationResult,
  type SavedQuoteItem,
} from '../../../core/src';

export interface DailyProgressPopupModalProps {
  open: boolean;
  result: DailyMotivationResult | null;
  completedItems: number;
  totalItems: number;
  usedFocusFallback?: boolean;
  uidScope?: string;
  language: AppLanguage;
  onDrawAnotherQuote: () => void;
  onClose: () => void;
}

type ModalTab = 'overview' | 'factors' | 'saved';

export const DailyProgressPopupModal: React.FC<DailyProgressPopupModalProps> = ({
  open,
  result,
  completedItems,
  totalItems,
  usedFocusFallback = false,
  uidScope = 'default',
  language,
  onDrawAnotherQuote,
  onClose,
}) => {
  const copy = t(language);
  const mCopy = copy.motivation;

  const [activeTab, setActiveTab] = useState<ModalTab>('overview');
  const [savedList, setSavedList] = useState<SavedQuoteItem[]>(() => getSavedQuotes(uidScope));
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setActiveTab('overview');
      setSavedList(getSavedQuotes(uidScope));
      setCopiedId(null);
    }
  }, [open, uidScope]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open || !result) {
    return null;
  }

  const tier = result.tier;
  const breakdown = result.breakdown;
  const isCurrentSaved = savedList.some((item) => item.id === result.quote.id);

  const tierMetaLabel =
    tier === 'celebration'
      ? mCopy.tierCelebrationBadge
      : tier === 'momentum'
        ? mCopy.tierMomentumBadge
        : mCopy.tierCompassionBadge;

  const ringStrokeClass =
    tier === 'celebration'
      ? 'stroke-emerald-600 dark:stroke-emerald-400'
      : tier === 'momentum'
        ? 'stroke-[#24231F] dark:stroke-[#E8D99C]'
        : 'stroke-sky-600 dark:stroke-sky-400';

  const barFillClass =
    tier === 'celebration'
      ? 'bg-emerald-600 dark:bg-emerald-400'
      : tier === 'momentum'
        ? 'bg-[#24231F] dark:bg-[#E8D99C]'
        : 'bg-sky-600 dark:bg-sky-400';

  // SVG Radial Gauge geometry (compositor-friendly dashoffset transition)
  const radius = 48;
  const circumference = 2 * Math.PI * radius;
  const clampedPct = Math.max(0, Math.min(100, result.percent));
  const dashOffset = circumference - (clampedPct / 100) * circumference;

  const handleToggleSaveCurrent = () => {
    const updated = toggleSavedQuote(
      {
        id: result.quote.id,
        tier: result.quote.tier,
        theme: result.quote.theme,
        en: result.quote.en,
        bn: result.quote.bn,
        authorEn: result.quote.authorEn,
        authorBn: result.quote.authorBn,
      },
      uidScope
    );
    setSavedList(updated.saved);
  };

  const handleRemoveSaved = (item: SavedQuoteItem) => {
    const updated = toggleSavedQuote(item, uidScope);
    setSavedList(updated.saved);
  };

  const handleCopyQuote = async (id: string, text: string, author: string) => {
    const formatted = `“${text}” — ${author}`;
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(formatted);
      } catch {
        // Silent fallback if clipboard permission unavailable
      }
    }
    setCopiedId(id);
    setTimeout(() => {
      setCopiedId((prev) => (prev === id ? null : prev));
    }, 2000);
  };

  const factorRows: Array<{
    label: string;
    detail: string;
    percent: number;
  }> = [
    {
      label: mCopy.factorRoutine,
      detail: `${formatNumber(breakdown.routineCompleted, language)}/${formatNumber(breakdown.routineTotal, language)}`,
      percent: breakdown.routinePercent ?? 0,
    },
    {
      label: mCopy.factorTasks,
      detail: `${formatNumber(breakdown.tasksCompleted, language)}/${formatNumber(breakdown.tasksTotal, language)}`,
      percent: breakdown.taskPercent ?? 0,
    },
    {
      label: mCopy.factorFocus,
      detail: `${formatMinutes(breakdown.focusMinutesToday, language, copy.common.minuteUnitShort)} / ${formatMinutes(breakdown.dailyCapacityMinutes, language, copy.common.minuteUnitShort)}`,
      percent: breakdown.focusPercent,
    },
    {
      label: mCopy.factorHabits,
      detail: `${formatNumber(breakdown.habitsDoneToday, language)}/${formatNumber(breakdown.habitsTotal, language)}`,
      percent: breakdown.habitsTotal > 0 ? Math.round((breakdown.habitsDoneToday / breakdown.habitsTotal) * 100) : 0,
    },
    {
      label: mCopy.factorRevisions,
      detail: `${formatNumber(breakdown.revisionsDoneToday, language)}/${formatNumber(breakdown.revisionsDoneToday + breakdown.revisionsDueToday, language)}`,
      percent:
        breakdown.revisionsDoneToday + breakdown.revisionsDueToday > 0
          ? Math.round(
              (breakdown.revisionsDoneToday /
                (breakdown.revisionsDoneToday + breakdown.revisionsDueToday)) *
                100
            )
          : 0,
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="daily-motivation-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="relative w-full max-w-xl my-auto rounded-2xl border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#24231F] text-[#24231F] dark:text-[#FAF8F1] shadow-2xl max-h-[92vh] overflow-y-auto">
        {/* Sticky Modal Header Bar with Segmented Mode Tabs */}
        <div className="px-5 sm:px-7 pt-5 pb-4 border-b border-[#D8D0B9]/70 dark:border-[#3F3C34] space-y-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-medium text-[#5C584D] dark:text-[#C8C0AA] truncate">
              {tierMetaLabel}
              <span aria-hidden="true" className="mx-1.5">·</span>
              <span>{mCopy.timeWindows[result.timeWindow]}</span>
            </p>

            <button
              type="button"
              onClick={onClose}
              aria-label={copy.common.close}
              className="w-10 h-10 rounded-xl border border-[#D8D0B9] dark:border-[#3F3C34] bg-white/80 dark:bg-[#1B1A17] text-[#5C584D] dark:text-[#C8C0AA] hover:text-[#24231F] dark:hover:text-[#FAF8F1] flex items-center justify-center transition-colors shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Interactive 3-Segment Control */}
          <div
            role="tablist"
            aria-label={mCopy.dailyProgressBadge}
            className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#EFE7D1]/70 dark:bg-[#1B1A17] border border-[#D8D0B9]/60 dark:border-[#3F3C34]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'overview'}
              onClick={() => setActiveTab('overview')}
              className={`min-h-10 px-2.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap truncate ${
                activeTab === 'overview'
                  ? 'bg-white dark:bg-[#2E2C26] text-[#24231F] dark:text-[#FAF8F1] shadow-xs'
                  : 'text-[#5C584D] dark:text-[#C8C0AA] hover:text-[#24231F] dark:hover:text-[#FAF8F1]'
              }`}
            >
              {mCopy.tabOverview}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'factors'}
              onClick={() => setActiveTab('factors')}
              className={`min-h-10 px-2.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap truncate ${
                activeTab === 'factors'
                  ? 'bg-white dark:bg-[#2E2C26] text-[#24231F] dark:text-[#FAF8F1] shadow-xs'
                  : 'text-[#5C584D] dark:text-[#C8C0AA] hover:text-[#24231F] dark:hover:text-[#FAF8F1]'
              }`}
            >
              {mCopy.tabBreakdown}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'saved'}
              onClick={() => setActiveTab('saved')}
              className={`min-h-10 px-2.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap truncate tabular-nums ${
                activeTab === 'saved'
                  ? 'bg-white dark:bg-[#2E2C26] text-[#24231F] dark:text-[#FAF8F1] shadow-xs'
                  : 'text-[#5C584D] dark:text-[#C8C0AA] hover:text-[#24231F] dark:hover:text-[#FAF8F1]'
              }`}
            >
              {mCopy.tabSaved} ({formatNumber(savedList.length, language)})
            </button>
          </div>
        </div>

        {/* TAB 1: PULSE & FAMOUS QUOTE */}
        {activeTab === 'overview' && (
          <div className="px-5 sm:px-7 py-6 space-y-6">
            {/* Radial Progress Gauge + Algorithmic Emoji */}
            <div className="flex flex-col items-center text-center space-y-3">
              <div className="relative w-28 h-28 flex items-center justify-center">
                <svg className="w-28 h-28 -rotate-90" viewBox="0 0 112 112" aria-hidden="true">
                  <circle
                    cx="56"
                    cy="56"
                    r={radius}
                    fill="none"
                    strokeWidth="7"
                    className="stroke-[#E5DCC5] dark:stroke-[#38352E]"
                  />
                  <circle
                    cx="56"
                    cy="56"
                    r={radius}
                    fill="none"
                    strokeWidth="7"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={dashOffset}
                    className={`transition-all duration-500 ${ringStrokeClass}`}
                  />
                </svg>
                <span
                  key={result.quote.id + result.emoji}
                  className="absolute text-5xl select-none transition-transform duration-200"
                  role="img"
                  aria-label={result.title}
                >
                  {result.emoji}
                </span>
              </div>

              <div className="space-y-1.5 max-w-md">
                <h2
                  id="daily-motivation-modal-title"
                  className="font-editorial text-2xl sm:text-3xl text-[#24231F] dark:text-[#FAF8F1] leading-snug text-balance"
                >
                  {result.title}
                </h2>
                <p className="text-xs font-medium text-[#5C584D] dark:text-[#C8C0AA] tabular-nums">
                  <span>
                    {mCopy.dailyCompletionLabel}:{' '}
                    <strong className="text-[#24231F] dark:text-[#E8D99C]">
                      {formatPercent(result.percent, language)}
                    </strong>
                  </span>
                  <span aria-hidden="true" className="mx-1.5">·</span>
                  <span>
                    {!usedFocusFallback && totalItems > 0
                      ? formatTemplate(mCopy.completedBreakdown, {
                          done: formatNumber(completedItems, language),
                          total: formatNumber(totalItems, language),
                        })
                      : mCopy.noItemsPlannedHint}
                  </span>
                </p>
              </div>
            </div>

            {/* Algorithmic Narrative & Tomorrow Belief / Recovery Message */}
            <div className="space-y-3 text-center max-w-lg mx-auto">
              <p className="text-[15px] leading-relaxed text-[#24231F] dark:text-[#FAF8F1]">
                {result.primaryMessage}
              </p>

              {result.secondaryMessage && (
                <p className="text-[14px] font-medium leading-relaxed text-[#3D3A33] dark:text-[#E8D99C] pt-3 border-t border-[#D8D0B9]/60 dark:border-[#3F3C34]">
                  {result.secondaryMessage}
                </p>
              )}

              {result.contextualCoachNote && (
                <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA] leading-relaxed tabular-nums">
                  {result.contextualCoachNote}
                </p>
              )}
            </div>

            {/* Concrete Algorithmic Next Micro-Step */}
            <div className="pt-4 border-t border-[#D8D0B9]/70 dark:border-[#3F3C34] flex items-center justify-between gap-4">
              <div className="min-w-0 space-y-0.5">
                <p className="text-[11px] font-semibold tracking-wide text-[#7A7462] dark:text-[#C8C0AA]">
                  {mCopy.nextStepEyebrow}
                </p>
                <p className="text-xs sm:text-sm font-semibold text-[#24231F] dark:text-[#FAF8F1] truncate">
                  {result.nextMicroStep.title}
                </p>
              </div>

              <Link
                to={result.nextMicroStep.route}
                onClick={onClose}
                className="min-h-10 px-3.5 py-2 rounded-xl border border-[#D8D0B9] dark:border-[#524E44] bg-white dark:bg-[#1B1A17] hover:bg-[#F2E8C8]/60 dark:hover:bg-[#2E2C26] text-xs font-semibold text-[#24231F] dark:text-[#FAF8F1] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <span>{mCopy.openActionBtn}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {/* Editorial Famous Quote Section (Hairline Dividers, Zero Nested Card Clutter) */}
            <div className="pt-5 border-t border-[#D8D0B9]/80 dark:border-[#3F3C34] space-y-3">
              <div className="flex items-center justify-between gap-3 text-xs text-[#5C584D] dark:text-[#C8C0AA]">
                <span>
                  {mCopy.famousQuoteLabel}
                  <span aria-hidden="true" className="mx-1.5">·</span>
                  <span>{mCopy.themes[result.quote.theme]}</span>
                </span>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleToggleSaveCurrent}
                    className={`min-h-9 px-2.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                      isCurrentSaved
                        ? 'bg-[#E8D99C] text-[#24231F] dark:bg-[#E8D99C] dark:text-[#24231F]'
                        : 'hover:bg-[#EFE7D1]/70 dark:hover:bg-[#2E2C26] text-[#5C584D] dark:text-[#C8C0AA]'
                    }`}
                  >
                    <Bookmark className={`w-3.5 h-3.5 ${isCurrentSaved ? 'fill-current' : ''}`} />
                    <span>{isCurrentSaved ? mCopy.savedQuoteBtn : mCopy.saveQuoteBtn}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      void handleCopyQuote(result.quote.id, result.quote.text, result.quote.author)
                    }
                    className="min-h-9 px-2.5 py-1.5 rounded-lg hover:bg-[#EFE7D1]/70 dark:hover:bg-[#2E2C26] text-xs font-medium text-[#5C584D] dark:text-[#C8C0AA] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    {copiedId === result.quote.id ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span>{mCopy.copiedQuoteBtn}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>{mCopy.copyQuoteBtn}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <blockquote className="font-editorial text-lg sm:text-xl italic leading-relaxed text-[#24231F] dark:text-[#FAF8F1]">
                “{result.quote.text}”
              </blockquote>
              <p className="text-xs font-semibold text-[#5C584D] dark:text-[#E8D99C] text-right">
                — {result.quote.author}
              </p>
            </div>
          </div>
        )}

        {/* TAB 2: TRANSPARENT ALGORITHMIC SCORE FACTORS */}
        {activeTab === 'factors' && (
          <div className="px-5 sm:px-7 py-6 space-y-6">
            {/* Summary Metrics Strip */}
            <div className="grid grid-cols-3 gap-4 pb-5 border-b border-[#D8D0B9]/70 dark:border-[#3F3C34]">
              <div>
                <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">{mCopy.weightedMomentumLabel}</p>
                <p className="mt-1 font-editorial text-2xl sm:text-3xl tabular-nums text-[#24231F] dark:text-[#FAF8F1]">
                  {formatPercent(result.weightedScore, language)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">{mCopy.factorPrioritySummary}</p>
                <p className="mt-1 font-editorial text-2xl sm:text-3xl tabular-nums text-[#24231F] dark:text-[#FAF8F1]">
                  {formatNumber(breakdown.highPriorityDone, language)}/
                  {formatNumber(breakdown.highPriorityTotal, language)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">{mCopy.streakLabel}</p>
                <p className="mt-1 font-editorial text-2xl sm:text-3xl tabular-nums text-[#24231F] dark:text-[#FAF8F1]">
                  {formatNumber(breakdown.activeStudyStreakDays, language)}
                  {mCopy.dayUnit}
                </p>
              </div>
            </div>

            {/* Individual Factor Bars */}
            <div className="space-y-4">
              {factorRows.map((row) => (
                <div key={row.label} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-[#24231F] dark:text-[#FAF8F1]">
                      {row.label}
                    </span>
                    <span className="font-mono tabular-nums text-[#5C584D] dark:text-[#C8C0AA]">
                      {row.detail} · {formatPercent(row.percent, language)}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-[#EFE7D1] dark:bg-[#1B1A17] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${barFillClass}`}
                      style={{ width: `${Math.max(2, Math.min(100, row.percent))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-4 border-t border-[#D8D0B9]/70 dark:border-[#3F3C34] flex flex-wrap items-center justify-between gap-2 text-xs text-[#5C584D] dark:text-[#C8C0AA]">
              <span>{mCopy.trajectories[result.trajectory]}</span>
              <span>{mCopy.timeWindows[result.timeWindow]}</span>
            </div>
          </div>
        )}

        {/* TAB 3: SAVED PERSONAL QUOTE BOOKMARKS */}
        {activeTab === 'saved' && (
          <div className="px-5 sm:px-7 py-6">
            {savedList.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <Bookmark className="w-7 h-7 mx-auto text-[#7A7462] dark:text-[#C8C0AA]" />
                <p className="font-editorial text-xl text-[#24231F] dark:text-[#FAF8F1]">
                  {mCopy.savedEmptyTitle}
                </p>
                <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA] max-w-sm mx-auto leading-relaxed">
                  {mCopy.savedEmptyDesc}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#D8D0B9]/70 dark:divide-[#3F3C34]">
                {savedList.map((item) => {
                  const quoteText = language === 'bn' ? item.bn : item.en;
                  const quoteAuthor = language === 'bn' ? item.authorBn : item.authorEn;
                  return (
                    <div key={item.id} className="py-4 first:pt-0 last:pb-0 space-y-2">
                      <blockquote className="font-editorial text-base sm:text-lg italic leading-relaxed text-[#24231F] dark:text-[#FAF8F1]">
                        “{quoteText}”
                      </blockquote>
                      <div className="flex items-center justify-between gap-3 text-xs text-[#5C584D] dark:text-[#C8C0AA]">
                        <span>
                          — {quoteAuthor}
                          <span aria-hidden="true" className="mx-1.5">·</span>
                          <span>{mCopy.themes[item.theme]}</span>
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleCopyQuote(item.id, quoteText, quoteAuthor)}
                            className="p-2 rounded-lg hover:bg-[#EFE7D1]/70 dark:hover:bg-[#2E2C26] transition-colors"
                            aria-label={mCopy.copyQuoteBtn}
                          >
                            {copiedId === item.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveSaved(item)}
                            className="p-2 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
                            aria-label={mCopy.removeSavedAria}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Modal Footer Action Row */}
        <div className="px-5 sm:px-7 py-4 border-t border-[#D8D0B9]/70 dark:border-[#3F3C34] flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={() => {
              onDrawAnotherQuote();
              if (activeTab !== 'overview') setActiveTab('overview');
            }}
            className="min-h-11 px-4 py-2.5 rounded-xl border border-[#D8D0B9] dark:border-[#3F3C34] bg-white dark:bg-[#1B1A17] hover:bg-[#F2E8C8]/50 dark:hover:bg-[#2F2C25] text-xs font-semibold text-[#24231F] dark:text-[#FAF8F1] inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{mCopy.anotherQuoteBtn}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="min-h-11 px-5 py-2.5 rounded-xl bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F] hover:opacity-90 text-xs font-semibold inline-flex items-center justify-center gap-2 transition-opacity shadow-xs whitespace-nowrap"
          >
            <span>{mCopy.continueBtn}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
