// Exporters: RFC 5545 .ics Calendar, .csv Spreadsheet, and .json Profile Backup

import { kmToDisplayDist } from './physiology.js';
import { addDaysISO } from './physiology.js';
import { getMethodMeta } from './methods.js';

function escapeICS(text) {
  return String(text || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function foldICSLine(line) {
  const maxBytes = 72;
  if (line.length <= maxBytes) return line;
  const parts = [];
  let i = 0;
  while (i < line.length) {
    parts.push((i === 0 ? '' : ' ') + line.slice(i, i + maxBytes));
    i += maxBytes;
  }
  return parts.join('\r\n');
}

export function exportToICS(plan, state) {
  const unit = state.unit || 'km';
  const methodMeta = getMethodMeta(state.method);
  const stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Evergreen Run Planner//Training Schedule//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeICS(methodMeta.shortName + ' Training Plan')}`
  ];

  for (const day of plan.days) {
    const w = day.workout;
    const dtStart = day.dateISO.replace(/-/g, '');
    const dtEnd = addDaysISO(day.dateISO, 1).replace(/-/g, '');
    const dispDist = kmToDisplayDist(w.estKm, unit).toFixed(1);

    const summary = w.type === 'rest'
      ? `Rest Day`
      : `${w.title} (${dispDist} ${unit} / ${w.totalMin}m)`;

    const descParts = [
      `Method: ${methodMeta.name}`,
      `Badge: ${w.badge}`,
      w.type === 'rest' ? '' : `Est. Volume: ${dispDist} ${unit} (${w.totalMin} min)`,
      ''
    ];

    if (w.segments && w.segments.length > 0) {
      descParts.push('Workout Breakdown:');
      for (const seg of w.segments) {
        const recRule = seg.recoveryMode ? ` | Recovery Rule: ${seg.recoveryMode.label}` : '';
        descParts.push(`- [${seg.phase}] ${seg.text} | Pace: ${seg.paceRange} | HR: ${seg.hrRange}${recRule}`);
      }
      descParts.push('');
    }
    if (w.strengthAddon) {
      descParts.push(`${w.strengthAddon.title}:`);
      for (const item of w.strengthAddon.items) descParts.push(`- ${item}`);
      descParts.push('');
    }
    if (w.doseCheck) {
      descParts.push(`Dose Check: ${w.doseCheck.label} (${w.doseCheck.metricValue} ${w.doseCheck.metricUnit}; Recommended ${w.doseCheck.rangeText})`);
    }
    if (w.fuelingNote) descParts.push(`Fueling: ${w.fuelingNote}`);
    if (w.coachingTip) descParts.push(`Tip: ${w.coachingTip}`);
    if (day.ratchetNote) descParts.push(`Checkpoint: ${day.ratchetNote}`);
    if (day.options && day.options.length > 1) {
      const alts = day.options.filter((o) => o.optionId !== w.optionId).map((o) => o.title);
      if (alts.length > 0) descParts.push(`Alternatives: ${alts.join(' | ')}`);
    }

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:erp-${day.dateISO}-${state.method}@evergreenrunplanner`);
    lines.push(`DTSTAMP:${stamp}`);
    lines.push(`DTSTART;VALUE=DATE:${dtStart}`);
    lines.push(`DTEND;VALUE=DATE:${dtEnd}`);
    lines.push(foldICSLine(`SUMMARY:${escapeICS(summary)}`));
    lines.push(foldICSLine(`DESCRIPTION:${escapeICS(descParts.filter((x) => x !== null).join('\n'))}`));
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

function csvCell(val) {
  const str = String(val ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportToCSV(plan, state) {
  const unit = state.unit || 'km';
  const logs = state.workoutLogs || {};
  const header = [
    'Date',
    'Day',
    'Week',
    'Phase',
    'Stimulus',
    'Workout',
    `Est_${unit}`,
    'Est_min',
    'Main_Set',
    'Target_Pace',
    'Target_HR',
    'Recovery_Rule',
    'Dose_Check',
    'Strength',
    'Alternatives',
    'Completed',
    'Actual_HR',
    'Notes'
  ];

  const rows = [header.map(csvCell).join(',')];

  for (const day of plan.days) {
    const wk = plan.weeks.find((w) => w.weekIndex === day.weekIndex);
    const w = day.workout;
    const mainSegs = (w.segments || []).filter((s) => s.phase === 'MAIN' || s.phase === 'RACE');
    const mainSeg = mainSegs[0] || (w.segments && w.segments[0]) || null;
    const recRules = (w.segments || [])
      .filter((s) => s.recoveryMode)
      .map((s) => s.recoveryMode.label);
    const doseSummary = w.doseCheck
      ? `${w.doseCheck.label} (${w.doseCheck.metricValue} ${w.doseCheck.metricUnit}; Rec ${w.doseCheck.rangeText})`
      : '-';
    const dispDist = kmToDisplayDist(w.estKm, unit).toFixed(1);
    const log = logs[day.dateISO] || {};
    const alts = (day.options || []).filter((o) => o.optionId !== w.optionId).map((o) => o.title).join(' | ');

    rows.push([
      day.dateISO,
      day.dayName,
      wk ? wk.weekNumber : day.weekIndex + 1,
      day.isRaceDay ? 'Race Day' : day.isTaperDay ? `Taper (D-${day.daysOut})` : (wk ? wk.phase : ''),
      w.stimulusTag || '',
      w.title,
      dispDist,
      w.totalMin,
      mainSegs.map((s) => s.text).join(' + ') || 'Rest',
      mainSeg ? mainSeg.paceRange : '-',
      mainSeg ? mainSeg.hrRange : '-',
      recRules.length ? [...new Set(recRules)].join(' ; ') : '-',
      doseSummary,
      w.strengthAddon ? w.strengthAddon.title : 'None',
      alts,
      log.completed ? 'Yes' : 'No',
      log.actualHr || '',
      log.notes || ''
    ].map(csvCell).join(','));
  }

  return rows.join('\r\n');
}

export function exportConfigJSON(state) {
  return JSON.stringify({
    app: 'EvergreenRunPlanner',
    exportedAt: new Date().toISOString(),
    state
  }, null, 2);
}

export function parseImportedConfigJSON(text, defaultState) {
  const parsed = JSON.parse(text);
  const candidate = parsed && parsed.state ? parsed.state : parsed;
  if (!candidate || typeof candidate !== 'object' || !candidate.method) {
    throw new Error('Invalid Evergreen Run Planner backup JSON.');
  }
  return { ...defaultState, ...candidate };
}
