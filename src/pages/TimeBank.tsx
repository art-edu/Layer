import React, { useMemo, useState } from 'react';
import { Plus, Trash2, ArrowUpRight, ArrowDownRight } from 'lucide-react';
import { useTime } from '../context/TimeContext';
import { formatDuration, formatSignedMinutes } from '../utils/timeCalc';

export const TimeBank: React.FC = () => {
  const { entries, adjustments, projectLogs, projects, addManualAdjustment, deleteAdjustment } =
    useTime();
  const [viewMode, setViewMode] = useState<'all' | 'month' | 'week'>('all');
  const [adjDate, setAdjDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [adjType, setAdjType] = useState<'credit' | 'debit'>('credit');
  const [adjHours, setAdjHours] = useState('01:00');
  const [adjJustification, setAdjJustification] = useState('');

  const projectSummary = useMemo(() => {
    const inShift = projectLogs.reduce((acc, p) => acc + p.inShiftMinutes, 0);
    const additional = projectLogs.reduce((acc, p) => acc + p.additionalMinutes, 0);
    return { inShift, additional };
  }, [projectLogs]);

  const timeline = useMemo(() => {
    const items: {
      id: string;
      date: string;
      source: 'Jornada' | 'Projeto (Adicional)' | 'Ajuste Manual';
      description: string;
      minutes: number;
    }[] = [];

    entries.forEach((e) => {
      if (e.balanceMinutes !== 0) {
        items.push({
          id: e.id,
          date: e.workDate,
          source: 'Jornada',
          description: e.notes || 'Saldo diário de ponto',
          minutes: e.balanceMinutes,
        });
      }
    });

    projectLogs.forEach((p) => {
      if (p.additionalMinutes > 0) {
        const projName = projects.find((pr) => pr.id === p.projectId)?.name || 'Projeto';
        items.push({
          id: p.id,
          date: p.workDate,
          source: 'Projeto (Adicional)',
          description: `${projName}: ${p.activityDescription}`,
          minutes: p.additionalMinutes,
        });
      }
    });

    adjustments.forEach((a) => {
      items.push({
        id: a.id,
        date: a.date,
        source: 'Ajuste Manual',
        description: a.justification,
        minutes: a.minutes,
      });
    });

    items.sort((a, b) => a.date.localeCompare(b.date));
    let running = 0;
    return items
      .map((item) => {
        running += item.minutes;
        return { ...item, accumulated: running };
      })
      .reverse();
  }, [entries, adjustments, projectLogs, projects]);

  const filteredTimeline = useMemo(() => {
    if (viewMode === 'month') return timeline.filter((i) => i.date.startsWith('2026-12'));
    if (viewMode === 'week') {
      const sevenDaysAgo = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
      return timeline.filter((i) => i.date >= sevenDaysAgo);
    }
    return timeline;
  }, [timeline, viewMode]);

  const totals = useMemo(() => {
    const positive = filteredTimeline.filter((i) => i.minutes > 0).reduce((a, b) => a + b.minutes, 0);
    const negative = filteredTimeline.filter((i) => i.minutes < 0).reduce((a, b) => a + b.minutes, 0);
    const overall = timeline.length > 0 ? timeline[0].accumulated : 0;
    return { positive, negative, overall };
  }, [filteredTimeline, timeline]);

  const handleAddAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    const [h, m] = adjHours.split(':').map(Number);
    const totalMins = (h || 0) * 60 + (m || 0);
    if (totalMins <= 0 || !adjJustification.trim()) return;
    await addManualAdjustment(
      adjDate,
      adjType === 'credit' ? totalMins : -totalMins,
      adjJustification.trim()
    );
    setAdjJustification('');
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80">
          <span className="text-xs font-medium uppercase text-slate-400">Saldo Acumulado</span>
          <div
            className={`text-2xl font-bold mt-2 ${
              totals.overall >= 0 ? 'text-emerald-600' : 'text-rose-600'
            }`}
          >
            {formatSignedMinutes(totals.overall)}
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80">
          <span className="text-xs font-medium uppercase text-slate-400">Créditos no Período</span>
          <div className="text-2xl font-bold text-emerald-600 mt-2">
            {formatSignedMinutes(totals.positive)}
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80">
          <span className="text-xs font-medium uppercase text-slate-400">Débitos / Compensações</span>
          <div className="text-2xl font-bold text-rose-600 mt-2">
            {formatSignedMinutes(totals.negative)}
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80">
          <span className="text-xs font-medium uppercase text-slate-400">Horas de Projetos</span>
          <div className="text-sm font-semibold text-indigo-700 mt-2">
            Expediente: {formatDuration(projectSummary.inShift)}
          </div>
          <div className="text-sm font-semibold text-emerald-600">
            Adicional: {formatDuration(projectSummary.additional)}
          </div>
        </div>
      </div>

      <form
        onSubmit={handleAddAdjustment}
        className="bg-white p-5 rounded-2xl border border-slate-200/80"
      >
        <h3 className="text-sm font-semibold text-slate-800 mb-3">
          Lançar Ajuste Manual no Banco de Horas
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
          <input
            type="date"
            required
            value={adjDate}
            onChange={(e) => setAdjDate(e.target.value)}
            className="px-3 py-2 border border-slate-200 rounded-xl text-sm"
          />
          <select
            value={adjType}
            onChange={(e) => setAdjType(e.target.value as 'credit' | 'debit')}
            className="px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white"
          >
            <option value="credit">Adicionar (+ Crédito)</option>
            <option value="debit">Descontar (- Débito/Folga)</option>
          </select>
          <input
            type="time"
            required
            value={adjHours}
            onChange={(e) => setAdjHours(e.target.value)}
            className="px-3 py-2 border border-slate-200 rounded-xl text-sm"
          />
          <input
            type="text"
            required
            placeholder="Justificativa do ajuste..."
            value={adjJustification}
            onChange={(e) => setAdjJustification(e.target.value)}
            className="px-3 py-2 border border-slate-200 rounded-xl text-sm sm:col-span-2"
          />
        </div>
        <div className="mt-3 flex justify-end">
          <button
            type="submit"
            className="flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium rounded-xl"
          >
            <Plus className="w-4 h-4" /> Registrar Ajuste
          </button>
        </div>
      </form>

      <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-base font-semibold text-slate-800">Histórico de Movimentações</h3>
          <div className="flex gap-1.5 bg-slate-100 p-1 rounded-xl">
            {(['all', 'month', 'week'] as const).map((mode) => (
              <button
                key={mode}
                onClick={() => setViewMode(mode)}
                className={`px-3 py-1 rounded-lg text-xs font-medium ${
                  viewMode === mode ? 'bg-white text-indigo-600 shadow-xs' : 'text-slate-600'
                }`}
              >
                {mode === 'all' ? 'Todo Histórico' : mode === 'month' ? 'Este Mês' : 'Últimos 7 dias'}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-slate-100">
          {filteredTimeline.map((item) => (
            <div key={item.id} className="p-4 px-5 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div
                  className={`p-2 rounded-xl ${
                    item.minutes >= 0
                      ? 'bg-emerald-50 text-emerald-600'
                      : 'bg-rose-50 text-rose-600'
                  }`}
                >
                  {item.minutes >= 0 ? (
                    <ArrowUpRight className="w-4 h-4" />
                  ) : (
                    <ArrowDownRight className="w-4 h-4" />
                  )}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-slate-900">
                      {item.date.split('-').reverse().join('/')}
                    </span>
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                      {item.source}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">{item.description}</p>
                </div>
              </div>

              <div className="flex items-center gap-4">
                <div className="text-right">
                  <span
                    className={`text-sm font-bold block ${
                      item.minutes >= 0 ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {formatSignedMinutes(item.minutes)}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    Saldo: {formatSignedMinutes(item.accumulated)}
                  </span>
                </div>
                {item.source === 'Ajuste Manual' && (
                  <button
                    onClick={() => deleteAdjustment(item.id)}
                    className="p-1.5 text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
