// Continuous & Target-Race + Exponential Taper Scheduler (with Native Scaling, Race-Week Spacing & Stimulus-Matched Alternatives)

import {
  RACE_DISTANCES,
  addDaysISO,
  clamp,
  formatDuration,
  formatHrRange,
  formatPace,
  formatPaceRange,
  getSuggestedTaperDays,
  resolveHrZones,
  resolvePaces
} from './physiology.js';
import {
  RECOVERY_MODES,
  buildEasyOptions,
  buildLongRunOptions,
  buildMethodWeek,
  buildRestOptions,
  computeIntensityMinutes,
  estimateKmFromSegments,
  evaluateDoseSufficiency,
  finalizeWorkout,
  getOrderedActiveDays,
  makeSegment,
  resolveOptionReps
} from './methods.js';

export const DAY_NAMES_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const DAY_NAMES_FULL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export function parseISO(iso) {
  const [y, m, d] = String(iso).split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0);
}

export function formatISO(dt) {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addMonthsEndISO(startISO, months) {
  const dt = parseISO(startISO);
  const origDay = dt.getDate();
  dt.setMonth(dt.getMonth() + months);
  if (dt.getDate() < origDay) {
    dt.setDate(0);
  }
  dt.setDate(dt.getDate() - 1);
  return formatISO(dt);
}

export function diffDaysISO(aISO, bISO) {
  const ms = parseISO(bISO).getTime() - parseISO(aISO).getTime();
  return Math.round(ms / 86400000);
}

export function isoWeekday(iso) {
  const jsDay = parseISO(iso).getDay();
  return jsDay === 0 ? 7 : jsDay;
}

export function formatReadableDate(iso) {
  const dt = parseISO(iso);
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatShortDate(iso) {
  const dt = parseISO(iso);
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function makeRepResolver(state, dateISO, volumeScale = 1.0) {
  const dateMap = (state.customRepsByDate && dateISO && state.customRepsByDate[dateISO]) || {};
  const globalMap = state.globalRepOverrides || {};
  return (optionId, defaults) => {
    const minR = defaults.minReps ?? 1;
    const maxR = defaults.maxReps ?? 24;
    const dOvr = dateMap[optionId];
    if (dOvr && dOvr.reps != null) {
      const reps = clamp(Math.round(Number(dOvr.reps)), minR, maxR);
      const secondary = (defaults.secondary != null && dOvr.secondary != null)
        ? clamp(Math.round(Number(dOvr.secondary)), defaults.minSecondary ?? 1, defaults.maxSecondary ?? 12)
        : (defaults.secondary ?? null);
      return {
        reps,
        secondary,
        isCustom: reps !== defaults.reps || (defaults.secondary != null && secondary !== defaults.secondary),
        scope: 'date'
      };
    }
    const gOvr = globalMap[optionId];
    if (gOvr && gOvr.reps != null) {
      const rawR = volumeScale < 0.99
        ? Math.max(minR, Math.round(Number(gOvr.reps) * Math.max(0.55, volumeScale)))
        : Math.round(Number(gOvr.reps));
      const reps = clamp(rawR, minR, maxR);
      let secondary = defaults.secondary ?? null;
      if (defaults.secondary != null && gOvr.secondary != null) {
        const minS = defaults.minSecondary ?? 1;
        const maxS = defaults.maxSecondary ?? 12;
        const rawS = volumeScale < 0.99
          ? Math.max(minS, Math.round(Number(gOvr.secondary) * Math.max(0.65, volumeScale)))
          : Math.round(Number(gOvr.secondary));
        secondary = clamp(rawS, minS, maxS);
      }
      return {
        reps,
        secondary,
        isCustom: reps !== defaults.reps || (defaults.secondary != null && secondary !== defaults.secondary),
        scope: 'global'
      };
    }
    return {
      reps: defaults.reps,
      secondary: defaults.secondary ?? null,
      isCustom: false,
      scope: 'default'
    };
  };
}

function buildDressRehearsalBundle({ targetRaceDist, paces, hrZones, unit, resolveRep = null }) {
  const stimulusTag = 'Race-Pace Neuromuscular Economy Sharpener';
  const isLongRace = targetRaceDist.id === 'HM' || targetRaceDist.id === 'M';
  const wuMin = 12;
  const cdMin = 10;

  let zoneKey = 'subTShort';
  let defReps = 3;
  let repDur = 4;
  let paceLabel = '15K Race Effort';

  if (targetRaceDist.id === 'M') {
    zoneKey = 'mp';
    defReps = 2;
    repDur = 8;
    paceLabel = 'Marathon Race Pace';
  } else if (targetRaceDist.id === 'HM') {
    zoneKey = 'subTMed';
    defReps = 3;
    repDur = 5;
    paceLabel = 'Half Marathon Pace';
  } else if (targetRaceDist.id === '10K') {
    zoneKey = 'cv';
    defReps = 4;
    repDur = 3;
    paceLabel = '10K Race Pace';
  } else if (targetRaceDist.id === '5K') {
    zoneKey = 'ceiling';
    defReps = 4;
    repDur = 2;
    paceLabel = '5K Race Pace';
  }

  const makeRehearsal = ({ optionId, whyChoose, title, subtitle, segMainText, segMainDur, segRecDur, segRecMode, segZoneKey, repConfig = null }) => {
    const segments = [
      makeSegment({
        phase: 'WU',
        text: `${wuMin} min Easy Warm-Up + 2 × 15s strides`,
        durationMin: wuMin,
        zoneKey: 'easy',
        paces, hrZones, unit, rpe: '3/10'
      }),
      makeSegment({
        phase: 'MAIN',
        text: segMainText,
        durationMin: segMainDur,
        zoneKey: segZoneKey,
        paces, hrZones, unit,
        rpe: isLongRace ? '6/10 (controlled)' : '7/10 (crisp)'
      })
    ];
    if (segRecDur > 0) {
      segments.push(makeSegment({
        phase: 'REC',
        text: `Recoveries between pickups (${segRecDur} min total)`,
        durationMin: segRecDur,
        zoneKey: 'easy',
        paces, hrZones, unit,
        rpe: '2.5/10',
        recoveryMode: segRecMode || RECOVERY_MODES.must_jog
      }));
    }
    segments.push(makeSegment({
      phase: 'CD',
      text: `${cdMin} min Easy Cool-Down`,
      durationMin: cdMin,
      zoneKey: 'easy',
      paces, hrZones, unit, rpe: '3/10'
    }));

    return finalizeWorkout({
      optionId,
      stimulusTag,
      whyChoose,
      type: 'taper',
      title,
      subtitle,
      badge: 'TAPER SHARPENER',
      segments,
      repConfig,
      doseCheck: evaluateDoseSufficiency({ category: 'taper_dress', metricValue: segMainDur, metricUnit: 'min quality', volumeScale: 1.0, weekdayMin: 60 }),
      strengthAddon: null,
      fuelingNote: isLongRace ? 'Practice race-morning breakfast & hydration.' : 'Normal hydration.',
      coachingTip: 'Finish feeling like you could easily double the session. Primes race-pace economy while glycogen fills.'
    }, paces);
  };

  const rcPrimary = resolveOptionReps(resolveRep, 'taper_dress_primary', {
    reps: defReps, minReps: 1, maxReps: 6, unitLabel: `× ${repDur} min`
  });
  const mainDur = rcPrimary.reps * repDur;
  const recDur = rcPrimary.reps > 1 ? Math.max(2, rcPrimary.reps - 1) : 0;
  const opt0 = makeRehearsal({
    optionId: 'taper_dress_primary',
    whyChoose: `Default prescription: ${targetRaceDist.id} race-pace tune-up.`,
    title: `Taper Dress Rehearsal (${targetRaceDist.id}: ${rcPrimary.reps}×${repDur}m)`,
    subtitle: 'Neuromuscular sharpness without fatigue',
    segMainText: `${rcPrimary.reps} × ${repDur} min @ ${paceLabel}`,
    segMainDur: mainDur,
    segRecDur: recDur,
    segRecMode: RECOVERY_MODES.must_jog,
    segZoneKey: zoneKey,
    repConfig: rcPrimary
  });

  const rcPick = resolveOptionReps(resolveRep, 'taper_dress_pickups', {
    reps: 6, minReps: 3, maxReps: 10, unitLabel: '× 90s'
  });
  const pickDur = Math.max(4, Math.round(rcPick.reps * 1.5));
  const pickRec = Math.max(3, Math.round(rcPick.reps * 1.3));
  const opt1 = makeRehearsal({
    optionId: 'taper_dress_pickups',
    whyChoose: 'Crisp 90s race-pace pickups w/ generous jog/walk recovery.',
    title: `Taper Crisp Pickups (${rcPick.reps} × 90s)`,
    subtitle: 'Short race-pace rhythm surges',
    segMainText: `${rcPick.reps} × 90s @ ${targetRaceDist.id} Race Pace`,
    segMainDur: pickDur,
    segRecDur: pickRec,
    segRecMode: RECOVERY_MODES.jog_or_walk,
    segZoneKey: zoneKey,
    repConfig: rcPick
  });

  const opt2 = makeRehearsal({
    optionId: 'taper_dress_continuous',
    whyChoose: 'Continuous 12-min race-rhythm cruise without interval stops.',
    title: 'Taper 12-Min Race-Rhythm Cruise',
    subtitle: 'Uninterrupted race-cadence dial-in',
    segMainText: `12 min Continuous @ ${targetRaceDist.id} Rhythm`,
    segMainDur: 12,
    segRecDur: 0,
    segRecMode: null,
    segZoneKey: isLongRace ? 'mp' : zoneKey,
    repConfig: null
  });

  const rcSurge = resolveOptionReps(resolveRep, 'taper_dress_surges', {
    reps: 8, minReps: 4, maxReps: 12, unitLabel: '× 45s'
  });
  const surgeDur = Math.max(3, Math.round(rcSurge.reps * 0.75));
  const surgeRec = Math.max(3, Math.round(rcSurge.reps * 0.85));
  const opt3 = makeRehearsal({
    optionId: 'taper_dress_surges',
    whyChoose: 'Crisp race-pace surges—maximally fresh legs with full race-pace pop.',
    title: `Taper Race-Pace Surges (${rcSurge.reps} × 45s)`,
    subtitle: 'High-freshness race-cadence tune-up',
    segMainText: `${rcSurge.reps} × 45s @ ${targetRaceDist.id} Race Pace`,
    segMainDur: surgeDur,
    segRecDur: surgeRec,
    segRecMode: RECOVERY_MODES.jog_or_walk,
    segZoneKey: zoneKey,
    repConfig: rcSurge
  });

  return { primary: opt0, options: [opt0, opt1, opt2, opt3] };
}

function buildD1ShakeoutBundle({ paces, hrZones, unit, resolveRep = null }) {
  const stimulusTag = 'Pre-Race Neuromuscular Shakeout';

  const makeD1 = ({ optionId, whyChoose, title, subtitle, segments, tip, repConfig = null, doseCheck = null }) =>
    finalizeWorkout({
      optionId,
      stimulusTag,
      whyChoose,
      type: 'taper',
      title,
      subtitle,
      badge: 'D-1 SHAKEOUT',
      segments,
      repConfig,
      doseCheck,
      strengthAddon: null,
      fuelingNote: 'Light carb-rich snacks & electrolytes; avoid heavy fiber.',
      coachingTip: tip
    }, paces);

  const rc0 = resolveOptionReps(resolveRep, 'd1_strides', { reps: 4, minReps: 2, maxReps: 8, unitLabel: '× 15s strides' });
  const opt0 = makeD1({
    optionId: 'd1_strides',
    whyChoose: 'Default: 15 min super-easy jog + crisp strides.',
    title: `Pre-Race Shakeout + ${rc0.reps} Strides`,
    subtitle: 'Light parasympathetic flush & leg pop',
    segments: [
      makeSegment({ phase: 'MAIN', text: '15 min Super-Easy Shakeout Jog (< LT1)', durationMin: 15, zoneKey: 'easy', paces, hrZones, unit, rpe: '2.5/10' }),
      makeSegment({ phase: 'STRIDES', text: `${rc0.reps} × 15s Crisp Race-Cadence Strides`, durationMin: Math.max(1, Math.round(rc0.reps * 0.25)), zoneKey: 'strides', paces, hrZones, unit, rpe: '7/10' }),
      makeSegment({ phase: 'REC', text: `60s walk or slow jog between strides (${rc0.reps} min)`, durationMin: rc0.reps, zoneKey: 'easy', paces, hrZones, unit, rpe: '2/10', recoveryMode: RECOVERY_MODES.jog_or_walk })
    ],
    repConfig: rc0,
    doseCheck: evaluateDoseSufficiency({ category: 'alactic_strides', metricValue: rc0.reps, metricUnit: 'strides', volumeScale: 1.0, weekdayMin: 60 }),
    tip: 'Keep the jog effortless; short strides keep muscle tension ready for tomorrow morning.'
  });

  const rc1 = resolveOptionReps(resolveRep, 'd1_flat_accels', { reps: 4, minReps: 2, maxReps: 8, unitLabel: '× 10s accels' });
  const opt1 = makeD1({
    optionId: 'd1_flat_accels',
    whyChoose: 'Alactic 10s accelerations with full walk/stand rest for ultra-fresh legs.',
    title: `D-1 Shakeout + ${rc1.reps}×10s Flat Accels`,
    subtitle: 'Zero-fatigue alactic neural priming',
    segments: [
      makeSegment({ phase: 'MAIN', text: '14 min Easy Shakeout Jog', durationMin: 14, zoneKey: 'easy', paces, hrZones, unit, rpe: '2.5/10' }),
      makeSegment({ phase: 'STRIDES', text: `${rc1.reps} × 10s Smooth Flat Accelerations`, durationMin: Math.max(1, Math.round(rc1.reps * 0.2)), zoneKey: 'strides', paces, hrZones, unit, rpe: '7.5/10' }),
      makeSegment({ phase: 'REC', text: `60s walk or stand between accelerations (${rc1.reps} min)`, durationMin: rc1.reps, zoneKey: 'easy', paces, hrZones, unit, rpe: '1.5/10', recoveryMode: RECOVERY_MODES.walk_or_stand })
    ],
    repConfig: rc1,
    doseCheck: evaluateDoseSufficiency({ category: 'alactic_strides', metricValue: rc1.reps, metricUnit: 'accels', volumeScale: 1.0, weekdayMin: 60 }),
    tip: 'Full walk/stand recovery leaves zero residual metabolic fatigue.'
  });

  const rc2 = resolveOptionReps(resolveRep, 'd1_grass_diagonals', { reps: 6, minReps: 3, maxReps: 10, unitLabel: '× 80m diag' });
  const opt2 = makeD1({
    optionId: 'd1_grass_diagonals',
    whyChoose: 'Soft-surface grass diagonals if racing on road shoes tomorrow.',
    title: `D-1 Grass Shakeout + ${rc2.reps}×80m Diagonals`,
    subtitle: 'Soft-footing elastic wake-up',
    segments: [
      makeSegment({ phase: 'MAIN', text: '12 min Easy Grass Jog', durationMin: 12, zoneKey: 'easy', paces, hrZones, unit, rpe: '2.5/10' }),
      makeSegment({ phase: 'STRIDES', text: `${rc2.reps} × 80m Smooth Grass Diagonals`, durationMin: Math.max(1, Math.round(rc2.reps * 0.2)), zoneKey: 'strides', paces, hrZones, unit, rpe: '7/10' }),
      makeSegment({ phase: 'REC', text: `Walk/jog end-lines between diagonals (${Math.max(2, Math.round(rc2.reps * 0.65))} min)`, durationMin: Math.max(2, Math.round(rc2.reps * 0.65)), zoneKey: 'easy', paces, hrZones, unit, rpe: '2/10', recoveryMode: RECOVERY_MODES.jog_or_walk })
    ],
    repConfig: rc2,
    doseCheck: evaluateDoseSufficiency({ category: 'alactic_strides', metricValue: rc2.reps, metricUnit: 'diagonals', volumeScale: 1.0, weekdayMin: 60 }),
    tip: 'Protects legs from pavement impact 24h before gun time.'
  });

  const rc3 = resolveOptionReps(resolveRep, 'd1_spin_prime', { reps: 4, minReps: 2, maxReps: 8, unitLabel: '× 12s spin' });
  const opt3 = makeD1({
    optionId: 'd1_spin_prime',
    whyChoose: 'Zero-impact spin + cadence primers if ankles/calves feel tight on travel day.',
    title: `D-1 Zero-Impact Spin + ${rc3.reps} Primers`,
    subtitle: '0 km running impact · neural activation',
    segments: [
      makeSegment({ phase: 'MAIN', text: '16 min Light Spin (zero resistance, easy breathing)', durationMin: 16, zoneKey: 'easy', paces, hrZones, unit, rpe: '2/10', paceSecOverride: 0 }),
      makeSegment({ phase: 'STRIDES', text: `${rc3.reps} × 12s High-Cadence Spin-Ups (110+ rpm, light gear)`, durationMin: 1, zoneKey: 'strides', paces, hrZones, unit, rpe: '6/10', paceSecOverride: 0 }),
      makeSegment({ phase: 'REC', text: `45s easy pedal between spin-ups (${Math.max(2, Math.round(rc3.reps * 0.75))} min)`, durationMin: Math.max(2, Math.round(rc3.reps * 0.75)), zoneKey: 'easy', paces, hrZones, unit, rpe: '1.5/10', paceSecOverride: 0, recoveryMode: RECOVERY_MODES.must_jog })
    ],
    repConfig: rc3,
    doseCheck: evaluateDoseSufficiency({ category: 'alactic_strides', metricValue: rc3.reps, metricUnit: 'primers', volumeScale: 1.0, weekdayMin: 60 }),
    tip: 'Opens up hip flexors and warms legs on race travel days without any ground impact.'
  });

  return { primary: opt0, options: [opt0, opt1, opt2, opt3] };
}

function buildRaceDayBundle({ targetRaceDist, paces, hrZones, predictions, unit }) {
  const stimulusTag = `Race Day Peak Execution (${targetRaceDist.id})`;
  const predSec = predictions[targetRaceDist.id] || predictions['HM'];
  const raceDurationMin = Math.max(15, Math.round(predSec / 60));
  const racePaceSec = predSec / targetRaceDist.km;
  const racePaceStr = formatPace(racePaceSec, unit, true);

  let zoneKey = 'ceiling';
  let wuMin = 15;
  let fuelingNote = '';
  let splitEven = '';
  let splitNeg = '';
  let splitHeat = '';
  let splitRhythm = '';

  const d10 = unit === 'mi' ? '6 mi' : '10 km';
  const d32 = unit === 'mi' ? '20 mi' : '32 km';
  const dEnd = unit === 'mi' ? '26.2 mi' : '42.2 km';

  if (targetRaceDist.id === 'M') {
    zoneKey = 'mp';
    wuMin = 8;
    fuelingNote = 'Target 60–90g carbs/hr (gel every 25–30 min + water/electrolytes). Carb-load 48h prior.';
    splitEven = `0–${d10}: Hold ${formatHrRange(hrZones.mp, false)} (${racePaceStr}). ${d10}–${d32}: Lock rhythm & fuel every 25m. ${d32}–${dEnd}: Push effort.`;
    splitNeg = `Start ${formatPace(racePaceSec + 4, unit, true)} through half-way, settle onto ${racePaceStr} to ${d32}, then race the final ${d10}.`;
    splitHeat = `In heat/humidity: cap HR at ${hrZones.mp.max} bpm through ${d32} regardless of pace; hydrate every aid station.`;
    splitRhythm = `Use steady cadence & effort cues up hills/wind, letting pace float ±3s/${unit} to keep metabolic cost level.`;
  } else if (targetRaceDist.id === 'HM') {
    zoneKey = 'subTMed';
    wuMin = 12;
    fuelingNote = 'Take 1–2 gels (at 35–40 min and 65–70 min) + light pre-race carbs 2–3h prior.';
    splitEven = `First third: Hold ${hrZones.subTMed.min}–${hrZones.subTMed.max} bpm (${racePaceStr}). Middle: Settle near ${hrZones.lt2.lthr - 3} bpm. Final third: Push toward LT2+.`;
    splitNeg = `Open 3–4s/${unit} relaxed for first 20 min, match ${racePaceStr} at halfway, and close final 5K aggressively.`;
    splitHeat = `Hot-weather cap: stay ≤ ${hrZones.lt2.lthr - 2} bpm until final 5K to prevent late cardiac drift collapse.`;
    splitRhythm = `Run relaxed Sub-T rhythm through 15 km, ignoring early surges, then race the final 6 km.`;
  } else if (targetRaceDist.id === '15K') {
    zoneKey = 'subTShort';
    wuMin = 15;
    fuelingNote = 'Optional 1 gel at 30–35 min; hydrate pre-race.';
    splitEven = `Controlled opening @ ${racePaceStr}; settle at LTHR (${hrZones.lt2.lthr} bpm) mid-race and kick final 20%.`;
    splitNeg = `First 5K smooth at Sub-T Short, middle 5K at LT2, race final 5K by effort.`;
    splitHeat = `Respect HR cap ${hrZones.lt2.lthr} bpm for first 10K in warm weather.`;
    splitRhythm = `Keep breathing rhythmic (2-2 pattern) through two-thirds distance before shifting gears.`;
  } else if (targetRaceDist.id === '10K') {
    zoneKey = 'cv';
    wuMin = 18;
    fuelingNote = 'Light carb breakfast 2.5h before gun + 15–18 min WU with 4 strides.';
    splitEven = `Even splits @ ${racePaceStr}. Expect HR to reach ${hrZones.lt2.lthr} bpm by 30% distance and climb to ${hrZones.ceiling.max} bpm late.`;
    splitNeg = `Hold 2–3s/${unit} back in first 20%, lock target pace mid-race, kick hard final 20%.`;
    splitHeat = `Monitor breathing/HR early; shorten warm-up to 10 min in high heat.`;
    splitRhythm = `Lock into CV rhythm km 1–6, surge smoothly through km 7–8, kick final 2 km.`;
  } else {
    zoneKey = 'ceiling';
    wuMin = 20;
    fuelingNote = '20 min progressive warm-up with 4 × 15s strides 10 min before start.';
    splitEven = `Controlled opening @ ${racePaceStr} (never sprint first 400m!). Attack the 3rd quarter and empty the tank in final 600m.`;
    splitNeg = `Run opening ${unit} 3s calmer than goal pace, pass fading runners mid-race, sprint final 400m.`;
    splitHeat = `Trim warm-up to 12 min in hot conditions and pre-cool before start.`;
    splitRhythm = `Stay relaxed through the 1st half, engage arms at 3K, kick from 600m out.`;
  }

  const hrObj = hrZones[zoneKey] || hrZones.ceiling;
  const cdMin = targetRaceDist.id === 'M' ? 0 : 8;

  const makeRaceOption = (optionId, titleSuffix, whyChoose, tipText, customWu = wuMin) => {
    const segments = [
      makeSegment({
        phase: 'WU',
        text: `${customWu} min Pre-Race Warm-Up + 3–4 strides`,
        durationMin: customWu,
        zoneKey: 'easy',
        paces, hrZones, unit, rpe: '3/10'
      }),
      {
        phase: 'RACE',
        text: `${targetRaceDist.label} RACE — Target ${racePaceStr} (Est. ${formatDuration(predSec)})`,
        durationMin: raceDurationMin,
        zoneKey,
        paceSecOverride: null,
        recoveryMode: null,
        paceRange: racePaceStr,
        hrRange: `${hrObj.min}–${hrZones.ceiling.max} bpm`,
        hrCap: null,
        rpe: '9.5–10/10'
      }
    ];
    if (cdMin > 0) {
      segments.push(makeSegment({
        phase: 'CD',
        text: `${cdMin} min Easy Cool-Down walk/jog`,
        durationMin: cdMin,
        zoneKey: 'easy',
        paces, hrZones, unit, rpe: '2/10'
      }));
    }
    return {
      optionId,
      stimulusTag,
      whyChoose,
      type: 'race',
      title: `RACE DAY: ${targetRaceDist.label}${titleSuffix}`,
      subtitle: `Est. ${formatDuration(predSec)} @ ${racePaceStr}`,
      badge: 'RACE DAY',
      totalMin: customWu + raceDurationMin + cdMin,
      estKm: Math.round((targetRaceDist.km + (customWu * 0.18) + (cdMin * 0.15)) * 10) / 10,
      segments,
      intensityMinutes: computeIntensityMinutes(segments),
      strengthAddon: null,
      fuelingNote,
      coachingTip: tipText
    };
  };

  const opt0 = makeRaceOption('race_even', '', 'Default: optimal even-split VDOT race execution.', splitEven);
  const opt1 = makeRaceOption('race_negative', ' (Negative Split)', 'Conservative start to finish strongest in the final third.', splitNeg);
  const opt2 = makeRaceOption('race_heat', ' (Heat / HR-Governed)', 'Shortened warm-up & HR-capped early pacing for warm/humid race days.', splitHeat, Math.max(6, wuMin - 6));
  const opt3 = makeRaceOption('race_even_effort', ' (Even-Effort / Rolling)', 'Effort-governed pacing for windy or undulating race courses.', splitRhythm);

  return { primary: opt0, options: [opt0, opt1, opt2, opt3] };
}

function applyTaperDayBundle({ baseBundle, dateISO, dow, weekIndex, daysOut, taperDays, targetRaceDist, state, paces, hrZones, endDate }) {
  const unit = state.unit || 'km';
  const predictions = resolvePaces(state).predictions;
  const { safeRest, safeLr } = getOrderedActiveDays(state.restDay, state.longRunDay);

  if (daysOut === 0) {
    return buildRaceDayBundle({ targetRaceDist, paces, hrZones, predictions, unit });
  }

  if (taperDays <= 0) {
    return baseBundle;
  }

  const ratio = clamp(daysOut / Math.max(1, taperDays), 0, 1);
  const scale = clamp(0.38 + 0.62 * Math.pow(ratio, 1.15), 0.35, 0.90);
  const dateResolveRep = makeRepResolver(state, dateISO, scale);

  if (daysOut === 1) {
    if (taperDays <= 2) {
      return buildRestOptions({
        paces, hrZones, unit, badge: 'D-1 REST',
        tip: 'Final day rest before Race Day — stay off your feet, hydrate, and trust the work.'
      });
    }
    return buildD1ShakeoutBundle({ paces, hrZones, unit, resolveRep: makeRepResolver(state, dateISO, 1.0) });
  }

  if (daysOut === 2) {
    const isLongRace = targetRaceDist.id === 'HM' || targetRaceDist.id === 'M';
    return buildRestOptions({
      paces, hrZones, unit, badge: 'D-2 REST & LOAD',
      tip: isLongRace
        ? 'Rest / 15 min light walk. Prioritize carbohydrates (8–10g/kg for Marathon), fluids, and early sleep.'
        : 'Rest / 15 min mobility & walk. Keep legs fresh for tomorrow’s short shakeout.'
    });
  }

  if (baseBundle.primary.type === 'rest') {
    return baseBundle;
  }

  // Determine exact Dress Rehearsal day so it never collides with Rest Day
  let dressDay = null;
  if (taperDays >= 6) {
    const d4Dow = isoWeekday(addDaysISO(endDate, -4));
    dressDay = d4Dow === safeRest ? 5 : 4;
  } else if (taperDays >= 4) {
    const d3Dow = isoWeekday(addDaysISO(endDate, -3));
    dressDay = (d3Dow === safeRest && taperDays >= 5) ? 4 : 3;
  }

  if (dressDay !== null && daysOut === dressDay) {
    return buildDressRehearsalBundle({ targetRaceDist, paces, hrZones, unit, resolveRep: makeRepResolver(state, dateISO, 1.0) });
  }

  // Within Race Week (D-6..D-3) on non-dressDay, non-rest days: force Taper Pure Easy Z1
  // so there are ZERO back-to-back quality sessions adjacent to Dress Rehearsal or Race Day.
  if (daysOut <= 6) {
    const easyTaperMin = clamp(Math.round((state.weekdayMin || 60) * Math.max(0.45, scale)), 25, 42);
    const easyBundle = buildEasyOptions({
      totalMin: easyTaperMin,
      paces, hrZones, unit, addon: 'none', excludeHills: true,
      resolveRep: dateResolveRep,
      volumeScale: Math.max(0.45, scale),
      weekdayMin: state.weekdayMin || 60,
      tip: `Race-week Taper Easy (D-${daysOut}): strictly Zone 1 (<LT1) to prevent back-to-back fatigue before Race Day.`
    });
    const opts = easyBundle.options.map((o, idx) => ({
      ...o,
      optionId: `raceweek_easy_${o.optionId}`,
      type: 'taper',
      badge: `TAPER · D-${daysOut}`,
      title: idx === 0 ? `Taper Easy (${o.totalMin} min)` : `Taper: ${o.title}`
    }));
    return { primary: opts[0], options: opts };
  }

  // Within final 10 days on Long Run day, drop heavy late-run fatigue in favor of crisp Z1 Taper LR options
  if (dow === safeLr && daysOut <= 10) {
    const lrBundle = buildLongRunOptions({
      primaryStyle: 'easy',
      totalMin: Math.round((state.longRunMin || 120) * scale * 0.78),
      paces, hrZones, unit, volumeScale: 1.0,
      resolveRep: dateResolveRep,
      weekdayMin: state.weekdayMin || 60,
      tip: 'Taper long run: shortened and kept strictly Zone 1 (< LT1) so glycogen rebounds completely.'
    });
    const opts = lrBundle.options.map((o, idx) => ({
      ...o,
      optionId: `taper_lr_${o.optionId}`,
      type: 'taper',
      badge: `TAPER (${Math.round(scale * 100)}%)`,
      title: idx === 0 ? `Taper Long Run (${o.totalMin} min)` : `Taper LR: ${o.title}`
    }));
    return { primary: opts[0], options: opts };
  }

  // Re-generate that day cleanly at exact native volumeScale (so rep counts & minutes match 100%)
  const scaledWeek = buildMethodWeek({
    methodId: state.method,
    weekIndex,
    state,
    paces,
    hrZones,
    volumeScale: scale,
    suppressStrength: daysOut <= 7,
    resolveRep: dateResolveRep
  });
  const scaledBundle = scaledWeek[dow] || baseBundle;
  const opts = scaledBundle.options.map((o) => ({
    ...o,
    type: o.type === 'rest' ? 'rest' : 'taper',
    badge: `TAPER (${Math.round(scale * 100)}%)`,
    title: o.type === 'rest' ? o.title : `Taper: ${o.title}`,
    coachingTip: `Taper volume natively scaled to ~${Math.round(scale * 100)}% while preserving neuromuscular rhythm. ${o.coachingTip}`
  }));

  return { primary: opts[0], options: opts };
}

/**
 * Generates the complete day-by-day & week-by-week training plan.
 */
export function generateTrainingPlan(state) {
  const hrZones = resolveHrZones(state);
  const { vdot, paces, predictions, weatherFactor } = resolvePaces(state);
  const unit = state.unit || 'km';
  const startDate = state.startDate;
  const notices = [];

  let endDate;
  let effectiveTaperDays = 0;
  const targetRaceDist = RACE_DISTANCES.find((d) => d.id === state.targetRaceDistId) || RACE_DISTANCES[3];

  if (state.planMode === 'race') {
    endDate = state.raceDate && diffDaysISO(startDate, state.raceDate) >= 0
      ? state.raceDate
      : addDaysISO(startDate, 83);
    if (state.raceDate && diffDaysISO(startDate, state.raceDate) < 0) {
      notices.push('Target race date was earlier than Start Date; adjusted to 12 weeks from start.');
    }
    const totalDays = diffDaysISO(startDate, endDate) + 1;
    const requestedTaper = state.taperMode === 'custom'
      ? clamp(Math.round(Number(state.customTaperDays) || 0), 0, 28)
      : getSuggestedTaperDays(targetRaceDist.id);

    if (requestedTaper > totalDays - 1) {
      effectiveTaperDays = Math.max(0, totalDays - 1);
      notices.push(`Race is only ${totalDays} days away, so taper was automatically clamped from ${requestedTaper} to ${effectiveTaperDays} days.`);
    } else {
      effectiveTaperDays = requestedTaper;
    }
  } else {
    const durVal = clamp(Math.round(Number(state.durationValue) || 12), 1, state.durationUnit === 'months' ? 12 : 52);
    endDate = state.durationUnit === 'months'
      ? addMonthsEndISO(startDate, durVal)
      : addDaysISO(startDate, durVal * 7 - 1);
  }

  const totalDays = Math.max(1, diffDaysISO(startDate, endDate) + 1);
  const deloadEvery = Number(state.deloadEvery) || 0;

  const startDow = isoWeekday(startDate);
  const firstMondayISO = addDaysISO(startDate, -(startDow - 1));

  const daysList = [];
  const weekCache = new Map();
  const ratchetPlacedWeeks = new Set();
  const selectedAlts = state.selectedAlternatives || {};
  const customRepsByDate = state.customRepsByDate || {};

  for (let i = 0; i < totalDays; i++) {
    const dateISO = addDaysISO(startDate, i);
    const dow = isoWeekday(dateISO);
    const weekIndex = Math.floor(diffDaysISO(firstMondayISO, dateISO) / 7);

    if (!weekCache.has(weekIndex)) {
      let isDeload = false;
      if (deloadEvery > 0 && (weekIndex + 1) % deloadEvery === 0) {
        if (state.planMode === 'race') {
          const weekEndISO = addDaysISO(firstMondayISO, weekIndex * 7 + 6);
          const taperStartISO = addDaysISO(endDate, -effectiveTaperDays);
          if (diffDaysISO(weekEndISO, taperStartISO) > 10) {
            isDeload = true;
          }
        } else {
          isDeload = true;
        }
      }

      const weekScale = isDeload ? 0.72 : 1.0;
      const weekMap = buildMethodWeek({
        methodId: state.method,
        weekIndex,
        state,
        paces,
        hrZones,
        volumeScale: weekScale,
        suppressStrength: false,
        resolveRep: makeRepResolver(state, null, weekScale)
      });

      if (isDeload) {
        for (let d = 1; d <= 7; d++) {
          const b = weekMap[d];
          if (b && b.primary.type !== 'rest') {
            b.options = b.options.map((o) => ({
              ...o,
              badge: o.type === 'rest' ? o.badge : `DELOAD · ${o.badge}`
            }));
            b.primary = b.options[0];
          }
        }
      }

      weekCache.set(weekIndex, { weekMap, isDeload, weekScale });
    }

    const { weekMap, isDeload, weekScale } = weekCache.get(weekIndex);
    let dayBundle = weekMap[dow];
    let daysOut = null;
    let isTaperDay = false;
    let isRaceDay = false;

    if (state.planMode === 'race') {
      daysOut = diffDaysISO(dateISO, endDate);
      if (daysOut === 0) {
        isRaceDay = true;
        dayBundle = applyTaperDayBundle({ baseBundle: dayBundle, dateISO, dow, weekIndex, daysOut: 0, taperDays: effectiveTaperDays, targetRaceDist, state, paces, hrZones, endDate });
      } else if (daysOut > 0 && daysOut <= effectiveTaperDays) {
        isTaperDay = true;
        dayBundle = applyTaperDayBundle({ baseBundle: dayBundle, dateISO, dow, weekIndex, daysOut, taperDays: effectiveTaperDays, targetRaceDist, state, paces, hrZones, endDate });
      }
    }

    if (!isRaceDay && !isTaperDay && customRepsByDate[dateISO]) {
      const dateWeekMap = buildMethodWeek({
        methodId: state.method,
        weekIndex,
        state,
        paces,
        hrZones,
        volumeScale: weekScale,
        suppressStrength: false,
        resolveRep: makeRepResolver(state, dateISO, weekScale)
      });
      const dateBundle = dateWeekMap[dow];
      if (dateBundle) {
        if (isDeload && dateBundle.primary.type !== 'rest') {
          dateBundle.options = dateBundle.options.map((o) => ({
            ...o,
            badge: o.type === 'rest' ? o.badge : `DELOAD · ${o.badge}`
          }));
          dateBundle.primary = dateBundle.options[0];
        }
        dayBundle = dateBundle;
      }
    }

    const desiredAltId = selectedAlts[dateISO];
    const chosenWorkout = dayBundle.options.find((o) => o.optionId === desiredAltId) || dayBundle.primary;

    let ratchetNote = null;
    if (
      !isTaperDay &&
      !isRaceDay &&
      weekIndex > 0 &&
      weekIndex % 4 === 0 &&
      !ratchetPlacedWeeks.has(weekIndex) &&
      chosenWorkout.type !== 'rest'
    ) {
      ratchetPlacedWeeks.add(weekIndex);
      ratchetNote = `4-Week HR Ratchet Check: If your Long Sub-T final-rep HR averaged ≤ ${hrZones.subTLong.max - 5} bpm over the last 2 weeks in comparable weather, tighten all training paces by 3–4 sec/${unit}.`;
    }

    daysList.push({
      dateISO,
      dow,
      dayName: DAY_NAMES_SHORT[dow - 1],
      dayFull: DAY_NAMES_FULL[dow - 1],
      weekIndex,
      isDeload,
      isTaperDay,
      isRaceDay,
      daysOut,
      ratchetNote,
      workout: chosenWorkout,
      options: dayBundle.options,
      activeOptionId: chosenWorkout.optionId,
      isAlternativeActive: chosenWorkout.optionId !== dayBundle.primary.optionId
    });
  }

  // Group into calendar weeks (Mon..Sun)
  const weeksMap = new Map();
  for (const day of daysList) {
    if (!weeksMap.has(day.weekIndex)) {
      const mondayISO = addDaysISO(firstMondayISO, day.weekIndex * 7);
      const sundayISO = addDaysISO(mondayISO, 6);
      weeksMap.set(day.weekIndex, {
        weekNumber: day.weekIndex + 1,
        weekIndex: day.weekIndex,
        startISO: mondayISO,
        endISO: sundayISO,
        cycleLabel: day.weekIndex % 2 === 0 ? 'Week A' : 'Week B',
        isDeload: day.isDeload,
        hasTaper: false,
        hasRace: false,
        slots: Array(7).fill(null),
        totalKm: 0,
        totalMin: 0,
        intensityMinutes: { z1: 0, z2_mp: 0, z3_subT: 0, z4_ceiling: 0 }
      });
    }
    const wk = weeksMap.get(day.weekIndex);
    wk.slots[day.dow - 1] = day;
    wk.totalKm = Math.round((wk.totalKm + day.workout.estKm) * 10) / 10;
    wk.totalMin += day.workout.totalMin;
    wk.intensityMinutes.z1 += day.workout.intensityMinutes.z1;
    wk.intensityMinutes.z2_mp += day.workout.intensityMinutes.z2_mp;
    wk.intensityMinutes.z3_subT += day.workout.intensityMinutes.z3_subT;
    wk.intensityMinutes.z4_ceiling += day.workout.intensityMinutes.z4_ceiling;
    if (day.isTaperDay) wk.hasTaper = true;
    if (day.isRaceDay) wk.hasRace = true;
  }

  const weeks = Array.from(weeksMap.values()).map((wk) => {
    let phase = 'Build / Evergreen';
    let phaseType = 'normal';
    if (wk.hasRace) {
      phase = 'Race Week';
      phaseType = 'race';
    } else if (wk.hasTaper) {
      phase = 'Taper';
      phaseType = 'taper';
    } else if (wk.isDeload) {
      phase = 'Micro-Deload';
      phaseType = 'deload';
    } else if (state.method === 'nsa_plus') {
      phase = wk.cycleLabel === 'Week A' ? 'Week A · Ceiling' : 'Week B · Durability';
    } else if (state.method === 'pure_nsa' && state.nsaBiweeklyDurability) {
      phase = wk.cycleLabel === 'Week A' ? 'Week A · 3× Sub-T' : 'Week B · Durability';
    } else if (state.method === 'daniels_2q') {
      phase = wk.cycleLabel === 'Week A' ? 'Week A · I+T+2Q' : 'Week B · R+T+MP';
    } else if (state.method === 'tinman_cv') {
      phase = wk.cycleLabel === 'Week A' ? 'Week A · CV+Tempo' : (state.excludeHills ? 'Week B · CV+Combo' : 'Week B · CV+Hills');
    } else if (state.method === 'pfitz_endurance') {
      phase = wk.cycleLabel === 'Week A' ? 'Week A · LT+MLR+Prog' : 'Week B · LT+MLR+MP';
    } else if (state.method === 'hansons_sos') {
      phase = wk.cycleLabel === 'Week A' ? 'Week A · Speed+MP' : 'Week B · Strength+MP';
    } else if (state.method === 'concurrent') {
      phase = wk.cycleLabel === 'Week A' ? 'Week A · Easy LR' : 'Week B · Durability LR';
    } else if (state.method === 'seiler_polarized') {
      phase = '80/20 Polarized';
    } else if (state.method === 'klaas_lok_eim') {
      phase = 'EIM Souplesse';
    }
    return { ...wk, phase, phaseType };
  });

  const totalKm = Math.round(daysList.reduce((s, d) => s + d.workout.estKm, 0) * 10) / 10;
  const totalMin = daysList.reduce((s, d) => s + d.workout.totalMin, 0);
  const totalsInt = daysList.reduce(
    (acc, d) => ({
      z1: acc.z1 + d.workout.intensityMinutes.z1,
      z2_mp: acc.z2_mp + d.workout.intensityMinutes.z2_mp,
      z3_subT: acc.z3_subT + d.workout.intensityMinutes.z3_subT,
      z4_ceiling: acc.z4_ceiling + d.workout.intensityMinutes.z4_ceiling
    }),
    { z1: 0, z2_mp: 0, z3_subT: 0, z4_ceiling: 0 }
  );

  const nonZeroInt = Math.max(1, totalsInt.z1 + totalsInt.z2_mp + totalsInt.z3_subT + totalsInt.z4_ceiling);
  const fullWeeksFactor = totalDays / 7;

  return {
    startDate,
    endDate,
    totalDays,
    totalWeeks: weeks.length,
    effectiveTaperDays,
    targetRaceDist,
    vdot,
    weatherFactor,
    paces,
    hrZones,
    predictions,
    notices,
    days: daysList,
    weeks,
    summary: {
      totalKm,
      totalMin,
      avgWeeklyKm: Math.round((totalKm / fullWeeksFactor) * 10) / 10,
      avgWeeklyMin: Math.round(totalMin / fullWeeksFactor),
      intensityMinutes: totalsInt,
      intensityPct: {
        z1: Math.round((totalsInt.z1 / nonZeroInt) * 100),
        z2_mp: Math.round((totalsInt.z2_mp / nonZeroInt) * 100),
        z3_subT: Math.round((totalsInt.z3_subT / nonZeroInt) * 100),
        z4_ceiling: Math.round((totalsInt.z4_ceiling / nonZeroInt) * 100)
      }
    }
  };
}
