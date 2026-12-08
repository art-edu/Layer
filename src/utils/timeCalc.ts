import { DayType, WorkPeriod, WorkSettings } from '../types';

export function timeToMinutes(time: string): number | null {
  if (!time || !time.includes(':')) return null;
  const [h, m] = time.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

export function diffMinutesCrossMidnight(startStr: string, endStr: string): number {
  const start = timeToMinutes(startStr);
  const end = timeToMinutes(endStr);
  if (start === null || end === null) return 0;
  let diff = end - start;
  if (diff < 0) diff += 24 * 60;
  return diff;
}

export function calculatePeriodsSummary(periods: WorkPeriod[]): {
  workedMinutes: number;
  breakMinutes: number;
} {
  let totalWorked = 0;
  let totalBreak = 0;

  for (const p of periods) {
    if (!p.start || !p.end) continue;
    const gross = diffMinutesCrossMidnight(p.start, p.end);
    const periodBreak =
      p.breakStart && p.breakEnd ? diffMinutesCrossMidnight(p.breakStart, p.breakEnd) : 0;
    totalWorked += Math.max(0, gross - periodBreak);
    totalBreak += periodBreak;
  }

  return { workedMinutes: totalWorked, breakMinutes: totalBreak };
}

export function getExpectedMinutesForDate(
  dateStr: string,
  dayType: DayType,
  settings: WorkSettings
): number {
  if (dayType !== 'work') return 0;
  const [year, month, day] = dateStr.split('-').map(Number);
  const dayOfWeek = new Date(year, month - 1, day).getDay();
  return settings.workDays.includes(dayOfWeek) ? settings.dailyMinutes : 0;
}

export function calculateDailyBalance(
  workedMinutes: number,
  expectedMinutes: number,
  toleranceMinutes: number
): number {
  const rawDiff = workedMinutes - expectedMinutes;
  if (toleranceMinutes > 0 && Math.abs(rawDiff) <= toleranceMinutes) return 0;
  return rawDiff;
}

export function formatSignedMinutes(totalMinutes: number): string {
  const sign = totalMinutes > 0 ? '+' : totalMinutes < 0 ? '-' : '';
  const abs = Math.abs(Math.round(totalMinutes));
  const hours = Math.floor(abs / 60);
  const mins = abs % 60;
  const hStr = hours < 10 && totalMinutes < 0 ? `0${hours}` : `${hours}`;
  return `${sign}${hStr}h${mins.toString().padStart(2, '0')}min`;
}

export function formatDuration(totalMinutes: number): string {
  const abs = Math.abs(Math.round(totalMinutes));
  const hours = Math.floor(abs / 60);
  const mins = abs % 60;
  return mins === 0 ? `${hours}h` : `${hours}h${mins.toString().padStart(2, '0')}min`;
}
