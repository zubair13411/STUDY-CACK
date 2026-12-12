import React from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DailyAggregatedStudyPoint } from './historyDataAggregation';

interface StudyTimeHistoryChartProps {
  data: DailyAggregatedStudyPoint[];
  emptyMessage?: string;
}

export const StudyTimeHistoryChart: React.FC<StudyTimeHistoryChartProps> = ({
  data,
  emptyMessage = 'No study sessions recorded in this time range.',
}) => {
  if (!data || data.length === 0 || data.every((d) => d.actualMinutes === 0)) {
    return (
      <div className="h-64 flex flex-col items-center justify-center p-6 text-center border border-dashed border-[#D8D0B9] dark:border-[#3F3C34] rounded-xl bg-[#FAF8F1]/40 dark:bg-[#1B1A17]/30">
        <p className="text-[15px] font-medium text-[#5C584D] dark:text-[#C8C0AA]">{emptyMessage}</p>
        <p className="text-xs text-[#5C584D]/75 dark:text-[#C8C0AA]/75 mt-1">
          Complete study sessions in Focus Lab to track your progress over time.
        </p>
      </div>
    );
  }

  return (
    <div className="w-full h-72">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
          <defs>
            <linearGradient id="editorialStudyGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#E8D99C" stopOpacity={0.65} />
              <stop offset="95%" stopColor="#E8D99C" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="#D8D0B9" strokeDasharray="3 3" opacity={0.35} vertical={false} />
          <XAxis
            dataKey="displayDate"
            stroke="#5C584D"
            tick={{ fontSize: 11, fill: 'currentColor' }}
            tickLine={false}
            axisLine={{ stroke: '#D8D0B9', opacity: 0.5 }}
          />
          <YAxis
            stroke="#5C584D"
            tick={{ fontSize: 11, fill: 'currentColor' }}
            tickLine={false}
            axisLine={false}
            unit="h"
          />
          <Tooltip
            content={({ active, payload }) => {
              if (active && payload && payload.length) {
                const item = payload[0].payload as DailyAggregatedStudyPoint;
                return (
                  <div className="p-3 bg-[#FAF8F1] dark:bg-[#24231F] border border-[#24231F] dark:border-[#E8D99C] rounded-xl shadow-md text-xs space-y-1">
                    <p className="font-semibold text-[#24231F] dark:text-[#FAF8F1]">{item.displayDate}</p>
                    <div className="flex items-center justify-between gap-4 text-[#5C584D] dark:text-[#C8C0AA]">
                      <span>Study Duration:</span>
                      <span className="font-bold text-[#24231F] dark:text-[#E8D99C] tabular-nums">
                        {item.actualHours} hrs ({item.actualMinutes}m)
                      </span>
                    </div>
                    {item.completedSessions > 0 && (
                      <p className="text-[11px] text-[#5C584D] dark:text-[#C8C0AA]">
                        {item.completedSessions} sessions completed
                      </p>
                    )}
                  </div>
                );
              }
              return null;
            }}
          />
          <Area
            type="monotone"
            dataKey="actualHours"
            stroke="#24231F"
            strokeWidth={2}
            fillOpacity={1}
            fill="url(#editorialStudyGradient)"
            isAnimationActive={true}
            animationDuration={800}
            animationEasing="ease-out"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
};
