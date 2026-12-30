/* Training methods.
 *
 * Every method is a rolling microcycle, not a periodised block: the cycle
 * repeats for as long as you ask it to, so the plan is always "race-ready"
 * rather than peaking once. Methods declare, per cycle week, which stimulus
 * each quality slot carries, what the long run is, and what the filler days
 * are. The planner decides which weekday each slot lands on.
 *
 * patternFor(weekIndex, opts) -> {
 *   label, q: [stim | {am, pm}], long, easy, note
 * }
 */
(function (root) {
  'use strict';

  const TID = {
    polarized: { id: 'polarized', label: 'Polarized', desc: 'Most volume well below LT1, the rest clearly above LT2, little in between.' },
    pyramidal: { id: 'pyramidal', label: 'Pyramidal', desc: 'Most volume easy, a solid block at threshold, a small amount above it.' },
    threshold: { id: 'threshold', label: 'Threshold-dominant', desc: 'A large share of quality sits at or just under threshold.' },
    mixed: { id: 'mixed', label: 'Mixed / concurrent', desc: 'All intensities present every week, none dominant.' },
    lowhr: { id: 'lowhr', label: 'Aerobic-capped', desc: 'Everything under an aerobic heart-rate ceiling.' }
  };


  /* Race distances a method is suited to.
   * 3 = what it is built for · 2 = works well · 1 = usable with adjustment.
   * A distance left out is not what this method is for. */
  const DISTANCES = [
    { k: '800', label: '800 m', short: '800', note: 'Middle distance: speed and lactate tolerance dominate.' },
    { k: '1500', label: '1500 m / mile', short: '1500–mile', note: 'Where VO₂max and speed-endurance matter most.' },
    { k: '5k', label: '5 km', short: '5K', note: 'VO₂max-limited, but threshold decides how long you can hold it.' },
    { k: '10k', label: '10 km', short: '10K', note: 'The classic threshold-and-CV distance.' },
    { k: 'hm', label: 'Half marathon', short: 'HM', note: 'Threshold fitness and durability in roughly equal measure.' },
    { k: 'm', label: 'Marathon', short: 'Marathon', note: 'Durability, fuelling and race-pace specificity.' },
    { k: 'ultra', label: '50 km and beyond', short: 'Ultra', note: 'Time on feet, fuel tolerance, and legs that survive the descents.' },
    { k: 'trail', label: 'Trail / cross-country', short: 'Trail & XC', note: 'Terrain sets the effort; climbing and descending are trainable skills.' }
  ];
  const RATING = { 3: 'Built for it', 2: 'Works well', 1: 'Usable with adjustment' };
  /* Map the planner's race ids onto these keys. */
  const RACE_TO_DIST = { '5k': '5k', '10k': '10k', '15k': '10k', '10mi': 'hm', hm: 'hm', '30k': 'm', m: 'm', '50k': 'ultra', other: null };

  function suitability(method, distKey) {
    if (!method.dist || !distKey) return 0;
    return method.dist[distKey] || 0;
  }
  function bestDistances(method, min) {
    min = min || 3;
    return DISTANCES.filter((d) => (method.dist || {})[d.k] >= min);
  }

  const M = [];
  const add = (o) => { M.push(o); return o; };

  /* ================================================================== *
   * Sub-threshold family
   * ================================================================== */
  add({
    id: 'nsa_evergreen',
    dist: { '1500': 1, '5k': 3, '10k': 3, 'hm': 3, 'm': 2, 'trail': 1 },
    distNote: 'Built as a general engine for 5 km through the marathon. The rotating slot keeps some work above threshold in the month; for a marathon build, lengthen the long run rather than adding sessions.',
    name: 'NSA+ Evergreen (4-week rolling loop)',
    short: 'NSA+ Evergreen',
    tag: 'Recommended',
    family: 'Sub-threshold',
    tid: 'threshold',
    qualityDays: '3 per week, counting a hard long run',
    summary: 'Norwegian Singles with one swap a week. Every week has exactly three hard days: three sub-T sessions; or two plus a faster session; or two weekday sessions plus a long run that carries the third.',
    bestFor: 'Being permanently ready to race anything from 5 km to the marathon without ever entering a block.',
    research: 'This is this app\'s own hybrid, not a published plan. The base is Norwegian Singles as popularised by James Copeland (sirpoc), within the lactate-guided threshold model reviewed by Casado, Foster, Bakken & Tjelta (2023). The swaps follow the published rule that a faster session or a hard long run replaces a sub-T session and is never added on top. The 30/15 s VO₂max session comes from Rønnestad\'s studies of trained cyclists, so its benefit for runners is an extrapolation.',
    why: 'Three sub-T sessions a week is a complete method by itself, and a plateau is not proof that you need faster work: check consistency, pacing, sleep and load first. The swaps here are for runners who want some VO₂max, critical-velocity and race-pace work in every month, and accept fewer sub-T minutes in exchange.',
    variants: [
      { id: 'balanced', name: 'Balanced (default)', note: 'One week each of pure sub-T, VO₂max, sub-T long run, and CV plus marathon pace.' },
      { id: 'threshold_heavy', name: 'Threshold-heavy', note: 'Nothing above threshold. The third sub-T session moves into the long run two weeks in four.' },
      { id: 'speed_leaning', name: 'Speed-leaning', note: 'Every week swaps one sub-T session for VO₂max or CV work.' }
    ],
    cycleWeeks: 4,
    /* Three hard days a week is the limit in every variant, and a long run
     * with quality in it counts as one of them: it replaces a weekday session.
     * guardLong keeps hard sessions off the days either side of the long run
     * wherever the calendar allows. The swapped session is listed last so a
     * taper that drops a session drops that one first. */
    patternFor(i, o) {
      const v = (o && o.variant) || 'balanced';
      const S = 'subt_short', D = 'subt_med', L = 'subt_long';
      const easyLong = 'long_easy';
      const table = {
        balanced: [
          [[S, D, L], easyLong, 'Base week: three sub-T sessions and an easy long run. The most repeatable week of the four.'],
          [[S, D, 'vo2_short'], easyLong, 'Ceiling week: a VO₂max session replaces the third sub-T session. The long run stays easy.'],
          [[S, D], 'long_subt', 'Durability week: the third sub-T session moves into the long run.'],
          [[D, 'cv'], 'long_mp', 'Race-pace week: CV replaces one sub-T session and marathon pace in the long run replaces another.']
        ],
        threshold_heavy: [
          [[S, D, L], easyLong, 'Base week: three sub-T sessions and an easy long run.'],
          [[S, D, L], easyLong, 'The base week again, so you can compare the same sessions a week apart.'],
          [[S, D], 'long_subt', 'Durability week: the third sub-T session moves into the long run.'],
          [[S, D], 'long_mp', 'Race-pace week: marathon pace in the long run replaces the third sub-T session.']
        ],
        speed_leaning: [
          [[S, D, 'vo2_short'], easyLong, 'Short VO₂max intervals replace the third sub-T session.'],
          [[S, D, 'cv'], easyLong, 'Critical velocity replaces the third sub-T session.'],
          [[S, D, 'vo2_long'], easyLong, 'Longer VO₂max intervals replace the third sub-T session.'],
          [[D, 'cv'], 'long_mp', 'CV and a marathon-pace long run each replace a sub-T session.']
        ]
      };
      const w = (table[v] || table.balanced)[i];
      return {
        label: 'Week ' + (i + 1), q: w[0].slice(), long: w[1], easy: 'easy_strides', note: w[2], guardLong: true,
        longPrefer: w[1] === easyLong ? 'long_easy' : null
      };
    }
  });

  add({
    id: 'nsa_pure',
    dist: { '5k': 2, '10k': 3, 'hm': 3, 'm': 2, 'trail': 1 },
    distNote: 'Strongest at 10 km and the half, where threshold fitness is the limiter. Pure sub-T leaves 5 km a little blunt and gives the marathon no race-pace rehearsal.',
    name: 'Pure Norwegian Singles',
    short: 'Pure NSA',
    tag: 'Classic',
    family: 'Sub-threshold',
    tid: 'threshold',
    qualityDays: '3 per week',
    summary: 'Three sub-threshold single sessions a week — short, medium and long reps — strictly capped below LT2, with everything else easy and a long easy run at the weekend.',
    bestFor: 'Accumulating the most threshold volume you can absorb while staying able to run every day.',
    research: 'Marius Bakken\'s sub-threshold framework as popularised for single-session amateurs. Formalised as lactate-guided threshold interval training by Casado, Foster, Bakken & Tjelta (2023).',
    why: 'Each session is deliberately submaximal, which is exactly why you can do three of them a week. The adaptation comes from the weekly total, not from any one workout hurting.',
    variants: [
      { id: 'standard', name: 'Short / medium / long rotation', note: 'One of each rep length every week.' },
      { id: 'short_bias', name: 'Short-rep bias', note: 'Two short-rep sessions, one long — fastest sustainable sub-T speed.' },
      { id: 'long_bias', name: 'Long-rep bias', note: 'Two long-rep sessions — most quality minutes, slightly slower.' }
    ],
    cycleWeeks: 2,
    patternFor(i, o) {
      const v = (o && o.variant) || 'standard';
      const q = v === 'short_bias' ? ['subt_short', 'subt_short', 'subt_long']
        : v === 'long_bias' ? ['subt_long', 'subt_med', 'subt_long']
          : ['subt_short', 'subt_med', 'subt_long'];
      return {
        label: i === 0 ? 'Week A' : 'Week B',
        q: q, long: 'long_easy', longPrefer: 'long_easy', guardLong: true, easy: 'easy_strides',
        note: i === 0 ? 'Three sub-T singles and an easy long run.' : 'The same week again, so you can compare each session with the week before. The long run stays easy.'
      };
    }
  });

  add({
    id: 'norwegian_double',
    dist: { '1500': 2, '5k': 3, '10k': 3, 'hm': 3, 'm': 2 },
    distNote: 'The elite model for 1500 m through the half. For a marathon you still need race-pace work in the long run, which this does not provide on its own.',
    name: 'Norwegian Double Threshold',
    short: 'Double threshold',
    tag: 'Advanced',
    family: 'Sub-threshold',
    tid: 'threshold',
    qualityDays: '2 double days + 1 session',
    summary: 'Two double-threshold days a week: an easier morning session at the lower lactate target and a slightly faster evening session at the upper target, plus one short-power day and a long run.',
    bestFor: 'Runners already handling 80+ km a week on singles who want to raise weekly threshold volume further.',
    research: 'The Ingebrigtsen / Bakken model. Typical elite day: 5 × 6 min at ≈ 2.5 mmol/L in the morning, 10 × 1 km at ≈ 3.5 mmol/L in the evening, both deliberately below LT2.',
    why: 'Splitting the day lets you accumulate more sub-threshold minutes than one long session allows, because neither half ever becomes exhausting. The discipline is in the morning: run it too hard and the evening — and the point — is gone.',
    caution: 'Only worth attempting if you can genuinely run twice in a day and sleep properly. Start with one double day a week and keep both halves at the lower target for the first month.',
    variants: [
      { id: 'two_doubles', name: 'Two double days', note: 'The full model.' },
      { id: 'one_double', name: 'One double day + two singles', note: 'The sane entry point.' }
    ],
    cycleWeeks: 2,
    patternFor(i, o) {
      const v = (o && o.variant) || 'two_doubles';
      const dbl = { am: 'subt_double_am', pm: 'subt_double_pm' };
      const q = v === 'one_double' ? [dbl, 'subt_med', 'hill_short'] : [dbl, dbl, 'hill_short'];
      return {
        label: i === 0 ? 'Week A' : 'Week B',
        q: q, long: i === 0 ? 'long_easy' : 'long_subt', easy: 'easy',
        note: i === 0 ? 'Doubles plus short hill sprints for power; long run easy.' : 'Same doubles; sub-T blocks moved into the long run.'
      };
    }
  });

  add({
    id: 'lgtit',
    dist: { '1500': 2, '5k': 3, '10k': 3, 'hm': 3, 'm': 2 },
    distNote: 'The published research base sits at 5 km to half marathon. Marathon runners get the engine but not the specificity.',
    name: 'Lactate-Guided Threshold Intervals (LGTIT)',
    short: 'LGTIT',
    tag: 'Research model',
    family: 'Sub-threshold',
    tid: 'threshold',
    qualityDays: '3 per week, counting a hard long run',
    summary: 'The published form of the Norwegian model: high-volume low-intensity running with threshold intervals whose intensity is set by a lactate concentration rather than by pace, rotating across the 2.0–3.5 mmol band.',
    bestFor: 'Anyone with a lactate meter, or who wants the heart-rate and pace proxies the paper describes.',
    research: 'Casado A, Foster C, Bakken M, Tjelta LI. "Does Lactate-Guided Threshold Interval Training within a High-Volume Low-Intensity Approach Represent the Next Step in the Evolution of Distance Running Training?" (2023).',
    why: 'The paper\'s point is that the interval format lets you hit high absolute speeds — and so recruit plenty of motor units — while the metabolic intensity stays in the threshold zone. Pace is the output, not the target.',
    variants: [
      { id: 'low_band', name: 'Lower band (≈ 2.0–2.5 mmol)', note: 'Long reps, most volume, least fatigue.' },
      { id: 'full_band', name: 'Full band rotation', note: 'Rotate 2.0 → 3.5 mmol across the three sessions.' },
      { id: 'upper_band', name: 'Upper band (≈ 3.0–3.5 mmol)', note: 'Short reps near LT2 — sharper, less repeatable.' }
    ],
    cycleWeeks: 2,
    patternFor(i, o) {
      const v = (o && o.variant) || 'full_band';
      /* In week B the long run carries sub-T work, so it takes the place of
       * one weekday session. It covers the lower half of the band, so that is
       * the session it replaces where the variant has one to spare. */
      const a = v === 'low_band' ? ['subt_long', 'subt_long', 'subt_med']
        : v === 'upper_band' ? ['subt_short', 'subt_short', 'subt_med']
          : ['subt_long', 'subt_med', 'subt_short'];
      const q = i === 0 ? a : a.slice(1);
      return {
        label: i === 0 ? 'Week A' : 'Week B', q: q,
        long: i === 0 ? 'long_easy' : 'long_subt', longPrefer: i === 0 ? 'long_easy' : null, guardLong: true, easy: 'easy_strides',
        note: (i === 0 ? '' : 'The third session of the week is inside the long run. ') + 'Set each session by concentration, not by the watch. If lactate (or heart rate) climbs through the session, the pace was wrong.'
      };
    }
  });

  add({
    id: 'tjelta_subt',
    dist: { '5k': 2, '10k': 2, 'hm': 3, 'm': 3, 'trail': 2 },
    distNote: 'Particularly good for half and full marathon, and for anyone training in heat where flat pace targets break down.',
    name: 'Tjelta Sub-Threshold with Uphill Work',
    short: 'Tjelta sub-T',
    tag: 'Low-impact',
    family: 'Sub-threshold',
    tid: 'threshold',
    qualityDays: '3 per week, counting a hard long run',
    summary: 'A sub-threshold week in which one or two sessions are run uphill or on an inclined treadmill, reaching the same lactate target at a lower speed and a much lower impact load.',
    bestFor: 'High threshold volume with sore or injury-prone legs, and for training in heat where flat pace targets become unrealistic.',
    research: 'Leif Inge Tjelta\'s work on elite Norwegian distance training, where inclined treadmill threshold running is a staple; supported by controlled trials showing uphill interval training improves running economy and VO₂max.',
    why: 'Going uphill raises muscular and cardiac load while cutting ground-impact force. For a runner doing three threshold sessions a week, moving one of them onto a hill is the cheapest injury insurance available.',
    cycleWeeks: 2,
    patternFor(i) {
      return {
        label: i === 0 ? 'Week A' : 'Week B',
        /* The progressive long run in week B replaces the flat short-rep
         * session, which leaves both hill sessions in place. */
        q: i === 0 ? ['subt_med', 'subt_short', 'subt_long'] : ['subt_med', 'subt_long'],
        prefer: { subt_med: 'subt_m_hill', subt_long: i === 1 ? 'subt_l_hill' : null },
        long: i === 0 ? 'long_easy' : 'long_prog', longPrefer: i === 0 ? 'long_easy' : null, guardLong: true, easy: 'easy_strides',
        note: (i === 0 ? '' : 'The progressive long run replaces the short-rep session. ') + 'The hill version of each session is pre-selected; swap it for the flat version any time from the alternatives list.'
      };
    }
  });

  add({
    id: 'daniels_cruise',
    dist: { '5k': 2, '10k': 3, 'hm': 3, 'm': 2 },
    distNote: 'Threshold is the dominant quality at 10 km and the half, which is exactly what this trains.',
    name: 'Daniels Threshold / Cruise-Interval Model',
    short: 'Daniels cruise',
    tag: 'VDOT',
    family: 'Threshold',
    tid: 'threshold',
    qualityDays: '2 per week',
    summary: 'Two threshold sessions a week built from Daniels\' cruise intervals and continuous tempo runs at T pace, with strides inside the easy days and a long run at E pace.',
    bestFor: 'Runners who like a pace-anchored plan and want threshold volume without the Norwegian rep-counting.',
    research: 'Jack Daniels, Daniels\' Running Formula. T pace ≈ 88% of VDOT, the pace you could race for about an hour; cruise intervals break it into 5–15 min blocks with short jogs.',
    why: 'Daniels arrived at the same conclusion as the Norwegians from a different direction: threshold work gives the best return per unit of fatigue, and breaking it up lets you do more of it at the right pace.',
    cycleWeeks: 2,
    patternFor(i) {
      return {
        label: i === 0 ? 'Week A' : 'Week B',
        q: i === 0 ? ['subt_med', 'lt2_cont'] : ['lt2_cont', 'subt_long'],
        long: i === 0 ? 'long_easy' : 'long_prog', easy: 'easy_strides',
        note: i === 0 ? 'Cruise intervals midweek, continuous tempo later in the week.' : 'Continuous tempo first, long cruise reps second.'
      };
    }
  });

  /* ================================================================== *
   * Polarized / VO2max family
   * ================================================================== */
  add({
    id: 'seiler_polarized',
    dist: { '1500': 2, '5k': 3, '10k': 3, 'hm': 2, 'm': 1, 'trail': 1 },
    distNote: 'Best from 1500 m to 10 km, where VO₂max is the ceiling. For the marathon the hard days are less relevant than the long run.',
    name: 'Seiler 80/20 Polarized (4 × 8 min)',
    short: 'Seiler 80/20',
    tag: 'Classic polarized',
    family: 'Polarized',
    tid: 'polarized',
    qualityDays: '2 per week',
    summary: 'A genuinely bimodal week: around 80% of sessions strictly below LT1, and two hard aerobic sessions built on the 4 × 8 min interval, with almost nothing in the middle.',
    bestFor: 'Raising VO₂peak and stroke volume while keeping easy days properly easy.',
    research: 'Seiler et al. (Scand J Med Sci Sports, 2013) compared 4 × 4, 4 × 8 and 4 × 16 min at matched effort: 4 × 8 min produced the largest gains in VO₂peak and submaximal markers.',
    why: 'The polarized argument is that the middle zone costs nearly as much as hard work but delivers less of a signal. Note that the 2025 individual-participant network meta-analysis found no overall difference between polarized and pyramidal distributions — this is a defensible model, not a proven superior one.',
    variants: [
      { id: 'classic', name: '4 × 8 min + micro-intervals', note: 'One long-interval session, one micro-interval session.' },
      { id: 'double_long', name: 'Two long-interval sessions', note: 'Both hard days are 4 × 8 or 5 × 4.' }
    ],
    cycleWeeks: 2,
    patternFor(i, o) {
      const v = (o && o.variant) || 'classic';
      return {
        label: i === 0 ? 'Week A' : 'Week B',
        q: v === 'double_long' ? ['vo2_long', 'vo2_long'] : ['vo2_long', 'vo2_short'],
        prefer: { vo2_long: 'vo2_4x8' },
        long: 'long_easy', easy: 'easy',
        note: 'Easy days must be genuinely easy — below LT1, no exceptions. That is what makes two hard days a week survivable.'
      };
    }
  });

  add({
    id: 'ronnestad_micro',
    dist: { '1500': 2, '5k': 3, '10k': 3, 'hm': 2, 'm': 1 },
    distNote: 'A 5 km and 10 km model. Marathoners can use it to lift the ceiling, but not in the weeks that matter most.',
    name: 'Rønnestad Micro-Interval Focus (30/15)',
    short: 'Rønnestad 30/15',
    tag: 'High ROI',
    family: 'Polarized',
    tid: 'polarized',
    qualityDays: '2 per week',
    summary: 'Short-interval VO₂max work — 30 s on, 15 s off, in sets — paired with one long sub-threshold session, on an otherwise strictly easy week.',
    bestFor: 'Runners plateaued on threshold work who need the VO₂max ceiling lifted quickly.',
    research: 'Rønnestad and colleagues repeatedly found short intervals accumulate more time near VO₂max, with lower blood lactate and lower perceived effort, than longer intervals of matched duration.',
    why: 'The 15-second recoveries are too short for oxygen uptake to fall far, so you keep returning to near-maximal VO₂ without the pace ever becoming unmanageable. It feels much easier than 4 × 4 and does more.',
    cycleWeeks: 2,
    patternFor(i) {
      return {
        label: i === 0 ? 'Week A' : 'Week B',
        q: ['vo2_short', 'subt_long'],
        prefer: { vo2_short: i === 0 ? 'vo2_3015' : 'vo2_4015' },
        long: i === 0 ? 'long_easy' : 'long_prog', easy: 'easy_strides',
        note: 'Run the "on" portions by effort. The first set should feel comfortable; if it does not, the whole session will unravel by set three.'
      };
    }
  });

  add({
    id: 'billat_vvo2',
    dist: { '1500': 3, '5k': 3, '10k': 2, 'hm': 1 },
    distNote: 'vVO₂max is closest to 3 km–5 km race speed, so this is a middle-distance and 5 km method.',
    name: 'Billat vVO₂max 30/30',
    short: 'Billat 30/30',
    tag: 'VO₂max',
    family: 'Polarized',
    tid: 'polarized',
    qualityDays: '2 per week',
    summary: 'Véronique Billat\'s protocol: 30 s at the velocity that elicits VO₂max alternating with 30 s at half that speed, plus one continuous threshold run.',
    bestFor: '5 km and 10 km sharpness, and for calibrating what your true vVO₂max speed feels like.',
    research: 'Billat\'s intermittent work at vVO₂max showed that alternating 30 s on / 30 s off lets runners accumulate far more time at VO₂max than continuous running at the same velocity.',
    why: 'vVO₂max — roughly your 10-minute race speed — is a trainable variable in its own right, and 30/30 is the cheapest way to spend time there.',
    cycleWeeks: 2,
    patternFor(i) {
      return {
        label: i === 0 ? 'Week A' : 'Week B',
        q: ['vo2_short', 'lt2_cont'],
        prefer: { vo2_short: 'vo2_3030' },
        long: i === 0 ? 'long_prog' : 'long_easy', easy: 'easy_strides',
        note: 'The 30 s "on" is run at your vVO₂max pace — not faster. The app sets that from your selected pace model.'
      };
    }
  });

  add({
    id: 'polarized_hybrid',
    dist: { '1500': 2, '5k': 3, '10k': 3, 'hm': 3, 'm': 1 },
    distNote: 'Covers 5 km to the half well because it trains both the engine and the ceiling in two sessions.',
    name: 'Polarized / Sub-T Hybrid',
    short: 'Polarized hybrid',
    tag: '5K–HM',
    family: 'Hybrid',
    tid: 'pyramidal',
    qualityDays: '2–3 per week',
    summary: 'Strictly easy filler days with one VO₂max session, one extended sub-threshold session and, on alternate weeks, a critical-velocity day.',
    bestFor: 'Runners who want the Norwegian threshold engine and a real top end at the same time.',
    research: 'Combines Rønnestad\'s micro-intervals with the sub-threshold model, in a pyramidal distribution of the kind the 2025 Rosenblat network meta-analysis found statistically indistinguishable from polarized training.',
    why: 'Threshold work builds the engine; VO₂max work builds the roof. Two sessions a week, one of each, covers both without needing three hard days.',
    cycleWeeks: 2,
    patternFor(i) {
      return {
        label: i === 0 ? 'Week A' : 'Week B',
        q: i === 0 ? ['vo2_short', 'subt_long'] : ['vo2_short', 'subt_long', 'cv'],
        long: i === 0 ? 'long_easy' : 'long_prog', easy: 'easy_strides',
        note: i === 0 ? 'Two quality days only. Use the extra easy day.' : 'Three quality days; keep the CV session controlled, not a race.'
      };
    }
  });

  add({
    id: 'hiit_rotation',
    dist: { '1500': 2, '5k': 3, '10k': 3, 'hm': 2, 'm': 1 },
    distNote: 'Rotation suits track and road racing from 1500 m to 10 km. Too little specific endurance for a marathon.',
    name: 'HIIT Format Rotation',
    short: 'HIIT rotation',
    tag: 'Variety',
    family: 'Polarized',
    tid: 'polarized',
    qualityDays: '2 per week',
    summary: 'Deliberately rotates the interval format every week — long intervals, short intervals, repetition speed, then over/unders — so no single format is ever repeated long enough to stop working.',
    bestFor: 'Runners who stale quickly on one session type, and for keeping all high-intensity qualities live year-round.',
    research: 'Follows the Buchheit & Laursen framing of high-intensity interval training as a set of distinct "weapons", each loading a different combination of aerobic, anaerobic and neuromuscular strain.',
    why: 'Each interval format stresses a different mix of systems. Rotating them keeps adaptation from flattening and keeps the week interesting enough to actually do.',
    cycleWeeks: 4,
    patternFor(i) {
      const rot = [
        { q: ['vo2_long', 'subt_med'], note: 'Long intervals: maximum time at VO₂max.' },
        { q: ['vo2_short', 'subt_long'], note: 'Short intervals: same cardiac stimulus, far lower perceived cost.' },
        { q: ['rep_speed', 'subt_med'], note: 'Repetition speed: economy and mechanics, full recoveries.' },
        { q: ['over_under', 'cv'], note: 'Over/unders and CV: lactate clearance and aerobic power.' }
      ][i];
      return { label: 'Week ' + (i + 1), q: rot.q, long: i % 2 === 0 ? 'long_easy' : 'long_prog', easy: 'easy_strides', note: rot.note };
    }
  });

  /* ================================================================== *
   * Pyramidal / multi-pace family
   * ================================================================== */
  add({
    id: 'daniels_2q',
    dist: { '1500': 2, '5k': 3, '10k': 3, 'hm': 3, 'm': 2 },
    distNote: 'Deliberately distance-agnostic: the four-week rotation touches every pace, so it travels from 1500 m to the marathon.',
    name: 'Daniels 2Q (rotating E / M / T / I / R)',
    short: 'Daniels 2Q',
    tag: 'VDOT classic',
    family: 'Multi-pace',
    tid: 'pyramidal',
    qualityDays: '2 per week',
    summary: 'Two quality sessions a week that rotate systematically through interval (I), repetition (R), threshold (T) and marathon-pace (M) work, with everything else at E pace.',
    bestFor: 'Balanced progress across every distance, and a plan that never leaves a system untrained for long.',
    research: 'Jack Daniels, Daniels\' Running Formula (4th ed.), 2Q structure. Paces come from VDOT, which this app computes with the V.O2 formulas.',
    why: 'Daniels\' insight was that each pace has a specific adaptation and a specific weekly dose. Two quality days rotating through four paces hits all of them inside a month.',
    cycleWeeks: 4,
    patternFor(i) {
      const rot = [
        { q: ['vo2_long', 'subt_med'], note: 'I-pace intervals plus cruise intervals.' },
        { q: ['rep_speed', 'lt2_cont'], note: 'R-pace repetitions plus a continuous tempo.' },
        { q: ['subt_med', 'mp_tempo'], note: 'Cruise intervals plus marathon-pace work.' },
        { q: ['vo2_long', 'subt_long'], note: 'Intervals plus long cruise reps.' }
      ][i];
      return { label: 'Week ' + (i + 1), q: rot.q, long: i === 2 ? 'long_mp' : i % 2 === 0 ? 'long_easy' : 'long_prog', easy: 'easy_strides', note: rot.note };
    }
  });

  add({
    id: 'tinman_cv',
    dist: { '1500': 2, '5k': 3, '10k': 3, 'hm': 3, 'm': 2 },
    distNote: 'CV sits closest to 10 km race speed, making this strongest from 5 km to the half.',
    name: 'Tinman Critical Velocity System',
    short: 'Tinman CV',
    tag: 'CV + 200s',
    family: 'Multi-pace',
    tid: 'pyramidal',
    qualityDays: '2 per week + progressive long run',
    summary: 'Critical velocity as the main quality intensity, fast 200 m reps for mechanics, a Tinman tempo, and a progressive long run.',
    bestFor: '5 km to half marathon, with a far better fatigue profile than VO₂max-centred training.',
    research: 'Tom "Tinman" Schwartz\'s CV framework. CV sits around 90% of VO₂max — roughly a 30-minute race effort — chosen explicitly for its stimulus-to-fatigue ratio.',
    why: 'CV is fast enough to drive aerobic power but controlled enough to repeat twice a week. The 200s cost almost nothing and stop the legs from forgetting how to turn over.',
    cycleWeeks: 2,
    patternFor(i) {
      return {
        label: i === 0 ? 'Week A' : 'Week B',
        q: i === 0 ? ['cv', 'lt2_cont'] : ['cv', 'subt_med'],
        prefer: { cv: i === 0 ? 'cv_cont_tempo_200' : 'cv_6x1k', lt2_cont: 'lt2_cont_40_prog' },
        long: 'long_prog', easy: 'easy_strides',
        note: 'Keep the CV reps honest: this intensity only works if you finish feeling you could have done two more.'
      };
    }
  });

  add({
    id: 'pfitz_endurance',
    dist: { '10k': 2, 'hm': 3, 'm': 3, 'ultra': 1 },
    distNote: 'Written for the half and the marathon. The midweek medium-long run is what makes it work and what makes it demanding.',
    name: 'Pfitzinger Threshold & Endurance',
    short: 'Pfitzinger LT + MLR',
    tag: 'HM / marathon',
    family: 'Endurance',
    tid: 'pyramidal',
    qualityDays: '1 LT + 1 medium-long + 1 long',
    summary: 'A continuous lactate-threshold run, a midweek medium-long run of around 75–100 minutes, and an endurance long run that often finishes at marathon pace.',
    bestFor: 'Half marathon and marathon: deep aerobic durability and glycogen economy.',
    research: 'Pete Pfitzinger & Scott Douglas, Advanced Marathoning and Faster Road Racing. LT pace is defined as roughly 15 km to half-marathon race pace.',
    why: 'Pfitzinger\'s distinguishing feature is the midweek medium-long run. It is the cheapest way to raise weekly aerobic load without adding another hard session.',
    cycleWeeks: 2,
    patternFor(i) {
      return {
        label: i === 0 ? 'Week A' : 'Week B',
        q: i === 0 ? ['lt2_cont', 'long_easy'] : ['lt2_cont', 'long_easy', 'mp_tempo'],
        mediumLong: true,
        long: i === 0 ? 'long_prog' : 'long_mp', easy: 'easy_strides',
        note: i === 0 ? 'One threshold run plus a midweek medium-long run.' : 'Adds marathon-pace work; the long run carries MP too, so watch total load.'
      };
    }
  });

  add({
    id: 'hansons_sos',
    dist: { '10k': 1, 'hm': 3, 'm': 3, 'ultra': 1 },
    distNote: 'A marathon method first and foremost; the half works too. Short-distance racers will find the long run too slow and the speed work too sparse.',
    name: 'Hansons Cumulative Fatigue (SOS)',
    short: 'Hansons SOS',
    tag: 'Cumulative fatigue',
    family: 'Endurance',
    tid: 'pyramidal',
    qualityDays: '2 SOS + steady long run',
    summary: 'Stress spread evenly across six days using "Something of Substance" sessions: midweek speed or strength intervals, a dedicated marathon-pace tempo, and a steady long run run on legs that are never fully fresh.',
    bestFor: 'Marathoners who would rather train consistently than survive three-hour Sunday epics.',
    research: 'Keith and Kevin Hanson with Luke Humphrey; the cumulative-fatigue model behind the Hansons Marathon Method.',
    why: 'The point of the method is that the long run is not meant to be run fresh. Simulating the last 16 miles of a marathon is more useful than simulating the first 20.',
    cycleWeeks: 2,
    patternFor(i) {
      return {
        label: i === 0 ? 'Week A' : 'Week B',
        q: i === 0 ? ['vo2_long', 'mp_tempo'] : ['subt_short', 'mp_tempo'],
        long: 'long_easy',
        longStyle: 'steady', easy: 'easy',
        note: i === 0 ? 'Speed SOS plus the marathon-pace tempo.' : 'Strength SOS (slightly faster than MP) plus the tempo.'
      };
    }
  });

  add({
    id: 'mcmillan_allround',
    dist: { '1500': 2, '5k': 3, '10k': 3, 'hm': 3, 'm': 2 },
    distNote: 'Designed not to specialise, so it fits anyone racing several distances in a season.',
    name: 'McMillan All-Round Rotation',
    short: 'McMillan all-round',
    tag: 'Balanced',
    family: 'Multi-pace',
    tid: 'pyramidal',
    qualityDays: '2 per week',
    summary: 'Rotates Greg McMillan\'s four training categories — endurance, stamina, speed and sprint — so each is touched inside every two-week cycle.',
    bestFor: 'Runners who race several distances a year and do not want to specialise.',
    research: 'Greg McMillan\'s endurance / stamina / speed / sprint framework; this app derives the paces from the McMillan calculator itself.',
    why: 'McMillan\'s categories map cleanly onto distinct adaptations. Rotating them means you are never more than a fortnight from having trained any of them.',
    cycleWeeks: 4,
    patternFor(i) {
      const rot = [
        { q: ['subt_med', 'cv'], note: 'Stamina week: cruise intervals plus a CV session.' },
        { q: ['vo2_long', 'subt_long'], note: 'Speed week: VO₂max intervals plus long cruise reps.' },
        { q: ['over_under', 'subt_med'], note: 'Stamina week: steady-state and tempo-interval work.' },
        { q: ['rep_speed', 'subt_short'], note: 'Sprint week: short fast reps plus a sub-T session.' }
      ][i];
      return { label: 'Week ' + (i + 1), q: rot.q, long: i % 2 === 0 ? 'long_prog' : 'long_easy', easy: 'easy_strides', note: rot.note };
    }
  });

  add({
    id: 'pyramidal_classic',
    dist: { '1500': 2, '5k': 3, '10k': 3, 'hm': 3, 'm': 2, 'trail': 1 },
    distNote: 'The safest default across the whole road-racing range, which is roughly why most elites are observed training this way.',
    name: 'Classic Pyramidal Distribution',
    short: 'Pyramidal',
    tag: 'Evidence-led',
    family: 'Distribution model',
    tid: 'pyramidal',
    qualityDays: '2–3 per week',
    summary: 'Volume stacked as a pyramid: a large easy base, a substantial block of threshold work, and a small, deliberate amount above threshold each week.',
    bestFor: 'A defensible default for almost anyone, and the distribution most elite distance runners are actually observed to use.',
    research: 'Descriptive studies of elite endurance athletes most often report a pyramidal rather than polarized distribution; the 2025 Rosenblat network meta-analysis of individual participant data found no significant difference in VO₂max or time-trial gains between the two.',
    why: 'If polarized and pyramidal give the same results, pyramidal is the easier one to live with: the threshold block is repeatable, and only a small slice of the week is genuinely hard.',
    cycleWeeks: 3,
    patternFor(i) {
      const rot = [
        { q: ['subt_med', 'subt_long', 'vo2_short'], note: 'Two threshold sessions, one short VO₂max session.' },
        { q: ['subt_short', 'lt2_cont'], note: 'Threshold only — the base of the pyramid widens.' },
        { q: ['subt_med', 'cv', 'subt_long'], note: 'Threshold plus one CV day at the apex.' }
      ][i];
      return { label: 'Week ' + (i + 1), q: rot.q, long: i === 1 ? 'long_prog' : 'long_easy', easy: 'easy_strides', note: rot.note };
    }
  });

  /* ================================================================== *
   * Race-pace / specific
   * ================================================================== */
  add({
    id: 'canova_specific',
    dist: { '10k': 2, 'hm': 3, 'm': 3, 'ultra': 1 },
    distNote: 'Everything is defined relative to goal race pace, so it is only as good as your goal. Built for the half and the marathon.',
    name: 'Canova Percentage-Based Specific Work',
    short: 'Canova specific',
    tag: 'Marathon',
    family: 'Race-specific',
    tid: 'mixed',
    qualityDays: '2 per week + specific long run',
    summary: 'Everything is prescribed as a percentage of goal race pace: alternations around race pace, "special" work at 90% and 105–110% of it, and a long run carrying substantial race-pace volume.',
    bestFor: 'Marathon and half marathon, for runners who want the work to look like the race.',
    research: 'Renato Canova\'s four categories — regeneration, fundamental, special and specific — with specific work at 95–105% of race pace and alternations as the signature session.',
    why: 'Canova\'s argument is that adaptation is specific, so the most important training is the training conducted at the speed of the race you want to run. Everything else exists to support it.',
    variants: [
      { id: 'alternations', name: 'Alternations focus', note: 'Kilometre on / kilometre off around race pace.' },
      { id: 'special_block', name: 'Special-block flavour', note: 'Race-pace volume concentrated into the long run.' }
    ],
    cycleWeeks: 2,
    patternFor(i, o) {
      const v = (o && o.variant) || 'alternations';
      return {
        label: i === 0 ? 'Week A' : 'Week B',
        q: v === 'special_block' ? ['subt_med', 'mp_tempo'] : ['over_under', 'mp_tempo'],
        prefer: { over_under: 'ou_km_alt', mp_tempo: i === 0 ? 'mp_subt_sandwich' : 'mp_prog_to_hm' },
        long: i === 0 ? 'long_mp' : 'long_prog', easy: 'easy_strides',
        note: 'Set your goal race pace in the settings; the marathon-pace zone drives every percentage here.'
      };
    }
  });

  add({
    id: 'magness_overunder',
    dist: { '5k': 2, '10k': 3, 'hm': 3, 'm': 2 },
    distNote: 'Over/unders are closest to the demand of a hard 10 km or half, where you repeatedly drift above threshold and have to clear it.',
    name: 'Magness Lactate-Shuttle Over/Unders',
    short: 'Over/under',
    tag: 'Lactate shuttle',
    family: 'Race-specific',
    tid: 'mixed',
    qualityDays: '2 per week',
    summary: 'Over/under alternations as the main weekly session, paired with a critical-velocity day and alternating easy and durability long runs.',
    bestFor: 'Breaking monotony while training lactate clearance directly at near-race speeds.',
    research: 'Steve Magness on multi-pace concurrent training, and Canova\'s alternation work; the mechanism is MCT1/MCT4 lactate transport rather than any "flushing" of lactate.',
    why: 'Running above threshold then clearing it while still moving fast is a different skill from holding a steady threshold pace, and it is the skill a hard half marathon actually demands.',
    cycleWeeks: 2,
    patternFor(i) {
      return {
        label: i === 0 ? 'Week A' : 'Week B',
        q: ['over_under', 'cv'],
        prefer: { over_under: i === 0 ? 'ou_6x_2over_2under' : 'ou_4x_3over_3under' },
        long: i === 0 ? 'long_easy' : 'long_subt', easy: 'easy_strides',
        note: 'The float is not a recovery. If it drops to a jog the session has become ordinary intervals.'
      };
    }
  });

  add({
    id: 'hudson_adaptive',
    dist: { '1500': 2, '5k': 3, '10k': 3, 'hm': 2, 'm': 2, 'trail': 2 },
    distNote: 'Low-dose exposure to everything means no distance is ever far away. Good for a season with several different races in it.',
    name: 'Hudson Adaptive Running',
    short: 'Hudson adaptive',
    tag: 'Flexible',
    family: 'Mixed',
    tid: 'mixed',
    qualityDays: '2–3 per week',
    summary: 'Hill sprints and strides in every week as non-negotiables, with the quality sessions rotating between hills, fartlek, tempo and specific endurance depending on the week.',
    bestFor: 'Runners who want structure without rigidity, and anyone whose week changes week to week.',
    research: 'Brad Hudson & Matt Fitzgerald, Run Faster. Built on frequent low-dose exposure to many stimuli rather than concentrated blocks.',
    why: 'Hudson\'s model keeps every quality alive with small doses, so you are never more than a week from any kind of fitness — which is exactly what a non-periodized runner wants.',
    cycleWeeks: 3,
    patternFor(i) {
      const rot = [
        { q: ['hill_long', 'subt_med'], note: 'Hill reps for strength plus a threshold session.' },
        { q: ['fartlek', 'cv'], note: 'Fartlek plus a CV day.' },
        { q: ['vo2_short', 'mp_tempo'], note: 'Short intervals plus specific endurance at race pace.' }
      ][i];
      return { label: 'Week ' + (i + 1), q: rot.q, long: i === 2 ? 'long_prog' : 'long_easy', easy: 'easy_strides', hillSprints: true, note: rot.note + ' Hill sprints go on an easy day every week.' };
    }
  });

  /* ================================================================== *
   * Aerobic / economy family
   * ================================================================== */
  add({
    id: 'lydiard_evergreen',
    dist: { '5k': 1, '10k': 2, 'hm': 2, 'm': 3, 'ultra': 2, 'trail': 3 },
    distNote: 'Aerobic and strength development without sharpening, which suits the marathon, trail and ultra far better than a fast 5 km.',
    name: 'Lydiard Aerobic Model (evergreen form)',
    short: 'Lydiard',
    tag: 'Aerobic base',
    family: 'Aerobic',
    tid: 'pyramidal',
    qualityDays: '1 fartlek + 1 hill circuit',
    summary: 'High aerobic volume with strong steady runs, one relaxed fartlek a week, a hill circuit for elastic strength, and a long aerobic run — Lydiard\'s base and hill phases rolled into a repeating week rather than a sequence.',
    bestFor: 'Building the largest aerobic engine you can, and for runners who do not want to race sharp all year.',
    research: 'Arthur Lydiard\'s system: aerobic conditioning, hill resistance, anaerobic development and coordination. This is a non-periodized rendering that holds the first two phases permanently.',
    why: 'Lydiard\'s own view was that aerobic development is effectively unlimited and that the sharpening phases are short. For a runner who never peaks, living in base-plus-hills is the logical place to be.',
    caution: 'Deliberately leaves out the anaerobic and coordination phases. Expect to be strong and durable but a little blunt over 5 km until you add a few weeks of faster work before a target race.',
    cycleWeeks: 2,
    patternFor(i) {
      return {
        label: i === 0 ? 'Week A' : 'Week B',
        q: i === 0 ? ['fartlek', 'hill_long'] : ['fartlek', 'hill_long', 'subt_long'],
        prefer: { fartlek: 'fart_lydiard', hill_long: 'hill_circuit' },
        long: i === 0 ? 'long_hilly' : 'long_easy', easy: 'easy_strides',
        note: i === 0 ? 'Fartlek by feel and the hill circuit. Nothing on the track.' : 'Adds one steady sub-T session — Lydiard\'s "strong" aerobic run.'
      };
    }
  });

  add({
    id: 'lok_eim',
    dist: { '1500': 2, '5k': 3, '10k': 3, 'hm': 2, 'm': 1 },
    distNote: 'Preserves stride quality at speed, which matters most from 1500 m to 10 km. Marathoners will need more continuous running than this provides.',
    name: 'Klaas Lok Easy Interval Method',
    short: 'Easy Interval Method',
    tag: 'Souplesse',
    family: 'Aerobic intervals',
    tid: 'mixed',
    qualityDays: '4–5 aerobic interval days',
    summary: 'Replaces slow steady running with frequent relaxed intervals — 200 m, 400 m, 600 m and 1000 m — separated by generous walk or jog recoveries, plus a light fartlek long run.',
    bestFor: 'Runners who find steady easy running leaves them shuffling, and who want mechanics that stay sharp at every pace.',
    research: 'Herman Verheul and Klaas Lok, The Easy Interval Method ("Souplessemethode").',
    why: 'The claim is that running quickly but briefly, with real recovery, develops aerobic fitness while preserving stride quality — whereas long slow running trains you to run with a long slow stride.',
    cycleWeeks: 2,
    patternFor(i) {
      return {
        label: i === 0 ? 'Week A' : 'Week B',
        q: i === 0 ? ['eim_short', 'eim_long', 'eim_short'] : ['eim_long', 'eim_short', 'eim_long'],
        long: 'long_easy',
        longStyle: 'fartlek', easy: 'easy',
        note: 'Nothing here should feel hard. If a session feels like a workout, the reps were too fast or the recoveries too short.'
      };
    }
  });

  add({
    id: 'fartlek_system',
    dist: { '1500': 2, '5k': 3, '10k': 3, 'hm': 2, 'm': 1, 'trail': 3 },
    distNote: 'No track, no measured loop, terrain-friendly — which makes it a natural fit for cross-country and trail as well as 5 km and 10 km.',
    name: 'Fartlek System (Mona / Jono / pyramid / free)',
    short: 'Fartlek system',
    tag: 'No track needed',
    family: 'Mixed',
    tid: 'mixed',
    qualityDays: '2 per week',
    summary: 'Two fartlek sessions a week, rotating through the Mona ladder, the Jono 3-on/2-float, a pyramid fartlek and unstructured speed play, with a sub-threshold session as the constant.',
    bestFor: 'Runners with no track, no measured loop, or no appetite for counting reps.',
    research: 'Gösta Holmér\'s original fartlek, Chris Wardlaw\'s Mona fartlek for Steve Moneghetti (2 × 90 s, 4 × 60 s, 4 × 30 s, 4 × 15 s with equal fast floats), and the Jono fartlek.',
    why: 'Fartlek covers threshold through 1500 m speed inside one session, and the float recoveries make it an over/under session whether you intended that or not.',
    cycleWeeks: 4,
    patternFor(i) {
      const pref = ['fart_mona', 'fart_jono', 'fart_1_2_3', 'fart_hills_mixed'][i];
      return {
        label: 'Week ' + (i + 1),
        q: ['fartlek', 'subt_med'],
        prefer: { fartlek: pref },
        long: i % 2 === 0 ? 'long_easy' : 'long_prog', easy: 'easy_strides',
        note: 'This week\'s fartlek is pre-selected; all four are interchangeable from the alternatives list.'
      };
    }
  });

  add({
    id: 'maf_base',
    dist: { '10k': 1, 'hm': 1, 'm': 2, 'ultra': 3, 'trail': 2 },
    distNote: 'Low-intensity by design. Genuinely useful for ultras and for rebuilding, actively unhelpful for racing short.',
    name: 'Maffetone MAF Aerobic Base',
    short: 'MAF low-HR',
    tag: 'Aerobic cap',
    family: 'Aerobic',
    tid: 'lowhr',
    qualityDays: 'None — strides only',
    summary: 'Every run capped below an aerobic heart-rate ceiling, with short strides the only fast running. Progress is measured by the pace you can hold at that heart rate, not by workouts.',
    bestFor: 'Returning from illness or overtraining, running through severe heat, or a deliberate low-stress period.',
    research: 'Philip Maffetone\'s maximum aerobic function method. The classic ceiling is 180 minus age, adjusted for training history; this app uses your easy-zone cap, which is anchored to LTHR instead.',
    why: 'No intensity means no interference and almost no injury risk. The cost is that the top end fades: this is a holding pattern or a rebuild, not a way to race well.',
    caution: 'Do not stay here for months if you want to race. Expect 5 km fitness to drift down after about six weeks with no faster work.',
    cycleWeeks: 1,
    patternFor() {
      return {
        label: 'Every week', q: [], long: 'maf_run', longPrefer: 'maf_long', easy: 'maf_run',
        easyPrefer: 'maf_run', strides: true,
        note: 'The heart-rate cap is absolute. Walk the hills if you have to — that is the method working, not failing.'
      };
    }
  });

  add({
    id: 'durability_first',
    dist: { '10k': 1, 'hm': 3, 'm': 3, 'ultra': 3 },
    distNote: 'Aimed squarely at the back half of long races. Of little use for anything under about an hour.',
    name: 'Durability-First Model',
    short: 'Durability-first',
    tag: 'Research-led',
    family: 'Durability',
    tid: 'pyramidal',
    qualityDays: '2 per week, both on pre-fatigued legs',
    summary: 'Two long-ish runs a week with the quality deliberately placed late in them, so every hard effort is produced on legs that are already tired.',
    bestFor: 'Marathon and half marathon, and anyone whose pace falls apart in the last quarter of a race.',
    research: 'Built on the 2025 durability literature: decoupling of heart rate from pace predicts marathon performance, and in an 82,000-runner analysis the most durable third reached measurable deterioration roughly 14 km later than the least durable third. Regular long runs are associated with better preservation of running economy and neuromuscular function under fatigue.',
    why: 'Fresh-legs fitness and late-race fitness are different things, and only one of them decides a marathon. If durability is the trainable variable, training it directly beats hoping it appears.',
    cycleWeeks: 2,
    patternFor(i) {
      return {
        label: i === 0 ? 'Week A' : 'Week B',
        q: i === 0 ? ['long_subt', 'subt_med'] : ['long_mp', 'subt_short'],
        mediumLong: true,
        long: i === 0 ? 'long_prog' : 'long_mp', easy: 'easy_strides',
        note: i === 0 ? 'Midweek medium-long run carries the sub-T blocks; weekend long run is progressive.' : 'Midweek medium-long run carries MP blocks; the weekend run does too — this is the heavier of the two weeks.'
      };
    }
  });

  add({
    id: 'threshold_strength',
    dist: { '5k': 2, '10k': 3, 'hm': 3, 'm': 3, 'trail': 2 },
    distNote: 'Economy gains show up most at faster running speeds and over longer races, so this suits 10 km through the marathon.',
    name: 'Threshold + Concurrent Strength',
    short: 'Threshold + strength',
    tag: 'Economy',
    family: 'Concurrent',
    tid: 'threshold',
    qualityDays: '2 sub-T + 2 strength',
    summary: 'A two-session sub-threshold backbone plus two structured gym sessions — heavy lower-body lifting and plyometrics — placed so they never compete with the running.',
    bestFor: 'Runners whose aerobic fitness has plateaued and whose limiter is running economy or injury resilience.',
    research: 'Strength training with high loads (≥ 80% 1RM) improves running economy in meta-analysis, with larger effects at faster running speeds and in programmes lasting 10–14 weeks. Combining heavy loads with plyometrics outperforms either alone.',
    why: 'Economy is the one determinant of performance that aerobic training barely touches once you are well trained. Heavy lifting moves it, costs two hours a week and does not interfere if you keep it off the easy days before quality.',
    cycleWeeks: 2,
    patternFor(i) {
      return {
        label: i === 0 ? 'Week A' : 'Week B',
        q: i === 0 ? ['subt_med', 'subt_long'] : ['subt_short', 'cv'],
        long: i === 0 ? 'long_easy' : 'long_prog', easy: 'easy_strides',
        forceStrength: true,
        note: 'Heavy lifting goes straight after a quality run, never the day before one. Plyometrics attach to an easy day.'
      };
    }
  });

  add({
    id: 'subt_plus_strides',
    dist: { '5k': 2, '10k': 3, 'hm': 3, 'm': 2 },
    distNote: 'A maintenance plan for 10 km and the half. It will hold fitness almost anywhere, but it builds fastest in that range.',
    name: 'Minimalist Sub-T + Strides',
    short: 'Minimalist sub-T',
    tag: 'Low fuss',
    family: 'Sub-threshold',
    tid: 'threshold',
    qualityDays: '2 per week',
    summary: 'Two sub-threshold sessions, strides on two easy days, one long run, and nothing else. The smallest plan that still covers threshold, speed and durability.',
    bestFor: 'Busy periods, hot seasons, and anyone who keeps over-reaching on three-quality weeks.',
    research: 'A reduced-dose version of the sub-threshold model; the taper literature shows frequency and intensity, not volume, are what must be preserved when load has to come down.',
    why: 'Two quality sessions a week is enough to hold threshold fitness almost indefinitely. This is the plan to switch to when life gets in the way, rather than abandoning structure entirely.',
    cycleWeeks: 2,
    patternFor(i) {
      return {
        label: i === 0 ? 'Week A' : 'Week B',
        q: i === 0 ? ['subt_short', 'subt_long'] : ['subt_med', 'subt_long'],
        long: 'long_easy', easy: 'easy_strides',
        note: 'Deliberately leaves a spare day. Use it, do not fill it.'
      };
    }
  });

  add({
    id: 'cross_country',
    dist: { '5k': 2, '10k': 2, 'hm': 2, 'm': 1, 'ultra': 2, 'trail': 3 },
    distNote: 'Terrain-led, so it transfers directly to cross-country and trail racing and only indirectly to road times.',
    name: 'Cross-Country / Hill-Strength Week',
    short: 'Cross-country',
    tag: 'Terrain',
    family: 'Mixed',
    tid: 'pyramidal',
    qualityDays: '2–3 per week',
    summary: 'Quality run on terrain rather than pace: hill reps, hilly fartlek and sub-threshold work on rolling ground, with the long run over hills.',
    bestFor: 'Trail and cross-country racing, and for building strength when flat pace targets are unachievable in heat or humidity.',
    research: 'Uphill interval training has controlled-trial support for improving VO₂max, velocity at VO₂max and running economy, at lower impact loads than flat intervals.',
    why: 'Terrain is a pacing device. On hills the effort regulates itself, which makes this a good model for anyone who habitually runs their easy days too fast and their hard days too slow.',
    cycleWeeks: 2,
    patternFor(i) {
      return {
        label: i === 0 ? 'Week A' : 'Week B',
        q: i === 0 ? ['hill_long', 'subt_med', 'hill_short'] : ['fartlek', 'subt_long'],
        prefer: { subt_med: 'subt_m_hill', fartlek: 'fart_hills_mixed', subt_long: 'subt_l_hill' },
        long: 'long_hilly', easy: 'easy_strides',
        note: 'Everything by heart rate and feel. Pace on hills is not comparable to pace on the flat.'
      };
    }
  });


  /* ================================================================== *
   * Middle distance & track
   * ================================================================== */
  add({
    id: 'horwill_five_pace',
    name: 'Horwill Five-Pace / Multi-Tier System',
    dist: { '800': 3, '1500': 3, '5k': 3, '10k': 2, 'm': 1 },
    distNote: 'Built for the track: 800 m to 5 km, with 10 km workable. Horwill himself extended the logic to the marathon — his argument was that a marathon is improved by improving the 10 km, which is improved by improving the 3 km.',
    short: 'Horwill five-pace',
    tag: 'Track',
    family: 'Middle distance',
    tid: 'mixed',
    qualityDays: '3 per week, five paces per 14 days',
    summary: 'Over a 14-day cycle you run quality sessions at five paces: your goal race pace, the two adjacent paces faster, and the two adjacent paces slower. Nothing is ever left untrained for more than a fortnight.',
    bestFor: 'Track racing from 800 m to 5 km, and anyone who races several distances in one season.',
    research: 'Frank Horwill MBE, founder of the British Milers’ Club, formulated the Five Pace (or multi-tier) theory in the 1970s. Peter Coe used it for Sebastian Coe and called it "all embracing". Horwill’s companion "four-second rule" holds that pace slows by roughly four seconds per 400 m for men, five for women, with each step up in race distance.',
    why: 'Horwill’s reasoning was pragmatic rather than physiological: a good 3 km time makes a good 5 km possible, and a good 5 km makes a good 10 km possible — so you train the neighbouring distances deliberately, not accidentally.',
    caution: 'The four-second rule was derived from athletes much faster than most of us; the gaps between paces widen as you get slower. Use the app’s calculated zones rather than four seconds a lap.',
    variants: [
      { id: 'mid', name: 'Centred on 1500 m', note: 'Paces from 800 m to 5 km.' },
      { id: 'five', name: 'Centred on 5 km', note: 'Paces from 1500 m to half marathon.' },
      { id: 'ten', name: 'Centred on 10 km', note: 'Paces from 3 km to marathon.' }
    ],
    cycleWeeks: 2,
    patternFor(i, o) {
      const v = (o && o.variant) || 'five';
      const sets = {
        mid: [['rep_speed', 'vo2_long', 'cv'], ['special_endurance', 'vo2_short', 'subt_med']],
        five: [['vo2_long', 'cv', 'subt_med'], ['rep_speed', 'vo2_short', 'subt_long']],
        ten: [['cv', 'subt_med', 'mp_tempo'], ['vo2_long', 'subt_long', 'subt_short']]
      }[v];
      return {
        label: i === 0 ? 'Week A — three of the five paces' : 'Week B — the other two, plus a repeat',
        q: sets[i], long: i === 0 ? 'long_easy' : 'long_prog', easy: 'easy_strides',
        note: 'Across the fortnight you will have run all five paces. Resist the urge to drop the two slowest — they are what make the fast ones repeatable.'
      };
    }
  });

  add({
    id: 'igloi_sets',
    name: 'Iglói Short-Interval Set System',
    dist: { '800': 2, '1500': 3, '5k': 3, '10k': 2 },
    distNote: 'A 1500 m to 5 km system. The reps are short and the volume is high, which builds aerobic capacity without ever training the continuous rhythm a half marathon asks for.',
    short: 'Iglói sets',
    tag: 'Historic',
    family: 'Middle distance',
    tid: 'mixed',
    qualityDays: '3–4 interval days per week',
    summary: 'Almost all running is done as short intervals grouped into sets — 100 m to 400 m — with active jog recoveries and "clearing" sets between the harder ones. Effort is called by feel (fresh, good, hard), never by a stopwatch target.',
    bestFor: 'Runners who want high aerobic volume without the mechanical staleness of long steady running, and anyone racing 1500 m to 5 km.',
    research: 'Mihály Iglói coached athletes to 27 world records from 1500 m to 10,000 m, including Bob Schul (Olympic 5000 m champion, 1964) and László Tábori. His athletes ran short reps year-round rather than a continuous base phase, and he distinguished "short swing" (high cadence, short stride) from "long swing" (longer stride, lower cadence) work.',
    why: 'Grouping a large volume of short efforts into sets, with active recovery inside and between them, lets you accumulate far more fast running than a conventional session allows — and because no single rep is long, the mechanics stay clean throughout.',
    caution: 'Iglói adjusted every session to how the athlete looked that day. Without a coach watching, the discipline has to come from you: if a set stops feeling "fresh", it has stopped being this method.',
    cycleWeeks: 2,
    patternFor(i) {
      return {
        label: i === 0 ? 'Week A' : 'Week B',
        q: i === 0 ? ['igloi_set', 'igloi_set', 'cv'] : ['igloi_set', 'igloi_set', 'vo2_short'],
        long: 'long_easy', easy: 'easy_strides',
        note: 'Call the efforts by word, not by watch. "Fresh" should feel like you could do twenty more.'
      };
    }
  });

  add({
    id: 'gerschler_interval',
    name: 'Gerschler–Reindell Heart-Rate Interval Method',
    dist: { '800': 2, '1500': 3, '5k': 3, '10k': 2 },
    distNote: 'The original interval method, aimed at 1500 m to 5 km. The session is self-limiting, which makes it unusually safe to run year-round.',
    short: 'Gerschler intervals',
    tag: 'Autoregulated',
    family: 'Middle distance',
    tid: 'polarized',
    qualityDays: '2 per week',
    summary: 'The rep ends when heart rate reaches a ceiling. The recovery ends when it falls back to a floor. When the recovery stops arriving inside about ninety seconds, the session is over — however many reps that turns out to be.',
    bestFor: 'Anyone who habitually over-runs their hard days, and anyone training through heat, altitude or broken sleep where a fixed rep count is a bad idea.',
    research: 'Woldemar Gerschler, working with cardiologist Herbert Reindell in the 1930s–50s, built the original interval method around cardiac adaptation during the recovery rather than during the effort. Rudolf Harbig’s 800 m world record came from it.',
    why: 'Almost every other session fixes the dose in advance and hopes your body agrees. This one asks your heart rate how the day is going and sets the dose accordingly — which is why the session count varies from twelve one week to twenty the next, and why that is a feature.',
    caution: 'Needs a reliable heart-rate reading. A wrist optical sensor during hard reps is often not reliable; use a chest strap, or run this by breathing instead.',
    cycleWeeks: 2,
    patternFor(i) {
      return {
        label: i === 0 ? 'Week A' : 'Week B',
        q: i === 0 ? ['hr_interval', 'subt_med'] : ['hr_interval', 'subt_long'],
        prefer: { hr_interval: i === 0 ? 'gerschler_200' : 'gerschler_400' },
        long: i === 0 ? 'long_easy' : 'long_prog', easy: 'easy_strides',
        note: 'Record how many reps you managed. That number, tracked over weeks, is a better fitness marker than any single workout pace.'
      };
    }
  });

  add({
    id: 'middle_distance_se',
    name: 'Middle-Distance Special Endurance',
    dist: { '800': 3, '1500': 3, '5k': 1 },
    distNote: 'An 800 m and 1500 m method. The specific work is run faster than 5 km pace, so there is little here that transfers to road racing.',
    short: 'Special endurance',
    tag: '800m / 1500m',
    family: 'Middle distance',
    tid: 'mixed',
    qualityDays: '2 specific + 1 aerobic',
    summary: 'Reps at and faster than race pace with long, genuine recoveries — broken races, 300s and 600s — sitting on top of a sub-threshold aerobic session and a long run.',
    bestFor: '800 m and 1500 m racing, where the last 200 m is decided by how long you can keep producing speed while acidotic.',
    research: 'The differentiated-endurance approach used throughout middle-distance coaching, and the multi-tier framework Peter Coe credited for Sebastian Coe’s 1500 m golds in 1980 and 1984.',
    why: 'Aerobic fitness sets how fast you can run the first 600 m of an 800 m; special endurance decides what is left afterwards. Only one of those is trained by threshold work.',
    caution: 'Take the recoveries as written. Cutting them turns a speed session into a mediocre VO₂max session and costs you the adaptation you came for.',
    cycleWeeks: 2,
    patternFor(i) {
      return {
        label: i === 0 ? 'Week A' : 'Week B',
        q: i === 0 ? ['special_endurance', 'vo2_long', 'subt_med'] : ['special_endurance', 'rep_speed', 'subt_long'],
        long: 'long_easy', easy: 'easy_strides',
        note: 'Strides on every easy day are not optional in this method — they are what keep the specific sessions runnable.'
      };
    }
  });

  /* ================================================================== *
   * Group & high-volume traditions
   * ================================================================== */
  add({
    id: 'kenyan_iten',
    name: 'Iten Group Week (Kenyan model)',
    dist: { '5k': 2, '10k': 3, 'hm': 3, 'm': 3, 'trail': 1 },
    distNote: 'Road racing from 10 km to the marathon. The structure has produced more of both than any other training culture.',
    short: 'Iten group week',
    tag: 'Tradition',
    family: 'Group traditions',
    tid: 'pyramidal',
    qualityDays: 'Track Tuesday, fartlek Thursday, long Saturday',
    summary: 'The weekly timetable almost everyone in Iten follows: easy Monday, track Tuesday, easy Wednesday, fartlek Thursday, easy Friday, long run Saturday. Easy days genuinely easy; hard days properly hard; nothing in between.',
    bestFor: 'Runners who want a simple, repeatable week with no decisions in it, and who race from 10 km to the marathon.',
    research: 'The Iten weekly structure is consistently described by visiting journalists and coaches — Monday easy or steady, Tuesday track, Thursday fartlek, Saturday long — and followed by roughly a thousand athletes in the town at peak season, most without a coach. Reviews of elite long-distance training place weekly volume at 160–220 km for marathoners with ≥80% of it at low intensity.',
    why: 'There is nothing clever here. What makes it work is that the easy days are run slowly enough — "pole pole" — that the two hard days can be run genuinely hard, every week, for years.',
    caution: 'The volume those athletes run is not the point and not transferable. The structure is. Apply the shape at whatever volume you can actually recover from.',
    variants: [
      { id: 'classic', name: 'Track Tuesday, fartlek Thursday', note: 'The standard week.' },
      { id: 'progressive', name: 'With the progressive Monday run', note: 'Monday becomes a Kenyan-style build-up run rather than easy.' }
    ],
    cycleWeeks: 2,
    patternFor(i, o) {
      const v = (o && o.variant) || 'classic';
      const q = v === 'progressive' ? ['buildup', 'vo2_long', 'fartlek'] : ['vo2_long', 'fartlek'];
      return {
        label: i === 0 ? 'Week A' : 'Week B',
        q: q,
        prefer: { fartlek: 'fart_jono', buildup: 'buildup_kenyan', vo2_long: i === 0 ? 'vo2_5x1k' : 'vo2_6x1200' },
        long: i === 0 ? 'long_easy' : 'long_prog', easy: 'easy',
        note: 'The easy days are the method. If they are not noticeably slow, the hard days will not be hard enough.'
      };
    }
  });

  add({
    id: 'ekiden_volume',
    name: 'High-Volume Aerobic (ekiden model)',
    dist: { '10k': 2, 'hm': 3, 'm': 3, 'ultra': 2 },
    distNote: 'Half marathon and marathon. The build-up run is the signature session and it is a road-racing stimulus above all.',
    short: 'Ekiden volume',
    tag: 'High volume',
    family: 'Group traditions',
    tid: 'pyramidal',
    qualityDays: '2 build-up runs + 1 long run',
    summary: 'Volume carried by frequent easy running, with quality delivered as unbroken build-up runs that start easy and finish near threshold rather than as interval sessions.',
    bestFor: 'Runners whose aerobic ceiling, not their top end, is the limiter — and who would rather run continuously than count reps.',
    research: 'The Japanese collegiate ekiden tradition is characterised by very high weekly volume, a high frequency of runs, and progression runs ("build-ups") as the main quality session. Reviews of elite long-distance training report 11–14 sessions a week with ≥80% at low intensity.',
    why: 'A build-up run delivers thirty minutes of threshold-adjacent work without a single recovery jog, and finishes with the hardest running on the most fatigued legs. It is a marathon session disguised as an ordinary run.',
    caution: 'Rests entirely on being able to absorb the volume. If you are not already running six days a week comfortably, this is the wrong starting point.',
    cycleWeeks: 2,
    patternFor(i) {
      return {
        label: i === 0 ? 'Week A' : 'Week B',
        q: i === 0 ? ['buildup', 'buildup'] : ['buildup', 'subt_long'],
        prefer: { buildup: i === 0 ? 'buildup_3stage' : 'buildup_long_fin' },
        long: i === 0 ? 'long_prog' : 'long_mp', easy: 'easy',
        note: 'Never stop during a build-up run. The continuity is the stimulus — stopping turns it into an ordinary tempo.'
      };
    }
  });

  /* ================================================================== *
   * Ultra & mountain
   * ================================================================== */
  add({
    id: 'koop_ultra',
    name: 'Ultra-Endurance Back-to-Back Model',
    dist: { 'm': 1, 'ultra': 3, 'trail': 3 },
    distNote: 'Built for 50 km and beyond. A road marathoner will find the intensity too low and the weekends too long.',
    short: 'Ultra back-to-back',
    tag: 'Ultra',
    family: 'Ultra & mountain',
    tid: 'pyramidal',
    qualityDays: '1 quality session + a long weekend',
    summary: 'A long run on each of two consecutive days every other week, one weekday quality session to keep the engine honest, and deliberate practice of fuelling and terrain on every long effort.',
    bestFor: '50 km, 100 km and 100-mile racing, especially on trail.',
    research: 'Back-to-back long runs are the standard structure in trail and ultra coaching — Jason Koop’s Training Essentials for Ultrarunning treats them as a block-training device, and typical competitive 100 km plans pair a long run of five to six hours with a second of two-and-a-half to three-and-a-half hours the following day.',
    why: 'The second day is the session. One enormous long run teaches you what twenty miles feels like; two consecutive ones teach you what mile fifty feels like, at a fraction of the recovery cost of a single run that long.',
    caution: 'Every other week at most, and never into a week you need to race in. Back-to-back weekends are the most reliable way to dig a hole in an ultra build.',
    variants: [
      { id: 'alternate', name: 'Back-to-back every other week', note: 'The sustainable default.' },
      { id: 'weekly', name: 'Back-to-back every week', note: 'Only for experienced ultrarunners inside a specific build.' }
    ],
    cycleWeeks: 2,
    patternFor(i, o) {
      const v = (o && o.variant) || 'alternate';
      const b2b = v === 'weekly' || i === 1;
      return {
        label: i === 0 ? 'Week A — single long run' : 'Week B — back-to-back weekend',
        q: i === 0 ? ['subt_long', 'vert'] : ['cv'],
        b2bLong: b2b,
        long: i === 0 ? 'long_prog' : 'long_easy', easy: 'easy',
        note: b2b
          ? 'Two long runs on consecutive days. Run the second entirely by effort and treat it as fuelling practice.'
          : 'A single long run this week. Use the extra recovery — next week is the hard one.'
      };
    }
  });

  add({
    id: 'mountain_vert',
    name: 'Mountain & Vertical Specific',
    dist: { 'm': 1, 'ultra': 3, 'trail': 3 },
    distNote: 'Trail, mountain and vertical racing. Pace targets are largely meaningless here; everything runs on effort and gradient.',
    short: 'Mountain & vert',
    tag: 'Trail',
    family: 'Ultra & mountain',
    tid: 'pyramidal',
    qualityDays: '1 climbing + 1 descending + 1 threshold',
    summary: 'Climbing volume as its own trainable quantity, controlled downhill work to build eccentric tolerance, power-hiking practice, and one flat threshold session to keep the engine honest.',
    bestFor: 'Mountain and trail races with significant elevation, vertical kilometre events, and ultras on technical ground.',
    research: 'Uphill interval training has controlled-trial support for improving running economy and VO₂max at lower impact loading than flat intervals. Trail and ultra coaching treats accumulated vertical gain and race-specific terrain as primary training variables alongside volume.',
    why: 'In a mountain race the two things that end your day are climbs you have not trained for and descents your quadriceps have not seen. Both are trainable, and neither improves from running on the flat.',
    caution: 'Build the downhill work up very slowly. Eccentric soreness peaks about two days afterwards and can linger for a week; starting with eight reps instead of three is the classic mistake.',
    cycleWeeks: 2,
    patternFor(i) {
      return {
        label: i === 0 ? 'Week A' : 'Week B',
        q: i === 0 ? ['vert', 'downhill', 'subt_med'] : ['vert', 'subt_long'],
        prefer: { vert: i === 0 ? 'vert_blocks' : 'vert_hike_run' },
        long: 'long_hilly', easy: 'easy',
        note: 'Run by heart rate and breathing. On a steep climb your pace tells you about the gradient, not about your effort.'
      };
    }
  });

  const BY_ID = {};
  M.forEach((m) => { BY_ID[m.id] = m; });

  /* families for grouping in the UI */
  const FAMILIES = [];
  M.forEach((m) => { if (FAMILIES.indexOf(m.family) < 0) FAMILIES.push(m.family); });

  const API = { METHODS: M, BY_ID, FAMILIES, TID, DISTANCES, RATING, RACE_TO_DIST, suitability, bestDistances, get: (id) => BY_ID[id] || M[0] };
  root.Methods = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
