import React, { useState } from 'react';
import { Save, Download, Upload, CheckCircle2 } from 'lucide-react';
import { useTime } from '../context/TimeContext';

const DAYS = [
  { id: 0, label: 'Dom' },
  { id: 1, label: 'Seg' },
  { id: 2, label: 'Ter' },
  { id: 3, label: 'Qua' },
  { id: 4, label: 'Qui' },
  { id: 5, label: 'Sex' },
  { id: 6, label: 'Sáb' },
];

export const Settings: React.FC = () => {
  const { settings, entries, adjustments, projects, projectLogs, updateSettings, importBackup } =
    useTime();

  const [dailyHours, setDailyHours] = useState(
    `${String(Math.floor(settings.dailyMinutes / 60)).padStart(2, '0')}:${String(
      settings.dailyMinutes % 60
    ).padStart(2, '0')}`
  );
  const [weeklyHours, setWeeklyHours] = useState(Math.floor(settings.weeklyMinutes / 60));
  const [defaultStart, setDefaultStart] = useState(settings.defaultStartTime);
  const [defaultBreak, setDefaultBreak] = useState(settings.defaultBreakMinutes);
  const [tolerance, setTolerance] = useState(settings.toleranceMinutes);
  const [workDays, setWorkDays] = useState<number[]>(settings.workDays);
  const [saved, setSaved] = useState(false);

  const toggleDay = (dayId: number) => {
    setWorkDays((prev) =>
      prev.includes(dayId) ? prev.filter((d) => d !== dayId) : [...prev, dayId].sort()
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const [h, m] = dailyHours.split(':').map(Number);
    await updateSettings({
      dailyMinutes: (h || 0) * 60 + (m || 0),
      weeklyMinutes: Number(weeklyHours) * 60,
      defaultStartTime: defaultStart,
      defaultBreakMinutes: Number(defaultBreak),
      workDays,
      toleranceMinutes: Number(tolerance),
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  const handleDownloadBackup = () => {
    const payload = JSON.stringify(
      { entries, adjustments, projects, projectLogs, settings },
      null,
      2
    );
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `layer-time-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRestoreBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        alert(importBackup(reader.result) ? 'Backup restaurado!' : 'JSON inválido.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="max-w-3xl space-y-6">
      <form
        onSubmit={handleSave}
        className="bg-white p-6 rounded-2xl border border-slate-200/80 space-y-5"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">Configurações de Jornada</h2>
          {saved && (
            <span className="flex items-center gap-1 text-xs font-medium text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full">
              <CheckCircle2 className="w-4 h-4" /> Salvo!
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Jornada Prevista por Dia
            </label>
            <input
              type="time"
              required
              value={dailyHours}
              onChange={(e) => setDailyHours(e.target.value)}
              className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Jornada Prevista por Semana (h)
            </label>
            <input
              type="number"
              min={1}
              max={60}
              value={weeklyHours}
              onChange={(e) => setWeeklyHours(Number(e.target.value))}
              className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Horário Padrão de Entrada
            </label>
            <input
              type="time"
              value={defaultStart}
              onChange={(e) => setDefaultStart(e.target.value)}
              className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Intervalo Padrão (min)
            </label>
            <input
              type="number"
              min={0}
              max={240}
              value={defaultBreak}
              onChange={(e) => setDefaultBreak(Number(e.target.value))}
              className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Tolerância Diária (min)
            </label>
            <input
              type="number"
              min={0}
              max={60}
              value={tolerance}
              onChange={(e) => setTolerance(Number(e.target.value))}
              className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-2">
            Dias da Semana Trabalhados
          </label>
          <div className="flex flex-wrap gap-2">
            {DAYS.map((day) => {
              const selected = workDays.includes(day.id);
              return (
                <button
                  type="button"
                  key={day.id}
                  onClick={() => toggleDay(day.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold border ${
                    selected
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-slate-50 text-slate-600 border-slate-200'
                  }`}
                >
                  {day.label}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="submit"
          className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 text-white text-sm font-medium rounded-xl"
        >
          <Save className="w-4 h-4" /> Salvar Configurações
        </button>
      </form>

      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 space-y-4">
        <h3 className="text-base font-semibold text-slate-900">Backup e Restauração</h3>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleDownloadBackup}
            className="flex items-center gap-2 px-4 py-2 bg-slate-800 text-white text-xs font-medium rounded-xl"
          >
            <Download className="w-4 h-4" /> Baixar Backup (.JSON)
          </button>
          <label className="flex items-center gap-2 px-4 py-2 bg-slate-100 text-slate-800 text-xs font-medium rounded-xl cursor-pointer">
            <Upload className="w-4 h-4" /> Restaurar Backup (.JSON)
            <input type="file" accept=".json" onChange={handleRestoreBackup} className="hidden" />
          </label>
        </div>
      </div>
    </div>
  );
};
