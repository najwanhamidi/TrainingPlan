// Core Physiology, LTHR Heart Rate Zones & Daniels-Gilbert VDOT Engine

export const KM_PER_MILE = 1.609344;

export const RACE_DISTANCES = [
  { id: '5K', label: '5K (5.0 km)', km: 5.0, suggestedTaperDays: 7 },
  { id: '10K', label: '10K (10.0 km)', km: 10.0, suggestedTaperDays: 10 },
  { id: '15K', label: '15K (15.0 km)', km: 15.0, suggestedTaperDays: 12 },
  { id: 'HM', label: 'Half Marathon (21.1 km)', km: 21.0975, suggestedTaperDays: 14 },
  { id: 'M', label: 'Marathon (42.2 km)', km: 42.195, suggestedTaperDays: 21 }
];

export const WEATHER_CONDITIONS = [
  { id: 'ideal', label: 'Ideal / Cool (<18°C · 0%)', factor: 1.00, note: 'Standard pace targets; HR caps unchanged.' },
  { id: 'warm', label: 'Warm (20–26°C · +3% pace)', factor: 1.03, note: 'Training paces slowed ~3% for thermal drift; LTHR caps unchanged.' },
  { id: 'hot_humid', label: 'Hot & Humid (27°C+ · +6% pace)', factor: 1.06, note: 'Training paces slowed ~6% to respect internal LTHR caps.' }
];

export function getWeatherFactor(weatherId) {
  const found = WEATHER_CONDITIONS.find((w) => w.id === weatherId);
  return found ? found.factor : 1.0;
}

export const PACE_ZONE_META = [
  { key: 'easy', label: 'Easy / Recovery (<LT1)', role: 'Mitochondrial volume & systemic recovery' },
  { key: 'steady', label: 'Steady / Float', role: 'Active lactate clearance (Over/Under floats)' },
  { key: 'mp', label: 'Marathon Pace (LT1+)', role: 'Fat/carb oxidation & late-run durability' },
  { key: 'subTLong', label: 'NSA Long Sub-T', role: 'High-volume sub-threshold (~30K effort)' },
  { key: 'subTMed', label: 'NSA Med Sub-T', role: 'Core threshold builder (~Half Marathon pace)' },
  { key: 'subTShort', label: 'NSA Short Sub-T', role: 'Upper sub-threshold (~15K–HM pace)' },
  { key: 'lt2', label: 'True LT2 Boundary', role: 'Maximal Lactate Steady State (~60-min race)' },
  { key: 'cv', label: 'Critical Velocity (CV)', role: 'Speed-endurance (~30–35 min race effort)' },
  { key: 'ceiling', label: 'Ceiling (VO2max / Micro-Intervals)', role: 'VO2max roof & Type IIa fiber recruitment' },
  { key: 'strides', label: 'Strides / Sprints', role: 'Tendon stiffness & neuromuscular economy' }
];

export const HR_ZONE_META = [
  { key: 'easy', label: 'Easy / Recovery (<LT1)', pctMin: 0.68, pctMax: 0.80, pctCap: 0.815, color: '#22c55e', desc: 'Mitochondrial base; keep under cap' },
  { key: 'steady', label: 'Steady / Float', pctMin: 0.84, pctMax: 0.88, pctCap: 0.895, color: '#14b8a6', desc: 'Over/Under lactate shuttle float' },
  { key: 'mp', label: 'Marathon Pace (MP)', pctMin: 0.88, pctMax: 0.92, pctCap: 0.935, color: '#3b82f6', desc: 'Late-LR durability (cap allows mild drift)' },
  { key: 'subTLong', label: 'NSA Long Sub-T', pctMin: 0.92, pctMax: 0.96, pctCap: 0.978, color: '#f59e0b', desc: '8–10 min reps; stay strictly under LT2' },
  { key: 'subTMed', label: 'NSA Med Sub-T', pctMin: 0.93, pctMax: 0.97, pctCap: 0.978, color: '#f97316', desc: '5–6 min reps; controlled threshold' },
  { key: 'subTShort', label: 'NSA Short Sub-T', pctMin: 0.94, pctMax: 0.98, pctCap: 0.985, color: '#ef4444', desc: '3–4 min / 1 km reps; cap before LT2' },
  { key: 'lt2', label: 'True LT2 Boundary', pctMin: 0.99, pctMax: 1.01, pctCap: 1.015, color: '#dc2626', desc: '100% LTHR boundary (~60-min race)' },
  { key: 'cv', label: 'Critical Velocity (CV)', pctMin: 0.97, pctMax: 1.01, pctCap: 1.025, color: '#ec4899', desc: 'CV (~30–35 min effort); controlled intensity' },
  { key: 'ceiling', label: 'Ceiling (VO2max)', pctMin: 0.99, pctMax: 1.04, pctCap: 1.06, color: '#a855f7', desc: '30/15s, 4×8m & intervals; late-set HR drift allowed' }
];

