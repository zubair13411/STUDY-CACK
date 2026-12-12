import React, { useState } from 'react';
import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import type { SubjectStudyDistributionItem } from './historyDataAggregation';

interface SubjectDistributionChartProps {
  data: SubjectStudyDistributionItem[];
  emptyMessage?: string;
}

export const SubjectDistributionChart: React.FC<SubjectDistributionChartProps> = ({
  data,
  emptyMessage = 'No subject study sessions recorded in this time range.',
}) => {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  if (!data || data.length === 0) {
    return (
      <div className="h-64 flex flex-col items-center justify-center p-6 text-center border border-dashed border-[#D8D0B9] dark:border-[#3F3C34] rounded-xl bg-[#FAF8F1]/40 dark:bg-[#1B1A17]/30">
        <p className="text-[15px] font-medium text-[#5C584D] dark:text-[#C8C0AA]">{emptyMessage}</p>
        <p className="text-xs text-[#5C584D]/75 dark:text-[#C8C0AA]/75 mt-1">
          Study sessions logged with subjects will form your subject distribution breakdown.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-6">
      {/* Doughnut Chart */}
      <div className="w-full sm:w-1/2 h-64 relative flex items-center justify-center">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              cx="50%"
              cy="50%"
              innerRadius={55}
              outerRadius={85}
              paddingAngle={3}
              dataKey="minutes"
              nameKey="name"
              onMouseEnter={(_, index) => setActiveIndex(index)}
              onMouseLeave={() => setActiveIndex(null)}
              isAnimationActive={true}
              animationDuration={800}
            >
              {data.map((entry, index) => (
                <Cell
                  key={`cell-${entry.subjectId}`}
                  fill={entry.color}
                  stroke={activeIndex === index ? '#24231F' : 'transparent'}
                  strokeWidth={2}
                  style={{ cursor: 'pointer', transition: 'all 200ms ease' }}
                />
              ))}
            </Pie>
            <Tooltip
              content={({ active, payload }) => {
                if (active && payload && payload.length) {
                  const item = payload[0].payload as SubjectStudyDistributionItem;
                  return (
                    <div className="p-3 bg-[#FAF8F1] dark:bg-[#24231F] border border-[#24231F] dark:border-[#E8D99C] rounded-xl shadow-md text-xs space-y-1">
                      <p className="font-semibold text-[#24231F] dark:text-[#FAF8F1]">
                        {item.icon} {item.name}
                      </p>
                      <p className="text-[#5C584D] dark:text-[#C8C0AA]">
                        {item.hours} hrs ({item.percentage}% of study time)
                      </p>
                      <p className="text-[11px] text-[#5C584D]/80 dark:text-[#C8C0AA]/80">
                        {item.sessionsCount} sessions
                      </p>
                    </div>
                  );
                }
                return null;
              }}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>

      {/* Interactive Legend List */}
      <div className="w-full sm:w-1/2 space-y-2 max-h-64 overflow-y-auto pr-1">
        {data.map((item, idx) => (
          <div
            key={item.subjectId}
            onMouseEnter={() => setActiveIndex(idx)}
            onMouseLeave={() => setActiveIndex(null)}
            className={`p-2.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between text-xs ${
              activeIndex === idx
                ? 'border-[#24231F] dark:border-[#E8D99C] bg-[#E8D99C]/25 dark:bg-[#3F3C34]'
                : 'border-[#D8D0B9]/50 dark:border-[#3F3C34] hover:bg-black/5 dark:hover:bg-white/5'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
              <span className="truncate font-semibold text-[#24231F] dark:text-[#FAF8F1]">
                {item.icon} {item.name}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0 tabular-nums font-mono text-[11px] text-[#5C584D] dark:text-[#C8C0AA]">
              <span>{item.hours}h</span>
              <span className="px-1.5 py-0.5 rounded bg-[#FAF8F1] dark:bg-[#1B1A17] font-semibold text-[#24231F] dark:text-[#E8D99C]">
                {item.percentage}%
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
