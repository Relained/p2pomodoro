import React, { useMemo } from 'react';
import { Tooltip } from './ui';
import { cn, formatLocalDate } from '../lib/utils';

const MONTH_NAMES = ['1월', '2월', '3월', '4월', '5월', '6월', '7월', '8월', '9월', '10월', '11월', '12월'];

function getIntensityClass(count) {
  if (!count || count <= 0) return 'bg-zinc-800/75 border-zinc-800 hover:border-zinc-600';
  if (count <= 2) return 'bg-emerald-950 border-emerald-800/70 hover:border-emerald-500';
  if (count <= 4) return 'bg-emerald-700/80 border-emerald-600/80 hover:border-emerald-400';
  if (count <= 6) return 'bg-emerald-500 border-emerald-400 hover:border-emerald-300';
  return 'bg-emerald-400 border-emerald-300 shadow-sm shadow-emerald-400/30 hover:border-white';
}

/**
 * GitHub Commit 스타일 52주 포모도로 기여도 히트맵 (요구사항 2)
 * dailyCounts: Array<{ date: 'YYYY-MM-DD', count: number, minutes?: number }>
 */
export function Heatmap({ dailyCounts = [], selectedDate, onSelectDate }) {
  const { weeks, monthLabels } = useMemo(() => {
    const map = new Map();
    for (const item of dailyCounts) {
      map.set(item.date, item);
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // 이번 주 토요일을 끝점으로 맞춰 53주(약 365일) 그리드 생성
    const endDay = new Date(today);
    endDay.setDate(today.getDate() + (6 - today.getDay()));

    const totalWeeks = 52;
    const startDay = new Date(endDay);
    startDay.setDate(endDay.getDate() - totalWeeks * 7 + 1);

    const builtWeeks = [];
    const labels = [];
    let lastMonth = -1;

    const cursor = new Date(startDay);
    for (let w = 0; w < totalWeeks; w++) {
      const days = [];
      for (let d = 0; d < 7; d++) {
        const dateStr = formatLocalDate(cursor);
        const record = map.get(dateStr);
        const isFuture = cursor > today;

        if (d === 0) {
          const m = cursor.getMonth();
          if (m !== lastMonth) {
            labels.push({ weekIndex: w, text: MONTH_NAMES[m] });
            lastMonth = m;
          }
        }

        days.push({
          date: dateStr,
          count: record ? record.count : 0,
          minutes: record ? record.minutes || 0 : 0,
          isFuture,
        });

        cursor.setDate(cursor.getDate() + 1);
      }
      builtWeeks.push(days);
    }

    return { weeks: builtWeeks, monthLabels: labels };
  }, [dailyCounts]);

  return (
    <div className="w-full overflow-x-auto pb-2">
      <div className="min-w-[720px]">
        {/* Month Header */}
        <div className="relative mb-2 ml-8 h-4 text-[11px] text-zinc-400">
          {monthLabels.map((m) => (
            <span
              key={`${m.weekIndex}-${m.text}`}
              className="absolute"
              style={{ left: `${m.weekIndex * 15}px` }}
            >
              {m.text}
            </span>
          ))}
        </div>

        <div className="flex items-start gap-2">
          {/* Day-of-week Labels */}
          <div className="grid grid-rows-7 gap-[3px] text-[10px] text-zinc-500 pr-1">
            <span className="h-[12px]" />
            <span className="h-[12px] leading-[12px]">월</span>
            <span className="h-[12px]" />
            <span className="h-[12px] leading-[12px]">수</span>
            <span className="h-[12px]" />
            <span className="h-[12px] leading-[12px]">금</span>
            <span className="h-[12px]" />
          </div>

          {/* 52-Week Grid */}
          <div className="flex gap-[3px]">
            {weeks.map((week, wIdx) => (
              <div key={wIdx} className="grid grid-rows-7 gap-[3px]">
                {week.map((day) => {
                  if (day.isFuture) {
                    return (
                      <div
                        key={day.date}
                        className="h-[12px] w-[12px] rounded-[3px] bg-transparent"
                      />
                    );
                  }
                  const isSelected = selectedDate === day.date;
                  const label =
                    day.count > 0
                      ? `${day.date} · 포모도로 ${day.count}회 (${day.minutes}분)`
                      : `${day.date} · 기록 없음`;

                  return (
                    <Tooltip key={day.date} content={label}>
                      <button
                        type="button"
                        onClick={() =>
                          onSelectDate?.(isSelected ? null : day.date)
                        }
                        aria-label={label}
                        className={cn(
                          'h-[12px] w-[12px] rounded-[3px] border transition-transform duration-100 hover:scale-125 cursor-pointer',
                          getIntensityClass(day.count),
                          isSelected && 'ring-2 ring-white ring-offset-1 ring-offset-zinc-900'
                        )}
                      />
                    </Tooltip>
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        {/* Legend */}
        <div className="mt-3 flex items-center justify-between text-xs text-zinc-400">
          <span>
            {selectedDate
              ? `${selectedDate} 날짜 필터 적용 중 (다시 클릭하면 전체 보기)`
              : '칸을 클릭하면 해당 날짜의 포모도로 기록만 모아볼 수 있습니다'}
          </span>
          <div className="flex items-center gap-1.5">
            <span>적음</span>
            <span className="h-[11px] w-[11px] rounded-[2px] border border-zinc-800 bg-zinc-800/75" />
            <span className="h-[11px] w-[11px] rounded-[2px] border border-emerald-800/70 bg-emerald-950" />
            <span className="h-[11px] w-[11px] rounded-[2px] border border-emerald-600/80 bg-emerald-700/80" />
            <span className="h-[11px] w-[11px] rounded-[2px] border border-emerald-400 bg-emerald-500" />
            <span className="h-[11px] w-[11px] rounded-[2px] border border-emerald-300 bg-emerald-400" />
            <span>많음</span>
          </div>
        </div>
      </div>
    </div>
  );
}
