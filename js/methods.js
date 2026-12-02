// Training Methods Engine: 10 Research-Backed Methods + Flat-Only Mode + Stimulus-Matched Alternatives + Explicit Recovery Modalities

import { clamp, formatHrRange, formatPace, formatPaceRange } from './physiology.js';

export const RECOVERY_MODES = {
  must_jog: {
    code: 'must_jog',
    label: 'MUST JOG (Active Easy Jog)',
    short: '🏃 MUST JOG',
    paceMult: 1.18,
    reason: 'Keeps cardiac stroke volume & VO2 kinetics elevated for the next rep; do not walk or stand.'
  },
  must_float: {
    code: 'must_float',
    label: 'MUST FLOAT (Steady Aerobic)',
    short: '⚡ MUST FLOAT',
    paceMult: null,
    reason: 'Maintains fast aerobic speed to drive MCT1 lactate-shuttle oxidation; never drop to a slow jog.'
  },
  walk_or_stand: {
    code: 'walk_or_stand',
    label: 'MUST WALK OR STAND',
    short: '🚶/🧍 WALK OR STAND',
    paceMult: 2.1,
    reason: 'Maximizes ATP-CP phosphocreatine resynthesis (~25–30s half-life) without generating lactate.'
  },
  must_walk: {
    code: 'must_walk',
    label: 'MUST WALK (Brisk Walk)',
    short: '🚶 MUST WALK',
    paceMult: 1.75,
    reason: 'Unloads eccentric calf/Achilles impact while keeping light venous return.'
  },
  jog_or_walk: {
    code: 'jog_or_walk',
    label: 'JOG OR WALK (Keep Moving)',
    short: '🚶/🏃 JOG OR WALK',
    paceMult: 1.38,
    reason: 'Clears metabolites and keeps tendons warm without elevating heart rate; avoid standing stiff.'
  },
  any: {
    code: 'any',
    label: 'ANY: Slow Jog, Walk, or Stand',
    short: '✅ ANY (JOG/WALK/STAND)',
    paceMult: 1.45,
    reason: 'Sub-T targets 2–3 mmol/L metabolic signaling, not VO2max kinetics—jog on roads, or walk/stand on track, treadmill, or in heat.'
  }
};

export const METHOD_DEFINITIONS = [
  {
    id: 'nsa_plus',
    name: 'NSA+ Evergreen 14-Day Loop',
    shortName: 'NSA+ Evergreen',
    tag: 'Recommended · Balanced',
    category: 'Threshold + Durability',
    summary:
      'Preserves your 30-min Sub-T backbone while alternating weekends between Ceiling (30/15s or Bakken X-Factor) and Pre-Fatigued Durability Long Runs (MP/Sub-T after 75–80m easy).',
    bestFor: 'Year-round readiness from 5K to Marathon without macro-periodization.',
    research: 'Synthesizes Casado, Bakken, Foster & Tjelta (2023), Rønnestad (2020), and Zanini/Malinen (2025–2026) durability.',
    qualityDaysPerWeek: '2.5–3 (Alternating A/B)'
  },
  {
    id: 'pure_nsa',
    name: 'Pure Norwegian Singles (NSA)',
    shortName: 'Pure NSA',
    tag: 'Classic Threshold',
    category: 'Sub-Threshold',
    summary:
      'Classic 3× weekly 30-min Sub-Threshold sessions (Short, Medium, Long reps) strictly capped under LTHR, paired with easy aerobic volume and an optional biweekly durability long run.',
    bestFor: 'Maximal aerobic threshold consistency with minimal muscular soreness.',
    research: 'Marius Bakken / James "sirpoc" Copeland single-session sub-threshold accumulation (~20–25% quality in Zone 2/3).',
    qualityDaysPerWeek: '3 (or 2 + Durability LR)'
  },
  {
    id: 'seiler_polarized',
    name: 'Seiler Classic 80/20 Polarized (4×8m)',
    shortName: 'Seiler 80/20 (4×8m)',
    tag: 'Classic Polarized',
    category: 'Polarized',
    summary:
      'True bimodal distribution: ~80%+ strictly under LT1 coupled with 2 high-intensity aerobic sessions (Seiler 4×8m @ 90–95% HRpeak + 30/15s or X-Factor) and minimal middle-zone gray work.',
    bestFor: 'Expanding VO2peak and cardiac stroke volume while keeping easy days genuinely restorative.',
    research: 'Dr. Stephen Seiler et al. (Scand J Med Sci Sports, 2013): 4×8 min protocol outperformed 4×4m & 4×16m for VO2peak & submax gains.',
    qualityDaysPerWeek: '2 Polarized HIT'
  },
  {
    id: 'polarized',
    name: 'Polarized 30/15 + Extended Sub-T Hybrid',
    shortName: 'Polarized Hybrid',
    tag: '5K–HM Sharpener',
    category: 'Polarized / Hybrid',
    summary:
      'Strictly Zone 1 easy days (<LT1) paired with two high-return sessions: Rønnestad 30/15 VO2max micro-intervals and one extended 35-min Sub-T session.',
    bestFor: 'Athletes plateaued on threshold-only work who want to raise their VO2max ceiling rapidly.',
    research: 'Rønnestad et al. (2015/2020) 30/15s + Rosenblat et al. (2025) IPD network meta-analysis.',
    qualityDaysPerWeek: '2 High-ROI'
  },
  {
    id: 'daniels_2q',
    name: "Jack Daniels' 2Q Running Formula",
    shortName: "Daniels' 2Q",
    tag: 'VDOT Classic',
    category: 'Multi-Gear VDOT',
    summary:
      'Two structured Quality (Q) sessions every week rotating systematically through I (VO2max), R (Repetition speed), T (Cruise Threshold), and M (Marathon Pace) with easy E-pace mileage between.',
    bestFor: 'Balanced all-system VDOT progression across 5K, 10K, HM, and Marathon.',
    research: "Dr. Jack Daniels, Daniels' Running Formula (4th Ed.): concurrent E, M, T, I, and R stimulus.",
    qualityDaysPerWeek: '2 Structured Q Days'
  },
  {
    id: 'tinman_cv',
    name: 'Tinman Critical Velocity (CV) System',
    shortName: 'Tinman CV',
    tag: 'CV + 200s',
    category: 'Pyramidal / CV',
    summary:
      'Centers on Critical Velocity (~90% VO2max / ~32-min race effort) plus fast 200m neuromuscular mechanics, paired with Tinman Tempo (or uphill/flat power) and a controlled progressive long run.',
    bestFor: '5K–Half Marathon cruising speed and Type IIa slow-twitch fiber conversion without track burnout.',
    research: 'Coach Tom "Tinman" Schwartz CV framework: high stimulus-to-fatigue ratio just above LT2.',
    qualityDaysPerWeek: '2 Quality + Prog LR'
  },
  {
    id: 'pfitz_endurance',
    name: 'Pfitzinger Threshold & Endurance (LT + MLR)',
    shortName: 'Pfitzinger LT+MLR',
    tag: 'High Endurance',
    category: 'Endurance / HM-M',
    summary:
      'Builds deep aerobic durability via a continuous Lactate Threshold (LT) tempo run, a midweek Medium-Long Run (MLR, ~125% weekday duration), and a fast-finish Endurance Long Run.',
    bestFor: 'Half Marathon and Marathon aerobic stamina, glycogen sparing, and late-race strength.',
    research: 'Pete Pfitzinger & Scott Douglas (Advanced Marathoning / Faster Road Racing).',
    qualityDaysPerWeek: '1 LT + 1 MLR + 1 LR'
  },
  {
    id: 'hansons_sos',
    name: 'Hansons Cumulative Fatigue (SOS)',
    shortName: 'Hansons SOS',
    tag: 'Cumulative Fatigue',
    category: 'Marathon / HM Specific',
    summary:
      'Distributes stress evenly across 6 days using Something Of Substance (SOS): midweek Speed/Strength intervals, a dedicated Marathon-Pace Tempo, and a steady moderate Long Run on pre-fatigued legs.',
    bestFor: 'Marathoners wanting consistent 6-day rhythm without massive 3-hour Sunday spikes.',
    research: 'Keith & Kevin Hanson / Luke Humphrey cumulative-fatigue marathon model.',
    qualityDaysPerWeek: '2 SOS + Steady LR'
  },
  {
    id: 'klaas_lok_eim',
    name: 'Klaas Lok Easy Interval Method (EIM)',
    shortName: 'Klaas Lok EIM',
    tag: 'Souplesse / Low-Impact',
    category: 'Aerobic Intervals',
    summary:
      'Replaces monotonous slow runs with frequent, relaxed aerobic intervals (200m, 400m, 1000m) separated by generous walk/jog recoveries, plus a light fartlek long run.',
    bestFor: 'Runners who prefer rhythmic stride reactivity ("souplesse") and crisp biomechanics over steady grinding.',
    research: 'Herman Verheul & Klaas Lok (The Easy Interval Method / Souplessemethode).',
    qualityDaysPerWeek: '4–5 Aerobic Interval Days'
  },
  {
    id: 'concurrent',
    name: 'Canova / Magness Lactate-Shuttle Over/Unders',
    shortName: 'Concurrent Over/Under',
    tag: 'Canova / Magness',
    category: 'Lactate Shuttle',
    summary:
      'Pairs midweek CV + 200m economy work with Canova continuous Over/Under alternations (Sub-T / Steady Float) and alternating Easy / Durability Long Runs.',
    bestFor: 'Breaking monotony while training MCT1/MCT4 lactate clearance directly at near-Marathon speed.',
    research: 'Renato Canova lactate-shuttle alternations & Steve Magness multi-pace concurrent retention.',
    qualityDaysPerWeek: '2 + Alternating LR'
  }
];

export function getMethodMeta(methodId) {
  return METHOD_DEFINITIONS.find((m) => m.id === methodId) || METHOD_DEFINITIONS[0];
}

const STRENGTH_ROUTINE_A = {
  title: 'Post-Run Heavy Strength + Plyos (20 min)',
  items: [
    '3 × 5 Rear-Foot Elevated Split Squats or Trap-Bar Deadlifts (~80–85% 1RM, 2 reps in reserve)',
    '3 × 8 Heavy Single-Leg Standing Calf Raises (slow 2s eccentric)',
    '3 × 20 Crisp Stiff-Ankle Pogo Hops (60s rest)'
  ],
  note: 'Zanini et al. (2025) & Malinen et al. (2026): preserves late-race Running Economy & tendon stiffness.'
};

const STRENGTH_ROUTINE_B = {
  title: 'Post-Run Posterior Chain & Tendon Armor (20 min)',
  items: [
    '3 × 5 Single-Leg Romanian Deadlifts or Heavy Hip Thrusts (~80% 1RM, 2 RIR)',
    '3 × 8 Seated Bent-Knee Soleus Calf Raises (heavy, controlled)',
    '3 × 40s Isometric Wall-Sit or Copenhagen Adductor Hold'
  ],
  note: 'Protects soleus & hamstring durability beyond 90 minutes of running.'
};

// --- Helpers for exact segment distance & intensity accounting ---

function avgPaceSec(paceObj) {
  if (!paceObj) return 300;
  return (paceObj.fast + paceObj.slow) / 2;
}

export function estimateKmFromSegments(segments, paces) {
  let km = 0;
  for (const seg of segments) {
    const durSec = (Number(seg.durationMin) || 0) * 60;
    if (durSec <= 0) continue;
    if (seg.paceSecOverride === 0) continue;
    const paceSec = seg.paceSecOverride
      ? Number(seg.paceSecOverride)
      : avgPaceSec(paces[seg.zoneKey] || paces.easy);
    km += durSec / Math.max(120, paceSec);
  }
  return Math.round(km * 10) / 10;
}

export function computeIntensityMinutes(segments) {
  const buckets = { z1: 0, z2_mp: 0, z3_subT: 0, z4_ceiling: 0 };
  for (const seg of segments) {
    const d = Number(seg.durationMin) || 0;
    if (d <= 0 || seg.paceSecOverride === 0) continue;
    const z = seg.zoneKey;
    if (z === 'easy') buckets.z1 += d;
    else if (z === 'steady' || z === 'mp') buckets.z2_mp += d;
    else if (z === 'subTLong' || z === 'subTMed' || z === 'subTShort' || z === 'lt2') buckets.z3_subT += d;
    else buckets.z4_ceiling += d; // cv, ceiling, strides
  }
  return {
    z1: Math.round(buckets.z1),
    z2_mp: Math.round(buckets.z2_mp),
    z3_subT: Math.round(buckets.z3_subT),
    z4_ceiling: Math.round(buckets.z4_ceiling)
  };
}

export function makeSegment({
  phase,
  text,
  durationMin,
  zoneKey,
  paces,
  hrZones,
  unit,
  rpe,
  includeCap = true,
  paceSecOverride = null,
  recoveryMode = null
}) {
  const paceObj = paces[zoneKey] || paces.easy;
  const hrObj = hrZones[zoneKey] || (zoneKey === 'strides' ? hrZones.ceiling : hrZones.easy);

  // Resolve recovery mode automatically for REC phases
  let resolvedRecMode = recoveryMode;
  if (phase === 'REC' && !resolvedRecMode) {
    resolvedRecMode = RECOVERY_MODES.jog_or_walk;
  }

  let effectivePaceOverride = paceSecOverride;
  if (effectivePaceOverride === null && resolvedRecMode && resolvedRecMode.paceMult) {
    effectivePaceOverride = Math.round(paces.easy.slow * resolvedRecMode.paceMult);
  }

  let paceRange = formatPaceRange(paceObj, unit, true);
  if (effectivePaceOverride === 0) {
    paceRange = 'No running impact';
  } else if (effectivePaceOverride && resolvedRecMode) {
    if (resolvedRecMode.code === 'walk_or_stand') {
      paceRange = `Walk/Stand (~${formatPace(effectivePaceOverride, unit, true)} if walking)`;
    } else if (resolvedRecMode.code === 'any') {
      paceRange = `Slow jog ~${formatPace(effectivePaceOverride, unit, true)} / walk / stand`;
    } else if (resolvedRecMode.code === 'must_walk') {
      paceRange = `Brisk walk (~${formatPace(effectivePaceOverride, unit, true)})`;
    } else if (resolvedRecMode.code === 'jog_or_walk') {
      paceRange = `Easy jog/walk (~${formatPace(effectivePaceOverride, unit, true)})`;
    } else {
      paceRange = `~${formatPace(effectivePaceOverride, unit, true)}`;
    }
  } else if (effectivePaceOverride) {
    paceRange = `~${formatPace(effectivePaceOverride, unit, true)}`;
  }

  return {
    phase,
    text,
    durationMin: Math.max(0, Math.round(durationMin)),
    zoneKey,
    paceSecOverride: effectivePaceOverride,
    recoveryMode: resolvedRecMode || null,
    paceRange,
    hrRange: zoneKey === 'strides'
      ? 'Alactic (ignore HR lag)'
      : effectivePaceOverride === 0
        ? `≤${hrZones.easy.max} bpm`
        : formatHrRange(hrObj, includeCap),
    hrCap: zoneKey === 'strides' ? null : (hrObj.cap || hrObj.max),
    rpe
  };
}

export function finalizeWorkout(raw, paces) {
  const isZeroRun = raw.type === 'rest' && (!raw.segments || raw.segments.length === 0);
  const totalMin = isZeroRun
    ? 0
    : raw.segments.reduce((acc, s) => acc + (Number(s.durationMin) || 0), 0);
  const estKm = isZeroRun ? 0 : estimateKmFromSegments(raw.segments, paces);
  const intensityMinutes = computeIntensityMinutes(raw.segments || []);
  return {
    ...raw,
    totalMin: Math.round(totalMin),
    estKm,
    intensityMinutes
  };
}

function unitDistLabel(kmVal, unit) {
  if (unit === 'mi') {
    const miles = kmVal / 1.609344;
    if (Math.abs(miles - 1) < 0.05) return '1 mi';
    return `${miles.toFixed(1)} mi`;
  }
  return kmVal >= 1 ? `${kmVal} km` : `${Math.round(kmVal * 1000)}m`;
}

function buildBundle(options) {
  return {
    primary: options[0],
    options
  };
}

// --- Repetition Resolver & Research-Backed Dose Sufficiency Engine ---

const DOSE_SUFFICIENCY_BANDS = {
  subt_standard: {
    band: [25, 34, 39], unit: 'min quality', scaleMode: 'slot',
    rationale: 'Norwegian Singles / Casado & Bakken sweet spot is 25–34 min Sub-T quality (e.g. 10×3m, 5×6m, 3×10m) — maximizes aerobic signaling with minimal next-day fatigue.'
  },
  subt_extended: {
    band: [31, 40, 46], unit: 'min quality', scaleMode: 'slot',
    rationale: 'Polarized Extended Sub-T targets 31–40 min (e.g. 5×7m = 35m) because easy days are strictly Zone 1 and only 2 quality days run per week.'
  },
  lt_tempo: {
    band: [20, 30, 36], unit: 'min LT', scaleMode: 'slot',
    rationale: 'Pfitzinger/Daniels Lactate Threshold bouts perform best at 20–30 min total without crossing into severe acidosis.'
  },
  vo2_power: {
    band: [12, 20, 24], unit: 'min ON', scaleMode: 'slot',
    rationale: 'Rønnestad 30/15s, Billat 30/30s, and Daniels I-pace target 12–20 min accumulated ≥90% VO2max (exceeding ~24 min ON spikes sympathetic stress).'
  },
  seiler_hit: {
    band: [24, 34, 40], unit: 'min HIT', scaleMode: 'slot',
    rationale: 'Seiler et al. (2013) showed ~30–32 min at 90–95% HRpeak (4×8m, 6×5m, 3×10m) produces superior VO2peak and submax adaptations.'
  },
  xfactor_reps: {
    band: [6, 10, 13], unit: 'reps', scaleMode: 'volume',
    rationale: 'Bakken X-Factor power bridges (hills or flat 40s/30s) work best at 6–10 crisp reps after pre-fatiguing threshold work.'
  },
  cv: {
    band: [18, 26, 31], unit: 'min CV', scaleMode: 'slot',
    rationale: 'Tinman Critical Velocity sweet spot is 18–26 min CV (~5–7 km or 6–8×3m) paired with short fast 200m economy reps.'
  },
  daniels_rt: {
    band: [14, 24, 30], unit: 'min T', scaleMode: 'slot',
    rationale: 'Daniels R+T pairs crisp R-pace neuromuscular mechanics with 14–24 min of T-threshold cruise work.'
  },
  over_under: {
    band: [20, 36, 44], unit: 'min shuttle', scaleMode: 'slot',
    rationale: 'Canova/Mona Over-Under shuttles require 20–36 min of alternating Over + Steady Float to stimulate MCT1/MCT4 lactate clearance.'
  },
  mp_tempo: {
    band: [24, 42, 50], unit: 'min MP', scaleMode: 'slot',
    rationale: 'Hansons SOS Marathon-Pace tempos target 24–42 min at exact MP to build marathon-specific economy under cumulative load.'
  },
  eim_200: {
    band: [10, 16, 20], unit: 'reps', scaleMode: 'volume',
    rationale: 'Klaas Lok EIM 200m souplesse sessions use 10–16 relaxed reps with equal walk/jog rest so legs leave fresher than they started.'
  },
  eim_400: {
    band: [8, 12, 15], unit: 'reps', scaleMode: 'volume',
    rationale: 'Klaas Lok EIM 400m souplesse sessions use 8–12 controlled reps with generous 400m walk/jog rest to keep blood lactate minimal.'
  },
  eim_1000: {
    band: [5, 7, 8], unit: 'reps', scaleMode: 'volume',
    rationale: 'Klaas Lok EIM 1000m aerobic cruise uses 5–7 relaxed reps (or equivalent 800m/3m) with 400m/2m rest.'
  },
  alactic_strides: {
    band: [4, 8, 10], unit: 'reps', scaleMode: 'volume',
    rationale: 'Alactic strides, diagonals, and hill sprints require 4–8 short reps (≤12–20s) with full recovery to build tendon stiffness without aerobic fatigue.'
  },
  runwalk_blocks: {
    band: [3, 12, 18], unit: 'breaks', scaleMode: 'volume',
    rationale: 'Structured walk breaks (3–12 × 1 min) cut Achilles/calf eccentric strain while preserving full Zone 1 aerobic duration.'
  },
  lr_durability: {
    band: [24, 40, 48], unit: 'min quality', scaleMode: 'volume',
    rationale: 'Zanini et al. (2025): 4th-Dimension pre-fatigued Durability Long Runs target 24–40 min of late MP/Sub-T work after an easy base phase.'
  },
  lr_surges: {
    band: [4, 10, 14], unit: 'pickups', scaleMode: 'volume',
    rationale: '4–10 brief 45s pickups inside an aerobic long run recruit fast-twitch fibers cleanly without spiking glycogen depletion.'
  },
  lr_steady_surges: {
    band: [12, 25, 32], unit: 'min Steady', scaleMode: 'volume',
    rationale: 'Late long-run Steady surges (12–25 min total) build aerobic durability while staying under Marathon Pace strain.'
  },
  taper_dress: {
    band: [6, 16, 20], unit: 'min quality', scaleMode: 'fixed',
    rationale: 'Mid-taper dress rehearsal (6–16 min at race/Sub-T pace) preserves neuromuscular tension and plasma volume without fatigue.'
  }
};

export function evaluateDoseSufficiency({ category, metricValue, metricUnit = null, volumeScale = 1.0, weekdayMin = 60 }) {
  const spec = DOSE_SUFFICIENCY_BANDS[category] || DOSE_SUFFICIENCY_BANDS.subt_standard;
  const val = Math.max(0, Math.round(Number(metricValue) || 0));
  const unitLabel = metricUnit || spec.unit;
  const slotFactor = clamp((Number(weekdayMin) || 60) / 60, 0.72, 1.35);

  let scale = 1.0;
  if (spec.scaleMode === 'slot') {
    scale = (volumeScale < 0.99 ? Math.max(0.50, volumeScale) : 1.0) * slotFactor;
  } else if (spec.scaleMode === 'volume') {
    scale = volumeScale < 0.99 ? Math.max(0.55, volumeScale) : 1.0;
  }

  const optMin = Math.max(1, Math.round(spec.band[0] * scale));
  const optMax = Math.max(optMin + 1, Math.round(spec.band[1] * scale));
  const hardCap = Math.max(optMax + 1, Math.round(spec.band[2] * scale));
  const rangeText = `${optMin}–${optMax} ${unitLabel}`;

  let status = 'optimal';
  let label = 'Optimal Research Dose';
  if (val < optMin) {
    status = 'light';
    label = 'Light / Under-dosed';
  } else if (val <= optMax) {
    status = 'optimal';
    label = 'Optimal Research Dose';
  } else if (val <= hardCap) {
    status = 'aggressive';
    label = 'Aggressive Overload';
  } else {
    status = 'excessive';
    label = 'Excessive / Recovery Risk';
  }

  return {
    category,
    metricValue: val,
    metricUnit: unitLabel,
    status,
    label,
    rangeText,
    optMin,
    optMax,
    hardCap,
    rationale: spec.rationale
  };
}

const IDENTITY_REP_RESOLVER = (_optionId, defaults) => ({
  reps: defaults.reps,
  secondary: defaults.secondary ?? null,
  isCustom: false,
  scope: 'default'
});

export function resolveOptionReps(resolveRep, optionId, defaults) {
  const fn = resolveRep || IDENTITY_REP_RESOLVER;
  const res = fn(optionId, defaults) || {};
  const minReps = defaults.minReps ?? 1;
  const maxReps = defaults.maxReps ?? 24;
  const reps = clamp(Math.round(Number(res.reps ?? defaults.reps)), minReps, maxReps);
  let secondary = null;
  if (defaults.secondary != null) {
    const minSec = defaults.minSecondary ?? 1;
    const maxSec = defaults.maxSecondary ?? 12;
    secondary = clamp(Math.round(Number(res.secondary ?? defaults.secondary)), minSec, maxSec);
  }
  const isCustom = Boolean(res.isCustom) || reps !== defaults.reps || (defaults.secondary != null && secondary !== defaults.secondary);
  return {
    reps,
    defaultReps: defaults.reps,
    minReps,
    maxReps,
    unitLabel: defaults.unitLabel || 'reps',
    secondary,
    defaultSecondary: defaults.secondary ?? null,
    minSecondary: defaults.minSecondary ?? null,
    maxSecondary: defaults.maxSecondary ?? null,
    secondaryLabel: defaults.secondaryLabel || null,
    isCustom,
    scope: res.scope || (isCustom ? 'date' : 'default')
  };
}

// --- 1. REST DAY OPTIONS (Stimulus: Zero-Impact Systemic Recovery) ---

export function buildRestOptions({ paces, hrZones, unit, tip = null, badge = 'REST' }) {
  const stimulusTag = 'Zero-Impact Systemic Recovery';
  const defaultTip = tip || 'Optional 15–20 min easy walking or gentle mobility. Keep rest day zero-impact for connective tissue remodeling.';

  const opt0 = {
    optionId: 'rest_complete',
    stimulusTag,
    whyChoose: 'Default: complete running recovery & connective tissue repair.',
    type: 'rest',
    title: 'Rest & Systemic Recovery',
    subtitle: 'Complete day off running (0 km impact)',
    badge,
    totalMin: 0,
    estKm: 0,
    segments: [],
    intensityMinutes: { z1: 0, z2_mp: 0, z3_subT: 0, z4_ceiling: 0 },
    strengthAddon: null,
    fuelingNote: 'Normal hydration & protein-rich recovery meals.',
    coachingTip: defaultTip
  };

  const opt1 = finalizeWorkout({
    optionId: 'rest_walk_mobility',
    stimulusTag,
    whyChoose: 'Gentle blood flow & joint mobility with zero running impact.',
    type: 'rest',
    title: 'Active Walk & Mobility (25 min)',
    subtitle: '0 km running impact · parasympathetic reset',
    badge: `${badge} · MOBILITY`,
    segments: [
      makeSegment({
        phase: 'MAIN',
        text: '25 min Easy Walk + Hip/Ankle/Thoracic Mobility Flow',
        durationMin: 25,
        zoneKey: 'easy',
        paces, hrZones, unit,
        rpe: '1.5/10',
        paceSecOverride: 0
      })
    ],
    strengthAddon: null,
    fuelingNote: 'Hydrate well; normal carbohydrate & protein intake.',
    coachingTip: 'Keeps blood moving through calves and hips without adding tendon load.'
  }, paces);

  const opt2 = finalizeWorkout({
    optionId: 'rest_spin_flush',
    stimulusTag,
    whyChoose: 'Zero-impact aerobic flush (stationary bike / pool / elliptical).',
    type: 'rest',
    title: 'Zero-Impact Spin / Pool Flush (30 min)',
    subtitle: '0 km running · light circulation',
    badge: `${badge} · CROSS`,
    segments: [
      makeSegment({
        phase: 'MAIN',
        text: '30 min Super-Light Spin or Aqua Jogging (high cadence, minimal resistance)',
        durationMin: 30,
        zoneKey: 'easy',
        paces, hrZones, unit,
        rpe: '2/10',
        paceSecOverride: 0
      })
    ],
    strengthAddon: null,
    fuelingNote: 'Standard hydration.',
    coachingTip: 'Keep effort effortless—this should leave your legs feeling lighter than before you started.'
  }, paces);

  const opt3 = finalizeWorkout({
    optionId: 'rest_yoga_breathwork',
    stimulusTag,
    whyChoose: 'Nervous-system recovery: restorative yoga, gentle rolling & breathwork.',
    type: 'rest',
    title: 'Restorative Yoga & Breathwork (20 min)',
    subtitle: '0 km impact · autonomic HRV rebound',
    badge: `${badge} · YOGA`,
    segments: [
      makeSegment({
        phase: 'MAIN',
        text: '20 min Gentle Yin/Restorative Mobility + Slow Nasal Breathing',
        durationMin: 20,
        zoneKey: 'easy',
        paces, hrZones, unit,
        rpe: '1/10',
        paceSecOverride: 0
      })
    ],
    strengthAddon: null,
    fuelingNote: 'Hydration & sleep prioritization.',
    coachingTip: 'Down-regulates sympathetic tone after heavy threshold or long-run blocks.'
  }, paces);

  return buildBundle([opt0, opt1, opt2, opt3]);
}

// --- 2. EASY & NEUROMUSCULAR OPTIONS ---

