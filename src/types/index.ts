export type DayType = 'work' | 'day_off' | 'holiday' | 'vacation';

export interface WorkPeriod {
  id: string;
  start: string;
  breakStart: string;
  breakEnd: string;
  end: string;
}

export interface TimeEntry {
  id: string;
  workDate: string;
  dayType: DayType;
  periods: WorkPeriod[];
  workedMinutes: number;
  breakMinutes: number;
  expectedMinutes: number;
  balanceMinutes: number;
  notes: string;
  updatedAt: string;
}

export interface ManualAdjustment {
  id: string;
  date: string;
  minutes: number;
  justification: string;
  createdAt: string;
}

export interface WorkSettings {
  dailyMinutes: number;
  weeklyMinutes: number;
  defaultStartTime: string;
  defaultBreakMinutes: number;
  workDays: number[];
  toleranceMinutes: number;
}

export interface AuditLog {
  id: string;
  timestamp: string;
  action: 'CRIADO' | 'EDITADO' | 'EXCLUIDO' | 'AJUSTE_MANUAL' | 'PROJETO' | 'CONFIGURACAO';
  targetDate?: string;
  details: string;
}

export type ProjectStatus = 'Em andamento' | 'Pausado' | 'Concluído';

export interface Project {
  id: string;
  name: string;
  description: string;
  startDate: string;
  endDate?: string;
  status: ProjectStatus;
}

export interface ProjectTimeLog {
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
  notes: string;
  createdAt: string;
}
