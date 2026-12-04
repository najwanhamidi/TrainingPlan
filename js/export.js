/* Exports: calendar (.ics), spreadsheet (.csv), plain text, and the whole
 * configuration as JSON so a plan can be reloaded or moved between devices. */
(function (root) {
  'use strict';
  const U = root.U;

  function download(name, mime, text) {
    const blob = new Blob([text], { type: mime + ';charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  function pad(n) { return String(n).padStart(2, '0'); }

  function icsEscape(s) {
    return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  }
  function fold(line) {
    const out = [];
    let s = line;
    while (s.length > 73) { out.push((out.length ? ' ' : '') + s.slice(0, 73)); s = s.slice(73); }
    out.push((out.length ? ' ' : '') + s);
    return out.join('\r\n');
  }

  function sessionText(s, includeSegments) {
    const lines = [];
    lines.push(s.stimulusLabel + (s.family ? ' · ' + s.family : ''));
    if (s.src) lines.push('Source: ' + s.src);
    if (s.why) lines.push('');
    if (s.why) lines.push(s.why);
    if (s.dose) {
      lines.push('');
      lines.push('Dose: ' + s.dose.value + ' ' + s.dose.unit + ' (effective range ' + s.dose.band[0] + '–' + s.dose.band[2] + ', optimum ' + s.dose.band[1] + ') — ' + s.dose.verdict);
      lines.push(s.dose.advice);
    }
    if (includeSegments && s.segments && s.segments.length) {
      lines.push('');
      lines.push('Session:');
      s.segments.forEach((g) => {
        if (g.phase === 'LBL') { lines.push('  — ' + g.text); return; }
        let t = '  [' + g.phase + '] ' + g.text + ' · ' + (g.min ? root.Library.fmtMin(g.min) : '') + ' · ' + g.pace;
        if (g.hr && g.hr !== '–') t += ' · ' + g.hr;
        lines.push(t);
        if (g.rec) lines.push('        Recovery: ' + g.rec.label + ' — ' + g.rec.allow);
      });
    }
    if (s.recoveryModes && s.recoveryModes.length) {
      lines.push('');
      lines.push('Recovery modality:');
      s.recoveryModes.forEach((m) => lines.push('  ' + m.label + ': ' + m.allow + ' (' + m.why + ')'));
    }
    return lines.join('\n');
  }

  function toICS(plan, state) {
    const now = new Date();
    const stamp = now.getUTCFullYear() + pad(now.getUTCMonth() + 1) + pad(now.getUTCDate()) + 'T' + pad(now.getUTCHours()) + pad(now.getUTCMinutes()) + pad(now.getUTCSeconds()) + 'Z';
    const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Evergreen Run Planner//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      'X-WR-CALNAME:' + icsEscape(plan.method.short + ' training plan')];
    let n = 0;
    plan.weeks.forEach((w) => {
      w.days.forEach((d) => {
        d.sessions.forEach((s) => {
          if (!s.totalMin && !s.rest) return;
          n++;
          const dt = d.iso.replace(/-/g, '');
          const title = (s.when ? s.when + ' — ' : '') + s.title;
          let desc = sessionText(s, true);
          if (d.strength) desc += '\n\nStrength: ' + d.strength.title + '\n  ' + d.strength.items.join('\n  ');
          if (d.addon) desc += '\n\nAdd-on: ' + d.addon.text;
          L.push('BEGIN:VEVENT');
          L.push('UID:erp-' + d.iso + '-' + n + '@evergreen');
          L.push('DTSTAMP:' + stamp);
          L.push('DTSTART;VALUE=DATE:' + dt);
          L.push('DTEND;VALUE=DATE:' + U.addDays(d.iso, 1).replace(/-/g, ''));
          L.push(fold('SUMMARY:' + icsEscape(title + (s.totalMin ? ' (' + s.totalMin + ' min)' : ''))));
          L.push(fold('DESCRIPTION:' + icsEscape(desc)));
          L.push('CATEGORIES:' + icsEscape(s.family || 'Running'));
          L.push('END:VEVENT');
        });
      });
    });
    L.push('END:VCALENDAR');
    return L.join('\r\n');
  }

  function csvCell(v) {
    const s = v == null ? '' : String(v);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function toCSV(plan, state, zones) {
    const rows = [[
      'Date', 'Day', 'Week', 'Week label', 'Load', 'Role', 'Slot', 'Session', 'Stimulus', 'Family',
      'Total min', 'Est ' + (state.unit === 'mi' ? 'mi' : 'km'), 'Quality min', 'Dose', 'Dose verdict',
      'Easy min', 'Moderate min', 'Hard min', 'Recovery modality', 'Source', 'Structure'
    ]];
    plan.weeks.forEach((w) => {
      w.days.forEach((d) => {
        d.sessions.forEach((s) => {
          const struct = (s.segments || []).filter((g) => g.phase !== 'LBL')
            .map((g) => g.phase + ' ' + root.Library.fmtMin(g.min) + ' @ ' + g.pace).join(' | ');
          rows.push([
            d.iso, U.DAY_SHORT[d.dow], w.index + 1, w.label, w.load.label || w.load.kind, d.role, s.when || '',
            s.title, s.stimulusLabel, s.family,
            s.totalMin, state.unit === 'mi' ? U.round1(s.estKm / 1.609344) : s.estKm, s.quality,
            s.dose ? s.dose.value + ' ' + s.dose.unit : '', s.dose ? s.dose.verdict : '',
            Math.round(s.split ? s.split.easy : 0), Math.round(s.split ? s.split.mod : 0), Math.round(s.split ? s.split.hard : 0),
            (s.recoveryModes || []).map((m) => m.label).join('; '), s.src, struct
          ]);
        });
      });
    });
    return rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
  }

  function toText(plan, state, zones) {
    const L = [];
    L.push('EVERGREEN RUN PLANNER');
    L.push('='.repeat(60));
    L.push('Method: ' + plan.method.name);
    L.push('Mode: ' + (plan.mode === 'race' ? 'Target race on ' + U.fmtDate(plan.raceISO) + ' (' + (plan.race ? plan.race.label : '') + '), ' + plan.taperDays + '-day taper' : 'Continuous, ' + plan.totalWeeks + ' weeks'));
    L.push('Pace source: ' + zones.paceLabel + '   HR source: ' + zones.hrLabel + ' (LTHR ' + zones.lthr + ')');
    L.push('Conditions: ' + zones.weather.label);
    L.push('');
    L.push('TRAINING ZONES');
    L.push('-'.repeat(60));
    zones.keys.forEach((k) => {
      const z = zones.zones[k];
      L.push('  ' + z.label.padEnd(26) + U.fmtPaceRange(z.pace, state.unit, true).padEnd(18) + (z.hr ? U.fmtHrRange(z.hr, true) : ''));
    });
    L.push('');
    plan.weeks.forEach((w) => {
      const s = plan.summary.perWeek[w.index];
      L.push('');
      L.push('WEEK ' + (w.index + 1) + ' — ' + w.label + '   ' + U.fmtDate(w.startISO) + '   ' +
        (state.unit === 'mi' ? U.round1(s.km / 1.609344) + ' mi' : s.km + ' km') + ' / ' + U.fmtDuration(s.min) +
        (w.load.label ? '   [' + w.load.label + ']' : ''));
      if (w.note) L.push('  ' + w.note);
      L.push('-'.repeat(60));
      w.days.forEach((d) => {
        d.sessions.forEach((ss) => {
          L.push('  ' + U.DAY_SHORT[d.dow] + ' ' + U.fmtDate(d.iso, 'short').padEnd(8) + (ss.when ? '[' + ss.when + '] ' : '') + ss.title +
            (ss.totalMin ? '  (' + ss.totalMin + ' min)' : ''));
          (ss.segments || []).forEach((g) => {
            if (g.phase === 'LBL') { L.push('        -- ' + g.text); return; }
            L.push('        ' + g.phase.padEnd(5) + root.Library.fmtMin(g.min).padEnd(9) + g.text.slice(0, 44).padEnd(46) + g.pace + (g.hr && g.hr !== '–' ? '   ' + g.hr : ''));
            if (g.rec) L.push('              recovery: ' + g.rec.label + ' — ' + g.rec.allow);
          });
          if (ss.dose) L.push('        dose: ' + ss.dose.value + ' ' + ss.dose.unit + ' (' + ss.dose.verdict + '; range ' + ss.dose.band[0] + '–' + ss.dose.band[2] + ', optimum ' + ss.dose.band[1] + ')');
        });
        if (d.strength) L.push('        strength: ' + d.strength.title);
        if (d.addon) L.push('        add-on: ' + d.addon.text);
      });
    });
    return L.join('\n');
  }

  function toJSON(state) {
    return JSON.stringify({ app: 'evergreen-run-planner', version: 2, savedAt: new Date().toISOString(), state }, null, 2);
  }

  const API = {
    download, toICS, toCSV, toText, toJSON, sessionText,
    saveICS: (p, s) => download('training-plan.ics', 'text/calendar', toICS(p, s)),
    saveCSV: (p, s, z) => download('training-plan.csv', 'text/csv', toCSV(p, s, z)),
    saveText: (p, s, z) => download('training-plan.txt', 'text/plain', toText(p, s, z)),
    saveJSON: (s) => download('training-plan-settings.json', 'application/json', toJSON(s))
  };
  root.Exporter = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