export function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

export function todayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(isoDate, deltaDays) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d + deltaDays, 12, 0, 0);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

/**
 * Compute HR zones anchored to Lactate Threshold Heart Rate (LTHR).
 * For LTHR = 178:
 * easy: 121-142 (cap 145), steady: 150-157, mp: 156-164 (cap 166),
 * subTLong: 164-171 (cap 174), subTMed: 166-173 (cap 174), subTShort: 167-174 (cap 175),
 * lt2: 176-180 (exact LTHR=178), ceiling: 175-183 (cap 189)
 */
export function computeHrZonesFromLthr(lthr) {
  const safeLthr = clamp(Math.round(Number(lthr) || 178), 110, 220);
  const result = {};
  for (const meta of HR_ZONE_META) {
    const min = Math.round(safeLthr * meta.pctMin);
    const max = Math.round(safeLthr * meta.pctMax);
    const cap = meta.pctCap ? Math.round(safeLthr * meta.pctCap) : max;
    result[meta.key] = {
      key: meta.key,
      label: meta.label,
      pctMin: Math.round(meta.pctMin * 100),
      pctMax: Math.round(meta.pctMax * 100),
      min,
      max,
      cap,
      lthr: safeLthr,
      color: meta.color,
      desc: meta.desc
    };
  }
  return result;
}

export function seedManualHrFromLthr(lthr) {
  const computed = computeHrZonesFromLthr(lthr);
  const out = {};
  for (const key of Object.keys(computed)) {
    out[key] = {
      min: computed[key].min,
      max: computed[key].max,
      cap: computed[key].cap
    };
  }
  return out;
}

export function resolveHrZones(state) {
  const base = computeHrZonesFromLthr(state.lthr || 178);
  if (state.hrMode !== 'manual' || !state.manualHrZones) {
    return base;
  }
  const out = {};
  for (const meta of HR_ZONE_META) {
    const m = state.manualHrZones[meta.key];
    const min = m && Number.isFinite(Number(m.min)) ? Math.round(Number(m.min)) : base[meta.key].min;
    const max = m && Number.isFinite(Number(m.max)) ? Math.round(Number(m.max)) : base[meta.key].max;
    const cap = m && Number.isFinite(Number(m.cap)) ? Math.round(Number(m.cap)) : Math.max(max, base[meta.key].cap);
    out[meta.key] = {
      ...base[meta.key],
      min: Math.min(min, max),
      max: Math.max(min, max),
      cap: Math.max(cap, Math.max(min, max))
    };
  }
  return out;
}

// --- Daniels-Gilbert Oxygen Cost & Drop-Off Equations ---

function vo2AtVelocity(vMetersPerMin) {
  return -4.60 + 0.182258 * vMetersPerMin + 0.000104 * vMetersPerMin * vMetersPerMin;
}

