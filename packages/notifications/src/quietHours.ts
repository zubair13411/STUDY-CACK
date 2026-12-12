const TIME_HHMM_RE = /^(\d{2}):(\d{2})$/;

export function detectDeviceTimezone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz && tz.trim().length > 0) return tz;
  } catch {
    // Fallback
  }
  return 'Asia/Dhaka';
}

export function isValidIanaTimezone(timezone: string): boolean {
  try {
    Intl.DateTimeFormat('en-US', { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

export function normalizeTimezone(timezone?: string | null): string {
  if (timezone && isValidIanaTimezone(timezone)) {
    return timezone;
  }
  return detectDeviceTimezone();
}

export function parseHHMMToMinutes(hhmm: string): number {
  const m = TIME_HHMM_RE.exec(hhmm.trim());
  if (!m) return 0;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return 0;
  return h * 60 + min;
}

export function getZonedParts(date: Date, timezone: string): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  dateKey: string;
  hhmm: string;
} {
  const tz = normalizeTimezone(timezone);
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const parts = formatter.formatToParts(date);
  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== 'literal') {
      map[p.type] = p.value;
    }
  }
  const year = Number(map.year || '1970');
  const month = Number(map.month || '1');
  const day = Number(map.day || '1');
  const rawHour = Number(map.hour || '0');
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(map.minute || '0');

  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  const hh = String(hour).padStart(2, '0');
  const min = String(minute).padStart(2, '0');

  return {
    year,
    month,
    day,
    hour,
    minute,
    dateKey: `${year}-${mm}-${dd}`,
    hhmm: `${hh}:${min}`,
  };
}

export function isHHMMWithinQuietRange(
  currentHHMM: string,
  quietStart: string,
  quietEnd: string,
  enabled: boolean
): boolean {
  if (!enabled) return false;
  const current = parseHHMMToMinutes(currentHHMM);
  const start = parseHHMMToMinutes(quietStart);
  const end = parseHHMMToMinutes(quietEnd);
  if (start === end) return false;
  if (start < end) {
    return current >= start && current < end;
  }
  // Crosses midnight (e.g., 22:00 -> 07:00)
  return current >= start || current < end;
}

export function isTimestampInQuietHours(
  date: Date,
  quietStart: string,
  quietEnd: string,
  enabled: boolean,
  timezone: string
): boolean {
  if (!enabled) return false;
  const { hhmm } = getZonedParts(date, timezone);
  return isHHMMWithinQuietRange(hhmm, quietStart, quietEnd, enabled);
}

/**
 * Advances a candidate timestamp deterministically to quietEnd in the given IANA timezone
 * when quiet hours apply, preserving timezone offsets safely without naive fixed-offset math.
 */
export function resolveNextAllowedDeliveryDate(
  candidate: Date,
  quietStart: string,
  quietEnd: string,
  enabled: boolean,
  timezone: string
): { deliveryDate: Date; deferred: boolean } {
  if (!enabled || !isTimestampInQuietHours(candidate, quietStart, quietEnd, enabled, timezone)) {
    return { deliveryDate: candidate, deferred: false };
  }

  const endMinutes = parseHHMMToMinutes(quietEnd);
  const tz = normalizeTimezone(timezone);

  // Step forward in 15-minute increments up to 24h until cleanly outside quiet hours and at/after quietEnd
  const maxSteps = 96;
  for (let step = 1; step <= maxSteps; step += 1) {
    const probe = new Date(candidate.getTime() + step * 15 * 60 * 1000);
    const parts = getZonedParts(probe, tz);
    if (!isHHMMWithinQuietRange(parts.hhmm, quietStart, quietEnd, true)) {
      const currentTotalMin = parts.hour * 60 + parts.minute;
      const overshootMin = Math.max(0, currentTotalMin - endMinutes);
      const aligned = new Date(probe.getTime() - (overshootMin >= 0 && overshootMin < 15 ? overshootMin * 60 * 1000 : 0));
      if (!isTimestampInQuietHours(aligned, quietStart, quietEnd, true, tz)) {
        return { deliveryDate: aligned, deferred: true };
      }
      return { deliveryDate: probe, deferred: true };
    }
  }

  return { deliveryDate: candidate, deferred: true };
}
