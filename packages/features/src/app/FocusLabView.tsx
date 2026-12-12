import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Pause, Play, RotateCcw, Square } from 'lucide-react';
import {
  calculateFocusConsistency,
  formatClockDigits,
  formatFocusMode,
  formatFocusOutcome,
  formatLocalizedDate,
  formatMinutes,
  formatNumber,
  formatPercent,
  formatTemplate,
  t,
  toDateKey,
  type FocusMode,
} from '../../../core/src';
import { EditorialCard, EmptyState, FeedbackBanner } from '../../../design-system/src';
import { dispatchImmediateNotification, unlockAlarmAudio } from '../../../notifications/src';
import { useStudyCakeStore } from '../../../../apps/web/src/store/useStudyCakeStore';

interface ActiveTimerSnapshot {
  mode: FocusMode;
  subjectId: string;
  plannedMinutes: number;
  status: 'idle' | 'running' | 'paused';
  startedAtMs: number | null;
  endAtMs: number | null;
  pausedRemainingMs: number;
}

const STORAGE_KEY = 'sc_active_focus_timer_v1';

function formatClock(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const FocusLabView: React.FC = () => {
  const [searchParams] = useSearchParams();
  const { uid, subjects, focusSessions, preferences, notificationSettings, language, logFocusSession } =
    useStudyCakeStore();
  const copy = t(language);

  const defaultFocus = preferences?.defaultFocusMinutes ?? 25;
  const defaultBreak = preferences?.defaultBreakMinutes ?? 5;

  const [timer, setTimer] = useState<ActiveTimerSnapshot>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return JSON.parse(saved) as ActiveTimerSnapshot;
    } catch {
      // ignore storage errors
    }
    return {
      mode: 'pomodoro',
      subjectId: '',
      plannedMinutes: defaultFocus,
      status: 'idle',
      startedAtMs: null,
      endAtMs: null,
      pausedRemainingMs: defaultFocus * 60 * 1000,
    };
  });

  const [customMinutes, setCustomMinutes] = useState(40);
  const [remainingMs, setRemainingMs] = useState<number>(timer.pausedRemainingMs);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);
  const completingRef = useRef(false);

  const querySubjectId = searchParams.get('subjectId');
  const queryMinutesRaw = searchParams.get('minutes');

  useEffect(() => {
    if (timer.status !== 'idle') return;
    if (!querySubjectId && !queryMinutesRaw) return;
    const validSubject =
      querySubjectId && subjects.some((s) => s.id === querySubjectId) ? querySubjectId : undefined;
    const parsedMins = queryMinutesRaw ? Number(queryMinutesRaw) : NaN;
    const validMins =
      Number.isFinite(parsedMins) && parsedMins >= 5 && parsedMins <= 240 ? Math.round(parsedMins) : undefined;

    if (!validSubject && !validMins) return;
    setTimer((prev) => {
      if (prev.status !== 'idle') return prev;
      const nextMinutes = validMins ?? prev.plannedMinutes;
      return {
        ...prev,
        mode: validMins ? 'custom' : prev.mode,
        subjectId: validSubject ?? prev.subjectId,
        plannedMinutes: nextMinutes,
        pausedRemainingMs: nextMinutes * 60 * 1000,
      };
    });
    if (validMins) {
      setCustomMinutes(validMins);
      setRemainingMs(validMins * 60 * 1000);
    }
  }, [querySubjectId, queryMinutesRaw, subjects, timer.status]);

  // Persist timer snapshot
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(timer));
    } catch {
      // ignore
    }
  }, [timer]);

  // Timestamp-accurate tick loop
  useEffect(() => {
    if (timer.status !== 'running' || !timer.endAtMs) {
      setRemainingMs(timer.pausedRemainingMs);
      return;
    }

    const updateRemaining = () => {
      const diff = Math.max(0, (timer.endAtMs ?? 0) - Date.now());
      setRemainingMs(diff);
      if (diff <= 0 && !completingRef.current) {
        completingRef.current = true;
        void finalizeSession('completed');
      }
    };

    updateRemaining();
    const id = window.setInterval(updateRemaining, 250);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timer.status, timer.endAtMs]);

  const finalizeSession = async (outcome: 'completed' | 'cancelled') => {
    const nowMs = Date.now();
    const startedMs = timer.startedAtMs ?? nowMs;
    const currentRem = timer.status === 'running' && timer.endAtMs 
      ? Math.max(0, timer.endAtMs - nowMs) 
      : timer.pausedRemainingMs;
    const activeStudiedMs = Math.max(0, timer.plannedMinutes * 60 * 1000 - currentRem);
    const elapsedMinutes = outcome === 'completed'
      ? timer.plannedMinutes
      : Math.min(timer.plannedMinutes, Math.round(activeStudiedMs / 60000));

    if (outcome === 'completed' && typeof window !== 'undefined') {
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          const now = ctx.currentTime;
          [523.25, 659.25, 783.99].forEach((freq, idx) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, now + idx * 0.12);
            gain.gain.setValueAtTime(0.12, now + idx * 0.12);
            gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.12 + 1.2);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now + idx * 0.12);
            osc.stop(now + idx * 0.12 + 1.25);
          });
        }
      } catch {
        // Autoplay policies or audio unsupported
      }
    }

    try {
      const created = await logFocusSession({
        subjectId: timer.subjectId,
        mode: timer.mode,
        plannedMinutes: timer.plannedMinutes,
        actualMinutes: Math.min(240, elapsedMinutes),
        outcome,
        startedAtIso: new Date(startedMs).toISOString(),
        endedAtIso: new Date(nowMs).toISOString(),
        dateKey: toDateKey(new Date(nowMs)),
      });

      if (outcome === 'completed' && uid) {
        const category = timer.mode === 'short_break' || timer.mode === 'long_break' ? 'break' : 'focus';
        const subjectLabel = subjects.find((s) => s.id === timer.subjectId)?.name;
        void dispatchImmediateNotification({
          uid,
          category,
          targetDocId: created.id,
          settings: notificationSettings,
          language,
          subjectName: subjectLabel,
          minutes: timer.plannedMinutes,
          mode: timer.mode,
          now: new Date(nowMs),
        });
      }

      setFeedback({
        tone: 'success',
        message:
          outcome === 'completed'
            ? formatTemplate(copy.focus.completedFeedback, {
                minutes: formatNumber(timer.plannedMinutes, language),
              })
            : formatTemplate(copy.focus.cancelledFeedback, {
                minutes: formatNumber(elapsedMinutes, language),
              }),
      });
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof Error ? err.message : copy.common.syncFailed,
      });
    } finally {
      completingRef.current = false;
      setTimer((prev) => ({
        ...prev,
        status: 'idle',
        startedAtMs: null,
        endAtMs: null,
        pausedRemainingMs: prev.plannedMinutes * 60 * 1000,
      }));
      setRemainingMs(timer.plannedMinutes * 60 * 1000);
    }
  };

  const selectMode = (mode: FocusMode, minutes: number) => {
    if (timer.status !== 'idle') return;
    setTimer((prev) => ({
      ...prev,
      mode,
      plannedMinutes: minutes,
      pausedRemainingMs: minutes * 60 * 1000,
    }));
    setRemainingMs(minutes * 60 * 1000);
  };

  const startTimer = () => {
    unlockAlarmAudio();
    const now = Date.now();
    const durationMs = timer.pausedRemainingMs > 0 ? timer.pausedRemainingMs : timer.plannedMinutes * 60 * 1000;
    setTimer((prev) => ({
      ...prev,
      status: 'running',
      startedAtMs: prev.startedAtMs ?? now,
      endAtMs: now + durationMs,
    }));
  };

  const pauseTimer = () => {
    if (timer.status !== 'running' || !timer.endAtMs) return;
    const rem = Math.max(0, timer.endAtMs - Date.now());
    setTimer((prev) => ({
      ...prev,
      status: 'paused',
      endAtMs: null,
      pausedRemainingMs: rem,
    }));
  };

  const resetTimer = () => {
    setTimer((prev) => ({
      ...prev,
      status: 'idle',
      startedAtMs: null,
      endAtMs: null,
      pausedRemainingMs: prev.plannedMinutes * 60 * 1000,
    }));
    setRemainingMs(timer.plannedMinutes * 60 * 1000);
  };

  const todayKey = toDateKey();
  const consistency = useMemo(() => calculateFocusConsistency(focusSessions, todayKey), [focusSessions, todayKey]);
  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s.name])), [subjects]);

  return (
    <div className="space-y-8">
      <div className="pb-5 border-b border-[#D8D0B9] dark:border-[#3F3C34]">
        <p className="text-xs font-medium text-[#5C584D] dark:text-[#C8C0AA]">{copy.focus.eyebrow}</p>
        <h1 className="mt-1 font-editorial text-3xl sm:text-4xl">{copy.focus.title}</h1>
      </div>

      {feedback && (
        <FeedbackBanner
          tone={feedback.tone}
          message={feedback.message}
          onDismiss={() => setFeedback(null)}
          language={language}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <EditorialCard warm className="lg:col-span-7 space-y-6">
          {/* Mode selector */}
          <div className="flex flex-wrap gap-2">
            {[
              {
                id: 'pomodoro' as FocusMode,
                label: `${copy.enums.focusMode.pomodoro} (${formatMinutes(defaultFocus, language, copy.common.minuteUnitShort)})`,
                mins: defaultFocus,
              },
              {
                id: 'short_break' as FocusMode,
                label: `${copy.enums.focusMode.short_break} (${formatMinutes(defaultBreak, language, copy.common.minuteUnitShort)})`,
                mins: defaultBreak,
              },
              {
                id: 'long_break' as FocusMode,
                label: `${copy.enums.focusMode.long_break} (${formatMinutes(15, language, copy.common.minuteUnitShort)})`,
                mins: 15,
              },
              {
                id: 'custom' as FocusMode,
                label: `${copy.enums.focusMode.custom} (${formatMinutes(customMinutes, language, copy.common.minuteUnitShort)})`,
                mins: customMinutes,
              },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                disabled={timer.status !== 'idle'}
                onClick={() => selectMode(m.id, m.mins)}
                className={`px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors disabled:opacity-60 ${
                  timer.mode === m.id
                    ? 'bg-[#24231F] text-[#FAF8F1] border-[#24231F] dark:bg-[#E8D99C] dark:text-[#24231F]'
                    : 'bg-white dark:bg-[#24231F] border-[#D8D0B9] dark:border-[#3F3C34]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {timer.mode === 'custom' && timer.status === 'idle' && (
            <div className="flex items-center gap-3 text-xs">
              <label htmlFor="custom-focus-mins" className="font-semibold">
                {copy.focus.customDurationLabel}
              </label>
              <input
                id="custom-focus-mins"
                type="number"
                min={5}
                max={240}
                value={customMinutes}
                onChange={(e) => {
                  const val = Math.max(5, Math.min(240, Number(e.target.value) || 25));
                  setCustomMinutes(val);
                  selectMode('custom', val);
                }}
                className="w-20 px-2.5 py-1.5 rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-white dark:bg-[#1B1A17] tabular-nums"
              />
            </div>
          )}

          {/* Clock display */}
          <div className="py-8 bg-white dark:bg-[#24231F] border border-[#D8D0B9] dark:border-[#3F3C34] rounded-xl text-center">
            <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">
              {formatFocusMode(timer.mode, copy)} ·{' '}
              {timer.status === 'running'
                ? copy.focus.statusRunning
                : timer.status === 'paused'
                ? copy.focus.statusPaused
                : copy.focus.statusReady}
            </p>
            <p className="mt-3 font-editorial text-6xl sm:text-7xl tabular-nums tracking-tight">
              {formatClockDigits(formatClock(remainingMs), language)}
            </p>

            <div className="mt-6 max-w-xs mx-auto px-4">
              <label htmlFor="focus-subject" className="sr-only">
                {copy.focus.associateSubjectAria}
              </label>
              <select
                id="focus-subject"
                disabled={timer.status !== 'idle'}
                value={timer.subjectId}
                onChange={(e) => setTimer((prev) => ({ ...prev, subjectId: e.target.value }))}
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17]"
              >
                <option value="">{copy.common.generalStudy}</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              {timer.status === 'running' ? (
                <button
                  type="button"
                  onClick={pauseTimer}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F]"
                >
                  <Pause className="w-4 h-4" />
                  <span>{copy.focus.pauseBtn}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={startTimer}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F]"
                >
                  <Play className="w-4 h-4" />
                  <span>{timer.status === 'paused' ? copy.focus.resumeBtn : copy.focus.startBtn}</span>
                </button>
              )}

              {timer.status !== 'idle' && (
                <>
                  <button
                    type="button"
                    onClick={() => void finalizeSession('completed')}
                    className="inline-flex items-center gap-2 px-4 py-3 text-xs font-semibold rounded-lg border border-[#24231F] dark:border-[#D8D0B9]"
                  >
                    <span>{copy.focus.completeAndLogBtn}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void finalizeSession('cancelled')}
                    className="inline-flex items-center gap-2 px-4 py-3 text-xs font-medium rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34]"
                  >
                    <Square className="w-3.5 h-3.5" />
                    <span>{copy.common.cancel}</span>
                  </button>
                </>
              )}

              {timer.status === 'idle' && (
                <button
                  type="button"
                  onClick={resetTimer}
                  aria-label={copy.focus.resetTimerAria}
                  className="inline-flex items-center gap-1.5 px-4 py-3 text-xs font-medium rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34]"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{copy.common.reset}</span>
                </button>
              )}
            </div>
          </div>

          <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">{copy.focus.wallClockNote}</p>
        </EditorialCard>

        {/* Stats & Focus History */}
        <div className="lg:col-span-5 space-y-6">
          <EditorialCard>
            <h2 className="font-editorial text-xl">{copy.focus.statsTitle}</h2>
            <div className="mt-4 grid grid-cols-2 gap-4">
              <div className="p-3.5 rounded-lg bg-[#FAF8F1] dark:bg-[#1B1A17] border border-[#D8D0B9] dark:border-[#3F3C34]">
                <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">{copy.focus.statCompleted}</p>
                <p className="mt-1 font-editorial text-2xl tabular-nums">
                  {formatNumber(consistency.completedSessions, language)}
                </p>
              </div>
              <div className="p-3.5 rounded-lg bg-[#FAF8F1] dark:bg-[#1B1A17] border border-[#D8D0B9] dark:border-[#3F3C34]">
                <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">{copy.focus.statCompletionRate}</p>
                <p className="mt-1 font-editorial text-2xl tabular-nums">
                  {formatPercent(consistency.completionRatePercent, language)}
                </p>
              </div>
              <div className="p-3.5 rounded-lg bg-[#FAF8F1] dark:bg-[#1B1A17] border border-[#D8D0B9] dark:border-[#3F3C34]">
                <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">{copy.focus.statTotalFocus}</p>
                <p className="mt-1 font-editorial text-2xl tabular-nums">
                  {formatMinutes(consistency.totalFocusMinutes, language, copy.common.minuteUnitShort)}
                </p>
              </div>
              <div className="p-3.5 rounded-lg bg-[#FAF8F1] dark:bg-[#1B1A17] border border-[#D8D0B9] dark:border-[#3F3C34]">
                <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">{copy.focus.statConsistency14d}</p>
                <p className="mt-1 font-editorial text-2xl tabular-nums">
                  {formatPercent(consistency.consistencyPercent, language)}
                </p>
              </div>
            </div>
          </EditorialCard>

          <EditorialCard>
            <h2 className="font-editorial text-xl">{copy.focus.historyTitle}</h2>
            {focusSessions.length === 0 ? (
              <div className="mt-4">
                <EmptyState title={copy.focus.historyEmptyTitle} description={copy.focus.historyEmptyDesc} />
              </div>
            ) : (
              <div className="mt-3 divide-y divide-[#D8D0B9] dark:divide-[#3F3C34] max-h-80 overflow-y-auto">
                {focusSessions.slice(0, 12).map((s) => (
                  <div key={s.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-medium truncate">
                        {formatFocusMode(s.mode, copy)} · {subjectMap.get(s.subjectId) || copy.common.general}
                      </p>
                      <p className="text-[#5C584D] dark:text-[#C8C0AA]">
                        {formatLocalizedDate(s.dateKey, language, 'medium')} · {formatFocusOutcome(s.outcome, copy)}
                      </p>
                    </div>
                    <span className="font-semibold tabular-nums shrink-0">
                      {formatMinutes(s.actualMinutes, language, copy.common.minuteUnitShort)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </EditorialCard>
        </div>
      </div>
    </div>
  );
};