function velocityAtVo2(vo2) {
  // 0.000104 * v^2 + 0.182258 * v - (4.60 + vo2) = 0
  const a = 0.000104;
  const b = 0.182258;
  const c = -(4.60 + vo2);
  const disc = Math.max(0, b * b - 4 * a * c);
  return (-b + Math.sqrt(disc)) / (2 * a);
}

function fractionMaxAtTimeMin(tMin) {
  return 0.8 + 0.1894393 * Math.exp(-0.012778 * tMin) + 0.2989558 * Math.exp(-0.1932605 * tMin);
}

export function calculateVdot(distKm, timeSec) {
  const safeDist = Math.max(0.4, Number(distKm) || 5);
  const safeSec = Math.max(60, Number(timeSec) || 1140);
  const tMin = safeSec / 60;
  const v = (safeDist * 1000) / tMin;
  const vdot = vo2AtVelocity(v) / fractionMaxAtTimeMin(tMin);
  return clamp(vdot, 20, 88);
}

export function solveRaceTimeSec(vdot, distKm) {
  const meters = Math.max(400, Number(distKm) * 1000);
  // Bisection over time in minutes [1.5, 480]
  let low = 1.5;
  let high = 480.0;
  for (let i = 0; i < 60; i++) {
    const mid = (low + high) / 2;
    const targetVo2 = vdot * fractionMaxAtTimeMin(mid);
    const v = velocityAtVo2(targetVo2);
    const predMeters = v * mid;
    if (predMeters < meters) {
      low = mid;
    } else {
      high = mid;
    }
  }
  return Math.round(((low + high) / 2) * 60);
}

export function paceFromVelocityMpm(vMetersPerMin) {
  return 1000 / (vMetersPerMin / 60); // sec per km
}

export function computePacesFromRace(distKm, timeSec) {
  const vdot = calculateVdot(distKm, timeSec);

  const secPerKmForDist = (km) => solveRaceTimeSec(vdot, km) / km;

  // Easy bounds from 74% (fast) to 66% (slow) VDOT
  const easyFastSec = Math.round(paceFromVelocityMpm(velocityAtVo2(vdot * 0.74)));
  const easySlowSec = Math.round(paceFromVelocityMpm(velocityAtVo2(vdot * 0.66)));

  const mpPace = Math.round(secPerKmForDist(42.195));
  const pace30k = Math.round(secPerKmForDist(30.0));
  const hmPace = Math.round(secPerKmForDist(21.0975));
  const pace15k = Math.round(secPerKmForDist(15.0));
  const pace10k = Math.round(secPerKmForDist(10.0));
  const pace5k = Math.round(secPerKmForDist(5.0));
  const pace3k = Math.round(secPerKmForDist(3.0));
  const pace1500 = Math.round(secPerKmForDist(1.5));

  // LT2 ~ 60-minute race pace
  const lt2Velocity = velocityAtVo2(vdot * fractionMaxAtTimeMin(60));
  const lt2Pace = Math.round(paceFromVelocityMpm(lt2Velocity));

  // CV ~ 32-minute race pace
  const cvVelocity = velocityAtVo2(vdot * fractionMaxAtTimeMin(32));
  const cvPace = Math.round(paceFromVelocityMpm(cvVelocity));

  const paces = {
    easy: { fast: easyFastSec, slow: Math.max(easyFastSec + 20, easySlowSec) },
    steady: { fast: mpPace + 10, slow: mpPace + 20 },
    mp: { fast: mpPace, slow: mpPace + 5 },
    subTLong: { fast: Math.max(lt2Pace + 8, hmPace + 3), slow: Math.max(hmPace + 7, pace30k + 2) },
    subTMed: { fast: Math.max(lt2Pace + 5, hmPace), slow: hmPace + 4 },
    subTShort: { fast: Math.max(lt2Pace + 1, pace15k + 1), slow: Math.max(pace15k + 4, hmPace - 1) },
    lt2: { fast: lt2Pace - 1, slow: lt2Pace + 2 },
    cv: { fast: cvPace - 2, slow: cvPace + 2 },
    ceiling: { fast: pace3k, slow: pace5k },
    strides: { fast: pace1500, slow: Math.max(pace1500 + 8, pace3k - 4) }
  };

  const predictions = {
    '1.5K': solveRaceTimeSec(vdot, 1.5),
    '3K': solveRaceTimeSec(vdot, 3.0),
    '5K': solveRaceTimeSec(vdot, 5.0),
    '10K': solveRaceTimeSec(vdot, 10.0),
    '15K': solveRaceTimeSec(vdot, 15.0),
    'HM': solveRaceTimeSec(vdot, 21.0975),
    'M': solveRaceTimeSec(vdot, 42.195)
  };

  return { vdot, paces, predictions, pacesRaw: { pace10k, pace5k, hmPace, mpPace, lt2Pace } };
}

