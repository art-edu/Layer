import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  AuditLog,
  ManualAdjustment,
  Project,
  ProjectTimeLog,
  TimeEntry,
  WorkSettings,
} from '../types';
import {
  DEFAULT_SETTINGS,
  INITIAL_ADJUSTMENTS,
  INITIAL_ENTRIES,
  INITIAL_PROJECTS,
  INITIAL_PROJECT_LOGS,
} from '../utils/seedData';
import {
  calculateDailyBalance,
  calculatePeriodsSummary,
  getExpectedMinutesForDate,
} from '../utils/timeCalc';
import { classifyProjectLogMinutes } from '../utils/projectCalc';
import { isSupabaseConfigured } from '../lib/supabase';

interface TimeContextType {
  entries: TimeEntry[];
  adjustments: ManualAdjustment[];
  projects: Project[];
  projectLogs: ProjectTimeLog[];
  settings: WorkSettings;
  auditLogs: AuditLog[];
  userEmail: string | null;
  isCloudMode: boolean;
  saveEntry: (
    entry: Omit<
      TimeEntry,
      'workedMinutes' | 'breakMinutes' | 'expectedMinutes' | 'balanceMinutes' | 'updatedAt'
    >
  ) => Promise<void>;
  deleteEntry: (id: string) => Promise<void>;
  addManualAdjustment: (date: string, minutes: number, justification: string) => Promise<void>;
  deleteAdjustment: (id: string) => Promise<void>;
  saveProject: (project: Project) => void;
  deleteProject: (id: string) => void;
  addProjectLog: (
    log: Omit<
      ProjectTimeLog,
      'id' | 'createdAt' | 'workedMinutes' | 'inShiftMinutes' | 'additionalMinutes'
    >
  ) => void;
  deleteProjectLog: (id: string) => void;
  updateSettings: (newSettings: WorkSettings) => Promise<void>;
  importBackup: (jsonContent: string) => boolean;
}

const TimeContext = createContext<TimeContextType | undefined>(undefined);

const KEYS = {
  ENTRIES: 'layer_time_entries_v2',
  ADJUSTMENTS: 'layer_time_adjustments_v2',
  PROJECTS: 'layer_time_projects_v2',
  PROJECT_LOGS: 'layer_time_project_logs_v2',
  SETTINGS: 'layer_time_settings_v2',
  LOGS: 'layer_time_logs_v2',
};

