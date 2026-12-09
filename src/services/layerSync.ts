import { supabase } from '../lib/supabase';
import { DayType, ProjectStatus, WorkPeriod } from '../types';

export interface EmployeeProfile {
  id: string;
  name: string;
  role: string;
}

export interface SyncedSettings {
  dailyMinutes: number;
  weeklyMinutes: number;
  defaultStartTime: string;
  defaultBreakMinutes: number;
  workDays: number[];
  toleranceMinutes: number;
}

export interface SyncedEntry {
  id: string;
  workDate: string;
  dayType: DayType;
  periods: WorkPeriod[];
  workedMinutes: number;
  expectedMinutes: number;
  balanceMinutes: number;
  notes?: string;
}

export interface SyncedAdjustment {
  id: string;
  date: string;
  minutes: number;
  justification: string;
}

export interface SyncedProject {
  id: string;
  name: string;
  description?: string;
  startDate: string;
  endDate?: string;
  status: ProjectStatus;
}

export interface SyncedProjectLog {
  id: string;
  projectId: string;
  workDate: string;
  startTime: string;
  endTime: string;
  breakMinutes: number;
  workedMinutes: number;
  inShiftMinutes: number;
  additionalMinutes: number;
  activityDescription: string;
  notes?: string;
}

export interface FullProfileSnapshot {
  entries: SyncedEntry[];
  adjustments: SyncedAdjustment[];
  projects: SyncedProject[];
  projectLogs: SyncedProjectLog[];
  settings: SyncedSettings;
}

const EMPLOYEES_CACHE_KEY = 'layer_time_employees_v1';
const getProfileCacheKey = (id: string) => `layer_time_profile_data_${id}`;

const DEFAULT_SETTINGS: SyncedSettings = {
  dailyMinutes: 540,
  weeklyMinutes: 2700,
  defaultStartTime: '09:00',
  defaultBreakMinutes: 0,
  workDays: [1, 2, 3, 4, 5],
  toleranceMinutes: 0,
};

export async function syncFetchEmployees(): Promise<EmployeeProfile[]> {
  if (!supabase) {
    const raw = localStorage.getItem(EMPLOYEES_CACHE_KEY);
    return raw ? JSON.parse(raw) : [];
  }

  const { data, error } = await supabase
    .from('employees')
    .select('id, name, role')
    .order('created_at', { ascending: true });

  if (error) {
    console.error('Erro ao buscar perfis:', error);
    const raw = localStorage.getItem(EMPLOYEES_CACHE_KEY);
    return raw ? JSON.parse(raw) : [];
  }

  const list: EmployeeProfile[] = (data || []).map((row) => ({
    id: row.id,
    name: row.name,
    role: row.role || 'Integrante Layer',
  }));

  localStorage.setItem(EMPLOYEES_CACHE_KEY, JSON.stringify(list));
  return list;
}

export async function syncCreateEmployee(
  name: string,
  role: string
): Promise<EmployeeProfile> {
  const cleanName = name.trim();
  const cleanRole = role.trim() || 'Integrante Layer';

  if (!supabase) {
    const localEmp: EmployeeProfile = {
      id: crypto.randomUUID(),
      name: cleanName,
      role: cleanRole,
    };
    const current = await syncFetchEmployees();
    const updated = [...current, localEmp];
    localStorage.setItem(EMPLOYEES_CACHE_KEY, JSON.stringify(updated));
    return localEmp;
  }

  const { data, error } = await supabase
    .from('employees')
    .insert({ name: cleanName, role: cleanRole })
    .select('id, name, role')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Erro ao criar perfil no Supabase.');
  }

  await supabase.from('employee_settings').upsert({
    employee_id: data.id,
    daily_minutes: DEFAULT_SETTINGS.dailyMinutes,
    weekly_minutes: DEFAULT_SETTINGS.weeklyMinutes,
    default_start_time: DEFAULT_SETTINGS.defaultStartTime,
    default_break_minutes: DEFAULT_SETTINGS.defaultBreakMinutes,
    work_days: DEFAULT_SETTINGS.workDays,
    tolerance_minutes: DEFAULT_SETTINGS.toleranceMinutes,
  });

  const current = await syncFetchEmployees();
  if (!current.some((item) => item.id === data.id)) {
    localStorage.setItem(
      EMPLOYEES_CACHE_KEY,
      JSON.stringify([...current, data])
    );
  }

  return data;
}