export function seedManualPacesFromRace(distKm, timeSec) {
  const { paces } = computePacesFromRace(distKm, timeSec);
  const out = {};
  for (const meta of PACE_ZONE_META) {
    out[meta.key] = { ...paces[meta.key] };
  }
  return out;
}

function applyWeatherToPaces(basePaces, weatherFactor) {
  if (!weatherFactor || weatherFactor === 1) return basePaces;
  const out = {};
  for (const meta of PACE_ZONE_META) {
    const p = basePaces[meta.key];
    // Short alactic strides (10–20s) are unaffected by thermal drift
    const mult = meta.key === 'strides' ? 1.0 : weatherFactor;
    out[meta.key] = {
      fast: Math.round(p.fast * mult),
      slow: Math.round(p.slow * mult)
    };
  }
  return out;
}

export function resolvePaces(state) {
  const weatherFactor = getWeatherFactor(state.weatherCondition);
  const computed = computePacesFromRace(state.raceDistanceKm || 5, state.raceTimeSec || 1140);
  if (state.paceMode !== 'manual' || !state.manualPaces) {
    return {
      ...computed,
      paces: applyWeatherToPaces(computed.paces, weatherFactor),
      weatherFactor
    };
  }
  const baseManual = {};
  for (const meta of PACE_ZONE_META) {
    const m = state.manualPaces[meta.key];
    const fallback = computed.paces[meta.key];
    const fast = m && Number.isFinite(Number(m.fast)) && Number(m.fast) > 100 ? Math.round(Number(m.fast)) : fallback.fast;
    const slow = m && Number.isFinite(Number(m.slow)) && Number(m.slow) > 100 ? Math.round(Number(m.slow)) : fallback.slow;
    baseManual[meta.key] = {
      fast: Math.min(fast, slow),
      slow: Math.max(fast, slow)
    };
  }
  const predictions = {
    '1.5K': Math.round(baseManual.strides.fast * 1.5),
    '3K': Math.round(baseManual.ceiling.fast * 3.0),
    '5K': Math.round(baseManual.ceiling.slow * 5.0),
    '10K': Math.round(((baseManual.cv.slow + baseManual.subTShort.fast) / 2) * 10.0),
    '15K': Math.round(baseManual.subTShort.fast * 15.0),
    'HM': Math.round(baseManual.subTMed.fast * 21.0975),
    'M': Math.round(baseManual.mp.fast * 42.195)
  };
  const estimatedVdot = calculateVdot(5.0, predictions['5K']);
  return {
    vdot: estimatedVdot,
    paces: applyWeatherToPaces(baseManual, weatherFactor),
    predictions,
    pacesRaw: computed.pacesRaw,
    weatherFactor
  };
}

// --- Formatting & Unit Helpers ---

export function secPerUnit(secPerKm, unit = 'km') {
  return unit === 'mi' ? secPerKm * KM_PER_MILE : secPerKm;
}

export function kmToDisplayDist(km, unit = 'km') {
  return unit === 'mi' ? km / KM_PER_MILE : km;
}

