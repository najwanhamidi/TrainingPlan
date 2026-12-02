// Main Application Controller

import {
  HR_ZONE_META,
  PACE_ZONE_META,
  RACE_DISTANCES,
  WEATHER_CONDITIONS,
  addDaysISO,
  clamp,
  createDefaultState,
  formatDuration,
  formatHrRange,
  formatMinutesReadable,
  formatPace,
  formatPaceRange,
  getSuggestedTaperDays,
  kmToDisplayDist,
  parsePaceToSecPerKm,
  resolveHrZones,
  resolvePaces,
  seedManualHrFromLthr,
  seedManualPacesFromRace,
  todayISO
} from './physiology.js';
import { METHOD_DEFINITIONS, getMethodMeta } from './methods.js';
import { addMonthsEndISO, formatReadableDate, formatShortDate, generateTrainingPlan } from './scheduler.js';
import { downloadFile, isDesktopMode, loadPersistedState, probeDesktopServer, savePersistedState } from './storage.js';
import { exportConfigJSON, exportToCSV, exportToICS, parseImportedConfigJSON } from './exporters.js';
import { renderIntensitySvgChart, renderVolumeSvgChart } from './charts.js';

let state = createDefaultState();
let currentPlan = null;
let activeTab = 'calendar';
let activeFilter = 'all';
let selectedDateISO = null;

const $ = (id) => document.getElementById(id);

function showToast(msg) {
  const container = $('toast-container');
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  container.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function applyTheme() {
  document.documentElement.setAttribute('data-theme', state.theme || 'dark');
  $('theme-toggle-btn').textContent = state.theme === 'light' ? '🌙' : '☀️';
}

function renderMethodCards() {
  const container = $('method-cards');
  container.innerHTML = METHOD_DEFINITIONS.map((m) => {
    const active = m.id === state.method ? 'active' : '';
    return `
      <button type="button" class="method-option ${active}" data-method="${m.id}">
        <div class="method-opt-top">
          <span class="method-opt-name">${escapeHtml(m.shortName)}</span>
          <span class="method-opt-tag">${escapeHtml(m.tag)}</span>
        </div>
        <div class="method-opt-desc">${escapeHtml(m.bestFor)}</div>
      </button>
    `;
  }).join('');

  container.querySelectorAll('.method-option').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.method = btn.dataset.method;
      persistAndRender();
    });
  });

  $('nsa-plus-options').classList.toggle('hidden', state.method !== 'nsa_plus');
  $('pure-nsa-options').classList.toggle('hidden', state.method !== 'pure_nsa');
  $('ceiling-variant-select').value = state.ceilingVariant || 'alternate';
  $('nsa-biweekly-durability').checked = Boolean(state.nsaBiweeklyDurability);
  $('exclude-hills-toggle').checked = Boolean(state.excludeHills);
  $('include-strength-toggle').checked = Boolean(state.includeStrength);

  const flat = Boolean(state.excludeHills);
  $('ceiling-opt-alt').textContent = flat
    ? 'Alternate (30/15s ↔ Flat X-Factor Combo)'
    : 'Alternate (30/15s ↔ Bakken Hills)';
  $('ceiling-opt-hills').textContent = flat
    ? 'Flat X-Factor Combo (Sub-T + 40s Reps)'
    : 'Bakken X-Factor Combo Hills';
}

function renderHrControls() {
  const isManual = state.hrMode === 'manual';
  $('hr-mode-lthr').classList.toggle('active', !isManual);
  $('hr-mode-manual').classList.toggle('active', isManual);
  $('hr-lthr-box').classList.toggle('hidden', isManual);
  $('hr-manual-box').classList.toggle('hidden', !isManual);

  $('lthr-input').value = state.lthr;
  const zones = resolveHrZones(state);
  $('hr-quick-summary').textContent = `Easy ≤${zones.easy.cap} · Sub-T <${zones.subTShort.cap}`;

  if (isManual) {
    const editor = $('manual-hr-editor');
    editor.innerHTML = HR_ZONE_META.map((meta) => {
      const z = (state.manualHrZones && state.manualHrZones[meta.key]) || zones[meta.key];
      return `
        <div class="manual-row">
          <span class="manual-row-lbl" title="${escapeHtml(meta.label)}">${escapeHtml(meta.label.split('(')[0].trim())}</span>
          <input type="number" class="input hr-edit" data-key="${meta.key}" data-field="min" value="${z.min}" min="80" max="220" title="Min bpm" />
          <input type="number" class="input hr-edit" data-key="${meta.key}" data-field="max" value="${z.max}" min="80" max="220" title="Max bpm" />
          <input type="number" class="input hr-edit" data-key="${meta.key}" data-field="cap" value="${z.cap}" min="80" max="220" title="Cap bpm" />
        </div>
      `;
    }).join('');

    editor.querySelectorAll('.hr-edit').forEach((inp) => {
      inp.addEventListener('change', () => {
        const key = inp.dataset.key;
        const field = inp.dataset.field;
        const val = clamp(Math.round(Number(inp.value) || 140), 80, 220);
        if (!state.manualHrZones) state.manualHrZones = seedManualHrFromLthr(state.lthr);
        state.manualHrZones[key] = { ...state.manualHrZones[key], [field]: val };
        persistAndRender();
      });
    });
  }
}

