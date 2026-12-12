"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeServerTimezone = normalizeServerTimezone;
exports.parseHHMMToMinutes = parseHHMMToMinutes;
exports.getZonedHHMM = getZonedHHMM;
exports.isServerTimestampInQuietHours = isServerTimestampInQuietHours;
exports.computeDeferredDeliveryIso = computeDeferredDeliveryIso;
const TIME_HHMM_RE = /^(\d{2}):(\d{2})$/;
function normalizeServerTimezone(timezone) {
    if (timezone && timezone.trim()) {
        try {
            Intl.DateTimeFormat('en-US', { timeZone: timezone });
            return timezone;
        }
        catch {
            // ignore invalid
        }
    }
    return 'Asia/Dhaka';
}
function parseHHMMToMinutes(hhmm) {
    const m = TIME_HHMM_RE.exec(hhmm.trim());
    if (!m)
        return 0;
    return Number(m[1]) * 60 + Number(m[2]);
}
function getZonedHHMM(date, timezone) {
    const tz = normalizeServerTimezone(timezone);
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: tz,
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
    }).formatToParts(date);
    const map = {};
    for (const p of parts) {
        if (p.type !== 'literal')
            map[p.type] = p.value;
    }
    const hour = map.hour === '24' ? '00' : map.hour || '00';
    return `${hour}:${map.minute || '00'}`;
}
function isServerTimestampInQuietHours(date, quietStart, quietEnd, enabled, timezone) {
    if (!enabled)
        return false;
    const current = parseHHMMToMinutes(getZonedHHMM(date, timezone));
    const start = parseHHMMToMinutes(quietStart);
    const end = parseHHMMToMinutes(quietEnd);
    if (start === end)
        return false;
    if (start < end)
        return current >= start && current < end;
    return current >= start || current < end;
}
function computeDeferredDeliveryIso(date, quietStart, quietEnd, enabled, timezone) {
    if (!isServerTimestampInQuietHours(date, quietStart, quietEnd, enabled, timezone)) {
        return date.toISOString();
    }
    const endMinutes = parseHHMMToMinutes(quietEnd);
    for (let step = 1; step <= 96; step += 1) {
        const probe = new Date(date.getTime() + step * 15 * 60 * 1000);
        if (!isServerTimestampInQuietHours(probe, quietStart, quietEnd, true, timezone)) {
            const hhmm = getZonedHHMM(probe, timezone);
            const overshoot = parseHHMMToMinutes(hhmm) - endMinutes;
            const candidate = overshoot >= 0 && overshoot < 15
                ? new Date(probe.getTime() - overshoot * 60 * 1000)
                : probe;
            if (!isServerTimestampInQuietHours(candidate, quietStart, quietEnd, true, timezone)) {
                return candidate.toISOString();
            }
            return probe.toISOString();
        }
    }
    return new Date(date.getTime() + 60 * 60 * 1000).toISOString();
}
//# sourceMappingURL=quietHours.js.map