export function formatPace(secPerKm, unit = 'km', withUnit = true) {
  const s = Math.round(secPerUnit(secPerKm, unit));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  const base = `${mins}:${String(secs).padStart(2, '0')}`;
  return withUnit ? `${base}/${unit}` : base;
}

export function formatPaceRange(paceObj, unit = 'km', withUnit = true) {
  if (!paceObj) return '—';
  const fast = formatPace(paceObj.fast, unit, false);
  const slow = formatPace(paceObj.slow, unit, false);
  if (fast === slow) return withUnit ? `${fast}/${unit}` : fast;
  return withUnit ? `${fast}–${slow}/${unit}` : `${fast}–${slow}`;
}

export function formatHrRange(hrObj, includeCap = true) {
  if (!hrObj) return '—';
  const base = `${hrObj.min}–${hrObj.max} bpm`;
  if (includeCap && hrObj.cap && hrObj.cap > hrObj.max) {
    return `${base} (cap ${hrObj.cap})`;
  }
  return base;
}

export function formatDuration(totalSec) {
  const s = Math.max(0, Math.round(totalSec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatMinutesReadable(totalMin) {
  const m = Math.round(totalMin);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem === 0 ? `${h}h` : `${h}h ${rem}m`;
}

export function parsePaceToSecPerKm(str, unit = 'km') {
  if (!str) return null;
  const parts = String(str).trim().split(':').map(Number);
  if (parts.length !== 2 || parts.some((n) => !Number.isFinite(n) || n < 0)) return null;
  const secPerSelectedUnit = parts[0] * 60 + parts[1];
  if (secPerSelectedUnit < 90 || secPerSelectedUnit > 1200) return null;
  return unit === 'mi' ? Math.round(secPerSelectedUnit / KM_PER_MILE) : Math.round(secPerSelectedUnit);
}

export function getSuggestedTaperDays(raceDistId) {
  const found = RACE_DISTANCES.find((d) => d.id === raceDistId);
  return found ? found.suggestedTaperDays : 14;
}

export function createDefaultState() {
  const lthr = 178;
  const raceDistanceKm = 5.0;
  const raceTimeSec = 1140; // 19:00
  const start = todayISO();
  return {
    version: 1,
    theme: 'dark',
    unit: 'km',
    method: 'nsa_plus',
    ceilingVariant: 'alternate', // '30_15' | 'hills' | 'alternate'
    nsaBiweeklyDurability: true,
    includeStrength: true,
    excludeHills: false,
    hrMode: 'lthr', // 'lthr' | 'manual'
    lthr,
    manualHrZones: seedManualHrFromLthr(lthr),
    paceMode: 'race', // 'race' | 'manual'
    weatherCondition: 'ideal', // 'ideal' | 'warm' | 'hot_humid'
    raceDistanceKm,
    raceTimeSec,
    manualPaces: seedManualPacesFromRace(raceDistanceKm, raceTimeSec),
    planMode: 'continuous', // 'continuous' | 'race'
    startDate: start,
    durationValue: 12,
    durationUnit: 'weeks', // 'weeks' | 'months'
    deloadEvery: 4, // 0 (off) | 4 | 5
    raceDate: addDaysISO(start, 83),
    targetRaceDistId: 'HM',
    taperMode: 'suggested', // 'suggested' | 'custom'
    customTaperDays: 14,
    restDay: 5, // 1=Mon .. 5=Fri .. 7=Sun
    longRunDay: 7, // 6=Sat | 7=Sun (or any 1..7)
    weekdayMin: 60,
    longRunMin: 120,
    workoutLogs: {}, // { 'YYYY-MM-DD': { completed: bool, actualHr: string, notes: string } }
    selectedAlternatives: {}, // { 'YYYY-MM-DD': optionId }
    customRepsByDate: {}, // { 'YYYY-MM-DD': { [optionId]: { reps, secondary? } } }
    globalRepOverrides: {} // { [optionId]: { reps, secondary? } }
  };
}
