import React, { useState } from 'react';
import type { ActivityHeatmapDay } from './historyDataAggregation';

interface StudyActivityHeatmapProps {
  days: ActivityHeatmapDay[];
  onSelectDate?: (dateKey: string) => void;
  selectedDateKey?: string;
}

export const StudyActivityHeatmap: React.FC<StudyActivityHeatmapProps> = ({
  days,
  onSelectDate,
  selectedDateKey,
}) => {
  const [hoveredDay, setHoveredDay] = useState<ActivityHeatmapDay | null>(null);

  // Split into weeks of 7 days
  const weeks: ActivityHeatmapDay[][] = [];
  let currentWeek: ActivityHeatmapDay[] = [];

  for (let i = 0; i < days.length; i++) {
    currentWeek.push(days[i]);
    if (currentWeek.length === 7 || i === days.length - 1) {
      weeks.push(currentWeek);
      currentWeek = [];
    }
  }

  const getIntensityClass = (level: 0 | 1 | 2 | 3 | 4) => {
    switch (level) {
      case 1:
        return 'bg-[#F2E8C8] dark:bg-[#3D3A2F] border-[#D8D0B9] dark:border-[#524E40]';
      case 2:
        return 'bg-[#E8D99C] dark:bg-[#706437] border-[#D4C385] dark:border-[#857642]';
      case 3:
        return 'bg-[#CDBA70] dark:bg-[#A8964E] border-[#BBA75E] dark:border-[#C4B060]';
      case 4:
        return 'bg-[#24231F] dark:bg-[#E8D99C] text-[#FAF8F1] dark:text-[#24231F] border-[#24231F] dark:border-[#E8D99C]';
      default:
        return 'bg-[#FAF8F1] dark:bg-[#1B1A17] border-[#D8D0B9]/60 dark:border-[#3F3C34] opacity-80';
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-[#5C584D] dark:text-[#C8C0AA]">
        <p className="font-medium">12-Week Academic Consistency Heatmap (Click any day to view records)</p>
        <div className="flex items-center gap-1.5 text-[11px]">
          <span>Less</span>
          <span className="w-3 h-3 rounded-xs bg-[#FAF8F1] dark:bg-[#1B1A17] border border-[#D8D0B9]" />
          <span className="w-3 h-3 rounded-xs bg-[#F2E8C8] dark:bg-[#3D3A2F] border border-[#D8D0B9]" />
          <span className="w-3 h-3 rounded-xs bg-[#E8D99C] dark:bg-[#706437] border border-[#D4C385]" />
          <span className="w-3 h-3 rounded-xs bg-[#CDBA70] dark:bg-[#A8964E] border border-[#BBA75E]" />
          <span className="w-3 h-3 rounded-xs bg-[#24231F] dark:bg-[#E8D99C] border border-[#24231F]" />
          <span>More</span>
        </div>
      </div>

      {/* Heatmap Grid */}
      <div className="overflow-x-auto pb-2 scrollbar-none">
        <div className="inline-flex gap-1.5 min-w-full">
          {weeks.map((week, wIdx) => (
            <div key={`week-${wIdx}`} className="flex flex-col gap-1.5">
              {week.map((day) => {
                const isSelected = selectedDateKey === day.dateKey;
                return (
                  <button
                    key={day.dateKey}
                    type="button"
                    onClick={() => onSelectDate?.(day.dateKey)}
                    onMouseEnter={() => setHoveredDay(day)}
                    onMouseLeave={() => setHoveredDay(null)}
                    aria-label={`Date ${day.dateKey}: ${day.hoursText} study time`}
                    className={`w-4 h-4 rounded-xs border transition-transform hover:scale-125 focus:outline-hidden ${getIntensityClass(
                      day.intensityLevel
                    )} ${isSelected ? 'ring-2 ring-[#24231F] dark:ring-[#E8D99C] scale-110' : ''}`}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Hover Information Display */}
      <div className="h-6 flex items-center text-xs font-medium text-[#24231F] dark:text-[#FAF8F1]">
        {hoveredDay ? (
          <p className="animate-fadeIn">
            <span className="font-bold">{hoveredDay.dateKey}</span>: {hoveredDay.hoursText} study time ·{' '}
            {hoveredDay.sessions} focus session{hoveredDay.sessions === 1 ? '' : 's'} ·{' '}
            {hoveredDay.tasks} task{hoveredDay.tasks === 1 ? '' : 's'} completed
          </p>
        ) : (
          <p className="text-[#5C584D] dark:text-[#C8C0AA] text-[11px]">
            Hover over or tap any box to see recorded study hours and tasks completed.
          </p>
        )}
      </div>
    </div>
  );
};