export const TimeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [entries, setEntries] = useState<TimeEntry[]>(() => {
    const s = localStorage.getItem(KEYS.ENTRIES);
    return s ? JSON.parse(s) : INITIAL_ENTRIES;
  });
  const [adjustments, setAdjustments] = useState<ManualAdjustment[]>(() => {
    const s = localStorage.getItem(KEYS.ADJUSTMENTS);
    return s ? JSON.parse(s) : INITIAL_ADJUSTMENTS;
  });
  const [projects, setProjects] = useState<Project[]>(() => {
    const s = localStorage.getItem(KEYS.PROJECTS);
    return s ? JSON.parse(s) : INITIAL_PROJECTS;
  });
  const [projectLogs, setProjectLogs] = useState<ProjectTimeLog[]>(() => {
    const s = localStorage.getItem(KEYS.PROJECT_LOGS);
    return s ? JSON.parse(s) : INITIAL_PROJECT_LOGS;
  });
  const [settings, setSettings] = useState<WorkSettings>(() => {
    const s = localStorage.getItem(KEYS.SETTINGS);
    return s ? JSON.parse(s) : DEFAULT_SETTINGS;
  });
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(() => {
    const s = localStorage.getItem(KEYS.LOGS);
    return s ? JSON.parse(s) : [];
  });

  useEffect(() => localStorage.setItem(KEYS.ENTRIES, JSON.stringify(entries)), [entries]);
  useEffect(() => localStorage.setItem(KEYS.ADJUSTMENTS, JSON.stringify(adjustments)), [adjustments]);
  useEffect(() => localStorage.setItem(KEYS.PROJECTS, JSON.stringify(projects)), [projects]);
  useEffect(() => localStorage.setItem(KEYS.PROJECT_LOGS, JSON.stringify(projectLogs)), [projectLogs]);
  useEffect(() => localStorage.setItem(KEYS.SETTINGS, JSON.stringify(settings)), [settings]);
  useEffect(() => localStorage.setItem(KEYS.LOGS, JSON.stringify(auditLogs)), [auditLogs]);

  const appendLog = (action: AuditLog['action'], details: string, targetDate?: string) => {
    setAuditLogs((prev) => [
      { id: crypto.randomUUID(), timestamp: new Date().toISOString(), action, targetDate, details },
      ...prev,
    ]);
  };

  const recalculateProjectLogs = (nextEntries: TimeEntry[], nextSettings: WorkSettings) => {
    setProjectLogs((prev) =>
      prev.map((pl) => {
        const dayEntry = nextEntries.find((e) => e.workDate === pl.workDate);
        const calc = classifyProjectLogMinutes({
          workDate: pl.workDate,
          startTime: pl.startTime,
          endTime: pl.endTime,
          breakMinutes: pl.breakMinutes,
          dayEntry,
          settings: nextSettings,
        });
        return { ...pl, ...calc };
      })
    );
  };

  const saveEntry: TimeContextType['saveEntry'] = async (raw) => {
    const { workedMinutes, breakMinutes } =
      raw.dayType === 'work'
        ? calculatePeriodsSummary(raw.periods)
        : { workedMinutes: 0, breakMinutes: 0 };

    const expectedMinutes = getExpectedMinutesForDate(raw.workDate, raw.dayType, settings);
    const balanceMinutes = calculateDailyBalance(
      workedMinutes,
      expectedMinutes,
      settings.toleranceMinutes
    );

    const existing = entries.find((e) => e.id === raw.id);
    const completed: TimeEntry = {
      ...raw,
      workedMinutes,
      breakMinutes,
      expectedMinutes,
      balanceMinutes,
      updatedAt: new Date().toISOString(),
    };

    const nextEntries = existing
      ? entries.map((e) => (e.id === raw.id ? completed : e))
      : [completed, ...entries];

    setEntries(nextEntries);
    recalculateProjectLogs(nextEntries, settings);
    appendLog(existing ? 'EDITADO' : 'CRIADO', `Jornada salva em ${raw.workDate}`, raw.workDate);
  };

  const deleteEntry = async (id: string) => {
    const target = entries.find((e) => e.id === id);
    const nextEntries = entries.filter((e) => e.id !== id);
    setEntries(nextEntries);
    recalculateProjectLogs(nextEntries, settings);
    if (target) appendLog('EXCLUIDO', `Jornada removida (${target.workDate})`, target.workDate);
  };

  const addManualAdjustment = async (date: string, minutes: number, justification: string) => {
    setAdjustments((prev) => [
      { id: crypto.randomUUID(), date, minutes, justification, createdAt: new Date().toISOString() },
      ...prev,
    ]);
    appendLog('AJUSTE_MANUAL', `Ajuste manual (${minutes} min): ${justification}`, date);
  };

  const deleteAdjustment = async (id: string) => {
    setAdjustments((prev) => prev.filter((a) => a.id !== id));
  };

  const saveProject = (project: Project) => {
    setProjects((prev) => {
      const exists = prev.some((p) => p.id === project.id);
      return exists ? prev.map((p) => (p.id === project.id ? project : p)) : [project, ...prev];
    });
    appendLog('PROJETO', `Projeto salvo: ${project.name}`);
  };

  const deleteProject = (id: string) => {
    setProjects((prev) => prev.filter((p) => p.id !== id));
    setProjectLogs((prev) => prev.filter((l) => l.projectId !== id));
  };

  const addProjectLog: TimeContextType['addProjectLog'] = (raw) => {
    const dayEntry = entries.find((e) => e.workDate === raw.workDate);
    const calc = classifyProjectLogMinutes({
      workDate: raw.workDate,
      startTime: raw.startTime,
      endTime: raw.endTime,
      breakMinutes: raw.breakMinutes,
      dayEntry,
      settings,
    });
    const newLog: ProjectTimeLog = {
      ...raw,
      id: crypto.randomUUID(),
      ...calc,
      createdAt: new Date().toISOString(),
    };
    setProjectLogs((prev) => [newLog, ...prev]);
    appendLog('PROJETO', `Apontamento em projeto (${raw.activityDescription})`, raw.workDate);
  };

  const deleteProjectLog = (id: string) => {
    setProjectLogs((prev) => prev.filter((l) => l.id !== id));
  };

  const updateSettings = async (newSettings: WorkSettings) => {
    setSettings(newSettings);
    const nextEntries = entries.map((entry) => {
      const expectedMinutes = getExpectedMinutesForDate(entry.workDate, entry.dayType, newSettings);
      const balanceMinutes = calculateDailyBalance(
        entry.workedMinutes,
        expectedMinutes,
        newSettings.toleranceMinutes
      );
      return { ...entry, expectedMinutes, balanceMinutes };
    });
    setEntries(nextEntries);
    recalculateProjectLogs(nextEntries, newSettings);
    appendLog('CONFIGURACAO', 'Parâmetros de jornada atualizados');
  };

  const importBackup = (jsonContent: string): boolean => {
    try {
      const parsed = JSON.parse(jsonContent);
      if (Array.isArray(parsed.entries)) setEntries(parsed.entries);
      if (Array.isArray(parsed.adjustments)) setAdjustments(parsed.adjustments);
      if (Array.isArray(parsed.projects)) setProjects(parsed.projects);
      if (Array.isArray(parsed.projectLogs)) setProjectLogs(parsed.projectLogs);
      if (parsed.settings) setSettings(parsed.settings);
      return true;
    } catch {
      return false;
    }
  };

  return (
    <TimeContext.Provider
      value={{
        entries,
        adjustments,
        projects,
        projectLogs,
        settings,
        auditLogs,
        userEmail: 'colaborador@layer.com.br',
        isCloudMode: isSupabaseConfigured,
        saveEntry,
        deleteEntry,
        addManualAdjustment,
        deleteAdjustment,
        saveProject,
        deleteProject,
        addProjectLog,
        deleteProjectLog,
        updateSettings,
        importBackup,
      }}
    >
      {children}
    </TimeContext.Provider>
  );
};

export const useTime = () => {
  const ctx = useContext(TimeContext);
  if (!ctx) throw new Error('useTime deve ser usado dentro de TimeProvider');
  return ctx;
};
