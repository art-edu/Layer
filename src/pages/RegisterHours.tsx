import React, { useMemo, useState } from 'react';
import { Plus, Trash2, Edit3, Save, CheckCircle2 } from 'lucide-react';
import { useTime } from '../context/TimeContext';
import { DayType, TimeEntry, WorkPeriod } from '../types';
import {
  calculateDailyBalance,
  calculatePeriodsSummary,
  formatDuration,
  formatSignedMinutes,
  getExpectedMinutesForDate,
} from '../utils/timeCalc';
import { ConfirmModal } from '../components/ConfirmModal';

const emptyPeriod = (): WorkPeriod => ({
  id: crypto.randomUUID(),
  start: '08:00',
  breakStart: '12:00',
  breakEnd: '13:00',
  end: '17:00',
});

export const RegisterHours: React.FC = () => {
  const { entries, settings, saveEntry, deleteEntry } = useTime();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [workDate, setWorkDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [dayType, setDayType] = useState<DayType>('work');
  const [periods, setPeriods] = useState<WorkPeriod[]>([emptyPeriod()]);
  const [notes, setNotes] = useState('');
  const [savedToast, setSavedToast] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  const livePreview = useMemo(() => {
    const { workedMinutes, breakMinutes } =
      dayType === 'work'
        ? calculatePeriodsSummary(periods)
        : { workedMinutes: 0, breakMinutes: 0 };
    const expectedMinutes = getExpectedMinutesForDate(workDate, dayType, settings);
    const balanceMinutes = calculateDailyBalance(
      workedMinutes,
      expectedMinutes,
      settings.toleranceMinutes
    );
    return { workedMinutes, breakMinutes, expectedMinutes, balanceMinutes };
  }, [periods, dayType, workDate, settings]);

  const updatePeriod = (id: string, field: keyof WorkPeriod, value: string) => {
    setPeriods((prev) => prev.map((p) => (p.id === id ? { ...p, [field]: value } : p)));
  };

  const addPeriod = () => {
    setPeriods((prev) => [
      ...prev,
      { id: crypto.randomUUID(), start: '19:00', breakStart: '', breakEnd: '', end: '22:00' },
    ]);
  };

  const removePeriod = (id: string) => {
    if (periods.length > 1) setPeriods((prev) => prev.filter((p) => p.id !== id));
  };

  const resetForm = () => {
    setEditingId(null);
    setDayType('work');
    setPeriods([emptyPeriod()]);
    setNotes('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveEntry({
      id: editingId || crypto.randomUUID(),
      workDate,
      dayType,
      periods: dayType === 'work' ? periods : [],
      notes,
    });
    resetForm();
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 3000);
  };

  const handleEdit = (entry: TimeEntry) => {
    setEditingId(entry.id);
    setWorkDate(entry.workDate);
    setDayType(entry.dayType);
    setPeriods(entry.periods.length > 0 ? entry.periods : [emptyPeriod()]);
    setNotes(entry.notes);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const sortedEntries = useMemo(
    () => [...entries].sort((a, b) => b.workDate.localeCompare(a.workDate)),
    [entries]
  );

  return (
    <div className="space-y-8">
      <form
        onSubmit={handleSave}
        className="bg-white p-6 rounded-2xl border border-slate-200/80 space-y-6"
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {editingId ? 'Editar Registro de Jornada' : 'Novo Registro de Jornada'}
            </h2>
            <p className="text-xs text-slate-500">
              Suporta múltiplos turnos no mesmo dia e jornadas noturnas após 00:00
            </p>
          </div>
          {savedToast && (
            <span className="flex items-center gap-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-full">
              <CheckCircle2 className="w-4 h-4" /> Registro salvo
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Data do Trabalho</label>
            <input
              type="date"
              required
              value={workDate}
              onChange={(e) => setWorkDate(e.target.value)}
              className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Tipo do Dia</label>
            <select
              value={dayType}
              onChange={(e) => setDayType(e.target.value as DayType)}
              className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm bg-white"
            >
              <option value="work">Dia Útil / Trabalho</option>
              <option value="day_off">Folga Compensatória</option>
              <option value="holiday">Feriado</option>
              <option value="vacation">Férias</option>
            </select>
          </div>
        </div>

        {dayType === 'work' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase text-slate-500">
                Períodos Trabalhados
              </span>
              <button
                type="button"
                onClick={addPeriod}
                className="flex items-center gap-1 text-xs font-medium text-indigo-600"
              >
                <Plus className="w-4 h-4" /> Adicionar outro turno
              </button>
            </div>
            {periods.map((period, idx) => (
              <div
                key={period.id}
                className="p-4 rounded-xl bg-slate-50 border border-slate-200/70 grid grid-cols-2 sm:grid-cols-5 gap-3 items-end"
              >
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Entrada {periods.length > 1 ? `(${idx + 1}º)` : ''}
                  </label>
                  <input
                    type="time"
                    required
                    value={period.start}
                    onChange={(e) => updatePeriod(period.id, 'start', e.target.value)}
                    className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Saída Almoço
                  </label>
                  <input
                    type="time"
                    value={period.breakStart}
                    onChange={(e) => updatePeriod(period.id, 'breakStart', e.target.value)}
                    className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Retorno Almoço
                  </label>
                  <input
                    type="time"
                    value={period.breakEnd}
                    onChange={(e) => updatePeriod(period.id, 'breakEnd', e.target.value)}
                    className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Saída</label>
                  <input
                    type="time"
                    required
                    value={period.end}
                    onChange={(e) => updatePeriod(period.id, 'end', e.target.value)}
                    className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-sm"
                  />
                </div>
                <div className="flex justify-end">
                  {periods.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removePeriod(period.id)}
                      className="p-2 text-rose-500 hover:bg-rose-50 rounded-lg"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Observações (opcional)
          </label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm"
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 rounded-xl bg-indigo-50/60 border border-indigo-100">
          <div>
            <span className="text-[11px] text-slate-500 block">Total Trabalhado</span>
            <strong className="text-base">{formatDuration(livePreview.workedMinutes)}</strong>
          </div>
          <div>
            <span className="text-[11px] text-slate-500 block">Tempo de Intervalo</span>
            <strong className="text-base">{formatDuration(livePreview.breakMinutes)}</strong>
          </div>
          <div>
            <span className="text-[11px] text-slate-500 block">Jornada Prevista</span>
            <strong className="text-base">{formatDuration(livePreview.expectedMinutes)}</strong>
          </div>
          <div>
            <span className="text-[11px] text-slate-500 block">Saldo do Dia</span>
            <strong
              className={`text-base ${
                livePreview.balanceMinutes >= 0 ? 'text-emerald-600' : 'text-rose-600'
              }`}
            >
              {formatSignedMinutes(livePreview.balanceMinutes)}
            </strong>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="submit"
            className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-xl transition"
          >
            <Save className="w-4 h-4" />
            {editingId ? 'Atualizar Registro' : 'Salvar Registro'}
          </button>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="px-4 py-2.5 bg-slate-100 text-slate-700 text-sm font-medium rounded-xl"
            >
              Cancelar Edição
            </button>
          )}
        </div>
      </form>

      <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
        <div className="p-5 border-b border-slate-100">
          <h3 className="text-base font-semibold text-slate-800">Registros Recentes</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3">Data</th>
                <th className="px-5 py-3">Horários</th>
                <th className="px-5 py-3">Trabalhado</th>
                <th className="px-5 py-3">Saldo</th>
                <th className="px-5 py-3">Observações</th>
                <th className="px-5 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sortedEntries.map((entry) => (
                <tr key={entry.id} className="hover:bg-slate-50/80">
                  <td className="px-5 py-3.5 font-medium">
                    {entry.workDate.split('-').reverse().join('/')}
                  </td>
                  <td className="px-5 py-3.5 text-slate-600">
                    {entry.dayType !== 'work'
                      ? entry.dayType
                      : entry.periods.map((p) => `${p.start} às ${p.end}`).join(' | ')}
                  </td>
                  <td className="px-5 py-3.5">{formatDuration(entry.workedMinutes)}</td>
                  <td
                    className={`px-5 py-3.5 font-semibold ${
                      entry.balanceMinutes >= 0 ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {formatSignedMinutes(entry.balanceMinutes)}
                  </td>
                  <td className="px-5 py-3.5 text-slate-500">{entry.notes || '—'}</td>
                  <td className="px-5 py-3.5 text-right whitespace-nowrap">
                    <button
                      onClick={() => handleEdit(entry)}
                      className="p-1.5 text-slate-500 hover:text-indigo-600 mr-1"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setDeleteTargetId(entry.id)}
                      className="p-1.5 text-slate-500 hover:text-rose-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmModal
        isOpen={Boolean(deleteTargetId)}
        title="Excluir Registro"
        message="Confirmar exclusão deste registro?"
        onCancel={() => setDeleteTargetId(null)}
        onConfirm={async () => {
          if (deleteTargetId) await deleteEntry(deleteTargetId);
          setDeleteTargetId(null);
        }}
      />
    </div>
  );
};
