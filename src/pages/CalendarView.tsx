import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTime } from '../context/TimeContext';
import { TimeEntry } from '../types';
import { formatDuration, formatSignedMinutes } from '../utils/timeCalc';

const WEEK_LABELS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export const CalendarView: React.FC = () => {
  const { entries } = useTime();
  const [currentDate, setCurrentDate] = useState(() => new Date(2026, 11, 1));
  const [selectedEntry, setSelectedEntry] = useState<TimeEntry | null>(null);

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const daysGrid = useMemo(() => {
    const firstDay = new Date(year, month, 1).getDay();
    const totalDays = new Date(year, month + 1, 0).getDate();
    const cells: (number | null)[] = Array(firstDay).fill(null);
    for (let d = 1; d <= totalDays; d++) cells.push(d);
    return cells;
  }, [year, month]);

  const entryByDate = useMemo(() => {
    const map = new Map<string, TimeEntry>();
    entries.forEach((e) => map.set(e.workDate, e));
    return map;
  }, [entries]);

  const getBadgeStyle = (entry: TimeEntry) => {
    if (entry.dayType !== 'work') return 'bg-violet-100 text-violet-800 border-violet-200';
    if (entry.balanceMinutes > 0) return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    if (entry.balanceMinutes < 0) return 'bg-rose-100 text-rose-800 border-rose-200';
    return 'bg-indigo-50 text-indigo-800 border-indigo-200';
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="lg:col-span-2 bg-white p-6 rounded-2xl border border-slate-200/80">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-bold text-slate-900 capitalize">
            {currentDate.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}
          </h2>
          <div className="flex gap-2">
            <button
              onClick={() => setCurrentDate(new Date(year, month - 1, 1))}
              className="p-2 rounded-xl border border-slate-200"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => setCurrentDate(new Date(year, month + 1, 1))}
              className="p-2 rounded-xl border border-slate-200"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-2 text-center text-xs font-semibold text-slate-400 mb-2">
          {WEEK_LABELS.map((w) => (
            <div key={w}>{w}</div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-2">
          {daysGrid.map((day, idx) => {
            if (!day) return <div key={`empty-${idx}`} className="h-20" />;
            const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(
              2,
              '0'
            )}`;
            const entry = entryByDate.get(dateStr);
            return (
              <button
                key={dateStr}
                onClick={() => setSelectedEntry(entry || null)}
                className={`h-20 p-2 rounded-xl border text-left flex flex-col justify-between ${
                  entry ? getBadgeStyle(entry) : 'border-slate-100 text-slate-600'
                }`}
              >
                <span className="text-xs font-bold">{day}</span>
                {entry && (
                  <span className="text-[11px] font-semibold truncate">
                    {entry.dayType === 'work'
                      ? formatSignedMinutes(entry.balanceMinutes)
                      : entry.dayType}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 h-fit">
        <h3 className="text-base font-semibold text-slate-900 mb-4">Detalhes do Dia</h3>
        {selectedEntry ? (
          <div className="space-y-3 text-sm">
            <p className="font-bold">{selectedEntry.workDate.split('-').reverse().join('/')}</p>
            {selectedEntry.dayType === 'work' && (
              <>
                <ul className="space-y-1">
                  {selectedEntry.periods.map((p, i) => (
                    <li key={p.id}>
                      {i + 1}º Turno: {p.start} → {p.end}
                    </li>
                  ))}
                </ul>
                <p>Trabalhado: {formatDuration(selectedEntry.workedMinutes)}</p>
                <p>Saldo: {formatSignedMinutes(selectedEntry.balanceMinutes)}</p>
              </>
            )}
            {selectedEntry.notes && <p className="text-slate-500">{selectedEntry.notes}</p>}
          </div>
        ) : (
          <p className="text-sm text-slate-500">Selecione um dia no calendário.</p>
        )}
      </div>
    </div>
  );
};
