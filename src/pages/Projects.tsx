import React, { useMemo, useState } from 'react';
import {
  FolderKanban,
  Plus,
  Trash2,
  Clock,
  Calendar,
  BarChart3,
  Briefcase,
  Sparkles,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { useTime } from '../context/TimeContext';
import { Project, ProjectStatus } from '../types';
import { formatDuration } from '../utils/timeCalc';
import { classifyProjectLogMinutes, isWeekendOrHolidayLog } from '../utils/projectCalc';
import { ConfirmModal } from '../components/ConfirmModal';

export const Projects: React.FC = () => {
  const {
    projects,
    projectLogs,
    entries,
    settings,
    saveProject,
    deleteProject,
    addProjectLog,
    deleteProjectLog,
  } = useTime();

  const [selectedProjectId, setSelectedProjectId] = useState<string>(projects[0]?.id ?? '');
  const [projName, setProjName] = useState('');
  const [projDesc, setProjDesc] = useState('');
  const [projStart, setProjStart] = useState(() => new Date().toISOString().slice(0, 10));
  const [projEnd, setProjEnd] = useState('');
  const [projStatus, setProjStatus] = useState<ProjectStatus>('Em andamento');

  const [logDate, setLogDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [logStart, setLogStart] = useState('09:00');
  const [logEnd, setLogEnd] = useState('12:00');
  const [logBreak, setLogBreak] = useState(0);
  const [logActivity, setLogActivity] = useState('');
  const [logNotes, setLogNotes] = useState('');

  const [deleteLogId, setDeleteLogId] = useState<string | null>(null);
  const [deleteProjectId, setDeleteProjectId] = useState<string | null>(null);

  const activeProjectId = selectedProjectId || projects[0]?.id || '';

  const previewLog = useMemo(() => {
    const dayEntry = entries.find((e) => e.workDate === logDate);
    return classifyProjectLogMinutes({
      workDate: logDate,
      startTime: logStart,
      endTime: logEnd,
      breakMinutes: logBreak,
      dayEntry,
      settings,
    });
  }, [logDate, logStart, logEnd, logBreak, entries, settings]);

  const stats = useMemo(() => {
    const byProject = new Map<
      string,
      {
        projectId: string;
        name: string;
        status: ProjectStatus;
        totalMinutes: number;
        inShiftMinutes: number;
        additionalMinutes: number;
        daysSet: Set<string>;
      }
    >();

    for (const p of projects) {
      byProject.set(p.id, {
        projectId: p.id,
        name: p.name,
        status: p.status,
        totalMinutes: 0,
        inShiftMinutes: 0,
        additionalMinutes: 0,
        daysSet: new Set<string>(),
      });
    }

    let totalWorked = 0;
    let totalInShift = 0;
    let totalAdditional = 0;
    let totalWeekday = 0;
    let totalWeekend = 0;
    const allDays = new Set<string>();

    for (const log of projectLogs) {
      totalWorked += log.workedMinutes;
      totalInShift += log.inShiftMinutes;
      totalAdditional += log.additionalMinutes;
      allDays.add(log.workDate);

      if (isWeekendOrHolidayLog(log, entries)) totalWeekend += log.workedMinutes;
      else totalWeekday += log.workedMinutes;

      const bucket = byProject.get(log.projectId);
      if (bucket) {
        bucket.totalMinutes += log.workedMinutes;
        bucket.inShiftMinutes += log.inShiftMinutes;
        bucket.additionalMinutes += log.additionalMinutes;
        bucket.daysSet.add(log.workDate);
      }
    }

    const comparisonChart = Array.from(byProject.values()).map((b) => ({
      name: b.name.length > 16 ? `${b.name.slice(0, 16)}…` : b.name,
      expediente: Number((b.inShiftMinutes / 60).toFixed(2)),
      adicional: Number((b.additionalMinutes / 60).toFixed(2)),
    }));

    return {
      byProject: Array.from(byProject.values()),
      comparisonChart,
      totalWorked,
      totalInShift,
      totalAdditional,
      totalWeekday,
      totalWeekend,
      workedDaysCount: allDays.size,
    };
  }, [projects, projectLogs, entries]);

  const handleCreateProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!projName.trim()) return;
    const newProj: Project = {
      id: crypto.randomUUID(),
      name: projName.trim(),
      description: projDesc.trim(),
      startDate: projStart,
      endDate: projEnd || undefined,
      status: projStatus,
    };
    saveProject(newProj);
    setSelectedProjectId(newProj.id);
    setProjName('');
    setProjDesc('');
    setProjEnd('');
  };

  const handleCreateLog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProjectId || !logActivity.trim()) return;
    addProjectLog({
      projectId: activeProjectId,
      workDate: logDate,
      startTime: logStart,
      endTime: logEnd,
      breakMinutes: logBreak,
      activityDescription: logActivity.trim(),
      notes: logNotes.trim(),
    });
    setLogActivity('');
    setLogNotes('');
  };

  const filteredLogs = useMemo(() => {
    const base = activeProjectId
      ? projectLogs.filter((l) => l.projectId === activeProjectId)
      : projectLogs;
    return [...base].sort((a, b) => b.workDate.localeCompare(a.workDate));
  }, [projectLogs, activeProjectId]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-medium uppercase">Total em Projetos</span>
            <FolderKanban className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900">
            {formatDuration(stats.totalWorked)}
          </div>
          <p className="text-xs text-slate-400 mt-1">{stats.workedDaysCount} dia(s) trabalhado(s)</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-medium uppercase">Horas em Expediente</span>
            <Briefcase className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-bold text-indigo-600">
            {formatDuration(stats.totalInShift)}
          </div>
          <p className="text-xs text-slate-400 mt-1">Sem duplicar banco de horas</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-medium uppercase">Horas Adicionais</span>
            <Sparkles className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-emerald-600">
            {formatDuration(stats.totalAdditional)}
          </div>
          <p className="text-xs text-slate-400 mt-1">Somadas ao banco de horas</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-medium uppercase">Semana vs. Fim de Semana</span>
            <Calendar className="w-4 h-4 text-violet-600" />
          </div>
          <div className="text-sm font-bold text-slate-900 mt-1">
            Seg–Sex: {formatDuration(stats.totalWeekday)}
          </div>
          <div className="text-xs font-semibold text-violet-600">
            Sáb/Dom/Feriado: {formatDuration(stats.totalWeekend)}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white p-6 rounded-2xl border border-slate-200/80">
          <div className="flex items-center gap-2 mb-4">
            <BarChart3 className="w-4 h-4 text-indigo-600" />
            <h3 className="text-sm font-semibold text-slate-800">
              Comparativo por Projeto: Expediente vs. Adicional (h)
            </h3>
          </div>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.comparisonChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="expediente" name="Expediente (h)" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                <Bar dataKey="adicional" name="Adicional (h)" fill="#10b981" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-200/80 space-y-3">
          <h3 className="text-sm font-semibold text-slate-800">Projetos Cadastrados</h3>
          <div className="space-y-2.5 max-h-60 overflow-y-auto">
            {stats.byProject.map((item) => {
              const proj = projects.find((p) => p.id === item.projectId);
              const isSelected = item.projectId === activeProjectId;
              return (
                <div
                  key={item.projectId}
                  onClick={() => setSelectedProjectId(item.projectId)}
                  className={`p-3.5 rounded-xl border cursor-pointer flex items-center justify-between ${
                    isSelected
                      ? 'border-indigo-500 bg-indigo-50/40'
                      : 'border-slate-200/70 hover:bg-slate-50'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-slate-900">{item.name}</span>
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                        {item.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {proj?.description || 'Sem descrição'} • {item.daysSet.size} dia(s)
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <span className="text-sm font-bold text-indigo-700 block">
                        {formatDuration(item.totalMinutes)}
                      </span>
                      <span className="text-[11px] text-emerald-600">
                        +{formatDuration(item.additionalMinutes)} adic.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeleteProjectId(item.projectId);
                      }}
                      className="p-1.5 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={handleCreateProject}
          className="bg-white p-6 rounded-2xl border border-slate-200/80 space-y-4"
        >
          <h3 className="text-base font-bold text-slate-900">Cadastrar Novo Projeto</h3>
          <input
            type="text"
            required
            placeholder="Nome do projeto"
            value={projName}
            onChange={(e) => setProjName(e.target.value)}
            className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm"
          />
          <textarea
            rows={2}
            placeholder="Descrição"
            value={projDesc}
            onChange={(e) => setProjDesc(e.target.value)}
            className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm"
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="date"
              required
              value={projStart}
              onChange={(e) => setProjStart(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
            />
            <input
              type="date"
              value={projEnd}
              onChange={(e) => setProjEnd(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
            />
            <select
              value={projStatus}
              onChange={(e) => setProjStatus(e.target.value as ProjectStatus)}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white"
            >
              <option value="Em andamento">Em andamento</option>
              <option value="Pausado">Pausado</option>
              <option value="Concluído">Concluído</option>
            </select>
          </div>
          <button
            type="submit"
            className="flex items-center gap-2 px-4 py-2.5 bg-indigo-600 text-white text-sm font-medium rounded-xl"
          >
            <Plus className="w-4 h-4" /> Criar Projeto
          </button>
        </form>

        <form
          onSubmit={handleCreateLog}
          className="bg-white p-6 rounded-2xl border border-slate-200/80 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900">Registrar Horas no Projeto</h3>
            <Clock className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select
              value={activeProjectId}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <input
              type="date"
              required
              value={logDate}
              onChange={(e) => setLogDate(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <input
              type="time"
              required
              value={logStart}
              onChange={(e) => setLogStart(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
            />
            <input
              type="time"
              required
              value={logEnd}
              onChange={(e) => setLogEnd(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
            />
            <input
              type="number"
              min={0}
              placeholder="Intervalo (min)"
              value={logBreak}
              onChange={(e) => setLogBreak(Number(e.target.value))}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
            />
          </div>
          <input
            type="text"
            required
            placeholder="Descrição da atividade realizada"
            value={logActivity}
            onChange={(e) => setLogActivity(e.target.value)}
            className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm"
          />
          <input
            type="text"
            placeholder="Observações (opcional)"
            value={logNotes}
            onChange={(e) => setLogNotes(e.target.value)}
            className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm"
          />
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 flex flex-wrap justify-between gap-2 text-xs">
            <span>
              Total: <strong>{formatDuration(previewLog.workedMinutes)}</strong>
            </span>
            <span className="text-indigo-700">
              Expediente: <strong>{formatDuration(previewLog.inShiftMinutes)}</strong>
            </span>
            <span className="text-emerald-700">
              Adicional banco: <strong>{formatDuration(previewLog.additionalMinutes)}</strong>
            </span>
          </div>
          <button
            type="submit"
            disabled={!activeProjectId}
            className="flex items-center gap-2 px-4 py-2.5 bg-indigo-600 text-white text-sm font-medium rounded-xl"
          >
            <Plus className="w-4 h-4" /> Salvar Apontamento
          </button>
        </form>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
        <div className="p-5 border-b border-slate-100">
          <h3 className="text-base font-semibold text-slate-800">
            Histórico Cronológico de Atividades
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3">Data</th>
                <th className="px-5 py-3">Projeto</th>
                <th className="px-5 py-3">Horário</th>
                <th className="px-5 py-3">Classificação</th>
                <th className="px-5 py-3">Atividade</th>
                <th className="px-5 py-3 text-right">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLogs.map((log) => (
                <tr key={log.id}>
                  <td className="px-5 py-3 font-medium">
                    {log.workDate.split('-').reverse().join('/')}
                  </td>
                  <td className="px-5 py-3 font-medium text-indigo-700">
                    {projects.find((p) => p.id === log.projectId)?.name || 'Projeto'}
                  </td>
                  <td className="px-5 py-3 text-slate-600">
                    {log.startTime}–{log.endTime} ({formatDuration(log.workedMinutes)})
                  </td>
                  <td className="px-5 py-3">
                    {log.additionalMinutes > 0 && log.inShiftMinutes === 0 ? (
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-800">
                        Adicional ({formatDuration(log.additionalMinutes)})
                      </span>
                    ) : log.inShiftMinutes > 0 && log.additionalMinutes === 0 ? (
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-100 text-indigo-800">
                        Expediente ({formatDuration(log.inShiftMinutes)})
                      </span>
                    ) : (
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800">
                        Exp. {formatDuration(log.inShiftMinutes)} + Adic.{' '}
                        {formatDuration(log.additionalMinutes)}
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-3 text-slate-700">{log.activityDescription}</td>
                  <td className="px-5 py-3 text-right">
                    <button
                      onClick={() => setDeleteLogId(log.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600"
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
        isOpen={Boolean(deleteLogId)}
        title="Excluir Apontamento"
        message="Confirmar exclusão deste apontamento?"
        onCancel={() => setDeleteLogId(null)}
        onConfirm={() => {
          if (deleteLogId) deleteProjectLog(deleteLogId);
          setDeleteLogId(null);
        }}
      />
      <ConfirmModal
        isOpen={Boolean(deleteProjectId)}
        title="Excluir Projeto"
        message="Ao excluir o projeto, seus apontamentos também serão removidos."
        onCancel={() => setDeleteProjectId(null)}
        onConfirm={() => {
          if (deleteProjectId) deleteProject(deleteProjectId);
          setDeleteProjectId(null);
        }}
      />
    </div>
  );
};
