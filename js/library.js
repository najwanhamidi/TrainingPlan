/* Workout library.
 *
 * Every session in the app comes from a declarative template. Templates are
 * grouped by STIMULUS, and the alternatives offered for any scheduled day are
 * the other templates carrying the same stimulus — so swapping a session never
 * changes what it trains, only how it feels.
 *
 * Rep counts and rep durations are editable within documented bounds, and each
 * stimulus has a dose band so the app can say whether the dose is sufficient.
 */
(function (root) {
  'use strict';
  const U = root.U;

  /* ================================================================== *
   * 1. Recovery modalities — stated explicitly for every recovery slot
   * ================================================================== */
  const RECOVERY_MODES = {
    must_jog: {
      code: 'must_jog', label: 'Must jog', icon: '🏃',
      paceMult: 1.12, allow: 'Jogging only — do not walk or stand.',
      why: 'Keeps venous return and VO₂ kinetics elevated so the next rep starts from a raised oxygen baseline rather than from scratch.'
    },
    must_float: {
      code: 'must_float', label: 'Must float (steady, not slow)', icon: '⚡',
      paceMult: null, zone: 'steady', allow: 'Keep moving at steady/float pace. Never drop to a jog.',
      why: 'A fast recovery keeps lactate in circulation so the working muscle keeps oxidising it via the MCT1 shuttle — that clearance is the point of the session.'
    },
    jog_or_walk: {
      code: 'jog_or_walk', label: 'Jog or walk', icon: '🚶‍♂️',
      paceMult: 1.28, allow: 'Slow jog or brisk walk, your choice. Avoid standing still.',
      why: 'Clears metabolites and keeps tendons warm without driving heart rate back up.'
    },
    must_walk: {
      code: 'must_walk', label: 'Must walk', icon: '🚶',
      paceMult: 1.68, allow: 'Walk. No jogging.',
      why: 'Unloads the calf and Achilles between high-force reps while keeping light circulation.'
    },
    walk_or_stand: {
      code: 'walk_or_stand', label: 'Walk or stand', icon: '🧍',
      paceMult: 2.0, allow: 'Walk, or stand still. Do not jog.',
      why: 'Maximises phosphocreatine resynthesis (half-life ≈ 25–30 s) so each rep is run at full quality without lactate accumulation.'
    },
    any: {
      code: 'any', label: 'Any: jog, walk or stand', icon: '✅',
      paceMult: 1.3, allow: 'Jog, walk or stand — whatever suits the surface and the heat.',
      why: 'The target here is a metabolic concentration, not oxygen kinetics, so the recovery form barely changes the stimulus. Jog on roads; walk or stand on a track, treadmill or in heat.'
    },
    downhill_jog: {
      code: 'downhill_jog', label: 'Jog back down', icon: '⛰️',
      paceMult: 1.36, allow: 'Easy jog down the hill — control the descent, land softly.',
      why: 'The descent is the recovery. Keep it gentle: hard downhill running is where the eccentric damage comes from, not the climb.'
    },
    walk_down: {
      code: 'walk_down', label: 'Walk back down, full recovery', icon: '🚶‍♂️⬇️',
      paceMult: 2.0, allow: 'Walk down to the start. Take the rest of the time standing or walking. Do not jog down.',
      why: 'Short maximal hill sprints are chosen precisely because they give high force with almost no eccentric landing load — jogging back down puts that load straight back in. Walk, and start the next one only when you feel fully ready.'
    },
    uphill_return: {
      code: 'uphill_return', label: 'Walk or jog back up', icon: '⬆️',
      paceMult: 1.9, allow: 'Return to the top however you like, but keep it easy — walking is fine and often better.',
      why: 'The descent was the work; the climb is the recovery. Pushing the way back up turns a downhill-tolerance session into a hill workout and you get neither stimulus properly.'
    },
    jog_walk_jog: {
      code: 'jog_walk_jog', label: 'Jog–walk–jog, equal distance to the rep', icon: '🔁',
      paceMult: 1.55, allow: 'Slow running for the same distance you just ran, with about ten seconds of walking at each end.',
      why: 'Klaas Lok\u2019s structure: an equal-distance recovery is what keeps the reps genuinely easy, and the short walk either side drops the intensity further. The work-to-recovery ratio ends up roughly 1:2 in time.'
    },
    full_rest: {
      code: 'full_rest', label: 'Full recovery', icon: '⏸️',
      paceMult: 2.2, allow: 'Stand, walk, stretch. Take the full time.',
      why: 'Alactic work needs near-complete recovery; cutting it turns a speed session into an anaerobic one.'
    }
  };

  /* ================================================================== *
   * 2. Stimuli and research-backed dose bands
   *    band = [minimum effective, optimal, upper limit] of quality minutes
   * ================================================================== */
  const STIMULI = {
    rest: { label: 'Rest', family: 'Recovery', band: null, why: 'Adaptation happens here, not in the session.' },
    recovery_run: { label: 'Recovery run', family: 'Recovery', band: null, why: 'Blood flow without stimulus.' },
    easy: { label: 'Easy aerobic', family: 'Aerobic base', band: null, why: 'Mitochondrial and capillary adaptation, stroke volume, fat oxidation. Volume is the dose.' },
    easy_strides: { label: 'Easy + strides', family: 'Aerobic base', band: [4, 8, 12], unit: 'strides', why: 'Keeps neuromuscular recruitment and mechanics alive inside an easy run at almost no fatigue cost.' },
    long_easy: { label: 'Long easy run', family: 'Durability', band: [80, 110, 150], unit: 'min total', why: 'Durability — resistance to the decoupling of heart rate from pace. 2025 work links regular long runs to better preservation of running economy and neuromuscular function under fatigue.' },
    long_prog: { label: 'Progressive long run', family: 'Durability', band: [90, 115, 150], unit: 'min total', why: 'Finishing faster than you started trains fuel-switching and late-race pace-holding without a separate hard session.' },
    long_mp: { label: 'Long run with MP work', family: 'Race-specific durability', band: [25, 45, 75], unit: 'min at MP', why: 'Marathon-pace work on pre-fatigued legs is the single most race-specific marathon stimulus.' },
    long_subt: { label: 'Long run with sub-T work', family: 'Race-specific durability', band: [18, 30, 45], unit: 'min sub-T', why: 'Threshold work after 60–80 min easy running recruits the fibres that will be carrying you late in a race.' },
    subt_short: { label: 'Sub-T short reps', family: 'Sub-threshold', band: [24, 32, 40], unit: 'min quality', why: 'Short reps (1 km / 3 min) let you hold the fastest sub-threshold speed, maximising motor-unit recruitment at a low metabolic cost (Casado, Foster, Bakken & Tjelta 2023).' },
    subt_med: { label: 'Sub-T medium reps', family: 'Sub-threshold', band: [25, 32, 40], unit: 'min quality', why: 'The 5–6 min rep is the Norwegian workhorse: enough time at concentration to matter, short enough that lactate never runs away.' },
    subt_long: { label: 'Sub-T long reps', family: 'Sub-threshold', band: [24, 33, 45], unit: 'min quality', why: 'Long reps accumulate the most sub-threshold minutes per session and are the closest thing to a continuous tempo without the cost.' },
    subt_double_am: { label: 'Double threshold — AM', family: 'Sub-threshold', band: [22, 30, 40], unit: 'min quality', why: 'Morning half of a double-threshold day, held at the lower lactate target (≈ 2.0–2.5 mmol) so the evening session is still runnable.' },
    subt_double_pm: { label: 'Double threshold — PM', family: 'Sub-threshold', band: [18, 26, 36], unit: 'min quality', why: 'Evening half, run slightly faster (≈ 3.0–3.5 mmol) on legs already primed. Splitting the day is what allows the weekly threshold volume to be so high.' },
    lt2_cont: { label: 'Continuous threshold', family: 'Threshold', band: [20, 30, 45], unit: 'min quality', why: 'Classic uninterrupted tempo. Higher psychological and metabolic cost than broken sub-T work, but trains pace discipline directly.' },
    lt2_cruise: { label: 'Cruise intervals (T pace)', family: 'Threshold', band: [18, 27, 38], unit: 'min quality', why: 'Threshold pace broken into blocks with a short jog, about one minute of rest for every five of running. The rest is short enough that lactate and heart rate stay near steady state, so you can run more at this pace than in one block.' },
    aero_steady: { label: 'Strong aerobic run', family: 'Aerobic power', band: [25, 40, 65], unit: 'min steady', why: 'Continuous running at the top of the aerobic range: clearly quicker than easy, clearly slower than threshold. You finish pleasantly tired, not worked over.' },
    five_pace: { label: 'Five-pace session', family: 'Middle distance', band: null, why: 'Each session is run at the predicted pace of one race distance. Rotating five neighbouring distances through a fortnight is the whole method.' },
    long_fartlek: { label: 'Long fartlek run', family: 'Durability', band: [80, 110, 150], unit: 'min total', why: 'A long run broken up with relaxed one-minute pick-ups, so the stride keeps changing and never settles into a shuffle.' },
    cv: { label: 'Critical velocity', family: 'Speed-endurance', band: [15, 22, 30], unit: 'min quality', why: 'CV sits at the top of the heavy domain: strong aerobic power return with a far better stimulus-to-fatigue ratio than VO₂max work.' },
    over_under: { label: 'Over/under alternations', family: 'Lactate shuttle', band: [20, 32, 46], unit: 'min quality', why: 'Alternating above and below threshold trains lactate production and clearance in the same session — the MCT1/MCT4 shuttle Canova built his marathon work on.' },
    mp_tempo: { label: 'Marathon-pace tempo', family: 'Race-specific', band: [25, 45, 70], unit: 'min at MP', why: 'Rehearses race pace, fuelling and rhythm at a cost you can absorb weekly.' },
    vo2_short: { label: 'VO₂max short intervals', family: 'VO₂max', band: [12, 18, 26], unit: 'min work', why: 'Short on/off intervals hold oxygen uptake high at a faster speed than long reps allow. In elite cyclists, 30-second reps gave more time above 90% of VO₂max than 5-minute reps at the same perceived effort and lactate; in trained runners, a 30-second format gave less than 3-minute reps. Treat the two as different tools, not as a better and a worse one.' },
    vo2_long: { label: 'VO₂max long intervals', family: 'VO₂max', band: [12, 24, 32], unit: 'min work', why: 'Reps of 3–5 minutes at the pace you could race for 12–15 minutes: long enough for oxygen uptake to reach its maximum, slow enough to repeat. The 8-minute version is run slower, at about 90% of maximum heart rate.' },
    rep_speed: { label: 'Repetition / speed', family: 'Neuromuscular', band: [1200, 2400, 3600], unit: 'm fast', why: 'Running economy and mechanics at speed, with full recovery so it never becomes an anaerobic session.' },
    hill_short: { label: 'Short hill sprints', family: 'Neuromuscular', band: [6, 10, 16], unit: 'sprints', why: 'Maximal force at low impact: tendon stiffness and recruitment with almost no metabolic cost.' },
    hill_long: { label: 'Hill reps / resistance', family: 'Strength-endurance', band: [10, 18, 28], unit: 'min climbing', why: 'Movement-specific resistance training. In a small trial, six weeks of uphill intervals improved running economy and 5 km time.' },
    fartlek: { label: 'Structured fartlek', family: 'Mixed', band: [15, 24, 36], unit: 'min work', why: 'Multi-pace work by feel. Trains gear changes and keeps the week from becoming monotonous.' },
    eim_short: { label: 'Easy intervals — short', family: 'Aerobic intervals', band: [1600, 3200, 5000], unit: 'm fast', why: 'Klaas Lok\'s method: many relaxed short reps with generous recovery, so the aerobic work is done with crisp mechanics instead of a tired shuffle.' },
    eim_long: { label: 'Easy intervals — long', family: 'Aerobic intervals', band: [3200, 6000, 10000], unit: 'm fast', why: 'Longer easy intervals: the same souplesse idea carried to 1000 m reps for aerobic volume.' },
    maf_aerobic: { label: 'MAF-capped aerobic run', family: 'Aerobic base', band: null, why: 'Everything strictly under an aerobic heart-rate ceiling, so the aerobic system is the only system loaded.' },
    igloi_set: { label: 'Iglói-style sets', family: 'Aerobic intervals', band: [2400, 4200, 6400], unit: 'm fast', why: 'Many short reps grouped into sets with active recovery, run by feel rather than by a pace target. Iglói\u2019s claim was that grouping high volumes of short efforts into sets, with active recovery between them, builds aerobic capacity while keeping the mechanics crisp and the injury risk low.' },
    hr_interval: { label: 'Heart-rate-controlled intervals', family: 'VO₂max', band: [9, 15, 24], unit: 'min work', why: 'The original interval method: the rep ends when heart rate reaches the target, and the recovery ends when it falls back to the floor. The session ends itself when recovery stops happening — which makes it the most honestly autoregulated workout there is.' },
    buildup: { label: 'Build-up run', family: 'Aerobic power', band: [20, 35, 55], unit: 'min progressing', why: 'One unbroken run that starts easy and finishes near threshold. No recoveries, no stopping — the pace does the work, and the last ten minutes are run on legs that have already done forty.' },
    b2b_long: { label: 'Back-to-back long run', family: 'Ultra durability', band: [70, 110, 170], unit: 'min total', why: 'The second of two long runs on consecutive days. Day one creates the fatigue; day two teaches you what your body does when the legs are no longer fresh — which is the whole question an ultra asks.' },
    vert: { label: 'Vertical / climbing volume', family: 'Ultra durability', band: [18, 32, 55], unit: 'min climbing', why: 'Accumulated climbing, measured in time on the ascent rather than pace. For a mountain race the limiter is usually how much vertical the legs have seen, not how fast you can run on the flat.' },
    downhill: { label: 'Downhill tolerance', family: 'Ultra durability', band: [5, 11, 20], unit: 'min descending', why: 'Controlled eccentric loading. Downhill running is where trail races are won and where quadriceps are destroyed; the only protection is having done some of it beforehand, in small doses.' },
    special_endurance: { label: 'Special endurance', family: 'Middle distance', band: [600, 1200, 2000], unit: 'm fast', why: 'Reps at 800 m to 1500 m race pace with long recoveries. Trains the ability to keep producing speed while heavily acidotic — the specific demand of the last 200 m of a middle-distance race.' },
    race: { label: 'Race', family: 'Competition', band: null, why: 'The point of the whole thing.' },
    time_trial: { label: 'Time trial / tune-up', family: 'Competition', band: null, why: 'Calibrates your zones and rehearses race execution.' }
  };

  /* ================================================================== *
   * 3. Strength and support work
   * ================================================================== */
  const STRENGTH = {
    heavy: {
      id: 'heavy', title: 'Heavy lower-body strength (20–25 min)', after: 'quality',
      items: [
        '3 × 4–6 rear-foot-elevated split squats or trap-bar deadlifts @ ≥ 80% 1RM, 2 reps in reserve',
        '3 × 6 single-leg calf raises, slow 3 s lowering, knee straight',
        '2 × 8 Nordic hamstring curls or hip thrusts',
        '2 × 30 s side plank each side'
      ],
      why: 'High-load strength (≥ 80% 1RM) is the strength method with the clearest effect on running economy in meta-analysis, and the effect grows with programmes run for 10 weeks or more. Put it after quality, never before.'
    },
    plyo: {
      id: 'plyo', title: 'Plyometrics & mechanics (12–15 min)', after: 'easy',
      items: [
        '3 × 10 pogo hops, minimal ground contact',
        '3 × 6 each leg single-leg bounds for distance',
        '2 × 20 s ankle-stiffness skips',
        '2 × 10 A-skips and B-skips'
      ],
      why: 'Plyometric work improves running economy most at easier speeds, and combining it with heavy lifting beats either on its own.'
    },
    core: {
      id: 'core', title: 'Core & hip stability (10 min)', after: 'any',
      items: [
        '3 × 30 s front plank with alternating leg lift',
        '2 × 12 each side Copenhagen adductor holds',
        '2 × 15 single-leg glute bridges',
        '2 × 12 banded lateral walks'
      ],
      why: 'Cheap insurance for pelvic control at the end of long runs; no measurable interference with the aerobic work.'
    }
  };

  /* ================================================================== *
   * 4. Template declarations
   *    kind: reps | sets | ladder | fartlek | cont | prog | strides | hills
   * ================================================================== */
  const T = [];
  const add = (o) => { T.push(o); return o; };

  /* ---------- easy / recovery ---------- */
  add({ id: 'easy_plain', stim: 'easy', title: 'Easy aerobic run', kind: 'cont', zone: 'easy', contWhole: true, terrain: 'any', src: 'Universal', why: 'Steady easy running. The most under-rated session in any plan.' });
  add({ id: 'easy_strides', stim: 'easy_strides', title: 'Easy run + strides', kind: 'strides', zone: 'easy', strides: 6, stridesMin: 4, stridesMax: 12, strideSec: 20, rec: 'jog_or_walk', recDur: 1, terrain: 'any', src: 'Universal', why: 'Six relaxed 20 s accelerations at the end of an easy run keep the fast fibres and the mechanics switched on.' });
  add({ id: 'easy_strides_30', stim: 'easy_strides', title: 'Easy run + 30 s strides', kind: 'strides', zone: 'easy', strides: 5, stridesMin: 4, stridesMax: 10, strideSec: 30, rec: 'jog_or_walk', recDur: 1.5, terrain: 'any', src: 'Universal', why: 'Slightly longer strides: a touch more speed-endurance flavour, still fully alactic if the walk-back is complete.' });
  add({ id: 'easy_strides_hill', stim: 'easy_strides', title: 'Easy run + short hill sprints', kind: 'strides', zone: 'easy', strides: 8, stridesMin: 6, stridesMax: 12, strideSec: 10, rec: 'walk_down', recDur: 1.5, terrain: 'hill', src: 'Hudson / Magness', why: 'Ten-second hill sprints give the force of a weights session with none of the eccentric landing load.' });
  add({ id: 'easy_strides_diag', stim: 'easy_strides', title: 'Easy run + diagonals on grass', kind: 'strides', zone: 'easy', strides: 6, stridesMin: 4, stridesMax: 10, strideSec: 18, rec: 'jog_or_walk', recDur: 1, terrain: 'any', src: 'European club tradition', why: 'Same stimulus as strides, done on grass across a field — softer surface, no pace pressure.' });
  add({ id: 'recovery_run', stim: 'recovery_run', title: 'Recovery jog', kind: 'cont', zone: 'recovery', contWhole: true, terrain: 'any', src: 'Universal', why: 'Deliberately slow. If it feels like training, it is too fast.' });

  /* ---------- long runs ---------- */
  add({ id: 'long_easy', stim: 'long_easy', title: 'Long easy run', kind: 'cont', zone: 'easy', contWhole: true, terrain: 'any', src: 'Universal', why: 'The durability session. Time on feet is the dose; pace is almost irrelevant.' });
  add({ id: 'long_easy_steady_fin', stim: 'long_easy', optIn: true, title: 'Long run, steady final fifth', kind: 'prog', prog: [[0.78, 'easy'], [0.22, 'steady']], terrain: 'any', src: 'Lydiard / Daniels', why: 'A gentle lift at the end teaches you to finish a long run without the pace falling apart — barely any extra cost.' });
  add({ id: 'long_fartlek_run', stim: 'long_fartlek', title: 'Long fartlek run', kind: 'embed', warm: 0.25, embed: { kind: 'reps', reps: 12, repMin: 6, repMax: 18, repDur: 1, repDurMin: 0.5, repDurMax: 2, zone: 'subt_long', rec: 'must_jog', recDur: 3 }, terrain: 'any', src: 'Klaas Lok — Easy Interval Method', why: 'One relaxed minute in every four through the middle of a long run. The pick-ups are light: they are there to change the stride, not to make a workout of it.' });
  add({ id: 'long_hilly', stim: 'long_easy', title: 'Long run over hills', kind: 'cont', zone: 'easy', contWhole: true, terrain: 'hill', src: 'Lydiard', why: 'Rolling terrain adds strength and eccentric tolerance to a long run without adding pace.' });
  add({ id: 'long_prog_thirds', stim: 'long_prog', title: 'Progressive long run in thirds', kind: 'prog', prog: [[0.4, 'easy'], [0.34, 'steady'], [0.26, 'mp']], terrain: 'any', src: 'Tinman / Canova', why: 'Easy → steady → marathon pace. One session covering fat oxidation, LT1 and race pace, finishing on tired legs.' });
  add({ id: 'long_prog_fast_fin', stim: 'long_prog', title: 'Long run, fast final 25%', kind: 'prog', prog: [[0.75, 'easy'], [0.25, 'mp']], terrain: 'any', src: 'Pfitzinger', why: 'Holds the fast part until genuinely fatigued, which is where marathon pace actually has to be produced.' });
  add({ id: 'long_prog_steps', stim: 'long_prog', title: 'Long run in 4 descending steps', kind: 'prog', prog: [[0.3, 'easy'], [0.25, 'easy'], [0.25, 'steady'], [0.2, 'mp']], terrain: 'any', src: 'Canova progressive run', why: 'Each quarter a step quicker. Easier to pace than a continuous progression and the same end-state.' });

  add({ id: 'long_mp_blocks', stim: 'long_mp', title: 'Long run with MP blocks', kind: 'embed', warm: 0.5, embed: { kind: 'reps', reps: 3, repMin: 2, repMax: 5, repDur: 12, repDurMin: 8, repDurMax: 20, zone: 'mp', rec: 'must_jog', recDur: 3 }, terrain: 'any', src: 'Hansons / Canova', why: 'Marathon pace inserted after half the run is done, so race pace is practised under the fatigue it will actually meet.' });
  add({ id: 'long_mp_cont', stim: 'long_mp', title: 'Long run with one continuous MP finish', kind: 'embed', warm: 0.55, embed: { kind: 'cont', contDur: 35, contMin: 20, contMax: 60, zone: 'mp' }, terrain: 'any', src: 'Pfitzinger', why: 'One unbroken MP block at the end — the toughest and most honest version of this stimulus.' });
  add({ id: 'long_mp_sandwich', stim: 'long_mp', title: 'Long run, MP at both ends', kind: 'custom', build: 'mpSandwich', terrain: 'any', src: 'Canova special block (single-session form)', why: 'MP early, easy in the middle, MP again at the end. Teaches the legs to find race pace a second time once already tired.' });
  add({ id: 'long_mp_alt', stim: 'long_mp', title: 'Long run, alternating km at MP', kind: 'embed', warm: 0.45, embed: { kind: 'reps', reps: 8, repMin: 5, repMax: 14, repDist: 1000, zone: 'mp', rec: 'must_float', recDist: 1000 }, terrain: 'any', src: 'Canova alternations', why: 'Alternating race pace and float keeps the average close to MP while staying mentally manageable.' });

  add({ id: 'long_subt_blocks', stim: 'long_subt', title: 'Long run with sub-T blocks', kind: 'embed', warm: 0.55, embed: { kind: 'reps', reps: 4, repMin: 3, repMax: 6, repDur: 7, repDurMin: 5, repDurMax: 10, zone: 'subt_med', rec: 'must_jog', recDur: 2 }, terrain: 'any', src: 'Bakken / NSA durability variant', why: 'Sub-threshold work after an hour of easy running. The same concentration target, far deeper fibre recruitment.' });
  add({ id: 'long_subt_long_reps', stim: 'long_subt', title: 'Long run with 2 × 12 min sub-T', kind: 'embed', warm: 0.55, embed: { kind: 'reps', reps: 2, repMin: 2, repMax: 4, repDur: 12, repDurMin: 8, repDurMax: 18, zone: 'subt_long', rec: 'must_jog', recDur: 3 }, terrain: 'any', src: 'Tjelta sub-threshold model', why: 'Fewer, longer blocks at the lowest sub-T tier — closest to continuous tempo on pre-fatigued legs.' });
  add({ id: 'long_subt_kms', stim: 'long_subt', title: 'Long run with 8 × 1 km sub-T', kind: 'embed', warm: 0.5, embed: { kind: 'reps', reps: 8, repMin: 6, repMax: 12, repDist: 1000, zone: 'subt_short', rec: 'must_jog', recDur: 1 }, terrain: 'any', src: 'Norwegian singles long-run variant', why: 'Short reps keep the pace honest even when tired, because each one ends before lactate can build.' });
  add({ id: 'long_subt_front', stim: 'long_subt', title: 'Sub-T first, then run long', kind: 'custom', build: 'subtThenLong', terrain: 'any', src: 'Hansons-style ordering', why: 'Quality while fresh, then the long easy portion on legs that are already loaded. Different fatigue profile, same two stimuli.' });

  /* ---------- sub-T short reps ---------- */
  add({ id: 'subt_s_10x3', stim: 'subt_short', title: '10 × 3 min sub-T', kind: 'reps', zone: 'subt_short', reps: 10, repMin: 6, repMax: 14, repDur: 3, repDurMin: 2, repDurMax: 4, rec: 'any', recDur: 1, src: 'Norwegian singles (sirpoc / Bakken)', why: 'The classic short-rep single. Thirty minutes of quality that leaves you able to run again tomorrow.' });
  add({ id: 'subt_s_1k', stim: 'subt_short', title: '10 × 1 km sub-T', kind: 'reps', zone: 'subt_short', reps: 10, repMin: 6, repMax: 14, repDist: 1000, rec: 'any', recDur: 1, src: 'Ingebrigtsen / Bakken evening session', why: 'Distance-based version: the same minutes, with a split to hold you honest every rep.' });
  add({ id: 'subt_s_15x2', stim: 'subt_short', title: '15 × 2 min sub-T', kind: 'reps', zone: 'subt_short', reps: 15, repMin: 10, repMax: 20, repDur: 2, repDurMin: 1.5, repDurMax: 3, rec: 'must_jog', recDur: 0.75, src: 'Bakken short-interval variant', why: 'Very short reps let you sit at the top of the sub-T band all session with minimal drift.' });
  add({ id: 'subt_s_400s', stim: 'subt_short', title: '25 × 400 m sub-T', kind: 'reps', zone: 'subt_short', reps: 25, repMin: 16, repMax: 32, repDist: 400, rec: 'must_jog', recDur: 0.5, src: 'Ingebrigtsen Thursday evening', why: 'Lots of quick reps with 30 s jogs. Feels like speed work, metabolically it is still threshold.' });
  add({ id: 'subt_s_2x8x3', stim: 'subt_short', title: '2 sets of 8 × 3 min sub-T', kind: 'sets', zone: 'subt_short', sets: 2, setsMin: 2, setsMax: 3, reps: 8, repMin: 5, repMax: 10, repDur: 3, repDurMin: 2, repDurMax: 4, rec: 'any', recDur: 1, setRec: 'jog_or_walk', setRecDur: 3 , src: 'Set-based sub-T', why: 'Breaking the session into two sets gives a mental reset mid-way without losing quality minutes.' });
  add({ id: 'subt_s_1200', stim: 'subt_short', title: '8 × 1200 m sub-T', kind: 'reps', zone: 'subt_short', reps: 8, repMin: 5, repMax: 10, repDist: 1200, rec: 'any', recDur: 1.25, src: 'Track sub-T', why: 'Three laps per rep: long enough to settle into rhythm, short enough to stay under the ceiling.' });
  add({ id: 'subt_s_tread', stim: 'subt_short', title: '10 × 3 min sub-T on 1–2% treadmill', kind: 'reps', zone: 'subt_short', reps: 10, repMin: 6, repMax: 14, repDur: 3, repDurMin: 2, repDurMax: 4, rec: 'walk_or_stand', recDur: 1, terrain: 'treadmill', src: 'Tjelta / Norwegian treadmill practice', why: 'A slight incline on a treadmill raises muscular load at a lower speed and removes heat and traffic from the equation.' });

  /* ---------- sub-T medium reps ---------- */
  add({ id: 'subt_m_5x6', stim: 'subt_med', title: '5 × 6 min sub-T', kind: 'reps', zone: 'subt_med', reps: 5, repMin: 3, repMax: 7, repDur: 6, repDurMin: 4, repDurMax: 8, rec: 'any', recDur: 1, src: 'Ingebrigtsen Tuesday morning / Bakken', why: 'The single most-used threshold session in the Norwegian model. Thirty minutes of quality, one-minute recoveries.' });
  add({ id: 'subt_m_6x5', stim: 'subt_med', title: '6 × 5 min sub-T', kind: 'reps', zone: 'subt_med', reps: 6, repMin: 4, repMax: 8, repDur: 5, repDurMin: 4, repDurMax: 7, rec: 'any', recDur: 1, src: 'Norwegian singles', why: 'A slightly shorter rep means a marginally faster sustainable pace for the same total.' });
  add({ id: 'subt_m_2000s', stim: 'subt_med', title: '4 × 2000 m sub-T', kind: 'reps', zone: 'subt_med', reps: 4, repMin: 3, repMax: 6, repDist: 2000, rec: 'any', recDur: 1.25, src: 'Ingebrigtsen Thursday morning', why: 'Distance-based long sub-T reps. Splits make drift obvious before it becomes a problem; at sub-elite pace four is usually plenty.' });
  add({ id: 'subt_m_mile', stim: 'subt_med', title: '5 × 1 mile sub-T', kind: 'reps', zone: 'subt_med', reps: 5, repMin: 3, repMax: 7, repDist: 1609.344, rec: 'must_jog', recDur: 1.5, src: 'Cruise-mile format at sub-T pace', why: 'The cruise-mile format run a little below threshold: comfortably hard, short jog, repeat. For Daniels\' own version at T pace, use the cruise-interval sessions.' });
  add({ id: 'subt_m_ladder', stim: 'subt_med', title: 'Sub-T ladder 4-5-6-5-4 min', kind: 'ladder', zone: 'subt_med', ladder: [4, 5, 6, 5, 4], rec: 'any', recDur: 1, src: 'Ladder variant', why: 'Identical quality minutes, but the changing rep length keeps your attention and hides the effort.' });
  add({ id: 'subt_m_3x2x6', stim: 'subt_med', title: '3 sets of 2 × 6 min sub-T', kind: 'sets', zone: 'subt_med', sets: 3, setsMin: 2, setsMax: 4, reps: 2, repMin: 2, repMax: 3, repDur: 6, repDurMin: 4, repDurMax: 8, rec: 'any', recDur: 1, setRec: 'jog_or_walk', setRecDur: 2.5, src: 'Set-based sub-T', why: 'Set breaks drop lactate a little further, so the later reps can still be run at full pace.' });
  add({ id: 'subt_m_hill', stim: 'subt_med', title: '5 × 6 min sub-T uphill', kind: 'reps', zone: 'subt_med', reps: 5, repMin: 3, repMax: 7, repDur: 6, repDurMin: 4, repDurMax: 8, rec: 'downhill_jog', recDur: 3, terrain: 'hill', src: 'Tjelta uphill sub-threshold', why: 'Uphill threshold reps hit the same lactate target at a slower speed, so impact forces drop while muscular load rises.' });
  add({ id: 'subt_m_6x1000', stim: 'subt_med', title: '6 × 1 km sub-T, 90 s jog', kind: 'reps', zone: 'subt_med', reps: 6, repMin: 4, repMax: 9, repDist: 1000, rec: 'must_jog', recDur: 1.5, src: 'Club threshold staple', why: 'Longer recoveries than the short-rep version, so each km can sit nearer the middle of the sub-T band.' });

  /* ---------- sub-T long reps ---------- */
  add({ id: 'subt_l_3x10', stim: 'subt_long', title: '3 × 10 min sub-T', kind: 'reps', zone: 'subt_long', reps: 3, repMin: 2, repMax: 4, repDur: 10, repDurMin: 8, repDurMax: 15, rec: 'must_jog', recDur: 2, src: 'Norwegian singles long-rep day', why: 'The slowest sub-T tier run in long blocks. Highest quality volume of the three sub-T sessions.' });
  add({ id: 'subt_l_2x15', stim: 'subt_long', title: '2 × 15 min sub-T', kind: 'reps', zone: 'subt_long', reps: 2, repMin: 2, repMax: 3, repDur: 15, repDurMin: 10, repDurMax: 20, rec: 'must_jog', recDur: 3, src: 'Tjelta / Bakken', why: 'Two long blocks: close to a continuous tempo but the break keeps the second half honest.' });
  add({ id: 'subt_l_4x8', stim: 'subt_long', title: '4 × 8 min sub-T', kind: 'reps', zone: 'subt_long', reps: 4, repMin: 3, repMax: 6, repDur: 8, repDurMin: 6, repDurMax: 12, rec: 'must_jog', recDur: 1.5, src: 'Norwegian singles', why: 'A middle ground: 32 min of quality in manageable eight-minute pieces.' });
  add({ id: 'subt_l_3k', stim: 'subt_long', title: '3 × 3 km sub-T', kind: 'reps', zone: 'subt_long', reps: 3, repMin: 2, repMax: 4, repDist: 3000, rec: 'must_jog', recDur: 2.5, src: 'Distance-based long reps', why: 'Three kilometre-splits per rep gives plenty of feedback inside each block.' });
  add({ id: 'subt_l_ladder', stim: 'subt_long', title: 'Sub-T ladder 8-10-12 min', kind: 'ladder', zone: 'subt_long', ladder: [8, 10, 12], rec: 'must_jog', recDur: 2, src: 'Ascending ladder', why: 'Builds into the session, so the longest and hardest block comes when you are fully warmed up.' });
  add({ id: 'subt_l_2x2mile', stim: 'subt_long', title: '2 × 2 miles sub-T', kind: 'reps', zone: 'subt_long', reps: 2, repMin: 2, repMax: 4, repDist: 3218.69, rec: 'must_jog', recDur: 3, src: 'Long cruise format at sub-T pace', why: 'Two long cruise blocks. Reliable, boring, effective.' });
  add({ id: 'subt_l_hill', stim: 'subt_long', title: '3 × 10 min sub-T on rolling terrain', kind: 'reps', zone: 'subt_long', reps: 3, repMin: 2, repMax: 4, repDur: 10, repDurMin: 8, repDurMax: 15, rec: 'jog_or_walk', recDur: 2, terrain: 'hill', src: 'Cross-country tradition', why: 'Run by heart rate and feel rather than pace — the undulations do the pacing for you.' });

  /* ---------- double threshold ---------- */
  add({ id: 'dbl_am_5x6', stim: 'subt_double_am', title: 'AM: 5 × 6 min at the lower lactate target', kind: 'reps', zone: 'subt_long', reps: 5, repMin: 4, repMax: 6, repDur: 6, repDurMin: 5, repDurMax: 8, rec: 'any', recDur: 1, src: 'Ingebrigtsen Tuesday AM (≈ 2.5 mmol)', why: 'Deliberately the easier of the two sessions. If the morning is run too hard the evening is lost and the whole point of the double disappears.' });
  add({ id: 'dbl_am_5x2000', stim: 'subt_double_am', title: 'AM: 4 × 2000 m at the lower target', kind: 'reps', zone: 'subt_long', reps: 4, repMin: 3, repMax: 6, repDist: 2000, rec: 'any', recDur: 1, src: 'Ingebrigtsen Thursday AM', why: 'Longer reps, same restraint. Finish feeling you could do two more.' });
  add({ id: 'dbl_am_3x10', stim: 'subt_double_am', title: 'AM: 3 × 10 min at the lower target', kind: 'reps', zone: 'subt_long', reps: 3, repMin: 2, repMax: 4, repDur: 10, repDurMin: 8, repDurMax: 12, rec: 'must_jog', recDur: 2, src: 'Bakken', why: 'Fewer interruptions in the morning block; leaves the faster, shorter work for the evening.' });
  add({ id: 'dbl_pm_10x1k', stim: 'subt_double_pm', title: 'PM: 10 × 1 km at the upper target', kind: 'reps', zone: 'subt_short', reps: 10, repMin: 6, repMax: 12, repDist: 1000, rec: 'any', recDur: 1, src: 'Ingebrigtsen Tuesday PM (≈ 3.5 mmol)', why: 'The faster half of the day, on legs already primed by the morning. Still capped below LT2.' });
  add({ id: 'dbl_pm_25x400', stim: 'subt_double_pm', title: 'PM: 25 × 400 m at the upper target', kind: 'reps', zone: 'subt_short', reps: 25, repMin: 16, repMax: 30, repDist: 400, rec: 'must_jog', recDur: 0.5, src: 'Ingebrigtsen Thursday PM', why: 'Short, sharp, numerous. 30-second jogs; the pace feels easy and the volume does the work.' });
  add({ id: 'dbl_pm_8x3', stim: 'subt_double_pm', title: 'PM: 8 × 3 min at the upper target', kind: 'reps', zone: 'subt_short', reps: 8, repMin: 6, repMax: 12, repDur: 3, repDurMin: 2, repDurMax: 4, rec: 'any', recDur: 1, src: 'Time-based evening double', why: 'Time-based alternative for when you have no track or measured loop.' });

  /* ---------- continuous threshold ---------- */
  add({ id: 'lt2_cont_25', stim: 'lt2_cont', title: '25 min continuous threshold', kind: 'cont', zone: 'lt2', contDur: 25, contMin: 15, contMax: 40, src: 'The "Ingebrigtsen 25"', why: 'One block at threshold, no recoveries. The purest test of whether your threshold pace is honest.' });
  add({ id: 'lt2_tempo_20', stim: 'lt2_cont', optIn: true, title: '20 min tempo at T pace', kind: 'cont', zone: 'lt2', contDur: 20, contMin: 15, contMax: 30, src: 'Daniels tempo run', why: 'Daniels\' standard tempo: twenty unbroken minutes at the pace you could race for about an hour.' });
  add({ id: 'lt2_cont_2x15', stim: 'lt2_cont', title: '2 × 15 min threshold', kind: 'reps', zone: 'lt2', reps: 2, repMin: 2, repMax: 3, repDur: 15, repDurMin: 10, repDurMax: 20, rec: 'must_jog', recDur: 3, src: 'Classic broken tempo', why: 'Almost continuous, but the three-minute jog makes the second block repeatable at the same pace.' });
  add({ id: 'lt2_cont_40_prog', stim: 'lt2_cont', title: '35 min progressive tempo', kind: 'custom', build: 'progTempo', src: 'Tinman tempo', why: 'Starts at the slow end of the band and finishes at threshold, so the hardest running happens when you are most warmed up.' });
  add({ id: 'lt2_cont_3x8', stim: 'lt2_cont', title: '3 × 8 min threshold', kind: 'reps', zone: 'lt2', reps: 3, repMin: 2, repMax: 5, repDur: 8, repDurMin: 6, repDurMax: 12, rec: 'must_jog', recDur: 2, src: 'Pfitzinger-style LT', why: 'Keeps the concentration high without the mental weight of one long block.' });
  add({ id: 'lt2_cont_hm_tempo', stim: 'lt2_cont', title: '30 min at half-marathon effort', kind: 'cont', zone: 'subt_short', contDur: 30, contMin: 20, contMax: 45, src: 'Hansons HM tempo', why: 'A touch below true threshold, which is what makes 30 unbroken minutes realistic every week.' });

  /* ---------- cruise intervals at T pace ---------- */
  add({ id: 'cruise_5x6', stim: 'lt2_cruise', title: '5 × 6 min cruise intervals', kind: 'reps', zone: 'lt2', reps: 5, repMin: 3, repMax: 7, repDur: 6, repDurMin: 4, repDurMax: 8, rec: 'must_jog', recDur: 1.25, src: 'Daniels cruise intervals', why: 'Threshold pace in six-minute pieces with a little over a minute of jogging. More time at T pace than one tempo run, at the same effort.' });
  add({ id: 'cruise_mile', stim: 'lt2_cruise', title: '5 × 1 mile cruise intervals', kind: 'reps', zone: 'lt2', reps: 5, repMin: 3, repMax: 7, repDist: 1609.344, rec: 'must_jog', recDur: 1.25, src: 'Daniels cruise intervals', why: 'The original cruise mile. Run every rep at the same pace; if the last one has to be forced, the first ones were too fast.' });
  add({ id: 'cruise_1k', stim: 'lt2_cruise', title: '7 × 1 km cruise intervals', kind: 'reps', zone: 'lt2', reps: 7, repMin: 4, repMax: 10, repDist: 1000, rec: 'must_jog', recDur: 1, src: 'Daniels cruise intervals', why: 'Short cruise reps with a one-minute jog. The easiest version to pace, and a good one for heat.' });
  add({ id: 'cruise_3x10', stim: 'lt2_cruise', title: '3 × 10 min cruise intervals', kind: 'reps', zone: 'lt2', reps: 3, repMin: 2, repMax: 4, repDur: 10, repDurMin: 8, repDurMax: 15, rec: 'must_jog', recDur: 2, src: 'Daniels cruise intervals', why: 'Long cruise blocks with two minutes between. The closest thing to a continuous tempo that still lets you reach thirty minutes.' });

  /* ---------- critical velocity ---------- */
  add({ id: 'cv_6x1k', stim: 'cv', title: '6 × 1 km at CV', kind: 'reps', zone: 'cv', reps: 6, repMin: 4, repMax: 8, repDist: 1000, rec: 'must_jog', recDur: 1.5, src: 'Tinman CV', why: 'The CV staple. Fast enough to raise aerobic power, controlled enough to repeat within 72 hours.' });
  add({ id: 'cv_5x5', stim: 'cv', title: '5 × 5 min at CV', kind: 'reps', zone: 'cv', reps: 5, repMin: 3, repMax: 6, repDur: 5, repDurMin: 3, repDurMax: 6, rec: 'must_jog', recDur: 2, src: 'Tinman CV', why: 'Time-based CV. Five minutes is long enough that pace discipline matters from the first stride.' });
  add({ id: 'cv_8x800', stim: 'cv', title: '8 × 800 m at CV', kind: 'reps', zone: 'cv', reps: 8, repMin: 5, repMax: 12, repDist: 800, rec: 'must_jog', recDur: 1.25, src: 'Tinman CV', why: 'Shorter reps, same total. Easier to hold the pace when it is hot or you are tired.' });
  add({ id: 'han_12x400', stim: 'cv', optIn: true, title: '12 × 400 m at 5–10 km pace', kind: 'reps', zone: 'cv', reps: 12, repMin: 6, repMax: 14, repDist: 400, rec: 'must_jog', recDist: 400, src: 'Hansons speed session', why: 'Hansons speed work totals about three miles at 5–10 km pace, with an equal or slightly shorter jog between reps.' });
  add({ id: 'han_6x800', stim: 'cv', optIn: true, title: '6 × 800 m at 5–10 km pace', kind: 'reps', zone: 'cv', reps: 6, repMin: 4, repMax: 8, repDist: 800, rec: 'must_jog', recDist: 400, src: 'Hansons speed session', why: 'The middle step of the Hansons speed ladder: about three miles of work, broken into 800s.' });
  add({ id: 'cv_2x3x1k', stim: 'cv', title: '2 sets of 3 × 1 km at CV', kind: 'sets', zone: 'cv', sets: 2, setsMin: 2, setsMax: 3, reps: 3, repMin: 2, repMax: 4, repDist: 1000, rec: 'must_jog', recDur: 1.25, setRec: 'jog_or_walk', setRecDur: 3, src: 'Set-based CV', why: 'A longer break halfway keeps the second set as fast as the first.' });
  add({ id: 'cv_ladder', stim: 'cv', title: 'CV ladder 1200-1000-800-600', kind: 'custom', build: 'cvLadder', src: 'Descending CV ladder', why: 'Reps shorten as fatigue builds, so the pace stays constant while the effort stays level.' });
  add({ id: 'cv_3x2mi', stim: 'cv', title: '3 × 2000 m at CV', kind: 'reps', zone: 'cv', reps: 3, repMin: 2, repMax: 5, repDist: 2000, rec: 'must_jog', recDur: 2.5, src: 'Long CV reps', why: 'Fewer, longer CV reps: more specific to 10 km racing, more demanding to pace.' });
  add({ id: 'cv_cont_tempo_200', stim: 'cv', title: '5 × 1 km at CV + 4 × 200 m', kind: 'custom', build: 'cvReps200', params: { reps: 5, repMin: 3, repMax: 6 }, src: 'Tinman CV + 200s', why: 'Tinman\'s usual shape: kilometre reps at CV, then a few quick 200s with a jog for mechanics. The CV work stays in reps, because this is only about a 30-minute race pace.' });

  /* ---------- over/unders ---------- */
  add({ id: 'ou_6x_2over_2under', stim: 'over_under', title: '6 × (2 min over / 2 min under)', kind: 'custom', build: 'ouAlternate', params: { reps: 6, repMin: 4, repMax: 8, overMin: 2, underMin: 2, over: 'cv', under: 'steady' }, src: 'Canova alternations', why: 'Push above threshold, then clear it while still running fast. Trains production and clearance in the same breath.' });
  add({ id: 'ou_4x_3over_3under', stim: 'over_under', title: '4 × (3 min over / 3 min float)', kind: 'custom', build: 'ouAlternate', params: { reps: 4, repMin: 3, repMax: 6, overMin: 3, underMin: 3, over: 'cv', under: 'mp' }, src: 'Magness over/under', why: 'Longer alternations with a marathon-pace float. The fast part is above threshold and the float below it, so the average lands close to threshold.' });
  add({ id: 'ou_km_alt', stim: 'over_under', title: '5 × (1 km over / 1 km under)', kind: 'custom', build: 'ouAlternate', params: { reps: 5, repMin: 3, repMax: 10, overDist: 1000, underDist: 1000, over: 'subt_short', under: 'steady' }, src: 'Canova marathon alternations', why: 'The marathon version: a kilometre a little faster than race pace, then a kilometre a little slower without jogging, so the average lands on race pace.' });
  add({ id: 'ou_cont_wave', stim: 'over_under', title: '24 min continuous wave tempo', kind: 'custom', build: 'ouAlternate', params: { reps: 8, repMin: 6, repMax: 10, overMin: 1, underMin: 2, over: 'cv', under: 'subt_long' }, src: 'Wave tempo (Canova)', why: 'Short surges inside an unbroken tempo. Never stops, never settles.' });
  add({ id: 'ou_mona', stim: 'over_under', title: 'Mona fartlek (2×90 / 4×60 / 4×30 / 4×15 s)', kind: 'custom', build: 'monaFartlek', src: 'Chris Wardlaw for Steve Moneghetti', why: 'Twenty minutes, descending efforts, equal floats that must stay fast. An over/under session disguised as speed play.' });

  /* ---------- marathon-pace tempo ---------- */
  add({ id: 'mp_cont_40', stim: 'mp_tempo', title: '40 min continuous at MP', kind: 'cont', zone: 'mp', contDur: 40, contMin: 20, contMax: 70, src: 'Hansons MP tempo', why: 'Unbroken race pace. Also the best rehearsal of race-day fuelling and drinking.' });
  add({ id: 'mp_tinman_tempo', stim: 'mp_tempo', optIn: true, title: '35 min Tinman tempo', kind: 'cont', zone: 'mp', paceAdj: 6, contDur: 35, contMin: 20, contMax: 50, src: 'Tinman tempo', why: 'Slower than most tempo runs: 75–80% of vVO₂max, around marathon pace or just behind it. It builds endurance without taking anything from the next CV session.' });
  add({ id: 'han_strength_mile', stim: 'mp_tempo', optIn: true, title: '6 × 1 mile, 10 s per mile faster than marathon pace', kind: 'reps', zone: 'mp', paceAdj: -6.2, reps: 6, repMin: 3, repMax: 6, repDist: 1609.344, rec: 'must_jog', recDist: 400, src: 'Hansons strength session', why: 'Hansons strength work: about six miles at ten seconds per mile faster than marathon pace, with short jogs. The volume does the work, not the speed.' });
  add({ id: 'han_strength_2mile', stim: 'mp_tempo', optIn: true, title: '3 × 2 miles, 10 s per mile faster than marathon pace', kind: 'reps', zone: 'mp', paceAdj: -6.2, reps: 3, repMin: 2, repMax: 3, repDist: 3218.69, rec: 'must_jog', recDist: 800, src: 'Hansons strength session', why: 'The same strength session in longer pieces, which asks for more concentration at the same pace.' });
  add({ id: 'mp_3x12', stim: 'mp_tempo', title: '3 × 12 min at MP', kind: 'reps', zone: 'mp', reps: 3, repMin: 2, repMax: 5, repDur: 12, repDurMin: 8, repDurMax: 20, rec: 'must_jog', recDur: 2, src: 'Broken MP', why: 'Same race-pace minutes with short jogs, so form and pace both hold to the last block.' });
  add({ id: 'mp_2x20', stim: 'mp_tempo', title: '2 × 20 min at MP', kind: 'reps', zone: 'mp', reps: 2, repMin: 2, repMax: 3, repDur: 20, repDurMin: 12, repDurMax: 30, rec: 'must_jog', recDur: 3, src: 'Pfitzinger', why: 'Two long race-pace blocks — the closest weekly session to the second half of a marathon.' });
  add({ id: 'mp_subt_sandwich', stim: 'mp_tempo', title: 'MP block, sub-T insert, MP block', kind: 'custom', build: 'mpSubtSandwich', src: 'Canova specific work', why: 'A faster insert in the middle makes returning to race pace afterwards feel easy — exactly the sensation you want at 30 km.' });
  add({ id: 'mp_prog_to_hm', stim: 'mp_tempo', title: '30 min MP → 10 min HM effort', kind: 'custom', build: 'mpToHm', src: 'Progressive race-pace work', why: 'Finishing faster than race pace builds the confidence that MP is genuinely comfortable.' });

  /* ---------- VO2max short ---------- */
  add({ id: 'vo2_3015', stim: 'vo2_short', title: '3 sets of 13 × (30 s on / 15 s off)', kind: 'custom', build: 'microIntervals', params: { sets: 3, setsMin: 2, setsMax: 4, reps: 13, repMin: 8, repMax: 16, onSec: 30, offSec: 15, zone: 'vo2', rec: 'must_jog', setRecDur: 3 }, src: 'Rønnestad et al. 30/15 micro-intervals', why: 'Thirty seconds on, fifteen off, in three sets. The recoveries are too short for oxygen uptake to fall far. Most of the evidence is from cyclists.' });
  add({ id: 'vo2_3030', stim: 'vo2_short', title: '2 sets of 12 × (30 s on / 30 s off)', kind: 'custom', build: 'microIntervals', params: { sets: 2, setsMin: 2, setsMax: 3, reps: 12, repMin: 8, repMax: 20, onSec: 30, offSec: 30, zone: 'vo2', recHalfSpeed: true, rec: 'must_jog', setRecDur: 3 }, src: 'Billat 30/30 at vVO₂max', why: 'Billat\'s protocol prescribes both halves: 30 s at the speed that elicits VO₂max, then 30 s at half that speed — a defined jog, not a free choice. Accumulates a large time at VO₂max for the effort.' });
  add({ id: 'vo2_4015', stim: 'vo2_short', title: '3 sets of 10 × (40 s on / 20 s off)', kind: 'custom', build: 'microIntervals', params: { sets: 3, setsMin: 2, setsMax: 4, reps: 10, repMin: 6, repMax: 14, onSec: 40, offSec: 20, zone: 'vo2', rec: 'must_jog', setRecDur: 3 }, src: 'Micro-interval variant', why: 'A slightly longer "on" raises the oxygen cost per rep while keeping the total manageable.' });
  add({ id: 'vo2_1min', stim: 'vo2_short', title: '10 × 1 min at VO₂max', kind: 'reps', zone: 'vo2', reps: 10, repMin: 6, repMax: 14, repDur: 1, repDurMin: 1, repDurMax: 2, rec: 'must_jog', recDur: 1, src: 'Classic 1-minute repeats', why: 'Simple and self-limiting — if you cannot hold the pace by rep eight, the first ones were too fast.' });
  add({ id: 'vo2_hill_30', stim: 'vo2_short', title: '12 × 1 min uphill at VO₂max effort', kind: 'reps', zone: 'vo2', reps: 12, repMin: 8, repMax: 16, repDur: 1, repDurMin: 0.5, repDurMax: 2, rec: 'downhill_jog', recDur: 1.5, terrain: 'hill', src: 'Uphill VO₂max', why: 'Uphill reaches VO₂max at a lower speed, so you get the cardiac stimulus with much less impact.' });
  add({ id: 'vo2_200_float', stim: 'vo2_short', title: '16 × 200 m with 200 m float', kind: 'reps', zone: 'vo2', reps: 16, repMin: 10, repMax: 24, repDist: 200, rec: 'must_float', recDist: 200, src: 'Continuous 200s', why: 'A floating recovery means heart rate never drops, so the session sits near VO₂max almost end to end.' });

  /* ---------- VO2max long ---------- */
  add({ id: 'vo2_4x8', stim: 'vo2_long', title: '4 × 8 min at about 90% of max HR', kind: 'reps', zone: 'cv', reps: 4, repMin: 3, repMax: 5, repDur: 8, repDurMin: 6, repDurMax: 10, rec: 'must_jog', recDur: 2, src: 'Seiler et al. 2013', why: 'Seiler\'s group did this at about 90% of peak heart rate and improved more than groups doing 4 × 4 or 4 × 16 min. They were recreational cyclists. For a runner that effort is near 10 km pace, not VO₂max pace: 32 minutes cannot be run any faster.' });
  add({ id: 'vo2_5x4', stim: 'vo2_long', title: '5 × 4 min at interval pace', kind: 'reps', zone: 'ivl', reps: 5, repMin: 4, repMax: 6, repDur: 4, repDurMin: 3, repDurMax: 5, rec: 'must_jog', recDur: 2.5, src: 'Norwegian 4 × 4 lineage', why: 'Oxygen uptake takes a minute or two to climb, so a four-minute rep spends its second half near the maximum. Interval pace is what you could race for 12–15 minutes.' });
  add({ id: 'vo2_5x1k', stim: 'vo2_long', title: '5 × 1 km at interval pace', kind: 'reps', zone: 'ivl', reps: 5, repMin: 4, repMax: 7, repDist: 1000, rec: 'must_jog', recDur: 2.5, src: 'Daniels I-pace', why: 'Daniels\' interval kilometre, between 3 km and 5 km race pace. Jog for about as long as the rep took. If a kilometre would take you more than five minutes, the app shortens it.' });
  add({ id: 'vo2_pfitz_5x1k', stim: 'vo2_long', optIn: true, title: '5 × 1 km at 5 km race pace', kind: 'reps', zone: 'ivl', racePace: 5000, reps: 5, repMin: 4, repMax: 7, repDist: 1000, rec: 'must_jog', recDur: 2.5, src: 'Pfitzinger VO₂max session', why: 'Pfitzinger runs VO₂max reps at 5 km race pace, a touch slower than Daniels, and jogs for 50–90% of the rep time.' });
  add({ id: 'vo2_6x1200', stim: 'vo2_long', title: '5 × 1200 m at interval pace', kind: 'reps', zone: 'ivl', reps: 5, repMin: 3, repMax: 6, repDist: 1200, rec: 'must_jog', recDur: 3, src: 'Daniels I-pace', why: 'Slightly longer than the kilometre version, so each rep spends more time near VO₂max. Daniels keeps interval reps to five minutes, so slower runners get a shorter distance.' });
  add({ id: 'vo2_3x6_3x2', stim: 'vo2_long', title: '3 × 6 min then 3 × 2 min', kind: 'custom', build: 'vo2Mixed', src: 'Mixed-length VO₂max', why: 'Six-minute reps at 5–10 km effort raise oxygen uptake close to its maximum; the two-minute reps then finish the job a gear faster on tired legs.' });
  add({ id: 'vo2_hill_long', stim: 'vo2_long', title: '5 × 3 min uphill at interval effort', kind: 'reps', zone: 'ivl', reps: 5, repMin: 4, repMax: 7, repDur: 3, repDurMin: 2, repDurMax: 5, rec: 'downhill_jog', recDur: 3, terrain: 'hill', src: 'Uphill interval training', why: 'A small trial found uphill intervals improved running economy and 5 km time, and the slope keeps the speed, and so the landing forces, down.' });

  /* ---------- repetition / speed ---------- */
  add({ id: 'rep_12x200', stim: 'rep_speed', title: '12 × 200 m at R pace', kind: 'reps', zone: 'rep', reps: 12, repMin: 8, repMax: 20, repDist: 200, rec: 'walk_or_stand', recDur: 2, src: 'Daniels R pace', why: 'Fast and relaxed with full recovery. Economy work, not an anaerobic session — if you are gasping, slow down.' });
  add({ id: 'rep_8x400', stim: 'rep_speed', title: '8 × 400 m at R pace', kind: 'reps', zone: 'rep', reps: 8, repMin: 5, repMax: 12, repDist: 400, rec: 'walk_or_stand', recDur: 3, src: 'Daniels R pace', why: 'The classic quarter. Take the full three minutes — the rest is part of the prescription.' });
  add({ id: 'rep_200_tinman', stim: 'rep_speed', title: '10 × 200 m fast with 200 m jog', kind: 'reps', zone: 'rep', reps: 10, repMin: 6, repMax: 16, repDist: 200, rec: 'must_jog', recDist: 200, src: 'Tinman 200s', why: 'Tinman\'s mechanics work: quick 200s with a jog, done after aerobic work rather than instead of it.' });
  add({ id: 'rep_6x600', stim: 'rep_speed', title: '6 × 600 m at 1500 m pace', kind: 'reps', zone: 'rep', racePace: 1500, reps: 6, repMin: 4, repMax: 8, repDist: 600, rec: 'walk_or_stand', recDur: 4, src: 'Middle-distance staple', why: 'Long enough to develop speed-endurance, short enough to stay mechanically clean.' });
  add({ id: 'rep_ins_outs', stim: 'rep_speed', title: '8 × 300 m (in-and-out 100s)', kind: 'reps', zone: 'rep', reps: 8, repMin: 6, repMax: 12, repDist: 300, rec: 'walk_or_stand', recDur: 2.5, src: 'Float-and-surge 300s', why: 'Changing gear inside each rep teaches relaxation at speed better than a constant-pace rep does.' });
  add({ id: 'rep_grass_200', stim: 'rep_speed', title: '14 × 200 m on grass', kind: 'reps', zone: 'rep', reps: 14, repMin: 8, repMax: 20, repDist: 200, rec: 'jog_or_walk', recDur: 1.5, src: 'Grass reps', why: 'Same speed stimulus on a forgiving surface, which is how to run reps often without paying for it.' });

  /* ---------- hills ---------- */
  add({ id: 'hill_sprints_10', stim: 'hill_short', title: '10 × 10 s maximal hill sprints', kind: 'reps', zone: 'strides', reps: 10, repMin: 6, repMax: 16, repDur: 0.167, rec: 'walk_down', recDur: 2, terrain: 'hill', src: 'Hudson / Magness', why: 'Near-maximal force production with almost no eccentric loading. Treat it as strength work, not running.' });
  add({ id: 'hill_sprints_8s', stim: 'hill_short', title: '8 × 8 s hill sprints from a standstill', kind: 'reps', zone: 'strides', reps: 8, repMin: 6, repMax: 12, repDur: 0.133, rec: 'walk_down', recDur: 2.5, terrain: 'hill', src: 'Sprint-start variant', why: 'Starting from still maximises force at low speed — the closest running gets to a heavy lift.' });
  add({ id: 'hill_15s_steep', stim: 'hill_short', title: '12 × 15 s on a steep hill', kind: 'reps', zone: 'strides', reps: 12, repMin: 8, repMax: 16, repDur: 0.25, rec: 'walk_down', recDur: 2, terrain: 'hill', src: 'Steep-hill power', why: 'A steeper gradient shifts the work towards the glutes and hip extensors.' });
  add({ id: 'hill_reps_60', stim: 'hill_long', title: '10 × 60 s hill reps', kind: 'reps', zone: 'vo2', reps: 10, repMin: 6, repMax: 14, repDur: 1, rec: 'downhill_jog', recDur: 2, terrain: 'hill', src: 'Lydiard hill resistance', why: 'A minute of climbing repeated: strength-endurance plus a strong aerobic stimulus in one session.' });
  add({ id: 'hill_reps_90', stim: 'hill_long', title: '8 × 90 s hill reps', kind: 'reps', zone: 'cv', reps: 8, repMin: 5, repMax: 12, repDur: 1.5, rec: 'downhill_jog', recDur: 2.5, terrain: 'hill', src: 'Hill resistance phase', why: 'Longer climbs shift the emphasis from power towards sustained strength-endurance.' });
  add({ id: 'hill_20x200', stim: 'hill_long', optIn: true, title: '20 × 200 m hill reps', kind: 'reps', zone: 'vo2', reps: 20, repMin: 10, repMax: 24, repDist: 200, rec: 'downhill_jog', recDur: 1.25, terrain: 'hill', src: 'Ingebrigtsen Saturday hills', why: 'The third hard day of the Norwegian week: many short, fast climbs with an easy jog down. The one session where lactate is allowed to rise well past threshold.' });
  add({ id: 'hill_circuit', stim: 'hill_long', title: 'Lydiard hill circuit (bounding, springing, striding)', kind: 'custom', build: 'hillCircuit', terrain: 'hill', src: 'Lydiard hill circuit', why: 'Bound uphill, stride the flat, run down relaxed, repeat. Builds elastic strength the way Lydiard intended.' });
  add({ id: 'hill_long_grind', stim: 'hill_long', title: '4 × 4 min uphill, steady', kind: 'reps', zone: 'subt_med', reps: 4, repMin: 3, repMax: 6, repDur: 4, repDurMin: 3, repDurMax: 6, rec: 'downhill_jog', recDur: 3, terrain: 'hill', src: 'Sustained hill climbing', why: 'Threshold effort uphill: sustained muscular load without threshold-level impact.' });

  /* ---------- fartlek ---------- */
  add({ id: 'fart_mona', stim: 'fartlek', title: 'Mona fartlek (20 min)', kind: 'custom', build: 'monaFartlek', src: 'Chris Wardlaw / Steve Moneghetti', why: 'Twenty minutes, descending reps, floats as fast as you can keep them. Covers everything from threshold to 1500 m speed.' });
  add({ id: 'fart_jono', stim: 'fartlek', title: 'Jono fartlek (8 × 3 min / 2 min float)', kind: 'custom', build: 'ouAlternate', params: { reps: 8, repMin: 5, repMax: 9, overMin: 3, underMin: 2, over: 'cv', under: 'steady', overOnly: true }, src: 'Named after Jonathan Wyatt (New Zealand)', why: 'Big aerobic session with floats that never let heart rate fall. Brutally effective, no track needed.' });
  add({ id: 'fart_1_2_3', stim: 'fartlek', title: 'Pyramid fartlek 1-2-3-4-3-2-1 min', kind: 'ladder', zone: 'cv', ladder: [1, 2, 3, 4, 3, 2, 1], rec: 'must_jog', recDur: 1.5, src: 'Pyramid fartlek', why: 'Changing rep length keeps the mind busy and covers VO₂max down to threshold in one session.' });
  add({ id: 'fart_lydiard', stim: 'fartlek', title: 'Lydiard fartlek — by feel', kind: 'custom', build: 'freeFartlek', src: 'Lydiard', why: 'No watch. Surge when you feel good, float when you do not, for the prescribed time. Lydiard\'s one weekly fast session in the base phase.' });
  add({ id: 'fart_hills_mixed', stim: 'fartlek', title: 'Hilly fartlek — hard up, float down', kind: 'custom', build: 'hillFartlek', terrain: 'hill', src: 'Cross-country tradition', why: 'Let the terrain set the intervals. Strength and aerobic power with no pacing decisions at all.' });
  add({ id: 'fart_90_90', stim: 'fartlek', title: '12 × 90 s on / 90 s off', kind: 'reps', zone: 'cv', reps: 12, repMin: 8, repMax: 16, repDur: 1.5, repDurMin: 1, repDurMax: 2, rec: 'must_jog', recDur: 1.5, src: 'Even fartlek', why: 'Simplest structure there is, and the equal recovery means you can run every rep at the same pace.' });
  add({ id: 'fart_iten_1_1', stim: 'fartlek', optIn: true, title: '20 × 1 min hard / 1 min easy', kind: 'reps', zone: 'cv', reps: 20, repMin: 12, repMax: 25, repDur: 1, rec: 'must_jog', recDur: 1, src: 'Iten group fartlek', why: 'The simplest of the Kenyan fartleks. Settle in, run every hard minute at the same effort, and let the group pull you through the second half.' });
  add({ id: 'fart_iten_2_1', stim: 'fartlek', optIn: true, title: '13 × 2 min hard / 1 min easy', kind: 'reps', zone: 'cv', reps: 13, repMin: 8, repMax: 17, repDur: 2, rec: 'must_jog', recDur: 1, src: 'Iten group fartlek', why: 'Two hard, one easy. The short recovery makes this the more demanding version, so start it slower than the one-minute session.' });

  /* ---------- easy interval method ---------- */
  add({ id: 'eim_200s', stim: 'eim_short', title: '15 × 200 m with 200 m recovery', kind: 'reps', zone: 'vo2', reps: 15, repMin: 8, repMax: 20, repDist: 200, rec: 'jog_walk_jog', recDist: 200, src: 'Klaas Lok — Easy Interval Method', why: 'Lok\u2019s staple: 200s at roughly 3 km race pace with an equal 200 m of slow running between. Ten seconds of walking at each end of every rep keeps the whole thing genuinely easy despite the speed.' });
  add({ id: 'eim_400s', stim: 'eim_short', title: '10 × 400 m with 400 m recovery', kind: 'reps', zone: 'cv', reps: 10, repMin: 6, repMax: 14, repDist: 400, rec: 'jog_walk_jog', recDist: 400, src: 'Klaas Lok — Easy Interval Method', why: 'The core EIM session: 400s between 5 km and 10 km race pace, with an equal 400 m of slow running. The recovery is what makes a fast pace feel unremarkable.' });
  add({ id: 'eim_300s', stim: 'eim_short', title: '12 × 300 m with 300 m recovery', kind: 'reps', zone: 'cv', reps: 12, repMin: 8, repMax: 18, repDist: 300, rec: 'jog_walk_jog', recDist: 300, src: 'EIM variant', why: 'Between the 200 and the 400: enough rhythm to settle into, short enough to stay relaxed all the way through.' });
  add({ id: 'eim_1000s', stim: 'eim_long', title: '6 × 1000 m at half-marathon pace', kind: 'reps', zone: 'subt_short', reps: 6, repMin: 4, repMax: 12, repDist: 1000, rec: 'jog_or_walk', recDur: 2, src: 'Klaas Lok — Easy Interval Method', why: 'The long EIM session: kilometres at about half-marathon pace. At this rep length the equal-distance rule is dropped — two minutes of easy running is enough, because the pace is already sub-threshold.' });
  add({ id: 'eim_600s', stim: 'eim_long', title: '10 × 600 m with 90 s recovery', kind: 'reps', zone: 'subt_short', reps: 10, repMin: 6, repMax: 14, repDist: 600, rec: 'jog_or_walk', recDur: 1.5, src: 'EIM variant', why: 'A middle distance for EIM: aerobic volume with the rhythm of track running and recoveries short enough to keep heart rate up.' });
  add({ id: 'eim_mixed', stim: 'eim_long', title: 'EIM ladder 1000-600-400-600-1000-1000 m', kind: 'custom', build: 'eimLadder', src: 'EIM variant', why: 'Varying the rep length keeps the session interesting without ever changing the effort.' });

  /* ---------- MAF / low-HR ---------- */
  add({ id: 'maf_run', stim: 'maf_aerobic', title: 'MAF-capped aerobic run', kind: 'cont', zone: 'easy', contWhole: true, mafCap: true, src: 'Maffetone method', why: 'Hard ceiling on heart rate, no exceptions, even on hills. Slow at first; the pace at that heart rate is the thing that improves.' });
  add({ id: 'maf_long', stim: 'maf_aerobic', title: 'Long MAF-capped run', kind: 'cont', zone: 'easy', contWhole: true, mafCap: true, src: 'Maffetone method', why: 'The long run under the aerobic ceiling. Expect to walk hills early on — that is the method working, not failing.' });


  /* ---------- Iglói-style sets ---------- */
  add({ id: 'igloi_classic', stim: 'igloi_set', title: 'Iglói classic: 8×200 / 4×400 / 10×150 / 4×400', kind: 'custom', build: 'igloiClassic', src: 'Mihály Iglói (Bob Schul, László Tábori)', why: 'The signature shape: a set of easy "fresh" reps, a set that builds fresh–good–good–hard, a clearing set of very short reps, then one more building set. Effort words, not paces.' });
  add({ id: 'igloi_100s', stim: 'igloi_set', title: '3 sets of 10 × 100 m', kind: 'sets', zone: 'rep', sets: 3, setsMin: 2, setsMax: 4, reps: 10, repMin: 6, repMax: 14, repDist: 100, rec: 'must_jog', recDist: 100, setRec: 'jog_or_walk', setRecDur: 3, src: 'Iglói short-swing work', why: 'Short-swing reps: high cadence, short stride, relaxed. The volume is substantial, the effort per rep is not.' });
  add({ id: 'igloi_200_sets', stim: 'igloi_set', title: '4 sets of 5 × 200 m, building within each set', kind: 'sets', zone: 'cv', sets: 4, setsMin: 3, setsMax: 5, reps: 5, repMin: 4, repMax: 7, repDist: 200, rec: 'must_jog', recDist: 100, setRec: 'jog_or_walk', setRecDur: 2.5, src: 'Iglói set structure', why: 'Build through each set — fresh, fresh, good, good, hard — then reset. The set break is what lets the quality hold for four rounds.' });
  add({ id: 'igloi_300_mixed', stim: 'igloi_set', title: '3 sets of 6 × 300 m, long swing', kind: 'sets', zone: 'ivl', sets: 3, setsMin: 2, setsMax: 4, reps: 6, repMin: 4, repMax: 8, repDist: 300, rec: 'must_jog', recDist: 150, setRec: 'jog_or_walk', setRecDur: 3, src: 'Iglói long-swing work', why: 'Long-swing reps: longer stride, lower cadence, a gear up from the 100s. Same structure, different mechanical emphasis.' });

  /* ---------- heart-rate-controlled intervals ---------- */
  add({ id: 'gerschler_200', stim: 'hr_interval', title: 'Gerschler intervals: 20 × 200 m to a heart-rate ceiling', kind: 'custom', build: 'hrControlled', params: { reps: 20, repMin: 10, repMax: 30, dist: 200, zone: 'vo2' }, src: 'Woldemar Gerschler & Herbert Reindell', why: 'Run each rep hard enough to reach the ceiling, then jog until heart rate falls to the floor. When the recovery stops arriving inside 90 seconds, the session is over — however many reps you have done.' });
  add({ id: 'gerschler_400', stim: 'hr_interval', title: 'Gerschler intervals: 12 × 400 m to a heart-rate ceiling', kind: 'custom', build: 'hrControlled', params: { reps: 12, repMin: 8, repMax: 20, dist: 400, zone: 'vo2' }, src: 'Gerschler–Reindell, 400 m variant', why: 'A longer rep reaches the ceiling more gradually and takes longer to clear, so the session self-limits sooner. Fewer reps, same rule.' });
  add({ id: 'hr_floor_1min', stim: 'hr_interval', title: 'Autoregulated 1 min repeats to a heart-rate floor', kind: 'custom', build: 'hrControlled', params: { reps: 14, repMin: 8, repMax: 20, durMin: 1, zone: 'vo2' }, src: 'Time-based Gerschler variant', why: 'Time-based rather than distance-based, so it works on a trail, a treadmill or in the dark. The heart-rate floor still decides when to start the next one.' });

  /* ---------- build-up runs ---------- */
  add({ id: 'buildup_kenyan', stim: 'buildup', title: 'Kenyan progressive run', kind: 'custom', build: 'buildUp', params: { stages: ['easy', 'easy', 'steady', 'mp', 'subt_long'] }, src: 'Iten group practice', why: 'Start slower than feels necessary and lift every few kilometres until the last stretch sits just under threshold. One unbroken run; no stopping, no recoveries.' });
  add({ id: 'buildup_3stage', stim: 'buildup', title: '3-stage build-up: easy → marathon pace → threshold', kind: 'custom', build: 'buildUp', params: { stages: ['easy', 'mp', 'subt_short'] }, src: 'Build-up run', why: 'Three clear gears rather than a continuous drift, which is far easier to execute honestly.' });
  add({ id: 'buildup_long_fin', stim: 'buildup', title: 'Build-up with a hard final 10 min', kind: 'custom', build: 'buildUp', params: { stages: ['easy', 'easy', 'steady', 'mp', 'cv'] }, src: 'Ekiden-style build-up', why: 'The last stage goes above threshold. Short enough to survive, late enough to matter.' });
  add({ id: 'buildup_2stage', stim: 'buildup', title: 'Half easy, half steady', kind: 'custom', build: 'buildUp', params: { stages: ['easy', 'steady'] }, src: 'Simple build-up', why: 'The gentlest version: one gear change, held to the end. A good way to add aerobic load without adding a workout.' });

  /* ---------- back-to-back long runs ---------- */
  add({ id: 'b2b_second_easy', stim: 'b2b_long', title: 'Second long run — all easy', kind: 'cont', zone: 'easy', contWhole: true, terrain: 'any', src: 'Ultra practice (Koop; standard trail methodology)', why: 'Run entirely by effort. The legs are already tired, so the pace will be slower than yesterday and that is the point, not a problem.' });
  add({ id: 'b2b_second_fuelled', stim: 'b2b_long', title: 'Second long run — full race fuelling rehearsal', kind: 'cont', zone: 'easy', contWhole: true, terrain: 'any', src: 'Ultra practice', why: 'Carry and use exactly what you plan to use on race day, at the intervals you plan to use it. Gut tolerance is trainable and almost nobody trains it.' });
  add({ id: 'b2b_second_terrain', stim: 'b2b_long', title: 'Second long run — on race-specific terrain', kind: 'cont', zone: 'easy', contWhole: true, terrain: 'hill', src: 'Ultra practice', why: 'Match the surface and the gradient of the race. Tired legs on the right terrain is a far more specific stimulus than fresh legs on the wrong one.' });
  add({ id: 'b2b_second_steady_fin', stim: 'b2b_long', title: 'Second long run — steady final third', kind: 'prog', prog: [[0.68, 'easy'], [0.32, 'steady']], terrain: 'any', src: 'Ultra practice', why: 'A controlled lift at the end of the second day. Rehearses finding a gear late in a race when you are convinced you have none.' });

  /* ---------- vertical ---------- */
  add({ id: 'vert_blocks', stim: 'vert', title: '5 × 6 min climbing blocks', kind: 'reps', zone: 'steady', reps: 5, repMin: 3, repMax: 8, repDur: 6, repDurMin: 4, repDurMax: 12, rec: 'downhill_jog', recDur: 4, terrain: 'hill', src: 'Mountain / vertical training', why: 'Sustained climbing at a controlled effort. Go by breathing, not by pace — the gradient sets the speed.' });
  add({ id: 'vert_long_climb', stim: 'vert', title: 'One long sustained climb', kind: 'cont', zone: 'steady', contDur: 30, contMin: 15, contMax: 60, terrain: 'hill', src: 'Mountain running', why: 'A single unbroken ascent. The most specific thing you can do for a race with one big climb in it.' });
  add({ id: 'vert_hike_run', stim: 'vert', title: 'Climb with power-hiking intervals', kind: 'custom', build: 'hikeRun', terrain: 'hill', src: 'Ultra / mountain practice', why: 'Alternate running and fast power-hiking on the climb. In a long mountain race hiking is not a failure mode, it is a gear — and it needs practising.' });
  add({ id: 'vert_stairs', stim: 'vert', title: '8 × 3 min on stairs or a steep ramp', kind: 'reps', zone: 'subt_med', reps: 8, repMin: 5, repMax: 12, repDur: 3, repDurMin: 2, repDurMax: 5, rec: 'must_walk', recDur: 3, terrain: 'hill', src: 'Vertical kilometre practice', why: 'Very steep, very slow, very specific. Walk every descent — stairs are the fastest way to wreck a knee if you run down them.' });

  /* ---------- downhill ---------- */
  add({ id: 'downhill_reps', stim: 'downhill', title: '8 × 90 s controlled downhill', kind: 'reps', zone: 'mp', reps: 8, repMin: 5, repMax: 12, repDur: 1.5, rec: 'uphill_return', recDur: 3, terrain: 'hill', src: 'Eccentric tolerance training', why: 'Quick feet, short strides, let the hill carry you — do not brake. Build this up slowly: downhill soreness peaks two days later and lasts a week.' });
  add({ id: 'downhill_long', stim: 'downhill', title: 'Long descent, controlled', kind: 'cont', zone: 'mp', contDur: 12, contMin: 6, contMax: 25, terrain: 'hill', src: 'Downhill-specific training', why: 'One sustained descent at race effort. The single best predictor of how your quads will feel at 30 km of a mountain race.' });
  add({ id: 'downhill_mixed', stim: 'downhill', title: 'Up steady, down controlled × 5', kind: 'custom', build: 'upDown', terrain: 'hill', src: 'Trail practice', why: 'Both directions in one session, which is what a trail race actually serves you.' });

  /* ---------- special endurance (middle distance) ---------- */
  add({ id: 'se_2x300_300', stim: 'special_endurance', title: '2 sets of (300 m + 300 m) at 800 m pace', kind: 'sets', zone: 'rep', racePace: 800, sets: 2, setsMin: 2, setsMax: 4, reps: 2, repMin: 2, repMax: 3, repDist: 300, rec: 'walk_or_stand', recDur: 1, setRec: 'full_rest', setRecDur: 8, src: 'Middle-distance special endurance', why: 'Run these at your predicted 800 m race pace, which is well faster than repetition pace. The short break inside the set is the hard part; the long break between sets is what keeps the speed honest.' });
  add({ id: 'se_600s', stim: 'special_endurance', title: '4 × 600 m at 1500 m pace', kind: 'reps', zone: 'rep', racePace: 1500, reps: 4, repMin: 3, repMax: 6, repDist: 600, rec: 'full_rest', recDur: 6, src: 'Middle-distance speed endurance', why: 'Long enough to hurt, short enough to run fast. Take the full six minutes — cutting the rest turns this into a worse VO₂max session.' });
  add({ id: 'se_broken_800', stim: 'special_endurance', title: 'Broken 800: 500 m + 300 m, 60 s between', kind: 'custom', build: 'brokenRace', src: 'Broken race simulation', why: 'Covers the race distance faster than you could race it, split once. The clearest rehearsal there is of what the last 300 m feels like.' });
  add({ id: 'se_150_float', stim: 'special_endurance', title: '10 × 150 m fast with a 150 m float', kind: 'reps', zone: 'rep', reps: 10, repMin: 6, repMax: 14, repDist: 150, rec: 'must_float', recDist: 150, src: 'Float 150s', why: 'A floating recovery keeps you acidotic throughout, which is the specific demand of a 800 m. Brutal for ninety seconds, then over.' });

  /* ---------- Horwill five-pace: one session per race distance ---------- */
  add({ id: 'hw_400', stim: 'five_pace', title: '8 × 200 m near flat out', kind: 'reps', zone: 'strides', reps: 8, repMin: 5, repMax: 10, repDist: 200, rec: 'must_walk', recDur: 2.5, src: 'Horwill — 400 m pace', why: 'The fastest of the five. Quick and relaxed, with a full walk back; stop if the times start to slip.' });
  add({ id: 'hw_800', stim: 'five_pace', title: '4 × 400 m at 800 m pace', kind: 'reps', zone: 'rep', racePace: 800, reps: 4, repMin: 3, repMax: 6, repDist: 400, rec: 'walk_or_stand', recDur: 3, src: 'Horwill — 800 m pace', why: 'Two laps of racing, twice over, with three minutes between. Hard and short.' });
  add({ id: 'hw_1500', stim: 'five_pace', title: '5 × 600 m at 1500 m pace', kind: 'reps', zone: 'rep', racePace: 1500, reps: 5, repMin: 3, repMax: 6, repDist: 600, rec: 'jog_or_walk', recDur: 2, src: 'Horwill — 1500 m pace', why: 'Horwill lists six; five is the better start at a two-minute recovery.' });
  add({ id: 'hw_3k', stim: 'five_pace', title: '5 × 1 km at 3 km pace', kind: 'reps', zone: 'vo2', racePace: 3000, reps: 5, repMin: 3, repMax: 6, repDist: 1000, rec: 'jog_or_walk', recDur: 2, src: 'Horwill — 3000 m pace', why: 'Kilometres at 3 km race pace. Horwill lists six with a 75–120 second recovery; five with two minutes is hard enough for most.' });
  add({ id: 'hw_5k', stim: 'five_pace', title: '4 × 1 mile at 5 km pace', kind: 'reps', zone: 'ivl', racePace: 5000, reps: 4, repMin: 3, repMax: 5, repDist: 1609.344, rec: 'must_jog', recDur: 1.5, src: 'Horwill — 5000 m pace', why: 'Four miles at 5 km race pace with 90 seconds of jogging. The central session if you race 5 km.' });
  add({ id: 'hw_10k', stim: 'five_pace', title: '3 × 2 miles at 10 km pace', kind: 'reps', zone: 'cv', racePace: 10000, reps: 3, repMin: 2, repMax: 3, repDist: 3218.69, rec: 'must_jog', recDur: 1.5, src: 'Horwill — 10 km pace', why: 'Long reps at 10 km race pace with a short jog, for the endurance side of the five paces.' });
  add({ id: 'hw_hm', stim: 'five_pace', title: '30 min at half-marathon pace', kind: 'cont', zone: 'lt2', racePace: 21097.5, contDur: 30, contMin: 20, contMax: 45, src: 'Horwill — half-marathon pace', why: 'One continuous block at half-marathon race pace. The slowest pace here for a 5 km runner, and the one that makes the others repeatable.' });
  add({ id: 'hw_mp', stim: 'five_pace', title: '40 min at marathon pace', kind: 'cont', zone: 'mp', racePace: 42195, contDur: 40, contMin: 25, contMax: 60, src: 'Horwill — marathon pace', why: 'The slowest of the five paces for a 10 km runner.' });

  /* ---------- strong aerobic running ---------- */
  add({ id: 'steady_40', stim: 'aero_steady', title: '40 min strong aerobic run', kind: 'cont', zone: 'steady', contDur: 40, contMin: 20, contMax: 75, src: 'Lydiard three-quarter effort', why: 'Lydiard\'s strong run: controlled, continuous, and faster than easy. He wanted you to finish pleasantly tired and able to do it again tomorrow.' });
  add({ id: 'steady_hilly', stim: 'aero_steady', title: '40 min strong aerobic run over hills', kind: 'cont', zone: 'steady', contDur: 40, contMin: 20, contMax: 75, terrain: 'hill', src: 'Lydiard half effort, undulating course', why: 'The same effort on rolling ground. Hold the breathing steady and let the pace move with the slope.' });

  /* ---------- rest / race ---------- */
  add({ id: 'rest_full', stim: 'rest', title: 'Rest day', kind: 'rest', src: 'Universal', why: 'A full day off. On a 6-day week this is where the training actually lands.' });
  add({ id: 'rest_cross', stim: 'rest', title: 'Rest or easy cross-training', kind: 'rest', cross: true, src: 'Universal', why: 'If you must move: 30–40 min easy bike, swim or walk. Nothing that leaves a mark.' });
  add({ id: 'rest_mobility', stim: 'rest', title: 'Rest + mobility and strength', kind: 'rest', mobility: true, src: 'Universal', why: 'No running. Use the time for the strength work that is easiest to skip.' });

  const BY_ID = {};
  T.forEach((t) => { BY_ID[t.id] = t; });
  const BY_STIM = {};
  T.forEach((t) => { (BY_STIM[t.stim] = BY_STIM[t.stim] || []).push(t); });

  /* ================================================================== *
   * 5. Builder — turns a template + context into segments
   * ================================================================== */
  function paceOf(zones, key) {
    const z = zones[key];
    if (!z || !z.pace) return null;
    return (z.pace[0] + z.pace[1]) / 2;
  }

  function seg(ctx, phase, text, min, zoneKey, recMode, opts) {
    opts = opts || {};
    const Zs = ctx.zones;
    const z = Zs[zoneKey] || Zs.easy;
    let paceOverride = opts.paceOverride != null ? opts.paceOverride : null;
    let paceText;
    if (recMode && recMode.paceMult && paceOverride == null) {
      const ez = Zs.easy && Zs.easy.pace ? Zs.easy.pace : [300, 340];
      paceOverride = (ez[0] + ez[1]) / 2 * recMode.paceMult;
    }
    if (recMode && recMode.zone) {
      const rz = Zs[recMode.zone];
      paceText = rz ? U.fmtPaceRange(rz.pace, ctx.unit, true) : '–';
    } else if (paceOverride != null) {
      paceText = (recMode && recMode.code === 'walk_or_stand') ? 'Walk or stand'
        : (recMode && recMode.code === 'full_rest') ? 'Standing / walking recovery'
          : (recMode && recMode.code === 'must_walk') ? 'Brisk walk (~' + U.fmtPace(paceOverride, ctx.unit, true) + ')'
            : (recMode && recMode.code === 'any') ? 'Jog ~' + U.fmtPace(paceOverride, ctx.unit, true) + ', or walk/stand'
              : '~' + U.fmtPace(paceOverride, ctx.unit, true);
    } else {
      paceText = U.fmtPaceRange(z.pace, ctx.unit, true);
    }
    if (opts.band) {
      paceOverride = midOf(opts.band);
      paceText = U.fmtPaceRange(opts.band, ctx.unit, true);
    }
    const noHr = zoneKey === 'strides' || zoneKey === 'rep';
    let hrZoneKey = zoneKey;
    if (phase === 'REC' && recMode && recMode.paceMult) hrZoneKey = 'recovery';
    const hrZ = Zs[hrZoneKey] || z;
    return {
      phase, text, min: Math.max(0, Math.round(min * 100) / 100),
      zone: zoneKey, zoneLabel: z.label, color: z.color,
      pace: paceText,
      paceSec: paceOverride != null ? paceOverride : paceOf(Zs, zoneKey),
      hr: noHr ? (zoneKey === 'strides' ? 'Alactic — ignore heart rate' : 'Heart rate lags; go by pace and feel')
        : (recMode && (recMode.code === 'walk_or_stand' || recMode.code === 'full_rest')) ? 'Let it fall'
          : U.fmtHrRange(hrZ.hr, true),
      hrCap: noHr || !hrZ.hr ? null : (hrZ.hr.cap || hrZ.hr.max),
      rec: recMode || null,
      quality: !!opts.quality,
      band: opts.band || null,
      note: opts.note || null,
      distM: opts.distM || null
    };
  }

  /* The pace of a template's work reps when it is not simply its zone: either
   * the predicted pace of a race distance, or the zone shifted by a stated
   * number of seconds per kilometre. Returns [fast, slow] or null. */
  function workBand(ctx, t) {
    if (t.racePace && ctx.zones.racePace) return ctx.zones.racePace(t.racePace);
    const z = ctx.zones[t.zone];
    if (t.paceAdj && z && z.pace) return [z.pace[0] + t.paceAdj, z.pace[1] + t.paceAdj];
    return null;
  }
  const midOf = (b) => (b[0] + b[1]) / 2;

  function minutesFor(ctx, zoneKey, metres) {
    const p = paceOf(ctx.zones, zoneKey) || 300;
    return metres / 1000 * p / 60;
  }

  /* --- the resolved, editable parameter set for a template --- */
  function defaultParams(t) {
    const p = {};
    if (t.reps != null) p.reps = t.reps;
    if (t.repDur != null) p.repDur = t.repDur;
    if (t.repDist != null) p.repDist = t.repDist;
    if (t.sets != null) p.sets = t.sets;
    if (t.strides != null) p.strides = t.strides;
    if (t.contDur != null) p.contDur = t.contDur;
    if (t.params) Object.keys(t.params).forEach((k) => { if (/^(reps|sets|onSec|offSec|overMin|underMin|overDist|underDist)$/.test(k)) p[k] = t.params[k]; });
    if (t.embed) {
      if (t.embed.reps != null) p.reps = t.embed.reps;
      if (t.embed.repDur != null) p.repDur = t.embed.repDur;
      if (t.embed.repDist != null) p.repDist = t.embed.repDist;
      if (t.embed.contDur != null) p.contDur = t.embed.contDur;
    }
    return p;
  }

  function paramBounds(t) {
    const b = {};
    const src = t.embed || t;
    const g = (lo, hi, step, label, unit) => ({ min: lo, max: hi, step: step, label: label, unit: unit });
    if (src.reps != null) b.reps = g(src.repMin != null ? src.repMin : Math.max(1, src.reps - 3), src.repMax != null ? src.repMax : src.reps + 4, 1, 'Repetitions', '×');
    if (src.repDur != null) b.repDur = g(src.repDurMin != null ? src.repDurMin : src.repDur, src.repDurMax != null ? src.repDurMax : src.repDur, src.repDurStep || 1, 'Rep duration', 'min');
    if (src.repDist != null) b.repDist = g(Math.max(100, Math.round(src.repDist * 0.5)), Math.round(src.repDist * 2), src.repDist >= 1000 ? 200 : 100, 'Rep distance', 'm');
    if (src.contDur != null) b.contDur = g(src.contMin != null ? src.contMin : src.contDur - 10, src.contMax != null ? src.contMax : src.contDur + 15, 5, 'Block duration', 'min');
    if (src.sets != null) b.sets = g(src.setsMin != null ? src.setsMin : src.sets, src.setsMax != null ? src.setsMax : src.sets + 1, 1, 'Sets', '×');
    if (src.strides != null) b.strides = g(src.stridesMin != null ? src.stridesMin : 4, src.stridesMax != null ? src.stridesMax : 12, 1, 'Strides', '×');
    if (t.params) {
      const q = t.params;
      if (q.reps != null) b.reps = g(q.repMin != null ? q.repMin : q.reps, q.repMax != null ? q.repMax : q.reps + 4, 1, q.onSec ? 'Reps per set' : 'Repetitions', '×');
      if (q.sets != null) b.sets = g(q.setsMin != null ? q.setsMin : q.sets, q.setsMax != null ? q.setsMax : q.sets + 1, 1, 'Sets', '×');
      if (q.onSec != null) b.onSec = g(15, 60, 5, 'Work interval', 's');
      if (q.offSec != null) b.offSec = g(10, 60, 5, 'Recovery interval', 's');
      if (q.overMin != null) b.overMin = g(1, 6, 0.5, 'Over segment', 'min');
      if (q.underMin != null) b.underMin = g(1, 6, 0.5, 'Under segment', 'min');
    }
    return b;
  }

  /* --- main build ---
   * build() runs the template once with its published defaults, then, if the
   * user has not pinned the rep count itself, nudges the reps so the session
   * both fits the time slot and lands inside the dose band for this runner's
   * actual paces. Elite rep counts do not transfer unchanged to slower paces:
   * 25 × 400 m is 25 min for Ingebrigtsen and 40 min for most people.
   */
  function build(templateId, ctx, overrides) {
    /* Interval reps stop doing their job past about five minutes, so a
     * distance written for a faster runner is shortened to stay inside that. */
    const tpl = BY_ID[templateId];
    if (tpl && tpl.zone === 'ivl' && tpl.repDist >= 1000 && !(overrides && overrides.repDist != null)) {
      let d = tpl.repDist;
      while (d > 600 && minutesFor(ctx, 'ivl', d) > 5.1) d -= 200;
      if (d !== tpl.repDist) overrides = Object.assign({}, overrides || {}, { repDist: d });
    }
    let out = buildOnce(templateId, ctx, overrides);
    if (!out) return null;
    const pinned = overrides && overrides.reps != null;
    if (!pinned && out.bounds && out.bounds.reps && out.params.reps > 0) {
      const want = autoReps(out, ctx);
      if (want && want !== out.params.reps) {
        const again = buildOnce(templateId, ctx, Object.assign({}, overrides || {}, { reps: want }));
        if (again) { again.autoReps = { from: out.params.reps, to: want }; out = again; }
      }
    }
    if (out.totalMin > (ctx.slotMin || 60) * 1.1) out.overrun = out.totalMin - (ctx.slotMin || 60);
    out.title = titleFor(BY_ID[templateId], out.params);
    return out;
  }

  /* Rep counts are fitted to the runner and the slot, and can be edited, so a
   * title that states the template's own count can end up describing a
   * different workout. Rewrite whichever numbers have changed. */
  function titleFor(t, p) {
    const d = defaultParams(t);
    const num = (x) => String(Math.round(x * 100) / 100);
    let title = t.title;
    const swap = (key, after) => {
      if (d[key] == null || p[key] == null || Math.abs(d[key] - p[key]) < 1e-9) return;
      const re = new RegExp('(^|[^\\d.])' + num(d[key]).replace('.', '\\.') + '(?=' + after + ')');
      title = title.replace(re, (m, pre) => pre + num(p[key]));
    };
    swap('sets', ' sets? of ');
    swap('reps', ' × ');
    swap('repDur', ' min\\b');
    if (d.repDist != null && p.repDist != null && d.repDist !== p.repDist) {
      const say = (m) => (m >= 1000 && m % 1000 === 0 ? m / 1000 + ' km' : m + ' m');
      title = title.replace(say(d.repDist), say(p.repDist));
      if (d.repDist >= 1000) title = title.replace(d.repDist + ' m', p.repDist + ' m');
    }
    swap('onSec', ' s on\\b');
    swap('offSec', ' s off\\b');
    return title;
  }

  function autoReps(out, ctx) {
    const b = out.bounds.reps;
    const n = out.params.reps;
    const slot = ctx.slotMin || 60;
    const lo = b.min != null ? b.min : 1;
    const hi = b.max != null ? b.max : n + 6;
    const body = out.segments.filter((s) => s.phase === 'WORK' || s.phase === 'REC').reduce((a, s) => a + s.min, 0);
    const perRep = body / n;
    let target = n;
    if (out.dose && (out.dose.verdict === 'low' || out.dose.verdict === 'high' || out.dose.verdict === 'light')) {
      const perQ = out.dose.value / n;
      if (perQ > 0) target = Math.round(out.dose.band[1] / perQ);
    }
    /* Inside a long run the reps only get what is left after the easy opening. */
    const tpl = BY_ID[out.id];
    const room = tpl && tpl.embed ? slot * (1 - (tpl.warm || 0.5)) - 6 : slot - 15;
    const fit = perRep > 0 ? Math.floor(room / perRep) : hi;
    return U.clamp(Math.min(target, fit), lo, hi);
  }

  function buildOnce(templateId, ctx, overrides) {
    const t = BY_ID[templateId];
    if (!t) return null;
    const p = Object.assign(defaultParams(t), overrides || {});
    const slot = Math.max(10, ctx.slotMin || 60);
    const R = (code) => RECOVERY_MODES[code] || RECOVERY_MODES.jog_or_walk;

    const out = { id: t.id, stim: t.stim, title: t.title, src: t.src, why: t.why, terrain: t.terrain || 'any', segments: [], params: p, bounds: paramBounds(t) };
    const S = out.segments;
    let quality = 0;   // quality minutes
    let qualityM = 0;  // quality metres (for rep/eim stimuli)

    if (t.kind === 'rest') {
      out.rest = true;
      out.segments = [];
      out.extras = [];
      if (t.cross) out.extras = ['30–40 min easy cycling, swimming or walking if you want to move. Zero running.'];
      if (t.mobility) out.extras = ['15 min mobility; the heavy strength session if it is due.'];
      out.totalMin = 0;
      out.quality = 0;
      return finish(out, ctx);
    }

    const band = workBand(ctx, t);
    const repMinutes = (metres) => (band ? metres / 1000 * midOf(band) / 60 : minutesFor(ctx, t.zone, metres));

    const warmZone = 'easy';
    const addWarm = (m, label) => { m = Math.round(m); if (m > 0.5) S.push(seg(ctx, 'WU', label || 'Warm-up, easy and relaxed', m, warmZone, null, {})); };
    const addCool = (m) => { m = Math.round(m); if (m > 0.5) S.push(seg(ctx, 'CD', 'Cool-down, easy', m, warmZone, null, {})); };

    /* ---- continuous whole-session runs ---- */
    if (t.kind === 'cont' && t.contWhole) {
      S.push(seg(ctx, 'RUN', t.title, slot, t.zone, null, { note: t.mafCap ? 'Hold the aerobic ceiling even if it means walking the hills.' : null }));
      out.totalMin = slot;
      out.quality = 0;
      return finish(out, ctx);
    }

    /* ---- continuous quality block ---- */
    if (t.kind === 'cont') {
      const blk = U.clamp(p.contDur, 5, slot - 18);
      const rest = slot - blk;
      addWarm(rest * 0.58);
      S.push(seg(ctx, 'WORK', blk + ' min continuous', blk, t.zone, null, { quality: true, band: band }));
      addCool(rest * 0.42);
      quality = blk;
    }

    /* ---- progressive run over the whole slot ---- */
    else if (t.kind === 'prog') {
      t.prog.forEach((part, i) => {
        const m = slot * part[0];
        const lbl = ['Opening block', 'Second block', 'Third block', 'Final block'][i] || 'Block ' + (i + 1);
        S.push(seg(ctx, i === 0 ? 'WU' : 'WORK', lbl + ' — ' + (ctx.zones[part[1]] ? ctx.zones[part[1]].label : part[1]), m, part[1], null, { quality: part[1] !== 'easy' }));
        if (part[1] === 'mp' || part[1] === 'steady') quality += m;
      });
    }

    /* ---- rep sessions ---- */
    else if (t.kind === 'reps' || t.kind === 'sets' || t.kind === 'ladder') {
      const recMode = R(t.rec);
      const list = [];
      if (t.kind === 'ladder') {
        t.ladder.forEach((m) => list.push({ min: m }));
      } else {
        const n = Math.round(p.reps);
        for (let i = 0; i < n; i++) {
          if (p.repDist != null) list.push({ dist: p.repDist });
          else list.push({ min: p.repDur });
        }
      }
      const sets = t.kind === 'sets' ? Math.round(p.sets) : 1;
      let workMin = 0;
      list.forEach((r) => { workMin += r.min != null ? r.min : repMinutes(r.dist); });
      let recMin = 0;
      if (t.recDist) recMin = list.length * minutesFor(ctx, 'easy', t.recDist) * (recMode.paceMult || 1.2);
      else recMin = Math.max(0, list.length - 1) * (t.recDur || 1) + (t.recDur || 1) * 0.0;
      if (t.recDist) recMin = list.length * (t.recDist / 1000) * ((paceOf(ctx.zones, recMode.zone || 'easy') || 330) * (recMode.paceMult || 1)) / 60;
      const setBlockMin = workMin + recMin;
      const setRecMode = R(t.setRec || 'jog_or_walk');
      const totalSetRec = (sets - 1) * (t.setRecDur || 3);
      const used = sets * setBlockMin + totalSetRec;
      const spare = slot - used;
      addWarm(Math.max(8, spare * 0.6));

      for (let s = 0; s < sets; s++) {
        if (sets > 1) S.push(seg(ctx, 'LBL', 'Set ' + (s + 1) + ' of ' + sets, 0, t.zone, null, {}));
        list.forEach((r, i) => {
          const m = r.min != null ? r.min : repMinutes(r.dist);
          const label = r.dist != null
            ? 'Rep ' + (i + 1) + ' — ' + U.fmtRepDistance(r.dist, ctx.unit)
            : 'Rep ' + (i + 1) + ' — ' + fmtMin(r.min);
          S.push(seg(ctx, 'WORK', label, m, t.zone, null, { quality: true, distM: r.dist || null, band: band }));
          quality += m;
          if (r.dist) qualityM += r.dist;
          const isLast = i === list.length - 1;
          if (!isLast) {
            if (t.recDist) S.push(seg(ctx, 'REC', 'Recovery — ' + U.fmtRepDistance(t.recDist, ctx.unit), minutesFor(ctx, recMode.zone || 'easy', t.recDist) * (recMode.zone ? 1 : (recMode.paceMult || 1.2)), recMode.zone || 'easy', recMode, {}));
            else S.push(seg(ctx, 'REC', 'Recovery — ' + fmtMin(t.recDur || 1), t.recDur || 1, recMode.zone || 'easy', recMode, {}));
          }
        });
        if (s < sets - 1) S.push(seg(ctx, 'REC', 'Between sets — ' + fmtMin(t.setRecDur || 3), t.setRecDur || 3, 'easy', setRecMode, {}));
      }
      addCool(Math.max(5, spare * 0.4));
    }

    /* ---- strides appended to an easy run ---- */
    else if (t.kind === 'strides') {
      const n = Math.round(p.strides);
      const recMode = R(t.rec);
      const strideMin = t.strideSec / 60;
      const block = n * (strideMin + (t.recDur || 1));
      const easyMin = Math.max(15, slot - block);
      S.push(seg(ctx, 'RUN', 'Easy aerobic running', easyMin, 'easy', null, {}));
      for (let i = 0; i < n; i++) {
        S.push(seg(ctx, 'WORK', 'Stride ' + (i + 1) + ' — ' + t.strideSec + ' s', strideMin, 'strides', null, { quality: true }));
        S.push(seg(ctx, 'REC', 'Recovery — ' + fmtMin(t.recDur || 1), t.recDur || 1, 'easy', recMode, {}));
      }
      out.strideCount = n;
    }

    /* ---- quality embedded inside a long run ---- */
    else if (t.kind === 'embed') {
      const e = t.embed;
      const recMode = R(e.rec || 'must_jog');
      const pre = slot * (t.warm || 0.5);
      S.push(seg(ctx, 'WU', 'Easy running before the quality', pre, 'easy', null, {}));
      if (e.kind === 'cont') {
        const blk = U.clamp(p.contDur, 10, slot - pre - 8);
        S.push(seg(ctx, 'WORK', blk + ' min continuous', blk, e.zone, null, { quality: true }));
        quality += blk;
        S.push(seg(ctx, 'CD', 'Easy to finish', Math.max(5, slot - pre - blk), 'easy', null, {}));
      } else {
        const n = Math.round(p.reps);
        let used = pre;
        for (let i = 0; i < n; i++) {
          const m = p.repDist != null ? minutesFor(ctx, e.zone, p.repDist) : p.repDur;
          S.push(seg(ctx, 'WORK', 'Block ' + (i + 1) + ' — ' + (p.repDist != null ? U.fmtRepDistance(p.repDist, ctx.unit) : fmtMin(p.repDur)), m, e.zone, null, { quality: true, distM: p.repDist || null }));
          quality += m; used += m;
          if (p.repDist != null) qualityM += p.repDist;
          if (i < n - 1) {
            const rm = e.recDist != null ? minutesFor(ctx, recMode.zone || 'easy', e.recDist) * (recMode.zone ? 1 : (recMode.paceMult || 1.2)) : (e.recDur || 2);
            S.push(seg(ctx, 'REC', 'Float / recovery — ' + (e.recDist != null ? U.fmtRepDistance(e.recDist, ctx.unit) : fmtMin(e.recDur || 2)), rm, recMode.zone || 'easy', recMode, {}));
            used += rm;
          }
        }
        S.push(seg(ctx, 'CD', 'Easy to finish the long run', Math.max(6, slot - used), 'easy', null, {}));
      }
    }

    /* ---- custom builders ---- */
    else if (t.kind === 'custom') {
      const res = CUSTOM[t.build](ctx, t, p, { seg, R, minutesFor, fmtMin, slot });
      res.segments.forEach((s) => S.push(s));
      quality = res.quality || 0;
      qualityM = res.qualityM || 0;
      if (res.params) out.params = Object.assign(out.params, res.params);
      if (res.bounds) out.bounds = Object.assign(out.bounds, res.bounds);
    }

    out.quality = Math.round(quality * 10) / 10;
    out.qualityM = Math.round(qualityM);
    out.totalMin = Math.round(S.reduce((a, s) => a + s.min, 0));
    return finish(out, ctx);
  }

  function fmtMin(m) {
    if (m == null) return '–';
    if (m < 1) return Math.round(m * 60) + ' s';
    if (Math.abs(m - Math.round(m)) < 0.02) return Math.round(m) + ' min';
    const s = Math.round((m - Math.floor(m)) * 60);
    return Math.floor(m) + ':' + String(s).padStart(2, '0');
  }

  /* estimate distance, intensity split, dose verdict */
  function finish(out, ctx) {
    let km = 0;
    const dist = { easy: 0, mod: 0, hard: 0 };
    out.segments.forEach((s) => {
      if (!s.min || !s.paceSec) return;
      km += s.min * 60 / s.paceSec;
      const bucket = BUCKET[s.zone] || 'easy';
      dist[bucket] += s.min;
    });
    out.estKm = Math.round(km * 10) / 10;
    out.split = dist;
    out.dose = evaluateDose(out, ctx);
    out.recoveryModes = U.uniq(out.segments.filter((s) => s.rec).map((s) => s.rec.code)).map((c) => RECOVERY_MODES[c]);
    return out;
  }

  /* Buckets for training-intensity distribution. Strides sit with the easy
   * running by convention: they are alactic, last seconds, and counting them
   * as high intensity would make every easy run look like a hard day. */
  const BUCKET = {
    recovery: 'easy', easy: 'easy', strides: 'easy',
    steady: 'mod', mp: 'mod', subt_long: 'mod', subt_med: 'mod', subt_short: 'mod',
    /* Threshold itself is the top of the middle zone, not above it. */
    lt2: 'mod', cv: 'hard', ivl: 'hard', vo2: 'hard', rep: 'hard'
  };

  /* ================================================================== *
   * 6. Dose sufficiency
   * ================================================================== */
  function evaluateDose(out, ctx) {
    const st = STIMULI[out.stim];
    if (!st || !st.band) return null;
    const band = st.band;
    let value, unit;
    if (st.unit === 'strides') { value = out.strideCount || 0; unit = 'strides'; }
    else if (st.unit === 'sprints') { value = out.segments.filter((x) => x.phase === 'WORK').length; unit = 'sprints'; }
    else if (st.unit === 'min total') { value = out.totalMin; unit = 'min total'; }
    else if (/^m /.test(st.unit) || st.unit === 'm fast') { value = out.qualityM || Math.round((out.quality || 0) * 60 / ((paceOf(ctx.zones, 'cv') || 240) / 1000)); unit = 'm fast'; }
    else { value = out.quality; unit = st.unit; }

    // A short slot cannot carry a full dose. Only the per-session quality
    // bands scale; totals, strides and race-pace volumes are absolute.
    const scalable = st.unit === 'min quality' || st.unit === 'min work' ||
      st.unit === 'min progressing' || st.unit === 'min climbing' || st.unit === 'min descending';
    const scale = scalable ? U.clamp((ctx.slotMin || 60) / 62, 0.65, 1.3) : 1;
    const lo = band[0] * scale, opt = band[1] * scale, hi = band[2] * scale;

    let verdict, advice;
    if (value < lo * 0.92) {
      verdict = 'low';
      advice = 'Below the minimum effective dose for this stimulus. ' + suggestChange(out, value, opt, unit);
    } else if (value < lo) {
      verdict = 'light';
      advice = 'Just under the usual range — fine as a deliberately easier week. ' + suggestChange(out, value, opt, unit);
    } else if (value <= hi) {
      verdict = Math.abs(value - opt) <= Math.max(2, opt * 0.12) ? 'optimal' : 'ok';
      advice = verdict === 'optimal'
        ? 'Right in the sweet spot for this stimulus.'
        : 'Inside the effective range. ' + (value < opt ? 'You have room to add a little.' : 'Towards the top of the range — only go further if recovery is good.');
    } else {
      verdict = 'high';
      advice = 'Above the usual upper limit. More is not better here — it mostly buys fatigue. ' + suggestChange(out, value, hi, unit);
    }
    return {
      value: Math.round(value), unit, band: [Math.round(lo), Math.round(opt), Math.round(hi)],
      verdict, advice, why: st.why, scaled: scale !== 1
    };
  }

  function suggestChange(out, value, target, unit) {
    const p = out.params || {};
    const b = out.bounds || {};
    if (b.reps && p.reps) {
      const per = value / p.reps;
      if (per > 0) {
        const want = U.clamp(Math.round(target / per), b.reps.min, b.reps.max);
        if (want !== p.reps) return 'Try ' + want + ' reps instead of ' + p.reps + ' (or edit the rep length).';
      }
    }
    if (b.contDur && p.contDur) {
      const want = U.clamp(Math.round(target), b.contDur.min, b.contDur.max);
      if (want !== p.contDur) return 'Try a ' + want + ' min block instead of ' + p.contDur + ' min.';
    }
    if (b.strides && p.strides) {
      const want = U.clamp(Math.round(target), b.strides.min, b.strides.max);
      if (want !== p.strides) return 'Try ' + want + ' strides instead of ' + p.strides + '.';
    }
    return 'Adjust the reps or the rep length with the editor.';
  }

  /* ================================================================== *
   * 7. Custom builders
   * ================================================================== */
  const CUSTOM = {
    igloiClassic(ctx, t, p, H) {
      const S = [];
      const rec = H.R('must_jog');
      const setRec = H.R('jog_or_walk');
      const groups = [
        { n: 8, d: 200, z: 'subt_short', label: 'fresh' },
        { n: 4, d: 400, z: 'cv', label: 'fresh, good, good, hard' },
        { n: 10, d: 150, z: 'subt_med', label: 'fresh — clearing set' },
        { n: 4, d: 400, z: 'cv', label: 'fresh, good, good, hard' }
      ];
      const cost = () => groups.reduce((a, g) => a + g.n * (H.minutesFor(ctx, g.z, g.d) + 0.8), 0) + (groups.length - 1) * 2.5;
      /* Trim the sets, longest first, until the whole thing fits the slot. */
      let guard = 0;
      while (cost() > H.slot - 20 && guard++ < 40) {
        const big = groups.slice().sort((a, b) => (b.n * H.minutesFor(ctx, b.z, b.d)) - (a.n * H.minutesFor(ctx, a.z, a.d)))[0];
        if (big.n <= 3) break;
        big.n -= 1;
      }
      let q = 0, qm = 0;
      const work = cost();
      S.push(H.seg(ctx, 'WU', 'Easy warm-up with drills', Math.max(12, (H.slot - work) * 0.6), 'easy', null, {}));
      groups.forEach((g, gi) => {
        S.push(H.seg(ctx, 'LBL', 'Set ' + (gi + 1) + ': ' + g.n + ' × ' + U.fmtRepDistance(g.d, ctx.unit) + ' — ' + g.label, 0, g.z, null, {}));
        const m = H.minutesFor(ctx, g.z, g.d);
        S.push(H.seg(ctx, 'WORK', g.n + ' × ' + U.fmtRepDistance(g.d, ctx.unit) + ' (' + g.label + ')', g.n * m, g.z, null, { quality: true, distM: g.d * g.n, note: gi === 2 ? 'Deliberately easier — this set exists to clear the previous one, not to add to it.' : 'Effort words, not paces: "fresh" is comfortable, "good" is controlled, "hard" is the only one that stings.' }));
        S.push(H.seg(ctx, 'REC', 'Jog recoveries inside the set (' + g.n + ' × ~45 s)', g.n * 0.8, 'easy', rec, {}));
        q += g.n * m; qm += g.n * g.d;
        if (gi < groups.length - 1) S.push(H.seg(ctx, 'REC', 'Between sets — 2.5 min', 2.5, 'easy', setRec, {}));
      });
      S.push(H.seg(ctx, 'CD', 'Easy cool-down', Math.max(6, (H.slot - work) * 0.4), 'easy', null, {}));
      return { segments: S, quality: q, qualityM: qm };
    },
    hrControlled(ctx, t, p, H) {
      const q = t.params;
      const S = [];
      const reps = Math.round(p.reps != null ? p.reps : q.reps);
      const zone = ctx.zones[q.zone] || ctx.zones.vo2;
      const ceil = zone.hr ? (zone.hr.cap || zone.hr.max) : null;
      /* Gerschler's floor was about 120 bpm, which sits in the recovery band
       * for most runners rather than the easy one. */
      const floorZ = ctx.zones.recovery;
      const floor = floorZ.hr ? Math.round((floorZ.hr.min + floorZ.hr.max) / 2) : null;
      const repMin = q.durMin != null ? q.durMin : H.minutesFor(ctx, q.zone, q.dist);
      const recMin = 1.3;
      const work = reps * (repMin + recMin);
      const rec = H.R('must_jog');
      S.push(H.seg(ctx, 'WU', 'Easy warm-up — note what your heart rate settles at', Math.max(13, (H.slot - work) * 0.6), 'easy', null, {}));
      S.push(H.seg(ctx, 'LBL', 'Rule: run each rep until heart rate reaches ' + (ceil ? '≈ ' + ceil + ' bpm' : 'the VO₂max ceiling') +
        '; jog until it falls to ' + (floor ? '≈ ' + floor + ' bpm' : 'the recovery band') +
        '. When that recovery takes longer than 90 seconds, stop — the session is finished.', 0, q.zone, null, {}));
      for (let i = 0; i < reps; i++) {
        S.push(H.seg(ctx, 'WORK', 'Rep ' + (i + 1) + (q.dist ? ' — ' + U.fmtRepDistance(q.dist, ctx.unit) : ' — ' + fmtMin(repMin)), repMin, q.zone, null, { quality: true, distM: q.dist || null }));
        S.push(H.seg(ctx, 'REC', 'Jog until heart rate reaches the floor (expect ~60–90 s)', recMin, 'easy', rec, {}));
      }
      S.push(H.seg(ctx, 'CD', 'Easy cool-down', Math.max(6, (H.slot - work) * 0.4), 'easy', null, {}));
      return {
        segments: S, quality: reps * repMin, qualityM: (q.dist || 0) * reps,
        params: { reps: reps },
        bounds: { reps: { min: q.repMin, max: q.repMax, step: 1, label: 'Maximum repetitions', unit: '×' } }
      };
    },
    buildUp(ctx, t, p, H) {
      const stages = t.params.stages;
      const S = [];
      const total = Math.max(20, H.slot - 14);
      const per = total / stages.length;
      S.push(H.seg(ctx, 'WU', 'Start very easy — slower than feels necessary', Math.min(8, H.slot * 0.12), 'easy', null, {}));
      let q = 0;
      stages.forEach((z, i) => {
        const zl = ctx.zones[z] ? ctx.zones[z].label : z;
        S.push(H.seg(ctx, i === 0 ? 'RUN' : 'WORK', 'Stage ' + (i + 1) + ' of ' + stages.length + ' — ' + zl, per, z, null, {
          quality: z !== 'easy',
          note: i === stages.length - 1 ? 'Final stage. No stopping between stages at any point in this run.' : null
        }));
        if (z !== 'easy') q += per;
      });
      S.push(H.seg(ctx, 'CD', 'Easy cool-down', Math.max(6, H.slot - total - 8), 'easy', null, {}));
      return { segments: S, quality: q };
    },
    hikeRun(ctx, t, p, H) {
      const S = [];
      const reps = 6;
      const work = reps * 5;
      S.push(H.seg(ctx, 'WU', 'Easy approach to the climb', Math.max(10, (H.slot - work) * 0.55), 'easy', null, {}));
      for (let i = 0; i < reps; i++) {
        S.push(H.seg(ctx, 'WORK', 'Climb block ' + (i + 1) + ': 3 min running', 3, 'steady', null, { quality: true }));
        S.push(H.seg(ctx, 'WORK', 'Then 2 min fast power-hiking, hands on thighs', 2, 'easy', null, { quality: true, note: 'Drive from the hip, keep the cadence high. This should raise your heart rate, not lower it.' }));
      }
      S.push(H.seg(ctx, 'CD', 'Controlled descent and easy finish', Math.max(8, (H.slot - work) * 0.45), 'easy', H.R('downhill_jog'), {}));
      return { segments: S, quality: reps * 5 };
    },
    upDown(ctx, t, p, H) {
      const S = [];
      const reps = 5;
      const work = reps * 5.5;
      S.push(H.seg(ctx, 'WU', 'Easy warm-up', Math.max(10, (H.slot - work) * 0.55), 'easy', null, {}));
      for (let i = 0; i < reps; i++) {
        S.push(H.seg(ctx, 'WORK', 'Climb ' + (i + 1) + ' — 3 min steady up', 3, 'steady', null, { quality: true }));
        S.push(H.seg(ctx, 'WORK', 'Descend ' + (i + 1) + ' — 2.5 min controlled down', 2.5, 'mp', null, { quality: true, note: 'Quick feet, short strides, no braking. Stop the session early if the quads start to feel shredded.' }));
      }
      S.push(H.seg(ctx, 'CD', 'Easy cool-down on the flat', Math.max(8, (H.slot - work) * 0.45), 'easy', null, {}));
      /* The dose for this stimulus is descending minutes only — the climbs are
       * a different stimulus and are not what this session is dosing. */
      return { segments: S, quality: reps * 2.5 };
    },
    brokenRace(ctx, t, p, H) {
      const S = [];
      const rec = H.R('walk_or_stand');
      const goal = ctx.zones.racePace ? ctx.zones.racePace(800) : null;
      const quick = goal ? [goal[0] * 0.98, goal[1] * 0.98] : null;
      const m500 = goal ? 0.5 * midOf(goal) / 60 : H.minutesFor(ctx, 'rep', 500);
      const m300 = goal ? 0.3 * midOf(quick) / 60 : H.minutesFor(ctx, 'rep', 300);
      const sets = 2;
      const work = sets * (m500 + m300 + 1) + (sets - 1) * 10;
      S.push(H.seg(ctx, 'WU', 'Thorough warm-up with drills and build-ups', Math.max(18, (H.slot - work) * 0.65), 'easy', null, {}));
      for (let i = 0; i < sets; i++) {
        S.push(H.seg(ctx, 'LBL', 'Broken 800 — set ' + (i + 1) + ' of ' + sets, 0, 'rep', null, { band: goal }));
        S.push(H.seg(ctx, 'WORK', '500 m at goal 800 m pace', m500, 'rep', null, { quality: true, distM: 500, band: goal }));
        S.push(H.seg(ctx, 'REC', '60 s standing or walking', 1, 'easy', rec, {}));
        S.push(H.seg(ctx, 'WORK', '300 m faster than goal pace', m300, 'rep', null, { quality: true, distM: 300, band: quick, note: 'This is the rep that matters. It should feel like the home straight.' }));
        if (i < sets - 1) S.push(H.seg(ctx, 'REC', 'Full recovery — 10 min', 10, 'easy', H.R('full_rest'), {}));
      }
      S.push(H.seg(ctx, 'CD', 'Easy cool-down', Math.max(8, (H.slot - work) * 0.35), 'easy', null, {}));
      return { segments: S, quality: sets * (m500 + m300), qualityM: sets * 800 };
    },
    mpSandwich(ctx, t, p, H) {
      const S = [];
      const slot = H.slot;
      const blk = Math.max(10, Math.round(slot * 0.18));
      S.push(H.seg(ctx, 'WU', 'Easy warm-up', Math.round(slot * 0.16), 'easy', null, {}));
      S.push(H.seg(ctx, 'WORK', 'First MP block — ' + blk + ' min', blk, 'mp', null, { quality: true }));
      S.push(H.seg(ctx, 'RUN', 'Easy middle section', Math.round(slot * 0.3), 'easy', null, {}));
      S.push(H.seg(ctx, 'WORK', 'Second MP block — ' + blk + ' min', blk, 'mp', null, { quality: true, note: 'This is the block that matters. Match the first one.' }));
      const used = S.reduce((a, s) => a + s.min, 0);
      S.push(H.seg(ctx, 'CD', 'Easy to finish', Math.max(6, slot - used), 'easy', null, {}));
      return { segments: S, quality: blk * 2 };
    },
    subtThenLong(ctx, t, p, H) {
      const S = [];
      const slot = H.slot;
      const rec = H.R('must_jog');
      S.push(H.seg(ctx, 'WU', 'Easy warm-up', 15, 'easy', null, {}));
      let q = 0;
      for (let i = 0; i < 4; i++) {
        S.push(H.seg(ctx, 'WORK', 'Block ' + (i + 1) + ' — 7 min sub-T', 7, 'subt_med', null, { quality: true }));
        q += 7;
        if (i < 3) S.push(H.seg(ctx, 'REC', 'Recovery — 2 min', 2, 'easy', rec, {}));
      }
      const used = S.reduce((a, s) => a + s.min, 0);
      S.push(H.seg(ctx, 'RUN', 'Then run the rest of the long run easy', Math.max(20, slot - used), 'easy', null, { note: 'The quality is already banked; this part is pure durability.' }));
      return { segments: S, quality: q };
    },
    progTempo(ctx, t, p, H) {
      const S = [];
      const slot = H.slot;
      const total = Math.min(35, slot - 22);
      const third = total / 3;
      S.push(H.seg(ctx, 'WU', 'Easy warm-up', Math.round((slot - total) * 0.6), 'easy', null, {}));
      S.push(H.seg(ctx, 'WORK', 'First third — sub-T long', third, 'subt_long', null, { quality: true }));
      S.push(H.seg(ctx, 'WORK', 'Second third — sub-T short', third, 'subt_short', null, { quality: true }));
      S.push(H.seg(ctx, 'WORK', 'Final third — threshold', third, 'lt2', null, { quality: true }));
      S.push(H.seg(ctx, 'CD', 'Easy cool-down', Math.max(6, (slot - total) * 0.4), 'easy', null, {}));
      return { segments: S, quality: total };
    },
    cvLadder(ctx, t, p, H) {
      const S = [];
      const rec = H.R('must_jog');
      const dists = [1200, 1000, 800, 600];
      let q = 0, qm = 0;
      const work = dists.reduce((a, d) => a + H.minutesFor(ctx, 'cv', d), 0) + (dists.length - 1) * 1.5;
      S.push(H.seg(ctx, 'WU', 'Easy warm-up', Math.max(12, (H.slot - work) * 0.6), 'easy', null, {}));
      dists.forEach((d, i) => {
        const m = H.minutesFor(ctx, 'cv', d);
        S.push(H.seg(ctx, 'WORK', U.fmtRepDistance(d, ctx.unit) + ' at CV', m, 'cv', null, { quality: true, distM: d }));
        q += m; qm += d;
        if (i < dists.length - 1) S.push(H.seg(ctx, 'REC', 'Recovery — 90 s', 1.5, 'easy', rec, {}));
      });
      S.push(H.seg(ctx, 'CD', 'Easy cool-down', Math.max(6, (H.slot - work) * 0.4), 'easy', null, {}));
      return { segments: S, quality: q, qualityM: qm };
    },
    cvReps200(ctx, t, p, H) {
      const S = [];
      const rec = H.R('must_jog');
      const q = t.params;
      const n = Math.round(p.reps != null ? p.reps : q.reps), n2 = 4;
      const km = H.minutesFor(ctx, 'cv', 1000), fast = H.minutesFor(ctx, 'rep', 200);
      const work = n * km + (n - 1) * 1.5 + 3 + n2 * fast + (n2 - 1) * 1.5;
      S.push(H.seg(ctx, 'WU', 'Easy warm-up', Math.max(12, (H.slot - work) * 0.65), 'easy', null, {}));
      for (let i = 0; i < n; i++) {
        S.push(H.seg(ctx, 'WORK', 'Rep ' + (i + 1) + ' — ' + U.fmtRepDistance(1000, ctx.unit) + ' at CV', km, 'cv', null, { quality: true, distM: 1000 }));
        if (i < n - 1) S.push(H.seg(ctx, 'REC', 'Recovery — 90 s', 1.5, 'easy', rec, {}));
      }
      S.push(H.seg(ctx, 'REC', 'Recovery — 3 min easy jog', 3, 'easy', rec, {}));
      for (let i = 0; i < n2; i++) {
        S.push(H.seg(ctx, 'WORK', '200 m fast — rep ' + (i + 1), fast, 'rep', null, { quality: true, distM: 200 }));
        if (i < n2 - 1) S.push(H.seg(ctx, 'REC', 'Recovery — 90 s', 1.5, 'easy', rec, {}));
      }
      S.push(H.seg(ctx, 'CD', 'Easy cool-down', Math.max(6, (H.slot - work) * 0.35), 'easy', null, {}));
      return {
        segments: S, quality: n * km + n2 * fast, qualityM: n * 1000 + n2 * 200,
        params: { reps: n },
        bounds: { reps: { min: q.repMin, max: q.repMax, step: 1, label: 'CV repetitions', unit: '×' } }
      };
    },
    ouAlternate(ctx, t, p, H) {
      const q = t.params;
      const S = [];
      let reps = Math.round(p.reps != null ? p.reps : q.reps);
      const overMin = q.overDist ? H.minutesFor(ctx, q.over, q.overDist) : (p.overMin != null ? p.overMin : q.overMin);
      const underMin = q.underDist ? H.minutesFor(ctx, q.under, q.underDist) : (p.underMin != null ? p.underMin : q.underMin);
      const fit = Math.floor((H.slot - 17) / (overMin + underMin));
      reps = Math.max(q.repMin || 2, Math.min(reps, Math.max(2, fit)));
      const work = reps * (overMin + underMin);
      S.push(H.seg(ctx, 'WU', 'Easy warm-up', Math.max(12, (H.slot - work) * 0.6), 'easy', null, {}));
      const floatMode = RECOVERY_MODES.must_float;
      for (let i = 0; i < reps; i++) {
        S.push(H.seg(ctx, 'WORK', 'Over ' + (i + 1) + ' — ' + (q.overDist ? U.fmtRepDistance(q.overDist, ctx.unit) : fmtMin(overMin)), overMin, q.over, null, { quality: true, distM: q.overDist || null }));
        S.push(H.seg(ctx, 'WORK', 'Under / float ' + (i + 1) + ' — ' + (q.underDist ? U.fmtRepDistance(q.underDist, ctx.unit) : fmtMin(underMin)), underMin, q.under, i === 0 ? floatMode : floatMode, { quality: true, distM: q.underDist || null }));
      }
      S.push(H.seg(ctx, 'CD', 'Easy cool-down', Math.max(6, (H.slot - work) * 0.4), 'easy', null, {}));
      return {
        segments: S, quality: q.overOnly ? reps * overMin : work,
        qualityM: (q.overDist || 0) * reps + (q.underDist || 0) * reps,
        params: { reps: reps },
        bounds: { reps: { min: q.repMin, max: q.repMax, step: 1, label: 'Alternations', unit: '×' } }
      };
    },
    monaFartlek(ctx, t, p, H) {
      const S = [];
      const sets = [[2, 90, 'cv'], [4, 60, 'vo2'], [4, 30, 'vo2'], [4, 15, 'rep']];
      const work = 20;
      S.push(H.seg(ctx, 'WU', 'Easy warm-up', Math.max(12, (H.slot - work) * 0.6), 'easy', null, {}));
      const floatMode = RECOVERY_MODES.must_float;
      sets.forEach((grp) => {
        for (let i = 0; i < grp[0]; i++) {
          S.push(H.seg(ctx, 'WORK', grp[1] + ' s hard', grp[1] / 60, grp[2], null, { quality: true }));
          S.push(H.seg(ctx, 'WORK', grp[1] + ' s float — fast, not a jog', grp[1] / 60, 'steady', floatMode, { quality: true }));
        }
      });
      S.push(H.seg(ctx, 'CD', 'Easy cool-down', Math.max(6, (H.slot - work) * 0.4), 'easy', null, {}));
      return { segments: S, quality: work };
    },
    freeFartlek(ctx, t, p, H) {
      const S = [];
      const work = Math.min(25, H.slot - 25);
      S.push(H.seg(ctx, 'WU', 'Easy warm-up', Math.max(12, (H.slot - work) * 0.6), 'easy', null, {}));
const n = Math.max(3, Math.floor(work / 5));
      const floatMode = RECOVERY_MODES.must_float;
      for (let i = 0; i < n; i++) {
        S.push(H.seg(ctx, 'WORK', 'Surge ' + (i + 1) + ' — about 2 min, by feel', 2, 'cv', null, { quality: true, note: i === 0 ? 'No watch. Surge for one to four minutes when you feel good; the lengths here are only a guide. Lydiard\'s fartlek should leave you wanting more.' : null }));
        S.push(H.seg(ctx, 'WORK', 'Steady running until you feel ready again — about 3 min', 3, 'steady', floatMode, { quality: true }));
      }
      S.push(H.seg(ctx, 'CD', 'Easy cool-down', Math.max(6, (H.slot - work) * 0.4), 'easy', null, {}));
      return { segments: S, quality: work * 0.72 };
    },
    hillFartlek(ctx, t, p, H) {
      const S = [];
      const work = Math.min(24, H.slot - 24);
      S.push(H.seg(ctx, 'WU', 'Easy warm-up on the flat', Math.max(12, (H.slot - work) * 0.6), 'easy', null, {}));
      S.push(H.seg(ctx, 'WORK', work + ' min on a hilly loop — hard up every climb, float the descents and flats', work, 'cv', RECOVERY_MODES.must_float, { quality: true, note: 'The hills set the intervals. Count the climbs so the session is repeatable.' }));
      S.push(H.seg(ctx, 'CD', 'Easy cool-down', Math.max(6, (H.slot - work) * 0.4), 'easy', null, {}));
      return { segments: S, quality: work * 0.75 };
    },
    hillCircuit(ctx, t, p, H) {
      const S = [];
      const reps = 6;
      const per = 1 + 1.5 + 2;
      const work = reps * per;
      S.push(H.seg(ctx, 'WU', 'Easy warm-up', Math.max(12, (H.slot - work) * 0.6), 'easy', null, {}));
      for (let i = 0; i < reps; i++) {
        S.push(H.seg(ctx, 'WORK', 'Circuit ' + (i + 1) + ': 1 min springing / bounding uphill', 1, 'strides', null, { quality: true, note: 'Exaggerate the drive, land under the hip.' }));
        S.push(H.seg(ctx, 'WORK', 'Stride the flat section — 90 s', 1.5, 'cv', null, { quality: true }));
        S.push(H.seg(ctx, 'REC', 'Jog down, 2 min', 2, 'easy', H.R('downhill_jog'), {}));
      }
      S.push(H.seg(ctx, 'CD', 'Easy cool-down', Math.max(6, (H.slot - work) * 0.4), 'easy', null, {}));
      return { segments: S, quality: reps * 2.5 };
    },
    microIntervals(ctx, t, p, H) {
      const q = t.params;
      const S = [];
      const sets = Math.round(p.sets != null ? p.sets : q.sets);
      const reps = Math.round(p.reps != null ? p.reps : q.reps);
      const onS = p.onSec != null ? p.onSec : q.onSec;
      const offS = p.offSec != null ? p.offSec : q.offSec;
      const rec = H.R(q.rec);
      const onPace = paceOf(ctx.zones, q.zone);
      const recPace = q.recHalfSpeed && onPace ? onPace * 2 : null;
      const setBlock = reps * (onS + offS) / 60;
      const work = sets * setBlock + (sets - 1) * (q.setRecDur || 3);
      S.push(H.seg(ctx, 'WU', 'Easy warm-up with a few build-ups', Math.max(14, (H.slot - work) * 0.62), 'easy', null, {}));
      let qm = 0;
      for (let s = 0; s < sets; s++) {
        S.push(H.seg(ctx, 'LBL', 'Set ' + (s + 1) + ' of ' + sets + ' — ' + reps + ' × (' + onS + ' s on / ' + offS + ' s off)', 0, q.zone, null, {}));
        S.push(H.seg(ctx, 'WORK', reps + ' × ' + onS + ' s at vVO₂max', reps * onS / 60, q.zone, null, { quality: true, note: 'The first set should feel controlled. Later reps will feel harder at the same speed.' }));
        S.push(H.seg(ctx, 'REC', reps + ' × ' + offS + ' s recovery (inside the set)', reps * offS / 60, 'easy', rec, recPace ? { paceOverride: recPace, note: 'Half the speed of the fast part: a very slow jog, or a brisk walk.' } : {}));
        qm += reps * onS / 60;
        if (s < sets - 1) S.push(H.seg(ctx, 'REC', 'Between sets — ' + (q.setRecDur || 3) + ' min', q.setRecDur || 3, 'easy', H.R('jog_or_walk'), {}));
      }
      S.push(H.seg(ctx, 'CD', 'Easy cool-down', Math.max(6, (H.slot - work) * 0.38), 'easy', null, {}));
      return {
        segments: S, quality: qm,
        params: { sets: sets, reps: reps, onSec: onS, offSec: offS },
        bounds: {
          sets: { min: q.setsMin, max: q.setsMax, step: 1, label: 'Sets', unit: '×' },
          reps: { min: q.repMin, max: q.repMax, step: 1, label: 'Reps per set', unit: '×' },
          onSec: { min: 15, max: 60, step: 5, label: 'Work interval', unit: 's' },
          offSec: { min: 10, max: 60, step: 5, label: 'Recovery interval', unit: 's' }
        }
      };
    },
    vo2Mixed(ctx, t, p, H) {
      const S = [];
      const rec = H.R('must_jog');
      const work = 3 * 6 + 3 * 2 + 5 * 2.5;
      S.push(H.seg(ctx, 'WU', 'Easy warm-up', Math.max(14, (H.slot - work) * 0.6), 'easy', null, {}));
      for (let i = 0; i < 3; i++) {
        S.push(H.seg(ctx, 'WORK', '6 min at 5–10 km effort — rep ' + (i + 1), 6, 'cv', null, { quality: true }));
        S.push(H.seg(ctx, 'REC', 'Recovery — 2.5 min', 2.5, 'easy', rec, {}));
      }
      for (let i = 0; i < 3; i++) {
        S.push(H.seg(ctx, 'WORK', '2 min at interval pace — rep ' + (i + 1), 2, 'ivl', null, { quality: true, note: 'Faster than the 6s, on legs that are already tired.' }));
        if (i < 2) S.push(H.seg(ctx, 'REC', 'Recovery — 2 min', 2, 'easy', rec, {}));
      }
      S.push(H.seg(ctx, 'CD', 'Easy cool-down', Math.max(6, (H.slot - work) * 0.4), 'easy', null, {}));
      return { segments: S, quality: 24 };
    },
    mpSubtSandwich(ctx, t, p, H) {
      const S = [];
      const work = 15 + 6 + 15 + 4;
      S.push(H.seg(ctx, 'WU', 'Easy warm-up', Math.max(12, (H.slot - work) * 0.6), 'easy', null, {}));
      S.push(H.seg(ctx, 'WORK', '15 min at marathon pace', 15, 'mp', null, { quality: true }));
      S.push(H.seg(ctx, 'WORK', '6 min at sub-T (the insert)', 6, 'subt_short', null, { quality: true, note: 'Just fast enough to make race pace feel slow afterwards.' }));
      S.push(H.seg(ctx, 'REC', 'Float — 2 min', 2, 'steady', RECOVERY_MODES.must_float, {}));
      S.push(H.seg(ctx, 'WORK', '15 min back at marathon pace', 15, 'mp', null, { quality: true, note: 'This block is the whole point of the session.' }));
      S.push(H.seg(ctx, 'CD', 'Easy cool-down', Math.max(6, (H.slot - work) * 0.4), 'easy', null, {}));
      return { segments: S, quality: 36 };
    },
    mpToHm(ctx, t, p, H) {
      const S = [];
      const work = 30 + 10;
      S.push(H.seg(ctx, 'WU', 'Easy warm-up', Math.max(12, (H.slot - work) * 0.6), 'easy', null, {}));
      S.push(H.seg(ctx, 'WORK', '30 min at marathon pace', 30, 'mp', null, { quality: true }));
      S.push(H.seg(ctx, 'WORK', '10 min at half-marathon effort', 10, 'subt_short', null, { quality: true, note: 'No break between the two — step up and hold.' }));
      S.push(H.seg(ctx, 'CD', 'Easy cool-down', Math.max(6, (H.slot - work) * 0.4), 'easy', null, {}));
      return { segments: S, quality: 40 };
    },
    eimLadder(ctx, t, p, H) {
      const S = [];
      const dists = [1000, 600, 400, 600, 1000, 1000];
      let q = 0, qm = 0;
      const recFor = (d) => (d <= 400
        ? { mode: H.R('jog_walk_jog'), min: H.minutesFor(ctx, 'easy', d) * 1.55, label: 'Recovery — ' + U.fmtRepDistance(d, ctx.unit) + ' jog-walk-jog' }
        : { mode: H.R('jog_or_walk'), min: 1.6, label: 'Recovery — 95 s easy' });
      const work = dists.reduce((a, d, i) =>
        a + H.minutesFor(ctx, d >= 1000 ? 'subt_short' : d >= 600 ? 'subt_short' : 'cv', d) + (i < dists.length - 1 ? recFor(d).min : 0), 0);
      S.push(H.seg(ctx, 'WU', 'Easy warm-up', Math.max(12, (H.slot - work) * 0.6), 'easy', null, {}));
      dists.forEach((d, i) => {
        const zone = d >= 600 ? 'subt_short' : 'cv';
        const m = H.minutesFor(ctx, zone, d);
        S.push(H.seg(ctx, 'WORK', U.fmtRepDistance(d, ctx.unit) + ' relaxed', m, zone, null, { quality: true, distM: d }));
        q += m; qm += d;
        if (i < dists.length - 1) {
          const r = recFor(d);
          S.push(H.seg(ctx, 'REC', r.label, r.min, 'easy', r.mode, {}));
        }
      });
      S.push(H.seg(ctx, 'CD', 'Easy cool-down', Math.max(6, (H.slot - work) * 0.4), 'easy', null, {}));
      return { segments: S, quality: q, qualityM: qm };
    }
  };

  /* ================================================================== *
   * 8. Alternatives — always the same stimulus
   * ================================================================== */
  function alternatives(templateId, ctx, opts) {
    opts = opts || {};
    const t = BY_ID[templateId];
    if (!t) return [];
    const pool = (BY_STIM[t.stim] || []).filter((x) => {
      if (x.id === templateId) return false;
      if (opts.excludeHills && (x.terrain === 'hill')) return false;
      if (opts.noTreadmill && x.terrain === 'treadmill') return false;
      return true;
    });
    const base = build(templateId, ctx);
    const scored = pool.map((x) => {
      const b = build(x.id, ctx);
      const dq = base && b ? Math.abs((b.quality || 0) - (base.quality || 0)) : 99;
      return { template: x, built: b, delta: dq };
    });
    scored.sort((a, b) => a.delta - b.delta);
    return scored;
  }

  const API = {
    RECOVERY_MODES, STIMULI, STRENGTH, TEMPLATES: T, BY_ID, BY_STIM,
    build, titleFor, alternatives, defaultParams, paramBounds, evaluateDose, fmtMin, BUCKET
  };
  root.Library = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
