import React, { useEffect, useMemo, useState } from 'react';
import { TimeProvider, useTime } from './context/TimeContext';
import { ErrorBoundary } from './components/ErrorBoundary';

import {
  calculateDailyBalance,
  calculatePeriodsSummary,
  formatDuration,
  formatSignedMinutes,
  getExpectedMinutesForDate,
} from './utils/timeCalc';

import { classifyProjectLogMinutes } from './utils/projectCalc';
import { exportEntriesToCSV } from './utils/exportUtils';
import { DayType, ProjectStatus, WorkPeriod } from './types';
import { isSupabaseConfigured } from './lib/supabase';
import {
  EmployeeProfile,
  syncCreateEmployee,
  syncDeleteAdjustment,
  syncDeleteEntry,
  syncDeleteProject,
  syncDeleteProjectLog,
  syncFetchEmployees,
  syncLoadProfileData,
  syncSaveAdjustment,
  syncSaveEntry,
  syncSaveProject,
  syncSaveProjectLog,
  syncSaveSettings,
} from './services/layerSync';

type Tab =
  | 'dashboard'
  | 'register'
  | 'timebank'
  | 'projects'
  | 'reports'
  | 'settings';

interface ProfileMetrics {
  balanceMinutes: number;
  earnedMinutes: number;
  usedMinutes: number;
  entriesCount: number;
  dailyMinutes: number;
}

const DAYS_LABEL = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const LAYER_DEFAULT_DAILY_MINUTES = 540; // Meta de 9h trabalhadas
const EMPLOYEES_STORAGE_KEY = 'layer_time_employees_v1';
const ACTIVE_EMPLOYEE_STORAGE_KEY = 'layer_time_active_employee_v1';

function getEmployeeSnapshotKey(employeeId: string) {
  return `layer_time_profile_data_${employeeId}`;
}

function getLocalDate() {
  const date = new Date();

  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}