export function buildEasyWorkoutSingle({
  totalMin,
  paces,
  hrZones,
  unit,
  addon = 'none',
  excludeHills = false,
  tip = null,
  optionId = 'easy_primary',
  whyChoose = 'Default prescription for this method.',
  resolveRep = null,
  volumeScale = 1.0,
  weekdayMin = 60
}) {
  const mainMin = clamp(Math.round(totalMin), 20, 180);
  const resolvedAddon = (addon === 'hill_sprints' && excludeHills) ? 'flat_accel' : addon;

  if (resolvedAddon === 'hill_sprints') {
    const stimulusTag = 'Zone 1 Base + Alactic Neuromuscular Stiffness';
    const defReps = mainMin >= 45 ? 6 : 4;
    const repConfig = resolveOptionReps(resolveRep, optionId, {
      reps: defReps, minReps: 2, maxReps: 12, unitLabel: 'sprints'
    });
    const defWorkMin = Math.max(1, Math.round((defReps * 10) / 60));
    const defRecMin = Math.max(2, defReps);
    const workMin = Math.max(1, Math.round((repConfig.reps * 10) / 60));
    const recMin = Math.max(2, repConfig.reps);
    const easyMin = repConfig.isCustom
      ? Math.max(15, mainMin - defWorkMin - defRecMin)
      : Math.max(15, mainMin - workMin - recMin);
    return finalizeWorkout({
      optionId,
      stimulusTag,
      whyChoose,
      type: 'easy',
      title: `Easy + ${repConfig.reps}×8–10s Hill Sprints`,
      subtitle: 'Zone 1 base + neuromuscular stiffness',
      badge: 'EASY + HILLS',
      segments: [
        makeSegment({ phase: 'MAIN', text: `${easyMin} min Easy Aerobic Run (strictly conversational)`, durationMin: easyMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }),
        makeSegment({ phase: 'STRIDES', text: `${repConfig.reps} × 8–10s Steep Uphill Sprints (6–8% grade, 95% smooth effort)`, durationMin: workMin, zoneKey: 'strides', paces, hrZones, unit, rpe: '8/10 (alactic)' }),
        makeSegment({ phase: 'REC', text: `Walk-back or stand full recoveries (60–75s between sprints, ${recMin} min total)`, durationMin: recMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '1.5/10', recoveryMode: RECOVERY_MODES.walk_or_stand })
      ],
      repConfig,
      doseCheck: evaluateDoseSufficiency({ category: 'alactic_strides', metricValue: repConfig.reps, metricUnit: 'sprints', volumeScale, weekdayMin }),
      strengthAddon: null,
      fuelingNote: 'Water only unless hot/humid.',
      coachingTip: tip || 'Keep easy portion strictly under HR cap. Walk or stand between sprints so ATP-CP resets without lactate.'
    }, paces);
  }

  if (resolvedAddon === 'flat_accel') {
    const stimulusTag = 'Zone 1 Base + Alactic Neuromuscular Stiffness';
    const defReps = mainMin >= 45 ? 6 : 4;
    const repConfig = resolveOptionReps(resolveRep, optionId, {
      reps: defReps, minReps: 2, maxReps: 12, unitLabel: 'accels'
    });
    const defWorkMin = Math.max(1, Math.round((defReps * 12) / 60));
    const defRecMin = Math.max(2, defReps);
    const workMin = Math.max(1, Math.round((repConfig.reps * 12) / 60));
    const recMin = Math.max(2, repConfig.reps);
    const easyMin = repConfig.isCustom
      ? Math.max(15, mainMin - defWorkMin - defRecMin)
      : Math.max(15, mainMin - workMin - recMin);
    return finalizeWorkout({
      optionId,
      stimulusTag,
      whyChoose,
      type: 'easy',
      title: `Easy + ${repConfig.reps}×12s Flat Accels`,
      subtitle: 'Zone 1 base + flat tendon stiffness',
      badge: 'EASY + ACCELS',
      segments: [
        makeSegment({ phase: 'MAIN', text: `${easyMin} min Easy Aerobic Run (strictly conversational)`, durationMin: easyMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }),
        makeSegment({ phase: 'STRIDES', text: `${repConfig.reps} × 12s Smooth Flat Accelerations (build to 95% over 4s, hold 8s)`, durationMin: workMin, zoneKey: 'strides', paces, hrZones, unit, rpe: '8/10 (alactic)' }),
        makeSegment({ phase: 'REC', text: `Walk or stand full recoveries (60–70s between reps, ${recMin} min total)`, durationMin: recMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '1.5/10', recoveryMode: RECOVERY_MODES.walk_or_stand })
      ],
      repConfig,
      doseCheck: evaluateDoseSufficiency({ category: 'alactic_strides', metricValue: repConfig.reps, metricUnit: 'accels', volumeScale, weekdayMin }),
      strengthAddon: null,
      fuelingNote: 'Water only unless hot/humid.',
      coachingTip: tip || 'Flat-terrain substitute for hill sprints: develops fast-twitch recruitment and elastic recoil without incline.'
    }, paces);
  }

  if (resolvedAddon === 'strides') {
    const stimulusTag = 'Zone 1 Base + Alactic Neuromuscular Stiffness';
    const defReps = mainMin >= 45 ? 6 : 4;
    const repConfig = resolveOptionReps(resolveRep, optionId, {
      reps: defReps, minReps: 2, maxReps: 12, unitLabel: 'strides'
    });
    const defWorkMin = Math.max(1, Math.round((defReps * 20) / 60));
    const defRecMin = Math.max(2, Math.round(defReps * 0.85));
    const workMin = Math.max(1, Math.round((repConfig.reps * 20) / 60));
    const recMin = Math.max(2, Math.round(repConfig.reps * 0.85));
    const easyMin = repConfig.isCustom
      ? Math.max(15, mainMin - defWorkMin - defRecMin)
      : Math.max(15, mainMin - workMin - recMin);
    return finalizeWorkout({
      optionId,
      stimulusTag,
      whyChoose,
      type: 'easy',
      title: `Easy + ${repConfig.reps}×20s Fast Strides`,
      subtitle: 'Zone 1 recovery + leg speed',
      badge: 'EASY + STRIDES',
      segments: [
        makeSegment({ phase: 'MAIN', text: `${easyMin} min Easy Aerobic Run`, durationMin: easyMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }),
        makeSegment({ phase: 'STRIDES', text: `${repConfig.reps} × 15–20s Fast Relaxed Strides`, durationMin: workMin, zoneKey: 'strides', paces, hrZones, unit, rpe: '7/10 (smooth)' }),
        makeSegment({ phase: 'REC', text: `60s easy walk or slow jog between strides (${recMin} min total)`, durationMin: recMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '2/10', recoveryMode: RECOVERY_MODES.jog_or_walk })
      ],
      repConfig,
      doseCheck: evaluateDoseSufficiency({ category: 'alactic_strides', metricValue: repConfig.reps, metricUnit: 'strides', volumeScale, weekdayMin }),
      strengthAddon: null,
      fuelingNote: 'Standard hydration.',
      coachingTip: tip || 'Run strides fast but completely tension-free—focus on tall posture and quick cadence.'
    }, paces);
  }

  return finalizeWorkout({
    optionId,
    stimulusTag: 'Zone 1 Aerobic Base (<LT1)',
    whyChoose,
    type: 'easy',
    title: 'Pure Easy Aerobic',
    subtitle: 'Mitochondrial density & recovery',
    badge: 'EASY Z1',
    segments: [
      makeSegment({ phase: 'MAIN', text: `${mainMin} min Pure Easy Aerobic Run (strictly < LT1)`, durationMin: mainMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' })
    ],
    repConfig: null,
    doseCheck: null,
    strengthAddon: null,
    fuelingNote: mainMin >= 90 ? 'Take 30–45g carbs/hr if >90 min to protect recovery.' : 'Water or electrolytes in heat.',
    coachingTip: tip || 'Do not let HR drift into the gray zone. Protecting easy days is what allows high-quality threshold consistency.'
  }, paces);
}

export function buildEasyOptions({ totalMin, paces, hrZones, unit, addon = 'none', excludeHills = false, tip = null, resolveRep = null, volumeScale = 1.0, weekdayMin = 60 }) {
  const mainMin = clamp(Math.round(totalMin), 20, 180);
  const primary = buildEasyWorkoutSingle({ totalMin: mainMin, paces, hrZones, unit, addon, excludeHills, tip, optionId: 'easy_primary', whyChoose: 'Default prescription for this method.', resolveRep, volumeScale, weekdayMin });

  if (addon === 'hill_sprints' || addon === 'strides' || addon === 'flat_accel') {
    const stimulusTag = 'Zone 1 Base + Alactic Neuromuscular Stiffness';
    const altCounterpart = buildEasyWorkoutSingle({
      totalMin: mainMin, paces, hrZones, unit,
      addon: (addon === 'strides') ? (excludeHills ? 'flat_accel' : 'hill_sprints') : 'strides',
      excludeHills,
      optionId: 'easy_alt_counterpart',
      whyChoose: (addon === 'strides')
        ? (excludeHills ? 'Alactic 12s flat accelerations for extra tendon stiffness.' : 'Steep 8–10s hill sprints for maximal power with low impact.')
        : 'Flat relaxed 15–20s strides for smooth turnover.',
      resolveRep, volumeScale, weekdayMin
    });

    const diagDefReps = 8;
    const diagRc = resolveOptionReps(resolveRep, 'easy_alt_diagonals', {
      reps: diagDefReps, minReps: 4, maxReps: 14, unitLabel: 'diagonals'
    });
    const diagDefWork = Math.max(1, Math.round((diagDefReps * 18) / 60));
    const diagDefRec = Math.max(2, Math.round(diagDefReps * 0.65));
    const diagWork = Math.max(1, Math.round((diagRc.reps * 18) / 60));
    const diagRec = Math.max(2, Math.round(diagRc.reps * 0.65));
    const diagEasy = diagRc.isCustom ? Math.max(15, mainMin - diagDefWork - diagDefRec) : Math.max(15, mainMin - diagWork - diagRec);

    const altFlatOrDiag = finalizeWorkout({
      optionId: 'easy_alt_diagonals',
      stimulusTag,
      whyChoose: 'Grass-field diagonals build barefoot-like foot strength & elastic rhythm.',
      type: 'easy',
      title: `Easy + ${diagRc.reps} × 100m Grass Diagonals`,
      subtitle: 'Soft-surface form & neuromuscular stiffness',
      badge: 'EASY + DIAGONALS',
      segments: [
        makeSegment({ phase: 'MAIN', text: `${diagEasy} min Easy Aerobic Run`, durationMin: diagEasy, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }),
        makeSegment({ phase: 'STRIDES', text: `${diagRc.reps} × 100m Smooth Accelerations across grass field`, durationMin: diagWork, zoneKey: 'strides', paces, hrZones, unit, rpe: '7/10' }),
        makeSegment({ phase: 'REC', text: `Easy walk or slow jog along end-line between diagonals (${diagRec} min)`, durationMin: diagRec, zoneKey: 'easy', paces, hrZones, unit, rpe: '2/10', recoveryMode: RECOVERY_MODES.jog_or_walk })
      ],
      repConfig: diagRc,
      doseCheck: evaluateDoseSufficiency({ category: 'alactic_strides', metricValue: diagRc.reps, metricUnit: 'diagonals', volumeScale, weekdayMin }),
      strengthAddon: null,
      fuelingNote: 'Standard hydration.',
      coachingTip: 'Smoothly accelerate over the middle 60m and float out of each diagonal.'
    }, paces);

    const cadDefReps = 6;
    const cadRc = resolveOptionReps(resolveRep, 'easy_alt_turnover', {
      reps: cadDefReps, minReps: 3, maxReps: 12, unitLabel: 'pickups'
    });
    const cadDefWork = Math.max(1, Math.round((cadDefReps * 15) / 60));
    const cadDefRec = Math.max(2, Math.round(cadDefReps * 0.7));
    const cadWork = Math.max(1, Math.round((cadRc.reps * 15) / 60));
    const cadRec = Math.max(2, Math.round(cadRc.reps * 0.7));
    const cadEasy = cadRc.isCustom ? Math.max(15, mainMin - cadDefWork - cadDefRec) : Math.max(15, mainMin - cadWork - cadRec);

    const alt4th = (addon === 'hill_sprints' && !excludeHills)
      ? buildEasyWorkoutSingle({
          totalMin: mainMin, paces, hrZones, unit, addon: 'flat_accel', excludeHills: true,
          optionId: 'easy_alt_flat_accel',
          whyChoose: 'Flat-ground alactic accelerations if no hill is nearby.',
          resolveRep, volumeScale, weekdayMin
        })
      : finalizeWorkout({
          optionId: 'easy_alt_turnover',
          stimulusTag,
          whyChoose: 'High-cadence 15s turnover pickups on road/treadmill without sprinting.',
          type: 'easy',
          title: `Easy + ${cadRc.reps} × 15s High-Cadence Pickups`,
          subtitle: 'Neuromuscular quickness & light ground contact',
          badge: 'EASY + CADENCE',
          segments: [
            makeSegment({ phase: 'MAIN', text: `${cadEasy} min Easy Aerobic Run`, durationMin: cadEasy, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }),
            makeSegment({ phase: 'STRIDES', text: `${cadRc.reps} × 15s Quick-Cadence Pickups (190+ spm, relaxed shoulders)`, durationMin: cadWork, zoneKey: 'strides', paces, hrZones, unit, rpe: '7/10' }),
            makeSegment({ phase: 'REC', text: `45s easy jog or walk recoveries between pickups (${cadRec} min)`, durationMin: cadRec, zoneKey: 'easy', paces, hrZones, unit, rpe: '2/10', recoveryMode: RECOVERY_MODES.jog_or_walk })
          ],
          repConfig: cadRc,
          doseCheck: evaluateDoseSufficiency({ category: 'alactic_strides', metricValue: cadRc.reps, metricUnit: 'pickups', volumeScale, weekdayMin }),
          strengthAddon: null,
          fuelingNote: 'Standard hydration.',
          coachingTip: 'Focus on rapid foot strike under center of mass rather than overstriding.'
        }, paces);

    return buildBundle([primary, altCounterpart, altFlatOrDiag, alt4th]);
  }

  // Pure Easy alternatives — ALL strictly Zone 1 Aerobic Base (<LT1)
  const stimulusTag = 'Zone 1 Aerobic Base (<LT1)';

  const rwDefBreaks = Math.max(3, Math.round(mainMin / 10));
  const rwRc = resolveOptionReps(resolveRep, 'easy_alt_runwalk', {
    reps: rwDefBreaks, minReps: 2, maxReps: 20, unitLabel: 'walk breaks'
  });
  const rwRunMin = rwRc.isCustom ? Math.max(15, mainMin - rwDefBreaks) : Math.max(15, mainMin - rwRc.reps);
  const optRunWalk = finalizeWorkout({
    optionId: 'easy_alt_runwalk',
    stimulusTag,
    whyChoose: '9m/1m brisk-walk breaks lower Achilles/calf impact while staying strictly Zone 1.',
    type: 'easy',
    title: `Low-Impact Easy (${rwRc.reps} × 1m Walk Breaks)`,
    subtitle: 'Joint-sparing Zone 1 aerobic accumulation',
    badge: 'EASY · RUN/WALK',
    segments: [
      makeSegment({ phase: 'MAIN', text: `${rwRunMin} min Easy Running (9-min blocks)`, durationMin: rwRunMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '2.5/10' }),
      makeSegment({ phase: 'REC', text: `${rwRc.reps} × 1 min Brisk Walk Breaks (${rwRc.reps} min total)`, durationMin: rwRc.reps, zoneKey: 'easy', paces, hrZones, unit, rpe: '1.5/10', recoveryMode: RECOVERY_MODES.must_walk })
    ],
    repConfig: rwRc,
    doseCheck: evaluateDoseSufficiency({ category: 'runwalk_blocks', metricValue: rwRc.reps, metricUnit: 'breaks', volumeScale, weekdayMin }),
    strengthAddon: null,
    fuelingNote: 'Standard hydration.',
    coachingTip: 'Keeps heart rate lower and calf/Achilles load noticeably fresher for tomorrow’s quality work.'
  }, paces);

  const optTreadmill = finalizeWorkout({
    optionId: 'easy_alt_soft',
    stimulusTag,
    whyChoose: 'Soft-surface or flat treadmill HR-clamped Z1 option for heat/rain.',
    type: 'easy',
    title: 'HR-Clamped Soft-Surface / Treadmill Easy',
    subtitle: 'Strict Zone 1 HR ceiling control',
    badge: 'EASY · CLAMPED',
    segments: [
      makeSegment({ phase: 'MAIN', text: `${mainMin} min Flat Soft-Surface / 0–1% Treadmill Easy Run (strictly ≤${hrZones.easy.max} bpm)`, durationMin: mainMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' })
    ],
    repConfig: null,
    doseCheck: null,
    strengthAddon: null,
    fuelingNote: 'Keep a fan & bottle handy if indoors.',
    coachingTip: `Ignore watch pace if hot or humid—lock strictly onto HR ≤ ${hrZones.easy.max} bpm.`
  }, paces);

  const z1FirstHalf = Math.round(mainMin * 0.6);
  const z1SecondHalf = Math.max(10, mainMin - z1FirstHalf);
  const optZ1Prog = finalizeWorkout({
    optionId: 'easy_alt_z1_prog',
    stimulusTag,
    whyChoose: 'Gentle warm-up-into-Z1-top progression (still strictly <LT1) when legs start stiff.',
    type: 'easy',
    title: 'Zone 1 Gentle Float (Slow → Top Z1)',
    subtitle: 'Gradual aerobic wake-up strictly under LT1',
    badge: 'EASY · Z1 PROG',
    segments: [
      makeSegment({ phase: 'MAIN', text: `${z1FirstHalf} min Very Easy Start (~${formatPace(paces.easy.slow, unit)})`, durationMin: z1FirstHalf, zoneKey: 'easy', paces, hrZones, unit, rpe: '2.5/10', paceSecOverride: paces.easy.slow }),
      makeSegment({ phase: 'MAIN', text: `${z1SecondHalf} min Smooth Top-of-Z1 Finish (~${formatPace(paces.easy.fast, unit)}, ≤${hrZones.easy.max} bpm)`, durationMin: z1SecondHalf, zoneKey: 'easy', paces, hrZones, unit, rpe: '3.5/10', paceSecOverride: paces.easy.fast })
    ],
    repConfig: null,
    doseCheck: null,
    strengthAddon: null,
    fuelingNote: 'Standard hydration.',
    coachingTip: 'Lets stiff morning legs warm up gradually without ever crossing out of Zone 1.'
  }, paces);

  return buildBundle([primary, optRunWalk, optTreadmill, optZ1Prog]);
}

// --- 3. SUB-THRESHOLD / LT TEMPO OPTIONS (Strictly Matched by Sub-T Stimulus Tier) ---

function makeSubTBuilder({ targetTotal, wuMin, paces, hrZones, unit, strengthRoutine }) {
  return ({ optionId, stimulusTag, whyChoose, title, subtitle, badge, zoneKey, mainText, workMin, recMin, recText, recoveryMode, tip, defaultTotalWorkRecMin = null, repConfig = null, doseCheck = null }) => {
    const baseWorkRec = defaultTotalWorkRecMin != null ? defaultTotalWorkRecMin : (workMin + recMin);
    const cdMin = (repConfig && repConfig.isCustom)
      ? Math.max(4, targetTotal - wuMin - baseWorkRec)
      : Math.max(4, targetTotal - wuMin - workMin - recMin);
    const segments = [
      makeSegment({ phase: 'WU', text: `${wuMin} min Easy Warm-Up (+ 2 gentle 15s accelerations)`, durationMin: wuMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }),
      makeSegment({ phase: 'MAIN', text: mainText, durationMin: workMin, zoneKey, paces, hrZones, unit, rpe: '6.5–7.5/10 (2–3 reps in reserve)' })
    ];
    if (recMin > 0) {
      segments.push(makeSegment({
        phase: 'REC', text: recText, durationMin: recMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '2.5/10', recoveryMode
      }));
    }
    segments.push(makeSegment({ phase: 'CD', text: `${cdMin} min Easy Cool-Down`, durationMin: cdMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }));
    return finalizeWorkout({
      optionId,
      stimulusTag,
      whyChoose,
      type: 'subT',
      title,
      subtitle,
      badge,
      segments,
      repConfig,
      doseCheck,
      strengthAddon: strengthRoutine,
      fuelingNote: 'Hydrate well beforehand; light carbs if morning fasted.',
      coachingTip: tip || `HR Lag Rule: pace governs Reps 1–2; HR governs the back half. Stay strictly under ${hrZones[zoneKey].cap} bpm (${hrZones.lt2.lthr} LTHR ceiling).`
    }, paces);
  };
}

export function buildSubTOptions({ variant, totalMin, paces, hrZones, unit, strengthRoutine = null, extended = false, volumeScale = 1.0, resolveRep = null }) {
  const weekdayMin = clamp(Number(totalMin) || 60, 35, 110);
  const targetTotal = clamp(Math.round(weekdayMin * volumeScale), 30, 95);
  const wuMin = clamp(Math.round(targetTotal * 0.19), 6, 12);
  const workRatio = extended ? 0.58 : 0.50;
  const workBudget = clamp(Math.round(targetTotal * workRatio), 12, 44);
  const doseCat = extended ? 'subt_extended' : 'subt_standard';
  const makeSubT = makeSubTBuilder({ targetTotal, wuMin, paces, hrZones, unit, strengthRoutine });

  if (variant === 'short') {
    const stimulusTag = 'Upper Sub-Threshold (LT2-)';
    const shortPaceMin = avgPaceSec(paces.subTShort) / 60;

    const defReps1k = clamp(Math.round(workBudget / shortPaceMin), 3, 12);
    const rc1k = resolveOptionReps(resolveRep, 'subt_short_1k', { reps: defReps1k, minReps: 2, maxReps: 14, unitLabel: `× ${unitDistLabel(1, unit)}` });
    const w1k = Math.max(4, Math.round(rc1k.reps * shortPaceMin));
    const r1k = rc1k.reps > 1 ? Math.max(1, Math.round((rc1k.reps - 1) * 0.85)) : 0;
    const defTotal1k = Math.round(defReps1k * shortPaceMin) + (defReps1k > 1 ? Math.max(1, Math.round((defReps1k - 1) * 0.85)) : 0);

    const opt1k = makeSubT({
      optionId: 'subt_short_1k', stimulusTag,
      whyChoose: 'Default prescription: classic NSA 1 km upper Sub-T reps.',
      title: `NSA Short Sub-T (${rc1k.reps} × ${unitDistLabel(1, unit)})`,
      subtitle: 'Upper sub-threshold cruise repeats',
      badge: 'SUB-T · SHORT', zoneKey: 'subTShort',
      mainText: `${rc1k.reps} × ${unitDistLabel(1, unit)} @ Short Sub-T`,
      workMin: w1k, recMin: r1k, recText: `50s recovery between reps (${r1k} min total)`, recoveryMode: RECOVERY_MODES.any,
      defaultTotalWorkRecMin: defTotal1k,
      repConfig: rc1k,
      doseCheck: evaluateDoseSufficiency({ category: doseCat, metricValue: w1k, metricUnit: 'min quality', volumeScale, weekdayMin })
    });

    const defReps3m = clamp(Math.round(workBudget / 3), 3, 14);
    const rc3m = resolveOptionReps(resolveRep, 'subt_short_3m', { reps: defReps3m, minReps: 3, maxReps: 16, unitLabel: '× 3 min' });
    const w3m = rc3m.reps * 3;
    const r3m = rc3m.reps > 1 ? Math.max(1, Math.round((rc3m.reps - 1) * 0.75)) : 0;
    const defTotal3m = defReps3m * 3 + (defReps3m > 1 ? Math.max(1, Math.round((defReps3m - 1) * 0.75)) : 0);
    const opt3m = makeSubT({
      optionId: 'subt_short_3m', stimulusTag,
      whyChoose: 'GPS-free / treadmill / windy-day time-based Short Sub-T equivalent.',
      title: `Time-Based Short Sub-T (${rc3m.reps} × 3 min)`,
      subtitle: 'Effort & HR-guided 3-min repeats',
      badge: 'SUB-T · TIME', zoneKey: 'subTShort',
      mainText: `${rc3m.reps} × 3 min @ Short Sub-T`,
      workMin: w3m, recMin: r3m, recText: `45s recovery between reps (${r3m} min total)`, recoveryMode: RECOVERY_MODES.any,
      defaultTotalWorkRecMin: defTotal3m,
      repConfig: rc3m,
      doseCheck: evaluateDoseSufficiency({ category: doseCat, metricValue: w3m, metricUnit: 'min quality', volumeScale, weekdayMin })
    });

    const defReps800 = clamp(Math.round(workBudget / (shortPaceMin * 0.8)), 4, 15);
    const rc800 = resolveOptionReps(resolveRep, 'subt_short_800m', { reps: defReps800, minReps: 3, maxReps: 18, unitLabel: '× 800m' });
    const w800 = Math.max(4, Math.round(rc800.reps * shortPaceMin * 0.8));
    const r800 = rc800.reps > 1 ? Math.max(1, Math.round((rc800.reps - 1) * 0.67)) : 0;
    const defTotal800 = Math.round(defReps800 * shortPaceMin * 0.8) + (defReps800 > 1 ? Math.max(1, Math.round((defReps800 - 1) * 0.67)) : 0);
    const opt800 = makeSubT({
      optionId: 'subt_short_800m', stimulusTag,
      whyChoose: 'Shorter 800m reps for tight HR control in warm weather.',
      title: `Track/Road Short Sub-T (${rc800.reps} × 800m)`,
      subtitle: 'Crisp 800m upper Sub-T repeats',
      badge: 'SUB-T · 800m', zoneKey: 'subTShort',
      mainText: `${rc800.reps} × 800m (0.5 mi) @ Short Sub-T`,
      workMin: w800, recMin: r800, recText: `40s recovery between reps (${r800} min total)`, recoveryMode: RECOVERY_MODES.any,
      defaultTotalWorkRecMin: defTotal800,
      repConfig: rc800,
      doseCheck: evaluateDoseSufficiency({ category: doseCat, metricValue: w800, metricUnit: 'min quality', volumeScale, weekdayMin })
    });

    const defReps4m = clamp(Math.round(workBudget / 4), 3, 10);
    const rc4m = resolveOptionReps(resolveRep, 'subt_short_4m', { reps: defReps4m, minReps: 2, maxReps: 12, unitLabel: '× 4 min' });
    const w4m = rc4m.reps * 4;
    const r4m = rc4m.reps > 1 ? Math.max(1, rc4m.reps - 1) : 0;
    const defTotal4m = defReps4m * 4 + (defReps4m > 1 ? defReps4m - 1 : 0);
    const opt4m = makeSubT({
      optionId: 'subt_short_4m', stimulusTag,
      whyChoose: '4-min steady cruise blocks when fewer lap triggers are preferred.',
      title: `Short Sub-T (${rc4m.reps} × 4 min)`,
      subtitle: 'Upper Sub-T 4-min cruise repeats',
      badge: 'SUB-T · 4M', zoneKey: 'subTShort',
      mainText: `${rc4m.reps} × 4 min @ Short Sub-T`,
      workMin: w4m, recMin: r4m, recText: `60s recovery between reps (${r4m} min total)`, recoveryMode: RECOVERY_MODES.any,
      defaultTotalWorkRecMin: defTotal4m,
      repConfig: rc4m,
      doseCheck: evaluateDoseSufficiency({ category: doseCat, metricValue: w4m, metricUnit: 'min quality', volumeScale, weekdayMin })
    });

    return buildBundle([opt1k, opt3m, opt800, opt4m]);
  }

  if (variant === 'med') {
    const stimulusTag = 'Core Sub-Threshold (HM Rhythm)';
    const defReps6m = clamp(Math.round(workBudget / 6), 2, 8);
    const rc6m = resolveOptionReps(resolveRep, 'subt_med_6m', { reps: defReps6m, minReps: 2, maxReps: 9, unitLabel: '× 6 min' });
    const w6m = rc6m.reps * 6;
    const r6m = rc6m.reps > 1 ? Math.max(1, rc6m.reps - 1) : 0;
    const defTotal6m = defReps6m * 6 + Math.max(1, defReps6m - 1);
    const opt6m = makeSubT({
      optionId: 'subt_med_6m', stimulusTag,
      whyChoose: 'Default prescription: steady 6-min blocks with active float jog.',
      title: `NSA Med Sub-T (${rc6m.reps} × 6 min Float)`,
      subtitle: 'Core threshold builder w/ active jog float',
      badge: 'SUB-T · MED', zoneKey: 'subTMed',
      mainText: `${rc6m.reps} × 6 min @ Med Sub-T`,
      workMin: w6m, recMin: r6m, recText: `60s active easy jog between reps (${r6m} min total)`, recoveryMode: RECOVERY_MODES.must_jog,
      defaultTotalWorkRecMin: defTotal6m,
      repConfig: rc6m,
      doseCheck: evaluateDoseSufficiency({ category: doseCat, metricValue: w6m, metricUnit: 'min quality', volumeScale, weekdayMin })
    });

    const mileMin = (avgPaceSec(paces.subTMed) * 1.60934) / 60;
    const defRepsMile = clamp(Math.round(workBudget / mileMin), 2, 6);
    const rcMile = resolveOptionReps(resolveRep, 'subt_med_1600', { reps: defRepsMile, minReps: 2, maxReps: 8, unitLabel: unit === 'mi' ? '× 1 mi' : '× 1.6 km' });
    const wMile = Math.max(6, Math.round(rcMile.reps * mileMin));
    const rMile = rcMile.reps > 1 ? Math.max(1, rcMile.reps - 1) : 0;
    const defTotalMile = Math.round(defRepsMile * mileMin) + Math.max(1, defRepsMile - 1);
    const optMile = makeSubT({
      optionId: 'subt_med_1600', stimulusTag,
      whyChoose: 'Measured 1-mile / 1.6 km cruise intervals.',
      title: `Med Sub-T Cruise (${rcMile.reps} × ${unit === 'mi' ? '1 mi' : '1.6 km'})`,
      subtitle: 'Classic Daniels-style mile cruise intervals',
      badge: 'SUB-T · 1.6K', zoneKey: 'subTMed',
      mainText: `${rcMile.reps} × ${unit === 'mi' ? '1 mi' : '1.6 km'} @ Med Sub-T`,
      workMin: wMile, recMin: rMile, recText: `60s recovery between reps (${rMile} min total)`, recoveryMode: RECOVERY_MODES.any,
      defaultTotalWorkRecMin: defTotalMile,
      repConfig: rcMile,
      doseCheck: evaluateDoseSufficiency({ category: doseCat, metricValue: wMile, metricUnit: 'min quality', volumeScale, weekdayMin })
    });

    const defReps5m = clamp(Math.round(workBudget / 5), 3, 9);
    const rc5m = resolveOptionReps(resolveRep, 'subt_med_5m', { reps: defReps5m, minReps: 2, maxReps: 10, unitLabel: '× 5 min' });
    const w5m = rc5m.reps * 5;
    const r5m = rc5m.reps > 1 ? Math.max(1, Math.round((rc5m.reps - 1) * 0.85)) : 0;
    const defTotal5m = defReps5m * 5 + Math.max(1, Math.round((defReps5m - 1) * 0.85));
    const opt5m = makeSubT({
      optionId: 'subt_med_5m', stimulusTag,
      whyChoose: '5-min chunks for smoother pacing on rolling terrain.',
      title: `Med Sub-T (${rc5m.reps} × 5 min)`,
      subtitle: 'Rolling-road friendly 5-min cruise reps',
      badge: 'SUB-T · 5M', zoneKey: 'subTMed',
      mainText: `${rc5m.reps} × 5 min @ Med Sub-T`,
      workMin: w5m, recMin: r5m, recText: `50s recovery between reps (${r5m} min total)`, recoveryMode: RECOVERY_MODES.any,
      defaultTotalWorkRecMin: defTotal5m,
      repConfig: rc5m,
      doseCheck: evaluateDoseSufficiency({ category: doseCat, metricValue: w5m, metricUnit: 'min quality', volumeScale, weekdayMin })
    });

    const ladderWork = workBudget >= 26 ? [10, 8, 6, 5] : (workBudget >= 19 ? [8, 6, 6] : [6, 5, 4]);
    const ladSum = ladderWork.reduce((a, b) => a + b, 0);
    const ladRec = ladderWork.length - 1;
    const optLadder = makeSubT({
      optionId: 'subt_med_ladder', stimulusTag,
      whyChoose: 'Descending pyramid keeps mental focus sharp as fatigue builds.',
      title: `Med Sub-T Ladder (${ladderWork.join('–')} min)`,
      subtitle: 'Descending threshold pyramid',
      badge: 'SUB-T · LADDER', zoneKey: 'subTMed',
      mainText: `Descending Ladder (${ladderWork.join(' + ')} min) @ Med Sub-T`,
      workMin: ladSum, recMin: ladRec, recText: `60s recovery between steps (${ladRec} min total)`, recoveryMode: RECOVERY_MODES.any,
      repConfig: null,
      doseCheck: evaluateDoseSufficiency({ category: doseCat, metricValue: ladSum, metricUnit: 'min quality', volumeScale, weekdayMin })
    });

    return buildBundle([opt6m, optMile, opt5m, optLadder]);
  }

  if (variant === 'extended') {
    const stimulusTag = 'Extended High-Volume Sub-Threshold';
    const defExtReps = clamp(Math.round(workBudget / 7), 3, 7);
    const rcExt = resolveOptionReps(resolveRep, 'subt_ext_7m', { reps: defExtReps, minReps: 2, maxReps: 8, unitLabel: '× 7 min' });
    const wExt = rcExt.reps * 7;
    const rExt = rcExt.reps > 1 ? Math.max(1, rcExt.reps - 1) : 0;
    const defTotalExt = defExtReps * 7 + Math.max(1, defExtReps - 1);
    const opt7m = makeSubT({
      optionId: 'subt_ext_7m', stimulusTag,
      whyChoose: 'Default prescription: high-volume 7-min Sub-T blocks.',
      title: `Extended NSA Sub-T (${rcExt.reps} × 7 min)`,
      subtitle: 'High-volume threshold stimulus',
      badge: 'SUB-T · EXT', zoneKey: 'subTMed',
      mainText: `${rcExt.reps} × 7 min @ Med Sub-T`,
      workMin: wExt, recMin: rExt, recText: `60s recovery between reps (${rExt} min total)`, recoveryMode: RECOVERY_MODES.any,
      defaultTotalWorkRecMin: defTotalExt,
      repConfig: rcExt,
      doseCheck: evaluateDoseSufficiency({ category: doseCat, metricValue: wExt, metricUnit: 'min quality', volumeScale, weekdayMin })
    });

    const defReps5m = clamp(Math.round(workBudget / 5), 4, 10);
    const rc5m = resolveOptionReps(resolveRep, 'subt_ext_5m', { reps: defReps5m, minReps: 3, maxReps: 11, unitLabel: '× 5 min' });
    const w5m = rc5m.reps * 5;
    const r5m = rc5m.reps > 1 ? Math.max(1, Math.round((rc5m.reps - 1) * 0.75)) : 0;
    const defTotal5m = defReps5m * 5 + Math.max(1, Math.round((defReps5m - 1) * 0.75));
    const opt5m = makeSubT({
      optionId: 'subt_ext_5m', stimulusTag,
      whyChoose: 'Same ~35 min Sub-T dose broken into 5-min reps for hot days.',
      title: `Extended Sub-T (${rc5m.reps} × 5 min)`,
      subtitle: 'Shorter reps, same total Sub-T time',
      badge: 'SUB-T · EXT 5M', zoneKey: 'subTMed',
      mainText: `${rc5m.reps} × 5 min @ Med Sub-T`,
      workMin: w5m, recMin: r5m, recText: `45s recovery between reps (${r5m} min total)`, recoveryMode: RECOVERY_MODES.any,
      defaultTotalWorkRecMin: defTotal5m,
      repConfig: rc5m,
      doseCheck: evaluateDoseSufficiency({ category: doseCat, metricValue: w5m, metricUnit: 'min quality', volumeScale, weekdayMin })
    });

    const defReps8m = clamp(Math.round(workBudget / 8.5), 2, 6);
    const rc8m = resolveOptionReps(resolveRep, 'subt_ext_8_5m', { reps: defReps8m, minReps: 2, maxReps: 6, unitLabel: '× 8.5 min' });
    const w8m = Math.round(rc8m.reps * 8.5);
    const r8m = rc8m.reps > 1 ? Math.max(1, rc8m.reps - 1) : 0;
    const defTotal8m = Math.round(defReps8m * 8.5) + Math.max(1, defReps8m - 1);
    const opt85m = makeSubT({
      optionId: 'subt_ext_8_5m', stimulusTag,
      whyChoose: 'Longer 8–9 min blocks for stronger marathon endurance carryover.',
      title: `Extended Sub-T (${rc8m.reps} × 8.5 min)`,
      subtitle: 'Sustained extended threshold blocks',
      badge: 'SUB-T · EXT 8.5M', zoneKey: 'subTMed',
      mainText: `${rc8m.reps} × 8.5 min @ Med Sub-T`,
      workMin: w8m, recMin: r8m, recText: `60s recovery between reps (${r8m} min total)`, recoveryMode: RECOVERY_MODES.any,
      defaultTotalWorkRecMin: defTotal8m,
      repConfig: rc8m,
      doseCheck: evaluateDoseSufficiency({ category: doseCat, metricValue: w8m, metricUnit: 'min quality', volumeScale, weekdayMin })
    });

    const defReps11m = clamp(Math.round(workBudget / 11), 2, 5);
    const rc11m = resolveOptionReps(resolveRep, 'subt_ext_11m', { reps: defReps11m, minReps: 1, maxReps: 5, unitLabel: '× 11 min' });
    const w11m = rc11m.reps * 11;
    const r11m = rc11m.reps > 1 ? Math.max(1, Math.round((rc11m.reps - 1) * 1.25)) : 0;
    const defTotal11m = defReps11m * 11 + Math.max(1, Math.round((defReps11m - 1) * 1.25));
    const opt11m = makeSubT({
      optionId: 'subt_ext_11m', stimulusTag,
      whyChoose: 'Big 11-min cruise blocks with minimal interruptions.',
      title: `Extended Sub-T (${rc11m.reps} × 11 min)`,
      subtitle: 'Near-continuous extended threshold',
      badge: 'SUB-T · EXT 11M', zoneKey: 'subTLong',
      mainText: `${rc11m.reps} × 11 min @ Long–Med Sub-T`,
      workMin: w11m, recMin: r11m, recText: `75s easy jog or walk between reps (${r11m} min total)`, recoveryMode: RECOVERY_MODES.jog_or_walk,
      defaultTotalWorkRecMin: defTotal11m,
      repConfig: rc11m,
      doseCheck: evaluateDoseSufficiency({ category: doseCat, metricValue: w11m, metricUnit: 'min quality', volumeScale, weekdayMin })
    });

    return buildBundle([opt7m, opt5m, opt85m, opt11m]);
  }

  if (variant === 'continuous_lt') {
    const stimulusTag = 'Continuous Lactate Threshold (LT)';
    const contMin = clamp(Math.round(targetTotal * 0.45), 12, 34);
    const optCont = makeSubT({
      optionId: 'lt_continuous', stimulusTag,
      whyChoose: 'Default prescription: uninterrupted Pfitzinger LT tempo run.',
      title: `Pfitzinger LT Tempo (${contMin} min)`,
      subtitle: 'Uninterrupted lactate threshold rhythm',
      badge: 'LT TEMPO', zoneKey: 'subTShort',
      mainText: `${contMin} min Continuous @ LT Tempo (Long Sub-T → LT2)`,
      workMin: contMin, recMin: 0, recText: '', recoveryMode: null,
      tip: `Hold steady rhythm just under LTHR (${hrZones.lt2.lthr} bpm); avoid racing the final 5 minutes.`,
      repConfig: null,
      doseCheck: evaluateDoseSufficiency({ category: 'lt_tempo', metricValue: contMin, metricUnit: 'min LT', volumeScale, weekdayMin })
    });

    const b2Per = clamp(Math.round(contMin / 2), 6, 15);
    const rc2x = resolveOptionReps(resolveRep, 'lt_2_blocks', { reps: 2, minReps: 1, maxReps: 4, unitLabel: `× ${b2Per} min` });
    const w2x = rc2x.reps * b2Per;
    const r2x = rc2x.reps > 1 ? (rc2x.reps - 1) * 2 : 0;
    const opt2x = makeSubT({
      optionId: 'lt_2_blocks', stimulusTag,
      whyChoose: 'Splits LT into blocks with active 90s jog if windy or fatigued.',
      title: `LT Cruise Blocks (${rc2x.reps} × ${b2Per} min)`,
      subtitle: 'Split LT w/ active jog recovery',
      badge: 'LT · BLOCKS', zoneKey: 'subTShort',
      mainText: `${rc2x.reps} × ${b2Per} min @ LT Tempo`,
      workMin: w2x, recMin: r2x, recText: `90s–2m active easy jog between blocks (${r2x} min total)`, recoveryMode: RECOVERY_MODES.must_jog,
      defaultTotalWorkRecMin: 2 * b2Per + 2,
      repConfig: rc2x,
      doseCheck: evaluateDoseSufficiency({ category: 'lt_tempo', metricValue: w2x, metricUnit: 'min LT', volumeScale, weekdayMin })
    });

    const b3Per = clamp(Math.round(contMin / 3), 5, 10);
    const rc3x = resolveOptionReps(resolveRep, 'lt_3_blocks', { reps: 3, minReps: 2, maxReps: 5, unitLabel: `× ${b3Per} min` });
    const w3x = rc3x.reps * b3Per;
    const r3x = rc3x.reps > 1 ? (rc3x.reps - 1) : 0;
    const opt3x = makeSubT({
      optionId: 'lt_3_blocks', stimulusTag,
      whyChoose: 'Active-jog cruise intervals with identical LT density.',
      title: `LT Cruise Intervals (${rc3x.reps} × ${b3Per} min)`,
      subtitle: 'Active-jog LT cruise intervals',
      badge: 'LT · CRUISE', zoneKey: 'subTShort',
      mainText: `${rc3x.reps} × ${b3Per} min @ LT Tempo`,
      workMin: w3x, recMin: r3x, recText: `60s active easy jog between reps (${r3x} min total)`, recoveryMode: RECOVERY_MODES.must_jog,
      defaultTotalWorkRecMin: 3 * b3Per + 2,
      repConfig: rc3x,
      doseCheck: evaluateDoseSufficiency({ category: 'lt_tempo', metricValue: w3x, metricUnit: 'min LT', volumeScale, weekdayMin })
    });

    const p1 = Math.round(contMin * 0.55);
    const p2 = Math.max(5, contMin - p1);
    const optProg = finalizeWorkout({
      optionId: 'lt_progressive', stimulusTag,
      whyChoose: 'Gradual LT progression: eases into Med Sub-T before closing at LT2-.',
      type: 'subT',
      title: `Progressive LT (${p1}m Med → ${p2}m Short)`,
      subtitle: 'Controlled negative-split threshold',
      badge: 'LT · PROG',
      segments: [
        makeSegment({ phase: 'WU', text: `${wuMin} min Easy Warm-Up (+ 2 strides)`, durationMin: wuMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }),
        makeSegment({ phase: 'MAIN', text: `${p1} min @ Med Sub-T`, durationMin: p1, zoneKey: 'subTMed', paces, hrZones, unit, rpe: '6.5/10' }),
        makeSegment({ phase: 'MAIN', text: `${p2} min @ Short Sub-T / LT2-`, durationMin: p2, zoneKey: 'subTShort', paces, hrZones, unit, rpe: '7.5/10' }),
        makeSegment({ phase: 'CD', text: `${Math.max(4, targetTotal - wuMin - p1 - p2)} min Easy Cool-Down`, durationMin: Math.max(4, targetTotal - wuMin - p1 - p2), zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' })
      ],
      repConfig: null,
      doseCheck: evaluateDoseSufficiency({ category: 'lt_tempo', metricValue: p1 + p2, metricUnit: 'min LT', volumeScale, weekdayMin }),
      strengthAddon: strengthRoutine,
      fuelingNote: 'Hydrate well beforehand.',
      coachingTip: `Prevents early HR spikes while finishing squarely at threshold (<${hrZones.lt2.lthr} bpm).`
    }, paces);

    return buildBundle([optCont, opt2x, opt3x, optProg]);
  }

  // Long Sub-T ('long' or 'long_2k')
  const stimulusTag = 'Sustained Sub-Threshold Stamina';
  const longPerRep = workBudget >= 24 ? 10 : 8;
  const defLongReps = clamp(Math.round(workBudget / longPerRep), 2, 5);
  const rc10m = resolveOptionReps(resolveRep, 'subt_long_10m', { reps: defLongReps, minReps: 1, maxReps: 6, unitLabel: `× ${longPerRep} min` });
  const wLong = rc10m.reps * longPerRep;
  const rLong = rc10m.reps > 1 ? Math.max(1, Math.round((rc10m.reps - 1) * 1.25)) : 0;
  const defTotalLong = defLongReps * longPerRep + (defLongReps > 1 ? Math.max(1, Math.round((defLongReps - 1) * 1.25)) : 0);
  const opt10m = makeSubT({
    optionId: 'subt_long_10m', stimulusTag,
    whyChoose: variant === 'long' ? 'Default prescription: classic 3×10m Long Sub-T.' : 'Time-based sustained Long Sub-T blocks.',
    title: `NSA Long Sub-T (${rc10m.reps} × ${longPerRep} min)`,
    subtitle: 'Sustained sub-threshold stamina',
    badge: 'SUB-T · LONG', zoneKey: 'subTLong',
    mainText: `${rc10m.reps} × ${longPerRep} min @ Long Sub-T`,
    workMin: wLong, recMin: rLong, recText: `75s recovery between reps (${rLong} min total)`, recoveryMode: RECOVERY_MODES.any,
    defaultTotalWorkRecMin: defTotalLong,
    repConfig: rc10m,
    doseCheck: evaluateDoseSufficiency({ category: doseCat, metricValue: wLong, metricUnit: 'min quality', volumeScale, weekdayMin })
  });

  const long2kMin = (avgPaceSec(paces.subTLong) * 2) / 60;
  const defReps2k = clamp(Math.round(workBudget / long2kMin), 2, 6);
  const rc2k = resolveOptionReps(resolveRep, 'subt_long_2k', { reps: defReps2k, minReps: 1, maxReps: 6, unitLabel: `× ${unitDistLabel(2, unit)}` });
  const w2k = Math.max(6, Math.round(rc2k.reps * long2kMin));
  const r2k = rc2k.reps > 1 ? Math.max(1, rc2k.reps - 1) : 0;
  const defTotal2k = Math.round(defReps2k * long2kMin) + Math.max(1, defReps2k - 1);
  const opt2k = makeSubT({
    optionId: 'subt_long_2k', stimulusTag,
    whyChoose: variant === 'long_2k' ? 'Default prescription: measured 2 km reps.' : 'Measured 2 km Long Sub-T cruise repeats.',
    title: `NSA Long Sub-T (${rc2k.reps} × ${unitDistLabel(2, unit)})`,
    subtitle: 'Measured 2K sub-threshold repeats',
    badge: 'SUB-T · 2K', zoneKey: 'subTLong',
    mainText: `${rc2k.reps} × ${unitDistLabel(2, unit)} @ Long Sub-T`,
    workMin: w2k, recMin: r2k, recText: `60s recovery between reps (${r2k} min total)`, recoveryMode: RECOVERY_MODES.any,
    defaultTotalWorkRecMin: defTotal2k,
    repConfig: rc2k,
    doseCheck: evaluateDoseSufficiency({ category: doseCat, metricValue: w2k, metricUnit: 'min quality', volumeScale, weekdayMin })
  });

  const per2x = clamp(Math.round(workBudget / 2), 6, 16);
  const rc14m = resolveOptionReps(resolveRep, 'subt_long_2x14', { reps: 2, minReps: 1, maxReps: 4, unitLabel: `× ${per2x} min` });
  const w14m = rc14m.reps * per2x;
  const r14m = rc14m.reps > 1 ? (rc14m.reps - 1) * 2 : 0;
  const opt14m = makeSubT({
    optionId: 'subt_long_2x14', stimulusTag,
    whyChoose: 'Half-Marathon rhythm builder: long uninterrupted Sub-T blocks.',
    title: `Long Sub-T (${rc14m.reps} × ${per2x} min)`,
    subtitle: 'Extended block Sub-T endurance',
    badge: 'SUB-T · 2×LONG', zoneKey: 'subTLong',
    mainText: `${rc14m.reps} × ${per2x} min @ Long Sub-T`,
    workMin: w14m, recMin: r14m, recText: `90s–2 min easy jog or walk recovery between blocks (${r14m} min total)`, recoveryMode: RECOVERY_MODES.jog_or_walk,
    defaultTotalWorkRecMin: 2 * per2x + 2,
    repConfig: rc14m,
    doseCheck: evaluateDoseSufficiency({ category: doseCat, metricValue: w14m, metricUnit: 'min quality', volumeScale, weekdayMin })
  });

  const contLong = clamp(Math.round(workBudget * 0.92), 12, 34);
  const optContLong = makeSubT({
    optionId: 'subt_long_cont', stimulusTag,
    whyChoose: 'Continuous Long Sub-T tempo when you prefer zero stops.',
    title: `Continuous Long Sub-T (${contLong} min)`,
    subtitle: 'Uninterrupted ~30K-effort threshold cruise',
    badge: 'SUB-T · CONT', zoneKey: 'subTLong',
    mainText: `${contLong} min Continuous @ Long Sub-T`,
    workMin: contLong, recMin: 0, recText: '', recoveryMode: null,
    repConfig: null,
    doseCheck: evaluateDoseSufficiency({ category: doseCat, metricValue: contLong, metricUnit: 'min quality', volumeScale, weekdayMin })
  });

  return variant === 'long_2k'
    ? buildBundle([opt2k, opt10m, opt14m, optContLong])
    : buildBundle([opt10m, opt2k, opt14m, optContLong]);
}

// --- 4. CEILING / VO2MAX OPTIONS (Strictly Grouped by Same Stimulus) ---

export function buildCeilingOptions({ style, totalMin, paces, hrZones, unit, strengthRoutine = null, excludeHills = false, volumeScale = 1.0, resolveRep = null }) {
  const weekdayMin = clamp(Number(totalMin) || 60, 35, 110);
  const targetTotal = clamp(Math.round(weekdayMin * volumeScale), 30, 90);
  const wuMin = clamp(Math.round(targetTotal * 0.20), 6, 13);
  const cdTarget = clamp(Math.round(targetTotal * 0.16), 5, 11);
  const workBudget = Math.max(12, targetTotal - wuMin - cdTarget);

  // Group 1: Polarized Sustained HIT (Seiler 4x8m)
  if (style === 'seiler_4x8') {
    const stimulusTag = 'Polarized Sustained HIT (90–95% HRpeak)';
    const makeSeiler = ({ optionId, whyChoose, title, subtitle, badge, mainText, workMin, recMin, recText, zoneKey = 'cv', defaultTotalWorkRecMin = null, repConfig = null, doseCheck = null }) => {
      const baseWorkRec = defaultTotalWorkRecMin != null ? defaultTotalWorkRecMin : (workMin + recMin);
      const cdMin = (repConfig && repConfig.isCustom)
        ? Math.max(4, targetTotal - wuMin - baseWorkRec)
        : Math.max(4, targetTotal - wuMin - workMin - recMin);
      const segs = [
        makeSegment({ phase: 'WU', text: `${wuMin} min Easy Warm-Up + 2 strides`, durationMin: wuMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }),
        makeSegment({ phase: 'MAIN', text: mainText, durationMin: workMin, zoneKey, paces, hrZones, unit, rpe: '8/10' })
      ];
      if (recMin > 0) {
        segs.push(makeSegment({ phase: 'REC', text: recText, durationMin: recMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10', recoveryMode: RECOVERY_MODES.must_jog }));
      }
      segs.push(makeSegment({ phase: 'CD', text: `${cdMin} min Easy Cool-Down`, durationMin: cdMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }));
      return finalizeWorkout({
        optionId, stimulusTag, whyChoose, type: 'ceiling', title, subtitle, badge,
        segments: segs,
        repConfig,
        doseCheck,
        strengthAddon: strengthRoutine,
        fuelingNote: 'Light carbs 60–90 min prior.',
        coachingTip: 'Seiler et al. (2013): Pace Rep 1 conservatively so all reps hit identical speed; active jog keeps VO2 kinetics primed.'
      }, paces);
    };

    const defR8 = clamp(Math.round((workBudget + 1) / 9.5), 2, 6);
    const rc8 = resolveOptionReps(resolveRep, 'seiler_4x8', { reps: defR8, minReps: 2, maxReps: 6, unitLabel: '× 8 min' });
    const rec8 = rc8.reps > 1 ? (rc8.reps - 1) * 2 : 0;
    const defTot8 = defR8 * 8 + (defR8 > 1 ? (defR8 - 1) * 2 : 0);
    const opt4x8 = makeSeiler({
      optionId: 'seiler_4x8', whyChoose: 'Default prescription: Stephen Seiler (2013) 4×8 min protocol.',
      title: `Seiler Polarized (${rc8.reps} × 8 min)`, subtitle: 'Maximal VO2peak & stroke-volume builder', badge: 'POLARIZED · 4×8',
      mainText: `${rc8.reps} × 8 min Hard Aerobic (~90–95% HRpeak, even splits)`, workMin: rc8.reps * 8, recMin: rec8,
      recText: `2 min active easy jog between reps (${rec8} min total)`,
      defaultTotalWorkRecMin: defTot8, repConfig: rc8,
      doseCheck: evaluateDoseSufficiency({ category: 'seiler_hit', metricValue: rc8.reps * 8, metricUnit: 'min HIT', volumeScale, weekdayMin })
    });

    const defR6 = clamp(Math.round(workBudget / 7.3), 2, 7);
    const rc6 = resolveOptionReps(resolveRep, 'seiler_5x6', { reps: defR6, minReps: 2, maxReps: 8, unitLabel: '× 6 min' });
    const rec6 = rc6.reps > 1 ? Math.max(1, Math.round((rc6.reps - 1) * 1.5)) : 0;
    const defTot6 = defR6 * 6 + Math.max(1, Math.round((defR6 - 1) * 1.5));
    const opt5x6 = makeSeiler({
      optionId: 'seiler_5x6', whyChoose: '6-min sustained HIT blocks when 8 min feels slightly long.',
      title: `Seiler Sustained HIT (${rc6.reps} × 6 min)`, subtitle: 'High sustained cardiac output', badge: 'POLARIZED · 6M',
      mainText: `${rc6.reps} × 6 min @ CV–VO2 Effort`, workMin: rc6.reps * 6, recMin: rec6,
      recText: `90s active easy jog between reps (${rec6} min total)`,
      defaultTotalWorkRecMin: defTot6, repConfig: rc6,
      doseCheck: evaluateDoseSufficiency({ category: 'seiler_hit', metricValue: rc6.reps * 6, metricUnit: 'min HIT', volumeScale, weekdayMin })
    });

    const defR5 = clamp(Math.round(workBudget / 6.2), 3, 8);
    const rc5 = resolveOptionReps(resolveRep, 'seiler_6x5', { reps: defR5, minReps: 2, maxReps: 9, unitLabel: '× 5 min' });
    const rec5 = rc5.reps > 1 ? Math.max(1, Math.round((rc5.reps - 1) * 1.5)) : 0;
    const defTot5 = defR5 * 5 + Math.max(1, Math.round((defR5 - 1) * 1.5));
    const opt6x5 = makeSeiler({
      optionId: 'seiler_6x5', whyChoose: '5-min Zone 3 intervals for crisp even-splitting on track/road.',
      title: `Seiler Sustained HIT (${rc5.reps} × 5 min)`, subtitle: 'Evenly paced 5-min Zone 3 HIT', badge: 'POLARIZED · 5M',
      mainText: `${rc5.reps} × 5 min @ CV–VO2 Effort`, workMin: rc5.reps * 5, recMin: rec5,
      recText: `90s active easy jog between reps (${rec5} min total)`,
      defaultTotalWorkRecMin: defTot5, repConfig: rc5,
      doseCheck: evaluateDoseSufficiency({ category: 'seiler_hit', metricValue: rc5.reps * 5, metricUnit: 'min HIT', volumeScale, weekdayMin })
    });

    const cv2kMin = (avgPaceSec(paces.cv) * 2) / 60;
    const defR2k = clamp(Math.round(workBudget / (cv2kMin + 1.4)), 2, 6);
    const rc2k = resolveOptionReps(resolveRep, 'seiler_4x2k', { reps: defR2k, minReps: 2, maxReps: 6, unitLabel: `× ${unitDistLabel(2, unit)}` });
    const w2k = Math.max(6, Math.round(rc2k.reps * cv2kMin));
    const rec2k = rc2k.reps > 1 ? Math.max(1, Math.round((rc2k.reps - 1) * 1.5)) : 0;
    const defTot2k = Math.round(defR2k * cv2kMin) + Math.max(1, Math.round((defR2k - 1) * 1.5));
    const opt2k = makeSeiler({
      optionId: 'seiler_4x2k', whyChoose: 'Measured 2 km Polarized HIT repeats (~7:45–8:00 each).',
      title: `Seiler 2K HIT (${rc2k.reps} × ${unitDistLabel(2, unit)})`, subtitle: 'Measured 2K sustained Zone 3 repeats', badge: 'POLARIZED · 2K',
      mainText: `${rc2k.reps} × ${unitDistLabel(2, unit)} @ CV Effort`, workMin: w2k, recMin: rec2k,
      recText: `90s active easy jog between reps (${rec2k} min total)`,
      defaultTotalWorkRecMin: defTot2k, repConfig: rc2k,
      doseCheck: evaluateDoseSufficiency({ category: 'seiler_hit', metricValue: w2k, metricUnit: 'min HIT', volumeScale, weekdayMin })
    });

    return buildBundle([opt4x8, opt5x6, opt6x5, opt2k]);
  }

  // Group 2: Threshold + Neuromuscular Power Bridge (Bakken Hills or Flat X-Factor)
  if (style === 'hills' || style === 'flat_xfactor') {
    const stimulusTag = 'Threshold + Neuromuscular Power Bridge';
    const subTComboMin = clamp(Math.round(workBudget * 0.40), 6, 15);
    const defComboReps = clamp(Math.round((workBudget - subTComboMin) / 2.6), 4, 10);
    const defComboWorkRec = Math.max(2, Math.round(defComboReps * 0.67)) + Math.max(3, Math.round(defComboReps * 1.15));

    const buildXFactor = ({ optionId, whyChoose, useHills }) => {
      const rc = resolveOptionReps(resolveRep, optionId, { reps: defComboReps, minReps: 3, maxReps: 15, unitLabel: useHills ? '× 40s hills' : '× 40s fast' });
      const comboWorkMin = Math.max(2, Math.round(rc.reps * 0.67));
      const comboRecMin = Math.max(2, Math.round(rc.reps * 1.15));
      const cdMin = rc.isCustom
        ? Math.max(4, targetTotal - wuMin - subTComboMin - 2 - defComboWorkRec)
        : Math.max(4, targetTotal - wuMin - subTComboMin - 2 - comboWorkMin - comboRecMin);
      return finalizeWorkout({
        optionId, stimulusTag, whyChoose, type: 'ceiling',
        title: useHills ? `Bakken X-Factor Hills (${rc.reps}×40s)` : `Flat X-Factor Combo (Sub-T + ${rc.reps}×40s)`,
        subtitle: useHills ? 'Threshold + uphill neuromuscular power bridge' : 'Threshold + flat elastic power bridge',
        badge: useHills ? 'CEILING · HILLS' : 'CEILING · COMBO',
        segments: [
          makeSegment({ phase: 'WU', text: `${wuMin} min Easy Warm-Up + 3 strides`, durationMin: wuMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }),
          makeSegment({ phase: 'MAIN', text: `${subTComboMin} min continuous @ Long Sub-T`, durationMin: subTComboMin, zoneKey: 'subTLong', paces, hrZones, unit, rpe: '6.5/10' }),
          makeSegment({ phase: 'REC', text: '2 min Easy transition jog', durationMin: 2, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10', recoveryMode: RECOVERY_MODES.must_jog }),
          makeSegment({ phase: 'MAIN', text: useHills ? `${rc.reps} × 40s Uphill @ 5K effort` : `${rc.reps} × 40s Flat Fast @ 3K–5K effort`, durationMin: comboWorkMin, zoneKey: 'ceiling', paces, hrZones, unit, rpe: '8/10' }),
          makeSegment({ phase: 'REC', text: useHills ? `Easy jog-down recoveries (${comboRecMin} min total)` : `60–75s easy jog recoveries (${comboRecMin} min total)`, durationMin: comboRecMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10', recoveryMode: RECOVERY_MODES.must_jog }),
          makeSegment({ phase: 'CD', text: `${cdMin} min Easy Cool-Down`, durationMin: cdMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' })
        ],
        repConfig: rc,
        doseCheck: evaluateDoseSufficiency({ category: 'xfactor_reps', metricValue: rc.reps, metricUnit: 'power reps', volumeScale, weekdayMin }),
        strengthAddon: strengthRoutine,
        fuelingNote: 'Light carbs 60–90 min pre-session.',
        coachingTip: useHills
          ? 'Casado/Bakken (2023): Uphill surges recruit Type IIa fibers and build elastic economy without flat-track soreness.'
          : 'Flat X-Factor combines threshold durability with fast 40s neuromuscular power reps on level ground.'
      }, paces);
    };

    const optPrimary = buildXFactor({
      optionId: excludeHills ? 'xf_flat_40s' : 'xf_hills_40s',
      whyChoose: 'Default prescription: Sub-T + neuromuscular power bridge.',
      useHills: !excludeHills
    });

    const optAlt1 = excludeHills
      ? (() => {
          const defR200 = clamp(defComboReps, 4, 9);
          const rc200 = resolveOptionReps(resolveRep, 'xf_flat_200s', { reps: defR200, minReps: 3, maxReps: 14, unitLabel: '× 200m' });
          const w200 = Math.max(2, Math.round(rc200.reps * 0.7));
          const rec200 = Math.max(2, Math.round(rc200.reps * 1.1));
          const defWRec200 = Math.max(2, Math.round(defR200 * 0.7)) + Math.max(2, Math.round(defR200 * 1.1));
          const cd = rc200.isCustom
            ? Math.max(4, targetTotal - wuMin - subTComboMin - 2 - defWRec200)
            : Math.max(4, targetTotal - wuMin - subTComboMin - 2 - w200 - rec200);
          return finalizeWorkout({
            optionId: 'xf_flat_200s', stimulusTag,
            whyChoose: 'Flat Sub-T + 200m fast economy reps on track or measured straight.',
            type: 'ceiling',
            title: `Flat Sub-T + ${rc200.reps}×200m Bridge`,
            subtitle: 'Threshold + crisp 200m leg turnover',
            badge: 'CEILING · 200s',
            segments: [
              makeSegment({ phase: 'WU', text: `${wuMin} min Easy Warm-Up + 3 strides`, durationMin: wuMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }),
              makeSegment({ phase: 'MAIN', text: `${subTComboMin} min continuous @ Long Sub-T`, durationMin: subTComboMin, zoneKey: 'subTLong', paces, hrZones, unit, rpe: '6.5/10' }),
              makeSegment({ phase: 'REC', text: '2 min Easy transition jog', durationMin: 2, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10', recoveryMode: RECOVERY_MODES.must_jog }),
              makeSegment({ phase: 'MAIN', text: `${rc200.reps} × 200m @ 3K–1500m effort`, durationMin: w200, zoneKey: 'ceiling', paces, hrZones, unit, rpe: '8/10' }),
              makeSegment({ phase: 'REC', text: `200m walk/jog recoveries (${rec200} min total)`, durationMin: rec200, zoneKey: 'easy', paces, hrZones, unit, rpe: '2.5/10', recoveryMode: RECOVERY_MODES.jog_or_walk }),
              makeSegment({ phase: 'CD', text: `${cd} min Easy Cool-Down`, durationMin: cd, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' })
            ],
            repConfig: rc200,
            doseCheck: evaluateDoseSufficiency({ category: 'xfactor_reps', metricValue: rc200.reps, metricUnit: '200m reps', volumeScale, weekdayMin }),
            strengthAddon: strengthRoutine,
            fuelingNote: 'Light carbs pre-session.',
            coachingTip: 'Transitions smoothly from aerobic threshold directly into elastic track-speed mechanics.'
          }, paces);
        })()
      : buildXFactor({
          optionId: 'xf_flat_40s_alt',
          whyChoose: 'Flat-terrain substitute when no hill is accessible.',
          useHills: false
        });

    const subSetT = clamp(Math.round(subTComboMin / 2), 4, 8);
    const defSetReps = clamp(Math.round(defComboReps / 2), 3, 5);
    const rc2Sets = resolveOptionReps(resolveRep, excludeHills ? 'xf_2sets_flat' : 'xf_2sets_hills', {
      reps: defSetReps, minReps: 2, maxReps: 8, unitLabel: 'reps/set',
      secondary: 2, minSecondary: 1, maxSecondary: 3, secondaryLabel: 'sets'
    });
    const setWork = Math.max(1, Math.round(rc2Sets.reps * 0.6)) * rc2Sets.secondary;
    const setRec = Math.max(2, rc2Sets.reps * rc2Sets.secondary);
    const interSet = rc2Sets.secondary > 1 ? (rc2Sets.secondary - 1) * 2 : 0;
    const defSetTot = subSetT * 2 + Math.max(1, Math.round(defSetReps * 0.6)) * 2 + Math.max(2, defSetReps * 2) + 2;
    const cdSet = rc2Sets.isCustom
      ? Math.max(4, targetTotal - wuMin - defSetTot)
      : Math.max(4, targetTotal - wuMin - subSetT * rc2Sets.secondary - setWork - setRec - interSet);
    const seg2Sets = [
      makeSegment({ phase: 'WU', text: `${wuMin} min Easy Warm-Up + 2 strides`, durationMin: wuMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }),
      makeSegment({ phase: 'MAIN', text: `${rc2Sets.secondary} sets × ${subSetT} min @ Long Sub-T`, durationMin: subSetT * rc2Sets.secondary, zoneKey: 'subTLong', paces, hrZones, unit, rpe: '6.5/10' }),
      makeSegment({ phase: 'MAIN', text: `${rc2Sets.secondary} sets × (${rc2Sets.reps} × 35s ${excludeHills ? 'Flat Fast' : 'Uphill'} @ 3K–5K effort)`, durationMin: setWork, zoneKey: 'ceiling', paces, hrZones, unit, rpe: '8/10' }),
      makeSegment({ phase: 'REC', text: `Intra-set ${excludeHills ? '60s easy jog' : 'jog-down'} recoveries (${setRec} min total)`, durationMin: setRec, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10', recoveryMode: RECOVERY_MODES.must_jog })
    ];
    if (interSet > 0) {
      seg2Sets.push(makeSegment({ phase: 'REC', text: `Inter-set recovery between sets (${interSet} min)`, durationMin: interSet, zoneKey: 'easy', paces, hrZones, unit, rpe: '2/10', recoveryMode: RECOVERY_MODES.jog_or_walk }));
    }
    seg2Sets.push(makeSegment({ phase: 'CD', text: `${cdSet} min Easy Cool-Down`, durationMin: cdSet, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }));
    const opt2Sets = finalizeWorkout({
      optionId: excludeHills ? 'xf_2sets_flat' : 'xf_2sets_hills',
      stimulusTag,
      whyChoose: 'Alternating sets: keeps Sub-T freshness higher before the next power surge.',
      type: 'ceiling',
      title: `${rc2Sets.secondary} Sets × [${subSetT}m Sub-T + ${rc2Sets.reps}×35s ${excludeHills ? 'Flat' : 'Hill'}]`,
      subtitle: 'Alternating threshold & power sets',
      badge: 'CEILING · 2-SET',
      segments: seg2Sets,
      repConfig: rc2Sets,
      doseCheck: evaluateDoseSufficiency({ category: 'xfactor_reps', metricValue: rc2Sets.reps * rc2Sets.secondary, metricUnit: 'total reps', volumeScale, weekdayMin }),
      strengthAddon: strengthRoutine,
      fuelingNote: 'Light carbs pre-session.',
      coachingTip: 'Alternating sets train rapid recruitment transitions between threshold and fast-twitch power.'
    }, paces);

    const defSurgeN = clamp(Math.round((workBudget - subTComboMin) / 2.5), 4, 10);
    const rcSurge = resolveOptionReps(resolveRep, 'xf_subt_3030', { reps: defSurgeN, minReps: 4, maxReps: 16, unitLabel: '× 30/30s' });
    const surgeOn = Math.max(2, Math.round(rcSurge.reps * 0.5));
    const surgeOff = Math.max(2, Math.round(rcSurge.reps * 0.5));
    const defSurgeTot = subTComboMin + 2 + Math.max(2, Math.round(defSurgeN * 0.5)) * 2;
    const cdSurge = rcSurge.isCustom
      ? Math.max(4, targetTotal - wuMin - defSurgeTot)
      : Math.max(4, targetTotal - wuMin - subTComboMin - 2 - surgeOn - surgeOff);
    const optSubT3030 = finalizeWorkout({
      optionId: 'xf_subt_3030', stimulusTag,
      whyChoose: 'Flat Sub-T + 30s/30s micro-surges for continuous VO2 & elastic bridge.',
      type: 'ceiling',
      title: `Sub-T (${subTComboMin}m) + ${rcSurge.reps}×(30s/30s)`,
      subtitle: 'Threshold + fast 30/30 power finish',
      badge: 'CEILING · 30/30',
      segments: [
        makeSegment({ phase: 'WU', text: `${wuMin} min Easy Warm-Up + 2 strides`, durationMin: wuMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }),
        makeSegment({ phase: 'MAIN', text: `${subTComboMin} min continuous @ Long Sub-T`, durationMin: subTComboMin, zoneKey: 'subTLong', paces, hrZones, unit, rpe: '6.5/10' }),
        makeSegment({ phase: 'REC', text: '2 min Easy transition jog', durationMin: 2, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10', recoveryMode: RECOVERY_MODES.must_jog }),
        makeSegment({ phase: 'MAIN', text: `${rcSurge.reps} × 30s @ 3K effort`, durationMin: surgeOn, zoneKey: 'ceiling', paces, hrZones, unit, rpe: '8/10' }),
        makeSegment({ phase: 'REC', text: `30s active easy jogs between surges (${surgeOff} min total)`, durationMin: surgeOff, zoneKey: 'easy', paces, hrZones, unit, rpe: '4/10', recoveryMode: RECOVERY_MODES.must_jog }),
        makeSegment({ phase: 'CD', text: `${cdSurge} min Easy Cool-Down`, durationMin: cdSurge, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' })
      ],
      repConfig: rcSurge,
      doseCheck: evaluateDoseSufficiency({ category: 'xfactor_reps', metricValue: rcSurge.reps, metricUnit: 'surges', volumeScale, weekdayMin }),
      strengthAddon: strengthRoutine,
      fuelingNote: 'Light carbs pre-session.',
      coachingTip: 'Keeps total strain very manageable while touching VO2max velocity at the end of threshold work.'
    }, paces);

    return buildBundle([optPrimary, optAlt1, opt2Sets, optSubT3030]);
  }

  // Group 3: VO2max Aerobic Power (30/15s, Daniels I-Pace, Billat 30/30s, VO2max 800s)
  const stimulusTag = 'VO2max Aerobic Power';

  const defSets3015 = workBudget >= 31 ? 3 : 2;
  const defReps3015 = workBudget >= 20 ? 10 : 8;
  const rc3015 = resolveOptionReps(resolveRep, 'ceil_3015', {
    reps: defReps3015, minReps: 5, maxReps: 16, unitLabel: 'reps/set',
    secondary: defSets3015, minSecondary: 1, maxSecondary: 5, secondaryLabel: 'sets'
  });
  const on3015 = Math.max(2, Math.round((rc3015.secondary * rc3015.reps * 30) / 60));
  const intra3015 = Math.max(1, Math.round((rc3015.secondary * Math.max(0, rc3015.reps - 1) * 15) / 60));
  const inter3015 = rc3015.secondary > 1 ? (rc3015.secondary - 1) * 3 : 0;
  const defTot3015 = Math.round((defSets3015 * defReps3015 * 30) / 60)
    + Math.max(1, Math.round((defSets3015 * (defReps3015 - 1) * 15) / 60))
    + (defSets3015 > 1 ? (defSets3015 - 1) * 3 : 0);
  const cd3015 = rc3015.isCustom
    ? Math.max(4, targetTotal - wuMin - defTot3015)
    : Math.max(4, targetTotal - wuMin - on3015 - intra3015 - inter3015);
  const segs3015 = [
    makeSegment({ phase: 'WU', text: `${wuMin} min Easy Warm-Up + 3 crisp strides`, durationMin: wuMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }),
    makeSegment({ phase: 'MAIN', text: `${rc3015.secondary} set${rc3015.secondary > 1 ? 's' : ''} × (${rc3015.reps} × 30s @ 3K–5K effort)`, durationMin: on3015, zoneKey: 'ceiling', paces, hrZones, unit, rpe: '8–8.5/10' }),
    makeSegment({ phase: 'REC', text: `Intra-set: 15s active easy jog between 30s reps (${intra3015} min total)`, durationMin: intra3015, zoneKey: 'easy', paces, hrZones, unit, rpe: '4/10', recoveryMode: RECOVERY_MODES.must_jog })
  ];
  if (inter3015 > 0) {
    segs3015.push(makeSegment({ phase: 'REC', text: `Inter-set: 3 min walk/jog between sets (${inter3015} min total)`, durationMin: inter3015, zoneKey: 'easy', paces, hrZones, unit, rpe: '2.5/10', recoveryMode: RECOVERY_MODES.jog_or_walk }));
  }
  segs3015.push(makeSegment({ phase: 'CD', text: `${cd3015} min Easy Cool-Down`, durationMin: cd3015, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }));
  const opt3015 = finalizeWorkout({
    optionId: 'ceil_3015', stimulusTag,
    whyChoose: style === '30_15' ? 'Default prescription: Rønnestad high-density VO2max stimulus.' : 'Micro-intervals accumulate high time ≥90% VO2max with less leg soreness.',
    type: 'ceiling',
    title: `Rønnestad 30/15s (${rc3015.secondary} × ${rc3015.reps})`,
    subtitle: 'High-density VO2max micro-intervals',
    badge: 'CEILING · 30/15',
    segments: segs3015,
    repConfig: rc3015,
    doseCheck: evaluateDoseSufficiency({ category: 'vo2_power', metricValue: on3015, metricUnit: 'min ON', volumeScale, weekdayMin }),
    strengthAddon: strengthRoutine,
    fuelingNote: 'Light carb snack pre-run.',
    coachingTip: '15s active jog floats keep VO2 elevated across the set; walk first 60s then jog 2 min between sets.'
  }, paces);

  const iPaceMin = avgPaceSec(paces.ceiling) / 60;
  const defIReps = clamp(Math.round((workBudget * 0.48) / iPaceMin), 2, 7);
  const rcI = resolveOptionReps(resolveRep, 'ceil_daniels_i', { reps: defIReps, minReps: 2, maxReps: 8, unitLabel: `× ${unitDistLabel(1, unit)}` });
  const iWork = Math.max(4, Math.round(rcI.reps * iPaceMin));
  const iRec = rcI.reps > 1 ? Math.max(2, Math.round((rcI.reps - 1) * 2.5)) : 0;
  const defITot = Math.max(4, Math.round(defIReps * iPaceMin)) + Math.max(2, Math.round((defIReps - 1) * 2.5));
  const iCd = rcI.isCustom
    ? Math.max(4, targetTotal - wuMin - defITot)
    : Math.max(4, targetTotal - wuMin - iWork - iRec);
  const segsI = [
    makeSegment({ phase: 'WU', text: `${wuMin} min Easy Warm-Up + 3 strides`, durationMin: wuMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }),
    makeSegment({ phase: 'MAIN', text: `${rcI.reps} × ${unitDistLabel(1, unit)} @ I-Pace (3K–5K effort)`, durationMin: iWork, zoneKey: 'ceiling', paces, hrZones, unit, rpe: '8.5/10' })
  ];
  if (iRec > 0) {
    segsI.push(makeSegment({ phase: 'REC', text: `2:30 active easy jog recoveries (${iRec} min total)`, durationMin: iRec, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10', recoveryMode: RECOVERY_MODES.must_jog }));
  }
  segsI.push(makeSegment({ phase: 'CD', text: `${iCd} min Easy Cool-Down`, durationMin: iCd, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }));
  const optDanielsI = finalizeWorkout({
    optionId: 'ceil_daniels_i', stimulusTag,
    whyChoose: style === 'daniels_i' ? "Default prescription: Daniels' I-pace VO2max repeats." : 'Classic 1 km track/road VO2max repeats (~3.5–4 min each).',
    type: 'ceiling',
    title: `Daniels I-Pace (${rcI.reps} × ${unitDistLabel(1, unit)})`,
    subtitle: 'Classic 3–5 min VO2max intervals',
    badge: 'DANIELS · I-PACE',
    segments: segsI,
    repConfig: rcI,
    doseCheck: evaluateDoseSufficiency({ category: 'vo2_power', metricValue: iWork, metricUnit: 'min ON', volumeScale, weekdayMin }),
    strengthAddon: strengthRoutine,
    fuelingNote: 'Light carb snack 60–90 min pre-run.',
    coachingTip: 'Daniels Rule: Never race I-intervals faster than 3K–5K VDOT pace; 2.5 min easy jog keeps VO2 kinetics primed.'
  }, paces);

  const defSets3030 = workBudget >= 24 ? 2 : 1;
  const defReps3030 = clamp(Math.round((workBudget * 0.63) / defSets3030), 6, 15);
  const rc3030 = resolveOptionReps(resolveRep, 'ceil_billat_3030', {
    reps: defReps3030, minReps: 5, maxReps: 16, unitLabel: 'reps/set',
    secondary: defSets3030, minSecondary: 1, maxSecondary: 4, secondaryLabel: 'sets'
  });
  const on3030 = Math.max(2, Math.round((rc3030.secondary * rc3030.reps * 30) / 60));
  const intra3030 = Math.max(1, Math.round((rc3030.secondary * Math.max(0, rc3030.reps - 1) * 30) / 60));
  const inter3030 = rc3030.secondary > 1 ? (rc3030.secondary - 1) * 3 : 0;
  const defTot3030 = Math.round((defSets3030 * defReps3030 * 30) / 60)
    + Math.max(1, Math.round((defSets3030 * (defReps3030 - 1) * 30) / 60))
    + (defSets3030 > 1 ? (defSets3030 - 1) * 3 : 0);
  const cd3030 = rc3030.isCustom
    ? Math.max(4, targetTotal - wuMin - defTot3030)
    : Math.max(4, targetTotal - wuMin - on3030 - intra3030 - inter3030);
  const billatSegs = [
    makeSegment({ phase: 'WU', text: `${wuMin} min Easy Warm-Up + 3 strides`, durationMin: wuMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }),
    makeSegment({ phase: 'MAIN', text: `${rc3030.secondary} set${rc3030.secondary > 1 ? 's' : ''} × (${rc3030.reps} × 30s @ vVO2max / 3K effort)`, durationMin: on3030, zoneKey: 'ceiling', paces, hrZones, unit, rpe: '8.5/10' }),
    makeSegment({ phase: 'REC', text: `Intra-set: 30s active easy jog between reps (${intra3030} min total)`, durationMin: intra3030, zoneKey: 'easy', paces, hrZones, unit, rpe: '4/10', recoveryMode: RECOVERY_MODES.must_jog })
  ];
  if (inter3030 > 0) {
    billatSegs.push(makeSegment({ phase: 'REC', text: `Inter-set: 3 min easy jog/walk between sets (${inter3030} min)`, durationMin: inter3030, zoneKey: 'easy', paces, hrZones, unit, rpe: '2.5/10', recoveryMode: RECOVERY_MODES.jog_or_walk }));
  }
  billatSegs.push(makeSegment({ phase: 'CD', text: `${cd3030} min Easy Cool-Down`, durationMin: cd3030, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }));
  const optBillat = finalizeWorkout({
    optionId: 'ceil_billat_3030', stimulusTag,
    whyChoose: 'Véronique Billat 30/30s: slightly easier breathing rhythm than 30/15s.',
    type: 'ceiling',
    title: `Billat 30/30s (${rc3030.secondary} × ${rc3030.reps})`,
    subtitle: 'vVO2max 30s fast / 30s active jog',
    badge: 'CEILING · 30/30',
    segments: billatSegs,
    repConfig: rc3030,
    doseCheck: evaluateDoseSufficiency({ category: 'vo2_power', metricValue: on3030, metricUnit: 'min ON', volumeScale, weekdayMin }),
    strengthAddon: strengthRoutine,
    fuelingNote: 'Light carbs pre-run.',
    coachingTip: 'Keep the 30s recovery an honest easy jog (~50% vVO2max) so you hit VO2max by rep 5.'
  }, paces);

  const defR800 = clamp(Math.round((workBudget * 0.48) / (iPaceMin * 0.8)), 3, 8);
  const rc800 = resolveOptionReps(resolveRep, 'ceil_vo2_800', { reps: defR800, minReps: 2, maxReps: 10, unitLabel: '× 800m' });
  const w800 = Math.max(4, Math.round(rc800.reps * iPaceMin * 0.8));
  const rec800 = rc800.reps > 1 ? Math.max(2, (rc800.reps - 1) * 2) : 0;
  const defTot800 = Math.max(4, Math.round(defR800 * iPaceMin * 0.8)) + Math.max(2, (defR800 - 1) * 2);
  const cd800 = rc800.isCustom
    ? Math.max(4, targetTotal - wuMin - defTot800)
    : Math.max(4, targetTotal - wuMin - w800 - rec800);
  const segs800 = [
    makeSegment({ phase: 'WU', text: `${wuMin} min Easy Warm-Up + 3 strides`, durationMin: wuMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }),
    makeSegment({ phase: 'MAIN', text: `${rc800.reps} × 800m (0.5 mi) @ I-Pace (3K–5K effort)`, durationMin: w800, zoneKey: 'ceiling', paces, hrZones, unit, rpe: '8.5/10' })
  ];
  if (rec800 > 0) {
    segs800.push(makeSegment({ phase: 'REC', text: `2 min active easy jog recoveries (${rec800} min total)`, durationMin: rec800, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10', recoveryMode: RECOVERY_MODES.must_jog }));
  }
  segs800.push(makeSegment({ phase: 'CD', text: `${cd800} min Easy Cool-Down`, durationMin: cd800, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }));
  const optVo2_800 = finalizeWorkout({
    optionId: 'ceil_vo2_800', stimulusTag,
    whyChoose: 'Shorter 800m VO2max repeats when 1 km I-reps feel too taxing.',
    type: 'ceiling',
    title: `VO2max 800s (${rc800.reps} × 800m)`,
    subtitle: 'Crisp 2.5–3 min VO2max repeats',
    badge: 'CEILING · 800m',
    segments: segs800,
    repConfig: rc800,
    doseCheck: evaluateDoseSufficiency({ category: 'vo2_power', metricValue: w800, metricUnit: 'min ON', volumeScale, weekdayMin }),
    strengthAddon: strengthRoutine,
    fuelingNote: 'Light carbs pre-run.',
    coachingTip: '2 min active jog preserves VO2 kinetics while keeping form sharp.'
  }, paces);

  return style === 'daniels_i'
    ? buildBundle([optDanielsI, opt3015, optBillat, optVo2_800])
    : buildBundle([opt3015, optDanielsI, optBillat, optVo2_800]);
}

// --- 5. CV / DANIELS R+T / OVER-UNDERS / MP TEMPO OPTIONS ---

export function buildCvOptions({ totalMin, paces, hrZones, unit, strengthRoutine = null, volumeScale = 1.0, resolveRep = null }) {
  const weekdayMin = clamp(Number(totalMin) || 60, 35, 110);
  const stimulusTag = 'Critical Velocity (CV) + Fast Economy';
  const targetTotal = clamp(Math.round(weekdayMin * volumeScale), 32, 90);
  const wuMin = clamp(Math.round(targetTotal * 0.20), 6, 14);
  const cdTarget = clamp(Math.round(targetTotal * 0.16), 5, 11);
  const budget = Math.max(12, targetTotal - wuMin - cdTarget);
  const cvPaceMin = avgPaceSec(paces.cv) / 60;

  const defReps1k = clamp(Math.round((budget * 0.62) / cvPaceMin), 3, 8);
  const rc1k = resolveOptionReps(resolveRep, 'cv_1k_200', {
    reps: defReps1k, minReps: 2, maxReps: 10, unitLabel: `× ${unitDistLabel(1, unit)} CV`,
    secondary: 4, minSecondary: 2, maxSecondary: 8, secondaryLabel: '× 200m'
  });
  const cvWork = Math.max(4, Math.round(rc1k.reps * cvPaceMin));
  const rec1k = rc1k.reps > 1 ? Math.max(1, rc1k.reps - 1) : 0;
  const fast200Work = Math.max(1, Math.round(rc1k.secondary * 0.5));
  const fast200Rec = Math.max(1, Math.round(rc1k.secondary * 0.75));
  const defTot1k = Math.round(defReps1k * cvPaceMin) + Math.max(1, defReps1k - 1) + 2 + 3;
  const cd1 = rc1k.isCustom
    ? Math.max(4, targetTotal - wuMin - defTot1k)
    : Math.max(4, targetTotal - wuMin - cvWork - rec1k - fast200Work - fast200Rec);
  const seg1k = [
    makeSegment({ phase: 'WU', text: `${wuMin} min Easy Warm-Up + 2 strides`, durationMin: wuMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }),
    makeSegment({ phase: 'MAIN', text: `${rc1k.reps} × ${unitDistLabel(1, unit)} @ Critical Velocity (CV)`, durationMin: cvWork, zoneKey: 'cv', paces, hrZones, unit, rpe: '7.5–8/10' })
  ];
  if (rec1k > 0) {
    seg1k.push(makeSegment({ phase: 'REC', text: `60s easy jog or walk recoveries between CV reps (${rec1k} min total)`, durationMin: rec1k, zoneKey: 'easy', paces, hrZones, unit, rpe: '2.5/10', recoveryMode: RECOVERY_MODES.jog_or_walk }));
  }
  seg1k.push(
    makeSegment({ phase: 'STRIDES', text: `${rc1k.secondary} × 200m @ 1500m–3K rhythm (smooth, tall posture)`, durationMin: fast200Work, zoneKey: 'strides', paces, hrZones, unit, rpe: '8/10' }),
    makeSegment({ phase: 'REC', text: `200m walk or slow jog between 200s (${fast200Rec} min total)`, durationMin: fast200Rec, zoneKey: 'easy', paces, hrZones, unit, rpe: '2/10', recoveryMode: RECOVERY_MODES.jog_or_walk }),
    makeSegment({ phase: 'CD', text: `${cd1} min Easy Cool-Down`, durationMin: cd1, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' })
  );
  const optCv200 = finalizeWorkout({
    optionId: 'cv_1k_200', stimulusTag,
    whyChoose: 'Default prescription: Tinman CV kilometers + 200m neuromuscular economy.',
    type: 'ceiling',
    title: `CV (${rc1k.reps}×${unitDistLabel(1, unit)}) + ${rc1k.secondary}×200m`,
    subtitle: 'Speed-endurance & stride mechanics',
    badge: 'CV + 200s',
    segments: seg1k,
    repConfig: rc1k,
    doseCheck: evaluateDoseSufficiency({ category: 'cv', metricValue: cvWork, metricUnit: 'min CV', volumeScale, weekdayMin }),
    strengthAddon: strengthRoutine,
    fuelingNote: 'Light carb intake pre-run.',
    coachingTip: 'Tom Schwartz Rule: workouts are not races—stay strictly in your CV window, then float quick 200s.'
  }, paces);

  const defReps3m = clamp(Math.round((budget * 0.62) / 3), 3, 9);
  const rc3m = resolveOptionReps(resolveRep, 'cv_fartlek_3m', {
    reps: defReps3m, minReps: 2, maxReps: 11, unitLabel: '× 3m CV',
    secondary: 4, minSecondary: 2, maxSecondary: 8, secondaryLabel: '× 20s'
  });
  const w3m = rc3m.reps * 3;
  const r3m = rc3m.reps > 1 ? Math.max(1, rc3m.reps - 1) : 0;
  const f20Work = Math.max(1, Math.round(rc3m.secondary * 0.5));
  const f20Rec = Math.max(1, Math.round(rc3m.secondary * 0.75));
  const defTot3m = defReps3m * 3 + Math.max(1, defReps3m - 1) + 5;
  const cd2 = rc3m.isCustom
    ? Math.max(4, targetTotal - wuMin - defTot3m)
    : Math.max(4, targetTotal - wuMin - w3m - r3m - f20Work - f20Rec);
  const optCvFartlek = finalizeWorkout({
    optionId: 'cv_fartlek_3m', stimulusTag,
    whyChoose: 'GPS-free road CV fartlek + fast economy pickups.',
    type: 'ceiling',
    title: `CV Fartlek (${rc3m.reps} × 3m) + ${rc3m.secondary}×20s`,
    subtitle: 'Road-friendly CV + fast cadence finish',
    badge: 'CV · FARTLEK',
    segments: [
      makeSegment({ phase: 'WU', text: `${wuMin} min Easy Warm-Up + 2 strides`, durationMin: wuMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }),
      makeSegment({ phase: 'MAIN', text: `${rc3m.reps} × 3 min @ Critical Velocity (CV)`, durationMin: w3m, zoneKey: 'cv', paces, hrZones, unit, rpe: '7.5–8/10' }),
      makeSegment({ phase: 'REC', text: `60s easy jog floats between CV reps (${r3m} min total)`, durationMin: r3m, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10', recoveryMode: RECOVERY_MODES.must_jog }),
      makeSegment({ phase: 'STRIDES', text: `${rc3m.secondary} × 20s Fast Economy Pickups`, durationMin: f20Work, zoneKey: 'strides', paces, hrZones, unit, rpe: '8/10' }),
      makeSegment({ phase: 'REC', text: `45s walk/jog between pickups (${f20Rec} min total)`, durationMin: f20Rec, zoneKey: 'easy', paces, hrZones, unit, rpe: '2/10', recoveryMode: RECOVERY_MODES.jog_or_walk }),
      makeSegment({ phase: 'CD', text: `${cd2} min Easy Cool-Down`, durationMin: cd2, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' })
    ],
    repConfig: rc3m,
    doseCheck: evaluateDoseSufficiency({ category: 'cv', metricValue: w3m, metricUnit: 'min CV', volumeScale, weekdayMin }),
    strengthAddon: strengthRoutine,
    fuelingNote: 'Light carbs pre-run.',
    coachingTip: 'Great option on rolling roads—keep CV reps smooth at ~32-min race effort.'
  }, paces);

  const defReps800 = clamp(Math.round((budget * 0.62) / (cvPaceMin * 0.8)), 4, 10);
  const rc800 = resolveOptionReps(resolveRep, 'cv_800s', {
    reps: defReps800, minReps: 3, maxReps: 12, unitLabel: '× 800m CV',
    secondary: 4, minSecondary: 2, maxSecondary: 8, secondaryLabel: '× 150m'
  });
  const w800 = Math.max(4, Math.round(rc800.reps * cvPaceMin * 0.8));
  const r800 = rc800.reps > 1 ? Math.max(1, Math.round((rc800.reps - 1) * 0.75)) : 0;
  const f150Work = Math.max(1, Math.round(rc800.secondary * 0.35));
  const f150Rec = Math.max(1, Math.round(rc800.secondary * 0.75));
  const defTot800 = Math.round(defReps800 * cvPaceMin * 0.8) + Math.max(1, Math.round((defReps800 - 1) * 0.75)) + 4;
  const cd3 = rc800.isCustom
    ? Math.max(4, targetTotal - wuMin - defTot800)
    : Math.max(4, targetTotal - wuMin - w800 - r800 - f150Work - f150Rec);
  const optCv800 = finalizeWorkout({
    optionId: 'cv_800s', stimulusTag,
    whyChoose: 'Shorter 800m CV reps + 150m leg speed when legs feel slightly heavy.',
    type: 'ceiling',
    title: `CV (${rc800.reps} × 800m) + ${rc800.secondary}×150m`,
    subtitle: 'Controlled 800m CV + 150m leg speed',
    badge: 'CV · 800m',
    segments: [
      makeSegment({ phase: 'WU', text: `${wuMin} min Easy Warm-Up + 2 strides`, durationMin: wuMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }),
      makeSegment({ phase: 'MAIN', text: `${rc800.reps} × 800m (0.5 mi) @ Critical Velocity`, durationMin: w800, zoneKey: 'cv', paces, hrZones, unit, rpe: '7.5/10' }),
      makeSegment({ phase: 'REC', text: `45s easy jog or walk recoveries (${r800} min total)`, durationMin: r800, zoneKey: 'easy', paces, hrZones, unit, rpe: '2.5/10', recoveryMode: RECOVERY_MODES.jog_or_walk }),
      makeSegment({ phase: 'STRIDES', text: `${rc800.secondary} × 150m @ 1500m rhythm`, durationMin: f150Work, zoneKey: 'strides', paces, hrZones, unit, rpe: '8/10' }),
      makeSegment({ phase: 'REC', text: `150m walk/jog between 150s (${f150Rec} min total)`, durationMin: f150Rec, zoneKey: 'easy', paces, hrZones, unit, rpe: '2/10', recoveryMode: RECOVERY_MODES.jog_or_walk }),
      makeSegment({ phase: 'CD', text: `${cd3} min Easy Cool-Down`, durationMin: cd3, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' })
    ],
    repConfig: rc800,
    doseCheck: evaluateDoseSufficiency({ category: 'cv', metricValue: w800, metricUnit: 'min CV', volumeScale, weekdayMin }),
    strengthAddon: strengthRoutine,
    fuelingNote: 'Standard pre-run hydration.',
    coachingTip: '45s short rests keep aerobic strain high without excessive muscular fatigue.'
  }, paces);

  const defSetReps = clamp(Math.round((budget * 0.31) / cvPaceMin), 2, 4);
  const rcSets = resolveOptionReps(resolveRep, 'cv_2sets', {
    reps: defSetReps, minReps: 2, maxReps: 5, unitLabel: `× ${unitDistLabel(1, unit)}/set`,
    secondary: 2, minSecondary: 1, maxSecondary: 3, secondaryLabel: 'sets'
  });
  const wSet = Math.max(4, Math.round(rcSets.reps * rcSets.secondary * cvPaceMin));
  const intraSet = Math.max(1, rcSets.secondary * Math.max(0, rcSets.reps - 1));
  const interSet = rcSets.secondary > 1 ? (rcSets.secondary - 1) * 3 : 0;
  const defTotSets = Math.round(defSetReps * 2 * cvPaceMin) + Math.max(2, (defSetReps - 1) * 2) + 3 + 4;
  const cd4 = rcSets.isCustom
    ? Math.max(4, targetTotal - wuMin - defTotSets)
    : Math.max(4, targetTotal - wuMin - wSet - intraSet - interSet - 4);
  const segSets = [
    makeSegment({ phase: 'WU', text: `${wuMin} min Easy Warm-Up + 2 strides`, durationMin: wuMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }),
    makeSegment({ phase: 'MAIN', text: `${rcSets.secondary} set${rcSets.secondary > 1 ? 's' : ''} × (${rcSets.reps} × ${unitDistLabel(1, unit)} @ Critical Velocity)`, durationMin: wSet, zoneKey: 'cv', paces, hrZones, unit, rpe: '7.5–8/10' }),
    makeSegment({ phase: 'REC', text: `Intra-set: 60s easy jog between CV reps (${intraSet} min total)`, durationMin: intraSet, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10', recoveryMode: RECOVERY_MODES.must_jog })
  ];
  if (interSet > 0) {
    segSets.push(makeSegment({ phase: 'REC', text: `Inter-set: 3 min walk/jog between sets (${interSet} min)`, durationMin: interSet, zoneKey: 'easy', paces, hrZones, unit, rpe: '2/10', recoveryMode: RECOVERY_MODES.jog_or_walk }));
  }
  segSets.push(
    makeSegment({ phase: 'STRIDES', text: '4 × 150m @ 1500m rhythm', durationMin: 1, zoneKey: 'strides', paces, hrZones, unit, rpe: '8/10' }),
    makeSegment({ phase: 'REC', text: '150m walk/jog recoveries (3 min total)', durationMin: 3, zoneKey: 'easy', paces, hrZones, unit, rpe: '2/10', recoveryMode: RECOVERY_MODES.jog_or_walk }),
    makeSegment({ phase: 'CD', text: `${cd4} min Easy Cool-Down`, durationMin: cd4, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' })
  );
  const optCvSets = finalizeWorkout({
    optionId: 'cv_2sets', stimulusTag,
    whyChoose: 'Set-broken CV (2 sets) gives a 3-min reset so final CV reps stay crisp.',
    type: 'ceiling',
    title: `CV ${rcSets.secondary} Sets (${rcSets.reps}×${unitDistLabel(1, unit)}) + 4×150m`,
    subtitle: 'Set-broken CV + fast economy finish',
    badge: 'CV · 2-SET',
    segments: segSets,
    repConfig: rcSets,
    doseCheck: evaluateDoseSufficiency({ category: 'cv', metricValue: wSet, metricUnit: 'min CV', volumeScale, weekdayMin }),
    strengthAddon: strengthRoutine,
    fuelingNote: 'Light carbs pre-run.',
    coachingTip: '3-min inter-set reset prevents form deterioration in hot weather.'
  }, paces);

  return buildBundle([optCv200, optCvFartlek, optCv800, optCvSets]);
}

export function buildDanielsRTOptions({ totalMin, paces, hrZones, unit, strengthRoutine = null, volumeScale = 1.0, resolveRep = null }) {
  const weekdayMin = clamp(Number(totalMin) || 60, 35, 110);
  const stimulusTag = 'Daniels R-Speed + T-Threshold';
  const targetTotal = clamp(Math.round(weekdayMin * volumeScale), 32, 90);
  const wuMin = clamp(Math.round(targetTotal * 0.20), 6, 14);
  const cdTarget = clamp(Math.round(targetTotal * 0.16), 5, 11);
  const budget = Math.max(12, targetTotal - wuMin - cdTarget);

  const defTReps = clamp(Math.round((budget * 0.56) / 5), 2, 5);
  const rc1 = resolveOptionReps(resolveRep, 'rt_200_t', {
    reps: defTReps, minReps: 1, maxReps: 7, unitLabel: '× 5m T',
    secondary: 6, minSecondary: 2, maxSecondary: 10, secondaryLabel: '× 200m R'
  });
  const r200Work = Math.max(1, Math.round(rc1.secondary * 0.35));
  const r200Rec = Math.max(2, Math.round(rc1.secondary * 0.7));
  const tWork = rc1.reps * 5;
  const tRec = rc1.reps > 1 ? Math.max(1, rc1.reps - 1) : 0;
  const defTot1 = 2 + 4 + defTReps * 5 + Math.max(1, defTReps - 1);
  const cd1 = rc1.isCustom
    ? Math.max(4, targetTotal - wuMin - defTot1)
    : Math.max(4, targetTotal - wuMin - r200Work - r200Rec - tWork - tRec);
  const seg1 = [
    makeSegment({ phase: 'WU', text: `${wuMin} min Easy Warm-Up`, durationMin: wuMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }),
    makeSegment({ phase: 'STRIDES', text: `${rc1.secondary} × 200m @ R-Pace (fast, relaxed mechanics)`, durationMin: r200Work, zoneKey: 'strides', paces, hrZones, unit, rpe: '8/10' }),
    makeSegment({ phase: 'REC', text: `R-Recovery: 200m easy jog or walk after each 200m (${r200Rec} min total)`, durationMin: r200Rec, zoneKey: 'easy', paces, hrZones, unit, rpe: '2/10', recoveryMode: RECOVERY_MODES.jog_or_walk }),
    makeSegment({ phase: 'MAIN', text: `${rc1.reps} × 5 min @ Med Sub-T (T-Pace)`, durationMin: tWork, zoneKey: 'subTMed', paces, hrZones, unit, rpe: '7/10' })
  ];
  if (tRec > 0) {
    seg1.push(makeSegment({ phase: 'REC', text: `T-Recovery: 60s recovery between T-blocks (${tRec} min total)`, durationMin: tRec, zoneKey: 'easy', paces, hrZones, unit, rpe: '2.5/10', recoveryMode: RECOVERY_MODES.any }));
  }
  seg1.push(makeSegment({ phase: 'CD', text: `${cd1} min Easy Cool-Down`, durationMin: cd1, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }));
  const opt200T = finalizeWorkout({
    optionId: 'rt_200_t', stimulusTag,
    whyChoose: 'Default prescription: Daniels 200m R-pace mechanics + 5-min T-cruise.',
    type: 'subT',
    title: `Daniels R+T (${rc1.secondary}×200m R + ${rc1.reps}×5m T)`,
    subtitle: 'Neuromuscular R-speed + Cruise Threshold',
    badge: 'DANIELS · R+T',
    segments: seg1,
    repConfig: rc1,
    doseCheck: evaluateDoseSufficiency({ category: 'daniels_rt', metricValue: tWork, metricUnit: 'min T', volumeScale, weekdayMin }),
    strengthAddon: strengthRoutine,
    fuelingNote: 'Light carbs pre-run.',
    coachingTip: 'Daniels Rule: Take full 200m jog/walk recovery on R-reps so mechanics stay crisp before locking into T-pace.'
  }, paces);

  const defR400 = budget >= 24 ? 4 : 3;
  const defW400 = Math.max(2, Math.round(defR400 * 1.25));
  const defRec400 = defR400 * 2;
  const t2Per = clamp(Math.round((budget - defW400 - defRec400) / 2), 5, 11);
  const rc2 = resolveOptionReps(resolveRep, 'rt_400_t', {
    reps: 2, minReps: 1, maxReps: 4, unitLabel: `× ${t2Per}m T`,
    secondary: defR400, minSecondary: 2, maxSecondary: 8, secondaryLabel: '× 400m R'
  });
  const w400 = Math.max(2, Math.round(rc2.secondary * 1.25));
  const rec400 = rc2.secondary * 2;
  const w2T = rc2.reps * t2Per;
  const rec2T = rc2.reps > 1 ? rc2.reps - 1 : 0;
  const defTot2 = defW400 + defRec400 + t2Per * 2 + 1;
  const cd2 = rc2.isCustom
    ? Math.max(4, targetTotal - wuMin - defTot2)
    : Math.max(4, targetTotal - wuMin - w400 - rec400 - w2T - rec2T);
  const seg2 = [
    makeSegment({ phase: 'WU', text: `${wuMin} min Easy Warm-Up`, durationMin: wuMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }),
    makeSegment({ phase: 'STRIDES', text: `${rc2.secondary} × 400m @ R-Pace`, durationMin: w400, zoneKey: 'strides', paces, hrZones, unit, rpe: '8/10' }),
    makeSegment({ phase: 'REC', text: `R-Recovery: 400m walk or slow jog (${rec400} min total)`, durationMin: rec400, zoneKey: 'easy', paces, hrZones, unit, rpe: '2/10', recoveryMode: RECOVERY_MODES.jog_or_walk }),
    makeSegment({ phase: 'MAIN', text: `${rc2.reps} × ${t2Per} min @ Med Sub-T (T-Pace)`, durationMin: w2T, zoneKey: 'subTMed', paces, hrZones, unit, rpe: '7/10' })
  ];
  if (rec2T > 0) {
    seg2.push(makeSegment({ phase: 'REC', text: `T-Recovery: 60s recovery between T-blocks (${rec2T} min total)`, durationMin: rec2T, zoneKey: 'easy', paces, hrZones, unit, rpe: '2.5/10', recoveryMode: RECOVERY_MODES.any }));
  }
  seg2.push(makeSegment({ phase: 'CD', text: `${cd2} min Easy Cool-Down`, durationMin: cd2, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }));
  const opt400T = finalizeWorkout({
    optionId: 'rt_400_t', stimulusTag,
    whyChoose: '400m R-reps + longer T-blocks for stronger speed-endurance carryover.',
    type: 'subT',
    title: `Daniels R+T (${rc2.secondary}×400m R + ${rc2.reps}×${t2Per}m T)`,
    subtitle: '400m R-mechanics + sustained T-blocks',
    badge: 'DANIELS · 400+T',
    segments: seg2,
    repConfig: rc2,
    doseCheck: evaluateDoseSufficiency({ category: 'daniels_rt', metricValue: w2T, metricUnit: 'min T', volumeScale, weekdayMin }),
    strengthAddon: strengthRoutine,
    fuelingNote: 'Light carbs pre-run.',
    coachingTip: '400m R-reps require equal-distance recovery so HR drops before the second half.'
  }, paces);

  const contT = clamp(Math.round(budget * 0.56), 10, 22);
  const defR30s = budget >= 20 ? 8 : 5;
  const rc3 = resolveOptionReps(resolveRep, 'rt_road_30s', { reps: defR30s, minReps: 3, maxReps: 14, unitLabel: '× 30s R' });
  const w30s = Math.max(2, Math.round(rc3.reps * 0.5));
  const rec30s = Math.max(2, Math.round(rc3.reps * 0.9));
  const defTot3 = Math.max(2, Math.round(defR30s * 0.5)) + Math.max(2, Math.round(defR30s * 0.9)) + contT;
  const cd3 = rc3.isCustom
    ? Math.max(4, targetTotal - wuMin - defTot3)
    : Math.max(4, targetTotal - wuMin - w30s - rec30s - contT);
  const optRoadRT = finalizeWorkout({
    optionId: 'rt_road_30s', stimulusTag,
    whyChoose: 'GPS-free road R+T: 30s fast R-pickups + continuous T-tempo.',
    type: 'subT',
    title: `Road R+T (${rc3.reps}×30s R + ${contT}m T)`,
    subtitle: 'Trackless R-pickups + continuous T-tempo',
    badge: 'DANIELS · ROAD',
    segments: [
      makeSegment({ phase: 'WU', text: `${wuMin} min Easy Warm-Up`, durationMin: wuMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }),
      makeSegment({ phase: 'STRIDES', text: `${rc3.reps} × 30s @ R-Pace`, durationMin: w30s, zoneKey: 'strides', paces, hrZones, unit, rpe: '8/10' }),
      makeSegment({ phase: 'REC', text: `R-Recovery: 60s easy jog or walk (${rec30s} min total)`, durationMin: rec30s, zoneKey: 'easy', paces, hrZones, unit, rpe: '2/10', recoveryMode: RECOVERY_MODES.jog_or_walk }),
      makeSegment({ phase: 'MAIN', text: `${contT} min Continuous @ Med Sub-T (T-Pace)`, durationMin: contT, zoneKey: 'subTMed', paces, hrZones, unit, rpe: '7/10' }),
      makeSegment({ phase: 'CD', text: `${cd3} min Easy Cool-Down`, durationMin: cd3, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' })
    ],
    repConfig: rc3,
    doseCheck: evaluateDoseSufficiency({ category: 'daniels_rt', metricValue: contT, metricUnit: 'min T', volumeScale, weekdayMin }),
    strengthAddon: strengthRoutine,
    fuelingNote: 'Light carbs pre-run.',
    coachingTip: 'Run by effort and rhythm on any flat road.'
  }, paces);

  const sandwichT = clamp(Math.round((budget - 6) / 2), 5, 11);
  const rc4 = resolveOptionReps(resolveRep, 'rt_sandwich', { reps: 4, minReps: 2, maxReps: 10, unitLabel: '× 200m R' });
  const wS200 = Math.max(1, Math.round(rc4.reps * 0.5));
  const recS200 = Math.max(2, rc4.reps);
  const cd4 = rc4.isCustom
    ? Math.max(4, targetTotal - wuMin - sandwichT * 2 - 6)
    : Math.max(4, targetTotal - wuMin - sandwichT * 2 - wS200 - recS200);
  const optSandwich = finalizeWorkout({
    optionId: 'rt_sandwich', stimulusTag,
    whyChoose: 'T + R + T sandwich: teaches rapid cadence switching on tired legs.',
    type: 'subT',
    title: `Daniels T+R+T (${sandwichT}m T + ${rc4.reps}×200m + ${sandwichT}m T)`,
    subtitle: 'Threshold–Speed–Threshold sandwich',
    badge: 'DANIELS · T+R+T',
    segments: [
      makeSegment({ phase: 'WU', text: `${wuMin} min Easy Warm-Up`, durationMin: wuMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }),
      makeSegment({ phase: 'MAIN', text: `Block 1: ${sandwichT} min @ Med Sub-T`, durationMin: sandwichT, zoneKey: 'subTMed', paces, hrZones, unit, rpe: '7/10' }),
      makeSegment({ phase: 'STRIDES', text: `${rc4.reps} × 200m @ R-Pace`, durationMin: wS200, zoneKey: 'strides', paces, hrZones, unit, rpe: '8/10' }),
      makeSegment({ phase: 'REC', text: `200m walk/jog between 200s + 60s before Block 2 (${recS200} min)`, durationMin: recS200, zoneKey: 'easy', paces, hrZones, unit, rpe: '2/10', recoveryMode: RECOVERY_MODES.jog_or_walk }),
      makeSegment({ phase: 'MAIN', text: `Block 2: ${sandwichT} min @ Med Sub-T`, durationMin: sandwichT, zoneKey: 'subTMed', paces, hrZones, unit, rpe: '7/10' }),
      makeSegment({ phase: 'CD', text: `${cd4} min Easy Cool-Down`, durationMin: cd4, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' })
    ],
    repConfig: rc4,
    doseCheck: evaluateDoseSufficiency({ category: 'daniels_rt', metricValue: sandwichT * 2, metricUnit: 'min T', volumeScale, weekdayMin }),
    strengthAddon: strengthRoutine,
    fuelingNote: 'Light carbs pre-run.',
    coachingTip: 'Second T-block feels noticeably lighter after snapping fast 200s in the middle.'
  }, paces);

  return buildBundle([opt200T, opt400T, optRoadRT, optSandwich]);
}

export function buildOverUnderOptions({ totalMin, paces, hrZones, unit, strengthRoutine = null, volumeScale = 1.0, resolveRep = null }) {
  const weekdayMin = clamp(Number(totalMin) || 60, 35, 110);
  const stimulusTag = 'Continuous Lactate-Shuttle Over/Unders';
  const targetTotal = clamp(Math.round(weekdayMin * volumeScale), 32, 95);
  const wuMin = clamp(Math.round(targetTotal * 0.20), 6, 15);
  const cdTarget = clamp(Math.round(targetTotal * 0.16), 5, 12);
  const workBudget = Math.max(12, targetTotal - wuMin - cdTarget);

  const overKmSec = avgPaceSec(paces.subTMed);
  const underKmSec = avgPaceSec(paces.steady);
  const defCycles = clamp(Math.round(workBudget / ((overKmSec + underKmSec) / 60)), 2, 5);
  const rc1k = resolveOptionReps(resolveRep, 'ou_canova_km', { reps: defCycles, minReps: 1, maxReps: 6, unitLabel: 'cycles (2km)' });
  const overMin = Math.max(3, Math.round((rc1k.reps * overKmSec) / 60));
  const underMin = Math.max(3, Math.round((rc1k.reps * underKmSec) / 60));
  const defTot1k = Math.round((defCycles * (overKmSec + underKmSec)) / 60);
  const cd1 = rc1k.isCustom
    ? Math.max(4, targetTotal - wuMin - defTot1k)
    : Math.max(4, targetTotal - wuMin - overMin - underMin);
  const opt1k = finalizeWorkout({
    optionId: 'ou_canova_km', stimulusTag,
    whyChoose: 'Default prescription: Canova continuous 1 km/1 km lactate shuttle.',
    type: 'overUnder',
    title: `Canova Over/Unders (${rc1k.reps * 2} km eq.)`,
    subtitle: `${rc1k.reps} × [1 km Sub-T / 1 km Steady Float] continuous`,
    badge: 'OVER / UNDER',
    segments: [
      makeSegment({ phase: 'WU', text: `${wuMin} min Easy Warm-Up + 2 strides`, durationMin: wuMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }),
      makeSegment({ phase: 'MAIN', text: `${rc1k.reps} × [1 km @ Med Sub-T] (Over segments)`, durationMin: overMin, zoneKey: 'subTMed', paces, hrZones, unit, rpe: '7/10' }),
      makeSegment({ phase: 'REC', text: `${rc1k.reps} × [1 km @ Steady Float] (Under — clear lactate at fast aerobic pace)`, durationMin: underMin, zoneKey: 'steady', paces, hrZones, unit, rpe: '5.5/10', recoveryMode: RECOVERY_MODES.must_float }),
      makeSegment({ phase: 'CD', text: `${cd1} min Easy Cool-Down`, durationMin: cd1, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' })
    ],
    repConfig: rc1k,
    doseCheck: evaluateDoseSufficiency({ category: 'over_under', metricValue: overMin + underMin, metricUnit: 'min shuttle', volumeScale, weekdayMin }),
    strengthAddon: strengthRoutine,
    fuelingNote: 'Light carbs 60–90 min prior.',
    coachingTip: 'MUST FLOAT: Do not slow to an easy jog on Under segments—clearing lactate at Steady pace trains MCT1/MCT4 shuttles.'
  }, paces);

  const defTimeCycles = clamp(Math.round(workBudget / 8), 2, 5);
  const rc4m = resolveOptionReps(resolveRep, 'ou_time_4m', { reps: defTimeCycles, minReps: 1, maxReps: 6, unitLabel: '× 4m/4m' });
  const cd2 = rc4m.isCustom
    ? Math.max(4, targetTotal - wuMin - defTimeCycles * 8)
    : Math.max(4, targetTotal - wuMin - rc4m.reps * 8);
  const optTime4m = finalizeWorkout({
    optionId: 'ou_time_4m', stimulusTag,
    whyChoose: 'GPS-free time-based Over/Under shuttle (4m on / 4m steady float).',
    type: 'overUnder',
    title: `Time Over/Unders (${rc4m.reps} × 4m/4m)`,
    subtitle: `${rc4m.reps * 8} min continuous aerobic-threshold shuttle`,
    badge: 'OVER/UNDER · TIME',
    segments: [
      makeSegment({ phase: 'WU', text: `${wuMin} min Easy Warm-Up`, durationMin: wuMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }),
      makeSegment({ phase: 'MAIN', text: `${rc4m.reps} × 4 min @ Med Sub-T (Over)`, durationMin: rc4m.reps * 4, zoneKey: 'subTMed', paces, hrZones, unit, rpe: '7/10' }),
      makeSegment({ phase: 'REC', text: `${rc4m.reps} × 4 min @ Steady Float (Under)`, durationMin: rc4m.reps * 4, zoneKey: 'steady', paces, hrZones, unit, rpe: '5.5/10', recoveryMode: RECOVERY_MODES.must_float }),
      makeSegment({ phase: 'CD', text: `${cd2} min Easy Cool-Down`, durationMin: cd2, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' })
    ],
    repConfig: rc4m,
    doseCheck: evaluateDoseSufficiency({ category: 'over_under', metricValue: rc4m.reps * 8, metricUnit: 'min shuttle', volumeScale, weekdayMin }),
    strengthAddon: strengthRoutine,
    fuelingNote: 'Light carbs pre-run.',
    coachingTip: 'Seamless effort switching without watching distance splits.'
  }, paces);

  const defShortCycles = clamp(Math.round(workBudget / 5), 3, 7);
  const rc32 = resolveOptionReps(resolveRep, 'ou_3m_2m', { reps: defShortCycles, minReps: 2, maxReps: 9, unitLabel: '× 3m/2m' });
  const cd3 = rc32.isCustom
    ? Math.max(4, targetTotal - wuMin - defShortCycles * 5)
    : Math.max(4, targetTotal - wuMin - rc32.reps * 5);
  const opt3_2 = finalizeWorkout({
    optionId: 'ou_3m_2m', stimulusTag,
    whyChoose: 'Asymmetric 3m Over / 2m Steady Float keeps higher lactate turnover.',
    type: 'overUnder',
    title: `Asymmetric Over/Unders (${rc32.reps} × 3m/2m)`,
    subtitle: `${rc32.reps * 5} min brisk lactate-clearance shuttle`,
    badge: 'OVER/UNDER · 3/2',
    segments: [
      makeSegment({ phase: 'WU', text: `${wuMin} min Easy Warm-Up`, durationMin: wuMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }),
      makeSegment({ phase: 'MAIN', text: `${rc32.reps} × 3 min @ Med Sub-T (Over)`, durationMin: rc32.reps * 3, zoneKey: 'subTMed', paces, hrZones, unit, rpe: '7/10' }),
      makeSegment({ phase: 'REC', text: `${rc32.reps} × 2 min @ Steady Float (Under)`, durationMin: rc32.reps * 2, zoneKey: 'steady', paces, hrZones, unit, rpe: '5.5/10', recoveryMode: RECOVERY_MODES.must_float }),
      makeSegment({ phase: 'CD', text: `${cd3} min Easy Cool-Down`, durationMin: cd3, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' })
    ],
    repConfig: rc32,
    doseCheck: evaluateDoseSufficiency({ category: 'over_under', metricValue: rc32.reps * 5, metricUnit: 'min shuttle', volumeScale, weekdayMin }),
    strengthAddon: strengthRoutine,
    fuelingNote: 'Light carbs pre-run.',
    coachingTip: 'Shorter 2-min steady floats challenge rapid lactate clearance.'
  }, paces);

  const defMonaSets = workBudget >= 22 ? 2 : 1;
  const rcMona = resolveOptionReps(resolveRep, 'ou_mona_fartlek', { reps: defMonaSets, minReps: 1, maxReps: 3, unitLabel: 'Mona cycles' });
  const monaOn = rcMona.reps * 5;
  const monaFloat = rcMona.reps * 5;
  const cd4 = rcMona.isCustom
    ? Math.max(4, targetTotal - wuMin - defMonaSets * 10)
    : Math.max(4, targetTotal - wuMin - monaOn - monaFloat);
  const optMona = finalizeWorkout({
    optionId: 'ou_mona_fartlek', stimulusTag,
    whyChoose: 'Steve Moneghetti classic surge-and-float fartlek with identical lactate-shuttle mechanics.',
    type: 'overUnder',
    title: `Mona Fartlek (${rcMona.reps * 10} min Surges)`,
    subtitle: `${rcMona.reps} × [1×90s, 2×60s, 2×30s, 2×15s] w/ equal steady float`,
    badge: 'MONA FARTLEK',
    segments: [
      makeSegment({ phase: 'WU', text: `${wuMin} min Easy Warm-Up + 2 strides`, durationMin: wuMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }),
      makeSegment({ phase: 'MAIN', text: `${monaOn} min Surge Bouts (${rcMona.reps}×90s, ${rcMona.reps * 2}×60s, ${rcMona.reps * 2}×30s, ${rcMona.reps * 2}×15s) @ Sub-T → CV`, durationMin: monaOn, zoneKey: 'subTShort', paces, hrZones, unit, rpe: '7.5/10' }),
      makeSegment({ phase: 'REC', text: `${monaFloat} min Equal-Time Steady Floats between surges`, durationMin: monaFloat, zoneKey: 'steady', paces, hrZones, unit, rpe: '5.5/10', recoveryMode: RECOVERY_MODES.must_float }),
      makeSegment({ phase: 'CD', text: `${cd4} min Easy Cool-Down`, durationMin: cd4, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' })
    ],
    repConfig: rcMona,
    doseCheck: evaluateDoseSufficiency({ category: 'over_under', metricValue: monaOn + monaFloat, metricUnit: 'min shuttle', volumeScale, weekdayMin }),
    strengthAddon: strengthRoutine,
    fuelingNote: 'Hydrate beforehand.',
    coachingTip: 'MUST FLOAT: Keep float segments brisk at Steady pace so average effort tracks HM/Sub-T.'
  }, paces);

  return buildBundle([opt1k, optTime4m, opt3_2, optMona]);
}

export function buildMpTempoOptions({ totalMin, paces, hrZones, unit, strengthRoutine = null, volumeScale = 1.0, resolveRep = null }) {
  const weekdayMin = clamp(Number(totalMin) || 60, 35, 110);
  const stimulusTag = 'Marathon-Pace Specific Tempo';
  const targetTotal = clamp(Math.round(weekdayMin * volumeScale), 32, 95);
  const wuMin = clamp(Math.round(targetTotal * 0.20), 6, 15);
  const cdTarget = clamp(Math.round(targetTotal * 0.16), 5, 11);
  const mpBudget = clamp(targetTotal - wuMin - cdTarget, 14, 42);

  const cd1 = Math.max(4, targetTotal - wuMin - mpBudget);
  const optContMp = finalizeWorkout({
    optionId: 'mp_continuous', stimulusTag,
    whyChoose: 'Default prescription: Hansons SOS continuous Marathon-Pace Tempo.',
    type: 'durability',
    title: `Hansons MP Tempo (${mpBudget} min)`,
    subtitle: 'Exact Marathon-Pace economy under cumulative load',
    badge: 'SOS · MP TEMPO',
    segments: [
      makeSegment({ phase: 'WU', text: `${wuMin} min Easy Warm-Up`, durationMin: wuMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }),
      makeSegment({ phase: 'MAIN', text: `${mpBudget} min Continuous @ Marathon Pace`, durationMin: mpBudget, zoneKey: 'mp', paces, hrZones, unit, rpe: '6–6.5/10' }),
      makeSegment({ phase: 'CD', text: `${cd1} min Easy Cool-Down`, durationMin: cd1, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' })
    ],
    repConfig: null,
    doseCheck: evaluateDoseSufficiency({ category: 'mp_tempo', metricValue: mpBudget, metricUnit: 'min MP', volumeScale, weekdayMin }),
    strengthAddon: strengthRoutine,
    fuelingNote: 'Practice race-day gel/sip if tempo >= 30 min.',
    coachingTip: 'Hansons SOS: Lock into exact race-day cadence and posture—never treat MP Tempo as a threshold race.'
  }, paces);

  const halfMp = Math.max(7, Math.round((mpBudget - 2) / 2));
  const rc2x = resolveOptionReps(resolveRep, 'mp_2_blocks', { reps: 2, minReps: 1, maxReps: 4, unitLabel: `× ${halfMp}m MP` });
  const w2x = rc2x.reps * halfMp;
  const r2x = rc2x.reps > 1 ? (rc2x.reps - 1) * 2 : 0;
  const cd2 = rc2x.isCustom
    ? Math.max(4, targetTotal - wuMin - halfMp * 2 - 2)
    : Math.max(4, targetTotal - wuMin - w2x - r2x);
  const seg2x = [
    makeSegment({ phase: 'WU', text: `${wuMin} min Easy Warm-Up`, durationMin: wuMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }),
    makeSegment({ phase: 'MAIN', text: `${rc2x.reps} × ${halfMp} min @ Marathon Pace`, durationMin: w2x, zoneKey: 'mp', paces, hrZones, unit, rpe: '6/10' })
  ];
  if (r2x > 0) {
    seg2x.push(makeSegment({ phase: 'REC', text: `2 min Steady Aerobic Float between blocks (${r2x} min total)`, durationMin: r2x, zoneKey: 'steady', paces, hrZones, unit, rpe: '5/10', recoveryMode: RECOVERY_MODES.must_float }));
  }
  seg2x.push(makeSegment({ phase: 'CD', text: `${cd2} min Easy Cool-Down`, durationMin: cd2, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }));
  const opt2xMp = finalizeWorkout({
    optionId: 'mp_2_blocks', stimulusTag,
    whyChoose: 'Splits MP into blocks with a 2-min steady float for hot or windy days.',
    type: 'durability',
    title: `MP Cruise Blocks (${rc2x.reps} × ${halfMp} min)`,
    subtitle: 'Marathon-pace blocks w/ 2m steady float',
    badge: 'SOS · 2×MP',
    segments: seg2x,
    repConfig: rc2x,
    doseCheck: evaluateDoseSufficiency({ category: 'mp_tempo', metricValue: w2x, metricUnit: 'min MP', volumeScale, weekdayMin }),
    strengthAddon: strengthRoutine,
    fuelingNote: 'Hydrate well.',
    coachingTip: 'Short 2-min float resets posture without dropping aerobic momentum.'
  }, paces);

  const thirdMp = Math.max(5, Math.round((mpBudget - 3) / 3));
  const rc3x = resolveOptionReps(resolveRep, 'mp_3_blocks', { reps: 3, minReps: 2, maxReps: 5, unitLabel: `× ${thirdMp}m MP` });
  const w3x = rc3x.reps * thirdMp;
  const r3x = rc3x.reps > 1 ? Math.round((rc3x.reps - 1) * 1.5) : 0;
  const cd3 = rc3x.isCustom
    ? Math.max(4, targetTotal - wuMin - thirdMp * 3 - 3)
    : Math.max(4, targetTotal - wuMin - w3x - r3x);
  const opt3xMp = finalizeWorkout({
    optionId: 'mp_3_blocks', stimulusTag,
    whyChoose: 'MP segments w/ 90s easy jog when cumulative leg fatigue is high.',
    type: 'durability',
    title: `MP Rhythm Blocks (${rc3x.reps} × ${thirdMp} min)`,
    subtitle: 'Controlled MP segments w/ 90s jog',
    badge: 'SOS · 3×MP',
    segments: [
      makeSegment({ phase: 'WU', text: `${wuMin} min Easy Warm-Up`, durationMin: wuMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }),
      makeSegment({ phase: 'MAIN', text: `${rc3x.reps} × ${thirdMp} min @ Marathon Pace`, durationMin: w3x, zoneKey: 'mp', paces, hrZones, unit, rpe: '6/10' }),
      makeSegment({ phase: 'REC', text: `90s easy jog or walk recoveries between blocks (${r3x} min total)`, durationMin: r3x, zoneKey: 'easy', paces, hrZones, unit, rpe: '2.5/10', recoveryMode: RECOVERY_MODES.jog_or_walk }),
      makeSegment({ phase: 'CD', text: `${cd3} min Easy Cool-Down`, durationMin: cd3, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' })
    ],
    repConfig: rc3x,
    doseCheck: evaluateDoseSufficiency({ category: 'mp_tempo', metricValue: w3x, metricUnit: 'min MP', volumeScale, weekdayMin }),
    strengthAddon: strengthRoutine,
    fuelingNote: 'Practice race fueling on the move.',
    coachingTip: 'Preserves exact MP cadence even when legs feel heavy from midweek volume.'
  }, paces);

  const sPart = Math.max(5, Math.round(mpBudget * 0.35));
  const mPart = Math.max(8, mpBudget - sPart);
  const cd4 = Math.max(4, targetTotal - wuMin - sPart - mPart);
  const optProgMp = finalizeWorkout({
    optionId: 'mp_progressive', stimulusTag,
    whyChoose: 'Eases into MP via Steady opening third—ideal for cold mornings.',
    type: 'durability',
    title: `Steady → MP Tempo (${sPart}m + ${mPart}m)`,
    subtitle: 'Progressive entry into Marathon Pace',
    badge: 'SOS · PROG MP',
    segments: [
      makeSegment({ phase: 'WU', text: `${wuMin} min Easy Warm-Up`, durationMin: wuMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }),
      makeSegment({ phase: 'MAIN', text: `${sPart} min @ Steady Aerobic (MP+12s)`, durationMin: sPart, zoneKey: 'steady', paces, hrZones, unit, rpe: '5/10' }),
      makeSegment({ phase: 'MAIN', text: `${mPart} min @ Exact Marathon Pace`, durationMin: mPart, zoneKey: 'mp', paces, hrZones, unit, rpe: '6.5/10' }),
      makeSegment({ phase: 'CD', text: `${cd4} min Easy Cool-Down`, durationMin: cd4, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' })
    ],
    repConfig: null,
    doseCheck: evaluateDoseSufficiency({ category: 'mp_tempo', metricValue: sPart + mPart, metricUnit: 'min MP/Steady', volumeScale, weekdayMin }),
    strengthAddon: strengthRoutine,
    fuelingNote: 'Hydrate well.',
    coachingTip: 'Allows stiff legs to loosen smoothly before locking onto Marathon Pace.'
  }, paces);

  return buildBundle([optContMp, opt2xMp, opt3xMp, optProgMp]);
}

// --- 6. KLAAS LOK EASY INTERVAL METHOD (EIM) OPTIONS (Stimulus-Matched per Rep Tier) ---

export function buildEimOptions({ variant, totalMin, paces, hrZones, unit, strengthRoutine = null, volumeScale = 1.0, resolveRep = null, weekdayMin = null }) {
  const refSlotMin = clamp(Number(weekdayMin ?? totalMin) || 60, 35, 110);
  const targetTotal = clamp(Math.round(totalMin * volumeScale), 30, 85);
  const wuMin = clamp(Math.round(targetTotal * 0.20), 6, 14);
  const cdTarget = clamp(Math.round(targetTotal * 0.16), 4, 10);
  const budget = Math.max(12, targetTotal - wuMin - cdTarget);

  if (variant === '200') {
    const stimulusTag = 'EIM Fast Reactivity (200m Souplesse)';
    const defReps200 = clamp(Math.round(budget / 2.2), 6, 15);
    const rc200 = resolveOptionReps(resolveRep, 'eim_200_classic', { reps: defReps200, minReps: 4, maxReps: 22, unitLabel: '× 200m' });
    const w200 = Math.max(3, Math.round(rc200.reps * 0.7));
    const r200 = Math.max(3, Math.round(rc200.reps * 1.1));
    const defTot200 = Math.max(3, Math.round(defReps200 * 0.7)) + Math.max(3, Math.round(defReps200 * 1.1));
    const cd1 = rc200.isCustom ? Math.max(4, targetTotal - wuMin - defTot200) : Math.max(4, targetTotal - wuMin - w200 - r200);
    const opt200 = finalizeWorkout({
      optionId: 'eim_200_classic', stimulusTag,
      whyChoose: 'Default EIM prescription: crisp 200m souplesse reactivity.',
      type: 'easy',
      title: `EIM Speed Touch (${rc200.reps} × 200m)`,
      subtitle: '1500m–3K relaxed rhythm w/ 200m walk/jog',
      badge: 'EIM · 200s',
      segments: [
        makeSegment({ phase: 'WU', text: `${wuMin} min Easy Warm-Up`, durationMin: wuMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }),
        makeSegment({ phase: 'STRIDES', text: `${rc200.reps} × 200m @ 1500m–3K relaxed reactivity`, durationMin: w200, zoneKey: 'strides', paces, hrZones, unit, rpe: '6.5/10 (smooth)' }),
        makeSegment({ phase: 'REC', text: `200m generous walk or easy jog recoveries (${r200} min total)`, durationMin: r200, zoneKey: 'easy', paces, hrZones, unit, rpe: '2/10', recoveryMode: RECOVERY_MODES.jog_or_walk }),
        makeSegment({ phase: 'CD', text: `${cd1} min Easy Cool-Down`, durationMin: cd1, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' })
      ],
      repConfig: rc200,
      doseCheck: evaluateDoseSufficiency({ category: 'eim_200', metricValue: rc200.reps, metricUnit: 'reps', volumeScale, weekdayMin: refSlotMin }),
      strengthAddon: strengthRoutine,
      fuelingNote: 'Standard hydration.',
      coachingTip: 'Think elastic rebound off the ground—this should refresh your legs, never fatigue them.'
    }, paces);

    const defReps150 = clamp(Math.round(budget / 2.0), 6, 16);
    const rc150 = resolveOptionReps(resolveRep, 'eim_150', { reps: defReps150, minReps: 4, maxReps: 22, unitLabel: '× 150m' });
    const w150 = Math.max(3, Math.round(rc150.reps * 0.55));
    const r150 = Math.max(3, Math.round(rc150.reps * 1.0));
    const defTot150 = Math.max(3, Math.round(defReps150 * 0.55)) + Math.max(3, Math.round(defReps150 * 1.0));
    const cd2 = rc150.isCustom ? Math.max(4, targetTotal - wuMin - defTot150) : Math.max(4, targetTotal - wuMin - w150 - r150);
    const opt150 = finalizeWorkout({
      optionId: 'eim_150', stimulusTag,
      whyChoose: 'Slightly shorter 150m reps for effortless ankle spring.',
      type: 'easy',
      title: `EIM Elastic 150s (${rc150.reps} × 150m)`,
      subtitle: 'Short relaxed reactivity strides',
      badge: 'EIM · 150s',
      segments: [
        makeSegment({ phase: 'WU', text: `${wuMin} min Easy Warm-Up`, durationMin: wuMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }),
        makeSegment({ phase: 'STRIDES', text: `${rc150.reps} × 150m @ 1500m–3K relaxed rhythm`, durationMin: w150, zoneKey: 'strides', paces, hrZones, unit, rpe: '6.5/10' }),
        makeSegment({ phase: 'REC', text: `150–200m walk or slow jog recoveries (${r150} min total)`, durationMin: r150, zoneKey: 'easy', paces, hrZones, unit, rpe: '2/10', recoveryMode: RECOVERY_MODES.jog_or_walk }),
        makeSegment({ phase: 'CD', text: `${cd2} min Easy Cool-Down`, durationMin: cd2, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' })
      ],
      repConfig: rc150,
      doseCheck: evaluateDoseSufficiency({ category: 'eim_200', metricValue: rc150.reps, metricUnit: 'reps', volumeScale, weekdayMin: refSlotMin }),
      strengthAddon: strengthRoutine,
      fuelingNote: 'Standard hydration.',
      coachingTip: 'Stay bouncy and tall on every rep.'
    }, paces);

    const defReps40s = clamp(Math.round(budget / 2.2), 6, 15);
    const rc40s = resolveOptionReps(resolveRep, 'eim_40s_road', { reps: defReps40s, minReps: 4, maxReps: 22, unitLabel: '× 40s' });
    const w40s = Math.max(3, Math.round(rc40s.reps * 0.67));
    const r40s = Math.max(3, Math.round(rc40s.reps * 1.1));
    const defTot40s = Math.max(3, Math.round(defReps40s * 0.67)) + Math.max(3, Math.round(defReps40s * 1.1));
    const cd3 = rc40s.isCustom ? Math.max(4, targetTotal - wuMin - defTot40s) : Math.max(4, targetTotal - wuMin - w40s - r40s);
    const optTime40s = finalizeWorkout({
      optionId: 'eim_40s_road', stimulusTag,
      whyChoose: 'GPS-free road/park equivalent: 40s smooth reactivity / 70s walk-jog.',
      type: 'easy',
      title: `EIM Road Touch (${rc40s.reps} × 40s)`,
      subtitle: 'Trackless 40s reactivity fartlek',
      badge: 'EIM · 40s',
      segments: [
        makeSegment({ phase: 'WU', text: `${wuMin} min Easy Warm-Up`, durationMin: wuMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }),
        makeSegment({ phase: 'STRIDES', text: `${rc40s.reps} × 40s @ 1500m–3K relaxed reactivity`, durationMin: w40s, zoneKey: 'strides', paces, hrZones, unit, rpe: '6.5/10' }),
        makeSegment({ phase: 'REC', text: `70s walk or slow jog recoveries (${r40s} min total)`, durationMin: r40s, zoneKey: 'easy', paces, hrZones, unit, rpe: '2/10', recoveryMode: RECOVERY_MODES.jog_or_walk }),
        makeSegment({ phase: 'CD', text: `${cd3} min Easy Cool-Down`, durationMin: cd3, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' })
      ],
      repConfig: rc40s,
      doseCheck: evaluateDoseSufficiency({ category: 'eim_200', metricValue: rc40s.reps, metricUnit: 'reps', volumeScale, weekdayMin: refSlotMin }),
      strengthAddon: strengthRoutine,
      fuelingNote: 'Standard hydration.',
      coachingTip: 'Zero track needed—run smoothly on any flat path.'
    }, paces);

    const defRepsDiag = clamp(Math.round(budget / 2.1), 6, 15);
    const rcDiag = resolveOptionReps(resolveRep, 'eim_200_grass', { reps: defRepsDiag, minReps: 4, maxReps: 22, unitLabel: '× 120m' });
    const wDiag = Math.max(3, Math.round(rcDiag.reps * 0.5));
    const rDiag = Math.max(3, Math.round(rcDiag.reps * 1.1));
    const defTotDiag = Math.max(3, Math.round(defRepsDiag * 0.5)) + Math.max(3, Math.round(defRepsDiag * 1.1));
    const cd4 = rcDiag.isCustom ? Math.max(4, targetTotal - wuMin - defTotDiag) : Math.max(4, targetTotal - wuMin - wDiag - rDiag);
    const optGrassDiag = finalizeWorkout({
      optionId: 'eim_200_grass', stimulusTag,
      whyChoose: 'Soft-surface grass diagonals to spare legs from track/asphalt.',
      type: 'easy',
      title: `EIM Grass Diagonals (${rcDiag.reps} × 120m)`,
      subtitle: 'Soft-surface souplesse reactivity',
      badge: 'EIM · GRASS',
      segments: [
        makeSegment({ phase: 'WU', text: `${wuMin} min Easy Warm-Up`, durationMin: wuMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }),
        makeSegment({ phase: 'STRIDES', text: `${rcDiag.reps} × 120m Smooth Grass Diagonals`, durationMin: wDiag, zoneKey: 'strides', paces, hrZones, unit, rpe: '6.5/10' }),
        makeSegment({ phase: 'REC', text: `Walk/jog along field ends (${rDiag} min total)`, durationMin: rDiag, zoneKey: 'easy', paces, hrZones, unit, rpe: '2/10', recoveryMode: RECOVERY_MODES.jog_or_walk }),
        makeSegment({ phase: 'CD', text: `${cd4} min Easy Cool-Down`, durationMin: cd4, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' })
      ],
      repConfig: rcDiag,
      doseCheck: evaluateDoseSufficiency({ category: 'eim_200', metricValue: rcDiag.reps, metricUnit: 'reps', volumeScale, weekdayMin: refSlotMin }),
      strengthAddon: strengthRoutine,
      fuelingNote: 'Standard hydration.',
      coachingTip: 'Grass absorbs impact while building natural foot stiffness.'
    }, paces);

    return buildBundle([opt200, opt150, optTime40s, optGrassDiag]);
  }

  if (variant === '1000') {
    const stimulusTag = 'EIM Aerobic Threshold (1000m Souplesse)';
    const defReps1k = clamp(Math.round(budget / 6.2), 2, 7);
    const rc1k = resolveOptionReps(resolveRep, 'eim_1000_classic', { reps: defReps1k, minReps: 2, maxReps: 10, unitLabel: `× ${unitDistLabel(1, unit)}` });
    const w1k = Math.max(5, Math.round(rc1k.reps * (avgPaceSec(paces.subTShort) / 60)));
    const r1k = Math.max(2, rc1k.reps * 2);
    const defTot1k = Math.max(5, Math.round(defReps1k * (avgPaceSec(paces.subTShort) / 60))) + Math.max(2, defReps1k * 2);
    const cd1 = rc1k.isCustom ? Math.max(4, targetTotal - wuMin - defTot1k) : Math.max(4, targetTotal - wuMin - w1k - r1k);
    const opt1000 = finalizeWorkout({
      optionId: 'eim_1000_classic', stimulusTag,
      whyChoose: 'Default EIM prescription: relaxed 1 km aerobic intervals w/ generous rest.',
      type: 'subT',
      title: `EIM Aerobic (${rc1k.reps} × ${unitDistLabel(1, unit)})`,
      subtitle: '10K–HM effort w/ 400m walk/jog recovery',
      badge: 'EIM · 1000s',
      segments: [
        makeSegment({ phase: 'WU', text: `${wuMin} min Easy Warm-Up`, durationMin: wuMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }),
        makeSegment({ phase: 'MAIN', text: `${rc1k.reps} × ${unitDistLabel(1, unit)} @ Short Sub-T (relaxed rhythm)`, durationMin: w1k, zoneKey: 'subTShort', paces, hrZones, unit, rpe: '6/10' }),
        makeSegment({ phase: 'REC', text: `400m generous walk or easy jog recoveries (${r1k} min total)`, durationMin: r1k, zoneKey: 'easy', paces, hrZones, unit, rpe: '2/10', recoveryMode: RECOVERY_MODES.jog_or_walk }),
        makeSegment({ phase: 'CD', text: `${cd1} min Easy Cool-Down`, durationMin: cd1, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' })
      ],
      repConfig: rc1k,
      doseCheck: evaluateDoseSufficiency({ category: 'eim_1000', metricValue: rc1k.reps, metricUnit: 'reps', volumeScale, weekdayMin: refSlotMin }),
      strengthAddon: strengthRoutine,
      fuelingNote: 'Standard hydration.',
      coachingTip: 'Generous recoveries keep blood lactate low while accumulating high-economy aerobic volume.'
    }, paces);

    const defReps800 = clamp(Math.round(budget / 5.4), 3, 7);
    const rc800 = resolveOptionReps(resolveRep, 'eim_1000_800s', { reps: defReps800, minReps: 2, maxReps: 10, unitLabel: '× 800m' });
    const w800 = Math.max(5, Math.round(rc800.reps * (avgPaceSec(paces.subTShort) * 0.8 / 60)));
    const r800 = Math.max(2, Math.round(rc800.reps * 1.75));
    const defTot800 = Math.max(5, Math.round(defReps800 * (avgPaceSec(paces.subTShort) * 0.8 / 60))) + Math.max(2, Math.round(defReps800 * 1.75));
    const cd2 = rc800.isCustom ? Math.max(4, targetTotal - wuMin - defTot800) : Math.max(4, targetTotal - wuMin - w800 - r800);
    const opt800 = finalizeWorkout({
      optionId: 'eim_1000_800s', stimulusTag,
      whyChoose: '800m aerobic intervals for crisp control on shorter tracks or loops.',
      type: 'subT',
      title: `EIM Aerobic (${rc800.reps} × 800m)`,
      subtitle: '10K–HM effort w/ 300–400m walk/jog',
      badge: 'EIM · 800s',
      segments: [
        makeSegment({ phase: 'WU', text: `${wuMin} min Easy Warm-Up`, durationMin: wuMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }),
        makeSegment({ phase: 'MAIN', text: `${rc800.reps} × 800m (0.5 mi) @ Short Sub-T`, durationMin: w800, zoneKey: 'subTShort', paces, hrZones, unit, rpe: '6/10' }),
        makeSegment({ phase: 'REC', text: `300–400m walk or easy jog recoveries (${r800} min total)`, durationMin: r800, zoneKey: 'easy', paces, hrZones, unit, rpe: '2/10', recoveryMode: RECOVERY_MODES.jog_or_walk }),
        makeSegment({ phase: 'CD', text: `${cd2} min Easy Cool-Down`, durationMin: cd2, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' })
      ],
      repConfig: rc800,
      doseCheck: evaluateDoseSufficiency({ category: 'eim_1000', metricValue: rc800.reps, metricUnit: 'reps', volumeScale, weekdayMin: refSlotMin }),
      strengthAddon: strengthRoutine,
      fuelingNote: 'Standard hydration.',
      coachingTip: 'Stay completely relaxed through the shoulders and jaw.'
    }, paces);

    const defReps3m = clamp(Math.round(budget / 5.6), 3, 7);
    const rc3m = resolveOptionReps(resolveRep, 'eim_1000_3m', { reps: defReps3m, minReps: 2, maxReps: 10, unitLabel: '× 3m/2m' });
    const w3m = rc3m.reps * 3;
    const r3m = rc3m.reps * 2;
    const cd3 = rc3m.isCustom ? Math.max(4, targetTotal - wuMin - defReps3m * 5) : Math.max(4, targetTotal - wuMin - w3m - r3m);
    const optTime3m = finalizeWorkout({
      optionId: 'eim_1000_3m', stimulusTag,
      whyChoose: 'GPS-free road/park EIM fartlek (3m relaxed aerobic / 2m walk-jog).',
      type: 'subT',
      title: `EIM Road Fartlek (${rc3m.reps} × 3m/2m)`,
      subtitle: 'Time-based EIM aerobic intervals',
      badge: 'EIM · 3M/2M',
      segments: [
        makeSegment({ phase: 'WU', text: `${wuMin} min Easy Warm-Up`, durationMin: wuMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }),
        makeSegment({ phase: 'MAIN', text: `${rc3m.reps} × 3 min @ Short Sub-T`, durationMin: w3m, zoneKey: 'subTShort', paces, hrZones, unit, rpe: '6/10' }),
        makeSegment({ phase: 'REC', text: `2 min slow walk or easy jog recoveries (${r3m} min total)`, durationMin: r3m, zoneKey: 'easy', paces, hrZones, unit, rpe: '2/10', recoveryMode: RECOVERY_MODES.jog_or_walk }),
        makeSegment({ phase: 'CD', text: `${cd3} min Easy Cool-Down`, durationMin: cd3, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' })
      ],
      repConfig: rc3m,
      doseCheck: evaluateDoseSufficiency({ category: 'eim_1000', metricValue: rc3m.reps, metricUnit: 'reps', volumeScale, weekdayMin: refSlotMin }),
      strengthAddon: strengthRoutine,
      fuelingNote: 'Standard hydration.',
      coachingTip: 'Zero track needed—run smoothly on any flat path.'
    }, paces);

    const defReps1200 = clamp(Math.round(budget / 7.2), 2, 6);
    const rc1200 = resolveOptionReps(resolveRep, 'eim_1000_1200s', { reps: defReps1200, minReps: 2, maxReps: 8, unitLabel: '× 1200m' });
    const w1200 = Math.max(5, Math.round(rc1200.reps * (avgPaceSec(paces.subTShort) * 1.2 / 60)));
    const r1200 = Math.max(2, rc1200.reps * 2);
    const defTot1200 = Math.max(5, Math.round(defReps1200 * (avgPaceSec(paces.subTShort) * 1.2 / 60))) + Math.max(2, defReps1200 * 2);
    const cd4 = rc1200.isCustom ? Math.max(4, targetTotal - wuMin - defTot1200) : Math.max(4, targetTotal - wuMin - w1200 - r1200);
    const opt1200 = finalizeWorkout({
      optionId: 'eim_1000_1200s', stimulusTag,
      whyChoose: 'Slightly longer 1200m reps when building toward Half Marathon stamina.',
      type: 'subT',
      title: `EIM Aerobic (${rc1200.reps} × 1200m)`,
      subtitle: '1200m relaxed aerobic cruise w/ 400m rest',
      badge: 'EIM · 1200s',
      segments: [
        makeSegment({ phase: 'WU', text: `${wuMin} min Easy Warm-Up`, durationMin: wuMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }),
        makeSegment({ phase: 'MAIN', text: `${rc1200.reps} × 1200m (0.75 mi) @ Short Sub-T`, durationMin: w1200, zoneKey: 'subTShort', paces, hrZones, unit, rpe: '6/10' }),
        makeSegment({ phase: 'REC', text: `400m walk or easy jog recoveries (${r1200} min total)`, durationMin: r1200, zoneKey: 'easy', paces, hrZones, unit, rpe: '2/10', recoveryMode: RECOVERY_MODES.jog_or_walk }),
        makeSegment({ phase: 'CD', text: `${cd4} min Easy Cool-Down`, durationMin: cd4, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' })
      ],
      repConfig: rc1200,
      doseCheck: evaluateDoseSufficiency({ category: 'eim_1000', metricValue: rc1200.reps, metricUnit: 'reps', volumeScale, weekdayMin: refSlotMin }),
      strengthAddon: strengthRoutine,
      fuelingNote: 'Standard hydration.',
      coachingTip: 'Keep the final 200m of every 1200m just as smooth as the first 200m.'
    }, paces);

    return buildBundle([opt1000, opt800, optTime3m, opt1200]);
  }

  // variant === '400'
  const stimulusTag = 'EIM Mid-Speed Souplesse (400m)';
  const defReps400 = clamp(Math.round(budget / 3.2), 4, 12);
  const rc400 = resolveOptionReps(resolveRep, 'eim_400_classic', { reps: defReps400, minReps: 4, maxReps: 16, unitLabel: '× 400m' });
  const w400 = Math.max(4, Math.round(rc400.reps * 1.45));
  const r400 = Math.max(4, Math.round(rc400.reps * 1.65));
  const defTot400 = Math.max(4, Math.round(defReps400 * 1.45)) + Math.max(4, Math.round(defReps400 * 1.65));
  const cd1 = rc400.isCustom ? Math.max(4, targetTotal - wuMin - defTot400) : Math.max(4, targetTotal - wuMin - w400 - r400);
  const opt400 = finalizeWorkout({
    optionId: 'eim_400_classic', stimulusTag,
    whyChoose: 'Default EIM prescription: crisp souplesse 400s w/ generous walk/jog rest.',
    type: 'subT',
    title: `EIM Souplesse (${rc400.reps} × 400m)`,
    subtitle: 'Relaxed 5K–10K pace w/ 400m walk/jog recovery',
    badge: 'EIM · 400s',
    segments: [
      makeSegment({ phase: 'WU', text: `${wuMin} min Easy Warm-Up + 3 light accelerations`, durationMin: wuMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }),
      makeSegment({ phase: 'MAIN', text: `${rc400.reps} × 400m @ CV–5K effort (light, springy stride)`, durationMin: w400, zoneKey: 'cv', paces, hrZones, unit, rpe: '6/10 (relaxed)' }),
      makeSegment({ phase: 'REC', text: `400m generous walk or easy jog recoveries (${r400} min total)`, durationMin: r400, zoneKey: 'easy', paces, hrZones, unit, rpe: '2/10', recoveryMode: RECOVERY_MODES.jog_or_walk }),
      makeSegment({ phase: 'CD', text: `${cd1} min Easy Cool-Down`, durationMin: cd1, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' })
    ],
    repConfig: rc400,
    doseCheck: evaluateDoseSufficiency({ category: 'eim_400', metricValue: rc400.reps, metricUnit: 'reps', volumeScale, weekdayMin: refSlotMin }),
    strengthAddon: strengthRoutine,
    fuelingNote: 'Standard hydration.',
    coachingTip: 'Klaas Lok Rule: Never strain. If breathing gets ragged, slow the pace or lengthen the walk/jog rest.'
  }, paces);

  const defReps300 = clamp(Math.round(budget / 3.0), 5, 12);
  const rc300 = resolveOptionReps(resolveRep, 'eim_400_300s', { reps: defReps300, minReps: 4, maxReps: 16, unitLabel: '× 300m' });
  const w300 = Math.max(4, Math.round(rc300.reps * 1.1));
  const r300 = Math.max(4, Math.round(rc300.reps * 1.35));
  const defTot300 = Math.max(4, Math.round(defReps300 * 1.1)) + Math.max(4, Math.round(defReps300 * 1.35));
  const cd2 = rc300.isCustom ? Math.max(4, targetTotal - wuMin - defTot300) : Math.max(4, targetTotal - wuMin - w300 - r300);
  const opt300 = finalizeWorkout({
    optionId: 'eim_400_300s', stimulusTag,
    whyChoose: '300m souplesse reps for extra lightness and stride crispness.',
    type: 'subT',
    title: `EIM Souplesse (${rc300.reps} × 300m)`,
    subtitle: '300m relaxed rhythm w/ 200–300m walk/jog',
    badge: 'EIM · 300s',
    segments: [
      makeSegment({ phase: 'WU', text: `${wuMin} min Easy Warm-Up + 2 strides`, durationMin: wuMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }),
      makeSegment({ phase: 'MAIN', text: `${rc300.reps} × 300m @ CV–5K effort`, durationMin: w300, zoneKey: 'cv', paces, hrZones, unit, rpe: '6/10' }),
      makeSegment({ phase: 'REC', text: `200–300m walk or easy jog recoveries (${r300} min total)`, durationMin: r300, zoneKey: 'easy', paces, hrZones, unit, rpe: '2/10', recoveryMode: RECOVERY_MODES.jog_or_walk }),
      makeSegment({ phase: 'CD', text: `${cd2} min Easy Cool-Down`, durationMin: cd2, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' })
    ],
    repConfig: rc300,
    doseCheck: evaluateDoseSufficiency({ category: 'eim_400', metricValue: rc300.reps, metricUnit: 'reps', volumeScale, weekdayMin: refSlotMin }),
    strengthAddon: strengthRoutine,
    fuelingNote: 'Standard hydration.',
    coachingTip: 'Focus on buoyant knee drive and zero upper-body tension.'
  }, paces);

  const defReps90s = clamp(Math.round(budget / 3.2), 4, 12);
  const rc90s = resolveOptionReps(resolveRep, 'eim_400_90s', { reps: defReps90s, minReps: 4, maxReps: 16, unitLabel: '× 90s' });
  const w90s = Math.max(4, Math.round(rc90s.reps * 1.5));
  const r90s = Math.max(4, Math.round(rc90s.reps * 1.5));
  const defTot90s = Math.max(4, Math.round(defReps90s * 1.5)) * 2;
  const cd3 = rc90s.isCustom ? Math.max(4, targetTotal - wuMin - defTot90s) : Math.max(4, targetTotal - wuMin - w90s - r90s);
  const opt90s = finalizeWorkout({
    optionId: 'eim_400_90s', stimulusTag,
    whyChoose: 'GPS-free road equivalent (90s souplesse / 90s walk-jog).',
    type: 'subT',
    title: `EIM Road Souplesse (${rc90s.reps} × 90s/90s)`,
    subtitle: 'Trackless 90s aerobic speed rhythm',
    badge: 'EIM · 90s',
    segments: [
      makeSegment({ phase: 'WU', text: `${wuMin} min Easy Warm-Up + 2 strides`, durationMin: wuMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }),
      makeSegment({ phase: 'MAIN', text: `${rc90s.reps} × 90s @ CV–5K relaxed effort`, durationMin: w90s, zoneKey: 'cv', paces, hrZones, unit, rpe: '6/10' }),
      makeSegment({ phase: 'REC', text: `90s walk or easy jog recoveries (${r90s} min total)`, durationMin: r90s, zoneKey: 'easy', paces, hrZones, unit, rpe: '2/10', recoveryMode: RECOVERY_MODES.jog_or_walk }),
      makeSegment({ phase: 'CD', text: `${cd3} min Easy Cool-Down`, durationMin: cd3, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' })
    ],
    repConfig: rc90s,
    doseCheck: evaluateDoseSufficiency({ category: 'eim_400', metricValue: rc90s.reps, metricUnit: 'reps', volumeScale, weekdayMin: refSlotMin }),
    strengthAddon: strengthRoutine,
    fuelingNote: 'Standard hydration.',
    coachingTip: 'Equal-time walk/jog resets heart rate effortlessly.'
  }, paces);

  const defReps600 = clamp(Math.round(budget / 4.0), 3, 10);
  const rc600 = resolveOptionReps(resolveRep, 'eim_400_600s', { reps: defReps600, minReps: 3, maxReps: 14, unitLabel: '× 600m' });
  const w600 = Math.max(4, Math.round(rc600.reps * 2.2));
  const r600 = Math.max(4, Math.round(rc600.reps * 1.8));
  const defTot600 = Math.max(4, Math.round(defReps600 * 2.2)) + Math.max(4, Math.round(defReps600 * 1.8));
  const cd4 = rc600.isCustom ? Math.max(4, targetTotal - wuMin - defTot600) : Math.max(4, targetTotal - wuMin - w600 - r600);
  const opt600 = finalizeWorkout({
    optionId: 'eim_400_600s', stimulusTag,
    whyChoose: '600m souplesse reps bridging 400s and 1000s.',
    type: 'subT',
    title: `EIM Souplesse (${rc600.reps} × 600m)`,
    subtitle: '600m aerobic speed w/ 400m walk/jog',
    badge: 'EIM · 600s',
    segments: [
      makeSegment({ phase: 'WU', text: `${wuMin} min Easy Warm-Up + 2 strides`, durationMin: wuMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }),
      makeSegment({ phase: 'MAIN', text: `${rc600.reps} × 600m @ CV–10K relaxed effort`, durationMin: w600, zoneKey: 'cv', paces, hrZones, unit, rpe: '6/10' }),
      makeSegment({ phase: 'REC', text: `400m walk or easy jog recoveries (${r600} min total)`, durationMin: r600, zoneKey: 'easy', paces, hrZones, unit, rpe: '2/10', recoveryMode: RECOVERY_MODES.jog_or_walk }),
      makeSegment({ phase: 'CD', text: `${cd4} min Easy Cool-Down`, durationMin: cd4, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' })
    ],
    repConfig: rc600,
    doseCheck: evaluateDoseSufficiency({ category: 'eim_400', metricValue: rc600.reps, metricUnit: 'reps', volumeScale, weekdayMin: refSlotMin }),
    strengthAddon: strengthRoutine,
    fuelingNote: 'Standard hydration.',
    coachingTip: 'Smooth, unforced rhythm from start to finish.'
  }, paces);

  return buildBundle([opt400, opt300, opt90s, opt600]);
}

// --- 7. LONG RUN OPTIONS (Strictly Grouped into 3 Distinct Long-Run Stimulus Tiers) ---

export function buildLongRunOptions({ primaryStyle = 'easy', totalMin, paces, hrZones, unit, tip = null, volumeScale = 1.0, resolveRep = null, weekdayMin = 60 }) {
  const targetTotal = clamp(Math.round(totalMin * volumeScale), 45, 200);
  const cdMin = Math.min(10, Math.round(targetTotal * 0.08));

  // Tier A: Pure Zone 1 Capillary Long Run (ALL 4 options strictly Z1 < LT1)
  if (primaryStyle === 'easy') {
    const stimulusTag = 'Zone 1 Capillary Long Run (<LT1)';
    const optContinuous = finalizeWorkout({
      optionId: 'lr_z1_continuous', stimulusTag,
      whyChoose: 'Default prescription: uninterrupted Zone 1 capillary & mitochondrial long run.',
      type: 'easy',
      title: `Pure Easy Long Run (${targetTotal} min)`,
      subtitle: 'Strictly Zone 1 (< LT1) aerobic endurance',
      badge: 'EASY LR',
      segments: [
        makeSegment({ phase: 'MAIN', text: `${targetTotal} min Pure Easy Long Run (strictly < LT1)`, durationMin: targetTotal, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' })
      ],
      repConfig: null,
      doseCheck: null,
      strengthAddon: null,
      fuelingNote: targetTotal >= 90 ? 'Take 30–45g carbs/hr if ≥90 min to protect systemic recovery.' : 'Water or electrolytes in heat.',
      coachingTip: tip || 'Keep HR strictly below LT1 cap so you recover fully for next week’s quality sessions.'
    }, paces);

    const defWalkBlocks = clamp(Math.round(targetTotal / 15), 3, 12);
    const rcWalk = resolveOptionReps(resolveRep, 'lr_z1_runwalk', { reps: defWalkBlocks, minReps: 2, maxReps: 20, unitLabel: '× 1m walks' });
    const runPart = rcWalk.isCustom ? Math.max(30, targetTotal - defWalkBlocks) : Math.max(30, targetTotal - rcWalk.reps);
    const optWalkBreak = finalizeWorkout({
      optionId: 'lr_z1_runwalk', stimulusTag,
      whyChoose: '14m Run / 1m Brisk Walk spares joints & tendons while keeping identical Z1 volume.',
      type: 'easy',
      title: `Low-Impact Z1 LR (${rcWalk.reps} × 1m Walk)`,
      subtitle: 'Joint-sparing Zone 1 endurance',
      badge: 'EASY LR · WALK',
      segments: [
        makeSegment({ phase: 'MAIN', text: `${runPart} min Easy Z1 Running (14-min blocks)`, durationMin: runPart, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }),
        makeSegment({ phase: 'REC', text: `${rcWalk.reps} × 1 min Brisk Walk Breaks (${rcWalk.reps} min total)`, durationMin: rcWalk.reps, zoneKey: 'easy', paces, hrZones, unit, rpe: '1.5/10', recoveryMode: RECOVERY_MODES.must_walk })
      ],
      repConfig: rcWalk,
      doseCheck: evaluateDoseSufficiency({ category: 'runwalk_blocks', metricValue: rcWalk.reps, metricUnit: 'breaks', volumeScale, weekdayMin }),
      strengthAddon: null,
      fuelingNote: 'Use walk breaks to take fluids/gels cleanly.',
      coachingTip: 'Dramatically lowers late-run calf & knee impact without losing aerobic capillary stimulus.'
    }, paces);

    const halfRun = Math.round((targetTotal - 2) / 2);
    const secondHalf = Math.max(20, targetTotal - 2 - halfRun);
    const optSplit = finalizeWorkout({
      optionId: 'lr_z1_splitloop', stimulusTag,
      whyChoose: 'Two-loop Z1 LR with 2-min mid-run hydration/refuel stop.',
      type: 'easy',
      title: `Two-Loop Z1 Long Run (${halfRun}m + ${secondHalf}m)`,
      subtitle: 'Convenient water-drop / hydration-reset Z1 LR',
      badge: 'EASY LR · 2-LOOP',
      segments: [
        makeSegment({ phase: 'MAIN', text: `Loop 1: ${halfRun} min Easy Z1 (< LT1)`, durationMin: halfRun, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }),
        makeSegment({ phase: 'REC', text: '2 min Mid-Run Hydration / Walk Reset', durationMin: 2, zoneKey: 'easy', paces, hrZones, unit, rpe: '1.5/10', recoveryMode: RECOVERY_MODES.must_walk }),
        makeSegment({ phase: 'MAIN', text: `Loop 2: ${secondHalf} min Easy Z1 (< LT1)`, durationMin: secondHalf, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' })
      ],
      repConfig: null,
      doseCheck: null,
      strengthAddon: null,
      fuelingNote: 'Refill bottle or take gel at the loop turnaround.',
      coachingTip: 'Ideal in summer heat to stay cool and strictly under the Z1 HR cap.'
    }, paces);

    const optSoft = finalizeWorkout({
      optionId: 'lr_z1_soft', stimulusTag,
      whyChoose: 'Trail / grass / soft-surface Z1 cruise governed purely by HR.',
      type: 'easy',
      title: 'HR-Capped Soft-Surface Z1 Long Run',
      subtitle: 'Trails / gravel / soft path strictly ≤ easy HR',
      badge: 'EASY LR · SOFT',
      segments: [
        makeSegment({ phase: 'MAIN', text: `${targetTotal} min Flat Soft-Surface / Trail Easy LR (strictly ≤${hrZones.easy.max} bpm)`, durationMin: targetTotal, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' })
      ],
      repConfig: null,
      doseCheck: null,
      strengthAddon: null,
      fuelingNote: 'Carry water/carbs for runs ≥90 min.',
      coachingTip: `Ignore pace on soft footing; obey HR ≤ ${hrZones.easy.max} bpm.`
    }, paces);

    return buildBundle([optContinuous, optWalkBreak, optSplit, optSoft]);
  }

  // Tier B: Progressive LT1 / Aerobic Fartlek Long Run (ALL 4 options = Easy + controlled Steady/LT1 pickups)
  if (primaryStyle === 'progressive' || primaryStyle === 'lok_fartlek') {
    const stimulusTag = 'Progressive LT1 / Aerobic Fartlek Long Run';

    const progFast = clamp(Math.round(targetTotal * 0.25), 14, 38);
    const progEasy = Math.max(25, targetTotal - progFast);
    const optProg = finalizeWorkout({
      optionId: 'lr_prog_75_25', stimulusTag,
      whyChoose: primaryStyle === 'progressive' ? 'Default prescription: Pfitzinger/Hansons 75/25 aerobic progression.' : 'Smooth final-quarter progression to Steady LT1.',
      type: 'easy',
      title: `Endurance Long Run (${progEasy}m E → ${progFast}m Steady)`,
      subtitle: 'Controlled negative-split aerobic strength',
      badge: 'ENDURANCE LR',
      segments: [
        makeSegment({ phase: 'MAIN', text: `${progEasy} min Easy Aerobic Base (< LT1)`, durationMin: progEasy, zoneKey: 'easy', paces, hrZones, unit, rpe: '3–4/10' }),
        makeSegment({ phase: 'MAIN', text: `${progFast} min Steady Aerobic Finish (LT1 / MP+15s)`, durationMin: progFast, zoneKey: 'steady', paces, hrZones, unit, rpe: '5–5.5/10' })
      ],
      repConfig: null,
      doseCheck: evaluateDoseSufficiency({ category: 'lr_steady_surges', metricValue: progFast, metricUnit: 'min Steady', volumeScale, weekdayMin }),
      strengthAddon: null,
      fuelingNote: targetTotal >= 90 ? 'Take 45–60g carbs/hr during runs ≥90 min.' : 'Hydrate well.',
      coachingTip: tip || 'Finish smoothly faster in the final quarter without straining past Marathon Pace.'
    }, paces);

    const defPickups = clamp(Math.floor(targetTotal / 12), 4, 10);
    const rcPick = resolveOptionReps(resolveRep, 'lr_prog_lok_fartlek', { reps: defPickups, minReps: 2, maxReps: 16, unitLabel: '× 45s pickups' });
    const defPickupWork = Math.max(3, Math.round(defPickups * 0.75));
    const pickupWork = Math.max(2, Math.round(rcPick.reps * 0.75));
    const fartlekEasy = rcPick.isCustom ? Math.max(30, targetTotal - defPickupWork) : Math.max(30, targetTotal - pickupWork);
    const optLok = finalizeWorkout({
      optionId: 'lr_prog_lok_fartlek', stimulusTag,
      whyChoose: primaryStyle === 'lok_fartlek' ? 'Default EIM prescription: light aerobic fartlek pickups.' : 'Breaks long-run monotony with brief 45s rhythm surges.',
      type: 'easy',
      title: `Aerobic Fartlek LR (${rcPick.reps} × 45s Pickups)`,
      subtitle: 'Long aerobic run w/ relaxed rhythm surges',
      badge: 'EIM · LONG RUN',
      segments: [
        makeSegment({ phase: 'MAIN', text: `${fartlekEasy} min Easy Aerobic Running`, durationMin: fartlekEasy, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }),
        makeSegment({ phase: 'MAIN', text: `${rcPick.reps} × 45s Smooth Pickups (1 every ~10 min @ Steady → Med Sub-T)`, durationMin: pickupWork, zoneKey: 'steady', paces, hrZones, unit, rpe: '5.5/10' })
      ],
      repConfig: rcPick,
      doseCheck: evaluateDoseSufficiency({ category: 'lr_surges', metricValue: rcPick.reps, metricUnit: 'pickups', volumeScale, weekdayMin }),
      strengthAddon: null,
      fuelingNote: targetTotal >= 90 ? 'Take 40–60g carbs/hr.' : 'Hydrate well.',
      coachingTip: 'Brief 45s surges keep mechanics snappy without accumulating lactate.'
    }, paces);

    const s1 = Math.round(targetTotal * 0.50);
    const s2 = Math.round(targetTotal * 0.25);
    const s3 = Math.max(12, targetTotal - s1 - s2);
    const opt3Stage = finalizeWorkout({
      optionId: 'lr_prog_3stage', stimulusTag,
      whyChoose: '3-stage gradual build (Slow Easy → Top Z1 → Steady LT1).',
      type: 'easy',
      title: `3-Stage Progressive LR (${s1}/${s2}/${s3} min)`,
      subtitle: 'Easy Slow → Top Z1 → Steady LT1',
      badge: 'ENDURANCE · 3-STAGE',
      segments: [
        makeSegment({ phase: 'MAIN', text: `Stage 1: ${s1} min Relaxed Easy`, durationMin: s1, zoneKey: 'easy', paces, hrZones, unit, rpe: '2.5/10', paceSecOverride: paces.easy.slow }),
        makeSegment({ phase: 'MAIN', text: `Stage 2: ${s2} min Top-of-Z1 Cruise`, durationMin: s2, zoneKey: 'easy', paces, hrZones, unit, rpe: '3.5/10', paceSecOverride: paces.easy.fast }),
        makeSegment({ phase: 'MAIN', text: `Stage 3: ${s3} min Steady Aerobic (LT1)`, durationMin: s3, zoneKey: 'steady', paces, hrZones, unit, rpe: '5–5.5/10' })
      ],
      repConfig: null,
      doseCheck: evaluateDoseSufficiency({ category: 'lr_steady_surges', metricValue: s3, metricUnit: 'min Steady', volumeScale, weekdayMin }),
      strengthAddon: null,
      fuelingNote: 'Take 45–60g carbs/hr.',
      coachingTip: 'Smooth stair-step pacing teaches restraint early and strong posture late.'
    }, paces);

    const rcSurge = resolveOptionReps(resolveRep, 'lr_prog_surges_late', { reps: 3, minReps: 2, maxReps: 6, unitLabel: '× 5m Steady' });
    const surgeWork = rcSurge.reps * 5;
    const surgeRec = Math.max(2, Math.round((rcSurge.reps - 1) * 2.5));
    const altEasy = rcSurge.isCustom ? Math.max(30, targetTotal - 15 - 5) : Math.max(30, targetTotal - surgeWork - surgeRec);
    const optSurgeHour = finalizeWorkout({
      optionId: 'lr_prog_surges_late', stimulusTag,
      whyChoose: 'Alternates Steady surges inside the final 35 min.',
      type: 'easy',
      title: `Late-Surge Endurance LR (${rcSurge.reps} × 5m Steady)`,
      subtitle: 'Z1 base + late controlled Steady surges',
      badge: 'ENDURANCE · SURGE',
      segments: [
        makeSegment({ phase: 'MAIN', text: `${altEasy} min Easy Aerobic Base (< LT1)`, durationMin: altEasy, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }),
        makeSegment({ phase: 'MAIN', text: `${rcSurge.reps} × 5 min @ Steady Aerobic (LT1)`, durationMin: surgeWork, zoneKey: 'steady', paces, hrZones, unit, rpe: '5.5/10' }),
        makeSegment({ phase: 'REC', text: `2.5 min easy Z1 jog between Steady surges (${surgeRec} min total)`, durationMin: surgeRec, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10', recoveryMode: RECOVERY_MODES.must_jog })
      ],
      repConfig: rcSurge,
      doseCheck: evaluateDoseSufficiency({ category: 'lr_steady_surges', metricValue: surgeWork, metricUnit: 'min Steady', volumeScale, weekdayMin }),
      strengthAddon: null,
      fuelingNote: 'Take 45–60g carbs/hr.',
      coachingTip: 'Breaks up late-run Steady effort into digestible 5-min chunks.'
    }, paces);

    return primaryStyle === 'lok_fartlek'
      ? buildBundle([optLok, optProg, opt3Stage, optSurgeHour])
      : buildBundle([optProg, opt3Stage, optLok, optSurgeHour]);
  }

  // Tier C: 4th-Dimension Pre-Fatigued Durability Long Run (ALL 4 options deliver pre-fatigued race-pace/threshold durability)
  const stimulusTag = '4th-Dimension Pre-Fatigued Durability Long Run';

  const mpDurMin = clamp(Math.round(targetTotal * 0.28), 16, 42);
  const mpPreMin = Math.max(25, targetTotal - mpDurMin - cdMin);
  const optDurMp = finalizeWorkout({
    optionId: 'lr_dur_mp', stimulusTag,
    whyChoose: primaryStyle === 'durability_mp' ? 'Default prescription: 4th-dimension pre-fatigued continuous MP.' : 'Continuous marathon-pace finish on tired legs.',
    type: 'durability',
    title: `Durability LR (${mpPreMin}m E → ${mpDurMin}m MP)`,
    subtitle: '4th-dimension marathon specificity',
    badge: 'DURABILITY LR',
    segments: [
      makeSegment({ phase: 'WU', text: `${mpPreMin} min Easy Aerobic (pre-fatigue phase, strictly < LT1)`, durationMin: mpPreMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3.5/10' }),
      makeSegment({ phase: 'MAIN', text: `${mpDurMin} min Continuous Marathon Pace finish`, durationMin: mpDurMin, zoneKey: 'mp', paces, hrZones, unit, rpe: '6/10' }),
      makeSegment({ phase: 'CD', text: `${cdMin} min Easy Cool-Down`, durationMin: cdMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' })
    ],
    repConfig: null,
    doseCheck: evaluateDoseSufficiency({ category: 'lr_durability', metricValue: mpDurMin, metricUnit: 'min MP', volumeScale, weekdayMin }),
    strengthAddon: null,
    fuelingNote: 'Fuel 60–80g carbs/hr throughout the run (1 gel every 25–30 min).',
    coachingTip: `On tired legs, allow mild HR drift up to ${hrZones.mp.cap} bpm while locking onto smooth posture and Marathon Pace.`
  }, paces);

  const brokenBudget = clamp(Math.round(targetTotal * 0.28), 16, 42);
  const defBReps = brokenBudget >= 28 ? 3 : 2;
  const bPerRep = clamp(Math.round((brokenBudget - (defBReps - 1) * 2) / defBReps), 6, 12);
  const rcDurSub = resolveOptionReps(resolveRep, 'lr_dur_subt', { reps: defBReps, minReps: 1, maxReps: 5, unitLabel: `× ${bPerRep}m Sub-T` });
  const bWork = rcDurSub.reps * bPerRep;
  const bFloat = rcDurSub.reps > 1 ? (rcDurSub.reps - 1) * 2 : 0;
  const defBWork = defBReps * bPerRep;
  const defBFloat = (defBReps - 1) * 2;
  const bPreMin = rcDurSub.isCustom ? Math.max(25, targetTotal - defBWork - defBFloat - cdMin) : Math.max(25, targetTotal - bWork - bFloat - cdMin);
  const segDurSub = [
    makeSegment({ phase: 'WU', text: `${bPreMin} min Easy Aerobic (pre-fatigue phase, strictly < LT1)`, durationMin: bPreMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3.5/10' }),
    makeSegment({ phase: 'MAIN', text: `${rcDurSub.reps} × ${bPerRep} min @ Long Sub-T / MP transition`, durationMin: bWork, zoneKey: 'subTLong', paces, hrZones, unit, rpe: '7/10' })
  ];
  if (bFloat > 0) {
    segDurSub.push(makeSegment({ phase: 'REC', text: `2 min steady aerobic float recoveries (${bFloat} min total)`, durationMin: bFloat, zoneKey: 'steady', paces, hrZones, unit, rpe: '5/10', recoveryMode: RECOVERY_MODES.must_float }));
  }
  segDurSub.push(makeSegment({ phase: 'CD', text: `${cdMin} min Easy Cool-Down`, durationMin: cdMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }));
  const optDurSubT = finalizeWorkout({
    optionId: 'lr_dur_subt', stimulusTag,
    whyChoose: primaryStyle === 'durability_subt' ? 'Default prescription: pre-fatigued broken Sub-T.' : 'Broken Sub-T blocks late in LR (easier to nail in warm weather).',
    type: 'durability',
    title: `Durability LR (${rcDurSub.reps}×${bPerRep}m Sub-T)`,
    subtitle: 'Pre-fatigued threshold economy',
    badge: 'DURABILITY LR',
    segments: segDurSub,
    repConfig: rcDurSub,
    doseCheck: evaluateDoseSufficiency({ category: 'lr_durability', metricValue: bWork, metricUnit: 'min Sub-T', volumeScale, weekdayMin }),
    strengthAddon: null,
    fuelingNote: 'Take 60–80g carbs/hr starting at 25 min to prevent mechanical drift.',
    coachingTip: 'Zanini et al. (2025): Executing threshold work on pre-fatigued legs forces late-race running economy retention.'
  }, paces);

  const q2Block = clamp(Math.round(targetTotal * 0.12), 8, 16);
  const q2Mid = Math.max(20, Math.round((targetTotal - q2Block * 2 - cdMin) * 0.55));
  const q2Start = Math.max(15, targetTotal - q2Block * 2 - q2Mid - cdMin);
  const optDaniels2Q = finalizeWorkout({
    optionId: 'lr_dur_daniels_2q', stimulusTag,
    whyChoose: primaryStyle === 'daniels_2q' ? "Default prescription: Daniels' 2Q bookend T-pace long run." : 'Daniels 2Q sandwich workout splitting threshold early & late.',
    type: 'durability',
    title: `Daniels 2Q LR (${q2Block}m T + E + ${q2Block}m T)`,
    subtitle: 'Early + late threshold sandwich',
    badge: 'DANIELS · 2Q LR',
    segments: [
      makeSegment({ phase: 'WU', text: `${q2Start} min Easy Aerobic Warm-Up`, durationMin: q2Start, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }),
      makeSegment({ phase: 'MAIN', text: `Block 1: ${q2Block} min @ Med Sub-T`, durationMin: q2Block, zoneKey: 'subTMed', paces, hrZones, unit, rpe: '6.5/10' }),
      makeSegment({ phase: 'MAIN', text: `${q2Mid} min Easy Aerobic Cruise`, durationMin: q2Mid, zoneKey: 'easy', paces, hrZones, unit, rpe: '3.5/10' }),
      makeSegment({ phase: 'MAIN', text: `Block 2: ${q2Block} min @ Long Sub-T on tired legs`, durationMin: q2Block, zoneKey: 'subTLong', paces, hrZones, unit, rpe: '7/10' }),
      makeSegment({ phase: 'CD', text: `${cdMin} min Easy Cool-Down`, durationMin: cdMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' })
    ],
    repConfig: null,
    doseCheck: evaluateDoseSufficiency({ category: 'lr_durability', metricValue: q2Block * 2, metricUnit: 'min T', volumeScale, weekdayMin }),
    strengthAddon: null,
    fuelingNote: 'Fuel 60g carbs/hr throughout.',
    coachingTip: 'Signature Jack Daniels 2Q session: teaches your body to shift gears back to threshold after an aerobic middle.'
  }, paces);

  const defCanReps = targetTotal >= 105 ? 3 : 2;
  const rcCan = resolveOptionReps(resolveRep, 'lr_dur_canova_alt', { reps: defCanReps, minReps: 1, maxReps: 5, unitLabel: '× 10m MP' });
  const canMp = rcCan.reps * 10;
  const canFloat = rcCan.reps > 1 ? (rcCan.reps - 1) * 4 : 0;
  const defCanMp = defCanReps * 10;
  const defCanFloat = (defCanReps - 1) * 4;
  const canPre = rcCan.isCustom ? Math.max(25, targetTotal - defCanMp - defCanFloat - cdMin) : Math.max(25, targetTotal - canMp - canFloat - cdMin);
  const segCan = [
    makeSegment({ phase: 'WU', text: `${canPre} min Easy Aerobic (pre-fatigue phase, strictly < LT1)`, durationMin: canPre, zoneKey: 'easy', paces, hrZones, unit, rpe: '3.5/10' }),
    makeSegment({ phase: 'MAIN', text: `${rcCan.reps} × 10 min @ Marathon Pace`, durationMin: canMp, zoneKey: 'mp', paces, hrZones, unit, rpe: '6.5/10' })
  ];
  if (canFloat > 0) {
    segCan.push(makeSegment({ phase: 'REC', text: `4 min Steady Aerobic Float between MP blocks (${canFloat} min total)`, durationMin: canFloat, zoneKey: 'steady', paces, hrZones, unit, rpe: '5/10', recoveryMode: RECOVERY_MODES.must_float }));
  }
  segCan.push(makeSegment({ phase: 'CD', text: `${cdMin} min Easy Cool-Down`, durationMin: cdMin, zoneKey: 'easy', paces, hrZones, unit, rpe: '3/10' }));
  const optCanovaLate = finalizeWorkout({
    optionId: 'lr_dur_canova_alt', stimulusTag,
    whyChoose: 'Canova late alternating MP blocks (10m MP / 4m Steady Float) on tired legs.',
    type: 'durability',
    title: `Canova Durability LR (${rcCan.reps}×10m MP/4m Float)`,
    subtitle: 'Late-run MP alternating blocks',
    badge: 'DURABILITY · ALT',
    segments: segCan,
    repConfig: rcCan,
    doseCheck: evaluateDoseSufficiency({ category: 'lr_durability', metricValue: canMp, metricUnit: 'min MP', volumeScale, weekdayMin }),
    strengthAddon: null,
    fuelingNote: 'Fuel 60–80g carbs/hr throughout.',
    coachingTip: 'Alternating MP with Steady float mimics late-race terrain surges without blowing up.'
  }, paces);

  if (primaryStyle === 'durability_subt') return buildBundle([optDurSubT, optDurMp, optDaniels2Q, optCanovaLate]);
  if (primaryStyle === 'daniels_2q') return buildBundle([optDaniels2Q, optDurMp, optDurSubT, optCanovaLate]);
  return buildBundle([optDurMp, optDurSubT, optCanovaLate, optDaniels2Q]);
}

// --- Slot Mapper: Places Rest Day, Long Run Day, and Workouts cleanly around ANY schedule ---

export function getOrderedActiveDays(restDay, longRunDay) {
  const safeRest = clamp(Math.round(restDay || 5), 1, 7);
  let safeLr = clamp(Math.round(longRunDay || 7), 1, 7);
  if (safeLr === safeRest) {
    safeLr = safeRest === 7 ? 6 : 7;
  }
  const otherDays = [];
  for (let offset = 1; offset <= 7; offset++) {
    const d = ((safeLr - 1 + offset) % 7) + 1;
    if (d !== safeRest && d !== safeLr) {
      otherDays.push(d);
    }
  }
  // otherDays: [idx0=Post-LR Easy, idx1=Q1, idx2=Mid-Week, idx3=Q2, idx4=Pre-LR]
  return { safeRest, safeLr, otherDays };
}

/**
 * Generates a 7-day map { 1: dayBundle, ..., 7: dayBundle } for a given method, week index, and volume scale.
 */
export function buildMethodWeek({ methodId, weekIndex, state, paces, hrZones, volumeScale = 1.0, suppressStrength = false, resolveRep = null }) {
  const unit = state.unit || 'km';
  const excludeHills = Boolean(state.excludeHills);
  const weekdayMin = clamp(Number(state.weekdayMin) || 60, 35, 110);
  const longRunMin = clamp(Number(state.longRunMin) || 120, 60, 210);
  const { safeRest, safeLr, otherDays } = getOrderedActiveDays(state.restDay, state.longRunDay);
  const isWeekB = weekIndex % 2 === 1;
  const strengthA = state.includeStrength && !suppressStrength ? STRENGTH_ROUTINE_A : null;
  const strengthB = state.includeStrength && !suppressStrength ? STRENGTH_ROUTINE_B : null;
  const easyScale = volumeScale < 1 ? Math.max(0.50, volumeScale + 0.12) : 1.0;

  const weekMap = {};
  weekMap[safeRest] = buildRestOptions({ paces, hrZones, unit });

  if (methodId === 'nsa_plus') {
    const rawCeiling = state.ceilingVariant === 'hills'
      ? (excludeHills ? 'flat_xfactor' : 'hills')
      : state.ceilingVariant === '30_15'
        ? '30_15'
        : (Math.floor(weekIndex / 2) % 2 === 0 ? '30_15' : (excludeHills ? 'flat_xfactor' : 'hills'));

    weekMap[otherDays[0]] = buildEasyOptions({ totalMin: weekdayMin * easyScale, paces, hrZones, unit, excludeHills, resolveRep, volumeScale: easyScale, weekdayMin });
    weekMap[otherDays[1]] = buildSubTOptions({ variant: isWeekB ? 'med' : 'short', totalMin: weekdayMin, paces, hrZones, unit, strengthRoutine: strengthA, volumeScale, resolveRep });
    weekMap[otherDays[2]] = buildEasyOptions({ totalMin: weekdayMin * easyScale, paces, hrZones, unit, addon: isWeekB ? 'strides' : 'hill_sprints', excludeHills, resolveRep, volumeScale: easyScale, weekdayMin });
    weekMap[otherDays[3]] = buildSubTOptions({ variant: isWeekB ? 'long_2k' : 'long', totalMin: weekdayMin, paces, hrZones, unit, strengthRoutine: strengthB, volumeScale, resolveRep });

    if (!isWeekB) {
      weekMap[otherDays[4]] = buildCeilingOptions({ style: rawCeiling, totalMin: weekdayMin, paces, hrZones, unit, excludeHills, volumeScale, resolveRep });
      weekMap[safeLr] = buildLongRunOptions({
        primaryStyle: 'easy', totalMin: longRunMin, paces, hrZones, unit, volumeScale: easyScale, resolveRep, weekdayMin,
        tip: 'Strictly Zone 1 (< LT1) after yesterday’s ceiling session. Absorb the VO2max stimulus.'
      });
    } else {
      weekMap[otherDays[4]] = buildEasyOptions({
        totalMin: weekdayMin * easyScale, paces, hrZones, unit, addon: 'strides', excludeHills, resolveRep, volumeScale: easyScale, weekdayMin,
        tip: 'Keep HR low so legs are fresh for tomorrow’s Pre-Fatigued Durability Long Run.'
      });
      const durStyle = Math.floor(weekIndex / 2) % 2 === 0 ? 'durability_mp' : 'durability_subt';
      weekMap[safeLr] = buildLongRunOptions({
        primaryStyle: volumeScale < 0.8 ? 'easy' : durStyle,
        totalMin: longRunMin, paces, hrZones, unit, volumeScale, resolveRep, weekdayMin
      });
    }
    return weekMap;
  }

  if (methodId === 'pure_nsa') {
    const useBiweeklyDurability = Boolean(state.nsaBiweeklyDurability) && isWeekB;
    weekMap[otherDays[0]] = buildEasyOptions({ totalMin: weekdayMin * easyScale, paces, hrZones, unit, excludeHills, resolveRep, volumeScale: easyScale, weekdayMin });
    weekMap[otherDays[1]] = buildSubTOptions({ variant: 'short', totalMin: weekdayMin, paces, hrZones, unit, strengthRoutine: strengthA, volumeScale, resolveRep });
    weekMap[otherDays[2]] = buildEasyOptions({ totalMin: weekdayMin * easyScale, paces, hrZones, unit, excludeHills, resolveRep, volumeScale: easyScale, weekdayMin });
    weekMap[otherDays[3]] = buildSubTOptions({ variant: 'med', totalMin: weekdayMin, paces, hrZones, unit, strengthRoutine: strengthB, volumeScale, resolveRep });

    if (useBiweeklyDurability) {
      weekMap[otherDays[4]] = buildEasyOptions({
        totalMin: weekdayMin * easyScale, paces, hrZones, unit, excludeHills, resolveRep, volumeScale: easyScale, weekdayMin,
        tip: 'Easy day replacing 3rd Sub-T so you hit tomorrow’s durability long run fresh.'
      });
      weekMap[safeLr] = buildLongRunOptions({
        primaryStyle: volumeScale < 0.8 ? 'easy' : (Math.floor(weekIndex / 2) % 2 === 0 ? 'durability_mp' : 'durability_subt'),
        totalMin: longRunMin, paces, hrZones, unit, volumeScale, resolveRep, weekdayMin
      });
    } else {
      weekMap[otherDays[4]] = buildSubTOptions({ variant: 'long', totalMin: weekdayMin, paces, hrZones, unit, volumeScale, resolveRep });
      weekMap[safeLr] = buildLongRunOptions({
        primaryStyle: 'easy', totalMin: longRunMin, paces, hrZones, unit, volumeScale: easyScale, resolveRep, weekdayMin,
        tip: 'Long easy aerobic run strictly < LT1 to support 3× weekly Sub-T volume.'
      });
    }
    return weekMap;
  }

  if (methodId === 'seiler_polarized') {
    weekMap[otherDays[0]] = buildEasyOptions({ totalMin: weekdayMin * easyScale, paces, hrZones, unit, excludeHills, resolveRep, volumeScale: easyScale, weekdayMin });
    weekMap[otherDays[1]] = buildCeilingOptions({ style: 'seiler_4x8', totalMin: weekdayMin, paces, hrZones, unit, strengthRoutine: strengthA, excludeHills, volumeScale, resolveRep });
    weekMap[otherDays[2]] = buildEasyOptions({ totalMin: weekdayMin * easyScale, paces, hrZones, unit, addon: 'strides', excludeHills, resolveRep, volumeScale: easyScale, weekdayMin });
    weekMap[otherDays[3]] = buildEasyOptions({ totalMin: weekdayMin * easyScale, paces, hrZones, unit, excludeHills, resolveRep, volumeScale: easyScale, weekdayMin });
    weekMap[otherDays[4]] = buildCeilingOptions({
      style: isWeekB ? '30_15' : (excludeHills ? 'flat_xfactor' : 'hills'),
      totalMin: weekdayMin, paces, hrZones, unit, strengthRoutine: strengthB, excludeHills, volumeScale, resolveRep
    });
    weekMap[safeLr] = buildLongRunOptions({
      primaryStyle: 'easy', totalMin: longRunMin, paces, hrZones, unit, volumeScale: easyScale, resolveRep, weekdayMin,
      tip: 'Strictly Zone 1 (<75% HRmax). Polarized training depends on keeping all easy volume genuinely low-intensity.'
    });
    return weekMap;
  }

  if (methodId === 'polarized') {
    weekMap[otherDays[0]] = buildEasyOptions({ totalMin: weekdayMin * easyScale, paces, hrZones, unit, excludeHills, resolveRep, volumeScale: easyScale, weekdayMin });
    weekMap[otherDays[1]] = buildCeilingOptions({ style: '30_15', totalMin: weekdayMin, paces, hrZones, unit, strengthRoutine: strengthA, excludeHills, volumeScale, resolveRep });
    weekMap[otherDays[2]] = buildEasyOptions({ totalMin: weekdayMin * easyScale, paces, hrZones, unit, excludeHills, resolveRep, volumeScale: easyScale, weekdayMin });
    weekMap[otherDays[3]] = buildSubTOptions({ variant: 'extended', totalMin: weekdayMin, paces, hrZones, unit, strengthRoutine: strengthB, extended: true, volumeScale, resolveRep });
    weekMap[otherDays[4]] = buildEasyOptions({ totalMin: weekdayMin * easyScale, paces, hrZones, unit, addon: 'hill_sprints', excludeHills, resolveRep, volumeScale: easyScale, weekdayMin });
    weekMap[safeLr] = buildLongRunOptions({
      primaryStyle: 'easy', totalMin: longRunMin, paces, hrZones, unit, volumeScale: easyScale, resolveRep, weekdayMin,
      tip: 'Strictly Zone 1 (< LT1). Keep easy days effortless so both weekly quality sessions hit peak quality.'
    });
    return weekMap;
  }

  if (methodId === 'daniels_2q') {
    weekMap[otherDays[0]] = buildEasyOptions({ totalMin: weekdayMin * easyScale, paces, hrZones, unit, excludeHills, resolveRep, volumeScale: easyScale, weekdayMin });
    weekMap[otherDays[1]] = isWeekB
      ? buildDanielsRTOptions({ totalMin: weekdayMin, paces, hrZones, unit, strengthRoutine: strengthA, volumeScale, resolveRep })
      : buildCeilingOptions({ style: 'daniels_i', totalMin: weekdayMin, paces, hrZones, unit, strengthRoutine: strengthA, excludeHills, volumeScale, resolveRep });
    weekMap[otherDays[2]] = buildEasyOptions({ totalMin: weekdayMin * easyScale, paces, hrZones, unit, addon: 'strides', excludeHills, resolveRep, volumeScale: easyScale, weekdayMin });
    weekMap[otherDays[3]] = buildSubTOptions({ variant: 'med', totalMin: weekdayMin, paces, hrZones, unit, strengthRoutine: strengthB, volumeScale, resolveRep });
    weekMap[otherDays[4]] = buildEasyOptions({ totalMin: weekdayMin * easyScale, paces, hrZones, unit, excludeHills, resolveRep, volumeScale: easyScale, weekdayMin });
    weekMap[safeLr] = buildLongRunOptions({
      primaryStyle: volumeScale < 0.8 ? 'easy' : (isWeekB ? 'durability_mp' : 'daniels_2q'),
      totalMin: longRunMin, paces, hrZones, unit, volumeScale, resolveRep, weekdayMin
    });
    return weekMap;
  }

  if (methodId === 'tinman_cv') {
    weekMap[otherDays[0]] = buildEasyOptions({ totalMin: weekdayMin * easyScale, paces, hrZones, unit, addon: 'strides', excludeHills, resolveRep, volumeScale: easyScale, weekdayMin });
    weekMap[otherDays[1]] = buildCvOptions({ totalMin: weekdayMin, paces, hrZones, unit, strengthRoutine: strengthA, volumeScale, resolveRep });
    weekMap[otherDays[2]] = buildEasyOptions({ totalMin: weekdayMin * easyScale, paces, hrZones, unit, excludeHills, resolveRep, volumeScale: easyScale, weekdayMin });
    weekMap[otherDays[3]] = isWeekB
      ? buildCeilingOptions({ style: excludeHills ? 'flat_xfactor' : 'hills', totalMin: weekdayMin, paces, hrZones, unit, strengthRoutine: strengthB, excludeHills, volumeScale, resolveRep })
      : buildSubTOptions({ variant: 'long', totalMin: weekdayMin, paces, hrZones, unit, strengthRoutine: strengthB, volumeScale, resolveRep });
    weekMap[otherDays[4]] = buildEasyOptions({ totalMin: weekdayMin * easyScale, paces, hrZones, unit, addon: 'strides', excludeHills, resolveRep, volumeScale: easyScale, weekdayMin });
    weekMap[safeLr] = buildLongRunOptions({
      primaryStyle: volumeScale < 0.8 ? 'easy' : 'progressive',
      totalMin: longRunMin, paces, hrZones, unit, volumeScale, resolveRep, weekdayMin,
      tip: 'Tinman Long Run: start relaxed and let pace drift gently toward Steady in the final 25% without forcing it.'
    });
    return weekMap;
  }

  if (methodId === 'pfitz_endurance') {
    const mlrMin = clamp(Math.round(weekdayMin * 1.25 * easyScale), 45, 115);
    weekMap[otherDays[0]] = buildEasyOptions({ totalMin: weekdayMin * easyScale, paces, hrZones, unit, excludeHills, resolveRep, volumeScale: easyScale, weekdayMin });
    weekMap[otherDays[1]] = buildSubTOptions({ variant: 'continuous_lt', totalMin: weekdayMin, paces, hrZones, unit, strengthRoutine: strengthA, volumeScale, resolveRep });
    weekMap[otherDays[2]] = buildEasyOptions({ totalMin: mlrMin, paces, hrZones, unit, excludeHills, resolveRep, volumeScale: easyScale, weekdayMin, tip: 'Pfitzinger Medium-Long Run (MLR): steady Zone 1 aerobic endurance builder.' });
    weekMap[otherDays[3]] = buildEasyOptions({ totalMin: weekdayMin * easyScale, paces, hrZones, unit, addon: 'strides', excludeHills, resolveRep, volumeScale: easyScale, weekdayMin });
    weekMap[otherDays[4]] = buildEasyOptions({
      totalMin: Math.round(weekdayMin * 0.85 * easyScale), paces, hrZones, unit, excludeHills, resolveRep, volumeScale: easyScale, weekdayMin,
      tip: 'Short pre-long-run aerobic recovery.'
    });
    if (strengthB) {
      weekMap[otherDays[2]].options = weekMap[otherDays[2]].options.map((o) => ({ ...o, strengthAddon: strengthB }));
      weekMap[otherDays[2]].primary = weekMap[otherDays[2]].options[0];
    }
    weekMap[safeLr] = buildLongRunOptions({
      primaryStyle: volumeScale < 0.8 ? 'easy' : (isWeekB ? 'durability_mp' : 'progressive'),
      totalMin: longRunMin, paces, hrZones, unit, volumeScale, resolveRep, weekdayMin
    });
    return weekMap;
  }

  if (methodId === 'hansons_sos') {
    weekMap[otherDays[0]] = buildEasyOptions({ totalMin: weekdayMin * easyScale, paces, hrZones, unit, excludeHills, resolveRep, volumeScale: easyScale, weekdayMin });
    weekMap[otherDays[1]] = isWeekB
      ? buildSubTOptions({ variant: 'short', totalMin: weekdayMin, paces, hrZones, unit, strengthRoutine: strengthA, volumeScale, resolveRep })
      : buildCeilingOptions({ style: 'daniels_i', totalMin: weekdayMin, paces, hrZones, unit, strengthRoutine: strengthA, excludeHills, volumeScale, resolveRep });
    weekMap[otherDays[2]] = buildEasyOptions({ totalMin: Math.round(weekdayMin * 0.85 * easyScale), paces, hrZones, unit, excludeHills, resolveRep, volumeScale: easyScale, weekdayMin });
    weekMap[otherDays[3]] = buildMpTempoOptions({ totalMin: weekdayMin, paces, hrZones, unit, strengthRoutine: strengthB, volumeScale, resolveRep });
    weekMap[otherDays[4]] = buildEasyOptions({ totalMin: weekdayMin * easyScale, paces, hrZones, unit, excludeHills, resolveRep, volumeScale: easyScale, weekdayMin });
    weekMap[safeLr] = buildLongRunOptions({
      primaryStyle: volumeScale < 0.8 ? 'easy' : 'progressive',
      totalMin: clamp(Math.round(longRunMin * 0.9), 60, 175),
      paces, hrZones, unit, volumeScale, resolveRep, weekdayMin,
      tip: 'Hansons Cumulative-Fatigue LR: steady aerobic effort on pre-fatigued legs without over-extending past 2.5h.'
    });
    return weekMap;
  }

  if (methodId === 'klaas_lok_eim') {
    weekMap[otherDays[0]] = buildEimOptions({ variant: '400', totalMin: weekdayMin, paces, hrZones, unit, volumeScale, resolveRep, weekdayMin });
    weekMap[otherDays[1]] = buildEimOptions({ variant: '1000', totalMin: weekdayMin, paces, hrZones, unit, strengthRoutine: strengthA, volumeScale, resolveRep, weekdayMin });
    weekMap[otherDays[2]] = buildEimOptions({ variant: '200', totalMin: weekdayMin, paces, hrZones, unit, volumeScale, resolveRep, weekdayMin });
    weekMap[otherDays[3]] = buildEimOptions({ variant: '1000', totalMin: weekdayMin, paces, hrZones, unit, strengthRoutine: strengthB, volumeScale, resolveRep, weekdayMin });
    weekMap[otherDays[4]] = buildEimOptions({ variant: '400', totalMin: Math.round(weekdayMin * 0.85), paces, hrZones, unit, volumeScale, resolveRep, weekdayMin });
    weekMap[safeLr] = buildLongRunOptions({
      primaryStyle: volumeScale < 0.8 ? 'easy' : 'lok_fartlek',
      totalMin: longRunMin, paces, hrZones, unit, volumeScale, resolveRep, weekdayMin
    });
    return weekMap;
  }

  // concurrent (Canova / Magness)
  weekMap[otherDays[0]] = buildEasyOptions({ totalMin: weekdayMin * easyScale, paces, hrZones, unit, addon: 'hill_sprints', excludeHills, resolveRep, volumeScale: easyScale, weekdayMin });
  weekMap[otherDays[1]] = buildCvOptions({ totalMin: weekdayMin, paces, hrZones, unit, strengthRoutine: strengthA, volumeScale, resolveRep });
  weekMap[otherDays[2]] = buildEasyOptions({ totalMin: weekdayMin * easyScale, paces, hrZones, unit, excludeHills, resolveRep, volumeScale: easyScale, weekdayMin });
  weekMap[otherDays[3]] = buildSubTOptions({ variant: 'med', totalMin: weekdayMin, paces, hrZones, unit, strengthRoutine: strengthB, volumeScale, resolveRep });
  weekMap[otherDays[4]] = buildOverUnderOptions({ totalMin: weekdayMin, paces, hrZones, unit, volumeScale, resolveRep });
  weekMap[safeLr] = buildLongRunOptions({
    primaryStyle: volumeScale < 0.8 ? 'easy' : (isWeekB ? 'durability_mp' : 'easy'),
    totalMin: longRunMin, paces, hrZones, unit, volumeScale, resolveRep, weekdayMin,
    tip: isWeekB ? null : 'Pure Zone 1 recovery long run following yesterday’s Canova Over/Under alternations.'
  });
  return weekMap;
}
