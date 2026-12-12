import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Calendar,
  Clock,
  School,
  Bell,
  ArrowRight,
  Sparkles,
  Check,
  CheckCircle2,
  Play,
  Award,
  Radio,
} from 'lucide-react';
import {
  evaluateLiveRoutineStatus,
  formatDurationHMS,
  formatNumber,
  formatPercent,
  formatTemplate,
  getMsUntilNextMidnight,
  getZonedDateAndDay,
  normalizeSafeTimezone,
  t,
  toLocalizedDigits,
  type AppLanguage,
  type LiveRoutineStatus,
  type Subject,
  type WeekDayKey,
  type WeekRoutine,
} from '../../../../packages/core/src';

interface LiveDayDisplayProps {
  language: AppLanguage;
  timezone?: string | null;
  weekRoutine?: WeekRoutine | null;
  subjects?: Subject[];
  completedRoutineIdsByDate?: Record<string, string[]>;
  completedRoutineSessionIds?: string[];
  dailyProgressPercent?: number;
  onToggleRoutineSessionDone?: (sessionId: string, sessionDateKey?: string) => void;
  onOpenProgressPopup?: () => void;
  onDayChange?: (dayKey: WeekDayKey, dateKey: string) => void;
}

/**
 * Isolated Digital Clock component.
 * Ticking every second only re-renders this tiny element, leaving the rest of the
 * dashboard and surrounding components completely undisturbed.
 */
export const LiveDigitalClock: React.FC<{
  timezone?: string | null;
  language: AppLanguage;
  showSeconds?: boolean;
}> = ({ timezone, language, showSeconds = true }) => {
  const [use24Hour, setUse24Hour] = useState<boolean>(() => {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem('study_cake_clock_24h') === 'true';
    }
    return false;
  });

  const [timeState, setTimeState] = useState(() => getCurrentTimeParts(timezone, use24Hour));

  function toggleFormat() {
    setUse24Hour((prev) => {
      const next = !prev;
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('study_cake_clock_24h', String(next));
      }
      return next;
    });
  }

  useEffect(() => {
    const update = () => {
      setTimeState(getCurrentTimeParts(timezone, use24Hour));
    };

    update();
    const interval = setInterval(update, 1000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        update();
      }
    };
    window.addEventListener('focus', update);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', update);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [timezone, use24Hour]);

  const { hh, mm, ss, period } = timeState;

  const displayHH = toLocalizedDigits(hh, language);
  const displayMM = toLocalizedDigits(mm, language);
  const displaySS = toLocalizedDigits(ss, language);

  return (
    <button
      type="button"
      onClick={toggleFormat}
      title={use24Hour ? 'Switch to 12-hour format' : 'Switch to 24-hour format'}
      className="group inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-[#24231F] border border-[#D8D0B9] dark:border-[#3F3C34] hover:border-[#24231F] dark:hover:border-[#E8D99C] transition-all shadow-xs cursor-pointer select-none text-left"
      aria-label="Digital Clock"
    >
      <Clock className="w-3.5 h-3.5 text-[#5C584D] dark:text-[#E8D99C] group-hover:rotate-12 transition-transform shrink-0" />
      <span className="font-mono text-xs sm:text-sm font-semibold tabular-nums text-[#24231F] dark:text-[#FAF8F1]">
        {displayHH}
        <span className="animate-pulse opacity-70">:</span>
        {displayMM}
        {showSeconds && (
          <>
            <span className="opacity-40 text-[11px]">:</span>
            <span className="text-[11px] text-[#5C584D] dark:text-[#C8C0AA]">{displaySS}</span>
          </>
        )}
      </span>
      {period && (
        <span className="text-[10px] font-bold uppercase tracking-wider text-[#7A7462] dark:text-[#C8C0AA] ml-0.5">
          {period}
        </span>
      )}
    </button>
  );
};

