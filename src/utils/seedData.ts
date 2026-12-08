import { ManualAdjustment, Project, ProjectTimeLog, TimeEntry, WorkSettings } from '../types';

export const DEFAULT_SETTINGS: WorkSettings = {
  dailyMinutes: 480,
  weeklyMinutes: 2400,
  defaultStartTime: '08:00',
  defaultBreakMinutes: 60,
  workDays: [1, 2, 3, 4, 5],
  toleranceMinutes: 0,
};

export const INITIAL_ENTRIES: TimeEntry[] = [
  {
    id: 'seed-1',
    workDate: '2026-12-01',
    dayType: 'work',
    periods: [{ id: 'p1', start: '08:00', breakStart: '12:00', breakEnd: '13:00', end: '18:30' }],
    workedMinutes: 570,
    breakMinutes: 60,
    expectedMinutes: 480,
    balanceMinutes: 90,
    notes: 'Fechamento de sprint e deploy em produção',
    updatedAt: '2026-12-01T18:35:00Z',
  },
  {
    id: 'seed-2',
    workDate: '2026-12-02',
    dayType: 'work',
    periods: [{ id: 'p2', start: '08:00', breakStart: '12:00', breakEnd: '13:00', end: '17:00' }],
    workedMinutes: 480,
    breakMinutes: 60,
    expectedMinutes: 480,
    balanceMinutes: 0,
    notes: 'Jornada regular',
    updatedAt: '2026-12-02T17:05:00Z',
  },
  {
    id: 'seed-3',
    workDate: '2026-12-03',
    dayType: 'work',
    periods: [{ id: 'p3', start: '08:30', breakStart: '12:00', breakEnd: '13:00', end: '16:30' }],
    workedMinutes: 420,
    breakMinutes: 60,
    expectedMinutes: 480,
    balanceMinutes: -60,
    notes: 'Saída antecipada para consulta',
    updatedAt: '2026-12-03T16:32:00Z',
  },
  {
    id: 'seed-4',
    workDate: '2026-12-04',
    dayType: 'work',
    periods: [
      { id: 'p4a', start: '08:00', breakStart: '12:00', breakEnd: '13:00', end: '17:00' },
      { id: 'p4b', start: '21:00', breakStart: '', breakEnd: '', end: '01:00' },
    ],
    workedMinutes: 720,
    breakMinutes: 60,
    expectedMinutes: 480,
    balanceMinutes: 240,
    notes: 'Janela noturna de manutenção (virada de meia-noite)',
    updatedAt: '2026-12-05T01:05:00Z',
  },
];

export const INITIAL_ADJUSTMENTS: ManualAdjustment[] = [
  {
    id: 'adj-1',
    date: '2026-11-30',
    minutes: 180,
    justification: 'Saldo transportado de novembro/2026',
    createdAt: '2026-11-30T18:00:00Z',
  },
];

export const INITIAL_PROJECTS: Project[] = [
  {
    id: 'proj-1',
    name: 'Portal Interno Layer v2',
    description: 'Reestruturação do painel corporativo e integração Supabase',
    startDate: '2026-11-15',
    status: 'Em andamento',
  },
  {
    id: 'proj-2',
    name: 'Automação de Relatórios BI',
    description: 'Pipeline de indicadores operacionais da equipe',
    startDate: '2026-10-01',
    endDate: '2026-12-20',
    status: 'Em andamento',
  },
];

export const INITIAL_PROJECT_LOGS: ProjectTimeLog[] = [
  {
    id: 'plog-1',
    projectId: 'proj-1',
    workDate: '2026-12-02',
    startTime: '09:00',
    endTime: '12:00',
    breakMinutes: 0,
    workedMinutes: 180,
    inShiftMinutes: 180,
    additionalMinutes: 0,
    activityDescription: 'Desenvolvimento da arquitetura de componentes (dentro do expediente)',
    notes: 'Não duplica no banco de horas',
    createdAt: '2026-12-02T12:05:00Z',
  },
  {
    id: 'plog-2',
    projectId: 'proj-1',
    workDate: '2026-12-05',
    startTime: '09:00',
    endTime: '15:00',
    breakMinutes: 0,
    workedMinutes: 360,
    inShiftMinutes: 0,
    additionalMinutes: 360,
    activityDescription: 'Implantação em ambiente de homologação no sábado',
    notes: 'Contabilizado como hora adicional no banco',
    createdAt: '2026-12-05T15:10:00Z',
  },
];
