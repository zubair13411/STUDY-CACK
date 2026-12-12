import React, { useMemo, useState } from 'react';
import { Check, Plus, Trash2 } from 'lucide-react';
import {
  addDaysToDateKey,
  calculateHabitConsistency,
  formatHabitCategory,
  formatLocalizedDate,
  formatNumber,
  formatTemplate,
  habitSchema,
  localizeValidationMessage,
  t,
  toDateKey,
  toLocalizedDigits,
  type HabitCategory,
} from '../../../core/src';
import { EditorialCard, EmptyState, FeedbackBanner } from '../../../design-system/src';
import { useStudyCakeStore } from '../../../../apps/web/src/store/useStudyCakeStore';

export const HabitStudioView: React.FC = () => {
  const { language, habits, habitLogs, addHabit, deleteHabit, toggleHabitCompletion } = useStudyCakeStore();
  const copy = t(language);

  const todayKey = toDateKey();
  const last7Days = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDaysToDateKey(todayKey, i - 6)),
    [todayKey]
  );

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<HabitCategory>('study');
  const [targetDaysPerWeek, setTargetDaysPerWeek] = useState(5);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  const consistencyList = useMemo(
    () => calculateHabitConsistency(habits, habitLogs, todayKey),
    [habits, habitLogs, todayKey]
  );

  const completedSet = useMemo(() => {
    const s = new Set<string>();
    for (const l of habitLogs) {
      if (l.completed) s.add(`${l.habitId}:${l.dateKey}`);
    }
    return s;
  }, [habitLogs]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const parsed = habitSchema.safeParse({
      title,
      category,
      targetDaysPerWeek: Number(targetDaysPerWeek),
    });
    if (!parsed.success) {
      setFeedback({
        tone: 'error',
        message: parsed.error.issues[0]?.message
          ? localizeValidationMessage(parsed.error.issues[0].message, copy)
          : copy.habits.invalidMsg,
      });
      return;
    }
    try {
      await addHabit({ ...parsed.data, active: true });
      setTitle('');
      setFeedback({
        tone: 'success',
        message: formatTemplate(copy.habits.addedMsg, { title: parsed.data.title }),
      });
    } catch (err) {
      setFeedback({ tone: 'error', message: err instanceof Error ? err.message : copy.common.syncFailed });
    }
  };

  const handleDeleteHabit = async (habitId: string) => {
    setFeedback(null);
    try {
      await deleteHabit(habitId);
    } catch (err) {
      setFeedback({ tone: 'error', message: err instanceof Error ? err.message : copy.common.syncFailed });
    }
  };

  const handleToggleHabit = async (habitId: string, dk: string) => {
    setFeedback(null);
    try {
      await toggleHabitCompletion(habitId, dk);
    } catch (err) {
      setFeedback({ tone: 'error', message: err instanceof Error ? err.message : copy.common.syncFailed });
    }
  };

  return (
    <div className="space-y-8">
      <div className="pb-5 border-b border-[#D8D0B9] dark:border-[#3F3C34]">
        <p className="text-xs font-medium text-[#5C584D] dark:text-[#C8C0AA]">{copy.habits.eyebrow}</p>
        <h1 className="mt-1 font-editorial text-3xl sm:text-4xl">{copy.habits.title}</h1>
        <p className="mt-2 text-xs text-[#5C584D] dark:text-[#C8C0AA]">{copy.habits.subtitle}</p>
      </div>

      {feedback && (
        <FeedbackBanner
          tone={feedback.tone}
          message={feedback.message}
          language={language}
          onDismiss={() => setFeedback(null)}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <EditorialCard className="lg:col-span-4">
          <h2 className="font-editorial text-xl">{copy.habits.addTitle}</h2>
          <form onSubmit={handleCreate} className="mt-4 space-y-4">
            <div>
              <label htmlFor="habit-title" className="block text-xs font-semibold mb-1">
                {copy.habits.habitNameLabel}
              </label>
              <input
                id="habit-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={copy.habits.habitPlaceholder}
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17]"
              />
            </div>

            <div>
              <label htmlFor="habit-cat" className="block text-xs font-semibold mb-1">
                {copy.habits.categoryLabel}
              </label>
              <select
                id="habit-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as HabitCategory)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17]"
              >
                <option value="study">{copy.enums.habitCategory.study}</option>
                <option value="reading">{copy.enums.habitCategory.reading}</option>
                <option value="rest">{copy.enums.habitCategory.rest}</option>
                <option value="health">{copy.enums.habitCategory.health}</option>
              </select>
            </div>

            <div>
              <label htmlFor="habit-target" className="block text-xs font-semibold mb-1">
                {copy.habits.targetLabelPrefix} ({formatNumber(targetDaysPerWeek, language)}/
                {formatNumber(7, language)})
              </label>
              <input
                id="habit-target"
                type="range"
                min={1}
                max={7}
                value={targetDaysPerWeek}
                onChange={(e) => setTargetDaysPerWeek(Number(e.target.value))}
                className="w-full accent-[#24231F]"
              />
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 text-xs font-semibold rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{copy.habits.createBtn}</span>
            </button>
          </form>
        </EditorialCard>

        <div className="lg:col-span-8 space-y-5">
          {habits.length === 0 ? (
            <EmptyState title={copy.habits.emptyTitle} description={copy.habits.emptyDesc} />
          ) : (
            habits.map((habit) => {
              const summary = consistencyList.find((c) => c.habitId === habit.id);
              return (
                <EditorialCard key={habit.id} warm={completedSet.has(`${habit.id}:${todayKey}`)}>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-3">
                        <h3 className="font-editorial text-xl">{habit.title}</h3>
                        <button
                          type="button"
                          onClick={() => void handleDeleteHabit(habit.id)}
                          aria-label={`${copy.planner.deleteAriaPrefix} ${habit.title}`}
                          className="text-[#5C584D] hover:text-[#24231F]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="mt-1 text-xs text-[#5C584D] dark:text-[#C8C0AA] tabular-nums">
                        {formatHabitCategory(habit.category, copy)} ·{' '}
                        {formatNumber(summary?.completedLast7Days ?? 0, language)}/
                        {formatNumber(habit.targetDaysPerWeek, language)} {copy.habits.thisWeekSuffix} ·{' '}
                        {formatNumber(summary?.gentleStreakDays ?? 0, language)}-{copy.habits.streakSuffix}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {last7Days.map((dk) => {
                        const done = completedSet.has(`${habit.id}:${dk}`);
                        return (
                          <button
                            key={dk}
                            type="button"
                            onClick={() => void handleToggleHabit(habit.id, dk)}
                            title={formatLocalizedDate(dk, language, 'medium')}
                            className={`w-9 h-10 rounded-lg border flex flex-col items-center justify-center text-[10px] tabular-nums transition-colors ${
                              done
                                ? 'bg-[#24231F] text-[#FAF8F1] border-[#24231F] dark:bg-[#E8D99C] dark:text-[#24231F]'
                                : 'bg-white dark:bg-[#24231F] border-[#D8D0B9] dark:border-[#3F3C34]'
                            }`}
                          >
                            <span>{toLocalizedDigits(dk.slice(8), language)}</span>
                            {done && <Check className="w-3 h-3 mt-0.5" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </EditorialCard>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