function getCurrentTimeParts(
  timezone?: string | null,
  use24Hour = false
): {
  hh: string;
  mm: string;
  ss: string;
  period?: string;
} {
  const tz = normalizeSafeTimezone(timezone);
  const now = new Date();

  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: use24Hour ? 'h23' : 'h12',
  });

  const parts = formatter.formatToParts(now);
  let hh = '12';
  let mm = '00';
  let ss = '00';
  let period = '';

  for (const p of parts) {
    if (p.type === 'hour') hh = p.value.padStart(2, '0');
    if (p.type === 'minute') mm = p.value.padStart(2, '0');
    if (p.type === 'second') ss = p.value.padStart(2, '0');
    if (p.type === 'dayPeriod') period = p.value;
  }

  return { hh, mm, ss, period: use24Hour ? undefined : period };
}

function formatZonedLongDate(date: Date, timezone: string, language: AppLanguage): string {
  const tz = normalizeSafeTimezone(timezone);
  const locale = language === 'bn' ? 'bn-BD' : 'en-US';

  try {
    return new Intl.DateTimeFormat(locale, {
      timeZone: tz,
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(date);
  } catch {
    return date.toDateString();
  }
}

/**
 * Isolated 1-second ticking wrapper for the Overview Active Subject Spotlight
 * + Right-Side Today's Study Plan card so heavy analytics charts never re-render every second.
 */
const LiveRoutineSyncArea: React.FC<{
  language: AppLanguage;
  tz: string;
  zonedInfo: ReturnType<typeof getZonedDateAndDay>;
  longDateStr: string;
  weekRoutine?: WeekRoutine | null;
  subjects: Subject[];
  completedRoutineIdsByDate?: Record<string, string[]>;
  completedRoutineSessionIds: string[];
  dailyProgressPercent?: number;
  onToggleRoutineSessionDone?: (sessionId: string, sessionDateKey?: string) => void;
  onOpenProgressPopup?: () => void;
}> = ({
  language,
  tz,
  zonedInfo,
  longDateStr,
  weekRoutine,
  subjects,
  completedRoutineIdsByDate,
  completedRoutineSessionIds,
  dailyProgressPercent,
  onToggleRoutineSessionDone,
  onOpenProgressPopup,
}) => {
  const [tickNow, setTickNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const syncTick = () => setTickNow(new Date());
    syncTick();
    const timer = setInterval(syncTick, 1000);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') syncTick();
    };
    window.addEventListener('focus', syncTick);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', syncTick);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const copy = t(language);
  const isBn = language === 'bn';
  const displayedDayName = isBn ? zonedInfo.dayNameBn : zonedInfo.dayNameEn;
  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  const liveStatus: LiveRoutineStatus = useMemo(
    () =>
      evaluateLiveRoutineStatus({
        weekRoutine,
        subjects,
        completedRoutineIdsByDate,
        completedIdsToday: completedRoutineSessionIds,
        timezone: tz,
        now: tickNow,
      }),
    [weekRoutine, subjects, completedRoutineIdsByDate, completedRoutineSessionIds, tz, tickNow]
  );

  const todayEntry = weekRoutine?.days?.[liveStatus.dayKey] ?? null;
  const primaryActive = liveStatus.primaryActive;
  const activeSubjectName =
    primaryActive?.subject?.name || copy.dashboard.activeSubjectGeneral;
  const activeSubjectIcon = primaryActive?.subject?.icon || '📖';

  const suggestedFocusMinutes = primaryActive
    ? Math.max(5, Math.min(180, Math.round(primaryActive.remainingSeconds / 60)))
    : 25;

  return (
    <div className="relative z-10 space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        {/* Left Side: Large Live Day & Date Display */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F] text-[11px] font-bold uppercase tracking-wider shadow-xs">
              <Sparkles className="w-3 h-3 text-[#E8D99C] dark:text-[#24231F]" />
              <span>{isBn ? 'আজ' : 'TODAY'}</span>
            </span>

            <p className="text-xs sm:text-sm font-medium text-[#5C584D] dark:text-[#C8C0AA]">
              {longDateStr}
            </p>

            <LiveDigitalClock timezone={tz} language={language} showSeconds={true} />
          </div>

          <div className="pt-1">
            <h2 className="font-editorial text-5xl sm:text-6xl lg:text-7xl font-bold tracking-tight text-[#24231F] dark:text-[#FAF8F1] leading-none transition-all duration-300">
              {displayedDayName}
            </h2>
            <p className="mt-2 text-xs sm:text-[13px] font-medium text-[#7A7462] dark:text-[#A8A18E]">
              {isBn
                ? `আপনার স্থানীয় সময় অঞ্চল (${tz}) অনুযায়ী আজকের দিনটি সাজানো হয়েছে`
                : `Synchronized with your local schedule & timezone (${tz})`}
            </p>
          </div>
        </div>

        {/* Right Side: Today's Routine Sync Summary Card */}
        <div className="lg:max-w-md w-full shrink-0">
          <div className="p-4 sm:p-5 rounded-xl bg-white/80 dark:bg-[#2A2823]/80 backdrop-blur-xs border border-[#D8D0B9]/80 dark:border-[#3F3C34] shadow-xs space-y-3.5">
            <div className="flex items-center justify-between pb-2.5 border-b border-[#D8D0B9]/50 dark:border-[#3F3C34]">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#24231F] dark:text-[#E8D99C]" />
                <span className="text-xs font-bold uppercase tracking-wider text-[#24231F] dark:text-[#FAF8F1]">
                  {isBn ? 'আজকের পাঠ পরিকল্পনা' : "Today's Study Plan"}
                </span>
              </div>
              <Link
                to="/app/routine"
                className="text-[11px] font-semibold text-[#5C584D] dark:text-[#C8C0AA] hover:text-[#24231F] dark:hover:text-[#FAF8F1] underline underline-offset-4 flex items-center gap-1"
              >
                <span>{isBn ? 'রুটিন পরিবর্তন' : 'Edit Routine'}</span>
                <ArrowRight className="w-3 h-3" />
              </Link>
            </div>

            {todayEntry?.school?.enabled ? (
              <div className="flex items-center justify-between p-2.5 rounded-lg bg-[#FAF8F1] dark:bg-[#1B1A17] border border-[#D8D0B9]/40 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <School className="w-3.5 h-3.5 text-[#5C584D] dark:text-[#C8C0AA] shrink-0" />
                  <span className="font-medium text-[#24231F] dark:text-[#FAF8F1] truncate">
                    {todayEntry.school.institutionName || (isBn ? 'স্কুল / কলেজ' : 'School/College')}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono text-[11px] tabular-nums text-[#5C584D] dark:text-[#C8C0AA]">
                    {toLocalizedDigits(todayEntry.school.startTime, language)} -{' '}
                    {toLocalizedDigits(todayEntry.school.endTime, language)}
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                      liveStatus.schoolStatus === 'ongoing'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : liveStatus.schoolStatus === 'upcoming'
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                          : 'bg-gray-100 text-gray-700 dark:bg-zinc-800 dark:text-zinc-300'
                    }`}
                  >
                    {liveStatus.schoolStatus === 'ongoing'
                      ? isBn
                        ? 'চলমান'
                        : 'Active'
                      : liveStatus.schoolStatus === 'upcoming'
                        ? isBn
                          ? 'আসন্ন'
                          : 'Upcoming'
                        : isBn
                          ? 'সমাপ্ত'
                          : 'Done'}
                  </span>
                </div>
              </div>
            ) : null}

            {/* Active Session or Next Session inside Summary Card */}
            {primaryActive ? (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1 font-bold text-emerald-800 dark:text-emerald-300">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                    <span>{isBn ? 'এখন পড়ার সময় চলছে' : 'Session In Progress'}</span>
                  </span>
                  <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {toLocalizedDigits(primaryActive.session.startTime, language)} -{' '}
                    {toLocalizedDigits(primaryActive.session.endTime, language)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#24231F] dark:text-[#FAF8F1] truncate">
                      {activeSubjectIcon} {activeSubjectName}
                    </p>
                    {primaryActive.session.chapterName && (
                      <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA] truncate">
                        {primaryActive.session.chapterName}
                      </p>
                    )}
                  </div>
                  <Link
                    to={
                      primaryActive.session.subjectId
                        ? `/app/focus?subjectId=${encodeURIComponent(primaryActive.session.subjectId)}&minutes=${suggestedFocusMinutes}`
                        : `/app/focus?minutes=${suggestedFocusMinutes}`
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F] text-xs font-semibold hover:opacity-90 transition-opacity shrink-0 shadow-xs"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>{isBn ? 'ফোকাস ল্যাব' : 'Focus Lab'}</span>
                  </Link>
                </div>
              </div>
            ) : liveStatus.nextUpcoming ? (
              <div className="p-3 rounded-xl bg-[#FAF8F1] dark:bg-[#1B1A17] border border-[#D8D0B9]/60 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#5C584D] dark:text-[#C8C0AA] flex items-center gap-1">
                    <Clock className="w-3 h-3 text-[#A87B65]" />
                    <span>
                      {isBn
                        ? `পরবর্তী সেশন (${toLocalizedDigits(Math.ceil(liveStatus.nextUpcoming.secondsUntilStart / 60), language)} মিনিট পর)`
                        : `Next Session (in ${Math.ceil(liveStatus.nextUpcoming.secondsUntilStart / 60)}m)`}
                    </span>
                  </span>
                  <span className="font-mono text-xs tabular-nums text-[#24231F] dark:text-[#FAF8F1]">
                    {toLocalizedDigits(liveStatus.nextUpcoming.session.startTime, language)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[13px] font-bold text-[#24231F] dark:text-[#FAF8F1] truncate">
                      {liveStatus.nextUpcoming.subject?.icon || '📖'}{' '}
                      {liveStatus.nextUpcoming.subject?.name || (isBn ? 'পড়াশোনা' : 'Study')}
                    </p>
                    {liveStatus.nextUpcoming.session.chapterName && (
                      <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA] truncate">
                        {liveStatus.nextUpcoming.session.chapterName}
                      </p>
                    )}
                  </div>
                  {liveStatus.nextUpcoming.session.alarmEnabled && (
                    <span
                      title="Automatic reminder active"
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-[#E8D99C]/60 dark:bg-[#3F3C34] text-[#24231F] dark:text-[#FAF8F1] shrink-0"
                    >
                      <Bell className="w-3 h-3" />
                      <span>
                        {toLocalizedDigits(liveStatus.nextUpcoming.session.reminderMinutesBefore, language)}m
                      </span>
                    </span>
                  )}
                </div>
              </div>
            ) : liveStatus.totalSessionsToday > 0 ? (
              <div className="p-2.5 rounded-lg bg-[#FAF8F1] dark:bg-[#1B1A17] border border-[#D8D0B9]/40 text-xs flex items-center justify-between">
                <span className="text-[#5C584D] dark:text-[#C8C0AA] flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span>
                    {isBn
                      ? `আজকের নির্ধারিত ${toLocalizedDigits(liveStatus.totalSessionsToday, language)}টি সেশন সম্পন্ন হয়েছে`
                      : `All ${liveStatus.totalSessionsToday} routine sessions completed today`}
                  </span>
                </span>
                <Link to="/app/routine" className="font-bold underline text-[#24231F] dark:text-[#E8D99C]">
                  {isBn ? 'রুটিন দেখুন' : 'View'}
                </Link>
              </div>
            ) : (
              <div className="p-3 rounded-lg bg-[#FAF8F1] dark:bg-[#1B1A17] border border-dashed border-[#D8D0B9] dark:border-[#3F3C34] text-xs space-y-2">
                <p className="text-[#5C584D] dark:text-[#C8C0AA]">
                  {isBn
                    ? 'আজকের জন্য কোনো পাঠ পরিকল্পনা নির্ধারিত নেই। শান্ত সময় উপভোগ করুন বা নতুন রুটিন যোগ করুন।'
                    : 'No study sessions scheduled for today. Enjoy a calm pause or customize your routine.'}
                </p>
                <Link
                  to="/app/routine"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#24231F] dark:text-[#E8D99C] hover:underline"
                >
                  <span>{isBn ? 'সাপ্তাহিক রুটিন তৈরি করুন' : 'Setup Week Routine'}</span>
                  <ArrowRight className="w-3 h-3" />
                </Link>
              </div>
            )}

            {/* Interactive Routine Completion Checklist */}
            {todayEntry?.studySessions && todayEntry.studySessions.length > 0 && onToggleRoutineSessionDone && (
              <div className="pt-2.5 border-t border-[#D8D0B9]/50 dark:border-[#3F3C34] space-y-2">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#5C584D] dark:text-[#C8C0AA]">
                  <span>{copy.routine.markSessionDone}</span>
                  <span className="tabular-nums text-[#24231F] dark:text-[#E8D99C]">
                    {formatNumber(liveStatus.completedSessionsTodayCount, language)}/
                    {formatNumber(todayEntry.studySessions.length, language)}
                  </span>
                </div>
                <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                  {todayEntry.studySessions.map((session) => {
                    const isDone = completedRoutineSessionIds.includes(session.id);
                    const sub = subjectMap.get(session.subjectId);
                    return (
                      <button
                        key={session.id}
                        type="button"
                        onClick={() => onToggleRoutineSessionDone(session.id)}
                        className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-lg border text-left text-xs transition-colors ${
                          isDone
                            ? 'bg-emerald-50/80 border-emerald-200 dark:bg-emerald-950/30 dark:border-emerald-800/60'
                            : 'bg-[#FAF8F1] dark:bg-[#1B1A17] border-[#D8D0B9]/60 dark:border-[#3F3C34] hover:border-[#24231F]/40'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                              isDone
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : 'border-[#5C584D] dark:border-[#C8C0AA]'
                            }`}
                          >
                            {isDone && <Check className="w-3 h-3" />}
                          </span>
                          <span
                            className={`truncate font-medium ${
                              isDone
                                ? 'line-through text-[#5C584D] dark:text-[#9E9580]'
                                : 'text-[#24231F] dark:text-[#FAF8F1]'
                            }`}
                          >
                            {sub?.icon || '📖'} {sub?.name || (isBn ? 'পড়াশোনা' : 'Study')}
                          </span>
                        </div>
                        <span className="font-mono text-[10px] tabular-nums text-[#5C584D] dark:text-[#C8C0AA] shrink-0">
                          {toLocalizedDigits(session.startTime, language)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Algorithmic Daily Progress & Quote Popup Trigger */}
            {onOpenProgressPopup && (
              <button
                type="button"
                onClick={onOpenProgressPopup}
                className="w-full min-h-10 px-3.5 py-2 rounded-xl bg-[#E8D99C]/75 hover:bg-[#E8D99C] dark:bg-[#3F3C34] dark:hover:bg-[#4D493F] border border-[#D8D0B9] dark:border-[#524E44] flex items-center justify-between gap-2 text-xs font-semibold text-[#24231F] dark:text-[#FAF8F1] transition-colors shadow-xs"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Award className="w-3.5 h-3.5 text-[#A87B65] dark:text-[#E8D99C]" />
                  <span>{copy.motivation.checkProgressBtn}</span>
                </span>
                {dailyProgressPercent !== undefined && (
                  <span className="px-2 py-0.5 rounded-full bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F] text-[11px] font-bold tabular-nums">
                    {formatPercent(dailyProgressPercent, language)}
                  </span>
                )}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Prominent Full-Width Overview Live Scheduled Subject Banner */}
      {primaryActive ? (
        <div
          data-testid="overview-active-subject-banner"
          className="rounded-xl border border-emerald-300 dark:border-emerald-700/70 bg-white/95 dark:bg-[#1B1A17]/95 p-4 sm:p-5 shadow-xs space-y-3.5"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/70 flex items-center justify-center text-2xl shrink-0">
                {activeSubjectIcon}
              </div>
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[11px] font-bold uppercase tracking-wider">
                    <Radio className="w-3 h-3 animate-pulse" />
                    <span>{copy.dashboard.activeSubjectBadge}</span>
                  </span>
                  <span className="font-mono text-xs font-semibold text-[#5C584D] dark:text-[#C8C0AA] tabular-nums">
                    {toLocalizedDigits(primaryActive.session.startTime, language)} –{' '}
                    {toLocalizedDigits(primaryActive.session.endTime, language)}
                  </span>
                  {primaryActive.isCompleted && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 text-[11px] font-bold">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>{copy.dashboard.activeSubjectCompletedBadge}</span>
                    </span>
                  )}
                </div>

                <h3 className="font-editorial text-xl sm:text-2xl font-bold text-[#24231F] dark:text-[#FAF8F1] leading-snug">
                  {formatTemplate(copy.dashboard.activeSubjectHeadline, {
                    subject: activeSubjectName,
                  })}
                </h3>

                {(primaryActive.session.chapterName || primaryActive.session.notes) && (
                  <p className="text-xs sm:text-sm text-[#5C584D] dark:text-[#C8C0AA]">
                    {primaryActive.session.chapterName}
                    {primaryActive.session.chapterName && primaryActive.session.notes ? ' · ' : ''}
                    {primaryActive.session.notes}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-3 shrink-0">
              <div className="px-3.5 py-2 rounded-xl bg-[#FAF8F1] dark:bg-[#24231F] border border-[#D8D0B9] dark:border-[#3F3C34] text-left sm:text-right">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#5C584D] dark:text-[#C8C0AA]">
                  {copy.dashboard.activeSubjectRemaining}
                </p>
                <p
                  data-testid="active-subject-countdown"
                  className="font-mono text-lg sm:text-xl font-bold tabular-nums text-[#24231F] dark:text-[#E8D99C]"
                >
                  {formatDurationHMS(primaryActive.remainingSeconds, language)}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {onToggleRoutineSessionDone && (
                  <button
                    type="button"
                    onClick={() =>
                      onToggleRoutineSessionDone(
                        primaryActive.session.id,
                        primaryActive.sessionDateKey
                      )
                    }
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold border transition-colors ${
                      primaryActive.isCompleted
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-[#FAF8F1] dark:bg-[#24231F] text-[#24231F] dark:text-[#FAF8F1] border-[#D8D0B9] dark:border-[#3F3C34] hover:border-emerald-600'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>
                      {primaryActive.isCompleted
                        ? copy.dashboard.activeSubjectCompletedBadge
                        : copy.dashboard.activeSubjectMarkDone}
                    </span>
                  </button>
                )}

                <Link
                  to={
                    primaryActive.session.subjectId
                      ? `/app/focus?subjectId=${encodeURIComponent(primaryActive.session.subjectId)}&minutes=${suggestedFocusMinutes}`
                      : `/app/focus?minutes=${suggestedFocusMinutes}`
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F] text-xs font-semibold hover:opacity-90 transition-opacity shadow-xs"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>{copy.dashboard.activeSubjectStartFocus}</span>
                </Link>
              </div>
            </div>
          </div>

          <div className="space-y-1">
            <div className="h-2 w-full rounded-full bg-[#EFE8D1] dark:bg-[#2D2B24] overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-600 dark:bg-emerald-400 transition-all duration-500"
                style={{ width: `${primaryActive.progressPercent}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-[#5C584D] dark:text-[#C8C0AA] tabular-nums">
              <span>
                {formatTemplate(copy.dashboard.activeSubjectElapsed, {
                  percent: formatPercent(primaryActive.progressPercent, language),
                })}
              </span>
              {liveStatus.activeSessions.length > 1 && (
                <span>
                  +{formatNumber(liveStatus.activeSessions.length - 1, language)}{' '}
                  {isBn ? 'আরও সক্রিয় বিষয়' : 'more concurrent session'}
                </span>
              )}
            </div>
          </div>
        </div>
      ) : liveStatus.nextUpcoming ? (
        <div
          data-testid="overview-upcoming-subject-banner"
          className="rounded-xl border border-[#D8D0B9] dark:border-[#3F3C34] bg-white/85 dark:bg-[#24231F]/85 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-lg shrink-0">{liveStatus.nextUpcoming.subject?.icon || '📖'}</span>
            <p className="text-[#24231F] dark:text-[#FAF8F1] font-medium truncate">
              <span className="font-bold">{copy.dashboard.upcomingSubjectPrefix}: </span>
              <span>
                {liveStatus.nextUpcoming.subject?.name || copy.dashboard.activeSubjectGeneral}
              </span>{' '}
              <span className="text-[#5C584D] dark:text-[#C8C0AA] tabular-nums">
                —{' '}
                {formatTemplate(copy.dashboard.upcomingSubjectStartsIn, {
                  time: toLocalizedDigits(liveStatus.nextUpcoming.session.startTime, language),
                  countdown: formatDurationHMS(liveStatus.nextUpcoming.secondsUntilStart, language),
                })}
              </span>
            </p>
          </div>
          <Link
            to="/app/routine"
            className="inline-flex items-center gap-1 font-semibold text-[#24231F] dark:text-[#E8D99C] underline underline-offset-4 shrink-0 self-start sm:self-auto"
          >
            <span>{isBn ? 'রুটিন দেখুন' : 'Open Routine'}</span>
            <ArrowRight className="w-3 h-3" />
          </Link>
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-[#D8D0B9] dark:border-[#3F3C34] bg-white/60 dark:bg-[#24231F]/60 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#5C584D] dark:text-[#C8C0AA]">
          <span>{copy.dashboard.noSubjectScheduledPrompt}</span>
          <Link
            to="/app/routine"
            className="inline-flex items-center gap-1 font-semibold text-[#24231F] dark:text-[#E8D99C] underline underline-offset-4 shrink-0"
          >
            <span>{isBn ? 'রুটিন সাজান' : 'Week Routine'}</span>
            <ArrowRight className="w-3 h-3" />
          </Link>
        </div>
      )}
    </div>
  );
};

/**
 * Large Live Day Display & Weekly Routine Sync Banner
 */
export const LiveDayDisplay: React.FC<LiveDayDisplayProps> = ({
  language,
  timezone,
  weekRoutine,
  subjects = [],
  completedRoutineIdsByDate,
  completedRoutineSessionIds = [],
  dailyProgressPercent,
  onToggleRoutineSessionDone,
  onOpenProgressPopup,
  onDayChange,
}) => {
  const tz = useMemo(() => normalizeSafeTimezone(timezone), [timezone]);

  const [zonedInfo, setZonedInfo] = useState(() => getZonedDateAndDay(new Date(), tz));
  const [longDateStr, setLongDateStr] = useState(() => formatZonedLongDate(new Date(), tz, language));

  useEffect(() => {
    let midnightTimer: ReturnType<typeof setTimeout> | undefined;

    const syncDay = () => {
      const now = new Date();
      const updated = getZonedDateAndDay(now, tz);
      setZonedInfo((prev) => {
        if (prev.dayKey !== updated.dayKey || prev.dateKey !== updated.dateKey) {
          onDayChange?.(updated.dayKey, updated.dateKey);
          return updated;
        }
        return prev;
      });
      setLongDateStr(formatZonedLongDate(now, tz, language));

      const msUntilMidnight = getMsUntilNextMidnight(tz, now);
      midnightTimer = setTimeout(syncDay, msUntilMidnight);
    };

    const initialMs = getMsUntilNextMidnight(tz, new Date());
    midnightTimer = setTimeout(syncDay, initialMs);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncDay();
      }
    };
    window.addEventListener('focus', syncDay);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      if (midnightTimer) clearTimeout(midnightTimer);
      window.removeEventListener('focus', syncDay);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [tz, language, onDayChange]);

  return (
    <div className="relative overflow-hidden rounded-2xl border border-[#D8D0B9] dark:border-[#3F3C34] bg-linear-to-br from-[#FAF8F1] via-[#F5EEDC] to-[#EFE4C8] dark:from-[#24231F] dark:via-[#1F1E1A] dark:to-[#181714] p-6 sm:p-8 shadow-xs">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-6 -bottom-10 select-none text-[#24231F]/4 dark:text-white/3 font-editorial text-[140px] sm:text-[180px] font-bold leading-none tracking-tighter"
      >
        {zonedInfo.dayNameEn.slice(0, 3)}
      </div>

      <LiveRoutineSyncArea
        language={language}
        tz={tz}
        zonedInfo={zonedInfo}
        longDateStr={longDateStr}
        weekRoutine={weekRoutine}
        subjects={subjects}
        completedRoutineIdsByDate={completedRoutineIdsByDate}
        completedRoutineSessionIds={completedRoutineSessionIds}
        dailyProgressPercent={dailyProgressPercent}
        onToggleRoutineSessionDone={onToggleRoutineSessionDone}
        onOpenProgressPopup={onOpenProgressPopup}
      />
    </div>
  );
};