export async function syncLoadProfileData(
  employeeId: string
): Promise<FullProfileSnapshot> {
  if (!supabase) {
    const raw = localStorage.getItem(getProfileCacheKey(employeeId));
    if (raw) {
      return JSON.parse(raw);
    }
    return {
      entries: [],
      adjustments: [],
      projects: [],
      projectLogs: [],
      settings: DEFAULT_SETTINGS,
    };
  }

  const [settingsRes, entriesRes, adjRes, projRes, logsRes] = await Promise.all([
    supabase
      .from('employee_settings')
      .select('*')
      .eq('employee_id', employeeId)
      .maybeSingle(),
    supabase
      .from('time_entries')
      .select('*')
      .eq('employee_id', employeeId)
      .order('work_date', { ascending: false }),
    supabase
      .from('time_adjustments')
      .select('*')
      .eq('employee_id', employeeId)
      .order('date', { ascending: false }),
    supabase
      .from('projects')
      .select('*')
      .eq('employee_id', employeeId)
      .order('created_at', { ascending: false }),
    supabase
      .from('project_logs')
      .select('*')
      .eq('employee_id', employeeId)
      .order('work_date', { ascending: false }),
  ]);

  const settings: SyncedSettings = settingsRes.data
    ? {
        dailyMinutes: settingsRes.data.daily_minutes ?? 540,
        weeklyMinutes: settingsRes.data.weekly_minutes ?? 2700,
        defaultStartTime: settingsRes.data.default_start_time ?? '09:00',
        defaultBreakMinutes: settingsRes.data.default_break_minutes ?? 0,
        workDays: settingsRes.data.work_days ?? [1, 2, 3, 4, 5],
        toleranceMinutes: settingsRes.data.tolerance_minutes ?? 0,
      }
    : DEFAULT_SETTINGS;

  const entries: SyncedEntry[] = (entriesRes.data || []).map((row) => ({
    id: row.id,
    workDate: row.work_date,
    dayType: row.day_type as DayType,
    periods: Array.isArray(row.periods) ? row.periods : [],
    workedMinutes: row.worked_minutes ?? 0,
    expectedMinutes: row.expected_minutes ?? 540,
    balanceMinutes: row.balance_minutes ?? 0,
    notes: row.notes || '',
  }));

  const adjustments: SyncedAdjustment[] = (adjRes.data || []).map((row) => ({
    id: row.id,
    date: row.date,
    minutes: row.minutes ?? 0,
    justification: row.justification,
  }));

  const projects: SyncedProject[] = (projRes.data || []).map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description || '',
    startDate: row.start_date,
    endDate: row.end_date || undefined,
    status: (row.status || 'Em andamento') as ProjectStatus,
  }));

  const projectLogs: SyncedProjectLog[] = (logsRes.data || []).map((row) => ({
    id: row.id,
    projectId: row.project_id,
    workDate: row.work_date,
    startTime: row.start_time,
    endTime: row.end_time,
    breakMinutes: row.break_minutes ?? 0,
    workedMinutes: row.worked_minutes ?? 0,
    inShiftMinutes: row.in_shift_minutes ?? 0,
    additionalMinutes: row.additional_minutes ?? 0,
    activityDescription: row.activity_description,
    notes: row.notes || '',
  }));

  const snapshot: FullProfileSnapshot = {
    entries,
    adjustments,
    projects,
    projectLogs,
    settings,
  };

  localStorage.setItem(getProfileCacheKey(employeeId), JSON.stringify(snapshot));
  return snapshot;
}

export async function syncSaveEntry(
  employeeId: string,
  entry: SyncedEntry
): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('time_entries').upsert({
    id: entry.id,
    employee_id: employeeId,
    work_date: entry.workDate,
    day_type: entry.dayType,
    periods: entry.periods,
    worked_minutes: entry.workedMinutes,
    expected_minutes: entry.expectedMinutes,
    balance_minutes: entry.balanceMinutes,
    notes: entry.notes || '',
  });
  if (error) console.error('Erro ao salvar expediente:', error);
}

export async function syncDeleteEntry(entryId: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('time_entries').delete().eq('id', entryId);
  if (error) console.error('Erro ao excluir expediente:', error);
}

export async function syncSaveAdjustment(
  employeeId: string,
  adj: SyncedAdjustment
): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('time_adjustments').upsert({
    id: adj.id,
    employee_id: employeeId,
    date: adj.date,
    minutes: adj.minutes,
    justification: adj.justification,
  });
  if (error) console.error('Erro ao salvar ajuste:', error);
}

export async function syncDeleteAdjustment(adjId: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from('time_adjustments')
    .delete()
    .eq('id', adjId);
  if (error) console.error('Erro ao excluir ajuste:', error);
}

export async function syncSaveProject(
  employeeId: string,
  project: SyncedProject
): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('projects').upsert({
    id: project.id,
    employee_id: employeeId,
    name: project.name,
    description: project.description || '',
    start_date: project.startDate,
    end_date: project.endDate || null,
    status: project.status,
  });
  if (error) console.error('Erro ao salvar projeto:', error);
}

export async function syncDeleteProject(projectId: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('projects').delete().eq('id', projectId);
  if (error) console.error('Erro ao excluir projeto:', error);
}

export async function syncSaveProjectLog(
  employeeId: string,
  log: SyncedProjectLog
): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('project_logs').upsert({
    id: log.id,
    employee_id: employeeId,
    project_id: log.projectId,
    work_date: log.workDate,
    start_time: log.startTime,
    end_time: log.endTime,
    break_minutes: log.breakMinutes,
    worked_minutes: log.workedMinutes,
    in_shift_minutes: log.inShiftMinutes,
    additional_minutes: log.additionalMinutes,
    activity_description: log.activityDescription,
    notes: log.notes || '',
  });
  if (error) console.error('Erro ao salvar apontamento de projeto:', error);
}

export async function syncDeleteProjectLog(logId: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('project_logs').delete().eq('id', logId);
  if (error) console.error('Erro ao excluir apontamento de projeto:', error);
}

export async function syncSaveSettings(
  employeeId: string,
  settings: SyncedSettings
): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('employee_settings').upsert({
    employee_id: employeeId,
    daily_minutes: settings.dailyMinutes,
    weekly_minutes: settings.weeklyMinutes,
    default_start_time: settings.defaultStartTime,
    default_break_minutes: settings.defaultBreakMinutes,
    work_days: settings.workDays,
    tolerance_minutes: settings.toleranceMinutes,
    updated_at: new Date().toISOString(),
  });
  if (error) console.error('Erro ao salvar configurações:', error);
}