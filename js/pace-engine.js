/*
 * Multi-model pace & heart-rate engine (no DOM; runs in the browser and in Node).
 * Carried over from PacePro, where each model was verified against its official
 * calculator. Paces are seconds per kilometre, times seconds, distances metres.
 */
(function (root) {
  'use strict';
  const MILE = 1609.344;
  const MARATHON = 42195;
  const HALF = 21097.5;

  // Standard output distances used by every calculator tab and the overall comparison
  const STD = [
    { k: '800', m: 800, label: '800 m' },
    { k: '1500', m: 1500, label: '1500 m' },
    { k: 'mile', m: MILE, label: '1 mile' },
    { k: '3k', m: 3000, label: '3 km' },
    { k: '2mi', m: 2 * MILE, label: '2 miles' },
    { k: '5k', m: 5000, label: '5 km' },
    { k: '8k', m: 8000, label: '8 km' },
    { k: '10k', m: 10000, label: '10 km' },
    { k: '12k', m: 12000, label: '12 km' },
    { k: '15k', m: 15000, label: '15 km' },
    { k: '10mi', m: 10 * MILE, label: '10 miles' },
    { k: '20k', m: 20000, label: '20 km' },
    { k: 'hm', m: HALF, label: 'Half marathon' },
    { k: '25k', m: 25000, label: '25 km' },
    { k: '30k', m: 30000, label: '30 km' },
    { k: 'm', m: MARATHON, label: 'Marathon' },
    { k: '50k', m: 50000, label: '50 km' }
  ];

  // Distances offered on the input screen
  const INPUT_DIST = [
    { k: '400', m: 400, label: '400 m' },
    { k: '800', m: 800, label: '800 m' },
    { k: '1000', m: 1000, label: '1000 m' },
    { k: '1500', m: 1500, label: '1500 m' },
    { k: '1600', m: 1600, label: '1600 m' },
    { k: 'mile', m: MILE, label: '1 mile' },
    { k: '2000', m: 2000, label: '2000 m' },
    { k: '3k', m: 3000, label: '3 km' },
    { k: '3200', m: 3200, label: '3200 m' },
    { k: '2mi', m: 2 * MILE, label: '2 miles' },
    { k: '4k', m: 4000, label: '4 km' },
    { k: '5k', m: 5000, label: '5 km' },
    { k: '5mi', m: 5 * MILE, label: '5 miles' },
    { k: '8k', m: 8000, label: '8 km' },
    { k: '10k', m: 10000, label: '10 km' },
    { k: '12k', m: 12000, label: '12 km' },
    { k: '15k', m: 15000, label: '15 km' },
    { k: '10mi', m: 10 * MILE, label: '10 miles' },
    { k: '20k', m: 20000, label: '20 km' },
    { k: 'hm', m: HALF, label: 'Half marathon' },
    { k: '25k', m: 25000, label: '25 km' },
    { k: '30k', m: 30000, label: '30 km' },
    { k: 'm', m: MARATHON, label: 'Marathon' },
    { k: '50k', m: 50000, label: '50 km' },
    { k: 'custom', m: 0, label: 'Custom distance…' }
  ];

  // Pace categories compared in the Overall tab
  const CATS = [
    { k: 'recovery', label: 'Recovery' },
    { k: 'easy', label: 'Easy / aerobic' },
    { k: 'long', label: 'Long run' },
    { k: 'marathon', label: 'Marathon pace' },
    { k: 'threshold', label: 'Threshold / LT' },
    { k: 'cv', label: 'Critical velocity (CV)' },
    { k: 'interval', label: 'Interval / VO₂max' },
    { k: 'repetition', label: 'Repetition / speed' }
  ];

  // ---------------- helpers ----------------
  const paceOf = (d, t) => t / d * 1000;            // s/km
  const lerp = (a, b, f) => a + (b - a) * f;
  const avg = arr => arr.reduce((s, x) => s + x, 0) / arr.length;
  const range = (a, b) => [Math.min(a, b), Math.max(a, b)]; // [fast, slow]
  const one = v => [v, v];
  const perMileToKm = s => s / MILE * 1000;          // seconds per mile offset -> per km

  function bisect(f, lo, hi, target, iters) {
    // f increasing; find x in [lo,hi] with f(x)=target
    for (let i = 0; i < (iters || 80); i++) {
      const mid = (lo + hi) / 2;
      if (f(mid) < target) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  }

  // distance you could race in `dur` seconds, given a prediction function
  function distForDuration(predict, dur) {
    return bisect(predict, 50, 400000, dur, 70);
  }
  function paceForDuration(predict, dur) {
    const d = distForDuration(predict, dur);
    return dur / d * 1000;
  }

  // Critical speed from predicted performances lasting ~2–20 min (Jones/Vanhatalo; runningwritings.com method)
  function criticalSpeed(predict) {
    const cands = [800, 1000, 1200, 1500, MILE, 2000, 3000, 2 * MILE, 4000, 5000];
    let pts = cands.map(d => ({ d, t: predict(d) })).filter(p => p.t >= 120 && p.t <= 1200);
    if (pts.length < 2) pts = [1500, 3000, 5000].map(d => ({ d, t: predict(d) }));
    const n = pts.length, sx = pts.reduce((s, p) => s + p.d, 0), sy = pts.reduce((s, p) => s + p.t, 0);
    const sxx = pts.reduce((s, p) => s + p.d * p.d, 0), sxy = pts.reduce((s, p) => s + p.d * p.t, 0);
    const m = (n * sxy - sx * sy) / (n * sxx - sx * sx);
    const b = (sy - m * sx) / n;
    const cs = 1 / m;                 // m/s
    const dprime = -b * cs;           // m
    return { cs, dprime, pace: 1000 / cs, from: pts.map(p => p.d) };
  }

  // ---------------- 1) VDOT – V.O2 (Daniels & Gilbert), ported from vdoto2.com ----------------
  const VDOT = {
    SLOW: 39,
    vo2: v => 0.182258 * v + 0.000104 * v * v - 4.6,
    pct: t => 0.8 + 0.298956 * Math.exp(-0.193261 * t) + 0.189439 * Math.exp(-0.012778 * t),
    speedParam(d, t) {
      if (d >= 1200) return d / t;
      if (d > 800) { const i = 1600 / d, r = (1600 - d) / 800, u = i + 0.1 * r, f = t * u; return 1600 / f; }
      const i = 800 / d, r = i * 2.1, u = t * r; return 1600 / u;
    },
    vdot(d, sec) { const t = sec / 60; return VDOT.vo2(VDOT.speedParam(d, t)) / VDOT.pct(t); },
    vel: vo2 => 29.54 + 5.000663 * vo2 - 0.007546 * vo2 * vo2, // m/min
    predict(n, d) { // seconds
      let i = d / (4 * n);
      for (let f = 0; f < 3; f++) {
        const e = Math.exp(-0.193261 * i);
        const r = 0.298956 * e + Math.exp(-0.012778 * i) * 0.189439 + 0.8;
        const o = Math.pow(n * r, 2) * -0.0075 + n * r * 5.000663 + 29.54;
        const c = 0.298956 * e * 0.19326;
        const s = c - Math.exp(-0.012778 * i) * 0.189439 * -0.012778;
        const l = r * s * n * -0.007546 * 3;
        const a = s * n * 5.000663 + l;
        const v = d * a / Math.pow(o, 2) + 1;
        const y = i - d / o;
        i = i - y / v;
      }
      const h = d / i, u = d / h;
      if (d >= 1200) return u * 60;
      const w = VDOT.speedParam(d, u), b = h / w;
      return u / b * 60;
    },
    srv: n => n * 2 / 3 + 13,
    isSlow: n => n > 0 && n < VDOT.SLOW,
    effort: (n, pct) => 1000 / VDOT.vel(n * pct) * 60,     // s/km
    easy(n, slowEnd) { if (VDOT.isSlow(n)) n = VDOT.srv(n); return VDOT.effort(n, slowEnd ? 0.62 : 0.7); },
    threshold(n) { if (VDOT.isSlow(n)) n = (VDOT.srv(n) + n) / 2; return VDOT.effort(n, 0.88); },
    interval(n) { if (VDOT.isSlow(n)) n = VDOT.srv(n); return VDOT.effort(n, 0.975); },
    rep(n) { return VDOT.interval(n) - 1000 / 400 * 6; },
    fastRep(n) { return VDOT.rep(n) - 1000 / 200 * 4; },
    marathon(n) { return paceOf(MARATHON, VDOT.predict(n, MARATHON)); }
  };

  function calcVDOT(race) {
    const n = VDOT.vdot(race.m, race.t);
    const predict = d => VDOT.predict(n, d);
    const E = range(VDOT.easy(n, false), VDOT.easy(n, true));
    const M = VDOT.marathon(n), T = VDOT.threshold(n), I = VDOT.interval(n), R = VDOT.rep(n), FR = VDOT.fastRep(n);
    const vvo2 = 1000 / VDOT.vel(n) * 60;
    const cvEst = paceForDuration(predict, 1800);
    const cs = criticalSpeed(predict);
    const splits = [200, 400, 800, 1000, 1200, MILE];
    const tp = [
      ['Easy (E)', E, 'Easy runs, long runs, recovery; 59–74% VO₂max (V.O2 uses 62–70%)'],
      ['Marathon (M)', one(M), 'Predicted marathon race pace'],
      ['Threshold (T)', one(T), '≈88% VDOT; comfortably hard, ~1 h race effort'],
      ['Interval (I)', one(I), '97.5% VDOT; 3–5 min reps'],
      ['Repetition (R)', one(R), 'I pace − 6 s per 400 m'],
      ['Fast reps (FR)', one(FR), 'R pace − 4 s per 200 m']
    ];
    return {
      id: 'vdot', predict,
      metrics: { vdot: n, vvo2, lt: T, cv: cvEst, cvEst: true, cs: cs.cs, dprime: cs.dprime, csFrom: cs.from },
      paces: { recovery: null, easy: E, long: E, marathon: one(M), threshold: one(T), cv: one(cvEst), interval: one(I), repetition: one(R) },
      est: { cv: true },
      sections: [
        { title: 'Fitness', kv: [
          ['VDOT', { n: n, d: 1 }],
          ['vVO₂max pace (100% VDOT)', { p: vvo2 }],
          ['Critical speed (est.)', { sp: cs.cs }],
          ['D′ (anaerobic distance)', { n: cs.dprime, d: 0, u: 'm' }],
          ['Critical velocity (≈30-min race pace, est.)', { p: cvEst }]
        ], note: VDOT.isSlow(n) ? 'VDOT below 39: V.O2 applies its slower-runner adjustment (SR-VDOT = VDOT×2/3+13) to E, T and I paces, exactly as the official calculator does.' : null },
        { title: 'Training paces', cols: ['Type', 'Pace'].concat(splits.map(s => s === MILE ? 'Mile' : s + ' m')),
          rows: tp.map(r => [r[0], { pr: r[1] }].concat(splits.map(s => r[1][0] === r[1][1] ? { tm: r[1][0] * s / 1000, dec: s <= 400 } : { tr: [r[1][0] * s / 1000, r[1][1] * s / 1000] }))),
          note: 'Splits are the pace applied to each rep distance.' },
        { title: 'Equivalent race performances', races: true }
      ]
    };
  }

  // ---------------- 2) McMillan (interpolated from reference table) ----------------
  const MC = {
    rowTime(row, d) {
      const D = root.MCM_DIST, R = row.races;
      let i = 0;
      if (d <= D[0]) i = 0; else if (d >= D[D.length - 1]) i = D.length - 2;
      else { while (!(d >= D[i] && d <= D[i + 1])) i++; }
      const x0 = Math.log(D[i]), x1 = Math.log(D[i + 1]);
      const y0 = Math.log(R[i]), y1 = Math.log(R[i + 1]);
      return Math.exp(lerp(y0, y1, (Math.log(d) - x0) / (x1 - x0)));
    },
    // interpolate any numeric row property at fitness level L (5K seconds)
    atLevel(L, getter) {
      const rows = root.MCM_ROWS;
      if (L <= rows[0].t5) return getter(rows[0]) * (L / rows[0].t5);
      const last = rows[rows.length - 1];
      if (L >= last.t5) return getter(last) * (L / last.t5);
      let i = 0; while (!(L >= rows[i].t5 && L <= rows[i + 1].t5)) i++;
      const f = (Math.log(L) - Math.log(rows[i].t5)) / (Math.log(rows[i + 1].t5) - Math.log(rows[i].t5));
      return Math.exp(lerp(Math.log(getter(rows[i])), Math.log(getter(rows[i + 1])), f));
    },
    time(L, d) { return MC.atLevel(L, r => MC.rowTime(r, d)); },
    tp(L, idx) { return MC.atLevel(L, r => r.tp[idx]); },
    level(d, t) { return bisect(L => MC.time(L, d), 200, 30000, t, 70); }
  };

  function calcMcMillan(race) {
    const L = MC.level(race.m, race.t);
    const predict = d => MC.time(L, d);
    const tp = i => MC.tp(L, i);
    const vLT = tp(0), CV = tp(1), vvo2 = tp(2);
    const rec = [tp(3), tp(4)], long = [tp(5), tp(6)], easy = [tp(7), tp(8)];
    const bakken = [tp(9), tp(10)], steady = [tp(11), tp(12)], tempo = [tp(13), tp(14)], tint = [tp(15), tp(16)], cruise = [tp(17), tp(18)];
    const M = paceOf(MARATHON, predict(MARATHON));
    const cs = criticalSpeed(predict);
    const outOfRange = L < root.MCM_ROWS[0].t5 * 0.98 || L > root.MCM_ROWS[root.MCM_ROWS.length - 1].t5 * 1.02;
    return {
      id: 'mcmillan', predict,
      metrics: { vvo2, lt: vLT, cv: CV, cs: cs.cs, dprime: cs.dprime, csFrom: cs.from, level5k: L },
      paces: { recovery: rec, easy, long, marathon: one(M), threshold: one(vLT), cv: one(CV), interval: one(vvo2), repetition: null },
      sections: [
        { title: 'Specialty paces', kv: [
          ['Threshold pace (vLT)', { p: vLT }],
          ['Critical velocity pace (CV)', { p: CV }],
          ['VO₂max pace (vVO₂max)', { p: vvo2 }],
          ['Critical speed (est. from race times)', { sp: cs.cs }],
          ['D′ (anaerobic distance)', { n: cs.dprime, d: 0, u: 'm' }]
        ], note: outOfRange ? 'This performance is outside the sampled McMillan range (5K 12:30–50:00), so values are extrapolated.' : null },
        { title: 'Endurance paces', rows: [['Recovery jogs', { pr: rec }], ['Long runs', { pr: long }], ['Easy runs', { pr: easy }]], cols: ['Type', 'Pace'] },
        { title: 'Stamina paces', rows: [['Bakken / Norwegian', { pr: bakken }], ['Steady-state runs', { pr: steady }], ['Tempo runs', { pr: tempo }], ['Tempo intervals', { pr: tint }], ['Cruise intervals', { pr: cruise }]], cols: ['Type', 'Pace'] },
        { title: 'Equivalent race times', races: true }
      ]
    };
  }

  // ---------------- 3) Tinman (Tom Schwartz), ported from finalsurge.com ----------------
  const TIN = {
    params(km, sec, female) {
      let n;
      if (km >= 3) n = 0.00020960050866 * Math.pow(1000 * km, 1.05794632923601);
      else if (km >= 0.8) { const o = km / 3; n = -1.9322997266 * Math.pow(o, 4) + 4.545124741 * Math.pow(o, 3) - 3.6776695099 * Math.pow(o, 2) + 2.2510185164 * o - 0.1861740208; }
      else { const m = km / 3; n = -3.0124583021 * Math.pow(m, 3) + 2.2687044727 * Math.pow(m, 2) + 0.4521524043 * m + 0.0042132813; }
      const d = sec / n, h = d / 60;
      const v = d / 3 * (-0.0528490338 * Math.log(h) + 1.10283947123919);
      const f = 1000 / (v / 60);
      const vo2 = 1.135e-7 * Math.pow(f, 3) + 0.19 * f + 2.2;
      return { time3k: d, voMaxKm: v, voMaxMile: MILE / 1000 * v, vo2, rating: female ? 1.133 * vo2 * 0.01129 : 0.01129 * vo2 };
    },
    raceFactor(e) {
      const r = e / 3000;
      if (e <= 1500 || e === 3000) return -4.16259 * Math.pow(r, 6) + 7.39963 * Math.pow(r, 5) - 1.8619 * Math.pow(r, 4) - 3.17729 * Math.pow(r, 3) + 2.35405 * Math.pow(r, 2) + 0.44362 * r + 0.00448;
      if (e <= 2400) return 1.0667 * r - 0.0667;
      return 0.00020960050866 * Math.pow(e, 1.05794632923);
    },
    zones: [
      ['Recovery', 0.5, 0.55], ['Easy', 0.575, 0.625], ['Moderate', 0.65, 0.7], ['Tempo', 0.75, 0.8],
      ['MLSS / Threshold', 0.825, 0.855], ['CV', 0.875, 0.9], ['Aerobic power', 0.925, 0.955], ['VO₂max', 0.975, 1.0],
      ['Mixed zone', 1.05, 1.1], ['Anaerobic capacity', 1.15, 1.2], ['Anaerobic power', 1.25, 1.3],
      ['Speed endurance', 1.35, 1.4], ['Speed', 1.45, 1.5]
    ]
  };

  function calcTinman(race, opts) {
    const P = TIN.params(race.m / 1000, race.t, opts.female);
    const predict = d => TIN.raceFactor(d) * P.time3k;
    const z = (lo, hi) => [P.voMaxKm / Math.pow(hi, 0.7931), P.voMaxKm / Math.pow(lo, 0.7931)]; // [fast, slow]
    const Z = {}; TIN.zones.forEach(t => { Z[t[0]] = z(t[1], t[2]); });
    const cv = Z['CV'];
    const cs = criticalSpeed(predict);
    const M = paceOf(MARATHON, predict(MARATHON));
    const splitD = [200, 400, 800, 1000, MILE];
    return {
      id: 'tinman', predict,
      metrics: { vvo2: P.voMaxKm, lt: avg(Z['MLSS / Threshold']), cv: avg(cv), cs: cs.cs, dprime: cs.dprime, csFrom: cs.from, tinVO2: P.vo2, rating: P.rating },
      paces: { recovery: Z['Recovery'], easy: Z['Easy'], long: Z['Moderate'], marathon: one(M), threshold: Z['MLSS / Threshold'], cv, interval: Z['VO₂max'], repetition: Z['Mixed zone'] },
      sections: [
        { title: 'Race information', kv: [
          ['Performance rating (' + (opts.female ? 'female' : 'male') + ')', { n: P.rating * 100, d: 1, u: '%' }],
          ['VO₂ demand at vVO₂max', { n: P.vo2, d: 1, u: 'ml/kg/min' }],
          ['vVO₂max pace', { p: P.voMaxKm }],
          ['Equivalent 3 km time', { tm: P.time3k }],
          ['Critical velocity (CV, 87.5–90% vVO₂max)', { pr: cv }],
          ['Critical speed (est. from race times)', { sp: cs.cs }],
          ['D′ (anaerobic distance)', { n: cs.dprime, d: 0, u: 'm' }]
        ] },
        { title: 'Training paces by intensity', cols: ['Intensity', '% vVO₂max', 'Pace'].concat(splitD.map(s => s === MILE ? 'Mile' : s + ' m')),
          rows: TIN.zones.map(t => {
            const pr = Z[t[0]];
            return [t[0], (t[1] * 100).toFixed(1).replace('.0', '') + '–' + (t[2] * 100).toFixed(1).replace('.0', '') + '%', { pr }]
              .concat(splitD.map(s => { if (t[0] === 'Anaerobic capacity' && s >= 1000) return '–'; if ((t[0] === 'Anaerobic power' || t[0] === 'Speed endurance' || t[0] === 'Speed') && s >= 800) return '–'; return { tr: [pr[0] * s / 1000, pr[1] * s / 1000], dec: s <= 400 }; }));
          }),
          note: 'Pace = vVO₂max pace ÷ intensity^0.7931 (Tinman formula). Very short/fast intensities are only shown for short reps, as in the original.' },
        { title: 'Equivalent race times', races: true }
      ]
    };
  }

  // ---------------- 4) Hansons (Luke Humphrey) ----------------
  const HAN = { k: d => (d <= 3000.5 ? 1.08 : d < 4000 ? 1.07 : 1.06) };
  function calcHansons(race) {
    // Hansons truncates (floors) its times and paces to whole seconds
    const predict = d => Math.floor(race.t * Math.pow(d / race.m, HAN.k(d)));
    const pace = d => race.t * Math.pow(d / race.m, HAN.k(d)) / d * 1000;
    const MP = pace(MARATHON), mi = s => perMileToKm(s), F = Math.floor;
    const easy = [F(MP + mi(90)), F(MP + mi(150))], moderate = [F(MP + mi(60)), F(MP + mi(120))], long = [F(MP + mi(30)), F(MP + mi(120))];
    const speed = [F(pace(5000)), F(pace(10000))], vo2 = [F(pace(3000)), F(pace(5000))], lt = [F(pace(10000)), F(pace(20000))];
    const strength = F(MP - mi(10)), hmt = F(pace(HALF)), strides = [F(pace(MILE) - mi(30)), F(pace(MILE))];
    const cvEst = paceForDuration(predict, 1800);
    const cs = criticalSpeed(predict);
    const rows = [
      ['Easy', easy, 'MP + 1:30 to 2:30 /mi'], ['Moderate', moderate, 'MP + 1:00 to 2:00 /mi'], ['Long runs', long, 'MP + 0:30 to 2:00 /mi'],
      ['Speed workouts', speed, '5K to 10K pace'], ['VO₂max workouts', vo2, '3K to 5K pace'], ['Lactate threshold', lt, '10K to 20K pace'],
      ['Strength workouts', one(strength), 'MP − 10 s/mi'], ['Half-marathon tempos', one(hmt), 'HM pace'], ['Marathon tempos', one(MP), 'Marathon pace'],
      ['Strides', strides, 'Mile pace − 30 s/mi to mile pace']
    ];
    return {
      id: 'hansons', predict,
      metrics: { lt: avg(lt), cv: cvEst, cvEst: true, cs: cs.cs, dprime: cs.dprime, csFrom: cs.from, vvo2: paceForDuration(predict, 600), vvo2Est: true },
      paces: { recovery: null, easy, long, marathon: one(MP), threshold: lt, cv: one(cvEst), interval: vo2, repetition: strides },
      est: { cv: true },
      sections: [
        { title: 'Training paces', cols: ['Workout type', 'Pace', 'Rule'], rows: rows.map(r => [r[0], { pr: r[1] }, r[2]]) },
        { title: 'Derived metrics', kv: [
          ['Critical velocity (≈30-min race pace, est.)', { p: cvEst }],
          ['Critical speed (est. from race times)', { sp: cs.cs }],
          ['D′ (anaerobic distance)', { n: cs.dprime, d: 0, u: 'm' }]
        ] },
        { title: 'Equivalent race performances', races: true, note: 'Hansons scales your time with Riegel-style exponents: 1.08 up to 3 km, 1.07 for 2 miles, 1.06 for 4 km and longer.' }
      ]
    };
  }

  // ---------------- 5) RunnersCalc (Riegel 1.06) + Pfitzinger LT ----------------
  function calcRiegel(race) {
    const predict = d => race.t * Math.pow(d / race.m, 1.06);
    const pace = d => paceOf(d, predict(d));
    const p5 = pace(5000), MP = pace(MARATHON);
    const ltRC = [p5 + perMileToKm(15), p5 + perMileToKm(35)];
    const ltPf = [pace(15000), pace(HALF)];
    const longPf = [MP * 1.1, MP * 1.2];
    const vo2Pf = [pace(3000), pace(5000)];
    const cvEst = paceForDuration(predict, 1800);
    const cs = criticalSpeed(predict);
    return {
      id: 'riegel', predict,
      metrics: { lt: avg(ltRC), cv: cvEst, cvEst: true, cs: cs.cs, dprime: cs.dprime, csFrom: cs.from, vvo2: paceForDuration(predict, 600), vvo2Est: true },
      paces: { recovery: null, easy: null, long: longPf, marathon: one(MP), threshold: ltRC, cv: one(cvEst), interval: vo2Pf, repetition: null },
      est: { cv: true },
      sections: [
        { title: 'Lactate threshold (RunnersCalc / Pfitzinger)', kv: [
          ['LT pace — RunnersCalc (5K pace + 15–35 s/mi)', { pr: ltRC }],
          ['LT pace — Pfitzinger (15K to half-marathon pace)', { pr: ltPf }]
        ] },
        { title: 'Pfitzinger-style training paces', cols: ['Type', 'Pace', 'Rule'], rows: [
          ['Marathon pace', { pr: one(MP) }, 'Riegel marathon prediction'],
          ['Long run', { pr: longPf }, '10–20% slower than marathon pace'],
          ['VO₂max intervals', { pr: vo2Pf }, '3K to 5K race pace']
        ] },
        { title: 'Derived metrics', kv: [
          ['Critical velocity (≈30-min race pace, est.)', { p: cvEst }],
          ['Critical speed (est. from race times)', { sp: cs.cs }],
          ['D′ (anaerobic distance)', { n: cs.dprime, d: 0, u: 'm' }]
        ] },
        { title: 'Predicted race times (T₂ = T₁ × (D₂/D₁)^1.06)', races: true, note: 'RunnersCalc notes Riegel is most accurate from 1 mile to the half marathon and tends to be optimistic beyond.' }
      ]
    };
  }

  // ---------------- 6) 80/20 Endurance (Fitzgerald & Warden) ----------------
  const E8020 = {
    // threshold pace (min per mile) = race time (min) × factor; ported from 8020endurance.com
    bands: {
      mile: { m: MILE, label: 'Mile', above: 1.15, bands: [[10, 1.153333333], [9, 1.157407407], [8, 1.1625], [7, 1.173809524], [6, 1.188888889], [5, 1.203333333]], fallback: 1.22 },
      '5k': { m: 5000, label: '5K', above: 0.331, bands: [[35, 0.332380952], [30, 0.333888889], [25, 0.337333333], [20, 0.345], [18, 0.346296296], [17, 0.348039216]], fallback: 0.35 },
      '10k': { m: 10000, label: '10K', above: 0.16, bands: [[60, 0.160833333], [55, 0.161818182], [50, 0.163], [45, 0.164814815], [40, 0.165833333], [35, 0.167142857], [30, 0.169444444]], fallback: 0.17 },
      hm: { m: HALF, label: 'Half marathon', above: 0.0715, bands: [[165, 0.071717172], [150, 0.071888889], [135, 0.072098765], [120, 0.072916667], [105, 0.073492063], [90, 0.074444444], [75, 0.075333333]], fallback: 0.076 },
      m: { m: MARATHON, label: 'Marathon', above: 0.034, bands: [[300, 0.034222222], [285, 0.034269006], [270, 0.034382716], [255, 0.034509804], [240, 0.034722222], [225, 0.034962963], [210, 0.03515873], [195, 0.035384615], [180, 0.035555556], [165, 0.035656566], [150, 0.035777778], [135, 0.036049383]], fallback: 0.037 }
    },
    factor(t, min) {
      if (min > t.bands[0][0]) return t.above;
      for (let a = 0; a < t.bands.length; a++) {
        const lim = t.bands[a][0], next = a + 1 < t.bands.length ? t.bands[a + 1][0] : -Infinity;
        if (min > next && min <= lim) return t.bands[a][1];
      }
      return t.fallback;
    },
    paceZones: [['1', 0.6, 0.76], ['2', 0.76, 0.87], ['X', 0.87, 0.93], ['3', 0.93, 1.0], ['Y', 1.0, 1.02], ['4', 1.02, 1.15], ['5', 1.15, null]]
  };

  function calc8020(race, opts) {
    // pick the supported race distance; convert other distances with the VDOT equivalence
    let key = null;
    for (const k in E8020.bands) if (Math.abs(E8020.bands[k].m - race.m) / race.m < 0.01) key = k;
    let srcT = race.t, converted = false;
    if (!key) {
      let best = null;
      for (const k in E8020.bands) { const diff = Math.abs(Math.log(E8020.bands[k].m / race.m)); if (!best || diff < best.diff) best = { k, diff }; }
      key = best.k; converted = true;
      srcT = VDOT.predict(VDOT.vdot(race.m, race.t), E8020.bands[key].m);
    }
    const band = E8020.bands[key];
    const min = srcT / 60;
    const thrMile = min * E8020.factor(band, min) * 60;     // s per mile
    let thr = thrMile / MILE * 1000;                         // s per km
    const fromRace = thr;
    if (opts.thresholdPace) thr = opts.thresholdPace;
    const zones = E8020.paceZones.map(z => ({ name: 'Zone ' + z[0], pct: z[2] ? Math.round(z[1] * 100) + '–' + Math.round(z[2] * 100) + '%' : '>' + Math.round(z[1] * 100) + '%', pr: z[2] ? [thr / z[2], thr / z[1]] : [null, thr / z[1]] }));
    const Z = {}; zones.forEach(z => { Z[z.name] = z.pr; });
    const sections = [
      { title: 'Threshold pace', kv: [
        ['Threshold pace' + (opts.thresholdPace ? ' (your override)' : ''), { p: thr }],
        ['Derived from', converted ? band.label + ' equivalent (' + fmtClock(srcT) + ', converted with VDOT)' : band.label + ' race time'],
        opts.thresholdPace ? ['Race-derived threshold (not used)', { p: fromRace }] : null
      ].filter(Boolean), note: '80/20 derives threshold pace from a mile, 5K, 10K, half or full marathon time. Other distances are first converted to the nearest of these.' },
      { title: 'Run pace zones (% of threshold speed)', cols: ['Zone', '% threshold speed', 'Pace'], rows: zones.map(z => [z.name, z.pct, z.pr[0] == null ? { pmax: z.pr[1] } : { pr: z.pr }]),
        note: '≈80% of training time in Zones 1–2, the rest in Zones 3–5. Zones X and Y are the in-between intensities to avoid.' }
    ];
    if (opts.lthr) {
      const sys = HR.systems.find(s => s.id === '8020');
      sections.push({ title: 'Heart-rate zones (% of LTHR = ' + opts.lthr + ' bpm)', cols: ['Zone', '% LTHR', 'Heart rate'], rows: HR.zonesFor(sys, opts.lthr).map(z => [z.name, z.pctLabel, z.bpmLabel]) });
    } else sections.push({ title: 'Heart-rate zones', note: 'Enter your LTHR on the Input tab to see 80/20 heart-rate zones.' });
    return {
      id: '8020', predict: null,
      metrics: { lt: thr },
      paces: { recovery: Z['Zone 1'], easy: Z['Zone 2'], long: Z['Zone 2'], marathon: null, threshold: one(thr), cv: null, interval: Z['Zone 4'], repetition: null },
      sections
    };
  }


  /* ------------------------------------------------------------------ *
   * Vickers & Vertosick (2016) marathon model
   *
   * Every other model here is an equivalence formula: distance in, distance
   * out, nothing about the runner. This one is a regression fitted on 2,303
   * recreational runners, and it takes weekly training volume as an input —
   * which is the thing that actually decides whether a half-marathon time
   * converts into a marathon or falls apart at 32 km.
   *
   * Riegel's formula is well calibrated up to the half marathon but gives
   * marathon times at least ten minutes too fast for about half of
   * recreational runners. This model was built to fix exactly that, and on
   * the authors' validation set it roughly halved the error.
   *
   *   v = 0.16018617 + 0.83076202 × v_Riegel + 0.06423826 × (miles/week ÷ 10)
   *
   * with v in m/s and v_Riegel the marathon velocity Riegel predicts at
   * k = 1.07. Only Model 1 is implemented: the paper puts Model 2's
   * coefficients in a supplement rather than the article, so there is no
   * verified source for them here.
   * ------------------------------------------------------------------ */
  const VV = {
    K: 1.07,
    C0: 0.16018617, C1: 0.83076202, C2: 0.06423826,
    /* The cohort trained a median of 30 miles a week and skewed faster than a
     * typical marathon field, so the fit is least trustworthy far outside the
     * range it saw. */
    MILEAGE_RANGE: [10, 100],
    DIST_RANGE: [5000, 30000],

    predict(raceMetres, raceSec, kmPerWeek) {
      if (!raceMetres || !raceSec || !kmPerWeek || kmPerWeek <= 0) return null;
      if (raceMetres < VV.DIST_RANGE[0] || raceMetres > VV.DIST_RANGE[1]) return null;
      const riegelSec = raceSec * Math.pow(MARATHON / raceMetres, VV.K);
      const vR = MARATHON / riegelSec;
      const miles = kmPerWeek / 1.609344;
      const v = VV.C0 + VV.C1 * vR + VV.C2 * (miles / 10);
      if (!(v > 0)) return null;
      const sec = MARATHON / v;
      const warn = [];
      if (miles < VV.MILEAGE_RANGE[0]) warn.push('below');
      if (miles > VV.MILEAGE_RANGE[1]) warn.push('above');
      return {
        sec, riegelSec, deltaSec: sec - riegelSec,
        miles: Math.round(miles), kmPerWeek,
        outsideFit: warn.length ? warn[0] : null
      };
    },

    /* How much faster the same race converts if the volume changes — the
     * question the model is uniquely able to answer. */
    curve(raceMetres, raceSec, kmList) {
      return kmList.map((km) => {
        const r = VV.predict(raceMetres, raceSec, km);
        return r ? { km, sec: r.sec } : null;
      }).filter(Boolean);
    }
  };

  // ---------------- 7) Cameron ----------------
  const CAM = { a: d => 13.49681 - 0.000030363 * d + 835.7114 / Math.pow(d, 0.7905) };
  function calcCameron(race) {
    const predict = d => race.t * (d / race.m) * (CAM.a(race.m) / CAM.a(d));
    const pace = d => paceOf(d, predict(d));
    const MP = pace(MARATHON);
    const lt = paceForDuration(predict, 3600), cv = paceForDuration(predict, 1800), vvo2 = paceForDuration(predict, 600);
    const cs = criticalSpeed(predict);
    return {
      id: 'cameron', predict,
      metrics: { lt, ltEst: true, cv, cvEst: true, vvo2, vvo2Est: true, cs: cs.cs, dprime: cs.dprime, csFrom: cs.from },
      paces: { recovery: null, easy: null, long: null, marathon: one(MP), threshold: one(lt), cv: one(cv), interval: one(vvo2), repetition: null },
      est: { threshold: true, cv: true, interval: true },
      sections: [
        { title: 'Derived paces (estimated from the Cameron curve)', kv: [
          ['Marathon pace', { p: MP }],
          ['Threshold (≈60-min race pace)', { p: lt }],
          ['Critical velocity (≈30-min race pace)', { p: cv }],
          ['vVO₂max (≈10-min race pace)', { p: vvo2 }],
          ['Critical speed (est. from race times)', { sp: cs.cs }],
          ['D′ (anaerobic distance)', { n: cs.dprime, d: 0, u: 'm' }]
        ] },
        { title: 'Predicted race times', races: true, note: 'Dave Cameron (1998): T₂ = T₁ × (D₂/D₁) × a(D₁)/a(D₂), a(d) = 13.49681 − 0.000030363·d + 835.7114/d^0.7905. Generally more conservative than Riegel for long races.' }
      ]
    };
  }

  // ---------------- 8) Two-race model: critical speed + personal Riegel exponent ----------------
  function calcTwoRace(r1, r2) {
    if (!r2 || !r2.m || !r2.t || Math.abs(r2.m - r1.m) < 1) return null;
    const [a, b] = r1.m < r2.m ? [r1, r2] : [r2, r1];
    const cs = (b.m - a.m) / (b.t - a.t);
    const dprime = a.m - cs * a.t;
    const k = Math.log(b.t / a.t) / Math.log(b.m / a.m);
    const predict = d => a.t * Math.pow(d / a.m, k);
    const csPredict = d => (d - dprime) / cs;
    const inRange = t => t >= 120 && t <= 1500;
    const warn = [];
    if (!(inRange(a.t) && inRange(b.t))) warn.push('Critical speed is most reliable from efforts lasting about 2–20 minutes; at least one of your races is outside that window.');
    if (k < 1.0 || k > 1.2) warn.push('Your personal exponent (' + k.toFixed(3) + ') is unusual (typical 1.04–1.10); check the two inputs.');
    if (cs <= 0 || dprime < 0) warn.push('The two races do not give a valid critical-speed fit (D′ came out negative).');
    return {
      id: 'tworace', predict,
      metrics: { cs, dprime, cv: 1000 / cs, k },
      paces: null,
      sections: [
        { title: 'From your two races', kv: [
          ['Critical speed (CS)', { sp: cs }],
          ['Critical speed as pace', { p: 1000 / cs }],
          ['D′ (anaerobic distance capacity)', { n: dprime, d: 0, u: 'm' }],
          ['Personal Riegel exponent k', { n: k, d: 3 }]
        ], note: warn.length ? warn.join(' ') : 'CS = (D₂ − D₁)/(T₂ − T₁); D′ = D₁ − CS·T₁. k = ln(T₂/T₁)/ln(D₂/D₁).' },
        { title: 'Predicted race times (personal exponent)', races: true, extra: { label: 'CS model', fn: d => { const t = csPredict(d); return t > 60 && t <= 1500 ? t : null; } },
          note: 'The CS-model column is only shown for efforts the model can describe (about 1–25 min).' }
      ]
    };
  }


  // ---------------- 9) Manual exponent: one race, your own k ----------------
  /* Every model here answers "what does this race time mean at other
   * distances" with a fatigue exponent of its own choosing — Riegel's 1.06,
   * Hansons' sliding 1.06–1.08, VDOT's curve. The two-race model fits the
   * exponent from your own data, but needs a second race to do it.
   *
   * This lets you simply state it. Someone who has raced for years knows
   * whether they hold pace over distance or fade, and that knowledge is
   * worth more than a constant fitted to a 1977 road-race database.
   *
   * Reference points, from Riegel's own fits: 1.06 is the familiar generic
   * value, 1.07732 what he fitted for running men and 1.08283 for running
   * women, and 1.05352–1.06370 for men between 40 and 70. Below about 1.05
   * means you fade unusually little over distance; above about 1.10 means
   * you fade a lot, and is more often a sign that one of the two race times
   * behind the number was not an honest effort. */
  const MANUAL_K = { MIN: 1.00, MAX: 1.20, DEFAULT: 1.06, TYPICAL: [1.04, 1.10] };

  function calcManualK(race, k) {
    if (!race || !race.m || !race.t || !isFinite(k) || k <= 0) return null;
    const predict = d => race.t * Math.pow(d / race.m, k);
    return { id: 'manualk', predict, metrics: { k }, paces: null, sections: [] };
  }

  // ---------------- Heart-rate zones (LTHR based) ----------------
  const HR = {
    systems: [
      { id: 'friel-run', name: 'Joe Friel – Running', src: 'Training Bible / TrainingPeaks', zones: [
        ['Z1 Recovery', null, 0.85], ['Z2 Aerobic', 0.85, 0.89], ['Z3 Tempo', 0.90, 0.94], ['Z4 Sub-threshold', 0.95, 0.99],
        ['Z5a Super-threshold', 1.00, 1.02], ['Z5b Aerobic capacity', 1.03, 1.06], ['Z5c Anaerobic capacity', 1.06, null]],
        dom: { recovery: [0], aerobic: [1], tempo: [2], threshold: [3, 4], vo2: [5] } },
      { id: 'friel-bike', name: 'Joe Friel – Cycling / multisport', src: 'Training Bible / TrainingPeaks', zones: [
        ['Z1 Recovery', null, 0.81], ['Z2 Aerobic', 0.81, 0.89], ['Z3 Tempo', 0.90, 0.93], ['Z4 Sub-threshold', 0.94, 0.99],
        ['Z5a Super-threshold', 1.00, 1.02], ['Z5b Aerobic capacity', 1.03, 1.06], ['Z5c Anaerobic capacity', 1.06, null]],
        dom: { recovery: [0], aerobic: [1], tempo: [2], threshold: [3, 4], vo2: [5] } },
      { id: '8020', name: '80/20 Endurance', src: '8020endurance.com', zones: [
        ['Zone 1', 0.72, 0.81], ['Zone 2', 0.81, 0.90], ['Zone X', 0.90, 0.95], ['Zone 3', 0.95, 1.00], ['Zone Y', 1.00, 1.02], ['Zone 4', 1.02, 1.05], ['Zone 5', 1.05, null]],
        dom: { recovery: [0], aerobic: [1], tempo: [2], threshold: [3, 4], vo2: [5] } },
      { id: 'coggan', name: 'Andy Coggan', src: 'TrainingPeaks (LTHR levels)', zones: [
        ['L1 Active recovery', null, 0.68], ['L2 Endurance', 0.69, 0.83], ['L3 Tempo', 0.84, 0.94], ['L4 Lactate threshold', 0.95, 1.05], ['L5 VO₂max', 1.06, null]],
        dom: { recovery: [0], aerobic: [1], tempo: [2], threshold: [3], vo2: [4] } },
      { id: 'coros', name: 'COROS (LTHR zones)', src: 'coros.com', zones: [
        ['Z1 Recovery', null, 0.80], ['Z2 Aerobic endurance', 0.80, 0.90], ['Z3 Aerobic power', 0.90, 0.95], ['Z4 Threshold', 0.95, 1.02],
        ['Z5 Anaerobic endurance', 1.02, 1.06], ['Z6 Anaerobic power', 1.06, null]],
        dom: { recovery: [0], aerobic: [1], tempo: [2], threshold: [3], vo2: [4] } },
      { id: 'garmin', name: 'Garmin (%LTHR auto zones)', src: 'Garmin watches', zones: [
        ['Z1 Warm up', 0.65, 0.80], ['Z2 Easy', 0.80, 0.89], ['Z3 Aerobic', 0.89, 0.95], ['Z4 Threshold', 0.95, 1.00], ['Z5 Maximum', 1.00, null]],
        dom: { recovery: [0], aerobic: [1], tempo: [2], threshold: [3], vo2: [4] } },
      /* Karvonen works from heart-rate reserve rather than threshold, so it
       * is the only system here anchored on something other than LTHR. It
       * needs a resting and a maximum heart rate, and is simply unavailable
       * without them. Boundaries are the standard 60/70/80/90% of reserve. */
      { id: 'karvonen', name: 'Karvonen (% heart-rate reserve)', src: 'Karvonen et al. 1957; ACSM boundaries', anchor: 'hrr', zones: [
        ['Z1 Recovery', null, 0.60], ['Z2 Aerobic', 0.60, 0.70], ['Z3 Tempo', 0.70, 0.80],
        ['Z4 Threshold', 0.80, 0.90], ['Z5 VO₂max', 0.90, null]],
        dom: { recovery: [0], aerobic: [1], tempo: [2], threshold: [3], vo2: [4] } }
    ],
    domains: [
      { k: 'recovery', label: 'Recovery' }, { k: 'aerobic', label: 'Easy / aerobic' }, { k: 'tempo', label: 'Tempo / moderate' },
      { k: 'threshold', label: 'Threshold' }, { k: 'vo2', label: 'VO₂max / anaerobic' }
    ],
    pctLabel(lo, hi) {
      const f = x => Math.round(x * 100);
      if (lo == null) return '< ' + f(hi) + '%';
      if (hi == null) return '> ' + f(lo) + '%';
      return f(lo) + '–' + f(hi) + '%';
    },
    /* opts carries maxHr and restHr, which only a reserve-anchored system
     * needs. Such a system returns null when they are missing, rather than
     * guessing a maximum from age. */
    zonesFor(sys, L, opts) {
      const hrr = sys.anchor === 'hrr';
      let rest = null, span = null;
      if (hrr) {
        const o = opts || {};
        if (!o.maxHr || !o.restHr || o.maxHr <= o.restHr) return null;
        rest = o.restHr; span = o.maxHr - o.restHr;
      }
      const at = (p) => (p == null ? null : Math.round(hrr ? rest + p * span : p * L));
      return sys.zones.map(z => {
        const lo = at(z[1]), hi = at(z[2]);
        return { name: z[0], lo, hi, pctLabel: HR.pctLabel(z[1], z[2]), bpmLabel: lo == null ? '< ' + hi : hi == null ? '> ' + lo : lo + '–' + hi };
      });
    },
    compare(L, opts) {
      const avail = HR.systems.map(s => ({ s, zones: HR.zonesFor(s, L, opts) })).filter(x => x.zones);
      const systems = avail.map(x => ({ id: x.s.id, name: x.s.name, src: x.s.src, zones: x.zones }));
      const domains = HR.domains.map(d => {
        const per = avail.map((x, i) => {
          const s = x.s;
          const idx = s.dom[d.k]; const zs = idx.map(j => systems[i].zones[j]);
          const lo = zs[0].lo, hi = zs[zs.length - 1].hi;
          return { id: s.id, name: s.name, lo, hi };
        });
        const stat = key => {
          const vals = per.filter(p => p[key] != null);
          if (!vals.length) return null;
          const min = vals.reduce((a, b) => (b[key] < a[key] ? b : a)), max = vals.reduce((a, b) => (b[key] > a[key] ? b : a));
          return { min: min[key], minBy: vals.filter(v => v[key] === min[key]).map(v => v.name), max: max[key], maxBy: vals.filter(v => v[key] === max[key]).map(v => v.name), avg: avg(vals.map(v => v[key])) };
        };
        return { k: d.k, label: d.label, per, lo: stat('lo'), hi: stat('hi') };
      });
      return { systems, domains };
    }
  };

  // Friel running pace zones (% of threshold pace, Training Bible)
  const FRIEL_PACE = [['Z1 Recovery', 1.29, null], ['Z2 Aerobic', 1.14, 1.29], ['Z3 Tempo', 1.06, 1.13], ['Z4 Sub-threshold', 0.99, 1.05], ['Z5a Super-threshold', 0.97, 1.00], ['Z5b Aerobic capacity', 0.90, 0.96], ['Z5c Anaerobic capacity', null, 0.90]];
  function paceZones(thr) {
    const friel = FRIEL_PACE.map(z => ({ name: z[0], pct: z[1] == null ? '< ' + Math.round(z[2] * 100) + '%' : z[2] == null ? '> ' + Math.round(z[1] * 100) + '%' : Math.round(z[1] * 100) + '–' + Math.round(z[2] * 100) + '%',
      cell: z[1] == null ? { pmax: thr * z[2] } : z[2] == null ? { pmin: thr * z[1] } : { pr: [thr * z[1], thr * z[2]] } }));
    const e = E8020.paceZones.map(z => ({ name: 'Zone ' + z[0], pct: z[2] ? Math.round(z[1] * 100) + '–' + Math.round(z[2] * 100) + '% speed' : '> ' + Math.round(z[1] * 100) + '% speed',
      cell: z[2] ? { pr: [thr / z[2], thr / z[1]] } : { pmax: thr / z[1] } }));
    return { friel, e8020: e };
  }

  // ---------------- orchestration ----------------
  const METHODS = [
    { id: 'vdot', name: 'VDOT (V.O2)', short: 'VDOT', url: 'https://vdoto2.com/calculator', fn: calcVDOT, how: 'Exact port of the V.O2 (Jack Daniels & Jimmy Gilbert) formulas used by vdoto2.com.' },
    { id: 'mcmillan', name: 'McMillan', short: 'McMillan', url: 'https://www.mcmillanrunning.com/dashboard/', fn: calcMcMillan, how: 'McMillan calculates on its own server; PacePro interpolates between 17 reference results sampled from the official calculator (5K 12:30–50:00). Typically within a few seconds of the website.' },
    { id: 'tinman', name: 'Tinman', short: 'Tinman', url: 'https://www.finalsurge.com/tinman-calculator', fn: calcTinman, how: 'Exact port of Tom Schwartz’s Tinman calculator formulas (Final Surge).' },
    { id: 'hansons', name: 'Hansons', short: 'Hansons', url: 'https://lukehumphreyrunning.com/hmmcalculator/race_equivalency_calculator.php', fn: calcHansons, how: 'Reproduces the Luke Humphrey / Hansons race-equivalency calculator (exponent scaling + Hansons pace rules), verified against its output.' },
    { id: 'riegel', name: 'RunnersCalc (Riegel)', short: 'Riegel', url: 'https://www.runnerscalc.com/pages/race-time-predictor', fn: calcRiegel, how: 'Riegel (1981) T₂ = T₁ × (D₂/D₁)^1.06 as used by RunnersCalc, plus its Pfitzinger lactate-threshold tool.' },
    { id: '8020', name: '80/20 Endurance', short: '80/20', url: 'https://www.8020endurance.com/80-20-zone-calculator/', fn: calc8020, how: 'Exact port of the 80/20 zone calculator: race time → threshold pace → 7 pace zones; LTHR → 7 heart-rate zones.' },
    { id: 'cameron', name: 'Cameron', short: 'Cameron', url: 'https://runbundle.com/tools/race-predictors/general-race-predictors', fn: calcCameron, how: 'Additional calculator: Dave Cameron’s race-prediction model.' }
  ];

  function fmtClock(sec) {
    sec = Math.round(sec);
    const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
    return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0');
  }

  function compute(input) {
    const race = { m: input.distance, t: input.time };
    const opts = { female: input.sex === 'f', lthr: input.lthr || null, thresholdPace: input.thresholdPace || null };
    const results = {};
    for (const M of METHODS) {
      try { results[M.id] = Object.assign({ name: M.name, short: M.short, url: M.url, how: M.how }, M.fn(race, opts)); }
      catch (e) { results[M.id] = { id: M.id, name: M.name, short: M.short, url: M.url, how: M.how, error: String(e) }; }
    }
    let manualK = null;
    if (input.manualK && isFinite(input.manualK.k)) {
      manualK = calcManualK(race, input.manualK.k);
      if (manualK) Object.assign(manualK, { name: 'Your own exponent', short: 'manual k', how: 'Projects your race with the fatigue exponent you set, rather than one fitted to somebody else.' });
    }

    let two = null;
    if (input.race2 && input.race2.distance && input.race2.time) {
      two = calcTwoRace(race, { m: input.race2.distance, t: input.race2.time });
      if (two) Object.assign(two, { name: 'Two-race model', short: '2-race', how: 'Uses both of your races: critical speed / D′ (linear distance–time model) and your personal Riegel exponent.' });
    }

    // race tables for each method; every calculator echoes your own race at its own distance
    const raceMethods = METHODS.map(M => results[M.id]).filter(r => r && r.predict);
    raceMethods.forEach(r => { const p = r.predict; r.predict = d => (Math.abs(d - race.m) < 0.5 ? race.t : p(d)); });
    const dists = STD.slice();
    if (!dists.some(d => Math.abs(d.m - race.m) < 0.5)) dists.push({ k: 'input', m: race.m, label: 'Your race' });
    dists.sort((a, b) => a.m - b.m);
    raceMethods.forEach(r => { r.races = dists.map(d => ({ k: d.k, label: d.label, m: d.m, t: r.predict(d.m) })); });
    if (two) two.races = dists.map(d => ({ k: d.k, label: d.label, m: d.m, t: two.predict(d.m), extra: two.sections[1].extra.fn(d.m) }));
    if (manualK) {
      const p = manualK.predict;
      manualK.predict = d => (Math.abs(d - race.m) < 0.5 ? race.t : p(d));
      manualK.races = dists.map(d => ({ k: d.k, label: d.label, m: d.m, t: manualK.predict(d.m) }));
    }

    // overall comparison
    const pick = (list, key, cmp) => list.reduce((a, b) => (cmp(b[key], a[key]) ? b : a));
    const statOf = entries => { // entries: [{id, name, v}]
      if (!entries.length) return null;
      const min = Math.min(...entries.map(e => e.v)), max = Math.max(...entries.map(e => e.v));
      return { min, max, avg: avg(entries.map(e => e.v)), minBy: entries.filter(e => e.v === min).map(e => e.name), maxBy: entries.filter(e => e.v === max).map(e => e.name), n: entries.length, spread: max - min };
    };
    const overall = {};
    overall.races = dists.map(d => {
      const entries = raceMethods.map(r => ({ id: r.id, name: r.short, v: r.predict(d.m) }));
      return { k: d.k, label: d.label, m: d.m, values: Object.fromEntries(entries.map(e => [e.id, e.v])), stat: statOf(entries) };
    });
    overall.paces = CATS.map(c => {
      const entries = [];
      const ranges = {};
      METHODS.forEach(M => {
        const r = results[M.id]; if (!r || !r.paces || !r.paces[c.k]) return;
        const pr = r.paces[c.k];
        if (pr[0] == null || pr[1] == null) return;
        ranges[M.id] = { pr, est: !!(r.est && r.est[c.k]) };
        entries.push({ id: M.id, name: M.short, v: (pr[0] + pr[1]) / 2 });
      });
      // fastest = smallest pace (use fast end), slowest = largest pace (slow end)
      const fastEntries = Object.keys(ranges).map(id => ({ id, name: results[id].short, v: ranges[id].pr[0] }));
      const slowEntries = Object.keys(ranges).map(id => ({ id, name: results[id].short, v: ranges[id].pr[1] }));
      const f = statOf(fastEntries), s = statOf(slowEntries), mid = statOf(entries);
      return { k: c.k, label: c.label, ranges, mid, fastest: f ? { v: f.min, by: f.minBy } : null, slowest: s ? { v: s.max, by: s.maxBy } : null, avgRange: f && s ? [f.avg, s.avg] : null };
    });
    const metricRow = (key, label, type, list) => {
      const entries = list.filter(r => r.metrics && r.metrics[key] != null && isFinite(r.metrics[key])).map(r => ({ id: r.id, name: r.short, v: r.metrics[key], est: !!r.metrics[key + 'Est'] }));
      return { key, label, type, entries, stat: statOf(entries) };
    };
    const all = METHODS.map(M => results[M.id]).filter(Boolean);
    overall.metrics = [
      metricRow('cs', 'Critical speed (CS)', 'sp', all),
      metricRow('dprime', 'D′ (anaerobic distance)', 'm', all),
      metricRow('cv', 'Critical velocity (CV) pace', 'p', all),
      metricRow('lt', 'Lactate-threshold pace', 'p', all),
      metricRow('vvo2', 'vVO₂max pace', 'p', all)
    ];
    if (two) overall.two = two.metrics;

    // threshold pace used for generic pace zones
    const ltEntries = overall.metrics.find(m => m.key === 'lt').entries;
    const thrAvg = ltEntries.length ? avg(ltEntries.map(e => e.v)) : null;
    const thr = input.thresholdPace || thrAvg;
    const zones = thr ? { thr, source: input.thresholdPace ? 'your threshold pace' : 'average threshold pace of all calculators', pace: paceZones(thr) } : null;
    const hr = input.lthr ? HR.compare(input.lthr) : null;

    return { input, race, methods: METHODS.map(M => M.id), results, two, manualK, overall, zones, hr, dists };
  }

  const API = { MILE, MARATHON, HALF, STD, INPUT_DIST, CATS, METHODS, HR, VDOT, TIN, MC, HAN, E8020, CAM, VV, MANUAL_K, calcManualK, compute, criticalSpeed, fmtClock, paceZones };
  root.PaceEngine = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
