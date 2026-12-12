import type { RestDay, WeekDayKey } from './types';

export function isValidDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function toDateKey(date: Date = new Date()): string {
  if (Number.isNaN(date.getTime())) {
    const now = new Date();
    return toDateKey(now);
  }
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseDateKeyUTC(dateKey: string): Date | null {
  if (!isValidDateKey(dateKey)) return null;
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function addDaysToDateKey(dateKey: string, days: number): string {
  const base = parseDateKeyUTC(dateKey);
  if (!base || !Number.isFinite(days)) {
    return dateKey;
  }
  const next = new Date(base.getTime());
  next.setUTCDate(next.getUTCDate() + Math.round(days));
  const y = next.getUTCFullYear();
  const m = String(next.getUTCMonth() + 1).padStart(2, '0');
  const d = String(next.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function diffDaysBetweenKeys(fromKey: string, toKey: string): number {
  const from = parseDateKeyUTC(fromKey);
  const to = parseDateKeyUTC(toKey);
  if (!from || !to) return 0;
  return Math.round((to.getTime() - from.getTime()) / (1000 * 60 * 60 * 24));
}

export function getWeekdayNameUTC(dateKey: string): string {
  const dt = parseDateKeyUTC(dateKey);
  if (!dt) return 'monday';
  const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  return days[dt.getUTCDay()];
}

export function isPreferredRestDay(dateKey: string, preferredRestDay: RestDay): boolean {
  if (preferredRestDay === 'none') return false;
  return getWeekdayNameUTC(dateKey) === preferredRestDay;
}

export function getWeekDateKeys(anchorDateKey: string): string[] {
  const dt = parseDateKeyUTC(anchorDateKey);
  if (!dt) return [];
  const day = dt.getUTCDay();
  const mondayOffset = day === 0 ? -6 : 1 - day;
  const monday = addDaysToDateKey(anchorDateKey, mondayOffset);
  return Array.from({ length: 7 }, (_, i) => addDaysToDateKey(monday, i));
}

export function getMonthGridDateKeys(year: number, monthIndexZeroBased: number): string[] {
  if (!Number.isFinite(year) || !Number.isFinite(monthIndexZeroBased)) return [];
  const firstDay = new Date(Date.UTC(year, monthIndexZeroBased, 1));
  const firstWeekday = firstDay.getUTCDay();
  const leadDays = firstWeekday === 0 ? 6 : firstWeekday - 1;
  const start = new Date(firstDay.getTime());
  start.setUTCDate(start.getUTCDate() - leadDays);
  const grid: string[] = [];
  for (let i = 0; i < 42; i++) {
    const cur = new Date(start.getTime());
    cur.setUTCDate(start.getUTCDate() + i);
    const y = cur.getUTCFullYear();
    const m = String(cur.getUTCMonth() + 1).padStart(2, '0');
    const d = String(cur.getUTCDate()).padStart(2, '0');
    grid.push(`${y}-${m}-${d}`);
  }
  return grid;
}

export function isTimeInQuietHours(
  nowHHMM: string,
  quietStart: string,
  quietEnd: string,
  quietHoursEnabled: boolean
): boolean {
  if (!quietHoursEnabled) return false;
  if (
    !/^\d{2}:\d{2}$/.test(nowHHMM) ||
    !/^\d{2}:\d{2}$/.test(quietStart) ||
    !/^\d{2}:\d{2}$/.test(quietEnd)
  ) {
    return false;
  }
  const toMins = (s: string) => {
    const [h, m] = s.split(':').map(Number);
    return h * 60 + m;
  };
  const now = toMins(nowHHMM);
  const start = toMins(quietStart);
  const end = toMins(quietEnd);
  if (start === end) return false;
  if (start < end) {
    return now >= start && now < end;
  }
  return now >= start || now < end;
}

export const BENGALI_WEEKDAYS: Record<WeekDayKey, string> = {
  saturday: 'শনিবার',
  sunday: 'রবিবার',
  monday: 'সোমবার',
  tuesday: 'মঙ্গলবার',
  wednesday: 'বুধবার',
  thursday: 'বৃহস্পতিবার',
  friday: 'শুক্রবার',
};

export const ENGLISH_WEEKDAYS: Record<WeekDayKey, string> = {
  saturday: 'Saturday',
  sunday: 'Sunday',
  monday: 'Monday',
  tuesday: 'Tuesday',
  wednesday: 'Wednesday',
  thursday: 'Thursday',
  friday: 'Friday',
};

export const WEEK_DAY_KEYS_ORDERED: WeekDayKey[] = [
  'saturday',
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
];

export function normalizeSafeTimezone(timezone?: string | null): string {
  if (!timezone || typeof timezone !== 'string') {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Dhaka';
    } catch {
      return 'Asia/Dhaka';
    }
  }
  try {
    Intl.DateTimeFormat('en-US', { timeZone: timezone });
    return timezone;
  } catch {
    return 'Asia/Dhaka';
  }
}

export function getZonedDateAndDay(
  date: Date = new Date(),
  timezone?: string | null
): {
  dateKey: string;
  dayKey: WeekDayKey;
  dayNameBn: string;
  dayNameEn: string;
} {
  const tz = normalizeSafeTimezone(timezone);
  const enDay = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'long' })
    .format(date)
    .toLowerCase() as WeekDayKey;

  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const dateKey = formatter.format(date);

  return {
    dateKey,
    dayKey: enDay,
    dayNameBn: BENGALI_WEEKDAYS[enDay] || 'আজ',
    dayNameEn: ENGLISH_WEEKDAYS[enDay] || 'Today',
  };
}

export function getMsUntilNextMidnight(timezone?: string | null, now: Date = new Date()): number {
  const tz = normalizeSafeTimezone(timezone);
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(now);

  let hour = 0;
  let min = 0;
  let sec = 0;
  for (const p of parts) {
    if (p.type === 'hour') hour = Number(p.value);
    if (p.type === 'minute') min = Number(p.value);
    if (p.type === 'second') sec = Number(p.value);
  }
  const msToday = (hour * 3600 + min * 60 + sec) * 1000 + now.getMilliseconds();
  const msInDay = 24 * 3600 * 1000;
  const diff = msInDay - msToday;
  return diff > 0 ? diff + 500 : 1000;
}