function getMinutes(time: string) {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

function formatDate(date: string) {
  if (!date) return '-';
  return date.split('-').reverse().join('/');
}

function formatShortDate(date: string) {
  if (!date) return '-';
  const parts = date.split('-');
  if (parts.length !== 3) return date;
  return `${parts[2]}/${parts[1]}`;
}

function formatEntrySchedule(entry: any): {
  dayName: string;
  entryTime: string;
  exitTime: string;
} {
  const dayIndex = entry.workDate
    ? new Date(`${entry.workDate}T12:00:00`).getDay()
    : -1;
  const dayName = dayIndex >= 0 ? DAYS_LABEL[dayIndex] : '-';

  const validPeriods = Array.isArray(entry.periods)
    ? entry.periods.filter((p: any) => p?.start || p?.end)
    : [];

  if (validPeriods.length === 0) {
    return {
      dayName,
      entryTime: '-',
      exitTime: '-',
    };
  }

  const firstStart = validPeriods[0]?.start || '-';
  const lastEnd = validPeriods[validPeriods.length - 1]?.end || '-';

  const entryTime =
    validPeriods.length > 1
      ? `${firstStart} (+${validPeriods.length - 1})`
      : firstStart;

  return {
    dayName,
    entryTime,
    exitTime: lastEnd,
  };
}

function computeProfileMetrics(
  rawEntries: any[],
  rawAdjustments: any[],
  rawProjectLogs: any[],
  dailyMinutes: number
): ProfileMetrics {
  const entriesEarned = rawEntries
    .filter((item) => (item.balanceMinutes || 0) > 0)
    .reduce((acc, item) => acc + (item.balanceMinutes || 0), 0);

  const projectEarned = rawProjectLogs.reduce(
    (acc, item) => acc + (item.additionalMinutes || 0),
    0
  );

  const positiveAdjustments = rawAdjustments
    .filter((item) => (item.minutes || 0) > 0)
    .reduce((acc, item) => acc + (item.minutes || 0), 0);

  const negativeEntries = rawEntries
    .filter((item) => (item.balanceMinutes || 0) < 0)
    .reduce((acc, item) => acc + Math.abs(item.balanceMinutes || 0), 0);

  const negativeAdjustments = rawAdjustments
    .filter((item) => (item.minutes || 0) < 0)
    .reduce((acc, item) => acc + Math.abs(item.minutes || 0), 0);

  const balanceMinutes =
    rawEntries.reduce((acc, item) => acc + (item.balanceMinutes || 0), 0) +
    rawAdjustments.reduce((acc, item) => acc + (item.minutes || 0), 0) +
    projectEarned;

  return {
    balanceMinutes,
    earnedMinutes: entriesEarned + projectEarned + positiveAdjustments,
    usedMinutes: negativeEntries + negativeAdjustments,
    entriesCount: rawEntries.length,
    dailyMinutes:
      dailyMinutes && dailyMinutes !== 480
        ? dailyMinutes
        : LAYER_DEFAULT_DAILY_MINUTES,
  };
}

function loadInitialEmployees(): EmployeeProfile[] {
  try {
    const raw = localStorage.getItem(EMPLOYEES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch (error) {
    console.error(error);
  }

  return [];
}

function ReportsCharts({
  entries,
  adjustments,
  dailyGoalMinutes,
}: {
  entries: any[];
  adjustments: any[];
  dailyGoalMinutes: number;
}) {
  const orderedEntries = useMemo(
    () => [...entries].sort((a, b) => a.workDate.localeCompare(b.workDate)),
    [entries]
  );

  const timelineEvents = useMemo(() => {
    const entryEvents = orderedEntries.map((item) => ({
      id: `entry-${item.id}`,
      date: item.workDate,
      delta: item.balanceMinutes || 0,
    }));

    const adjEvents = adjustments.map((item) => ({
      id: `adj-${item.id}`,
      date: item.date,
      delta: item.minutes || 0,
    }));

    return [...entryEvents, ...adjEvents].sort((a, b) =>
      a.date.localeCompare(b.date)
    );
  }, [orderedEntries, adjustments]);

  if (orderedEntries.length === 0 && timelineEvents.length === 0) {
    return (
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h3>Gráficos do período</h3>
            <p>Nenhum registro no intervalo selecionado para gerar gráficos.</p>
          </div>
        </div>
      </section>
    );
  }

  const barWidth = 34;
  const barGap = 18;
  const chartHeight = 185;
  const topPad = 20;
  const bottomPad = 32;
  const leftPad = 46;
  const rightPad = 16;
  const usableHeight = chartHeight - topPad - bottomPad;

  const maxMinutes = Math.max(
    dailyGoalMinutes || 540,
    ...orderedEntries.map((e) => e.workedMinutes || 0),
    60
  );

  const svgBarWidth = Math.max(
    340,
    leftPad + rightPad + Math.max(1, orderedEntries.length) * (barWidth + barGap)
  );

  const goalY =
    topPad +
    usableHeight -
    (Math.min(dailyGoalMinutes, maxMinutes) / maxMinutes) * usableHeight;

  let runningBalance = 0;
  const cumulativePoints = timelineEvents.map((ev) => {
    runningBalance += ev.delta;
    return {
      id: ev.id,
      date: ev.date,
      balance: runningBalance,
    };
  });

  const minBal = Math.min(0, ...cumulativePoints.map((p) => p.balance));
  const maxBal = Math.max(0, ...cumulativePoints.map((p) => p.balance));
  const spanBal = Math.max(60, maxBal - minBal);

  const lineWidth = Math.max(
    340,
    leftPad + rightPad + Math.max(1, cumulativePoints.length - 1) * 56
  );

  const getLineY = (val: number) =>
    topPad + usableHeight - ((val - minBal) / spanBal) * usableHeight;

  const zeroY = getLineY(0);

  const lineCoords = cumulativePoints.map((pt, idx) => {
    const x =
      cumulativePoints.length === 1
        ? leftPad + (lineWidth - leftPad - rightPad) / 2
        : leftPad +
          (idx / (cumulativePoints.length - 1)) *
            (lineWidth - leftPad - rightPad);
    const y = getLineY(pt.balance);
    return { ...pt, x, y };
  });

  const polylinePoints = lineCoords.map((p) => `${p.x},${p.y}`).join(' ');

  return (
    <section className="panel">
      <div className="panel-heading">
        <div>
          <h3>Gráficos visuais do período</h3>
          <p>
            Comparativo diário contra a meta de {formatDuration(dailyGoalMinutes)} e evolução do saldo.
          </p>
        </div>
      </div>

      <div className="form-grid">
        <div className="panel" style={{ margin: 0 }}>
          <div className="panel-heading">
            <div>
              <h3>Horas por dia vs. meta</h3>
              <p>Linha tracejada indica a meta diária ({formatDuration(dailyGoalMinutes)}).</p>
            </div>
          </div>

          <div style={{ overflowX: 'auto', width: '100%' }}>
            <svg
              width={svgBarWidth}
              height={chartHeight}
              role="img"
              aria-label="Gráfico de horas trabalhadas por dia"
              style={{ display: 'block', maxWidth: '100%' }}
            >
              <line
                x1={leftPad - 6}
                y1={goalY}
                x2={svgBarWidth - rightPad}
                y2={goalY}
                stroke="#004d7c"
                strokeWidth="1.5"
                strokeDasharray="4 4"
              />
              <text x={4} y={goalY + 4} fontSize="11" fill="#004d7c">
                Meta
              </text>

              {orderedEntries.map((entry, index) => {
                const worked = entry.workedMinutes || 0;
                const h = Math.max(2, (worked / maxMinutes) * usableHeight);
                const x = leftPad + index * (barWidth + barGap);
                const y = topPad + usableHeight - h;
                const hitGoal = worked >= dailyGoalMinutes;

                return (
                  <g key={entry.id}>
                    <rect
                      x={x}
                      y={y}
                      width={barWidth}
                      height={h}
                      rx={6}
                      fill={hitGoal ? '#16a34a' : '#004d7c'}
                    />
                    <text
                      x={x + barWidth / 2}
                      y={chartHeight - 10}
                      textAnchor="middle"
                      fontSize="11"
                      fill="#5f6368"
                    >
                      {formatShortDate(entry.workDate)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        <div className="panel" style={{ margin: 0 }}>
          <div className="panel-heading">
            <div>
              <h3>Evolução do saldo no período</h3>
              <p>
                Saldo acumulado no intervalo:{' '}
                <strong
                  className={
                    (cumulativePoints[cumulativePoints.length - 1]?.balance ?? 0) >= 0
                      ? 'positive'
                      : 'negative'
                  }
                >
                  {formatSignedMinutes(
                    cumulativePoints[cumulativePoints.length - 1]?.balance ?? 0
                  )}
                </strong>
              </p>
            </div>
          </div>

          <div style={{ overflowX: 'auto', width: '100%' }}>
            <svg
              width={lineWidth}
              height={chartHeight}
              role="img"
              aria-label="Gráfico de evolução do banco de horas"
              style={{ display: 'block', maxWidth: '100%' }}
            >
              <line
                x1={leftPad - 6}
                y1={zeroY}
                x2={lineWidth - rightPad}
                y2={zeroY}
                stroke="#9aa0a6"
                strokeWidth="1"
                strokeDasharray="3 3"
              />
              <text x={6} y={zeroY + 4} fontSize="11" fill="#5f6368">
                00:00
              </text>

              {lineCoords.length > 1 && (
                <polyline
                  fill="none"
                  stroke="#004d7c"
                  strokeWidth="2.5"
                  points={polylinePoints}
                />
              )}

              {lineCoords.map((pt) => {
                const isPos = pt.balance >= 0;
                return (
                  <g key={pt.id}>
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={5}
                      fill={isPos ? '#16a34a' : '#dc2626'}
                    />
                    <text
                      x={pt.x}
                      y={chartHeight - 10}
                      textAnchor="middle"
                      fontSize="11"
                      fill="#5f6368"
                    >
                      {formatShortDate(pt.date)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      </div>
    </section>
  );
}

function LayerTimeWorkspace() {
  const {
    entries,
    adjustments,
    projects,
    projectLogs,
    settings,
    auditLogs,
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
  } = useTime();

  const [employees, setEmployees] = useState<EmployeeProfile[]>(loadInitialEmployees);
  const [isLoadingProfiles, setIsLoadingProfiles] = useState<boolean>(true);
  const [isLoadingProfileData, setIsLoadingProfileData] = useState<boolean>(false);
  const [activeEmployeeId, setActiveEmployeeId] = useState<string>(() => {
    return localStorage.getItem(ACTIVE_EMPLOYEE_STORAGE_KEY) || '';
  });

  const [isProfileEntered, setIsProfileEntered] = useState<boolean>(false);

  const activeEmployee = useMemo(
    () => employees.find((item) => item.id === activeEmployeeId) || employees[0],
    [employees, activeEmployeeId]
  );

  // Busca perfis sincronizados do Supabase ao iniciar
  useEffect(() => {
    let mounted = true;
    async function loadProfiles() {
      setIsLoadingProfiles(true);
      try {
        const list = await syncFetchEmployees();
        if (!mounted) return;
        setEmployees(list);
        if (list.length > 0 && !list.some((item) => item.id === activeEmployeeId)) {
          setActiveEmployeeId(list[0].id);
        }
      } catch (err) {
        console.error(err);
      } finally {
        if (mounted) setIsLoadingProfiles(false);
      }
    }
    loadProfiles();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (employees.length > 0) {
      localStorage.setItem(EMPLOYEES_STORAGE_KEY, JSON.stringify(employees));
    }
  }, [employees]);

  useEffect(() => {
    if (activeEmployee?.id) {
      localStorage.setItem(ACTIVE_EMPLOYEE_STORAGE_KEY, activeEmployee.id);
    }
  }, [activeEmployee]);

  // Mantém cache local atualizado enquanto o usuário navega no perfil
  useEffect(() => {
    if (!activeEmployee?.id || !isProfileEntered) return;
    const snapshot = JSON.stringify({
      entries,
      adjustments,
      projects,
      projectLogs,
      settings,
    });
    localStorage.setItem(getEmployeeSnapshotKey(activeEmployee.id), snapshot);
  }, [activeEmployee, isProfileEntered, entries, adjustments, projects, projectLogs, settings]);

  async function handleEnterProfile(targetId: string, destinationTab: Tab = 'dashboard') {
    if (!targetId) return;

    if (isProfileEntered && activeEmployee?.id && targetId !== activeEmployeeId) {
      const currentSnapshot = JSON.stringify({
        entries,
        adjustments,
        projects,
        projectLogs,
        settings,
      });
      localStorage.setItem(getEmployeeSnapshotKey(activeEmployee.id), currentSnapshot);
    }

    setIsLoadingProfileData(true);
    try {
      const remoteSnapshot = await syncLoadProfileData(targetId);
      importBackup(JSON.stringify(remoteSnapshot));
    } catch (error) {
      console.error(error);
      const stored = localStorage.getItem(getEmployeeSnapshotKey(targetId));
      if (stored) {
        importBackup(stored);
      }
    } finally {
      setIsLoadingProfileData(false);
    }

    setActiveEmployeeId(targetId);
    setIsProfileEntered(true);
    setTab(destinationTab);
    const nextPerson = employees.find((item) => item.id === targetId);
    setLastActionMsg(`Perfil ativo: ${nextPerson?.name || 'Integrante'}`);
  }

  function handleSwitchProfileScreen() {
    if (activeEmployee?.id) {
      const currentSnapshot = JSON.stringify({
        entries,
        adjustments,
        projects,
        projectLogs,
        settings,
      });
      localStorage.setItem(getEmployeeSnapshotKey(activeEmployee.id), currentSnapshot);
    }
    setIsProfileEntered(false);
  }

  const effectiveSettings = useMemo(
    () => ({
      ...settings,
      dailyMinutes:
        settings.dailyMinutes && settings.dailyMinutes !== 480
          ? settings.dailyMinutes
          : LAYER_DEFAULT_DAILY_MINUTES,
      weeklyMinutes:
        settings.weeklyMinutes && settings.weeklyMinutes !== 2400
          ? settings.weeklyMinutes
          : LAYER_DEFAULT_DAILY_MINUTES * (settings.workDays.length || 5),
    }),
    [settings]
  );

  const activeProfileMetrics = useMemo(
    () =>
      computeProfileMetrics(
        entries,
        adjustments,
        projectLogs,
        effectiveSettings.dailyMinutes
      ),
    [entries, adjustments, projectLogs, effectiveSettings.dailyMinutes]
  );

  function getEmployeeMetrics(personId: string): ProfileMetrics {
    if (personId === activeEmployee?.id && isProfileEntered) {
      return activeProfileMetrics;
    }

    const rawSnapshot = localStorage.getItem(getEmployeeSnapshotKey(personId));
    if (!rawSnapshot) {
      return computeProfileMetrics([], [], [], LAYER_DEFAULT_DAILY_MINUTES);
    }

    try {
      const parsed = JSON.parse(rawSnapshot);
      return computeProfileMetrics(
        parsed.entries || [],
        parsed.adjustments || [],
        parsed.projectLogs || [],
        parsed.settings?.dailyMinutes || LAYER_DEFAULT_DAILY_MINUTES
      );
    } catch (error) {
      console.error(error);
      return computeProfileMetrics([], [], [], LAYER_DEFAULT_DAILY_MINUTES);
    }
  }

  const [tab, setTab] = useState<Tab>('dashboard');
  const [lastActionMsg, setLastActionMsg] = useState('Meta diária de 9h ativa');

  const today = getLocalDate();

  const [selectedMonth, setSelectedMonth] = useState(today.slice(0, 7));

  // ---------------------------------
  // CADASTRO DE PERFIS (SUPABASE + LOCAL)
  // ---------------------------------

  const [empName, setEmpName] = useState('');
  const [empRole, setEmpRole] = useState('');
  const [isCreatingProfile, setIsCreatingProfile] = useState(false);

  async function handleCreateEmployee(event: React.FormEvent) {
    event.preventDefault();
    if (!empName.trim() || isCreatingProfile) return;

    setIsCreatingProfile(true);
    try {
      const newEmployee = await syncCreateEmployee(empName, empRole);

      const initialData = JSON.stringify({
        entries: [],
        adjustments: [],
        projects: [],
        projectLogs: [],
        settings: {
          ...effectiveSettings,
          dailyMinutes: LAYER_DEFAULT_DAILY_MINUTES,
          weeklyMinutes:
            LAYER_DEFAULT_DAILY_MINUTES * (effectiveSettings.workDays.length || 5),
          defaultBreakMinutes: 0,
        },
      });
      localStorage.setItem(getEmployeeSnapshotKey(newEmployee.id), initialData);

      setEmployees((prev) => [...prev, newEmployee]);
      setEmpName('');
      setEmpRole('');
      await handleEnterProfile(newEmployee.id, 'dashboard');
      setLastActionMsg(`Perfil de ${newEmployee.name} criado e sincronizado`);
    } catch (error) {
      console.error(error);
      alert('Não foi possível criar o perfil. Verifique sua conexão.');
    } finally {
      setIsCreatingProfile(false);
    }
  }

  // ---------------------------------
  // RESUMO GERAL, DIA MAIS TRABALHADO E DIAS EM PROJETOS
  // ---------------------------------

  const summary = useMemo(() => {
    const monthEntries = entries.filter((item) =>
      item.workDate.startsWith(selectedMonth)
    );

    const monthProjectLogs = projectLogs.filter((item) =>
      item.workDate.startsWith(selectedMonth)
    );

    const worked =
      monthEntries.reduce((acc, item) => acc + item.workedMinutes, 0) +
      monthProjectLogs.reduce((acc, item) => acc + item.additionalMinutes, 0);

    const expected = monthEntries.reduce(
      (acc, item) => acc + item.expectedMinutes,
      0
    );

    const totalBalance =
      entries.reduce((acc, item) => acc + item.balanceMinutes, 0) +
      adjustments.reduce((acc, item) => acc + item.minutes, 0) +
      projectLogs.reduce((acc, item) => acc + item.additionalMinutes, 0);

    const extra =
      monthEntries
        .filter((item) => item.balanceMinutes > 0)
        .reduce((acc, item) => acc + item.balanceMinutes, 0) +
      monthProjectLogs.reduce((acc, item) => acc + item.additionalMinutes, 0);

    const negative = monthEntries
      .filter((item) => item.balanceMinutes < 0)
      .reduce((acc, item) => acc + Math.abs(item.balanceMinutes), 0);

    const projectTotal = monthProjectLogs.reduce(
      (acc, item) => acc + item.workedMinutes,
      0
    );

    const sourceForPeak = monthEntries.length > 0 ? monthEntries : entries;

    const peakDayEntry =
      [...sourceForPeak]
        .filter((item) => (item.workedMinutes || 0) > 0)
        .sort((a, b) => (b.workedMinutes || 0) - (a.workedMinutes || 0))[0] ||
      null;

    const monthProjectDays = [...monthProjectLogs].sort((a, b) =>
      b.workDate.localeCompare(a.workDate)
    );

    return {
      worked,
      expected,
      totalBalance,
      extra,
      negative,
      projectTotal,
      peakDayEntry,
      monthProjectDays,
    };
  }, [entries, adjustments, projectLogs, selectedMonth]);

  // ---------------------------------
  // FORMULÁRIO DE EXPEDIENTE + PROJETO
  // ---------------------------------

  const [workDate, setWorkDate] = useState(today);

  const [dayType, setDayType] = useState<DayType>(
    effectiveSettings.workDays.includes(new Date().getDay()) ? 'work' : 'day_off'
  );

  const [period, setPeriod] = useState<WorkPeriod>({
    id: '1',
    start: '',
    breakStart: '',
    breakEnd: '',
    end: '',
  });

  const hasValidTimeRange =
    Boolean(period.start) &&
    Boolean(period.end) &&
    getMinutes(period.end) > getMinutes(period.start);

  const cleanPeriod: WorkPeriod = useMemo(
    () => ({
      ...period,
      breakStart: '',
      breakEnd: '',
    }),
    [period]
  );

  const [notes, setNotes] = useState('');

  const [selectedProjId, setSelectedProjId] = useState(
    projects[0]?.id || ''
  );

  const [activity, setActivity] = useState('');
  const [projectNotes, setProjectNotes] = useState('');

  const activeProjId = selectedProjId;

  const liveEntryPreview = useMemo(() => {
    const calc =
      dayType === 'work' && hasValidTimeRange
        ? calculatePeriodsSummary([cleanPeriod])
        : { workedMinutes: 0, breakMinutes: 0 };

    const expected = getExpectedMinutesForDate(
      workDate,
      dayType,
      effectiveSettings
    );

    const balance = calculateDailyBalance(
      calc.workedMinutes,
      expected,
      effectiveSettings.toleranceMinutes
    );

    return {
      workedMinutes: calc.workedMinutes,
      expected,
      balance,
    };
  }, [cleanPeriod, dayType, workDate, effectiveSettings, hasValidTimeRange]);

  const liveProjectPreview = useMemo(() => {
    if (!hasValidTimeRange) {
      return { workedMinutes: 0, inShiftMinutes: 0, additionalMinutes: 0 };
    }

    const dayEntry = entries.find((item) => item.workDate === workDate);

    return classifyProjectLogMinutes({
      workDate,
      startTime: cleanPeriod.start,
      endTime: cleanPeriod.end,
      breakMinutes: 0,
      dayEntry,
      settings: effectiveSettings,
    });
  }, [workDate, cleanPeriod, entries, effectiveSettings, hasValidTimeRange]);

  async function handleSaveDailyWork(event: React.FormEvent) {
    event.preventDefault();

    if (dayType === 'work' && (!period.start || !period.end)) {
      alert('Informe o horário de chegada e o horário de saída.');
      return;
    }

    if (
      dayType === 'work' &&
      getMinutes(cleanPeriod.end) <= getMinutes(cleanPeriod.start)
    ) {
      alert('O horário de saída precisa ser posterior ao horário de chegada.');
      return;
    }

    if (activeProjId && !activity.trim()) {
      alert('Descreva a atividade realizada no projeto.');
      return;
    }

    const entryId = crypto.randomUUID();
    const periodsList = dayType === 'work' ? [cleanPeriod] : [];

    try {
      await saveEntry({
        id: entryId,
        workDate,
        dayType,
        periods: periodsList,
        notes,
      });

      if (activeEmployee?.id) {
        await syncSaveEntry(activeEmployee.id, {
          id: entryId,
          workDate,
          dayType,
          periods: periodsList,
          workedMinutes: liveEntryPreview.workedMinutes,
          expectedMinutes: liveEntryPreview.expected,
          balanceMinutes: liveEntryPreview.balance,
          notes,
        });
      }

      if (activeProjId && activity.trim() && dayType === 'work') {
        await addProjectLog({
          projectId: activeProjId,
          workDate,
          startTime: cleanPeriod.start,
          endTime: cleanPeriod.end,
          breakMinutes: 0,
          activityDescription: activity.trim(),
          notes: projectNotes,
        });

        if (activeEmployee?.id) {
          await syncSaveProjectLog(activeEmployee.id, {
            id: crypto.randomUUID(),
            projectId: activeProjId,
            workDate,
            startTime: cleanPeriod.start,
            endTime: cleanPeriod.end,
            breakMinutes: 0,
            workedMinutes: liveProjectPreview.workedMinutes,
            inShiftMinutes: liveProjectPreview.inShiftMinutes,
            additionalMinutes: liveProjectPreview.additionalMinutes,
            activityDescription: activity.trim(),
            notes: projectNotes,
          });
        }
      }

      setLastActionMsg(
        activeProjId
          ? `Expediente e projeto salvos para ${activeEmployee?.name || 'perfil'}`
          : `Expediente salvo para ${activeEmployee?.name || 'perfil'}`
      );

      setPeriod({
        id: '1',
        start: '',
        breakStart: '',
        breakEnd: '',
        end: '',
      });
      setNotes('');
      setActivity('');
      setProjectNotes('');
      setWorkDate(getLocalDate());
    } catch (error) {
      console.error(error);
      alert('Não foi possível salvar o registro.');
    }
  }

  // ---------------------------------
  // TIRAR BANCO DE HORAS (FOLGA / VIAGEM)
  // ---------------------------------

  const [useBankMode, setUseBankMode] = useState<'days' | 'hours'>('days');
  const [useBankStartDate, setUseBankStartDate] = useState(today);
  const [useBankDays, setUseBankDays] = useState(1);
  const [useBankHours, setUseBankHours] = useState('02:00');
  const [useBankReason, setUseBankReason] = useState('');

  const minutesToDeduct = useMemo(() => {
    if (useBankMode === 'days') {
      return (
        Math.max(1, Number(useBankDays) || 1) * effectiveSettings.dailyMinutes
      );
    }
    return getMinutes(useBankHours);
  }, [useBankMode, useBankDays, useBankHours, effectiveSettings.dailyMinutes]);

  async function handleUseTimeBank(event: React.FormEvent) {
    event.preventDefault();

    if (minutesToDeduct <= 0 || !useBankReason.trim()) {
      alert('Informe a quantidade e descreva como você tirou o banco.');
      return;
    }

    const label =
      useBankMode === 'days'
        ? `Retirada de banco (${useBankDays} dia${useBankDays > 1 ? 's' : ''}): ${useBankReason.trim()}`
        : `Retirada de banco (${useBankHours}): ${useBankReason.trim()}`;

    await addManualAdjustment(useBankStartDate, -minutesToDeduct, label);

    if (activeEmployee?.id) {
      await syncSaveAdjustment(activeEmployee.id, {
        id: crypto.randomUUID(),
        date: useBankStartDate,
        minutes: -minutesToDeduct,
        justification: label,
      });
    }

    setUseBankReason('');
    setLastActionMsg(`Retirada de ${formatDuration(minutesToDeduct)} registrada`);
  }

  // ---------------------------------
  // CADASTRO DE PROJETOS
  // ---------------------------------

  const [projName, setProjName] = useState('');
  const [projDesc, setProjDesc] = useState('');
  const [projStart, setProjStart] = useState(today);
  const [projEnd, setProjEnd] = useState('');
  const [projStatus, setProjStatus] = useState<ProjectStatus>('Em andamento');

  async function handleCreateProject(event: React.FormEvent) {
    event.preventDefault();

    if (!projName.trim()) return;

    const id = crypto.randomUUID();
    const projectPayload = {
      id,
      name: projName.trim(),
      description: projDesc,
      startDate: projStart,
      endDate: projEnd || undefined,
      status: projStatus,
    };

    saveProject(projectPayload);

    if (activeEmployee?.id) {
      await syncSaveProject(activeEmployee.id, projectPayload);
    }

    setSelectedProjId(id);
    setProjName('');
    setProjDesc('');
    setProjEnd('');
    setLastActionMsg('Projeto criado com sucesso');
  }

  // ---------------------------------
  // AJUSTES DO BANCO DE HORAS
  // ---------------------------------

  const [adjDate, setAdjDate] = useState(today);
  const [adjSign, setAdjSign] = useState<'+' | '-'>('+');
  const [adjTime, setAdjTime] = useState('01:00');
  const [adjReason, setAdjReason] = useState('');

  async function handleSaveAdjustment(event: React.FormEvent) {
    event.preventDefault();

    const minutes = getMinutes(adjTime);

    if (minutes <= 0 || !adjReason.trim()) {
      alert('Informe o tempo e a justificativa.');
      return;
    }

    const signedMinutes = adjSign === '+' ? minutes : -minutes;

    await addManualAdjustment(adjDate, signedMinutes, adjReason.trim());

    if (activeEmployee?.id) {
      await syncSaveAdjustment(activeEmployee.id, {
        id: crypto.randomUUID(),
        date: adjDate,
        minutes: signedMinutes,
        justification: adjReason.trim(),
      });
    }

    setAdjReason('');
    setLastActionMsg('Ajuste realizado');
  }

  // ---------------------------------
  // CONFIGURAÇÕES
  // ---------------------------------

  const [cfgDaily, setCfgDaily] = useState(
    String(Math.floor(effectiveSettings.dailyMinutes / 60)).padStart(2, '0') +
      ':' +
      String(effectiveSettings.dailyMinutes % 60).padStart(2, '0')
  );

  const [cfgWeekly, setCfgWeekly] = useState(
    Math.floor(effectiveSettings.weeklyMinutes / 60)
  );

  const [cfgTol, setCfgTol] = useState(effectiveSettings.toleranceMinutes);
  const [cfgDays, setCfgDays] = useState<number[]>(effectiveSettings.workDays);

  useEffect(() => {
    setCfgDaily(
      String(Math.floor(effectiveSettings.dailyMinutes / 60)).padStart(2, '0') +
        ':' +
        String(effectiveSettings.dailyMinutes % 60).padStart(2, '0')
    );
    setCfgWeekly(Math.floor(effectiveSettings.weeklyMinutes / 60));
    setCfgTol(effectiveSettings.toleranceMinutes);
    setCfgDays(effectiveSettings.workDays);
  }, [effectiveSettings]);

  async function handleSaveSettings(event: React.FormEvent) {
    event.preventDefault();

    const [hours, minutes] = cfgDaily.split(':').map(Number);

    const nextSettings = {
      dailyMinutes: hours * 60 + minutes,
      weeklyMinutes: Number(cfgWeekly) * 60,
      defaultStartTime: effectiveSettings.defaultStartTime,
      defaultBreakMinutes: 0,
      workDays: cfgDays,
      toleranceMinutes: Number(cfgTol),
    };

    await updateSettings(nextSettings);

    if (activeEmployee?.id) {
      await syncSaveSettings(activeEmployee.id, nextSettings);
    }

    setLastActionMsg('Configurações salvas');
  }

  // ---------------------------------
  // RELATÓRIOS
  // ---------------------------------

  const [repStart, setRepStart] = useState(today.slice(0, 7) + '-01');
  const [repEnd, setRepEnd] = useState(today);

  const filteredEntries = entries.filter(
    (item) => item.workDate >= repStart && item.workDate <= repEnd
  );

  const filteredProjectLogs = projectLogs.filter(
    (item) => item.workDate >= repStart && item.workDate <= repEnd
  );

  // ---------------------------------
  // TELA INICIAL: ESCOLHA DE PERFIL
  // ---------------------------------

  if (!isProfileEntered) {
    return (
      <div className="app-shell">
        <div className="main-area">
          <main className="content">
            <section className="welcome-row">
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '14px',
                  flexWrap: 'wrap',
                }}
              >
                <div className="brand-badge">LT</div>
                <div>
                  <span className="eyebrow">
                    LAYER TIME • CONTROLE DE JORNADA (9H){' '}
                    {isSupabaseConfigured ? '• NUVEM ATIVA' : ''}
                  </span>
                  <h1>Quem está acessando?</h1>
                  <p>
                    Escolha seu perfil para ver seu resumo de horas, lançar
                    expediente ou tirar banco.
                  </p>
                </div>
              </div>
            </section>

            <section className="panel">
              <div className="panel-heading">
                <div>
                  <h3>Selecione seu perfil</h3>
                  <p>
                    {isLoadingProfiles
                      ? 'Carregando perfis sincronizados...'
                      : isLoadingProfileData
                      ? 'Sincronizando dados do perfil...'
                      : 'Toque em um perfil abaixo para entrar no sistema.'}
                  </p>
                </div>
              </div>

              {employees.length === 0 && !isLoadingProfiles ? (
                <div className="empty-state">
                  <strong>Nenhum perfil encontrado ainda</strong>
                  <p>Crie seu perfil abaixo para começar e sincronizar entre computador e celular.</p>
                </div>
              ) : (
                <div className="project-list">
                  {employees.map((person) => {
                    const metrics = getEmployeeMetrics(person.id);

                    return (
                      <article className="project-card" key={person.id}>
                        <div className="project-card-top">
                          <div>
                            <h3>{person.name}</h3>
                            <p>{person.role}</p>
                          </div>

                          <span className="badge badge-primary">Meta 9h</span>
                        </div>

                        <div className="project-metrics">
                          <div>
                            <span>Banco de horas</span>
                            <strong
                              className={
                                metrics.balanceMinutes >= 0
                                  ? 'positive'
                                  : 'negative'
                              }
                            >
                              {formatSignedMinutes(metrics.balanceMinutes)}
                            </strong>
                          </div>

                          <div>
                            <span>Dias equivalentes</span>
                            <strong>
                              {metrics.dailyMinutes > 0
                                ? (
                                    Math.max(0, metrics.balanceMinutes) /
                                    metrics.dailyMinutes
                                  ).toFixed(1)
                                : '0'}{' '}
                              dia(s)
                            </strong>
                          </div>

                          <div>
                            <span>Registros</span>
                            <strong>{metrics.entriesCount}</strong>
                          </div>
                        </div>

                        <div
                          className="project-card-footer"
                          style={{ flexWrap: 'wrap', gap: '8px' }}
                        >
                          <button
                            type="button"
                            className="btn btn-primary"
                            disabled={isLoadingProfileData}
                            style={{ touchAction: 'manipulation' }}
                            onClick={() =>
                              handleEnterProfile(person.id, 'dashboard')
                            }
                          >
                            Entrar no perfil
                          </button>

                          <button
                            type="button"
                            className="btn btn-light btn-small"
                            disabled={isLoadingProfileData}
                            style={{ touchAction: 'manipulation' }}
                            onClick={() =>
                              handleEnterProfile(person.id, 'register')
                            }
                          >
                            + Lançar horas direto
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="panel">
              <div className="panel-heading">
                <div>
                  <h3>Primeiro acesso? Criar novo perfil</h3>
                  <p>
                    Cadastre seu nome para iniciar seu controle individual de 9h e
                    banco de horas.
                  </p>
                </div>
              </div>

              <form onSubmit={handleCreateEmployee}>
                <div className="form-grid">
                  <div className="field">
                    <label>Seu nome</label>
                    <input
                      required
                      style={{ fontSize: '16px' }}
                      value={empName}
                      onChange={(event) => setEmpName(event.target.value)}
                      placeholder="Ex.: Arthur Silva"
                    />
                  </div>

                  <div className="field">
                    <label>Cargo / Área (opcional)</label>
                    <input
                      style={{ fontSize: '16px' }}
                      value={empRole}
                      onChange={(event) => setEmpRole(event.target.value)}
                      placeholder="Ex.: Desenvolvimento, Infraestrutura..."
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={isCreatingProfile}
                  style={{ touchAction: 'manipulation' }}
                >
                  {isCreatingProfile
                    ? 'Criando perfil...'
                    : '+ Criar perfil e entrar'}
                </button>
              </form>
            </section>
          </main>
        </div>
      </div>
    );
  }

  // ---------------------------------
  // NAVEGAÇÃO PRINCIPAL (SEM ABA FUNCIONÁRIOS INTERNA)
  // ---------------------------------

  const menu: { id: Tab; label: string; icon: string }[] = [
    { id: 'dashboard', label: 'Resumo', icon: '⌂' },
    { id: 'register', label: 'Lançar horas', icon: '+' },
    { id: 'timebank', label: 'Tirar banco', icon: '✈' },
    { id: 'projects', label: 'Projetos', icon: '▦' },
    { id: 'reports', label: 'Relatórios', icon: '▤' },
    { id: 'settings', label: 'Configurações', icon: '⚙' },
  ];

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-badge">LT</div>
          <div>
            <h1>Layer Time</h1>
            <span>{activeEmployee?.name || 'Meta diária • 9h'}</span>
          </div>
        </div>

        <div className="nav-label">MENU PRINCIPAL</div>

        <nav className="navigation">
          {menu.map((item) => (
            <button
              key={item.id}
              className={tab === item.id ? 'nav-btn active' : 'nav-btn'}
              style={{ touchAction: 'manipulation' }}
              onClick={() => setTab(item.id)}
            >
              <span className="nav-icon">{item.icon}</span>
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <span className="status-dot" />
          Perfil: {activeEmployee?.name}
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div>
            <span className="eyebrow">
              LAYER TIME • {activeEmployee?.name.toUpperCase()}
            </span>
            <h2>{menu.find((item) => item.id === tab)?.label}</h2>
          </div>

          <div className="topbar-info">
            <button
              type="button"
              className="btn btn-light btn-small"
              style={{ touchAction: 'manipulation' }}
              onClick={handleSwitchProfileScreen}
            >
              Trocar perfil
            </button>

            <span className="topbar-message">{lastActionMsg}</span>
            <div className="topbar-balance">
              <span>Banco de horas</span>
              <strong
                className={
                  summary.totalBalance >= 0 ? 'positive' : 'negative'
                }
              >
                {formatSignedMinutes(summary.totalBalance)}
              </strong>
            </div>
          </div>
        </header>

        <main className="content">
          {/* TELA RESUMO */}
          {tab === 'dashboard' && (
            <>
              <section className="welcome-row">
                <div>
                  <span className="eyebrow">
                    RESUMO DO PERFIL • {activeEmployee?.name.toUpperCase()}
                  </span>
                  <h1>Olá, {activeEmployee?.name}</h1>
                  <p>
                    {activeEmployee?.role} • Meta diária de 9h trabalhadas, sem
                    horário fixo.
                  </p>
                </div>

                <div className="backup-actions">
                  <button
                    className="btn btn-primary"
                    style={{ touchAction: 'manipulation' }}
                    onClick={() => setTab('register')}
                  >
                    + Lançar horas
                  </button>
                  <button
                    className="btn btn-light"
                    style={{ touchAction: 'manipulation' }}
                    onClick={() => setTab('timebank')}
                  >
                    ✈ Tirar banco
                  </button>
                </div>
              </section>

              <section className="stats-grid">
                <div className="stat-card highlight">
                  <span className="stat-label">Meu banco de horas</span>
                  <strong
                    className={
                      summary.totalBalance >= 0 ? 'positive' : 'negative'
                    }
                  >
                    {formatSignedMinutes(summary.totalBalance)}
                  </strong>
                  <small>
                    Equivale a{' '}
                    {effectiveSettings.dailyMinutes > 0
                      ? (
                          Math.max(0, summary.totalBalance) /
                          effectiveSettings.dailyMinutes
                        ).toFixed(1)
                      : '0'}{' '}
                    dia(s) de {formatDuration(effectiveSettings.dailyMinutes)}
                  </small>
                </div>

                <div className="stat-card">
                  <span className="stat-label">Horas trabalhadas</span>
                  <strong>{formatDuration(summary.worked)}</strong>
                  <small>Competência selecionada</small>
                </div>

                <div className="stat-card">
                  <span className="stat-label">Dia em que trabalhou mais</span>
                  <strong>
                    {summary.peakDayEntry
                      ? formatDuration(summary.peakDayEntry.workedMinutes)
                      : '--:--'}
                  </strong>
                  <small>
                    {summary.peakDayEntry
                      ? `${formatDate(summary.peakDayEntry.workDate)} (${formatSignedMinutes(
                          summary.peakDayEntry.balanceMinutes
                        )})`
                      : 'Sem registros com horas'}
                  </small>
                </div>

                <div className="stat-card">
                  <span className="stat-label">Horas em projetos</span>
                  <strong>{formatDuration(summary.projectTotal)}</strong>
                  <small>
                    {summary.monthProjectDays.length} dia(s) em projetos no mês
                  </small>
                </div>
              </section>

              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h3>Resumo do período</h3>
                    <p>Selecione o mês que deseja consultar.</p>
                  </div>

                  <input
                    type="month"
                    style={{ fontSize: '16px' }}
                    value={selectedMonth}
                    onChange={(event) => setSelectedMonth(event.target.value)}
                  />
                </div>

                <div className="summary-grid">
                  <div>
                    <span>Horas previstas</span>
                    <strong>{formatDuration(summary.expected)}</strong>
                  </div>

                  <div>
                    <span>Horas adicionais</span>
                    <strong className="positive">
                      {formatDuration(summary.extra)}
                    </strong>
                  </div>

                  <div>
                    <span>Horas negativas</span>
                    <strong className="negative">
                      {formatDuration(summary.negative)}
                    </strong>
                  </div>

                  <div>
                    <span>Lançamentos no mês</span>
                    <strong>
                      {
                        entries.filter((item) =>
                          item.workDate.startsWith(selectedMonth)
                        ).length
                      }
                    </strong>
                  </div>
                </div>
              </section>

              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h3>Dias trabalhados nos projetos</h3>
                    <p>
                      Registros de trabalho em projetos na competência
                      selecionada.
                    </p>
                  </div>

                  <button
                    className="btn btn-light"
                    style={{ touchAction: 'manipulation' }}
                    onClick={() => setTab('projects')}
                  >
                    Ver projetos
                  </button>
                </div>

                {summary.monthProjectDays.length === 0 ? (
                  <div className="empty-state">
                    <strong>Nenhum dia de projeto neste mês</strong>
                    <p>
                      Vincule um projeto ao lançar suas horas para acompanhar os
                      dias aqui.
                    </p>
                  </div>
                ) : (
                  <div className="table-wrapper" style={{ overflowX: 'auto' }}>
                    <table>
                      <thead>
                        <tr>
                          <th>Data</th>
                          <th>Projeto</th>
                          <th>Atividade</th>
                          <th>Horas no projeto</th>
                          <th>Adicional</th>
                        </tr>
                      </thead>

                      <tbody>
                        {summary.monthProjectDays.map((log) => (
                          <tr key={log.id}>
                            <td>{formatDate(log.workDate)}</td>
                            <td>
                              {projects.find((p) => p.id === log.projectId)
                                ?.name || 'Projeto removido'}
                            </td>
                            <td>{log.activityDescription}</td>
                            <td>{formatDuration(log.workedMinutes)}</td>
                            <td className="positive">
                              {formatDuration(log.additionalMinutes)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h3>Últimos lançamentos</h3>
                    <p>Seus registros mais recentes neste perfil.</p>
                  </div>

                  <button
                    className="btn btn-light"
                    style={{ touchAction: 'manipulation' }}
                    onClick={() => setTab('reports')}
                  >
                    Ver relatórios
                  </button>
                </div>

                {entries.length === 0 ? (
                  <div className="empty-state">
                    <span className="empty-icon">◷</span>
                    <strong>Nenhum lançamento ainda</strong>
                    <p>Comece registrando suas horas de trabalho.</p>
                    <button
                      className="btn btn-primary"
                      style={{ touchAction: 'manipulation' }}
                      onClick={() => setTab('register')}
                    >
                      Registrar primeiro lançamento
                    </button>
                  </div>
                ) : (
                  <div className="table-wrapper" style={{ overflowX: 'auto' }}>
                    <table>
                      <thead>
                        <tr>
                          <th>Data</th>
                          <th>Horas trabalhadas</th>
                          <th>Jornada prevista</th>
                          <th>Saldo do dia</th>
                        </tr>
                      </thead>

                      <tbody>
                        {[...entries]
                          .sort((a, b) => b.workDate.localeCompare(a.workDate))
                          .slice(0, 6)
                          .map((entry) => (
                            <tr key={entry.id}>
                              <td>{formatDate(entry.workDate)}</td>
                              <td>{formatDuration(entry.workedMinutes)}</td>
                              <td>{formatDuration(entry.expectedMinutes)}</td>
                              <td>
                                <span
                                  className={
                                    entry.balanceMinutes >= 0
                                      ? 'badge badge-positive'
                                      : 'badge badge-negative'
                                  }
                                >
                                  {formatSignedMinutes(entry.balanceMinutes)}
                                </span>
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}

          {/* LANÇAR HORAS */}
          {tab === 'register' && (
            <>
              <section className="page-intro">
                <span className="eyebrow">
                  NOVO REGISTRO • {activeEmployee?.name.toUpperCase()}
                </span>
                <h1>Registrar expediente</h1>
                <p>
                  Lançando no perfil de <strong>{activeEmployee?.name}</strong> —
                  informe chegada e saída (meta de{' '}
                  {formatDuration(effectiveSettings.dailyMinutes)}).
                </p>
              </section>

              <form
                className="panel register-panel"
                onSubmit={handleSaveDailyWork}
              >
                <div className="form-section-title">
                  <span className="step-number">1</span>
                  <div>
                    <h3>Informações do dia</h3>
                    <p>Onde ou como foi seu dia?</p>
                  </div>
                </div>

                <div className="form-grid">
                  <div className="field">
                    <label>Data</label>
                    <input
                      type="date"
                      required
                      style={{ fontSize: '16px' }}
                      value={workDate}
                      onChange={(event) => {
                        const value = event.target.value;
                        setWorkDate(value);

                        const day = new Date(value + 'T12:00:00').getDay();

                        setDayType(
                          effectiveSettings.workDays.includes(day)
                            ? 'work'
                            : 'day_off'
                        );
                      }}
                    />
                  </div>

                  <div className="field">
                    <label>Situação do dia</label>
                    <select
                      style={{ fontSize: '16px' }}
                      value={dayType}
                      onChange={(event) =>
                        setDayType(event.target.value as DayType)
                      }
                    >
                      <option value="work">Escritório Layer</option>
                      <option value="day_off">Folga</option>
                      <option value="holiday">Feriado</option>
                      <option value="vacation">Férias</option>
                    </select>
                  </div>
                </div>

                <div className="form-section-title">
                  <span className="step-number">2</span>
                  <div>
                    <h3>Horário de chegada e saída</h3>
                    <p>
                      Preencha livremente os horários do seu dia (meta de{' '}
                      {formatDuration(effectiveSettings.dailyMinutes)}).
                    </p>
                  </div>
                </div>

                <div className="form-grid">
                  <div className="field">
                    <label>Horário de chegada</label>
                    <input
                      type="time"
                      required={dayType === 'work'}
                      style={{ fontSize: '16px' }}
                      value={period.start}
                      onChange={(event) =>
                        setPeriod({
                          ...period,
                          start: event.target.value,
                        })
                      }
                    />
                  </div>

                  <div className="field">
                    <label>Horário de saída</label>
                    <input
                      type="time"
                      required={dayType === 'work'}
                      style={{ fontSize: '16px' }}
                      value={period.end}
                      onChange={(event) =>
                        setPeriod({
                          ...period,
                          end: event.target.value,
                        })
                      }
                    />
                  </div>
                </div>

                {dayType === 'work' && (
                  <div className="calculation-preview">
                    <div>
                      <span>Horas trabalhadas</span>
                      <strong>
                        {hasValidTimeRange
                          ? formatDuration(liveEntryPreview.workedMinutes)
                          : '00:00'}
                      </strong>
                    </div>

                    <div>
                      <span>Meta do dia</span>
                      <strong>
                        {formatDuration(liveEntryPreview.expected)}
                      </strong>
                    </div>

                    <div>
                      <span>Saldo do dia</span>
                      <strong
                        className={
                          hasValidTimeRange
                            ? liveEntryPreview.balance >= 0
                              ? 'positive'
                              : 'negative'
                            : ''
                        }
                      >
                        {hasValidTimeRange
                          ? formatSignedMinutes(liveEntryPreview.balance)
                          : '--:--'}
                      </strong>
                    </div>
                  </div>
                )}

                <div className="form-section-title">
                  <span className="step-number">3</span>
                  <div>
                    <h3>Projeto realizado</h3>
                    <p>
                      Selecione o projeto relacionado a esse período de
                      trabalho.
                    </p>
                  </div>
                </div>

                {projects.length === 0 ? (
                  <div className="notice">
                    <strong>Você ainda não tem projetos cadastrados.</strong>
                    <p>
                      Você pode salvar o expediente agora ou cadastrar um
                      projeto antes de fazer o apontamento.
                    </p>
                    <button
                      type="button"
                      className="btn btn-light"
                      onClick={() => setTab('projects')}
                    >
                      Cadastrar projeto
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="field">
                      <label>Projeto</label>
                      <select
                        style={{ fontSize: '16px' }}
                        value={activeProjId}
                        onChange={(event) =>
                          setSelectedProjId(event.target.value)
                        }
                      >
                        <option value="">Não vincular a um projeto</option>
                        {projects
                          .filter((project) => project.status !== 'Concluído')
                          .map((project) => (
                            <option key={project.id} value={project.id}>
                              {project.name}
                            </option>
                          ))}
                      </select>
                    </div>

                    {activeProjId && (
                      <>
                        <div className="field">
                          <label>O que você fez nesse projeto?</label>
                          <textarea
                            rows={3}
                            required
                            style={{ fontSize: '16px' }}
                            placeholder="Ex.: Configuração de equipamentos, testes de rede..."
                            value={activity}
                            onChange={(event) =>
                              setActivity(event.target.value)
                            }
                          />
                        </div>

                        <div className="field">
                          <label>Observação do projeto (opcional)</label>
                          <input
                            type="text"
                            style={{ fontSize: '16px' }}
                            value={projectNotes}
                            onChange={(event) =>
                              setProjectNotes(event.target.value)
                            }
                            placeholder="Alguma informação adicional?"
                          />
                        </div>

                        <div className="project-preview">
                          <div>
                            <span>Horas no projeto</span>
                            <strong>
                              {formatDuration(
                                liveProjectPreview.workedMinutes
                              )}
                            </strong>
                          </div>

                          <div>
                            <span>Dentro do expediente</span>
                            <strong>
                              {formatDuration(
                                liveProjectPreview.inShiftMinutes
                              )}
                            </strong>
                          </div>

                          <div>
                            <span>Horas adicionais</span>
                            <strong className="positive">
                              {formatDuration(
                                liveProjectPreview.additionalMinutes
                              )}
                            </strong>
                          </div>
                        </div>
                      </>
                    )}
                  </>
                )}

                <div className="field">
                  <label>Observações do expediente (opcional)</label>
                  <input
                    type="text"
                    style={{ fontSize: '16px' }}
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    placeholder="Observações gerais sobre o dia"
                  />
                </div>

                <div className="form-actions">
                  <button
                    type="button"
                    className="btn btn-light"
                    onClick={() => setTab('dashboard')}
                  >
                    Cancelar
                  </button>

                  <button type="submit" className="btn btn-primary">
                    Salvar lançamento
                  </button>
                </div>
              </form>
            </>
          )}

          {/* TIRAR BANCO DE HORAS */}
          {tab === 'timebank' && (
            <>
              <section className="page-intro">
                <span className="eyebrow">
                  COMPENSAÇÃO E VIAGENS • {activeEmployee?.name.toUpperCase()}
                </span>
                <h1>Tirar banco de horas</h1>
                <p>
                  Use suas horas acumuladas para folgas, viagens ou saídas
                  antecipadas e acompanhe quanto ainda sobra.
                </p>
              </section>

              <section className="stats-grid">
                <div className="stat-card highlight">
                  <span className="stat-label">Saldo disponível</span>
                  <strong
                    className={
                      summary.totalBalance >= 0 ? 'positive' : 'negative'
                    }
                  >
                    {formatSignedMinutes(summary.totalBalance)}
                  </strong>
                  <small>
                    Equivale a{' '}
                    {effectiveSettings.dailyMinutes > 0
                      ? (
                          Math.max(0, summary.totalBalance) /
                          effectiveSettings.dailyMinutes
                        ).toFixed(1)
                      : '0'}{' '}
                    dia(s) de {formatDuration(effectiveSettings.dailyMinutes)}
                  </small>
                </div>

                <div className="stat-card">
                  <span className="stat-label">Valor desta retirada</span>
                  <strong className="negative">
                    -{formatDuration(minutesToDeduct)}
                  </strong>
                  <small>
                    {useBankMode === 'days'
                      ? `${useBankDays} dia(s) x ${formatDuration(effectiveSettings.dailyMinutes)}`
                      : 'Horas avulsas'}
                  </small>
                </div>

                <div className="stat-card">
                  <span className="stat-label">Saldo após retirada</span>
                  <strong
                    className={
                      summary.totalBalance - minutesToDeduct >= 0
                        ? 'positive'
                        : 'negative'
                    }
                  >
                    {formatSignedMinutes(
                      summary.totalBalance - minutesToDeduct
                    )}
                  </strong>
                  <small>Previsão atualizada</small>
                </div>
              </section>

              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h3>Registrar retirada de banco</h3>
                    <p>
                      Escolha se você vai tirar dias inteiros (ex.: viagem) ou
                      algumas horas.
                    </p>
                  </div>
                </div>

                <form onSubmit={handleUseTimeBank}>
                  <div className="form-grid">
                    <div className="field">
                      <label>Como você vai tirar?</label>
                      <select
                        style={{ fontSize: '16px' }}
                        value={useBankMode}
                        onChange={(event) =>
                          setUseBankMode(event.target.value as 'days' | 'hours')
                        }
                      >
                        <option value="days">
                          Dias inteiros (ex.: viagem / folga)
                        </option>
                        <option value="hours">
                          Horas avulsas (ex.: sair mais cedo)
                        </option>
                      </select>
                    </div>

                    <div className="field">
                      <label>Data de início</label>
                      <input
                        type="date"
                        required
                        style={{ fontSize: '16px' }}
                        value={useBankStartDate}
                        onChange={(event) =>
                          setUseBankStartDate(event.target.value)
                        }
                      />
                    </div>

                    {useBankMode === 'days' ? (
                      <div className="field">
                        <label>Quantidade de dias</label>
                        <input
                          type="number"
                          min={1}
                          required
                          style={{ fontSize: '16px' }}
                          value={useBankDays}
                          onChange={(event) =>
                            setUseBankDays(Number(event.target.value))
                          }
                        />
                      </div>
                    ) : (
                      <div className="field">
                        <label>Quantidade de horas</label>
                        <input
                          type="time"
                          required
                          style={{ fontSize: '16px' }}
                          value={useBankHours}
                          onChange={(event) =>
                            setUseBankHours(event.target.value)
                          }
                        />
                      </div>
                    )}
                  </div>

                  <div className="field">
                    <label>
                      Como você tirou esse banco? (motivo / destino)
                    </label>
                    <input
                      type="text"
                      required
                      style={{ fontSize: '16px' }}
                      value={useBankReason}
                      onChange={(event) => setUseBankReason(event.target.value)}
                      placeholder="Ex.: Viagem de fim de semana, folga na sexta-feira, compromisso pessoal..."
                    />
                  </div>

                  <div className="form-actions">
                    <button type="submit" className="btn btn-primary">
                      Confirmar retirada do banco
                    </button>
                  </div>
                </form>
              </section>

              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h3>Histórico de retiradas e compensações</h3>
                    <p>
                      Registros de quando você utilizou seu banco de horas.
                    </p>
                  </div>
                </div>

                {adjustments.filter((item) => item.minutes < 0).length === 0 ? (
                  <div className="empty-state">
                    <strong>Nenhuma retirada registrada ainda</strong>
                    <p>
                      Quando você usar horas ou dias do seu banco, eles
                      aparecerão aqui.
                    </p>
                  </div>
                ) : (
                  <div className="adjustment-list">
                    {[...adjustments]
                      .filter((item) => item.minutes < 0)
                      .sort((a, b) => b.date.localeCompare(a.date))
                      .map((item) => (
                        <div className="adjustment-item" key={item.id}>
                          <div>
                            <strong>{item.justification}</strong>
                            <span>Data: {formatDate(item.date)}</span>
                          </div>

                          <strong className="negative">
                            {formatSignedMinutes(item.minutes)}
                          </strong>

                          <button
                            className="text-button danger-text"
                            onClick={async () => {
                              if (
                                window.confirm(
                                  'Deseja cancelar e estornar esta retirada?'
                                )
                              ) {
                                deleteAdjustment(item.id);
                                await syncDeleteAdjustment(item.id);
                                setLastActionMsg(
                                  'Retirada estornada para o banco'
                                );
                              }
                            }}
                          >
                            Estornar
                          </button>
                        </div>
                      ))}
                  </div>
                )}
              </section>
            </>
          )}

          {/* PROJETOS */}
          {tab === 'projects' && (
            <>
              <section className="page-intro">
                <span className="eyebrow">
                  ACOMPANHAMENTO • {activeEmployee?.name.toUpperCase()}
                </span>
                <h1>Seus projetos</h1>
                <p>
                  Organize os projetos e acompanhe o tempo dedicado a cada um.
                </p>
              </section>

              <section className="project-summary">
                <div className="stat-card">
                  <span className="stat-label">Projetos cadastrados</span>
                  <strong>{projects.length}</strong>
                </div>

                <div className="stat-card">
                  <span className="stat-label">Em andamento</span>
                  <strong>
                    {projects.filter((p) => p.status === 'Em andamento').length}
                  </strong>
                </div>

                <div className="stat-card">
                  <span className="stat-label">Horas registradas</span>
                  <strong>
                    {formatDuration(
                      projectLogs.reduce(
                        (acc, item) => acc + item.workedMinutes,
                        0
                      )
                    )}
                  </strong>
                </div>
              </section>

              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h3>Novo projeto</h3>
                    <p>Cadastre um projeto para usar nos lançamentos.</p>
                  </div>
                </div>

                <form onSubmit={handleCreateProject}>
                  <div className="form-grid">
                    <div className="field">
                      <label>Nome do projeto</label>
                      <input
                        required
                        style={{ fontSize: '16px' }}
                        value={projName}
                        onChange={(event) => setProjName(event.target.value)}
                        placeholder="Ex.: Infraestrutura de rede"
                      />
                    </div>

                    <div className="field">
                      <label>Status</label>
                      <select
                        style={{ fontSize: '16px' }}
                        value={projStatus}
                        onChange={(event) =>
                          setProjStatus(event.target.value as ProjectStatus)
                        }
                      >
                        <option value="Em andamento">Em andamento</option>
                        <option value="Pausado">Pausado</option>
                        <option value="Concluído">Concluído</option>
                      </select>
                    </div>

                    <div className="field">
                      <label>Data de início</label>
                      <input
                        type="date"
                        style={{ fontSize: '16px' }}
                        value={projStart}
                        onChange={(event) => setProjStart(event.target.value)}
                      />
                    </div>

                    <div className="field">
                      <label>Previsão de conclusão</label>
                      <input
                        type="date"
                        style={{ fontSize: '16px' }}
                        value={projEnd}
                        onChange={(event) => setProjEnd(event.target.value)}
                      />
                    </div>
                  </div>

                  <div className="field">
                    <label>Descrição (opcional)</label>
                    <textarea
                      rows={2}
                      style={{ fontSize: '16px' }}
                      value={projDesc}
                      onChange={(event) => setProjDesc(event.target.value)}
                      placeholder="Descreva brevemente o projeto"
                    />
                  </div>

                  <button type="submit" className="btn btn-primary">
                    + Criar projeto
                  </button>
                </form>
              </section>

              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h3>Projetos cadastrados</h3>
                    <p>Resumo das horas dedicadas.</p>
                  </div>
                </div>

                {projects.length === 0 ? (
                  <div className="empty-state">
                    <strong>Nenhum projeto cadastrado</strong>
                    <p>Cadastre seu primeiro projeto acima.</p>
                  </div>
                ) : (
                  <div className="project-list">
                    {projects.map((project) => {
                      const logs = projectLogs.filter(
                        (log) => log.projectId === project.id
                      );

                      const total = logs.reduce(
                        (acc, log) => acc + log.workedMinutes,
                        0
                      );

                      const additional = logs.reduce(
                        (acc, log) => acc + log.additionalMinutes,
                        0
                      );

                      return (
                        <article className="project-card" key={project.id}>
                          <div className="project-card-top">
                            <div>
                              <h3>{project.name}</h3>
                              <p>{project.description || 'Sem descrição'}</p>
                            </div>

                            <span className="badge badge-primary">
                              {project.status}
                            </span>
                          </div>

                          <div className="project-metrics">
                            <div>
                              <span>Total dedicado</span>
                              <strong>{formatDuration(total)}</strong>
                            </div>

                            <div>
                              <span>Horas adicionais</span>
                              <strong className="positive">
                                {formatDuration(additional)}
                              </strong>
                            </div>

                            <div>
                              <span>Apontamentos</span>
                              <strong>{logs.length}</strong>
                            </div>
                          </div>

                          <div className="project-card-footer">
                            <span>
                              Início: {formatDate(project.startDate)}
                            </span>

                            <button
                              className="btn btn-danger btn-small"
                              onClick={async () => {
                                if (
                                  window.confirm(
                                    `Deseja excluir o projeto "${project.name}"?`
                                  )
                                ) {
                                  deleteProject(project.id);
                                  await syncDeleteProject(project.id);
                                }
                              }}
                            >
                              Excluir projeto
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>

              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h3>Últimas atividades</h3>
                    <p>Histórico dos apontamentos de projetos.</p>
                  </div>
                </div>

                {projectLogs.length === 0 ? (
                  <div className="empty-state">
                    <strong>Nenhuma atividade registrada</strong>
                  </div>
                ) : (
                  <div className="activity-list">
                    {[...projectLogs]
                      .sort((a, b) => b.workDate.localeCompare(a.workDate))
                      .slice(0, 10)
                      .map((log) => (
                        <div className="activity-item" key={log.id}>
                          <div className="activity-date">
                            {formatDate(log.workDate)}
                          </div>

                          <div className="activity-description">
                            <strong>
                              {projects.find((p) => p.id === log.projectId)
                                ?.name || 'Projeto removido'}
                            </strong>
                            <span>{log.activityDescription}</span>
                            <small>
                              {log.startTime} - {log.endTime}
                            </small>
                          </div>

                          <div className="activity-hours">
                            {formatDuration(log.workedMinutes)}
                            <button
                              className="text-button danger-text"
                              onClick={async () => {
                                if (
                                  window.confirm('Excluir este apontamento?')
                                ) {
                                  deleteProjectLog(log.id);
                                  await syncDeleteProjectLog(log.id);
                                }
                              }}
                            >
                              Excluir
                            </button>
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </section>
            </>
          )}

          {/* RELATÓRIOS + GRÁFICOS + DIA/ENTRADA/SAÍDA */}
          {tab === 'reports' && (
            <>
              <section className="page-intro">
                <span className="eyebrow">
                  CONSULTAS • {activeEmployee?.name.toUpperCase()}
                </span>
                <h1>Relatórios</h1>
                <p>
                  Consulte seus lançamentos, horários de entrada/saída, gráficos
                  e atividades por período.
                </p>
              </section>

              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h3>Filtrar período</h3>
                    <p>Escolha as datas para consultar.</p>
                  </div>
                </div>

                <div className="form-grid report-filters">
                  <div className="field">
                    <label>Data inicial</label>
                    <input
                      type="date"
                      style={{ fontSize: '16px' }}
                      value={repStart}
                      onChange={(event) => setRepStart(event.target.value)}
                    />
                  </div>

                  <div className="field">
                    <label>Data final</label>
                    <input
                      type="date"
                      style={{ fontSize: '16px' }}
                      value={repEnd}
                      onChange={(event) => setRepEnd(event.target.value)}
                    />
                  </div>

                  <div className="report-buttons">
                    <button
                      className="btn btn-primary"
                      onClick={() => exportEntriesToCSV(filteredEntries)}
                    >
                      Exportar CSV
                    </button>

                    <button
                      className="btn btn-light"
                      onClick={() => window.print()}
                    >
                      Imprimir / PDF
                    </button>
                  </div>
                </div>
              </section>

              <ReportsCharts
                entries={filteredEntries}
                adjustments={adjustments.filter(
                  (item) => item.date >= repStart && item.date <= repEnd
                )}
                dailyGoalMinutes={effectiveSettings.dailyMinutes}
              />

              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h3>Expediente</h3>
                    <p>{filteredEntries.length} registros encontrados.</p>
                  </div>
                </div>

                <div className="table-wrapper" style={{ overflowX: 'auto' }}>
                  <table>
                    <thead>
                      <tr>
                        <th>Data</th>
                        <th>Dia</th>
                        <th>Entrada</th>
                        <th>Saída</th>
                        <th>Trabalhado</th>
                        <th>Previsto</th>
                        <th>Saldo</th>
                        <th>Observação</th>
                        <th>Ação</th>
                      </tr>
                    </thead>

                    <tbody>
                      {filteredEntries.map((entry) => {
                        const schedule = formatEntrySchedule(entry);

                        return (
                          <tr key={entry.id}>
                            <td>{formatDate(entry.workDate)}</td>
                            <td>{schedule.dayName}</td>
                            <td>{schedule.entryTime}</td>
                            <td>{schedule.exitTime}</td>
                            <td>{formatDuration(entry.workedMinutes)}</td>
                            <td>{formatDuration(entry.expectedMinutes)}</td>
                            <td>
                              <span
                                className={
                                  entry.balanceMinutes >= 0
                                    ? 'badge badge-positive'
                                    : 'badge badge-negative'
                                }
                              >
                                {formatSignedMinutes(entry.balanceMinutes)}
                              </span>
                            </td>
                            <td>{entry.notes || '-'}</td>
                            <td>
                              <button
                                className="text-button danger-text"
                                onClick={async () => {
                                  if (
                                    window.confirm('Excluir este registro?')
                                  ) {
                                    deleteEntry(entry.id);
                                    await syncDeleteEntry(entry.id);
                                  }
                                }}
                              >
                                Excluir
                              </button>
                            </td>
                          </tr>
                        );
                      })}

                      {filteredEntries.length === 0 && (
                        <tr>
                          <td colSpan={9}>Nenhum registro nesse período.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h3>Atividades dos projetos</h3>
                    <p>{filteredProjectLogs.length} apontamentos encontrados.</p>
                  </div>
                </div>

                <div className="table-wrapper" style={{ overflowX: 'auto' }}>
                  <table>
                    <thead>
                      <tr>
                        <th>Data</th>
                        <th>Projeto</th>
                        <th>Atividade</th>
                        <th>Total</th>
                        <th>Adicional</th>
                      </tr>
                    </thead>

                    <tbody>
                      {filteredProjectLogs.map((log) => (
                        <tr key={log.id}>
                          <td>{formatDate(log.workDate)}</td>
                          <td>
                            {projects.find((p) => p.id === log.projectId)
                              ?.name || '-'}
                          </td>
                          <td>{log.activityDescription}</td>
                          <td>{formatDuration(log.workedMinutes)}</td>
                          <td className="positive">
                            {formatDuration(log.additionalMinutes)}
                          </td>
                        </tr>
                      ))}

                      {filteredProjectLogs.length === 0 && (
                        <tr>
                          <td colSpan={5}>
                            Nenhuma atividade nesse período.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}

          {/* CONFIGURAÇÕES */}
          {tab === 'settings' && (
            <>
              <section className="page-intro">
                <span className="eyebrow">
                  PREFERÊNCIAS • {activeEmployee?.name.toUpperCase()}
                </span>
                <h1>Configurações</h1>
                <p>Defina sua meta diária de horas e gerencie seu banco.</p>
              </section>

              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h3>Meta de jornada</h3>
                    <p>
                      Sem horário fixo — apenas o total de horas que precisa
                      cumprir por dia.
                    </p>
                  </div>
                </div>

                <form onSubmit={handleSaveSettings}>
                  <div className="form-grid">
                    <div className="field">
                      <label>Meta diária (padrão 09:00)</label>
                      <input
                        type="time"
                        style={{ fontSize: '16px' }}
                        value={cfgDaily}
                        onChange={(event) => setCfgDaily(event.target.value)}
                      />
                    </div>

                    <div className="field">
                      <label>Meta semanal (horas)</label>
                      <input
                        type="number"
                        min={0}
                        style={{ fontSize: '16px' }}
                        value={cfgWeekly}
                        onChange={(event) =>
                          setCfgWeekly(Number(event.target.value))
                        }
                      />
                    </div>

                    <div className="field">
                      <label>Tolerância (minutos)</label>
                      <input
                        type="number"
                        min={0}
                        style={{ fontSize: '16px' }}
                        value={cfgTol}
                        onChange={(event) =>
                          setCfgTol(Number(event.target.value))
                        }
                      />
                    </div>
                  </div>

                  <div className="field">
                    <label>Dias trabalhados</label>
                    <div className="days-selector">
                      {DAYS_LABEL.map((day, index) => (
                        <button
                          type="button"
                          key={day}
                          className={
                            cfgDays.includes(index)
                              ? 'day-option selected'
                              : 'day-option'
                          }
                          onClick={() =>
                            setCfgDays((previous) =>
                              previous.includes(index)
                                ? previous.filter((item) => item !== index)
                                : [...previous, index].sort()
                            )
                          }
                        >
                          {day}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button className="btn btn-primary" type="submit">
                    Salvar configurações
                  </button>
                </form>
              </section>

              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h3>Ajuste manual</h3>
                    <p>Adicione ou desconte horas do banco.</p>
                  </div>
                </div>

                <form onSubmit={handleSaveAdjustment}>
                  <div className="form-grid">
                    <div className="field">
                      <label>Data</label>
                      <input
                        type="date"
                        style={{ fontSize: '16px' }}
                        value={adjDate}
                        onChange={(event) => setAdjDate(event.target.value)}
                      />
                    </div>

                    <div className="field">
                      <label>Operação</label>
                      <select
                        style={{ fontSize: '16px' }}
                        value={adjSign}
                        onChange={(event) =>
                          setAdjSign(event.target.value as '+' | '-')
                        }
                      >
                        <option value="+">Adicionar horas</option>
                        <option value="-">Descontar horas</option>
                      </select>
                    </div>

                    <div className="field">
                      <label>Tempo</label>
                      <input
                        type="time"
                        style={{ fontSize: '16px' }}
                        value={adjTime}
                        onChange={(event) => setAdjTime(event.target.value)}
                      />
                    </div>

                    <div className="field">
                      <label>Justificativa</label>
                      <input
                        required
                        style={{ fontSize: '16px' }}
                        value={adjReason}
                        onChange={(event) => setAdjReason(event.target.value)}
                        placeholder="Motivo do ajuste"
                      />
                    </div>
                  </div>

                  <button className="btn btn-primary" type="submit">
                    Aplicar ajuste
                  </button>
                </form>

                {adjustments.length > 0 && (
                  <div className="adjustment-list">
                    {adjustments.map((item) => (
                      <div className="adjustment-item" key={item.id}>
                        <div>
                          <strong>{item.justification}</strong>
                          <span>{formatDate(item.date)}</span>
                        </div>

                        <strong
                          className={
                            item.minutes >= 0 ? 'positive' : 'negative'
                          }
                        >
                          {formatSignedMinutes(item.minutes)}
                        </strong>

                        <button
                          className="text-button danger-text"
                          onClick={async () => {
                            deleteAdjustment(item.id);
                            await syncDeleteAdjustment(item.id);
                          }}
                        >
                          Excluir
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h3>Backup dos dados</h3>
                    <p>Salve uma cópia ou restaure seus registros.</p>
                  </div>
                </div>

                <div className="backup-actions">
                  <button
                    type="button"
                    className="btn btn-light"
                    onClick={() => {
                      const backup = {
                        entries,
                        adjustments,
                        projects,
                        projectLogs,
                        settings,
                      };

                      const blob = new Blob(
                        [JSON.stringify(backup, null, 2)],
                        { type: 'application/json' }
                      );

                      const url = URL.createObjectURL(blob);
                      const link = document.createElement('a');

                      link.href = url;
                      link.download = `layer-time-${activeEmployee?.id || 'backup'}.json`;
                      link.click();

                      URL.revokeObjectURL(url);
                    }}
                  >
                    Baixar backup
                  </button>

                  <label className="btn btn-light file-button">
                    Restaurar backup
                    <input
                      type="file"
                      accept=".json"
                      hidden
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (!file) return;

                        const reader = new FileReader();

                        reader.onload = () => {
                          if (
                            typeof reader.result === 'string' &&
                            importBackup(reader.result)
                          ) {
                            setLastActionMsg('Backup restaurado');
                          } else {
                            alert('Não foi possível restaurar o backup.');
                          }
                        };

                        reader.readAsText(file);
                        event.target.value = '';
                      }}
                    />
                  </label>
                </div>
              </section>

              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h3>Histórico de alterações</h3>
                    <p>Últimas alterações registradas pelo sistema.</p>
                  </div>
                </div>

                {auditLogs.length === 0 ? (
                  <p className="muted">Nenhuma alteração registrada.</p>
                ) : (
                  <div className="audit-list">
                    {auditLogs.slice(0, 15).map((log) => (
                      <div key={log.id}>
                        <strong>{log.action}</strong>
                        <span>{log.details}</span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </main>
      </div>
    </div>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <TimeProvider>
        <LayerTimeWorkspace />
      </TimeProvider>
    </ErrorBoundary>
  );
}

export default App;