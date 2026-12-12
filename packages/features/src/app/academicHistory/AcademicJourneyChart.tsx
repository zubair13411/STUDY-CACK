import React, { useMemo } from 'react';
import type { FocusSession, StudyTask } from '../../../../core/src';
import { formatHours, type AppLanguage } from '../../../../core/src';

interface AcademicJourneyChartProps {
  focusSessions: FocusSession[];
  tasks: StudyTask[];
  language: AppLanguage;
}

export const AcademicJourneyChart: React.FC<AcademicJourneyChartProps> = ({
  focusSessions,
  tasks,
  language,
}) => {
  const stats = useMemo(() => {
    const today = new Date();
    const oneWeekAgo = new Date(today);
    oneWeekAgo.setDate(today.getDate() - 7);
    const twoWeeksAgo = new Date(today);
    twoWeeksAgo.setDate(today.getDate() - 14);

    let thisWeekMins = 0;
    let thisWeekSessions = 0;
    let prevWeekMins = 0;
    let prevWeekSessions = 0;

    const oneWeekStr = oneWeekAgo.toISOString().slice(0, 10);
    const twoWeeksStr = twoWeeksAgo.toISOString().slice(0, 10);

    for (const fs of focusSessions) {
      const mins = fs.actualMinutes || (fs.outcome === 'completed' ? fs.plannedMinutes : 0);
      if (fs.dateKey >= oneWeekStr) {
        thisWeekMins += mins;
        if (fs.outcome === 'completed') thisWeekSessions += 1;
      } else if (fs.dateKey >= twoWeeksStr) {
        prevWeekMins += mins;
        if (fs.outcome === 'completed') prevWeekSessions += 1;
      }
    }

    const totalCompletedTasks = tasks.filter((t) => t.status === 'completed').length;
    const allTimeMins = focusSessions.reduce((acc, f) => acc + (f.actualMinutes || 0), 0);
    const allTimeSessions = focusSessions.filter((f) => f.outcome === 'completed').length;

    const diffMins = thisWeekMins - prevWeekMins;
    const diffHours = Number((diffMins / 60).toFixed(1));

    return {
      thisWeekMins,
      thisWeekSessions,
      prevWeekMins,
      prevWeekSessions,
      diffHours,
      totalCompletedTasks,
      allTimeMins,
      allTimeSessions,
    };
  }, [focusSessions, tasks]);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
      {/* This Week vs Last Week Card */}
      <div className="p-5 rounded-2xl bg-[#FAF8F1] dark:bg-[#1B1A17] border border-[#D8D0B9] dark:border-[#3F3C34] space-y-2">
        <p className="text-xs font-semibold text-[#5C584D] dark:text-[#C8C0AA]">Recent 7-Day Rhythm</p>
        <p className="font-editorial text-3xl tabular-nums text-[#24231F] dark:text-[#FAF8F1]">
          {formatHours(stats.thisWeekMins, language, 'h')}
        </p>
        <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">
          {stats.diffHours >= 0 ? `+${stats.diffHours}h` : `${stats.diffHours}h`} vs previous week ·{' '}
          {stats.thisWeekSessions} sessions
        </p>
      </div>

      {/* Completed Study Milestones Card */}
      <div className="p-5 rounded-2xl bg-[#FAF8F1] dark:bg-[#1B1A17] border border-[#D8D0B9] dark:border-[#3F3C34] space-y-2">
        <p className="text-xs font-semibold text-[#5C584D] dark:text-[#C8C0AA]">Academic Tasks Finished</p>
        <p className="font-editorial text-3xl tabular-nums text-[#24231F] dark:text-[#FAF8F1]">
          {stats.totalCompletedTasks}
        </p>
        <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">
          Verified completed tasks in Planner
        </p>
      </div>

      {/* All Time Study Record Card */}
      <div className="p-5 rounded-2xl bg-[#F2E8C8]/60 dark:bg-[#2A2823] border border-[#D8D0B9] dark:border-[#3F3C34] space-y-2">
        <p className="text-xs font-semibold text-[#5C584D] dark:text-[#C8C0AA]">All-Time Focus Record</p>
        <p className="font-editorial text-3xl tabular-nums text-[#24231F] dark:text-[#FAF8F1]">
          {formatHours(stats.allTimeMins, language, 'h')}
        </p>
        <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">
          Across {stats.allTimeSessions} completed sessions
        </p>
      </div>
    </div>
  );
};
