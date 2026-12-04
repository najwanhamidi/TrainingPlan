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

  const M = [];
  const add = (o) => { M.push(o); return o; };

  /* ================================================================== *
   * Sub-threshold family
   * ================================================================== */
  add({
    id: 'nsa_evergreen',
    name: 'NSA+ Evergreen (4-week rolling loop)',
    short: 'NSA+ Evergreen',
    tag: 'Recommended',
    family: 'Sub-threshold',
    tid: 'threshold',
    qualityDays: '2–3 per week',
    summary: 'Keeps a two-session sub-threshold backbone every single week and rotates the third stimulus through sub-T long reps, a VO₂max ceiling session and critical velocity, while the long run cycles easy → progressive → sub-T → marathon pace.',
    bestFor: 'Being permanently ready to race anything from 5 km to the marathon without ever entering a block.',
    research: 'Built on the lactate-guided threshold model described by Casado, Foster, Bakken & Tjelta (2023), with a VO₂max ceiling session drawn from Rønnestad\'s micro-interval work and a durability long run informed by the 2025 decoupling literature.',
    why: 'A pure sub-threshold week is superb for threshold but slowly erodes the top end and the long-run durability that marathon racing needs. Rotating the third slot on a four-week loop keeps all three alive at a cost of one session a month each.',
    variants: [
      { id: 'balanced', name: 'Balanced (default)', note: 'Rotates sub-T long, VO₂max, durability and MP.' },
      { id: 'threshold_heavy', name: 'Threshold-heavy', note: 'Third slot stays sub-T; only the long run rotates.' },
      { id: 'speed_leaning', name: 'Speed-leaning', note: 'Third slot alternates VO₂max and CV every cycle.' }
    ],
    cycleWeeks: 4,
    patternFor(i, o) {
      const v = (o && o.variant) || 'balanced';
      const thirds = v === 'threshold_heavy' ? ['subt_long', 'subt_long', 'subt_long', 'subt_long']
        : v === 'speed_leaning' ? ['vo2_short', 'cv', 'vo2_long', 'cv']
          : ['subt_long', 'vo2_short', null, 'cv'];
      const longs = ['long_easy', 'long_prog', 'long_subt', 'long_mp'];
      const notes = [
        'Base week: three sub-T sessions, easy long run. The most repeatable week of the four.',
        'Ceiling week: the third session goes above threshold to defend VO₂max.',
        'Durability week: only two sub-T sessions, with the threshold work moved into the long run on tired legs.',
        'Race-pace week: a CV session plus marathon-pace work inside the long run.'
      ];
      const q = ['subt_short', 'subt_med'];
      if (thirds[i]) q.push(thirds[i]);
      return { label: 'Week ' + (i + 1), q: q, long: longs[i], easy: 'easy_strides', note: notes[i] };
    }
  });

  add({
    id: 'nsa_pure',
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
        q: q, long: i === 0 ? 'long_easy' : 'long_prog', easy: 'easy_strides',
        note: i === 0 ? 'Three sub-T singles, long run easy.' : 'Same three singles; the long run finishes a little faster.'
      };
    }
  });

  add({
    id: 'norwegian_double',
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
    name: 'Lactate-Guided Threshold Intervals (LGTIT)',
    short: 'LGTIT',
    tag: 'Research model',
    family: 'Sub-threshold',
    tid: 'threshold',
    qualityDays: '3 per week',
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
      const q = v === 'low_band' ? ['subt_long', 'subt_long', 'subt_med']
        : v === 'upper_band' ? ['subt_short', 'subt_short', 'subt_med']
          : ['subt_long', 'subt_med', 'subt_short'];
      return {
        label: i === 0 ? 'Week A' : 'Week B', q: q,
        long: i === 0 ? 'long_easy' : 'long_subt', easy: 'easy_strides',
        note: 'Set each session by concentration, not by the watch. If lactate (or heart rate) climbs through the session, the pace was wrong.'
      };
    }
  });

  add({
    id: 'tjelta_subt',
    name: 'Tjelta Sub-Threshold with Uphill Work',
    short: 'Tjelta sub-T',
    tag: 'Low-impact',
    family: 'Sub-threshold',
    tid: 'threshold',
    qualityDays: '3 per week',
    summary: 'A sub-threshold week in which one or two sessions are run uphill or on an inclined treadmill, reaching the same lactate target at a lower speed and a much lower impact load.',
    bestFor: 'High threshold volume with sore or injury-prone legs, and for training in heat where flat pace targets become unrealistic.',
    research: 'Leif Inge Tjelta\'s work on elite Norwegian distance training, where inclined treadmill threshold running is a staple; supported by controlled trials showing uphill interval training improves running economy and VO₂max.',
    why: 'Going uphill raises muscular and cardiac load while cutting ground-impact force. For a runner doing three threshold sessions a week, moving one of them onto a hill is the cheapest injury insurance available.',
    cycleWeeks: 2,
    patternFor(i) {
      return {
        label: i === 0 ? 'Week A' : 'Week B',
        q: ['subt_med', 'subt_short', 'subt_long'],
        prefer: { subt_med: 'subt_m_hill', subt_long: i === 1 ? 'subt_l_hill' : null },
        long: i === 0 ? 'long_easy' : 'long_prog', easy: 'easy_strides',
        note: 'The hill version of each session is pre-selected; swap it for the flat version any time from the alternatives list.'
      };
    }
  });

  add({
    id: 'daniels_cruise',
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

  const BY_ID = {};
  M.forEach((m) => { BY_ID[m.id] = m; });

  /* families for grouping in the UI */
  const FAMILIES = [];
  M.forEach((m) => { if (FAMILIES.indexOf(m.family) < 0) FAMILIES.push(m.family); });

  const API = { METHODS: M, BY_ID, FAMILIES, TID, get: (id) => BY_ID[id] || M[0] };
  root.Methods = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
