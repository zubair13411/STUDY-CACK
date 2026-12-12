import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  analyzeWorkloadCapacity,
  calculateFocusConsistency,
  calculateHabitConsistency,
  formatHours,
  formatLocalizedDate,
  formatNumber,
  formatPercent,
  t,
  toDateKey,
} from '../../../core/src';
import { EditorialCard, EmptyState } from '../../../design-system/src';
import { useStudyCakeStore } from '../../../../apps/web/src/store/useStudyCakeStore';

const PIE_COLORS = ['#24231F', '#E8D99C', '#7E7757', '#A65E46', '#C8C0AA'];

export const AnalyticsView: React.FC = () => {
  const { language, profile, subjects, tasks, focusSessions, habits, habitLogs, wellbeingCheckins } =
    useStudyCakeStore();
  const copy = t(language);
  const todayKey = toDateKey();

  const focusSummary = useMemo(
    () => calculateFocusConsistency(focusSessions, todayKey),
    [focusSessions, todayKey]
  );

  const habitStats = useMemo(
    () => calculateHabitConsistency(habits, habitLogs, todayKey),
    [habits, habitLogs, todayKey]
  );

  const workload = useMemo(
    () =>
      analyzeWorkloadCapacity({
        tasks,
        todayKey,
        dailyAvailableMinutes: profile?.dailyAvailableMinutes ?? 180,
        preferredRestDay: profile?.preferredRestDay ?? 'friday',
      }),
    [tasks, todayKey, profile]
  );

  const taskCompletionPercent = useMemo(() => {
    if (tasks.length === 0) return 0;
    const done = tasks.filter((tItem) => tItem.status === 'completed').length;
    return Math.round((done / tasks.length) * 100);
  }, [tasks]);

  const subjectDistribution = useMemo(() => {
    const map = new Map<string, number>();
    const names = new Map(subjects.map((s) => [s.id, s.name]));
    for (const s of focusSessions) {
      if (s.outcome === 'completed' && s.actualMinutes > 0) {
        const label = names.get(s.subjectId) || copy.common.general;
        map.set(label, (map.get(label) ?? 0) + s.actualMinutes);
      }
    }
    return Array.from(map.entries()).map(([name, minutes]) => ({ name, minutes }));
  }, [focusSessions, subjects, copy.common.general]);

  const focusByDay = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of focusSessions) {
      if (s.outcome === 'completed') {
        map.set(s.dateKey, (map.get(s.dateKey) ?? 0) + s.actualMinutes);
      }
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-7)
      .map(([dk, minutes]) => ({ date: formatLocalizedDate(dk, language, 'short'), minutes }));
  }, [focusSessions, language]);

  const workloadChartData = useMemo(
    () =>
      workload.dailyBreakdown.map((d) => ({
        ...d,
        day: formatLocalizedDate(d.dateKey, language, 'short'),
      })),
    [workload.dailyBreakdown, language]
  );

  const wellbeingTrend = useMemo(() => {
    return [...wellbeingCheckins]
      .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
      .slice(-7)
      .map((w) => ({
        date: formatLocalizedDate(w.dateKey, language, 'short'),
        energy: w.energyLevel,
        stress: w.stressLevel,
        sleep: w.sleepQuality,
      }));
  }, [wellbeingCheckins, language]);

  return (
    <div className="space-y-8">
      <div className="pb-5 border-b border-[#D8D0B9] dark:border-[#3F3C34]">
        <p className="text-xs font-medium text-[#5C584D] dark:text-[#C8C0AA]">{copy.analytics.eyebrow}</p>
        <h1 className="mt-1 font-editorial text-3xl sm:text-4xl">{copy.analytics.title}</h1>
        <p className="mt-2 text-xs text-[#5C584D] dark:text-[#C8C0AA]">{copy.analytics.subtitle}</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <EditorialCard>
          <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">{copy.analytics.cardTotalTime}</p>
          <p className="mt-1 font-editorial text-3xl tabular-nums">
            {formatHours(focusSummary.totalFocusMinutes, language, copy.common.hourUnitShort)}
          </p>
        </EditorialCard>
        <EditorialCard>
          <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">{copy.analytics.cardFocusSessions}</p>
          <p className="mt-1 font-editorial text-3xl tabular-nums">
            {formatNumber(focusSummary.completedSessions, language)}
          </p>
        </EditorialCard>
        <EditorialCard>
          <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">{copy.analytics.cardTaskCompletion}</p>
          <p className="mt-1 font-editorial text-3xl tabular-nums">
            {formatPercent(taskCompletionPercent, language)}
          </p>
        </EditorialCard>
        <EditorialCard>
          <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">{copy.analytics.cardFocusConsistency}</p>
          <p className="mt-1 font-editorial text-3xl tabular-nums">
            {formatPercent(focusSummary.consistencyPercent, language)}
          </p>
        </EditorialCard>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <EditorialCard>
          <h2 className="font-editorial text-xl mb-4">{copy.analytics.studyTrendTitle}</h2>
          {focusByDay.length === 0 ? (
            <EmptyState
              title={copy.analytics.studyTrendEmptyTitle}
              description={copy.analytics.studyTrendEmptyDesc}
            />
          ) : (
            <div className="h-60 w-full min-w-0">
              <ResponsiveContainer width="100%" height={240} minWidth={0}>
                <BarChart data={focusByDay}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#D8D0B9" />
                  <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar
                    dataKey="minutes"
                    name={copy.analytics.chartMinutesSeries}
                    fill="#24231F"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </EditorialCard>

        <EditorialCard>
          <h2 className="font-editorial text-xl mb-4">{copy.analytics.subjectDistTitle}</h2>
          {subjectDistribution.length === 0 ? (
            <EmptyState
              title={copy.analytics.subjectDistEmptyTitle}
              description={copy.analytics.subjectDistEmptyDesc}
            />
          ) : (
            <div className="h-60 w-full min-w-0">
              <ResponsiveContainer width="100%" height={240} minWidth={0}>
                <PieChart>
                  <Pie
                    data={subjectDistribution}
                    dataKey="minutes"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={80}
                    label
                  >
                    {subjectDistribution.map((_, idx) => (
                      <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </EditorialCard>

        <EditorialCard>
          <h2 className="font-editorial text-xl mb-4">{copy.analytics.workloadTrendTitle}</h2>
          <div className="h-60 w-full min-w-0">
            <ResponsiveContainer width="100%" height={240} minWidth={0}>
              <BarChart data={workloadChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#D8D0B9" />
                <XAxis dataKey="day" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar
                  dataKey="plannedMinutes"
                  name={copy.analytics.chartPlannedSeries}
                  fill="#24231F"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="availableMinutes"
                  name={copy.analytics.chartCapacitySeries}
                  fill="#E8D99C"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </EditorialCard>

        <EditorialCard warm>
          <h2 className="font-editorial text-xl mb-1">{copy.analytics.wellbeingTitle}</h2>
          <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA] mb-4">{copy.analytics.wellbeingSubtitle}</p>
          {wellbeingTrend.length === 0 ? (
            <EmptyState
              title={copy.analytics.wellbeingEmptyTitle}
              description={copy.analytics.wellbeingEmptyDesc}
            />
          ) : (
            <div className="h-60 w-full min-w-0">
              <ResponsiveContainer width="100%" height={240} minWidth={0}>
                <LineChart data={wellbeingTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#D8D0B9" />
                  <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                  <YAxis domain={[1, 5]} ticks={[1, 2, 3, 4, 5]} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="energy" name={copy.wellbeing.chartEnergy} stroke="#24231F" strokeWidth={2} />
                  <Line type="monotone" dataKey="sleep" name={copy.wellbeing.chartSleep} stroke="#7E7757" strokeWidth={2} />
                  <Line type="monotone" dataKey="stress" name={copy.wellbeing.chartStress} stroke="#A65E46" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </EditorialCard>
      </div>

      <EditorialCard>
        <h2 className="font-editorial text-xl mb-4">{copy.analytics.habitTableTitle}</h2>
        {habitStats.length === 0 ? (
          <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">{copy.analytics.habitTableEmpty}</p>
        ) : (
          <div className="divide-y divide-[#D8D0B9] dark:divide-[#3F3C34]">
            {habitStats.map((h) => (
              <div key={h.habitId} className="py-3 flex items-center justify-between text-sm">
                <span className="font-medium">{h.title}</span>
                <span className="text-xs tabular-nums text-[#5C584D] dark:text-[#C8C0AA]">
                  {formatNumber(h.completedLast7Days, language)}/
                  {formatNumber(h.targetDaysPerWeek, language)} {copy.analytics.daysShortLabel} (
                  {formatPercent(h.weeklyAdherencePercent, language)}) ·{' '}
                  {formatNumber(h.gentleStreakDays, language)}
                  {copy.analytics.gentleStreakShortSuffix}
                </span>
              </div>
            ))}
          </div>
        )}
      </EditorialCard>
    </div>
  );
};
