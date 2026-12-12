import React, { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowRight } from 'lucide-react';
import {
  analyzeWorkloadCapacity,
  formatHours,
  formatLocalizedDate,
  formatMinutes,
  formatNumber,
  formatRestDay,
  formatTemplate,
  formatWorkloadStatus,
  proposeAdaptiveSchedule,
  t,
  toDateKey,
} from '../../../core/src';
import { EditorialCard, EmptyState, FeedbackBanner } from '../../../design-system/src';
import { useStudyCakeStore } from '../../../../apps/web/src/store/useStudyCakeStore';

export const WorkloadEngineView: React.FC = () => {
  const { profile, language, tasks, updateTask } = useStudyCakeStore();
  const copy = t(language);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  const todayKey = toDateKey();
  const capacity = profile?.dailyAvailableMinutes ?? 180;
  const restDay = profile?.preferredRestDay ?? 'friday';

  const analysis = useMemo(
    () =>
      analyzeWorkloadCapacity({
        tasks,
        todayKey,
        dailyAvailableMinutes: capacity,
        preferredRestDay: restDay,
      }),
    [tasks, todayKey, capacity, restDay]
  );

  const proposals = useMemo(
    () =>
      proposeAdaptiveSchedule(tasks, {
        todayKey,
        dailyAvailableMinutes: capacity,
        preferredRestDay: restDay,
        language,
      }),
    [tasks, todayKey, capacity, restDay, language]
  );

  const chartData = useMemo(
    () =>
      analysis.dailyBreakdown.map((d) => ({
        ...d,
        day: formatLocalizedDate(d.dateKey, language, 'short'),
      })),
    [analysis.dailyBreakdown, language]
  );

  const handleApplyProposal = async (taskId: string, proposedDate: string, title: string) => {
    const task = tasks.find((tItem) => tItem.id === taskId);
    if (!task) return;
    setFeedback(null);
    try {
      await updateTask(task, { scheduledDate: proposedDate });
      setFeedback({
        tone: 'success',
        message: formatTemplate(copy.workload.movedFeedback, {
          title,
          date: formatLocalizedDate(proposedDate, language, 'medium'),
        }),
      });
    } catch (err) {
      setFeedback({ tone: 'error', message: err instanceof Error ? err.message : copy.common.syncFailed });
    }
  };

  return (
    <div className="space-y-8">
      <div className="pb-5 border-b border-[#D8D0B9] dark:border-[#3F3C34]">
        <p className="text-xs font-medium text-[#5C584D] dark:text-[#C8C0AA]">{copy.workload.eyebrow}</p>
        <h1 className="mt-1 font-editorial text-3xl sm:text-4xl">{copy.workload.title}</h1>
        <p className="mt-2 text-xs text-[#5C584D] dark:text-[#C8C0AA]">{copy.workload.subtitle}</p>
      </div>

      {feedback && (
        <FeedbackBanner
          tone={feedback.tone}
          message={feedback.message}
          language={language}
          onDismiss={() => setFeedback(null)}
        />
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <EditorialCard>
          <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">{copy.workload.cardTodayLoad}</p>
          <p className="mt-1 font-editorial text-3xl tabular-nums">
            {formatMinutes(analysis.todayPlannedMinutes, language, copy.common.minuteUnitShort)}
          </p>
          <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA] tabular-nums">
            {copy.workload.cardOfAvailablePrefix}{' '}
            {formatMinutes(analysis.dailyAvailableMinutes, language, copy.common.minuteUnitShort)}{' '}
            {copy.workload.cardAvailableSuffix}
          </p>
        </EditorialCard>
        <EditorialCard>
          <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">{copy.workload.cardWeeklyVsCap}</p>
          <p className="mt-1 font-editorial text-3xl tabular-nums">
            {formatHours(analysis.weeklyPlannedMinutes, language, copy.common.hourUnitShort)}
          </p>
          <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA] tabular-nums">
            {copy.workload.cardWeeklyBudgetPrefix}{' '}
            {formatHours(analysis.weeklyAvailableMinutes, language, copy.common.hourUnitShort)}{' '}
            {copy.workload.cardWeeklyBudgetSuffix}
          </p>
        </EditorialCard>
        <EditorialCard>
          <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">{copy.workload.cardUnfinishedOverdue}</p>
          <p className="mt-1 font-editorial text-3xl tabular-nums">
            {formatNumber(analysis.unfinishedTaskCount, language)} /{' '}
            {formatNumber(analysis.overdueTaskCount, language)}
          </p>
          <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">{copy.workload.cardOpenTasksWeek}</p>
        </EditorialCard>
        <EditorialCard warm>
          <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">{copy.workload.cardPaceStatus}</p>
          <p className="mt-1 font-editorial text-3xl">{formatWorkloadStatus(analysis.statusLabel, copy)}</p>
          <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA] tabular-nums">
            {formatNumber(analysis.consecutiveDemandingDays, language)} {copy.workload.cardHeavyDaysSuffix}
          </p>
        </EditorialCard>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <EditorialCard className="lg:col-span-7">
          <h2 className="font-editorial text-xl">{copy.workload.chartTitle}</h2>
          <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA] mb-4">
            {copy.workload.chartSubtitlePrefix} ({formatRestDay(restDay, copy)}){' '}
            {copy.workload.chartSubtitleSuffix}
          </p>
          <div className="h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height={256} minWidth={0}>
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#D8D0B9" />
                <XAxis dataKey="day" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar
                  dataKey="plannedMinutes"
                  name={copy.workload.chartPlannedSeries}
                  fill="#24231F"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="availableMinutes"
                  name={copy.workload.chartAvailableSeries}
                  fill="#E8D99C"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </EditorialCard>

        <EditorialCard warm className="lg:col-span-5 space-y-4">
          <h2 className="font-editorial text-xl">{copy.workload.proposalsTitle}</h2>
          {proposals.length === 0 ? (
            <EmptyState
              title={copy.workload.proposalsEmptyTitle}
              description={copy.workload.proposalsEmptyDesc}
            />
          ) : (
            <div className="space-y-3">
              {proposals.map((p) => (
                <div
                  key={p.taskId}
                  className="p-4 rounded-lg bg-white dark:bg-[#24231F] border border-[#D8D0B9] dark:border-[#3F3C34] space-y-2"
                >
                  <p className="text-sm font-semibold">{p.title}</p>
                  <p className="text-xs text-[#34322D] dark:text-[#C8C0AA] leading-relaxed">{p.reason}</p>
                  <button
                    type="button"
                    onClick={() => void handleApplyProposal(p.taskId, p.proposedScheduledDate, p.title)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F]"
                  >
                    <span>
                      {copy.workload.approveMovePrefix}{' '}
                      {formatLocalizedDate(p.proposedScheduledDate, language, 'short')}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </EditorialCard>
      </div>
    </div>
  );
};
