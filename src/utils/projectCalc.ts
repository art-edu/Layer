import { ProjectTimeLog, TimeEntry, WorkSettings } from '../types';
import { diffMinutesCrossMidnight, getExpectedMinutesForDate, timeToMinutes } from './timeCalc';

function toLinearIntervals(startStr: string, endStr: string): [number, number][] {
  const s = timeToMinutes(startStr);
  const e = timeToMinutes(endStr);
  if (s === null || e === null) return [];
  if (e >= s) return [[s, e]];
  return [
    [s, 1440],
    [0, e],
  ];
}

function overlapMinutes(a: [number, number], b: [number, number]): number {
  return Math.max(0, Math.min(a[1], b[1]) - Math.max(a[0], b[0]));
}

export function classifyProjectLogMinutes(params: {
  workDate: string;
  startTime: string;
  endTime: string;
  breakMinutes: number;
  dayEntry?: TimeEntry;
  settings: WorkSettings;
}): { workedMinutes: number; inShiftMinutes: number; additionalMinutes: number } {
  const { workDate, startTime, endTime, breakMinutes, dayEntry, settings } = params;
  const gross = diffMinutesCrossMidnight(startTime, endTime);
  const workedMinutes = Math.max(0, gross - Math.max(0, breakMinutes));

  const expectedDay = getExpectedMinutesForDate(
    workDate,
    dayEntry?.dayType ?? 'work',
    settings
  );

  if (expectedDay === 0 || (dayEntry && dayEntry.dayType !== 'work')) {
    return { workedMinutes, inShiftMinutes: 0, additionalMinutes: workedMinutes };
  }

  const projIntervals = toLinearIntervals(startTime, endTime);
  const shiftIntervals: [number, number][] = [];

  if (dayEntry && dayEntry.periods.length > 0) {
    for (const p of dayEntry.periods) {
      shiftIntervals.push(...toLinearIntervals(p.start, p.end));
    }
  } else {
    const startMin = timeToMinutes(settings.defaultStartTime) ?? 480;
    const endMin = startMin + settings.dailyMinutes + settings.defaultBreakMinutes;
    shiftIntervals.push([startMin, endMin]);
  }

  let rawOverlap = 0;
  for (const pi of projIntervals) {
    for (const si of shiftIntervals) {
      rawOverlap += overlapMinutes(pi, si);
    }
  }

  const inShiftMinutes = Math.min(workedMinutes, rawOverlap);
  const additionalMinutes = Math.max(0, workedMinutes - inShiftMinutes);
  return { workedMinutes, inShiftMinutes, additionalMinutes };
}

export function isWeekendOrHolidayLog(log: ProjectTimeLog, entries: TimeEntry[]): boolean {
  const [y, m, d] = log.workDate.split('-').map(Number);
  const dow = new Date(y, m - 1, d).getDay();
  const entry = entries.find((e) => e.workDate === log.workDate);
  const special =
    entry?.dayType === 'holiday' || entry?.dayType === 'day_off' || entry?.dayType === 'vacation';
  return dow === 0 || dow === 6 || Boolean(special);
}