function renderPaceControls() {
  const isManual = state.paceMode === 'manual';
  $('pace-mode-race').classList.toggle('active', !isManual);
  $('pace-mode-manual').classList.toggle('active', isManual);
  $('pace-race-box').classList.toggle('hidden', isManual);
  $('pace-manual-box').classList.toggle('hidden', !isManual);

  $('race-dist-select').value = String(state.raceDistanceKm);
  const totalSec = Math.max(60, Math.round(state.raceTimeSec || 1140));
  $('race-hrs').value = Math.floor(totalSec / 3600);
  $('race-mins').value = Math.floor((totalSec % 3600) / 60);
  $('race-secs').value = totalSec % 60;

  const { vdot, paces, weatherFactor } = resolvePaces(state);
  const unit = state.unit || 'km';
  $('weather-select').value = state.weatherCondition || 'ideal';
  $('header-vdot-pill').textContent = weatherFactor > 1
    ? `VDOT ${vdot.toFixed(1)} · +${Math.round((weatherFactor - 1) * 100)}% Heat`
    : `VDOT ${vdot.toFixed(1)}`;
  $('pace-quick-summary').textContent = `Easy ${formatPaceRange(paces.easy, unit)} · Sub-T ${formatPace(paces.subTMed.fast, unit, false)}–${formatPace(paces.subTMed.slow, unit)}`;
  $('manual-pace-unit-lbl').textContent = `per ${unit}`;

  if (isManual) {
    const editor = $('manual-pace-editor');
    editor.innerHTML = PACE_ZONE_META.map((meta) => {
      const p = (state.manualPaces && state.manualPaces[meta.key]) || paces[meta.key];
      return `
        <div class="manual-row pace-row">
          <span class="manual-row-lbl" title="${escapeHtml(meta.label)}">${escapeHtml(meta.label.split('(')[0].trim())}</span>
          <input type="text" class="input pace-edit" data-key="${meta.key}" data-field="fast" value="${formatPace(p.fast, unit, false)}" title="Fast bound (mm:ss)" />
          <input type="text" class="input pace-edit" data-key="${meta.key}" data-field="slow" value="${formatPace(p.slow, unit, false)}" title="Slow bound (mm:ss)" />
        </div>
      `;
    }).join('');

    editor.querySelectorAll('.pace-edit').forEach((inp) => {
      inp.addEventListener('change', () => {
        const parsed = parsePaceToSecPerKm(inp.value, state.unit || 'km');
        if (!parsed) {
          showToast('Enter pace as mm:ss (e.g. 4:10)');
          renderPaceControls();
          return;
        }
        const key = inp.dataset.key;
        const field = inp.dataset.field;
        if (!state.manualPaces) state.manualPaces = seedManualPacesFromRace(state.raceDistanceKm, state.raceTimeSec);
        state.manualPaces[key] = { ...state.manualPaces[key], [field]: parsed };
        persistAndRender();
      });
    });
  }
}

function renderModeAndScheduleControls() {
  const isRace = state.planMode === 'race';
  $('mode-continuous-btn').classList.toggle('active', !isRace);
  $('mode-race-btn').classList.toggle('active', isRace);
  $('continuous-mode-box').classList.toggle('hidden', isRace);
  $('race-mode-box').classList.toggle('hidden', !isRace);

  $('start-date-input').value = state.startDate;
  $('duration-val-input').value = state.durationValue;
  $('duration-unit-select').value = state.durationUnit;
  $('duration-val-input').max = state.durationUnit === 'months' ? '12' : '52';

  $('race-date-input').value = state.raceDate;
  $('target-race-dist-select').value = state.targetRaceDistId;

  const isCustomTaper = state.taperMode === 'custom';
  $('taper-suggested-btn').classList.toggle('active', !isCustomTaper);
  $('taper-custom-btn').classList.toggle('active', isCustomTaper);
  $('taper-custom-box').classList.toggle('hidden', !isCustomTaper);
  $('custom-taper-days').value = state.customTaperDays;

  const suggestedDays = getSuggestedTaperDays(state.targetRaceDistId);
  $('taper-info-box').textContent = isCustomTaper
    ? `Custom exponential taper: ${state.customTaperDays} days (preserves intensity & frequency, drops volume).`
    : `Suggested exponential taper for ${state.targetRaceDistId}: ${suggestedDays} days leading into Race Day.`;

  $('deload-select').value = String(state.deloadEvery);
  $('rest-day-select').value = String(state.restDay);
  $('longrun-day-select').value = String(state.longRunDay);
  $('weekday-min-input').value = state.weekdayMin;
  $('longrun-min-input').value = state.longRunMin;

  $('unit-km-btn').classList.toggle('active', state.unit !== 'mi');
  $('unit-mi-btn').classList.toggle('active', state.unit === 'mi');
  $('filter-taper-btn').classList.toggle('hidden', !isRace);
}

function renderSummaryStrips(plan) {
  const unit = state.unit || 'km';
  const noticesEl = $('notices-banner');
  if (plan.notices.length > 0) {
    noticesEl.textContent = plan.notices.join(' ');
    noticesEl.classList.remove('hidden');
  } else {
    noticesEl.classList.add('hidden');
  }

  const logs = state.workoutLogs || {};
  const runnableDays = plan.days.filter((d) => d.workout.type !== 'rest');
  const completedCount = runnableDays.filter((d) => logs[d.dateISO] && logs[d.dateISO].completed).length;

  const avgDist = kmToDisplayDist(plan.summary.avgWeeklyKm, unit).toFixed(1);
  const totalDist = kmToDisplayDist(plan.summary.totalKm, unit).toFixed(0);
  const ip = plan.summary.intensityPct;

  const modeTitle = state.planMode === 'race'
    ? `Target: ${plan.targetRaceDist.id} (${plan.effectiveTaperDays}d taper)`
    : `Continuous (${plan.totalWeeks} weeks)`;

  $('kpi-strip').innerHTML = `
    <div class="kpi-card">
      <div class="kpi-label">Plan Horizon</div>
      <div class="kpi-value">${plan.totalDays} Days</div>
      <div class="kpi-sub">${formatShortDate(plan.startDate)} → ${formatShortDate(plan.endDate)} · ${modeTitle}</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Avg Weekly Volume</div>
      <div class="kpi-value">${avgDist} ${unit}/wk</div>
      <div class="kpi-sub">${formatMinutesReadable(plan.summary.avgWeeklyMin)}/wk · Total ${totalDist} ${unit}</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Intensity Split (TID)</div>
      <div class="kpi-value">${ip.z1}% Easy / ${ip.z3_subT + ip.z4_ceiling}% Q</div>
      <div class="kpi-sub">Z1 ${ip.z1}% · MP ${ip.z2_mp}% · Sub-T ${ip.z3_subT}% · Ceil ${ip.z4_ceiling}%</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Completed Workouts</div>
      <div class="kpi-value">${completedCount} / ${runnableDays.length}</div>
      <div class="kpi-sub">${runnableDays.length ? Math.round((completedCount / runnableDays.length) * 100) : 0}% logged across plan</div>
    </div>
  `;

  const predEntries = [
    ['5K', plan.predictions['5K'], 5],
    ['10K', plan.predictions['10K'], 10],
    ['15K', plan.predictions['15K'], 15],
    ['Half Marathon', plan.predictions['HM'], 21.0975],
    ['Marathon', plan.predictions['M'], 42.195]
  ];

  $('predictions-strip').innerHTML = `
    <span class="pred-title">VDOT ${plan.vdot.toFixed(1)} Race Equivalents:</span>
    ${predEntries.map(([name, sec, km]) => `
      <span class="pred-chip">
        <span>${name}</span>
        <strong>${formatDuration(sec)}</strong>
        <span class="hint-text">(${formatPace(sec / km, unit)})</span>
      </span>
    `).join('')}
  `;
}

