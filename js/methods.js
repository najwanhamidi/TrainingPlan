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
          [[S, D, 'vo2_5x4'], easyLong, 'Four-minute VO₂max intervals replace the third sub-T session.'],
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
    qualityDays: '1–2 double days + 1 hill session',
    summary: 'Two double-threshold days a week: an easier morning session at the lower lactate target and a slightly faster evening session at the upper target, plus one hard hill session and an easy long run.',
    bestFor: 'Runners already handling 80+ km a week on singles who want to raise weekly threshold volume further.',
    research: 'The Ingebrigtsen / Bakken model. A typical elite week has 5 × 6 min at about 2.5 mmol/L in the morning and 10 × 1 km or 25 × 400 m at about 3.5 mmol/L in the evening on Tuesday and Thursday, then around 20 × 200 m of hills on Saturday.',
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
      const q = v === 'one_double' ? [dbl, 'subt_med', 'hill_20x200'] : [dbl, dbl, 'hill_20x200'];
      return {
        label: i === 0 ? 'Week A' : 'Week B',
        q: q, long: 'long_easy', easy: 'easy',
        note: 'The threshold days stay controlled. The hill session is the only one allowed to hurt, and the long run is easy.'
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
    research: 'Leif Inge Tjelta\'s work on elite Norwegian distance training, where inclined treadmill threshold running is a staple; supported by a small trial in which six weeks of uphill intervals improved running economy and 5 km time (Barnes et al., 2013).',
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
    summary: 'Two threshold sessions a week at Daniels’ T pace: one of cruise intervals and one continuous tempo or long cruise session, with strides on easy days and a long run at easy pace.',
    bestFor: 'Runners who like a pace-anchored plan and want threshold volume without the Norwegian rep-counting.',
    research: 'Jack Daniels, Daniels’ Running Formula. T pace is about 88% of VO₂max, the pace you could race for about an hour. Cruise intervals break it into short blocks with roughly one minute of rest per five of running. Daniels caps threshold work at about 10% of weekly mileage per session.',
    why: 'Daniels arrived at the same conclusion as the Norwegians from a different direction: threshold work gives the best return per unit of fatigue, and breaking it up lets you do more of it at the right pace.',
    cycleWeeks: 2,
    patternFor(i) {
      return {
        label: i === 0 ? 'Week A' : 'Week B',
        q: i === 0 ? ['cruise_mile', 'lt2_tempo_20'] : ['cruise_5x6', 'cruise_3x10'],
        long: 'long_easy', easy: 'easy_strides',
        note: i === 0 ? 'Cruise miles first, then a 20-minute tempo. Same pace in both.' : 'Shorter cruise reps first, longer blocks second. The long run stays at easy pace.'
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
    research: 'Seiler et al. (Scand J Med Sci Sports, 2013) compared 4 × 4, 4 × 8 and 4 × 16 min in recreational cyclists. The 4 × 8 group worked at about 90% of peak heart rate and had the best overall gains. The 4 × 4 group worked harder, at about 94%, and gained less.',
    why: 'The polarized argument is that the middle zone costs nearly as much as hard work but delivers less of a signal. Note that the 2025 individual-participant network meta-analysis found no overall difference between polarized and pyramidal distributions — this is a defensible model, not a proven superior one.',
    caution: 'The 4 × 8 is run at about 10 km pace, not at VO₂max pace. Its evidence comes from cycling, so treat the running pace as a starting point and let heart rate decide.',
    variants: [
      { id: 'classic', name: '4 × 8 min + micro-intervals', note: 'One long-interval session, one micro-interval session.' },
      { id: 'double_long', name: 'Two long-interval sessions', note: 'Both hard days are 4 × 8 or 5 × 4.' }
    ],
    cycleWeeks: 2,
    patternFor(i, o) {
      const v = (o && o.variant) || 'classic';
      return {
        label: i === 0 ? 'Week A' : 'Week B',
        q: v === 'double_long' ? ['vo2_4x8', 'vo2_5x4'] : ['vo2_4x8', 'vo2_short'],
        long: 'long_easy', easy: 'easy', guardLong: true,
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
    tid: 'pyramidal',
    qualityDays: '2 per week',
    summary: 'Short-interval VO₂max work — 30 s on, 15 s off, in sets — paired with one long sub-threshold session, on an otherwise strictly easy week.',
    bestFor: 'Runners plateaued on threshold work who need the VO₂max ceiling lifted quickly.',
    research: 'Rønnestad and colleagues found that elite cyclists spent more time above 90% of VO₂max with 30-second reps than with 5-minute reps, at a higher power and similar effort and lactate. In trained runners the picture is less clear: one 2024 study found 24 × 30 s gave less time near VO₂max than 4 × 3 min, though more time at a high heart rate.',
    why: 'The 15-second recoveries are too short for oxygen uptake to fall far, so you keep returning to near-maximal VO₂ at a speed you could not hold in long reps. It is hard work, not an easier route to the same place.',
    cycleWeeks: 2,
    patternFor(i) {
      return {
        label: i === 0 ? 'Week A' : 'Week B',
        q: ['vo2_short', 'subt_long'],
        prefer: { vo2_short: i === 0 ? 'vo2_3015' : 'vo2_4015' },
        long: 'long_easy', easy: 'easy_strides',
        note: 'Run the "on" portions by effort. The first set should feel controlled; if it does not, the session will unravel by set three.'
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
    tid: 'pyramidal',
    qualityDays: '2 per week',
    summary: 'Véronique Billat\'s protocol: 30 s at the velocity that elicits VO₂max alternating with 30 s at half that speed, plus one continuous threshold run.',
    bestFor: '5 km and 10 km sharpness, and for calibrating what your true vVO₂max speed feels like.',
    research: 'Billat’s intermittent work alternated 30 s at vVO₂max with 30 s at half that speed, which let runners accumulate far more time at VO₂max than running continuously at the same speed.',
    why: 'vVO₂max — the speed most runners can hold for somewhere between five and ten minutes — is a trainable variable in its own right, and 30/30 is the cheapest way to spend time there.',
    cycleWeeks: 2,
    patternFor(i) {
      return {
        label: i === 0 ? 'Week A' : 'Week B',
        q: ['vo2_short', 'lt2_cont'],
        prefer: { vo2_short: 'vo2_3030' },
        long: i === 0 ? 'long_prog' : 'long_easy', easy: 'easy_strides',
        note: 'The fast part is at your vVO₂max pace, not faster. The slow part is half that speed, which is barely a jog.'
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
    qualityDays: '2 per week',
    summary: 'Two hard sessions a week on strictly easy filler days: one extended sub-threshold session every week, and one VO₂max session that alternates with a critical-velocity day.',
    bestFor: 'Runners who want the Norwegian threshold engine and a real top end at the same time.',
    research: 'Combines Rønnestad\'s micro-intervals with the sub-threshold model, in a pyramidal distribution of the kind the 2025 Rosenblat network meta-analysis found statistically indistinguishable from polarized training.',
    why: 'Threshold work builds the engine; VO₂max work builds the roof. Two sessions a week, one of each, covers both without needing three hard days.',
    cycleWeeks: 2,
    patternFor(i) {
      return {
        label: i === 0 ? 'Week A' : 'Week B',
        q: i === 0 ? ['vo2_short', 'subt_long'] : ['cv', 'subt_long'],
        long: i === 0 ? 'long_easy' : 'long_prog', easy: 'easy_strides',
        note: i === 0 ? 'VO₂max plus sub-threshold, and an easy long run.' : 'CV replaces the VO₂max session, which leaves room for a progressive long run.'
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
    tid: 'pyramidal',
    qualityDays: '2 per week',
    summary: 'Rotates the high-intensity format every week — long intervals, short intervals, repetition speed, then uphill sprints — with one steady threshold or CV session alongside.',
    bestFor: 'Runners who stale quickly on one session type, and for keeping all high-intensity qualities live year-round.',
    research: 'Buchheit and Laursen’s 2013 review sorts high-intensity training into formats: long intervals, short intervals, repeated sprints and sprint intervals. The weekly rotation is this app’s own way of covering them, adapted for runners; the review does not prescribe it.',
    why: 'Each interval format loads a different mix of aerobic, anaerobic and neuromuscular systems. Rotating them covers all of that and keeps the week interesting enough to do.',
    cycleWeeks: 4,
    patternFor(i) {
      const rot = [
        { q: ['vo2_5x4', 'subt_med'], note: 'Long intervals: the most time at VO₂max per rep.' },
        { q: ['vo2_short', 'subt_long'], note: 'Short intervals: faster running, with recoveries too short to settle.' },
        { q: ['rep_speed', 'subt_med'], note: 'Repetition speed: economy and mechanics, full recoveries.' },
        { q: ['hill_15s_steep', 'cv'], note: 'Uphill sprints: the sprint format with much lower injury risk than flat sprinting. CV carries the aerobic side.' }
      ][i];
      return { label: 'Week ' + (i + 1), q: rot.q, long: i % 2 === 0 ? 'long_easy' : 'long_prog', easy: 'easy_strides', easyAvoid: ['easy_strides_hill'], note: rot.note };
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
    summary: 'Two quality sessions a week that rotate through interval (I), repetition (R), threshold (T) and marathon-pace (M) work, with everything else at E pace. In the marathon-pace week, the long run is the second quality session.',
    bestFor: 'Balanced progress across every distance, and a plan that never leaves a system untrained for long.',
    research: 'Jack Daniels, Daniels’ Running Formula (4th ed.), 2Q structure. Interval reps stay between about three and five minutes. The four-week rotation is a non-periodised rendering of his phases; paces come from VDOT.',
    why: 'Daniels\' insight was that each pace has a specific adaptation and a specific weekly dose. Two quality days rotating through four paces hits all of them inside a month.',
    cycleWeeks: 4,
    patternFor(i) {
      const rot = [
        { q: ['vo2_5x1k', 'lt2_cruise'], long: 'long_easy', note: 'I-pace intervals plus cruise intervals.' },
        { q: ['rep_speed', 'lt2_tempo_20'], long: 'long_easy', note: 'R-pace repetitions plus a 20-minute tempo.' },
        { q: ['lt2_cruise'], long: 'long_mp', note: 'Cruise intervals, then a long run with marathon-pace work as the second quality session.' },
        { q: ['vo2_5x4', 'cruise_3x10'], long: 'long_easy', note: 'Four-minute intervals plus long cruise reps.' }
      ][i];
      return { label: 'Week ' + (i + 1), q: rot.q, long: rot.long, easy: 'easy_strides', note: rot.note };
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
    qualityDays: '2 per week + long run',
    summary: 'Critical-velocity reps every week with fast 200s for mechanics, a Tinman tempo at around marathon pace in alternate weeks, and a long run that finishes faster every second week.',
    bestFor: '5 km to half marathon, with a far better fatigue profile than VO₂max-centred training.',
    research: 'Tom "Tinman" Schwartz’s CV framework. CV sits around 90% of VO₂max, roughly a 30-minute race effort, and is run as reps of about 1 km rather than one continuous block. His tempo is much slower than most: 75–80% of vVO₂max.',
    why: 'CV is fast enough to drive aerobic power but controlled enough to repeat twice a week. The 200s cost almost nothing and stop the legs from forgetting how to turn over.',
    cycleWeeks: 2,
    patternFor(i) {
      return {
        label: i === 0 ? 'Week A' : 'Week B',
        q: i === 0 ? ['cv_cont_tempo_200', 'mp_tinman_tempo'] : ['cv_6x1k', 'rep_200_tinman'],
        long: i === 0 ? 'long_easy' : 'long_prog', easy: 'easy_strides',
        note: i === 0 ? 'CV reps with 200s, then an easy-paced tempo. Finish the CV session feeling you could have done two more.' : 'CV reps, a light 200s day, and a long run that lifts at the end.'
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
    qualityDays: '1 hard session or MP long run + 1 medium-long',
    summary: 'A midweek medium-long run of around 75–100 minutes every week, with one harder theme at a time: a lactate-threshold run, a long run with marathon-pace miles, or VO₂max intervals at 5 km pace.',
    bestFor: 'Half marathon and marathon: deep aerobic durability and glycogen economy.',
    research: 'Pete Pfitzinger & Scott Douglas, Advanced Marathoning and Faster Road Racing. LT pace is roughly 15 km to half-marathon race pace, and VO₂max reps are run at 5 km race pace. The book moves through these in blocks; this app rotates them so nothing lapses.',
    why: 'Pfitzinger\'s distinguishing feature is the midweek medium-long run. It is the cheapest way to raise weekly aerobic load without adding another hard session.',
    cycleWeeks: 3,
    patternFor(i) {
      const rot = [
        { q: ['long_easy', 'lt2_cont_25'], long: 'long_easy', prefer: 'long_easy_steady_fin', note: 'Threshold week. Medium-long run midweek; the long run lifts gently at the end, as Pfitzinger asks.' },
        { q: ['long_easy'], long: 'long_mp', prefer: null, note: 'Marathon-pace week. The long run is the hard session, so there is no other.' },
        { q: ['long_easy', 'vo2_pfitz_5x1k'], long: 'long_easy', prefer: 'long_easy_steady_fin', note: 'VO₂max week: kilometres at 5 km race pace, plus the medium-long run.' }
      ][i];
      return { label: 'Week ' + (i + 1), q: rot.q, mediumLong: true, long: rot.long, longPrefer: rot.prefer, easy: 'easy_strides', note: rot.note };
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
    qualityDays: '2 SOS + moderate long run',
    summary: 'Stress spread evenly across six days using "Something of Substance" sessions: a speed or strength session, a marathon-pace tempo, and a moderate long run on legs that are never fully fresh. The long run is kept to about 16 miles.',
    bestFor: 'Marathoners who would rather train consistently than survive three-hour Sunday epics.',
    research: 'Keith and Kevin Hanson with Luke Humphrey, Hansons Marathon Method. Speed work is 400–1200 m reps at 5–10 km pace, about three miles in total. Strength work is reps of a mile or more at ten seconds per mile faster than marathon pace, about six miles in total. The tempo is at goal marathon pace. The book runs a speed block, then a strength block; this app alternates them.',
    why: 'The point of the method is that the long run is not meant to be run fresh. Simulating the last 16 miles of a marathon is more useful than simulating the first 20.',
    cycleWeeks: 2,
    patternFor(i) {
      return {
        label: i === 0 ? 'Week A' : 'Week B',
        q: i === 0 ? ['han_12x400', 'mp_cont_40'] : ['han_strength_mile', 'mp_cont_40'],
        long: 'long_easy', longPrefer: 'long_easy', easy: 'easy',
        note: i === 0 ? 'Speed session plus the marathon-pace tempo.' : 'Strength session, slightly faster than marathon pace, plus the tempo.'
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
    summary: 'Covers Greg McMillan’s four training zones — endurance, stamina, speed and sprint — inside every two-week cycle, with one stamina session each week.',
    bestFor: 'Runners who race several distances a year and do not want to specialise.',
    research: 'Greg McMillan’s endurance / stamina / speed / sprint zones. He uses one or two stamina sessions a week and builds them from steady-state runs, tempo runs, tempo intervals of 8–15 minutes and cruise intervals of 3–8 minutes. The fortnightly rotation is this app’s own arrangement.',
    why: 'McMillan\'s categories map cleanly onto distinct adaptations. Rotating them means you are never more than a fortnight from having trained any of them.',
    cycleWeeks: 2,
    patternFor(i) {
      return {
        label: i === 0 ? 'Week A — stamina + speed' : 'Week B — stamina + sprint',
        q: i === 0 ? ['vo2_long', 'cruise_3x10'] : ['lt2_cruise', 'rep_speed'],
        prefer: { vo2_long: 'vo2_5x1k' },
        long: i === 0 ? 'long_easy' : 'long_prog', longPrefer: i === 0 ? null : 'long_prog_fast_fin', easy: 'easy_strides',
        note: i === 0 ? 'Speed intervals and tempo intervals, with an easy long run.' : 'Cruise intervals and short fast reps, with a fast-finish long run.'
      };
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
      return { label: 'Week ' + (i + 1), q: rot.q, long: i === 1 ? 'long_prog' : 'long_easy', guardLong: true, easy: 'easy_strides', note: rot.note };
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
    research: 'Renato Canova’s four categories — regeneration, fundamental, special and specific — with specific work at 95–105% of race pace and alternations as the signature session. In alternations the slower kilometre is still brisk, and the two together average about race pace.',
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
    research: 'Steve Magness uses alternations to teach the body to use lactate at race pace, and Canova built his marathon work on them. The usual explanation is better lactate transport between muscle fibres. This weekly layout is the app’s own, not a published Magness plan.',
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
    research: 'Brad Hudson & Matt Fitzgerald, Run Faster. The book pairs steep maximal hill sprints after easy runs, once or twice a week, with varied sessions adjusted to how you are responding. The three-week rotation here is this app’s own arrangement.',
    why: 'Hudson\'s model keeps every quality alive with small doses, so you are never far from any kind of fitness — which is exactly what a non-periodized runner wants.',
    cycleWeeks: 3,
    patternFor(i) {
      const rot = [
        { q: ['hill_long', 'subt_med'], note: 'Hill reps for strength plus a threshold session.' },
        { q: ['fartlek', 'cv'], note: 'Fartlek plus a CV day.' },
        { q: ['vo2_short', 'mp_tempo'], note: 'Short intervals plus specific endurance at race pace.' }
      ][i];
      return { label: 'Week ' + (i + 1), q: rot.q, long: i === 2 ? 'long_prog' : 'long_easy', easy: 'easy_strides', hillSprints: true, note: rot.note + ' Hill sprints follow one easy run each week.' };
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
    qualityDays: '1 fartlek or hill circuit + 1 strong aerobic run',
    summary: 'High aerobic volume with a strong, continuous aerobic run every week, a relaxed fartlek and a hill circuit in alternate weeks, and a long aerobic run — Lydiard’s base and hill phases rolled into a repeating fortnight rather than a sequence.',
    bestFor: 'Building the largest aerobic engine you can, and for runners who do not want to race sharp all year.',
    research: 'Arthur Lydiard’s system: aerobic conditioning, hill resistance, anaerobic development and coordination. His conditioning weeks were mostly quarter-effort running, with two half-effort runs, one three-quarter-effort run and one fartlek. This is a non-periodised rendering of the first two phases.',
    why: 'Lydiard\'s own view was that aerobic development is effectively unlimited and that the sharpening phases are short. For a runner who never peaks, living in base-plus-hills is the logical place to be.',
    caution: 'Deliberately leaves out the anaerobic and coordination phases. Expect to be strong and durable but a little blunt over 5 km until you add a few weeks of faster work before a target race.',
    cycleWeeks: 2,
    patternFor(i) {
      return {
        label: i === 0 ? 'Week A' : 'Week B',
        q: i === 0 ? ['fart_lydiard', 'aero_steady'] : ['hill_circuit', 'aero_steady'],
        long: 'long_easy', longPrefer: i === 0 ? 'long_hilly' : 'long_easy', easy: 'easy_strides',
        note: i === 0 ? 'Fartlek by feel and one strong aerobic run. Nothing on the track.' : 'The hill circuit replaces the fartlek. The strong run stays.'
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
    qualityDays: '4 easy-interval days + long fartlek',
    summary: 'Replaces most slow steady running with relaxed intervals — 200 m, 400 m and 1000 m, separated by generous jog and walk recoveries — on four days a week, plus a light fartlek long run and one plain easy run.',
    bestFor: 'Runners who find steady easy running leaves them shuffling, and who want mechanics that stay sharp at every pace.',
    research: 'Herman Verheul and Klaas Lok, The Easy Interval Method ("Souplessemethode"). Typical days are 15 × 200 m, 10 × 400 m or 6 × 1000 m, with a long continuous fartlek at the weekend and regular racing. Verheul’s runners did intervals almost daily; one easy run is kept here.',
    why: 'The claim is that running quickly but briefly, with real recovery, develops aerobic fitness while preserving stride quality — whereas long slow running trains you to run with a long slow stride.',
    cycleWeeks: 2,
    patternFor(i) {
      return {
        label: i === 0 ? 'Week A' : 'Week B',
        q: i === 0 ? ['eim_1000s', 'eim_200s', 'eim_400s', 'eim_1000s'] : ['eim_400s', 'eim_1000s', 'eim_200s', 'eim_400s'],
        long: 'long_fartlek', easy: 'easy',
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
    qualityDays: '1 fartlek + 1 sub-T',
    summary: 'One fartlek session a week, rotating through the Mona ladder, the Jono 3-on/2-float, a pyramid fartlek and hilly speed play, with a sub-threshold session as the constant.',
    bestFor: 'Runners with no track, no measured loop, or no appetite for counting reps.',
    research: 'Gösta Holmér’s original fartlek; Chris Wardlaw’s Mona fartlek for Steve Moneghetti (2 × 90 s, 4 × 60 s, 4 × 30 s, 4 × 15 s with equal fast floats); and the Jono fartlek, 8 × 3 min with 2-minute floats, named after the New Zealand mountain runner Jonathan Wyatt.',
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
    qualityDays: 'None',
    summary: 'Every run capped below an aerobic heart-rate ceiling, with no speed work at all. Progress is measured by the pace you can hold at that heart rate, not by workouts.',
    bestFor: 'Returning from illness or overtraining, running through severe heat, or a deliberate low-stress period.',
    research: 'Philip Maffetone’s maximum aerobic function method. The classic ceiling is 180 minus age, adjusted for training history; it is a coaching rule, not a measured threshold. This app uses your easy-zone cap, anchored to LTHR. Maffetone’s base period usually lasts three to six months before any faster work.',
    why: 'With no hard running, there is little to recover from and the aerobic system is the only thing being trained. The cost is that the top end fades: this is a rebuild or a holding pattern, not a way to race well.',
    caution: 'If you race, plan for faster work after the base period. Speed fades when you never use it, and how quickly varies from runner to runner.',
    cycleWeeks: 1,
    patternFor() {
      return {
        label: 'Every week', q: [], long: 'maf_run', longPrefer: 'maf_long', easy: 'maf_run',
        easyPrefer: 'maf_run',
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
    summary: 'A midweek medium-long run and a weekend long run, both with the quality placed late, so every hard effort is produced on legs that are already tired. Everything else is easy.',
    bestFor: 'Marathon and half marathon, and anyone whose pace falls apart in the last quarter of a race.',
    research: 'Smyth et al. (Sports Medicine, 2022) analysed 82,303 marathon runners: the most durable third reached measurable heart-rate drift about 14 km later than the least durable third, and later drift went with faster marathons. Regular long runs are associated with better running economy under fatigue. Placing quality late in runs is a logical application, not a trial-tested plan.',
    why: 'Fresh-legs fitness and late-race fitness are different things, and only one of them decides a marathon. If durability is the trainable variable, training it directly beats hoping it appears.',
    cycleWeeks: 2,
    patternFor(i) {
      return {
        label: i === 0 ? 'Week A' : 'Week B',
        q: i === 0 ? ['long_subt'] : ['long_mp'],
        mediumLong: true,
        long: i === 0 ? 'long_mp' : 'long_prog', easy: 'easy_strides',
        note: i === 0 ? 'Sub-T blocks late in the midweek run, marathon pace late in the weekend run.' : 'Marathon-pace blocks late in the midweek run; the weekend run is progressive.'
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
    research: 'A 2024 meta-analysis (Llanos-Lagos et al.) found that high-load strength training (at least 80% of one-rep max) gives a small improvement in running economy, more at faster speeds. Combining methods gave a moderate improvement, though with low certainty. Plyometrics helped at 12 km/h and slower.',
    why: 'Economy is the one determinant of performance that aerobic training barely touches once you are well trained. Heavy lifting moves it, costs two hours a week and does not interfere if you keep it off the easy days before quality.',
    cycleWeeks: 2,
    patternFor(i) {
      return {
        label: i === 0 ? 'Week A' : 'Week B',
        q: i === 0 ? ['subt_med', 'subt_long'] : ['subt_short', 'subt_long'],
        long: 'long_easy', easy: 'easy_strides',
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
        long: 'long_easy', easy: 'easy_strides', strideDays: 2, easyAvoid: ['easy_strides_hill'],
        note: 'Strides on two easy days; the third is plain easy running. Do not fill it.'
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
    research: 'In a small trial, six weeks of uphill intervals improved 5 km time by about 2%, and the hardest hills did most for running economy (Barnes et al., 2013). Another trial found both uphill and flat intervals helped, with flat intervals helping more on a flat test (Ferley et al., 2013). Hills add strength and spare the legs; they do not replace flat work for a flat race.',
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
    qualityDays: '5 per fortnight, one at each pace',
    summary: 'Over a 14-day cycle you run quality sessions at five paces: your goal race pace, the two adjacent paces faster, and the two adjacent paces slower. Nothing is ever left untrained for more than a fortnight.',
    bestFor: 'Track racing from 800 m to 5 km, and anyone who races several distances in one season.',
    research: 'Frank Horwill MBE, founder of the British Milers’ Club, set out the five-pace (or multi-tier) theory in the 1970s; Peter Coe used it for Sebastian Coe. His sessions include 4 × 400 m at 800 m pace, 6 × 600 m at 1500 m pace, 6 × 1 km at 3 km pace and 4 × 1 mile at 5 km pace. His "four-second rule" says pace slows by about four seconds a lap with each step up in distance.',
    why: 'Horwill’s reasoning was pragmatic rather than physiological: a good 3 km time makes a good 5 km possible, and a good 5 km makes a good 10 km possible — so you train the neighbouring distances deliberately, not accidentally.',
    caution: 'The four-second rule was derived from athletes much faster than most of us; the gaps between paces widen as you get slower. The app uses your predicted race paces instead of four seconds a lap.',
    variants: [
      { id: 'five', name: 'Centred on 5 km', note: 'Paces for 1500 m, 3 km, 5 km, 10 km and half marathon.' },
      { id: 'mid', name: 'Centred on 1500 m', note: 'Paces for 400 m, 800 m, 1500 m, 3 km and 5 km.' },
      { id: 'ten', name: 'Centred on 10 km', note: 'Paces for 3 km, 5 km, 10 km, half marathon and marathon.' }
    ],
    cycleWeeks: 2,
    patternFor(i, o) {
      const v = (o && o.variant) || 'five';
      const sets = {
        mid: [['hw_1500', 'hw_5k', 'hw_400'], ['hw_800', 'hw_3k']],
        five: [['hw_1500', 'hw_10k', 'hw_5k'], ['hw_3k', 'hw_hm']],
        ten: [['hw_5k', 'hw_mp', 'hw_10k'], ['hw_3k', 'hw_hm']]
      }[v];
      return {
        label: i === 0 ? 'Week A — three of the five paces' : 'Week B — the other two',
        q: sets[i], long: 'long_easy', guardLong: true, easy: 'easy_strides',
        note: 'Across the fortnight you run all five paces once. Do not drop the two slowest: they are what make the fast ones repeatable.'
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
    qualityDays: '4 interval-set days per week',
    summary: 'Four days a week of short intervals grouped into sets — 100 m to 400 m — with active jog recoveries and "clearing" sets between the harder ones. Effort is called by feel (fresh, good, hard), never by a stopwatch target.',
    bestFor: 'Runners who want high aerobic volume without the mechanical staleness of long steady running, and anyone racing 1500 m to 5 km.',
    research: 'Mihály Iglói coached Sándor Iharos, László Tábori and Bob Schul (Olympic 5000 m champion, 1964). A 2025 review credits his athletes with 31 world records; other counts run from 27 to 49. They trained twice a day, almost entirely in short reps. The easy run and long run here are this app’s concession to runners training once a day.',
    why: 'Grouping a large volume of short efforts into sets, with active recovery inside and between them, lets you accumulate far more fast running than a conventional session allows — and because no single rep is long, the mechanics stay clean throughout.',
    caution: 'Iglói adjusted every session to how the athlete looked that day. Without a coach watching, the discipline has to come from you: if a set stops feeling "fresh", it has stopped being this method.',
    cycleWeeks: 2,
    patternFor(i) {
      return {
        label: i === 0 ? 'Week A' : 'Week B',
        q: i === 0 ? ['igloi_classic', 'igloi_100s', 'igloi_200_sets', 'igloi_100s'] : ['igloi_200_sets', 'igloi_100s', 'igloi_300_mixed', 'igloi_100s'],
        long: 'long_easy', easy: 'easy',
        note: 'Call the efforts by word, not by watch. "Fresh" should feel like you could do twenty more. The 100s days are the light ones.'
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
    tid: 'pyramidal',
    qualityDays: '2 per week',
    summary: 'The rep ends when heart rate reaches a ceiling. The recovery ends when it falls back to a floor. When the recovery stops arriving inside about ninety seconds, the session is over — however many reps that turns out to be.',
    bestFor: 'Anyone who habitually over-runs their hard days, and anyone training through heat, altitude or broken sleep where a fixed rep count is a bad idea.',
    research: 'Woldemar Gerschler, working with cardiologist Herbert Reindell in the 1930s–50s, built the original interval method around cardiac adaptation during the recovery rather than during the effort: run until heart rate nears 180 bpm, then wait for it to fall to about 120. The app scales both limits to your own threshold heart rate. Rudolf Harbig’s 800 m world record came from it.',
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
    research: 'A 2021 review of elite 800 m and 1500 m training (Haugen et al.) describes the same mix: threshold runs, VO₂max intervals of 2–4 minutes at 3–10 km pace, and faster lactate sessions. It also draws on the multi-tier framework Peter Coe credited for Sebastian Coe’s 1500 m golds in 1980 and 1984.',
    why: 'Aerobic fitness sets how fast you can run the first 600 m of an 800 m; special endurance decides what is left afterwards. Only one of those is trained by threshold work.',
    caution: 'Take the recoveries as written. Cutting them turns a speed session into a mediocre VO₂max session and costs you the adaptation you came for.',
    cycleWeeks: 2,
    patternFor(i) {
      return {
        label: i === 0 ? 'Week A' : 'Week B',
        q: i === 0 ? ['special_endurance', 'vo2_long', 'subt_med'] : ['special_endurance', 'rep_speed', 'subt_long'],
        prefer: { vo2_long: 'vo2_5x1k' },
        long: 'long_easy', guardLong: true, easy: 'easy_strides',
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
    tid: 'polarized',
    qualityDays: 'Track + fartlek + long run',
    summary: 'The weekly timetable almost everyone in Iten follows: easy Monday, track Tuesday, easy Wednesday, fartlek Thursday, easy Friday, long run Saturday. Easy days genuinely easy; hard days properly hard; nothing in between. Your own rest and long-run days decide where the sessions land here; pick Sunday off and a Saturday long run to match it exactly.',
    bestFor: 'Runners who want a simple, repeatable week with no decisions in it, and who race from 10 km to the marathon.',
    research: 'The Iten weekly structure is consistently described by visiting journalists and coaches — Monday easy or steady, Tuesday track, Thursday fartlek, Saturday long — and followed by roughly a thousand athletes in the town at peak season, most without a coach. Reviews of elite long-distance training place weekly volume at 160–220 km for marathoners with ≥80% of it at low intensity.',
    why: 'There is nothing clever here. What makes it work is that the easy days are run slowly enough — "pole pole" — that the two hard days can be run genuinely hard, every week, for years.',
    caution: 'The volume those athletes run is not the point and not transferable. The structure is. Apply the shape at whatever volume you can actually recover from.',
    variants: [
      { id: 'classic', name: 'Track and fartlek', note: 'The standard week.' },
      { id: 'progressive', name: 'With a weekly progressive run', note: 'One easy run becomes a Kenyan-style build-up, and the long run stays easy.' }
    ],
    cycleWeeks: 2,
    patternFor(i, o) {
      const v = (o && o.variant) || 'classic';
      const prog = v === 'progressive';
      return {
        label: i === 0 ? 'Week A' : 'Week B',
        q: prog ? ['buildup', 'vo2_long', 'fartlek'] : ['vo2_long', 'fartlek'],
        prefer: { fartlek: i === 0 ? 'fart_iten_1_1' : 'fart_iten_2_1', buildup: 'buildup_kenyan', vo2_long: i === 0 ? 'vo2_5x1k' : 'vo2_6x1200' },
        long: i === 0 || prog ? 'long_easy' : 'long_prog', guardLong: prog, easy: 'easy',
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
    qualityDays: '1 build-up run + 1 interval session or pace run',
    summary: 'Volume carried by frequent easy running, with a build-up run every week that starts easy and finishes near threshold, and a second session that alternates between kilometre intervals and a long continuous pace run.',
    bestFor: 'Runners whose aerobic ceiling, not their top end, is the limiter — and who would rather run continuously than count reps.',
    research: 'Japanese university ekiden teams run very high volume, often twice a day. A first-hand account of Hakone training describes 20 km pace runs that start slowly and speed up, 5 × 1 km after a 12 km run, and 5 × 2 km. The weekly mix here is this app’s own arrangement at club-runner volume.',
    why: 'A build-up run delivers thirty minutes of threshold-adjacent work without a single recovery jog, and finishes with the hardest running on the most fatigued legs. It is a marathon session disguised as an ordinary run.',
    caution: 'Rests entirely on being able to absorb the volume. If you are not already running six days a week comfortably, this is the wrong starting point.',
    cycleWeeks: 2,
    patternFor(i) {
      return {
        label: i === 0 ? 'Week A' : 'Week B',
        q: i === 0 ? ['buildup', 'cv'] : ['buildup', 'mp_tempo'],
        prefer: { buildup: i === 0 ? 'buildup_3stage' : 'buildup_long_fin', cv: 'cv_6x1k', mp_tempo: 'mp_cont_40' },
        long: i === 0 ? 'long_easy' : 'long_prog', easy: 'easy',
        note: i === 0 ? 'A build-up run and kilometre reps. Never stop during a build-up run: the continuity is the stimulus.' : 'A build-up run and a long pace run. Hold the pace run even rather than racing it.'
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
    research: 'Back-to-back long runs are common in trail and ultra coaching. Jason Koop, in Training Essentials for Ultrarunning, treats them as a form of block training: the gain comes from a concentrated load, not from tired legs being special in themselves.',
    why: 'Two consecutive long runs add up to more running than one session could sensibly hold, with a night of recovery between them. The second day is also the best rehearsal you will get for fuelling and pacing on tired legs.',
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
        label: b2b ? 'Week ' + 'AB'[i] + ' — back-to-back weekend' : 'Week A — single long run',
        q: i === 0 ? ['subt_long'] : ['cv'],
        b2bLong: b2b,
        long: 'long_easy', longPrefer: 'long_hilly', easy: 'easy',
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
    research: 'Six weeks of uphill intervals improved 5 km time and running economy in a small trial (Barnes et al., 2013). For descending, a first bout of downhill running makes the next one less sore, which is the reason for a small weekly dose; it does not appear to improve flat running economy. Trail coaching treats vertical gain and race terrain as training variables alongside volume.',
    why: 'In a mountain race the two things that end your day are climbs you have not trained for and descents your quadriceps have not seen. Both are trainable, and neither improves from running on the flat.',
    caution: 'Build the downhill work up very slowly. Eccentric soreness peaks about two days afterwards and can linger for a week; starting with eight reps instead of three is the classic mistake.',
    cycleWeeks: 2,
    patternFor(i) {
      return {
        label: i === 0 ? 'Week A' : 'Week B',
        q: i === 0 ? ['vert', 'downhill', 'subt_med'] : ['vert', 'downhill', 'subt_long'],
        prefer: { vert: i === 0 ? 'vert_blocks' : 'vert_hike_run' },
        long: 'long_hilly', guardLong: true, easy: 'easy',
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
