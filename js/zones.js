/* Canonical training zones derived from every pace model and every HR system.
 * Lets the user pick one model, the average of all models, a curated
 * "suggested" set, or fully manual values — for paces and heart rate alike.
 */
(function (root) {
  'use strict';
  const E = root.PaceEngine;
  const avg = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);

  /* ------------------------------------------------------------------ *
   * Canonical training zones
   * ------------------------------------------------------------------ */
  const ZONE_META = [
    {
      key: 'recovery', label: 'Recovery jog', short: 'Rec', color: '#38bdf8', order: 0,
      role: 'Blood-flow recovery between hard days; no training stimulus of its own.',
      lactate: '< 1.5 mmol/L', hr: [0.60, 0.72, 0.76]
    },
    {
      key: 'easy', label: 'Easy / aerobic', short: 'Easy', color: '#22c55e', order: 1,
      role: 'Mitochondrial density, capillarisation, stroke volume, fat oxidation. The bulk of the week.',
      lactate: '≈ 1.0–1.8 mmol/L (clearly below LT1)', hr: [0.68, 0.80, 0.82]
    },
    {
      key: 'steady', label: 'Steady / LT1', short: 'Steady', color: '#14b8a6', order: 2,
      role: 'First lactate turnpoint. Aerobic power without threshold cost; the float in over-unders.',
      lactate: '≈ 1.8–2.2 mmol/L (LT1)', hr: [0.82, 0.88, 0.90]
    },
    {
      key: 'mp', label: 'Marathon pace', short: 'MP', color: '#3b82f6', order: 3,
      role: 'Race-specific fuel utilisation and durability; carbohydrate-sparing at speed.',
      lactate: '≈ 2.0–2.8 mmol/L', hr: [0.86, 0.92, 0.94]
    },
    {
      key: 'subt_long', label: 'Sub-T long reps', short: 'SubT-L', color: '#eab308', order: 4,
      role: 'Lowest sub-threshold tier: 8–15 min reps. Highest tolerable volume per session.',
      lactate: '≈ 2.0–2.5 mmol/L', hr: [0.90, 0.95, 0.96]
    },
    {
      key: 'subt_med', label: 'Sub-T medium reps', short: 'SubT-M', color: '#f59e0b', order: 5,
      role: 'Core sub-threshold tier: 5–6 min reps. The Norwegian-singles workhorse.',
      lactate: '≈ 2.5–3.0 mmol/L', hr: [0.92, 0.965, 0.975]
    },
    {
      key: 'subt_short', label: 'Sub-T short reps', short: 'SubT-S', color: '#f97316', order: 6,
      role: 'Top sub-threshold tier: 1 km / 3 min reps. Fast legs, still strictly under LT2.',
      lactate: '≈ 3.0–3.5 mmol/L', hr: [0.94, 0.98, 0.99]
    },
    {
      key: 'lt2', label: 'Threshold / MLSS (LT2)', short: 'LT2', color: '#ef4444', order: 7,
      role: 'Maximal lactate steady state, ≈ 60-min race effort. The ceiling sub-T work must stay under.',
      lactate: '≈ 3.5–4.5 mmol/L (LT2)', hr: [0.985, 1.01, 1.02]
    },
    {
      key: 'cv', label: 'Critical velocity', short: 'CV', color: '#ec4899', order: 8,
      role: 'Boundary of the heavy/severe domain, ≈ 30-min race effort. High stimulus-to-fatigue ratio.',
      lactate: '≈ 4.5–6 mmol/L', hr: [0.97, 1.015, 1.03]
    },
    {
      key: 'ivl', label: 'Interval (3–5 min reps)', short: 'Int', color: '#d946ef', order: 9,
      role: 'Long VO₂max reps: the pace you could race for about 12–15 minutes. Oxygen uptake still climbs to its maximum inside each rep, at a speed you can repeat.',
      lactate: '> 6 mmol/L by the end of a session', hr: [0.98, 1.03, 1.05]
    },
    {
      key: 'vo2', label: 'vVO₂max (short reps)', short: 'VO₂', color: '#a855f7', order: 10,
      role: 'The speed that elicits VO₂max. For reps of a minute or less with short recoveries; held for longer it is close to a race.',
      lactate: '> 6 mmol/L', hr: [0.98, 1.04, 1.06]
    },
    {
      key: 'rep', label: 'Repetition / speed', short: 'Rep', color: '#8b5cf6', order: 11,
      role: 'Running economy and anaerobic power; 200–800 m reps with full recovery.',
      lactate: 'not steady-state', hr: null
    },
    {
      key: 'strides', label: 'Strides / sprints', short: 'Strides', color: '#64748b', order: 12,
      role: 'Alactic neuromuscular work: tendon stiffness, recruitment, mechanics. HR is meaningless here.',
      lactate: 'alactic', hr: null
    }
  ];
  const ZONE_KEYS = ZONE_META.map((z) => z.key);
  const zoneMeta = (k) => ZONE_META.find((z) => z.key === k);

  /* Sub-threshold tiers are expressed as a fraction of each model's own
   * threshold speed, so every model yields a self-consistent sub-T ladder
   * that never crosses its own LT2. Bands follow the lactate targets used in
   * the Norwegian lactate-guided threshold model (Casado, Foster, Bakken &
   * Tjelta 2023): ~2.0–2.5 mmol for long reps up to ~3.5 mmol for short reps. */
  const SPEED_FRACTION = {
    steady: [0.890, 0.930],
    subt_long: [0.955, 0.975],
    subt_med: [0.968, 0.988],
    subt_short: [0.978, 0.998]
  };

  /* The fractions above are calibrated on elite physiology, where the lactate
   * curve is steep and the whole sub-threshold ladder is compressed into a few
   * seconds per kilometre. The slower you run, the more pace a given change in
   * lactate costs: roughly 2–4 s/km per mmol for an elite, 5–8 for a
   * well-trained runner and 8–15 for a recreational one. Applying one fixed
   * table to everyone therefore prescribes sub-threshold work that creeps ever
   * closer to threshold as fitness falls — which is exactly how a sub-T
   * session quietly turns into a threshold session.
   *
   * So the offset below threshold speed is widened in proportion to how far
   * the runner's own threshold pace sits behind the elite reference. The
   * fastest tier is scaled most, because it is the one the fixed table got
   * most wrong; the long-rep tier barely moves, because it was already close.
   */
  const ELITE_LT2 = 171;          // ≈ 2:51/km, the pace the base table fits
  const SPREAD_GAIN = 0.85;
  const TIER_WEIGHT = { steady: 0.5, subt_long: 0.6, subt_med: 0.8, subt_short: 1.0 };

  function spreadFactor(ltPace, key) {
    if (!ltPace || !isFinite(ltPace)) return 1;
    const behind = Math.max(0, Math.min(1.6, (ltPace - ELITE_LT2) / ELITE_LT2));
    const w = TIER_WEIGHT[key] != null ? TIER_WEIGHT[key] : 0.8;
    return Math.max(1, Math.min(2.3, 1 + w * SPREAD_GAIN * Math.sqrt(behind)));
  }

  /* Which published zone of each HR system covers each training zone.
   * Index refers to PaceEngine.HR.systems[*].zones. */
  const HR_MAP = {
    'friel-run': { recovery: 0, easy: [0, 1], steady: 2, mp: 2, subt_long: 3, subt_med: 3, subt_short: 3, lt2: 4, cv: 4, ivl: 5, vo2: 5 },
    'friel-bike': { recovery: 0, easy: [0, 1], steady: 2, mp: 2, subt_long: 3, subt_med: 3, subt_short: 3, lt2: 4, cv: 4, ivl: 5, vo2: 5 },
    '8020': { recovery: 0, easy: 1, steady: 2, mp: 2, subt_long: 2, subt_med: 3, subt_short: 3, lt2: 4, cv: 3, ivl: 5, vo2: 5 },
    coggan: { recovery: 0, easy: 1, steady: 2, mp: 2, subt_long: 2, subt_med: 3, subt_short: 3, lt2: 3, cv: 3, ivl: 4, vo2: 4 },
    coros: { recovery: 0, easy: 1, steady: 1, mp: 2, subt_long: 2, subt_med: 3, subt_short: 3, lt2: 3, cv: 3, ivl: 4, vo2: 4 },
    garmin: { recovery: 0, easy: 1, steady: 2, mp: 2, subt_long: 2, subt_med: 3, subt_short: 3, lt2: 3, cv: 3, ivl: 4, vo2: 4 },
    karvonen: { recovery: 0, easy: 1, steady: 2, mp: 2, subt_long: 2, subt_med: 3, subt_short: 3, lt2: 3, cv: 3, ivl: 4, vo2: 4 }
  };
  /* Open-ended published zones (e.g. "< 85% LTHR") need a sensible floor or
   * ceiling before they can be used as a training target. */
  const OPEN_FLOOR = { recovery: 0.60, easy: 0.70, steady: 0.78, mp: 0.84 };
  /* A model that reports a single value for a zone is widened into a workable
   * band of ± this fraction of speed. */
  const POINT_BAND = { mp: 0.010, lt2: 0.012, cv: 0.015, ivl: 0.012, vo2: 0.018, steady: 0.020, rep: 0.015 };

  /* Models whose own numbers carry most weight for each zone, used by the
   * "suggested" set. Chosen for what each calculator was actually built for. */
  const SUGGEST_WEIGHTS = {
    recovery: ['mcmillan', 'tinman', '8020'],
    easy: ['vdot', 'mcmillan', '8020'],
    steady: ['mcmillan', 'tinman', 'vdot'],
    mp: ['vdot', 'mcmillan', 'cameron'],
    lt2: ['vdot', 'mcmillan', 'tinman'],
    cv: ['mcmillan', 'tinman'],
    ivl: ['vdot', 'tinman', 'cameron'],
    vo2: ['vdot', 'mcmillan', 'tinman'],
    rep: ['vdot', 'tinman'],
    strides: ['vdot', 'hansons']
  };
  const SUGGEST_NOTE = {
    recovery: 'McMillan, Tinman and 80/20 are the three calculators that publish an explicit recovery pace.',
    easy: 'VDOT and McMillan easy ranges, widened by the 80/20 Zone 2 band.',
    steady: 'Derived from the threshold anchors of the three threshold-specific models (≈ 89–93% of threshold speed, the LT1 region).',
    mp: 'VDOT, McMillan and Cameron. Riegel and Hansons are excluded here because the 1.06 exponent is optimistic beyond the half marathon.',
    subt_long: 'Sub-T tiers are set as a fraction of the suggested threshold speed, following the 2.0–3.5 mmol lactate ladder of the Norwegian model.',
    subt_med: 'Sub-T tiers are set as a fraction of the suggested threshold speed, following the 2.0–3.5 mmol lactate ladder of the Norwegian model.',
    subt_short: 'Sub-T tiers are set as a fraction of the suggested threshold speed, following the 2.0–3.5 mmol lactate ladder of the Norwegian model.',
    lt2: 'VDOT T pace, McMillan vLT and the Tinman MLSS band — the three models with a purpose-built threshold calculation.',
    cv: 'McMillan CV and Tinman CV, the two models that define critical velocity natively.',
    ivl: 'The pace each model says you could race for 12–15 minutes, which is how Daniels describes interval pace. VDOT, Tinman and Cameron.',
    vo2: 'vVO₂max from VDOT, McMillan and Tinman. Used only for short reps; 3–5 minute reps use the interval zone.',
    rep: 'VDOT R pace and the Tinman mixed zone.',
    strides: 'Faster than repetition pace; run by feel, 95% effort with relaxed form.'
  };

  /* ------------------------------------------------------------------ *
   * Pace zones from one model
   * ------------------------------------------------------------------ */
  function fromSpeedFraction(ltPace, key) {
    const f = SPEED_FRACTION[key];
    const k = spreadFactor(ltPace, key);
    const slow = 1 - (1 - f[0]) * k;
    const fast = 1 - (1 - f[1]) * k;
    return [ltPace / fast, ltPace / slow];
  }

  function deriveModelZones(res) {
    if (!res || res.error) return null;
    const p = res.paces || {};
    const m = res.metrics || {};
    const native = {};
    const out = {};
    const take = (key, val, isNative) => {
      if (!val) return false;
      const arr = Array.isArray(val) ? val : [val, val];
      if (arr[0] == null || arr[1] == null || !isFinite(arr[0]) || !isFinite(arr[1])) return false;
      let lo = Math.min(arr[0], arr[1]);
      let hi = Math.max(arr[0], arr[1]);
      const band = POINT_BAND[key];
      if (band && hi - lo < 1) { lo = lo / (1 + band); hi = hi / (1 - band); }
      out[key] = [lo, hi];
      native[key] = !!isNative;
      return true;
    };

    // anchors
    take('lt2', m.lt, !m.ltEst);
    take('cv', m.cv, !m.cvEst);
    take('vo2', m.vvo2, !m.vvo2Est);
    if (!out.lt2) return null;
    const lt = avg(out.lt2);

    take('mp', p.marathon, true) || take('mp', [lt / 0.955, lt / 0.925], false);
    take('easy', p.easy, true) || take('easy', [lt * 1.20, lt * 1.32], false);
    take('recovery', p.recovery, true) || take('recovery', [out.easy[1], out.easy[1] * 1.09], false);
    take('steady', p.steady, true) || take('steady', fromSpeedFraction(lt, 'steady'), false);
    if (!out.cv) take('cv', [lt * 0.955, lt * 0.98], false);
    if (!out.vo2) take('vo2', [avg(out.cv) * 0.945, avg(out.cv) * 0.975], false);
    take('rep', p.repetition, true) || take('rep', [avg(out.vo2) - 9, avg(out.vo2) - 3], false);
    take('strides', [out.rep[0] - 14, out.rep[0] - 4], false);

    ['subt_long', 'subt_med', 'subt_short'].forEach((k) => take(k, fromSpeedFraction(lt, k), false));

    /* Interval pace for reps of 3–5 minutes. vVO₂max can only be raced for
     * eight or nine minutes, so using it for these reps asks for more than a
     * race. Read the pace off this model's own race predictions at 12–15
     * minutes instead; VDOT publishes the zone, so its own value is used
     * unless its slow-runner correction pushes that past vVO₂max. */
    const v = avg(out.vo2), c = avg(out.cv);
    const inside = (x) => x > v * 1.004 && x < c * 0.992;
    let ivl = null, own = false;
    if (res.id === 'vdot' && p.interval) {
      const i = avg(Array.isArray(p.interval) ? p.interval : [p.interval, p.interval]);
      if (inside(i)) { ivl = [i, i]; own = true; }
    }
    if (!ivl && res.predict) {
      const at = [720, 900].map((sec) => sec / distanceForTime(res.predict, sec) * 1000);
      if (at.every((x) => isFinite(x)) && inside(avg(at))) ivl = at;
    }
    if (!ivl) { const mid = v + (c - v) * 0.3; ivl = [mid, mid]; }
    take('ivl', ivl, own);

    return { zones: out, native };
  }

  /* ------------------------------------------------------------------ *
   * Two-race model
   *
   * With a second race the engine fits critical speed, D′ and — the useful
   * part for training — the runner's OWN Riegel exponent, instead of assuming
   * the generic 1.06. Critical speed comes out native; the threshold and
   * VO₂max anchors are read off the personal fit at the durations those
   * intensities correspond to.
   * ------------------------------------------------------------------ */
  function distanceForTime(predict, targetT) {
    let lo = 300, hi = 120000;
    for (let i = 0; i < 60; i++) {
      const mid = (lo + hi) / 2;
      if (predict(mid) < targetT) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  }

  function twoRaceResult(two, r1, r2) {
    if (!two || !two.predict || !two.metrics) return null;
    const m = two.metrics;
    if (!(m.cs > 0) || !isFinite(m.k)) return null;
    const paceAt = (secs) => {
      const d = distanceForTime(two.predict, secs);
      return d > 400 ? secs / d * 1000 : null;
    };
    const lt = paceAt(3600);          // ≈ 60-minute race effort, i.e. MLSS
    const vvo2 = paceAt(600);         // ≈ 10-minute effort
    const cv30 = paceAt(1800);        // ≈ 30-minute effort
    const mar = two.predict(42195) / 42.195;
    if (!lt || !vvo2 || !cv30) return null;

    /* Critical speed is only meaningful when both efforts sit in the window
     * the two-parameter model describes — roughly 2 to 20 minutes. Fitted
     * from, say, a 10 km and a marathon it collapses towards the marathon
     * asymptote and comes out SLOWER than threshold, which is physiological
     * nonsense. Use it as the critical-velocity anchor only when the fit
     * passes; otherwise read CV off the personal exponent at 30 minutes and
     * say so. */
    const inWindow = r1 && r2 && r1.time <= 1800 && r2.time <= 1800 && r1.time >= 120 && r2.time >= 120;
    const csUsable = inWindow && m.dprime > 0 && m.cv < lt;
    return {
      csUsable, predict: two.predict,
      metrics: {
        lt: lt, ltEst: true,
        cv: csUsable ? m.cv : cv30, cvEst: !csUsable,
        vvo2: vvo2, vvo2Est: true,
        cs: m.cs, dprime: m.dprime, k: m.k, csUsable: csUsable
      },
      paces: { marathon: mar }
    };
  }


  /* ------------------------------------------------------------------ *
   * Manual exponent
   *
   * The same derivation as the two-race model, from a single race and a
   * stated exponent. No critical speed or D′: those need two efforts, and
   * an exponent you typed cannot conjure a second data point.
   * ------------------------------------------------------------------ */
  function manualKResult(mk) {
    if (!mk || !mk.predict || !mk.metrics || !isFinite(mk.metrics.k)) return null;
    const paceAt = (secs) => {
      const d = distanceForTime(mk.predict, secs);
      return d > 400 ? secs / d * 1000 : null;
    };
    const lt = paceAt(3600), vvo2 = paceAt(600), cv30 = paceAt(1800);
    if (!lt || !vvo2 || !cv30) return null;
    return {
      predict: mk.predict,
      metrics: {
        lt: lt, ltEst: true,
        cv: cv30, cvEst: true,
        vvo2: vvo2, vvo2Est: true,
        k: mk.metrics.k
      },
      paces: { marathon: mk.predict(42195) / 42.195 }
    };
  }

  function manualKWarnings(k, race, fittedK) {
    const w = [];
    const T = E.MANUAL_K.TYPICAL;
    if (k < T[0] || k > T[1]) {
      w.push('An exponent of ' + k.toFixed(3) + ' is outside the usual ' + T[0].toFixed(2) + '–' + T[1].toFixed(2) + ' range. ' +
        (k < T[0]
          ? 'That says you barely slow down as the distance grows, which is rarer than it feels — it is worth checking against an actual long race before training off it.'
          : 'That says you fade a long way over distance. It is possible, but it is more often a sign that the race behind it was run below your current level.'));
    }
    if (race && race.distance >= 30000 && k > 1.07) {
      w.push('You are projecting from a race of ' + Math.round(race.distance / 1000) + ' km with an exponent above 1.07. Exponents above the generic value stretch long races further still, so your shorter-distance paces will come out slow. Projecting down from a long race usually wants a lower exponent, not a higher one.');
    }
    if (race && race.distance <= 5000 && k < 1.06) {
      w.push('You are projecting from a short race with an exponent below the generic 1.06, which will predict marathon times most runners cannot hold. The marathon is where low exponents do their damage.');
    }
    if (fittedK != null && isFinite(fittedK) && Math.abs(fittedK - k) > 0.015) {
      w.push('Your two races actually fit an exponent of ' + fittedK.toFixed(3) + ', which is ' + (fittedK > k ? 'higher' : 'lower') + ' than the ' + k.toFixed(3) + ' you have set. Your own two results are better evidence than a typed number.');
    }
    return w;
  }

  /* Honest caveats on the fit, recomputed here so the UI can show them. */
  function twoRaceWarnings(r1, r2, k, dprime) {
    const w = [];
    const inRange = (t) => t >= 120 && t <= 1500;
    if (!(inRange(r1.time) && inRange(r2.time))) {
      w.push('Critical speed and D′ need efforts of about 2–20 minutes, and at least one of your races is longer. Those two numbers are shown for interest only and are not used for any training zone — the zones come from your personal exponent, which is unaffected.');
    }
    if (k < 1.0 || k > 1.2) {
      w.push('Your personal exponent came out at ' + k.toFixed(3) + ', outside the usual 1.04–1.10. That normally means one of the two races was run well below your current level, or on a very different course. Check both entries.');
    }
    if (dprime < 0) {
      w.push('These two races give a negative D′, which is not physically meaningful. The critical-speed numbers should be ignored; the exponent may still be usable.');
    }
    if (Math.abs(r1.distance - r2.distance) < Math.max(r1.distance, r2.distance) * 0.25) {
      w.push('The two distances are close together, so the fit is extrapolating a long way. Two races further apart — a 5 km and a half marathon, say — would pin it down much better.');
    }
    return w;
  }

  /* ------------------------------------------------------------------ *
   * Build everything
   * ------------------------------------------------------------------ */
  function buildPaceSets(computed, state) {
    const models = [];
    E.METHODS.forEach((meta) => {
      const res = computed.results[meta.id];
      const d = deriveModelZones(res);
      if (!d) return;
      models.push({
        id: meta.id, name: meta.name, short: meta.short, url: meta.url, how: meta.how,
        zones: d.zones, native: d.native, metrics: res.metrics || {}
      });
    });
    const mk = manualKResult(computed.manualK);
    if (mk) {
      const d = deriveModelZones(mk);
      if (d) {
        models.push({
          id: 'manualk', name: 'Your own exponent (k = ' + mk.metrics.k.toFixed(3) + ')', short: 'manual k',
          url: null, manualK: true,
          how: 'Projects your race with the fatigue exponent you set, k = ' + mk.metrics.k.toFixed(3) + ', instead of one fitted to other runners. ' +
            'Threshold is read off that projection at 60 minutes, critical velocity at 30 and VO₂max at 10 — the same derivation the two-race model uses, without the critical-speed fit, which needs a second race.',
          zones: d.zones, native: d.native, metrics: mk.metrics
        });
      }
    }

    const tr = twoRaceResult(computed.two, state && state.race, state && state.race2);
    if (tr) {
      const d = deriveModelZones(tr);
      if (d) {
        models.push({
          id: 'tworace', name: 'Two-race model (your own exponent)', short: '2-race',
          url: null, twoRace: true,
          how: 'Fits your own Riegel exponent k = ' + tr.metrics.k.toFixed(3) + ' from your two races instead of assuming 1.06. ' +
            (tr.csUsable
              ? 'Both races sit inside the window the critical-speed model describes, so critical velocity is taken straight from the CS fit.'
              : 'Your races are too long for a trustworthy critical-speed fit, so every zone is read off your personal exponent instead — threshold at 60 minutes, critical velocity at 30, VO₂max at 10.'),
          zones: d.zones, native: d.native, metrics: tr.metrics
        });
      }
    }

    const average = {};
    ZONE_KEYS.forEach((k) => {
      const fast = models.map((m) => m.zones[k] && m.zones[k][0]).filter((v) => v != null);
      const slow = models.map((m) => m.zones[k] && m.zones[k][1]).filter((v) => v != null);
      if (fast.length) average[k] = [avg(fast), avg(slow)];
    });

    const suggested = {};
    const pickFrom = (ids, k) => {
      const chosen = models.filter((m) => ids.indexOf(m.id) >= 0 && m.zones[k]);
      const use = chosen.length ? chosen : models.filter((m) => m.zones[k]);
      if (!use.length) return null;
      return [avg(use.map((m) => m.zones[k][0])), avg(use.map((m) => m.zones[k][1]))];
    };
    ['recovery', 'easy', 'steady', 'mp', 'lt2', 'cv', 'ivl', 'vo2', 'rep', 'strides'].forEach((k) => {
      const v = pickFrom(SUGGEST_WEIGHTS[k] || [], k);
      if (v) suggested[k] = v;
    });
    if (suggested.easy) {
      const z2 = models.find((m) => m.id === '8020');
      if (z2 && z2.zones.easy) suggested.easy = [Math.min(suggested.easy[0], z2.zones.easy[0]), Math.max(suggested.easy[1], z2.zones.easy[1])];
    }
    if (suggested.lt2) {
      const lt = avg(suggested.lt2);
      ['subt_long', 'subt_med', 'subt_short'].forEach((k) => { suggested[k] = fromSpeedFraction(lt, k); });
      if (!suggested.steady) suggested.steady = fromSpeedFraction(lt, 'steady');
    }

    // spread across models, for the comparison view
    const spread = {};
    ZONE_KEYS.forEach((k) => {
      const mids = models.filter((m) => m.zones[k]).map((m) => ({ id: m.id, short: m.short, mid: avg(m.zones[k]) }));
      if (mids.length < 2) return;
      const srt = mids.slice().sort((a, b) => a.mid - b.mid);
      spread[k] = { fastest: srt[0], slowest: srt[srt.length - 1], range: srt[srt.length - 1].mid - srt[0].mid };
    });

    return { models, average, suggested, spread };
  }

  function buildHrSets(lthr, hrOpts) {
    const systems = E.HR.systems.map((s) => {
      const zones = E.HR.zonesFor(s, lthr, hrOpts);
      if (!zones) return null;                 // reserve system without a max and resting HR
      const map = HR_MAP[s.id] || {};
      const training = {};
      Object.keys(map).forEach((k) => {
        const idx = Array.isArray(map[k]) ? map[k] : [map[k]];
        const zs = idx.map((i) => zones[i]).filter(Boolean);
        if (!zs.length) return;
        const first = zs[0];
        const last = zs[zs.length - 1];
        const floor = Math.round(lthr * (OPEN_FLOOR[k] || 0.60));
        const ceil = Math.round(lthr * 1.08);
        training[k] = {
          min: first.lo == null ? floor : first.lo,
          max: last.hi == null ? ceil : last.hi,
          cap: last.hi == null ? ceil : last.hi,
          srcZone: zs.map((z) => z.name).join(' + '),
          srcPct: zs.length > 1 ? zs[0].pctLabel + ' → ' + last.pctLabel : first.pctLabel,
          openLow: first.lo == null, openHigh: last.hi == null
        };
        /* Flag bands this system cannot resolve finely (e.g. a single zone
         * covering everything below 85% LTHR). */
        training[k].wide = (training[k].max - training[k].min) > lthr * 0.17;
      });
      return { id: s.id, name: s.name, src: s.src, zones, training };
    }).filter(Boolean);

    const average = {};
    ZONE_KEYS.forEach((k) => {
      const mins = systems.map((s) => s.training[k] && s.training[k].min).filter((v) => v != null);
      const maxs = systems.map((s) => s.training[k] && s.training[k].max).filter((v) => v != null);
      if (!mins.length) return;
      average[k] = {
        min: Math.round(avg(mins)), max: Math.round(avg(maxs)),
        cap: Math.round(avg(maxs)), srcZone: 'mean of ' + mins.length + ' systems'
      };
    });

    const suggested = {};
    ZONE_META.forEach((z) => {
      if (!z.hr) return;
      suggested[z.key] = {
        min: Math.round(lthr * z.hr[0]), max: Math.round(lthr * z.hr[1]), cap: Math.round(lthr * z.hr[2]),
        srcZone: Math.round(z.hr[0] * 100) + '–' + Math.round(z.hr[1] * 100) + '% LTHR'
      };
    });

    return { systems, average, suggested, lthr };
  }


  /* ------------------------------------------------------------------ *
   * Reconciling the two anchors
   *
   * Paces come from a race; heart-rate bands come from LTHR. The two are
   * derived independently and nothing has ever checked that they agree. They
   * cannot be reconciled from first principles — there is no pace-to-heart-
   * rate transfer function without a measurement — but ONE paired observation
   * is enough.
   *
   * Given an average pace and an average heart rate from a steady effort:
   *   1. express the heart rate as a fraction of LTHR
   *   2. read off where that sits on the %LTHR ladder
   *   3. take the fraction-of-threshold-speed the pace ladder assigns there
   *   4. the implied threshold pace is then observed pace x that fraction
   * and comparing it with the race-derived threshold pace says which anchor
   * is out, in which direction, and by how much.
   * ------------------------------------------------------------------ */
  function ladder(ltPace) {
    const pts = [];
    ['steady', 'subt_long', 'subt_med', 'subt_short'].forEach((k) => {
      const meta = zoneMeta(k);
      const f = SPEED_FRACTION[k];
      const kf = spreadFactor(ltPace, k);
      const lo = 1 - (1 - f[0]) * kf;
      const hi = 1 - (1 - f[1]) * kf;
      pts.push({ key: k, hr: (meta.hr[0] + meta.hr[1]) / 2, frac: (lo + hi) / 2 });
    });
    const lt = zoneMeta('lt2');
    pts.push({ key: 'lt2', hr: (lt.hr[0] + lt.hr[1]) / 2, frac: 1 });
    return pts.sort((a, b) => a.hr - b.hr);
  }

  function reconcile(resolved, obsPaceSec, obsHr, obsMinutes) {
    if (!resolved || !obsPaceSec || !obsHr) return null;
    const lthr = resolved.lthr;
    const ltZone = resolved.zones.lt2 && resolved.zones.lt2.paceRaw;
    if (!ltZone) return { error: 'No race-derived threshold pace to compare against — enter a race result first.' };
    const ltPace = (ltZone[0] + ltZone[1]) / 2;
    const pts = ladder(ltPace);
    const hrPct = obsHr / lthr;

    const lowest = pts[0], highest = pts[pts.length - 1];
    if (hrPct < lowest.hr - 0.02) {
      return { outOfRange: 'low', hrPct,
        message: 'At ' + obsHr + ' bpm you were at ' + Math.round(hrPct * 100) + '% of LTHR, below the steady band. The two ladders only line up from steady effort upwards — repeat this with a harder continuous effort, somewhere between steady and threshold.' };
    }
    if (hrPct > highest.hr + 0.02) {
      return { outOfRange: 'high', hrPct,
        message: 'At ' + obsHr + ' bpm you were above your threshold heart rate. Above threshold the relationship between pace and heart rate stops being stable, so this effort cannot calibrate the zones — repeat it at a controlled sub-threshold effort.' };
    }

    // interpolate the speed fraction for this heart rate
    let frac = null;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      if (hrPct >= a.hr - 0.02 && hrPct <= b.hr + 0.001) {
        const t = (hrPct - a.hr) / (b.hr - a.hr);
        frac = a.frac + U.clamp(t, 0, 1) * (b.frac - a.frac);
        break;
      }
    }
    if (frac == null) frac = highest.frac;

    const impliedLt = obsPaceSec * frac;
    const deltaSec = impliedLt - ltPace;           // positive = implied threshold is SLOWER
    const pct = deltaSec / ltPace * 100;

    let verdict, headline, detail;
    if (Math.abs(deltaSec) <= 4) {
      verdict = 'agree';
      headline = 'Your two anchors agree.';
      detail = 'The heart rate you held at that pace implies a threshold of ' + U.fmtPace(impliedLt, resolved.unit, true) +
        ', against ' + U.fmtPace(ltPace, resolved.unit, true) + ' from your race. That is well within measurement noise — both the race result and the LTHR look current.';
    } else if (deltaSec > 4) {
      verdict = 'pace_optimistic';
      headline = 'Your paces look too fast for your current heart rate.';
      detail = 'That heart rate at that pace implies a threshold of ' + U.fmtPace(impliedLt, resolved.unit, true) +
        ', which is ' + Math.abs(Math.round(deltaSec)) + ' s/km slower than the ' + U.fmtPace(ltPace, resolved.unit, true) +
        ' your race gives. Most likely the race is out of date and you are not as sharp as it says; the other possibilities are an LTHR set too low, or simply that it was hot, you were tired, or you were dehydrated on the day.';
    } else {
      verdict = 'pace_conservative';
      headline = 'Your paces look too slow for your current heart rate.';
      detail = 'That heart rate at that pace implies a threshold of ' + U.fmtPace(impliedLt, resolved.unit, true) +
        ', which is ' + Math.abs(Math.round(deltaSec)) + ' s/km faster than the ' + U.fmtPace(ltPace, resolved.unit, true) +
        ' your race gives. Most likely you have got fitter since that race; the other possibility is an LTHR set too high.';
    }

    const caveats = [];
    if (obsMinutes && obsMinutes < 10) {
      caveats.push('Ten minutes or more of steady running gives a much more stable average than ' + Math.round(obsMinutes) + ' minutes.');
    }
    caveats.push('Use the average over a steady block, not a whole session with surges in it — cardiac drift alone will add several beats over an hour.');
    caveats.push('Heat, humidity, dehydration, caffeine, illness and accumulated fatigue all raise heart rate at a given pace. One observation in Malaysian afternoon heat will read as "not fit enough" even when nothing is wrong.');
    caveats.push('Repeat it two or three times on different days before changing anything. A single reading is a hint, not a verdict.');

    return {
      verdict, headline, detail, caveats,
      hrPct, frac, impliedLt, raceLt: ltPace, deltaSec, pct,
      obsPaceSec, obsHr, obsMinutes,
      nearest: pts.reduce((best, p) => (Math.abs(p.hr - hrPct) < Math.abs(best.hr - hrPct) ? p : best), pts[0])
    };
  }


  /* ------------------------------------------------------------------ *
   * Acting on a zone check
   *
   * A check says the two anchors disagree. Fixing it means moving one of
   * them, and which one is a judgement the runner has to make — so the app
   * works out what each repair would cost and lets them choose, rather than
   * silently picking.
   * ------------------------------------------------------------------ */

  /* Back-solve the race time whose model-derived threshold equals a target.
   * Going through resolve() rather than inverting one formula keeps every
   * model, the weather adjustment and the curated picks in play, so the
   * whole app stays consistent afterwards. */
  function solveRaceTimeFor(state, targetLtPace, resolveFn) {
    if (!state || !state.race || !targetLtPace) return null;
    const mid = (st) => {
      const z = resolveFn(st);
      const p = z && z.zones && z.zones.lt2 && z.zones.lt2.pace;
      return p ? (p[0] + p[1]) / 2 : null;
    };
    const at = (t) => mid(Object.assign({}, state, { race: { distance: state.race.distance, time: t } }));
    let lo = Math.max(60, state.race.time * 0.5), hi = state.race.time * 2;
    const fLo = at(lo), fHi = at(hi);
    if (fLo == null || fHi == null) return null;
    /* A slower race time gives a slower threshold, so the function is
     * monotonic and a plain bisection is enough. */
    if (targetLtPace < Math.min(fLo, fHi) || targetLtPace > Math.max(fLo, fHi)) return null;
    for (let i = 0; i < 24; i++) {
      const m = (lo + hi) / 2;
      if (at(m) < targetLtPace) lo = m; else hi = m;
    }
    const t = Math.round((lo + hi) / 2);
    return { time: t, achieved: at(t) };
  }

  /* The LTHR at which the observed heart rate sits exactly where the
   * observed pace sits on the pace ladder. */
  function solveLthrFor(resolved, obsPaceSec, obsHr) {
    const ltZone = resolved.zones.lt2 && resolved.zones.lt2.paceRaw;
    if (!ltZone) return null;
    const ltPace = (ltZone[0] + ltZone[1]) / 2;
    const pts = ladder(ltPace);
    /* frac is the multiplier that turns an observed pace into a threshold
     * pace, so it runs the other way round from pace ÷ threshold. */
    const frac = ltPace / obsPaceSec;
    let hrPct = null;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const loF = Math.min(a.frac, b.frac), hiF = Math.max(a.frac, b.frac);
      if (frac >= loF - 0.001 && frac <= hiF + 0.001) {
        const t = (frac - a.frac) / (b.frac - a.frac);
        hrPct = a.hr + U.clamp(t, 0, 1) * (b.hr - a.hr);
        break;
      }
    }
    if (hrPct == null || hrPct <= 0) return null;
    return Math.round(obsHr / hrPct);
  }

  /* Several checks are worth more than one, so the summary works on all of
   * them and says how much weight it deserves. */
  function summariseChecks(log) {
    const rows = (log || []).filter((r) => r && r.impliedLt > 0);
    if (!rows.length) return null;
    const vals = rows.map((r) => r.impliedLt).sort((a, b) => a - b);
    const n = vals.length;
    const median = n % 2 ? vals[(n - 1) / 2] : (vals[n / 2 - 1] + vals[n / 2]) / 2;
    const spread = vals[n - 1] - vals[0];
    /* Confidence is about agreement between readings, not their number: three
     * readings scattered over 20 s/km say less than two that land together. */
    const tight = spread <= 8;
    const confidence = n >= 3 && tight ? 'good' : n >= 2 && tight ? 'fair' : 'weak';
    return { n, median, spread, min: vals[0], max: vals[n - 1], confidence, rows };
  }

  function suggest(resolved, rec, state, log, resolveFn) {
    resolveFn = resolveFn || resolve;
    if (!rec || rec.error || rec.outOfRange) return null;

    const sum = summariseChecks(log && log.length ? log : [{ impliedLt: rec.impliedLt }]);
    const target = sum.median;
    const raceLt = rec.raceLt;
    const delta = target - raceLt;
    const actions = [];

    if (Math.abs(delta) <= 4) {
      return {
        summary: sum, target, delta, verdict: 'agree', actions, recommend: 'none',
        advice: 'Nothing to change. Both anchors are telling the same story, so the paces in this plan are the paces to run. Check again after your next race, or if a few weeks of training start feeling harder than the numbers say they should.'
      };
    }

    const slower = delta > 0;

    /* Repair 1: move the race result. This re-derives every zone through
     * every model, so it is the change that leaves the app self-consistent. */
    const solved = solveRaceTimeFor(state, target, resolveFn);
    if (solved) {
      actions.push({
        id: 'race',
        label: 'Update my race result to match',
        detail: 'Replaces your ' + U.fmtDistance(state.race.distance / 1000, state.unit) + ' time of ' + U.fmtClock(state.race.time) +
          ' with ' + U.fmtClock(solved.time) + ' — the result that would produce the threshold these runs imply. Every zone, every model and every pace in the plan is recalculated from it.',
        why: slower
          ? 'Right if the race is simply old and you are not as sharp as it says. It is the honest option when the run felt as hard as the heart rate suggests.'
          : 'Right if you have got fitter since that race, which is the usual reason for this direction.',
        apply: { raceTime: solved.time },
        from: U.fmtClock(state.race.time), to: U.fmtClock(solved.time)
      });
    }

    /* Repair 2: move the heart-rate anchor instead. */
    const newLthr = solveLthrFor(resolved, rec.obsPaceSec, rec.obsHr);
    const jump = newLthr ? Math.abs(newLthr - resolved.lthr) : 0;
    if (newLthr && jump >= 1 && newLthr > 100 && newLthr < 220) {
      let why = slower
        ? 'Right if you trust the race and think the LTHR was set too low — every heart-rate band in the plan has been sitting below where it should.'
        : 'Right if you trust the race and think the LTHR was set too high.';
      /* A threshold heart rate is not usually wrong by much. If believing the
       * race demands a big move, the size of the move is itself evidence that
       * the race, not the heart rate, is the stale anchor. */
      if (jump > 8) {
        why += ' But ' + jump + ' bpm is a large correction for a threshold heart rate, which rarely drifts that far. Needing a move that big is itself a reason to suspect the race result instead.';
      }
      actions.push({
        id: 'lthr',
        label: 'Update my LTHR instead',
        detail: 'Moves your threshold heart rate from ' + resolved.lthr + ' to ' + newLthr + ' bpm. Paces stay exactly as they are; only the heart-rate bands move.',
        why: why,
        implausible: jump > 8,
        apply: { lthr: newLthr },
        from: resolved.lthr + ' bpm', to: newLthr + ' bpm'
      });
    }

    actions.push({
      id: 'wait',
      label: 'Change nothing yet',
      detail: 'Keep the reading on record and repeat the check on another day. Nothing in the plan moves.',
      why: 'Almost always right after a single reading. Heat, fatigue, caffeine and a bad night all move heart rate by more than this difference.',
      apply: null
    });

    const strength = sum.confidence;
    const advice = strength === 'weak'
      ? (sum.n > 1
        ? 'Your ' + sum.n + ' readings disagree with each other by ' + Math.round(sum.spread) + ' s/km, which is more than the gap you are trying to measure. Something is varying between runs — heat, terrain, how fresh you were — so log a few more before moving anything.'
        : 'This is one reading. It is enough to raise the question and not enough to answer it: repeat the check on two or three other days, and act on the pattern rather than on today.')
      : strength === 'fair'
        ? 'Two readings that land within ' + Math.round(sum.spread) + ' s/km of each other. That is a real signal, though a third would make it hard to argue with.'
        : sum.n + ' readings agreeing to within ' + Math.round(sum.spread) + ' s/km. That is as good as this kind of field check gets — the difference is real, and acting on it is reasonable.';

    return {
      summary: sum, target, delta, verdict: rec.verdict, actions, advice,
      recommend: strength === 'weak' ? 'wait' : (actions[0] && actions[0].id) || 'wait'
    };
  }

  /* ------------------------------------------------------------------ *
   * Public: resolve the active zone set for the planner
   * ------------------------------------------------------------------ */
  const PACE_SOURCES = [
    { id: 'suggested', name: 'Suggested (recommended)', kind: 'curated', note: 'Each zone taken from the calculators built for that zone, documented per row.' },
    { id: 'average', name: 'Average of all models', kind: 'curated', note: 'Arithmetic mean of every model that produces a value for the zone.' },
    { id: 'vdot', name: 'VDOT (V.O2 / Daniels)', kind: 'model' },
    { id: 'mcmillan', name: 'McMillan', kind: 'model' },
    { id: 'tinman', name: 'Tinman (Tom Schwartz)', kind: 'model' },
    { id: 'hansons', name: 'Hansons / Luke Humphrey', kind: 'model' },
    { id: 'riegel', name: 'Riegel / RunnersCalc', kind: 'model' },
    { id: '8020', name: '80/20 Endurance', kind: 'model' },
    { id: 'cameron', name: 'Cameron', kind: 'model' },
    { id: 'manualk', name: 'Your own exponent (manual k)', kind: 'model', needsK: true, note: 'Available once you set an exponent yourself. Projects your race with the fatigue exponent you choose rather than one fitted to other runners.' },
    { id: 'tworace', name: 'Two-race model (your own exponent)', kind: 'model', needsRace2: true, note: 'Available once you enter a second race. Uses your own distance–time relationship rather than a generic exponent.' },
    { id: 'manual', name: 'Manual entry', kind: 'manual', note: 'Your own numbers, seeded from whichever source you had selected.' }
  ];
  const HR_SOURCES = [
    { id: 'suggested', name: 'Suggested (recommended)', kind: 'curated', note: 'Curated %LTHR bands per training zone, with a drift cap on each.' },
    { id: 'average', name: 'Average of all systems', kind: 'curated', note: 'Mean of the six published systems after mapping each training zone onto their zones.' },
    { id: 'friel-run', name: 'Joe Friel – Running', kind: 'system' },
    { id: 'friel-bike', name: 'Joe Friel – Cycling / multisport', kind: 'system' },
    { id: '8020', name: '80/20 Endurance', kind: 'system' },
    { id: 'coggan', name: 'Andy Coggan', kind: 'system' },
    { id: 'coros', name: 'COROS', kind: 'system' },
    { id: 'garmin', name: 'Garmin (%LTHR)', kind: 'system' },
    { id: 'karvonen', name: 'Karvonen (% heart-rate reserve)', kind: 'system', needsReserve: true, note: 'Available once you enter a resting and a maximum heart rate. The only system here anchored on heart-rate reserve rather than threshold, so it accounts for your resting heart rate.' },
    { id: 'manual', name: 'Manual entry', kind: 'manual', note: 'Your own bpm bands, seeded from whichever system you had selected.' }
  ];

  /* ------------------------------------------------------------------ *
   * Published Norwegian Singles paces (optional)
   *
   * By default the sub-T tiers here are a fraction of threshold speed. The
   * community guides to the singles method state them as race-pace
   * equivalents instead, which come out faster, most of all on the short
   * reps: 12–15 km pace sits at or just above a runner's hour pace. The short
   * reps and one-minute rests are what is meant to keep lactate down.
   *
   * Applies to the two singles methods only, so switching to another method
   * never carries these paces across.
   * ------------------------------------------------------------------ */
  const NSM = {
    METHODS: ['nsa_evergreen', 'nsa_pure'],
    PACES: { subt_short: [12000, 15000], subt_med: [20000, 21097.5], subt_long: [25000, 30000] },
    LABEL: { subt_short: '12–15 km race pace', subt_med: '20 km to half-marathon race pace', subt_long: '25–30 km race pace' },
    EASY_MAX: 0.70
  };
  function nsmPredict(computed, paceSource) {
    if (!computed || paceSource === 'manual') return null;
    const R = computed.results || {};
    const fn = (id) => (id === 'manualk' ? computed.manualK : id === 'tworace' ? computed.two : R[id]);
    const own = fn(paceSource);
    if (own && own.predict) return own.predict;
    const ids = paceSource === 'average' ? Object.keys(R) : SUGGEST_WEIGHTS.mp;
    const fs = ids.map(fn).filter((r) => r && !r.error && r.predict).map((r) => r.predict);
    return fs.length ? (m) => avg(fs.map((f) => f(m))) : null;
  }
  function nsmPaces(computed, paceSource) {
    const predict = nsmPredict(computed, paceSource);
    if (!predict) return null;
    const out = {};
    Object.keys(NSM.PACES).forEach((k) => {
      const p = NSM.PACES[k].map((m) => predict(m) / m * 1000);
      if (p.every((x) => isFinite(x) && x > 0)) out[k] = [Math.min(p[0], p[1]), Math.max(p[0], p[1])];
    });
    return Object.keys(out).length === 3 ? out : null;
  }

  function resolve(state) {
    const unit = state.unit || 'km';
    const lthr = Math.round(Number(state.lthr) || 178);
    const hrSets = buildHrSets(lthr, { maxHr: Number(state.maxHr) || null, restHr: Number(state.restHr) || null });

    let computed = null;
    let paceSets = { models: [], average: {}, suggested: {}, spread: {} };
    let raceOk = false;
    if (state.race && state.race.distance > 0 && state.race.time > 0) {
      try {
        computed = E.compute({
          distance: state.race.distance, time: state.race.time, sex: state.sex || 'm',
          lthr, thresholdPace: state.thresholdPace || null,
          race2: state.race2 && state.race2.distance > 0 && state.race2.time > 0 ? state.race2 : null,
          manualK: state.useManualK && isFinite(Number(state.manualK)) ? { k: Number(state.manualK) } : null
        });
        paceSets = buildPaceSets(computed, state);
        raceOk = paceSets.models.length > 0;
      } catch (err) { raceOk = false; }
    }

    // --- active pace set ---
    const paceSource = state.paceSource || 'suggested';
    let activePace = {};
    let paceLabel = 'Suggested';
    if (paceSource === 'manual' && state.manualPace) {
      activePace = {};
      ZONE_KEYS.forEach((k) => {
        const m = state.manualPace[k];
        if (m && m.fast && m.slow) activePace[k] = [Math.min(m.fast, m.slow), Math.max(m.fast, m.slow)];
      });
      /* Sets saved before the interval zone existed have no value for it. */
      if (!activePace.ivl && activePace.cv && activePace.vo2) {
        activePace.ivl = [0, 1].map((i) => activePace.vo2[i] + (activePace.cv[i] - activePace.vo2[i]) * 0.3);
      }
      paceLabel = 'Manual';
    } else if (raceOk) {
      if (paceSource === 'average') { activePace = paceSets.average; paceLabel = 'Average of all models'; }
      else if (paceSource === 'suggested') { activePace = paceSets.suggested; paceLabel = 'Suggested'; }
      else {
        const m = paceSets.models.find((x) => x.id === paceSource);
        if (m) { activePace = m.zones; paceLabel = m.name; }
        else { activePace = paceSets.suggested; paceLabel = 'Suggested'; }
      }
    }

    // published Norwegian Singles paces, when asked for
    const nsmWanted = state.nsaPaces === 'published' && NSM.METHODS.indexOf(state.methodId) >= 0;
    const nsm = { available: NSM.METHODS.indexOf(state.methodId) >= 0, paces: false, easyHr: false };
    if (nsmWanted && raceOk) {
      const pub = nsmPaces(computed, paceSource);
      if (pub) { activePace = Object.assign({}, activePace, pub); nsm.paces = true; paceLabel += ' + published NSM sub-T'; }
    }

    // weather / heat de-rating: paces only, HR caps untouched
    const wx = WEATHER.find((w) => w.id === (state.weather || 'ideal')) || WEATHER[0];
    const derated = {};
    Object.keys(activePace).forEach((k) => {
      const z = activePace[k];
      derated[k] = wx.factor === 1 ? z.slice() : [z[0] * wx.factor, z[1] * wx.factor];
    });

    // --- active HR set ---
    const hrSource = state.hrSource || 'suggested';
    let activeHr = {};
    let hrLabel = 'Suggested';
    if (hrSource === 'manual' && state.manualHr) {
      ZONE_KEYS.forEach((k) => {
        const m = state.manualHr[k];
        if (m && m.min && m.max) activeHr[k] = { min: m.min, max: m.max, cap: m.cap || m.max, srcZone: 'manual' };
      });
      hrLabel = 'Manual';
    } else if (hrSource === 'average') { activeHr = hrSets.average; hrLabel = 'Average of all systems'; }
    else if (hrSource === 'suggested') { activeHr = hrSets.suggested; hrLabel = 'Suggested'; }
    else {
      const s = hrSets.systems.find((x) => x.id === hrSource);
      if (s) { activeHr = s.training; hrLabel = s.name; }
      else { activeHr = hrSets.suggested; hrLabel = 'Suggested'; }
    }

    /* The published easy limit is 70% of maximum heart rate. It needs a real
     * maximum, so without one the usual band stays. */
    const maxHr = Number(state.maxHr) || 0;
    if (nsmWanted && maxHr > 0 && hrSource !== 'manual' && activeHr.easy) {
      const top = Math.round(maxHr * NSM.EASY_MAX);
      const limit = (z) => (z ? Object.assign({}, z, { min: Math.min(z.min, top - 10), max: Math.min(z.max, top), cap: top }) : z);
      if (activeHr.easy.cap == null || top < activeHr.easy.cap) {
        activeHr = Object.assign({}, activeHr, { easy: limit(activeHr.easy), recovery: limit(activeHr.recovery) });
        nsm.easyHr = true;
      }
    }

    // --- merged zone table used everywhere downstream ---
    const zones = {};
    ZONE_META.forEach((meta) => {
      zones[meta.key] = {
        key: meta.key, label: meta.label, short: meta.short, color: meta.color,
        role: meta.role, lactate: meta.lactate,
        pace: derated[meta.key] || null,
        paceRaw: activePace[meta.key] || null,
        hr: activeHr[meta.key] || null,
        suggestNote: SUGGEST_NOTE[meta.key] || null,
        nativeIn: paceSets.models.filter((m) => m.native && m.native[meta.key]).map((m) => m.short),
        spread: paceSets.spread[meta.key] || null
      };
      if (nsm.paces && NSM.PACES[meta.key]) {
        zones[meta.key].suggestNote = 'Published Norwegian Singles pace: ' + NSM.LABEL[meta.key] + '. Start at the slower end.';
        zones[meta.key].role = zones[meta.key].role.replace('still strictly under LT2', 'close to LT2 pace, so keep the reps short and the heart-rate cap firm');
      }
    });

    /* Race paces, for sessions prescribed at the pace of a stated distance.
     * Kept off the enumerable zone list: these are not training zones. With
     * manual paces there is no prediction, so the nearest zones stand in. */
    const raceFn = nsmPredict(raceOk ? computed : null, paceSource);
    const stand = { 800: ['rep', 0.92], 1500: ['rep', 1], 3000: ['vo2', 1.01], 5000: ['ivl', 1.02], 10000: ['cv', 1.01], 21097.5: ['lt2', 1.015], 42195: ['mp', 1] };
    Object.defineProperty(zones, 'racePace', {
      enumerable: false,
      value: (metres) => {
        let mid = raceFn ? raceFn(metres) / metres * 1000 * wx.factor : null;
        if (!mid || !isFinite(mid)) {
          const f = stand[metres];
          const z = f && zones[f[0]] && zones[f[0]].pace;
          mid = z ? (z[0] + z[1]) / 2 * f[1] : null;
        }
        return mid ? [mid * 0.99, mid * 1.01] : null;
      }
    });

    const twoRace = (computed && computed.two && paceSets.models.some((m) => m.id === 'tworace'))
      ? {
        metrics: paceSets.models.find((m) => m.id === 'tworace').metrics,
        warnings: twoRaceWarnings(state.race, state.race2, computed.two.metrics.k, computed.two.metrics.dprime),
        races: computed.two.races || null
      }
      : null;

    return {
      unit, lthr, raceOk, twoRace, computed,
      paceSets, hrSets, zones,
      paceSource, paceLabel, hrSource, hrLabel,
      weather: wx, nsm,
      meta: ZONE_META, keys: ZONE_KEYS
    };
  }

  const WEATHER = [
    { id: 'ideal', label: 'Cool / ideal (< 18 °C)', factor: 1.0, note: 'Pace targets as calculated.' },
    { id: 'mild', label: 'Mild (18–22 °C)', factor: 1.015, note: 'Paces eased ~1.5%; HR caps unchanged.' },
    { id: 'warm', label: 'Warm (23–27 °C)', factor: 1.035, note: 'Paces eased ~3.5% for thermal drift; hold the HR caps, not the pace.' },
    { id: 'hot', label: 'Hot & humid (28–31 °C)', factor: 1.06, note: 'Paces eased ~6%. In high humidity trust the HR cap and RPE over the watch.' },
    { id: 'extreme', label: 'Very hot & humid (32 °C+)', factor: 1.085, note: 'Paces eased ~8.5%. Consider moving quality to dawn, or splitting it.' }
  ];

  /* seed helpers for the manual editors */
  function seedPace(resolved) {
    const out = {};
    resolved.keys.forEach((k) => {
      const z = resolved.zones[k].paceRaw;
      if (z) out[k] = { fast: Math.round(z[0]), slow: Math.round(z[1]) };
    });
    return out;
  }
  function seedHr(resolved) {
    const out = {};
    resolved.keys.forEach((k) => {
      const z = resolved.zones[k].hr;
      if (z) out[k] = { min: z.min, max: z.max, cap: z.cap || z.max };
    });
    return out;
  }

  const API = {
    ZONE_META, ZONE_KEYS, zoneMeta, SPEED_FRACTION, HR_MAP, SUGGEST_NOTE,
    PACE_SOURCES, HR_SOURCES, WEATHER, NSM, nsmPaces,
    spreadFactor, ladder, reconcile, suggest, solveRaceTimeFor, solveLthrFor, summariseChecks, twoRaceResult, manualKResult, manualKWarnings, twoRaceWarnings, distanceForTime, deriveModelZones, buildPaceSets, buildHrSets, resolve, seedPace, seedHr
  };
  root.Zones = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