function renderCalendarTab(plan) {
  const unit = state.unit || 'km';
  const logs = state.workoutLogs || {};

  // Populate week jump selector & Reset Swaps visibility
  const jumpSel = $('jump-week-select');
  jumpSel.innerHTML = plan.weeks
    .map((wk) => `<option value="week-${wk.weekNumber}">W${wk.weekNumber} (${formatShortDate(wk.startISO)})</option>`)
    .join('');

  const swapCount = Object.keys(state.selectedAlternatives || {}).length;
  const dateRepCount = Object.keys(state.customRepsByDate || {}).reduce((acc, d) => acc + Object.keys(state.customRepsByDate[d] || {}).length, 0);
  const globalRepCount = Object.keys(state.globalRepOverrides || {}).length;
  const customCount = swapCount + dateRepCount + globalRepCount;
  const resetSwapsBtn = $('reset-swaps-btn');
  resetSwapsBtn.classList.toggle('hidden', customCount === 0);
  if (customCount > 0) {
    resetSwapsBtn.textContent = `Reset Custom (${customCount})`;
  }

  const weeksHtml = plan.weeks.map((wk) => {
    const visibleSlots = wk.slots.map((day, idx) => {
      if (!day) {
        return `<div class="day-tile empty-slot"><div class="day-top"><span>${['Mon','Tue','Wed','Thu','Fri','Sat','Sun'][idx]}</span></div></div>`;
      }
      const w = day.workout;
      const log = logs[day.dateISO] || {};
      const isCompleted = Boolean(log.completed);

      // Apply filter visibility inside card
      let dimmed = false;
      if (activeFilter === 'quality' && (w.type === 'easy' || w.type === 'rest')) dimmed = true;
      if (activeFilter === 'taper' && !day.isTaperDay && !day.isRaceDay) dimmed = true;
      if (activeFilter === 'incomplete' && (isCompleted || w.type === 'rest')) dimmed = true;

      if (dimmed) return '';

      const dispDist = kmToDisplayDist(w.estKm, unit).toFixed(1);
      const hrDisplay = w.segments.find((s) => s.phase === 'MAIN' || s.phase === 'RACE')?.hrRange || '';

      return `
        <div class="day-tile type-${w.type} ${isCompleted ? 'completed' : ''}" data-date="${day.dateISO}">
          <div class="day-top">
            <span><strong>${day.dayName}</strong> ${formatShortDate(day.dateISO)}</span>
            ${w.type !== 'rest' ? `<input type="checkbox" class="day-check" data-check-date="${day.dateISO}" ${isCompleted ? 'checked' : ''} title="Mark completed" />` : ''}
          </div>
          <span class="day-badge">${escapeHtml(w.badge)}</span>
          <div class="day-title">${escapeHtml(w.title)}</div>
          <div class="day-extras">
            ${w.strengthAddon ? '<span>💪 Strength</span>' : ''}
            ${day.ratchetNote ? '<span>📈 Ratchet</span>' : ''}
            ${day.daysOut !== null && day.daysOut > 0 && day.isTaperDay ? `<span>D-${day.daysOut}</span>` : ''}
            ${day.isAlternativeActive ? '<span class="alt-pill-mini">🔄 Alt</span>' : ''}
            ${w.repConfig && w.repConfig.isCustom ? `<span class="rep-pill-mini" title="${w.repConfig.scope === 'global' ? 'Globally customized reps' : 'Date-customized reps'}">✏️ ${w.repConfig.reps}×</span>` : ''}
            ${w.doseCheck && w.doseCheck.status !== 'optimal' ? `<span class="dose-pill-mini dose-${escapeHtml(w.doseCheck.status)}" title="${escapeHtml(w.doseCheck.label)} (${escapeHtml(w.doseCheck.rangeText)})">⚖️ ${escapeHtml(w.doseCheck.status)}</span>` : ''}
            ${day.options && day.options.length > 1 ? `<span class="hint-text">${day.options.length} opts</span>` : ''}
          </div>
          <div class="day-metrics">
            <span>${w.type === 'rest' ? 'Off' : `${dispDist} ${unit}`}</span>
            <span>${w.type === 'rest' ? 'Recovery' : `${w.totalMin}m`}</span>
          </div>
          ${hrDisplay && w.type !== 'rest' ? `<div class="hint-text" style="font-size:10px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(hrDisplay)}</div>` : ''}
        </div>
      `;
    }).join('');

    if (!visibleSlots.trim()) return '';

    const wkDist = kmToDisplayDist(wk.totalKm, unit).toFixed(1);
    const im = wk.intensityMinutes;

    return `
      <article class="week-card phase-${wk.phaseType}" id="week-${wk.weekNumber}">
        <div class="week-header">
          <div class="week-title-wrap">
            <span class="week-num">Week ${wk.weekNumber}</span>
            <span class="week-dates">${formatShortDate(wk.startISO)} – ${formatShortDate(wk.endISO)}</span>
            <span class="phase-badge ${wk.phaseType}">${escapeHtml(wk.phase)}</span>
          </div>
          <div class="week-stats">
            <span><strong>${wkDist} ${unit}</strong></span>
            <span><strong>${formatMinutesReadable(wk.totalMin)}</strong></span>
            <span class="hint-text">Z1 ${im.z1}m · MP ${im.z2_mp}m · Sub-T ${im.z3_subT}m · Ceil ${im.z4_ceiling}m</span>
          </div>
        </div>
        <div class="week-grid">${visibleSlots}</div>
      </article>
    `;
  }).join('');

  $('weeks-container').innerHTML = weeksHtml || '<div class="card-box">No workouts match the selected filter.</div>';

  // Wire tile click & checkboxes
  $('weeks-container').querySelectorAll('.day-check').forEach((chk) => {
    chk.addEventListener('click', (e) => e.stopPropagation());
    chk.addEventListener('change', () => {
      const iso = chk.dataset.checkDate;
      if (!state.workoutLogs) state.workoutLogs = {};
      const prev = state.workoutLogs[iso] || {};
      state.workoutLogs[iso] = { ...prev, completed: chk.checked };
      persistAndRender();
    });
  });

  $('weeks-container').querySelectorAll('.day-tile[data-date]').forEach((tile) => {
    tile.addEventListener('click', () => openWorkoutModal(tile.dataset.date));
  });
}

function renderZonesTab(plan) {
  const unit = state.unit || 'km';
  const hrZones = plan.hrZones;
  const paces = plan.paces;

  const paceRows = PACE_ZONE_META.map((meta) => {
    const p = paces[meta.key];
    const hrKey = meta.key === 'strides' ? 'ceiling' : meta.key;
    const h = hrZones[hrKey];
    const hrTxt = meta.key === 'strides' ? 'Alactic (ignore HR lag)' : formatHrRange(h, true);
    return `
      <tr>
        <td><span class="color-dot" style="background:${h ? h.color : '#38bdf8'}"></span><strong>${escapeHtml(meta.label)}</strong></td>
        <td><strong>${formatPaceRange(p, unit, true)}</strong></td>
        <td>${escapeHtml(hrTxt)}</td>
        <td class="hint-text">${escapeHtml(meta.role)}</td>
      </tr>
    `;
  }).join('');

  const wInfo = WEATHER_CONDITIONS.find((x) => x.id === (state.weatherCondition || 'ideal'));
  const weatherBanner = plan.weatherFactor > 1 && wInfo
    ? `<div class="callout-box mb-8"><strong>🌡️ ${escapeHtml(wInfo.label)}:</strong> ${escapeHtml(wInfo.note)}</div>`
    : '';

  $('zones-panel-content').innerHTML = `
    <div class="card-box">
      <h3>Master Training Paces &amp; Heart Rate Zones (${state.hrMode === 'manual' ? 'Manual HR' : `LTHR ${state.lthr} bpm`} · ${state.paceMode === 'manual' ? 'Manual Paces' : `VDOT ${plan.vdot.toFixed(1)}`})</h3>
      ${weatherBanner}
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Zone / Gear</th>
              <th>Target Pace (${unit})</th>
              <th>Heart Rate Target &amp; Cap</th>
              <th>Physiological Role</th>
            </tr>
          </thead>
          <tbody>${paceRows}</tbody>
        </table>
      </div>
    </div>

    <div class="card-box">
      <h3>Non-Periodized Auto-Progression &amp; Guardrails</h3>
      <div class="callout-box mb-8">
        <strong>1. HR Lag &amp; Heat Rule:</strong> Because HR lags 90–120s, pace governs Reps 1–2 while heart rate governs the back half. Never cross <strong>${hrZones.subTShort.cap} bpm</strong> on Sub-T reps (${hrZones.lt2.lthr} bpm LTHR ceiling). In heat/humidity, obey the HR cap and let pace slow 5–10 sec/${unit}.
      </div>
      <div class="callout-box ratchet mb-8">
        <strong>2. The Automatic Ratchet (Getting Faster Without Time Trials):</strong> Whenever Long Sub-T finishes with final-rep average HR <strong>≤ ${hrZones.subTLong.max - 5} bpm</strong> across 2 consecutive weeks in comparable weather, tighten all training paces by <strong>3–4 sec/${unit}</strong>.
      </div>
      <div class="callout-box fuel">
        <strong>3. Late-Race Armor &amp; Durability Fueling:</strong> Pair heavy low-rep strength + plyos after midweek quality runs (2×20m) and fuel <strong>60–80g carbs/hr</strong> on Durability Long Runs to preserve mechanical running economy past 90 minutes.
      </div>
    </div>
  `;
}

function renderAnalyticsTab(plan) {
  const unit = state.unit || 'km';
  const volSvg = renderVolumeSvgChart(plan, unit);
  const intSvg = renderIntensitySvgChart(plan);

  const weekRows = plan.weeks.map((wk) => {
    const im = wk.intensityMinutes;
    const tot = Math.max(1, im.z1 + im.z2_mp + im.z3_subT + im.z4_ceiling);
    const easyPct = Math.round((im.z1 / tot) * 100);
    return `
      <tr>
        <td>W${wk.weekNumber}</td>
        <td>${formatShortDate(wk.startISO)}</td>
        <td><span class="phase-badge ${wk.phaseType}">${escapeHtml(wk.phase)}</span></td>
        <td><strong>${kmToDisplayDist(wk.totalKm, unit).toFixed(1)} ${unit}</strong></td>
        <td>${formatMinutesReadable(wk.totalMin)}</td>
        <td>${im.z1}m (${easyPct}%)</td>
        <td>${im.z2_mp}m</td>
        <td>${im.z3_subT}m</td>
        <td>${im.z4_ceiling}m</td>
      </tr>
    `;
  }).join('');

  $('analytics-panel-content').innerHTML = `
    <div class="card-box">
      <h3>Weekly Volume &amp; Phase Curve (${unit.toUpperCase()})</h3>
      <div class="chart-scroll">${volSvg}</div>
      <div class="legend-row">
        <span class="legend-item"><span class="legend-swatch" style="background:#38bdf8"></span>Build / Evergreen</span>
        <span class="legend-item"><span class="legend-swatch" style="background:#94a3b8"></span>Micro-Deload</span>
        <span class="legend-item"><span class="legend-swatch" style="background:#f59e0b"></span>Taper</span>
        <span class="legend-item"><span class="legend-swatch" style="background:#ef4444"></span>Race Week</span>
      </div>
    </div>

    <div class="card-box">
      <h3>Weekly Intensity Distribution (Minutes in Zone)</h3>
      <div class="chart-scroll">${intSvg}</div>
      <div class="legend-row">
        <span class="legend-item"><span class="legend-swatch" style="background:#22c55e"></span>Easy Z1 (&lt;LT1)</span>
        <span class="legend-item"><span class="legend-swatch" style="background:#3b82f6"></span>Steady / Marathon Pace</span>
        <span class="legend-item"><span class="legend-swatch" style="background:#f59e0b"></span>Sub-T / LT2</span>
        <span class="legend-item"><span class="legend-swatch" style="background:#a855f7"></span>Ceiling / VO2max / Strides</span>
      </div>
    </div>

    <div class="card-box">
      <h3>Week-by-Week Breakdown</h3>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Week</th>
              <th>Start</th>
              <th>Phase</th>
              <th>Distance</th>
              <th>Duration</th>
              <th>Easy Z1</th>
              <th>MP / Steady</th>
              <th>Sub-T</th>
              <th>Ceiling</th>
            </tr>
          </thead>
          <tbody>${weekRows}</tbody>
        </table>
      </div>
    </div>
  `;
}

function renderGuideTab() {
  $('guide-panel-content').innerHTML = `
    <div class="guide-grid">
      ${METHOD_DEFINITIONS.map((m) => `
        <div class="guide-card ${m.id === state.method ? 'selected' : ''}">
          <div class="method-opt-top">
            <h3 style="margin:0;">${escapeHtml(m.name)}</h3>
            <span class="method-opt-tag">${escapeHtml(m.tag)}</span>
          </div>
          <div class="hint-text"><strong>Category:</strong> ${escapeHtml(m.category)}</div>
          <p style="margin:0;">${escapeHtml(m.summary)}</p>
          <div class="callout-box"><strong>Best For:</strong> ${escapeHtml(m.bestFor)}</div>
          <div class="hint-text"><strong>Research Basis:</strong> ${escapeHtml(m.research)}</div>
          <div class="hint-text"><strong>Quality Frequency:</strong> ${escapeHtml(m.qualityDaysPerWeek)}</div>
          <div class="mt-6">
            <button type="button" class="btn btn-sm ${m.id === state.method ? 'btn-primary' : 'btn-secondary'} guide-select-btn" data-method="${m.id}">
              ${m.id === state.method ? 'Active Method' : 'Switch to This Method'}
            </button>
          </div>
        </div>
      `).join('')}
    </div>
  `;

  $('guide-panel-content').querySelectorAll('.guide-select-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.method = btn.dataset.method;
      persistAndRender();
      switchTab('calendar');
    });
  });
}

function openWorkoutModal(dateISO) {
  const day = currentPlan.days.find((d) => d.dateISO === dateISO);
  if (!day) return;
  selectedDateISO = dateISO;

  const unit = state.unit || 'km';
  const w = day.workout;
  const log = (state.workoutLogs && state.workoutLogs[dateISO]) || {};

  $('modal-date-badge').textContent = `${day.dayFull} · ${formatReadableDate(dateISO)} · ${w.badge}`;
  $('modal-title').textContent = w.title;
  $('modal-subtitle').textContent = w.type === 'rest'
    ? w.subtitle
    : `${w.subtitle} · Est. ${kmToDisplayDist(w.estKm, unit).toFixed(1)} ${unit} (${w.totalMin} min)`;

  const segHtml = (w.segments || []).map((seg) => {
    const recBadge = seg.recoveryMode
      ? `<span class="rec-mode-badge rec-${escapeHtml(seg.recoveryMode.code)}" title="${escapeHtml(seg.recoveryMode.reason)}">${escapeHtml(seg.recoveryMode.short)}</span>`
      : '';
    const recReason = seg.recoveryMode
      ? `<div class="rec-mode-reason"><strong>${escapeHtml(seg.recoveryMode.label)}:</strong> ${escapeHtml(seg.recoveryMode.reason)}</div>`
      : '';
    return `
      <div class="segment-item">
        <div class="segment-top">
          <div><span class="segment-phase phase-${escapeHtml(seg.phase)}">${escapeHtml(seg.phase)}</span>${escapeHtml(seg.text)}${recBadge}</div>
          <span>${seg.durationMin} min</span>
        </div>
        <div class="segment-meta">
          <span><strong>Pace:</strong> ${escapeHtml(seg.paceRange)}</span>
          <span><strong>HR:</strong> ${escapeHtml(seg.hrRange)}</span>
          <span><strong>RPE:</strong> ${escapeHtml(seg.rpe)}</span>
        </div>
        ${recReason}
      </div>
    `;
  }).join('');

  const altHtml = (day.options && day.options.length > 1) ? `
    <div>
      <div class="alt-section-title">Same-Stimulus Alternatives (${day.options.length} Options · Equivalent Training Effect)</div>
      <div class="alt-list">
        ${day.options.map((opt, idx) => {
          const isActive = opt.optionId === day.activeOptionId;
          const optDist = opt.type === 'rest' && opt.totalMin === 0
            ? '0'
            : `${kmToDisplayDist(opt.estKm, unit).toFixed(1)} ${unit}`;
          return `
            <button type="button" class="alt-card ${isActive ? 'active' : ''}" data-alt-id="${escapeHtml(opt.optionId)}">
              <div class="alt-card-top">
                <span>${escapeHtml(opt.badge)}</span>
                <span class="alt-status-pill">${isActive ? 'Active' : (idx === 0 ? 'Default · Same Stimulus' : 'Swap · Same Stimulus')}</span>
              </div>
              <div class="alt-card-title">${escapeHtml(opt.title)}</div>
              <div class="hint-text">${opt.totalMin === 0 ? 'Rest Day' : `${optDist} · ${opt.totalMin} min`}</div>
              <div class="alt-card-why">${escapeHtml(opt.whyChoose || '')}</div>
            </button>
          `;
        }).join('')}
      </div>
    </div>
  ` : '';

  const rc = w.repConfig;
  const dc = w.doseCheck;
  const doseIcons = { optimal: '✅', light: '⬇️', aggressive: '⚠️', excessive: '🛑' };
  const repDoseHtml = (rc || dc) ? `
    <div class="rep-editor-box" id="rep-dose-editor">
      <div class="rep-editor-header">
        <strong>🔁 Repetition &amp; Dose Sufficiency</strong>
        ${dc ? `<span class="dose-verdict-pill dose-${escapeHtml(dc.status)}" id="modal-dose-verdict">${doseIcons[dc.status] || ''} ${escapeHtml(dc.label)} · ${dc.metricValue} ${escapeHtml(dc.metricUnit)} (Rec: ${escapeHtml(dc.rangeText)})</span>` : ''}
      </div>
      ${dc ? `<div class="hint-text">${escapeHtml(dc.rationale)}</div>` : ''}
      ${rc ? `
        <div class="rep-controls-row">
          <div class="rep-stepper">
            <button type="button" class="rep-btn" data-rep-target="reps" data-rep-delta="-1" aria-label="Decrease repetitions">−</button>
            <input type="number" id="modal-rep-input" class="input rep-num-input" min="${rc.minReps}" max="${rc.maxReps}" value="${rc.reps}" />
            <button type="button" class="rep-btn" data-rep-target="reps" data-rep-delta="1" aria-label="Increase repetitions">+</button>
            <span class="hint-text"><strong>${escapeHtml(rc.unitLabel)}</strong> (Default: ${rc.defaultReps})</span>
          </div>
          ${rc.secondary != null ? `
            <div class="rep-stepper">
              <button type="button" class="rep-btn" data-rep-target="secondary" data-rep-delta="-1" aria-label="Decrease sets">−</button>
              <input type="number" id="modal-sec-input" class="input rep-num-input" min="${rc.minSecondary}" max="${rc.maxSecondary}" value="${rc.secondary}" />
              <button type="button" class="rep-btn" data-rep-target="secondary" data-rep-delta="1" aria-label="Increase sets">+</button>
              <span class="hint-text"><strong>${escapeHtml(rc.secondaryLabel || 'sets')}</strong> (Default: ${rc.defaultSecondary})</span>
            </div>
          ` : ''}
          <div class="rep-actions">
            <span class="hint-text">${rc.scope === 'global' ? '🌐 Global custom' : rc.scope === 'date' ? '📅 This date only' : 'Method default'}</span>
            ${rc.scope !== 'global' ? `<button type="button" id="rep-apply-global-btn" class="btn btn-secondary btn-sm" title="Apply this repetition count to all matching sessions in the plan">Apply to All</button>` : ''}
            ${(state.customRepsByDate?.[dateISO]?.[w.optionId] || state.globalRepOverrides?.[w.optionId]) ? `<button type="button" id="rep-reset-btn" class="btn btn-secondary btn-sm">Reset Reps</button>` : ''}
          </div>
        </div>
      ` : ''}
    </div>
  ` : '';

  $('modal-body').innerHTML = `
    ${w.stimulusTag ? `<div class="stimulus-banner"><span><strong>🎯 Target Stimulus:</strong> ${escapeHtml(w.stimulusTag)}</span><span class="hint-text">All alternatives preserve this stimulus</span></div>` : ''}
    ${repDoseHtml}
    ${segHtml || '<div class="callout-box">Complete rest day from running. Gentle walking, mobility, and sleep hygiene encouraged.</div>'}
    ${w.strengthAddon ? `
      <div class="callout-box strength">
        <strong>💪 ${escapeHtml(w.strengthAddon.title)}</strong>
        <ul style="margin:6px 0 4px 18px; padding:0;">
          ${w.strengthAddon.items.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}
        </ul>
        <div class="hint-text">${escapeHtml(w.strengthAddon.note)}</div>
      </div>
    ` : ''}
    ${w.fuelingNote ? `<div class="callout-box fuel"><strong>Fueling:</strong> ${escapeHtml(w.fuelingNote)}</div>` : ''}
    ${w.coachingTip ? `<div class="callout-box"><strong>Coaching Note:</strong> ${escapeHtml(w.coachingTip)}</div>` : ''}
    ${day.ratchetNote ? `<div class="callout-box ratchet"><strong>📈 Checkpoint:</strong> ${escapeHtml(day.ratchetNote)}</div>` : ''}
    ${altHtml}

    <div class="panel-card">
      <div class="field-grid-2">
        <div>
          <label class="field-label" for="modal-actual-hr">Actual Avg / Peak HR (optional)</label>
          <input type="text" id="modal-actual-hr" class="input" placeholder="e.g. 169 / 173 bpm" value="${escapeHtml(log.actualHr || '')}" />
        </div>
        <div>
          <label class="field-label" for="modal-notes">Session Notes</label>
          <input type="text" id="modal-notes" class="input" placeholder="Felt smooth, humid, etc." value="${escapeHtml(log.notes || '')}" />
        </div>
      </div>
    </div>
  `;

  if (rc) {
    const applyDateReps = (newReps, newSec) => {
      const cleanR = clamp(Math.round(Number(newReps)), rc.minReps, rc.maxReps);
      const cleanS = rc.secondary != null
        ? clamp(Math.round(Number(newSec)), rc.minSecondary, rc.maxSecondary)
        : null;
      if (!state.customRepsByDate) state.customRepsByDate = {};
      if (!state.customRepsByDate[dateISO]) state.customRepsByDate[dateISO] = {};
      state.customRepsByDate[dateISO][w.optionId] = cleanS != null
        ? { reps: cleanR, secondary: cleanS }
        : { reps: cleanR };
      persistAndRender();
      openWorkoutModal(dateISO);
    };

    $('modal-body').querySelectorAll('.rep-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const delta = Number(btn.dataset.repDelta) || 0;
        const target = btn.dataset.repTarget;
        const curR = Number($('modal-rep-input')?.value ?? rc.reps);
        const curS = rc.secondary != null ? Number($('modal-sec-input')?.value ?? rc.secondary) : null;
        if (target === 'secondary' && curS != null) {
          applyDateReps(curR, curS + delta);
        } else {
          applyDateReps(curR + delta, curS);
        }
      });
    });

    const repInp = $('modal-rep-input');
    if (repInp) {
      repInp.addEventListener('change', () => {
        const curS = rc.secondary != null ? Number($('modal-sec-input')?.value ?? rc.secondary) : null;
        applyDateReps(repInp.value, curS);
      });
    }

    const secInp = $('modal-sec-input');
    if (secInp) {
      secInp.addEventListener('change', () => {
        const curR = Number($('modal-rep-input')?.value ?? rc.reps);
        applyDateReps(curR, secInp.value);
      });
    }

    const applyGlobalBtn = $('rep-apply-global-btn');
    if (applyGlobalBtn) {
      applyGlobalBtn.addEventListener('click', () => {
        if (!state.globalRepOverrides) state.globalRepOverrides = {};
        state.globalRepOverrides[w.optionId] = rc.secondary != null
          ? { reps: rc.reps, secondary: rc.secondary }
          : { reps: rc.reps };
        if (state.customRepsByDate && state.customRepsByDate[dateISO]) {
          delete state.customRepsByDate[dateISO][w.optionId];
          if (Object.keys(state.customRepsByDate[dateISO]).length === 0) {
            delete state.customRepsByDate[dateISO];
          }
        }
        persistAndRender();
        openWorkoutModal(dateISO);
        showToast(`Applied ${rc.reps} ${rc.unitLabel} to all matching sessions`);
      });
    }

    const resetRepBtn = $('rep-reset-btn');
    if (resetRepBtn) {
      resetRepBtn.addEventListener('click', () => {
        const hadDate = Boolean(state.customRepsByDate?.[dateISO]?.[w.optionId]);
        if (hadDate) {
          delete state.customRepsByDate[dateISO][w.optionId];
          if (Object.keys(state.customRepsByDate[dateISO]).length === 0) {
            delete state.customRepsByDate[dateISO];
          }
        } else if (state.globalRepOverrides?.[w.optionId]) {
          delete state.globalRepOverrides[w.optionId];
        }
        persistAndRender();
        openWorkoutModal(dateISO);
        showToast('Repetition override cleared');
      });
    }
  }

  $('modal-body').querySelectorAll('.alt-card').forEach((btn) => {
    btn.addEventListener('click', () => {
      const altId = btn.dataset.altId;
      if (!state.selectedAlternatives) state.selectedAlternatives = {};
      if (altId === day.options[0].optionId) {
        delete state.selectedAlternatives[dateISO];
      } else {
        state.selectedAlternatives[dateISO] = altId;
      }
      persistAndRender();
      openWorkoutModal(dateISO);
      showToast(`Updated workout for ${formatShortDate(dateISO)}`);
    });
  });

  $('modal-completed-check').checked = Boolean(log.completed);
  $('workout-modal').classList.remove('hidden');
}

function closeWorkoutModal() {
  $('workout-modal').classList.add('hidden');
  selectedDateISO = null;
}

function switchTab(tabId) {
  activeTab = tabId;
  document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === tabId));
  document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${tabId}`));
}

function renderAll() {
  applyTheme();
  renderMethodCards();
  renderHrControls();
  renderPaceControls();
  renderModeAndScheduleControls();

  currentPlan = generateTrainingPlan(state);
  renderSummaryStrips(currentPlan);
  renderCalendarTab(currentPlan);
  renderZonesTab(currentPlan);
  renderAnalyticsTab(currentPlan);
  renderGuideTab();
}

function persistAndRender() {
  savePersistedState(state);
  renderAll();
}

function wireEvents() {
  // Mobile drawer
  $('mobile-config-toggle').addEventListener('click', () => $('config-sidebar').classList.add('open'));
  $('mobile-config-close').addEventListener('click', () => $('config-sidebar').classList.remove('open'));

  // Unit & Theme
  $('unit-km-btn').addEventListener('click', () => { state.unit = 'km'; persistAndRender(); });
  $('unit-mi-btn').addEventListener('click', () => { state.unit = 'mi'; persistAndRender(); });
  $('theme-toggle-btn').addEventListener('click', () => {
    state.theme = state.theme === 'light' ? 'dark' : 'light';
    persistAndRender();
  });

  // Method sub-options
  $('ceiling-variant-select').addEventListener('change', (e) => { state.ceilingVariant = e.target.value; persistAndRender(); });
  $('nsa-biweekly-durability').addEventListener('change', (e) => { state.nsaBiweeklyDurability = e.target.checked; persistAndRender(); });
  $('exclude-hills-toggle').addEventListener('change', (e) => { state.excludeHills = e.target.checked; persistAndRender(); });
  $('include-strength-toggle').addEventListener('change', (e) => { state.includeStrength = e.target.checked; persistAndRender(); });

  // HR mode
  $('hr-mode-lthr').addEventListener('click', () => { state.hrMode = 'lthr'; persistAndRender(); });
  $('hr-mode-manual').addEventListener('click', () => {
    if (!state.manualHrZones) state.manualHrZones = seedManualHrFromLthr(state.lthr);
    state.hrMode = 'manual';
    persistAndRender();
  });
  $('lthr-input').addEventListener('change', (e) => {
    state.lthr = clamp(Math.round(Number(e.target.value) || 178), 110, 220);
    persistAndRender();
  });
  $('seed-hr-btn').addEventListener('click', () => {
    state.manualHrZones = seedManualHrFromLthr(state.lthr);
    persistAndRender();
    showToast(`Manual HR zones seeded from LTHR ${state.lthr} bpm`);
  });

  // Pace mode
  $('pace-mode-race').addEventListener('click', () => { state.paceMode = 'race'; persistAndRender(); });
  $('pace-mode-manual').addEventListener('click', () => {
    if (!state.manualPaces) state.manualPaces = seedManualPacesFromRace(state.raceDistanceKm, state.raceTimeSec);
    state.paceMode = 'manual';
    persistAndRender();
  });
  $('race-dist-select').addEventListener('change', (e) => {
    state.raceDistanceKm = Number(e.target.value) || 5;
    persistAndRender();
  });
  const onRaceTimeChange = () => {
    const h = clamp(Number($('race-hrs').value) || 0, 0, 9);
    const m = clamp(Number($('race-mins').value) || 0, 0, 59);
    const s = clamp(Number($('race-secs').value) || 0, 0, 59);
    const total = h * 3600 + m * 60 + s;
    if (total >= 60) {
      state.raceTimeSec = total;
      persistAndRender();
    }
  };
  ['race-hrs', 'race-mins', 'race-secs'].forEach((id) => $(id).addEventListener('change', onRaceTimeChange));
  $('seed-paces-btn').addEventListener('click', () => {
    state.manualPaces = seedManualPacesFromRace(state.raceDistanceKm, state.raceTimeSec);
    persistAndRender();
    showToast('Manual paces seeded from race timing');
  });
  $('weather-select').addEventListener('change', (e) => {
    state.weatherCondition = e.target.value;
    persistAndRender();
  });

  // Plan mode & duration
  $('mode-continuous-btn').addEventListener('click', () => { state.planMode = 'continuous'; persistAndRender(); });
  $('mode-race-btn').addEventListener('click', () => { state.planMode = 'race'; persistAndRender(); });
  $('start-date-input').addEventListener('change', (e) => {
    if (e.target.value) { state.startDate = e.target.value; persistAndRender(); }
  });
  $('duration-val-input').addEventListener('change', (e) => {
    const maxV = state.durationUnit === 'months' ? 12 : 52;
    state.durationValue = clamp(Math.round(Number(e.target.value) || 12), 1, maxV);
    persistAndRender();
  });
  $('duration-unit-select').addEventListener('change', (e) => {
    state.durationUnit = e.target.value;
    state.durationValue = state.durationUnit === 'months'
      ? clamp(Math.round(state.durationValue / 4) || 3, 1, 12)
      : clamp(state.durationValue * 4, 1, 52);
    persistAndRender();
  });

  $('race-date-input').addEventListener('change', (e) => {
    if (e.target.value) { state.raceDate = e.target.value; persistAndRender(); }
  });
  $('race-date-presets').querySelectorAll('.pill-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.addWeeks) {
        state.raceDate = addDaysISO(state.startDate, Number(btn.dataset.addWeeks) * 7 - 1);
      } else if (btn.dataset.addMonths) {
        state.raceDate = addMonthsEndISO(state.startDate, Number(btn.dataset.addMonths));
      }
      persistAndRender();
    });
  });

  $('target-race-dist-select').addEventListener('change', (e) => {
    state.targetRaceDistId = e.target.value;
    persistAndRender();
  });
  $('taper-suggested-btn').addEventListener('click', () => { state.taperMode = 'suggested'; persistAndRender(); });
  $('taper-custom-btn').addEventListener('click', () => { state.taperMode = 'custom'; persistAndRender(); });
  $('custom-taper-days').addEventListener('change', (e) => {
    state.customTaperDays = clamp(Math.round(Number(e.target.value) || 0), 0, 28);
    persistAndRender();
  });
  $('deload-select').addEventListener('change', (e) => {
    state.deloadEvery = Number(e.target.value) || 0;
    persistAndRender();
  });

  // Weekly schedule
  $('rest-day-select').addEventListener('change', (e) => {
    state.restDay = Number(e.target.value);
    if (state.longRunDay === state.restDay) {
      state.longRunDay = state.restDay === 7 ? 6 : 7;
    }
    persistAndRender();
  });
  $('longrun-day-select').addEventListener('change', (e) => {
    state.longRunDay = Number(e.target.value);
    if (state.restDay === state.longRunDay) {
      state.restDay = state.longRunDay === 5 ? 4 : 5;
    }
    persistAndRender();
  });
  $('weekday-min-input').addEventListener('change', (e) => {
    state.weekdayMin = clamp(Math.round(Number(e.target.value) || 60), 35, 110);
    persistAndRender();
  });
  $('longrun-min-input').addEventListener('change', (e) => {
    state.longRunMin = clamp(Math.round(Number(e.target.value) || 120), 60, 210);
    persistAndRender();
  });
  $('reset-defaults-btn').addEventListener('click', () => {
    state = createDefaultState();
    persistAndRender();
    showToast('Reset to default profile (19:00 5K / 178 bpm LTHR)');
  });

  // Tabs & Calendar filters
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });
  document.querySelectorAll('.filter-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeFilter = btn.dataset.filter;
      document.querySelectorAll('.filter-pill').forEach((b) => b.classList.toggle('active', b === btn));
      renderCalendarTab(currentPlan);
    });
  });
  $('jump-week-select').addEventListener('change', (e) => {
    const el = document.getElementById(e.target.value);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  $('jump-today-btn').addEventListener('click', () => {
    const today = todayISO();
    const matchDay = currentPlan.days.find((d) => d.dateISO === today);
    const targetWeek = matchDay ? `week-${matchDay.weekIndex + 1}` : 'week-1';
    const el = document.getElementById(targetWeek);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      $('jump-week-select').value = targetWeek;
    }
  });
  $('reset-swaps-btn').addEventListener('click', () => {
    state.selectedAlternatives = {};
    state.customRepsByDate = {};
    state.globalRepOverrides = {};
    persistAndRender();
    showToast('All custom swaps and repetition edits restored to method defaults');
  });

  // Exports & Print
  $('export-ics-btn').addEventListener('click', async () => {
    const ics = exportToICS(currentPlan, state);
    const res = await downloadFile(`evergreen-plan-${state.method}.ics`, ics, 'text/calendar;charset=utf-8');
    if (res.ok) showToast('Calendar (.ics) exported');
  });
  $('export-csv-btn').addEventListener('click', async () => {
    const csv = exportToCSV(currentPlan, state);
    const res = await downloadFile(`evergreen-plan-${state.method}.csv`, csv, 'text/csv;charset=utf-8');
    if (res.ok) showToast('Spreadsheet (.csv) exported');
  });
  $('export-json-btn').addEventListener('click', async () => {
    const json = exportConfigJSON(state);
    const res = await downloadFile('evergreen-run-backup.json', json, 'application/json');
    if (res.ok) showToast('Profile & workout logs backed up (.json)');
  });
  $('import-json-input').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const txt = await file.text();
      state = parseImportedConfigJSON(txt, createDefaultState());
      persistAndRender();
      showToast('Backup imported successfully');
    } catch (err) {
      showToast(`Import failed: ${err.message}`);
    }
    e.target.value = '';
  });
  $('print-btn').addEventListener('click', () => window.print());

  // Modal controls
  $('modal-close-btn').addEventListener('click', closeWorkoutModal);
  $('workout-modal').addEventListener('click', (e) => {
    if (e.target.id === 'workout-modal') closeWorkoutModal();
  });
  $('modal-save-log-btn').addEventListener('click', () => {
    if (!selectedDateISO) return;
    if (!state.workoutLogs) state.workoutLogs = {};
    state.workoutLogs[selectedDateISO] = {
      completed: $('modal-completed-check').checked,
      actualHr: $('modal-actual-hr').value.trim(),
      notes: $('modal-notes').value.trim()
    };
    closeWorkoutModal();
    persistAndRender();
    showToast('Workout log saved');
  });
}

async function boot() {
  const desktop = await probeDesktopServer();
  const badge = $('runtime-badge');
  if (desktop) {
    badge.textContent = 'Desktop · Local Save';
  } else {
    badge.textContent = 'GitHub Web';
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  state = await loadPersistedState(createDefaultState());
  wireEvents();
  renderAll();
}

boot();
