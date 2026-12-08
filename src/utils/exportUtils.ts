import { TimeEntry } from '../types';
import { formatDuration, formatSignedMinutes } from './timeCalc';

export function exportEntriesToCSV(entries: TimeEntry[], filename = 'layer-time-relatorio.csv') {
  const headers = [
    'Data',
    'Tipo',
    'Periodos',
    'Horas Trabalhadas',
    'Intervalo',
    'Jornada Prevista',
    'Saldo do Dia',
    'Observacoes',
  ];

  const typeMap: Record<string, string> = {
    work: 'Trabalho',
    day_off: 'Folga',
    holiday: 'Feriado',
    vacation: 'Ferias',
  };

  const rows = entries.map((e) => {
    const periodsStr = e.periods
      .map((p) => `${p.start}-${p.end}${p.breakStart ? ` (Int: ${p.breakStart}-${p.breakEnd})` : ''}`)
      .join(' | ');

    return [
      e.workDate,
      typeMap[e.dayType] || e.dayType,
      `"${periodsStr}"`,
      formatDuration(e.workedMinutes),
      formatDuration(e.breakMinutes),
      formatDuration(e.expectedMinutes),
      formatSignedMinutes(e.balanceMinutes),
      `"${(e.notes || '').replace(/"/g, '""')}"`,
    ].join(';');
  });

  const csvContent = '\uFEFF' + [headers.join(';'), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
