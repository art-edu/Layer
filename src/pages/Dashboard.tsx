import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  BarChart,
  Bar,
} from 'recharts';
import { TrendingUp, Clock, PlusCircle, MinusCircle, Target } from 'lucide-react';
import { useTime } from '../context/TimeContext';
import { formatDuration, formatSignedMinutes } from '../utils/timeCalc';

export const Dashboard: React.FC<{ onQuickRegister: () => void }> = ({ onQuickRegister }) => {
  const { entries, adjustments, projectLogs } = useTime();
  const [selectedMonth, setSelectedMonth] = useState('2026-12');

  const metrics = useMemo(() => {
    const monthEntries = entries.filter((e) => e.workDate.startsWith(selectedMonth));
    const monthProjectAdd = projectLogs
      .filter((p) => p.workDate.startsWith(selectedMonth))
      .reduce((acc, p) => acc + p.additionalMinutes, 0);

    const workedMinutes =
      monthEntries.reduce((acc, e) => acc + e.workedMinutes, 0) + monthProjectAdd;
    const expectedMinutes = monthEntries.reduce((acc, e) => acc + e.expectedMinutes, 0);
    const positiveMinutes =
      monthEntries
        .filter((e) => e.balanceMinutes > 0)
        .reduce((acc, e) => acc + e.balanceMinutes, 0) + monthProjectAdd;
    const negativeMinutes = monthEntries
      .filter((e) => e.balanceMinutes < 0)
      .reduce((acc, e) => acc + Math.abs(e.balanceMinutes), 0);

    const entriesTotalBalance = entries.reduce((acc, e) => acc + e.balanceMinutes, 0);
    const adjustmentsTotal = adjustments.reduce((acc, a) => acc + a.minutes, 0);
    const projectAdditionalTotal = projectLogs.reduce((acc, p) => acc + p.additionalMinutes, 0);
    const totalAccumulatedBalance =
      entriesTotalBalance + adjustmentsTotal + projectAdditionalTotal;

    return {
      totalAccumulatedBalance,
      workedMinutes,
      positiveMinutes,
      negativeMinutes,
      expectedMinutes,
    };
  }, [entries, adjustments, projectLogs, selectedMonth]);

  const chartData = useMemo(() => {
    const sorted = [...entries]
      .filter((e) => e.workDate.startsWith(selectedMonth))
      .sort((a, b) => a.workDate.localeCompare(b.workDate));

    let running = 0;
    return sorted.map((e) => {
      running += e.balanceMinutes;
      return {
        date: e.workDate.slice(8, 10) + '/' + e.workDate.slice(5, 7),
        trabalhado: Number((e.workedMinutes / 60).toFixed(2)),
        previsto: Number((e.expectedMinutes / 60).toFixed(2)),
        saldoAcumulado: Number((running / 60).toFixed(2)),
      };
    });
  }, [entries, selectedMonth]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Visão Geral da Jornada</h2>
          <p className="text-sm text-slate-500">
            Saldo integrado com jornada diária e horas adicionais de projetos
          </p>
        </div>
        <div className="flex items-center gap-3">
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-sm text-slate-700"
          />
          <button
            onClick={onQuickRegister}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-xl transition"
          >
            + Registrar Ponto
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200/70">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-medium uppercase">Saldo Atual</span>
            <TrendingUp className="w-4 h-4 text-indigo-600" />
          </div>
          <div
            className={`text-2xl font-bold ${
              metrics.totalAccumulatedBalance >= 0 ? 'text-emerald-600' : 'text-rose-600'
            }`}
          >
            {formatSignedMinutes(metrics.totalAccumulatedBalance)}
          </div>
          <p className="text-xs text-slate-400 mt-1">Acumulado total</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/70">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-medium uppercase">Trabalhadas</span>
            <Clock className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900">
            {formatDuration(metrics.workedMinutes)}
          </div>
          <p className="text-xs text-slate-400 mt-1">No mês selecionado</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/70">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-medium uppercase">Horas Extras</span>
            <PlusCircle className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-emerald-600">
            {formatDuration(metrics.positiveMinutes)}
          </div>
          <p className="text-xs text-slate-400 mt-1">Inclui adicionais de projeto</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/70">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-medium uppercase">Negativas</span>
            <MinusCircle className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-2xl font-bold text-rose-600">
            {formatDuration(metrics.negativeMinutes)}
          </div>
          <p className="text-xs text-slate-400 mt-1">Abaixo da jornada</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/70">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-medium uppercase">Previstas</span>
            <Target className="w-4 h-4 text-violet-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900">
            {formatDuration(metrics.expectedMinutes)}
          </div>
          <p className="text-xs text-slate-400 mt-1">Meta dos dias lançados</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white p-6 rounded-2xl border border-slate-200/70">
          <h3 className="text-sm font-semibold text-slate-800 mb-4">
            Evolução do Saldo no Mês (Horas)
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="saldoAcumulado"
                  name="Saldo (h)"
                  stroke="#4f46e5"
                  fill="#e0e7ff"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-200/70">
          <h3 className="text-sm font-semibold text-slate-800 mb-4">
            Trabalhado vs. Previsto por Dia (Horas)
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="trabalhado" name="Trabalhado (h)" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                <Bar dataKey="previsto" name="Previsto (h)" fill="#cbd5e1" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
