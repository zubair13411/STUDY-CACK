import React, { useEffect, useMemo, useState } from 'react';
import { Lock, Trash2 } from 'lucide-react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  formatLocalizedDate,
  formatMood,
  formatNumber,
  localizeValidationMessage,
  t,
  toDateKey,
  wellbeingCheckinSchema,
  type MoodState,
} from '../../../core/src';
import { EditorialCard, EmptyState, FeedbackBanner } from '../../../design-system/src';
import { useStudyCakeStore } from '../../../../apps/web/src/store/useStudyCakeStore';

const MOOD_VALUES: MoodState[] = ['calm', 'steady', 'tired', 'stretched', 'overwhelmed', 'unrecorded'];

export const WellbeingView: React.FC = () => {
  const { language, wellbeingCheckins, preferences, saveWellbeingCheckin, deleteWellbeingCheckin } =
    useStudyCakeStore();
  const copy = t(language);

  const todayKey = toDateKey();
  const existingToday = wellbeingCheckins.find((c) => c.dateKey === todayKey) ?? null;

  const [mood, setMood] = useState<MoodState>(existingToday?.mood ?? 'steady');
  const [energyLevel, setEnergyLevel] = useState<number>(existingToday?.energyLevel ?? 3);
  const [stressLevel, setStressLevel] = useState<number>(existingToday?.stressLevel ?? 2);
  const [sleepQuality, setSleepQuality] = useState<number>(existingToday?.sleepQuality ?? 3);
  const [journalNote, setJournalNote] = useState<string>(existingToday?.journalNote ?? '');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    if (!existingToday) return;
    setMood(existingToday.mood);
    setEnergyLevel(existingToday.energyLevel);
    setStressLevel(existingToday.stressLevel);
    setSleepQuality(existingToday.sleepQuality);
    setJournalNote(existingToday.journalNote);
  }, [existingToday?.id, existingToday?.updatedAt]);

  const chartData = useMemo(() => {
    return [...wellbeingCheckins]
      .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
      .slice(-7)
      .map((c) => ({
        date: formatLocalizedDate(c.dateKey, language, 'short'),
        energy: c.energyLevel,
        stress: c.stressLevel,
        sleep: c.sleepQuality,
      }));
  }, [wellbeingCheckins, language]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const parsed = wellbeingCheckinSchema.safeParse({
      dateKey: todayKey,
      mood,
      energyLevel: Number(energyLevel),
      stressLevel: Number(stressLevel),
      sleepQuality: Number(sleepQuality),
      journalNote,
    });
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      setFeedback({
        tone: 'error',
        message: issue ? localizeValidationMessage(issue.message, copy) : copy.wellbeing.invalidError,
      });
      return;
    }
    setSaving(true);
    try {
      await saveWellbeingCheckin(existingToday, parsed.data);
      setFeedback({ tone: 'success', message: copy.wellbeing.savedMsg });
    } catch (err) {
      setFeedback({ tone: 'error', message: err instanceof Error ? err.message : copy.wellbeing.saveError });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCheckin = async (id: string) => {
    setFeedback(null);
    try {
      await deleteWellbeingCheckin(id);
    } catch (err) {
      setFeedback({ tone: 'error', message: err instanceof Error ? err.message : copy.common.syncFailed });
    }
  };

  if (preferences && !preferences.wellbeingTrackingEnabled) {
    return (
      <div className="space-y-6">
        <h1 className="font-editorial text-3xl">{copy.wellbeing.pausedHeading}</h1>
        <EmptyState title={copy.wellbeing.pausedEmptyTitle} description={copy.wellbeing.pausedEmptyDesc} />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#D8D0B9] dark:border-[#3F3C34]">
        <div>
          <p className="text-xs font-medium text-[#5C584D] dark:text-[#C8C0AA]">{copy.wellbeing.eyebrow}</p>
          <h1 className="mt-1 font-editorial text-3xl sm:text-4xl">{copy.wellbeing.title}</h1>
        </div>
        <div className="inline-flex items-center gap-2 text-xs text-[#5C584D] dark:text-[#C8C0AA]">
          <Lock className="w-3.5 h-3.5" />
          <span>{copy.wellbeing.privacyBadge}</span>
        </div>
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
        <EditorialCard warm className="lg:col-span-6">
          <h2 className="font-editorial text-2xl">
            {copy.wellbeing.reflectionHeadingPrefix} ({formatLocalizedDate(todayKey, language, 'medium')})
          </h2>
          <p className="mt-1 text-xs text-[#5C584D] dark:text-[#C8C0AA]">{copy.wellbeing.reflectionDisclaimer}</p>

          <form onSubmit={handleSave} className="mt-5 space-y-5">
            <div>
              <span className="block text-xs font-semibold mb-2">{copy.wellbeing.moodPrompt}</span>
              <div className="flex flex-wrap gap-2">
                {MOOD_VALUES.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMood(m)}
                    className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors ${
                      mood === m
                        ? 'bg-[#24231F] text-[#FAF8F1] border-[#24231F] dark:bg-[#E8D99C] dark:text-[#24231F]'
                        : 'bg-white dark:bg-[#24231F] border-[#D8D0B9] dark:border-[#3F3C34]'
                    }`}
                  >
                    {formatMood(m, copy)}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="wb-energy" className="block text-xs font-semibold mb-1.5">
                  {copy.wellbeing.energyLabel} ({formatNumber(energyLevel, language)}/{formatNumber(5, language)})
                </label>
                <input
                  id="wb-energy"
                  type="range"
                  min={1}
                  max={5}
                  value={energyLevel}
                  onChange={(e) => setEnergyLevel(Number(e.target.value))}
                  className="w-full accent-[#24231F]"
                />
              </div>
              <div>
                <label htmlFor="wb-stress" className="block text-xs font-semibold mb-1.5">
                  {copy.wellbeing.stressLabel} ({formatNumber(stressLevel, language)}/{formatNumber(5, language)})
                </label>
                <input
                  id="wb-stress"
                  type="range"
                  min={1}
                  max={5}
                  value={stressLevel}
                  onChange={(e) => setStressLevel(Number(e.target.value))}
                  className="w-full accent-[#24231F]"
                />
              </div>
              <div>
                <label htmlFor="wb-sleep" className="block text-xs font-semibold mb-1.5">
                  {copy.wellbeing.sleepLabel} ({formatNumber(sleepQuality, language)}/{formatNumber(5, language)})
                </label>
                <input
                  id="wb-sleep"
                  type="range"
                  min={1}
                  max={5}
                  value={sleepQuality}
                  onChange={(e) => setSleepQuality(Number(e.target.value))}
                  className="w-full accent-[#24231F]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="wb-journal" className="block text-xs font-semibold mb-1.5">
                {copy.wellbeing.journalLabel}
              </label>
              <textarea
                id="wb-journal"
                rows={4}
                maxLength={1500}
                value={journalNote}
                onChange={(e) => setJournalNote(e.target.value)}
                placeholder={copy.wellbeing.journalPlaceholder}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-white dark:bg-[#1B1A17]"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 text-sm font-semibold rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F] hover:opacity-90"
            >
              {saving
                ? copy.wellbeing.savingBtn
                : existingToday
                ? copy.wellbeing.updateBtn
                : copy.wellbeing.saveBtn}
            </button>
          </form>
        </EditorialCard>

        <div className="lg:col-span-6 space-y-6">
          <EditorialCard>
            <h2 className="font-editorial text-xl">{copy.wellbeing.trendTitle}</h2>
            <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA] mb-4">{copy.wellbeing.trendSubtitle}</p>
            {chartData.length === 0 ? (
              <EmptyState title={copy.wellbeing.trendEmptyTitle} description={copy.wellbeing.trendEmptyDesc} />
            ) : (
              <div className="h-60 w-full min-w-0">
                <ResponsiveContainer width="100%" height={240} minWidth={0}>
                  <LineChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#D8D0B9" />
                    <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                    <YAxis domain={[1, 5]} ticks={[1, 2, 3, 4, 5]} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Line type="monotone" dataKey="energy" name={copy.wellbeing.chartEnergy} stroke="#24231F" strokeWidth={2} />
                    <Line type="monotone" dataKey="sleep" name={copy.wellbeing.chartSleep} stroke="#7E7757" strokeWidth={2} />
                    <Line
                      type="monotone"
                      dataKey="stress"
                      name={copy.wellbeing.chartStress}
                      stroke="#A65E46"
                      strokeWidth={2}
                      strokeDasharray="4 4"
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </EditorialCard>

          <EditorialCard>
            <h2 className="font-editorial text-xl">{copy.wellbeing.recentTitle}</h2>
            {wellbeingCheckins.length === 0 ? (
              <p className="mt-3 text-xs text-[#5C584D] dark:text-[#C8C0AA]">{copy.wellbeing.recentEmpty}</p>
            ) : (
              <div className="mt-3 divide-y divide-[#D8D0B9] dark:divide-[#3F3C34] max-h-64 overflow-y-auto">
                {[...wellbeingCheckins]
                  .sort((a, b) => b.dateKey.localeCompare(a.dateKey))
                  .slice(0, 7)
                  .map((entry) => (
                    <div key={entry.id} className="py-3 flex items-start justify-between gap-3 text-xs">
                      <div>
                        <p className="font-semibold">
                          {formatLocalizedDate(entry.dateKey, language, 'medium')} · {formatMood(entry.mood, copy)}
                        </p>
                        <p className="text-[#5C584D] dark:text-[#C8C0AA] tabular-nums">
                          {copy.wellbeing.energyLabel} {formatNumber(entry.energyLevel, language)}/{formatNumber(5, language)} ·{' '}
                          {copy.wellbeing.stressLabel} {formatNumber(entry.stressLevel, language)}/{formatNumber(5, language)} ·{' '}
                          {copy.wellbeing.sleepLabel} {formatNumber(entry.sleepQuality, language)}/{formatNumber(5, language)}
                        </p>
                        {entry.journalNote && (
                          <p className="mt-1 text-[#34322D] dark:text-[#FAF8F1]">{entry.journalNote}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteCheckin(entry.id)}
                        aria-label={`${copy.wellbeing.deleteEntryAriaPrefix} ${entry.dateKey}`}
                        className="p-1 text-[#5C584D] hover:text-[#24231F]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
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
