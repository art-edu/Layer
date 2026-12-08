import React, { useMemo, useState } from 'react';
import { FileSpreadsheet, Printer } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { useTime } from '../context/TimeContext';
import { formatDuration, formatSignedMinutes } from '../utils/timeCalc';
import { exportEntriesToCSV } from '../utils/exportUtils';

export const Reports: React.FC = () => {
  const { entries, auditLogs } = useTime();
  const [startDate, setStartDate] = useState('2026-01-01');
  const [endDate, setEndDate] = useState('2026-12-31');

  const filtered = useMemo(
    () =>
      entries
        .filter((e) => e.workDate >= startDate && e.workDate <= endDate)
        .sort((a, b) => b.workDate.localeCompare(a.workDate)),
    [entries, startDate, endDate]
  );

  const summary = useMemo(() => {
    const extra = filtered.filter((e) => e.balanceMinutes > 0).reduce((a, b) => a + b.balanceMinutes, 0);
    const negative = filtered
      .filter((e) => e.balanceMinutes < 0)
      .reduce((a, b) => a + Math.abs(b.balanceMinutes), 0);
    const worked = filtered.reduce((a, b) => a + b.workedMinutes, 0);
    return { extra, negative, worked };
  }, [filtered]);

  const monthlyComparison = useMemo(() => {
    const map = new Map<string, { month: string; trabalhadas: number; extras: number }>();
    filtered.forEach((e) => {
      const m = e.workDate.slice(0, 7);
      const curr = map.get(m) || { month: m, trabalhadas: 0, extras: 0 };
      curr.trabalhadas += Number((e.workedMinutes / 60).toFixed(2));
      if (e.balanceMinutes > 0) curr.extras += Number((e.balanceMinutes / 60).toFixed(2));
      map.set(m, curr);
    });
    return Array.from(map.values()).sort((a, b) => a.month.localeCompare(b.month));
  }, [filtered]);

  return (
    <div className="space-y-6">
      <div className="no-print bg-white p-5 rounded-2xl border border-slate-200/80 flex flex-wrap items-end justify-between gap-4">
        <div className="flex gap-3">
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="px-3 py-2 border border-slate-200 rounded-xl text-sm"
          />
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="px-3 py-2 border border-slate-200 rounded-xl text-sm"
          />
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => exportEntriesToCSV(filtered)}
            className="flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white text-sm font-medium rounded-xl"
          >
            <FileSpreadsheet className="w-4 h-4" /> Exportar Excel (CSV)
          </button>
          <button
            onClick={() => window.print()}
            className="flex items-center gap-2 px-4 py-2 bg-slate-800 text-white text-sm font-medium rounded-xl"
          >
            <Printer className="w-4 h-4" /> Exportar PDF
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80">
          <span className="text-xs text-slate-400 uppercase">Total Trabalhado</span>
          <p className="text-2xl font-bold mt-1">{formatDuration(summary.worked)}</p>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80">
          <span className="text-xs text-slate-400 uppercase">Horas Extras</span>
          <p className="text-2xl font-bold text-emerald-600 mt-1">{formatDuration(summary.extra)}</p>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80">
          <span className="text-xs text-slate-400 uppercase">Horas Negativas</span>
          <p className="text-2xl font-bold text-rose-600 mt-1">{formatDuration(summary.negative)}</p>
        </div>
      </div>

      <div className="bg-white p-6 rounded-2xl border border-slate-200/80">
        <h3 className="text-sm font-semibold text-slate-800 mb-4">Comparativo Mensal (h)</h3>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthlyComparison}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="month" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} />
              <Tooltip />
              <Bar dataKey="trabalhadas" name="Trabalhadas (h)" fill="#4f46e5" radius={[6, 6, 0, 0]} />
              <Bar dataKey="extras" name="Extras (h)" fill="#10b981" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-5 py-3">Data</th>
              <th className="px-5 py-3">Trabalhado</th>
              <th className="px-5 py-3">Previsto</th>
              <th className="px-5 py-3">Saldo</th>
              <th className="px-5 py-3">Observações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((e) => (
              <tr key={e.id}>
                <td className="px-5 py-3 font-medium">{e.workDate.split('-').reverse().join('/')}</td>
                <td className="px-5 py-3">{formatDuration(e.workedMinutes)}</td>
                <td className="px-5 py-3">{formatDuration(e.expectedMinutes)}</td>
                <td
                  className={`px-5 py-3 font-semibold ${
                    e.balanceMinutes >= 0 ? 'text-emerald-600' : 'text-rose-600'
                  }`}
                >
                  {formatSignedMinutes(e.balanceMinutes)}
                </td>
                <td className="px-5 py-3 text-slate-500">{e.notes || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {auditLogs.length > 0 && (
        <div className="no-print bg-white p-5 rounded-2xl border border-slate-200/80">
          <h3 className="text-sm font-semibold text-slate-800 mb-3">Histórico de Alterações</h3>
          <ul className="space-y-1.5 text-xs text-slate-600 max-h-40 overflow-y-auto">
            {auditLogs.map((log) => (
              <li key={log.id} className="flex justify-between">
                <span>
                  <strong className="text-indigo-600">[{log.action}]</strong> {log.details}
                </span>
                <span className="text-slate-400">
                  {new Date(log.timestamp).toLocaleString('pt-BR')}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
