import type { TimerSegment } from '../types/models';

export function toLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysToDateKey(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return toLocalDateKey(dt);
}

export function computeActiveSeconds(
  segments: TimerSegment[],
  nowMs: number = Date.now()
): number {
  let totalMs = 0;
  for (const seg of segments) {
    const end = seg.end ?? nowMs;
    if (end > seg.start) {
      totalMs += end - seg.start;
    }
  }
  return Math.max(0, Math.floor(totalMs / 1000));
}

export function computeElapsedSeconds(
  startedAtMs: number,
  nowMs: number = Date.now()
): number {
  return Math.max(0, Math.floor((nowMs - startedAtMs) / 1000));
}

export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${hrs}h ${String(mins).padStart(2, '0')}m`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatDurationLong(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) return `${hrs}h ${mins}m ${secs}s`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

export function formatTimerClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export type ReportRangePreset =
  | 'this_week'
  | 'last_week'
  | 'this_month'
  | 'custom'
  | 'all_time';

export function getDateRangeBounds(
  preset: ReportRangePreset,
  customStart?: string,
  customEnd?: string,
  now: Date = new Date()
): { start: string | null; end: string | null; label: string } {
  const todayKey = toLocalDateKey(now);

  if (preset === 'all_time') {
    return { start: null, end: null, label: 'All Time' };
  }

  if (preset === 'this_week') {
    // Monday-based week
    const day = now.getDay();
    const diffToMon = day === 0 ? 6 : day - 1;
    const mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() - diffToMon);
    const startKey = toLocalDateKey(mon);
    return {
      start: startKey,
      end: todayKey,
      label: `This Week (${startKey} to ${todayKey})`,
    };
  }

  if (preset === 'last_week') {
    const day = now.getDay();
    const diffToMon = day === 0 ? 6 : day - 1;
    const lastMon = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - diffToMon - 7
    );
    const lastSun = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - diffToMon - 1
    );
    const startKey = toLocalDateKey(lastMon);
    const endKey = toLocalDateKey(lastSun);
    return {
      start: startKey,
      end: endKey,
      label: `Last Week (${startKey} to ${endKey})`,
    };
  }

  if (preset === 'this_month') {
    const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
    const startKey = toLocalDateKey(firstDay);
    return {
      start: startKey,
      end: todayKey,
      label: `This Month (${startKey} to ${todayKey})`,
    };
  }

  const s = customStart || todayKey;
  const e = customEnd || todayKey;
  return {
    start: s <= e ? s : e,
    end: s <= e ? e : s,
    label: `Custom (${s <= e ? s : e} to ${s <= e ? e : s})`,
  };
}

export function isIsoTimestampInDateRange(
  isoString: string,
  startKey: string | null,
  endKey: string | null
): boolean {
  if (!startKey && !endKey) return true;
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return false;
  const localKey = toLocalDateKey(dt);
  if (startKey && localKey < startKey) return false;
  if (endKey && localKey > endKey) return false;
  return true;
}

export function isDateKeyInRange(
  dateKey: string,
  startKey: string | null,
  endKey: string | null
): boolean {
  if (!startKey && !endKey) return true;
  if (startKey && dateKey < startKey) return false;
  if (endKey && dateKey > endKey) return false;
  return true;
}
