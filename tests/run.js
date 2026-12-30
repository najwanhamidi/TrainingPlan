/* Engine test suite. Runs in Node with no dependencies:  node tests/run.js
 * Covers the pace models against known published values, the zone derivation,
 * every workout template, every method, and the planner in both modes.
 */
'use strict';
const path = require('path');
global.window = global;
['util', 'mcmillan-data', 'pace-engine', 'zones', 'library', 'methods', 'load', 'planner', 'export', 'export-devices']
  .forEach((f) => require(path.join(__dirname, '..', 'js', f + '.js')));

const U = global.U, E = global.PaceEngine, Z = global.Zones, Lib = global.Library, Meth = global.Methods, Pl = global.Planner, Ex = global.Exporter;

let pass = 0, fail = 0;
const results = [];
function t(name, fn) {
  try { fn(); pass++; results.push('  ok   ' + name); }
  catch (e) { fail++; results.push('  FAIL ' + name + '\n         ' + e.message); }
}
function eq(a, b, msg) { if (a !== b) throw new Error((msg || '') + ' expected ' + JSON.stringify(b) + ', got ' + JSON.stringify(a)); }
function near(a, b, tol, msg) { if (!(Math.abs(a - b) <= tol)) throw new Error((msg || '') + ' expected ' + b + ' ±' + tol + ', got ' + a); }
function ok(c, msg) { if (!c) throw new Error(msg || 'expected truthy'); }

/* ---------------- helpers ---------------- */
const RACE = { distance: 21097.5, time: 5100 };          // 1:25:00 half marathon
const baseState = {
  unit: 'km', lthr: 178, sex: 'm', race: RACE,
  paceSource: 'suggested', hrSource: 'suggested', weather: 'ideal',
  methodId: 'nsa_evergreen', variant: 'balanced',
  mode: 'continuous', startDate: '2026-12-07', durationValue: 4, durationUnit: 'weeks',
  restDay: 5, longDay: 0, weekdayMin: 62, longMin: 122,
  excludeHills: false, includeStrength: false, deloadEvery: 0, overrides: {}
};
const Zres = Z.resolve(baseState);
/* Templates that only make sense in a long-run slot, and stimuli that exist
 * only as hill work. */
const LONG_SLOT = /^(long_|maf_long|b2b_|vert_long)/;
const HILL_ONLY = { hill_short: 1, hill_long: 1, vert: 1, downhill: 1 };

/* ================= util ================= */
t('clock formatting round-trips', () => {
  eq(U.fmtClock(5100), '1:25:00');
  eq(U.parseClock('1:25:00'), 5100);
  eq(U.fmtClock(242), '4:02');
  eq(U.parseClock('4:02'), 242);
});
t('pace unit conversion', () => {
  near(U.paceIn(240, 'mi'), 386.24, 0.1);
  eq(U.fmtPace(240, 'km', true), '4:00/km');
});
t('date arithmetic has no timezone drift', () => {
  eq(U.addDays('2026-12-31', 1), '2027-01-01');
  eq(U.addDays('2027-03-01', -1), '2027-02-28');
  eq(U.diffDays('2026-12-07', '2026-12-14'), 7);
  eq(U.weekStart('2026-12-13'), '2026-12-07');   // Sunday maps back to Monday
  eq(U.weekStart('2026-12-07'), '2026-12-07');
});

/* ================= pace engine ================= */
t('VDOT matches the published value for a 1:25 half', () => {
  const v = E.VDOT.vdot(21097.5, 5100);
  near(v, 54.4, 0.3);
});
t('VDOT is independent of the input distance', () => {
  const v1 = E.VDOT.vdot(5000, E.VDOT.predict(54, 5000));
  near(v1, 54, 0.05);
});
t('every model predicts a plausible marathon from a 1:25 half', () => {
  const r = E.compute({ distance: RACE.distance, time: RACE.time, sex: 'm', lthr: 178 });
  E.METHODS.forEach((m) => {
    const res = r.results[m.id];
    if (!res.predict) return;
    const mar = res.predict(42195);
    ok(mar > 9000 && mar < 13500, m.id + ' marathon ' + U.fmtClock(mar) + ' out of range');
  });
});
t('predictions are monotonic in distance', () => {
  const r = E.compute({ distance: RACE.distance, time: RACE.time, sex: 'm', lthr: 178 });
  E.METHODS.forEach((m) => {
    const res = r.results[m.id];
    if (!res.predict) return;
    let prev = 0;
    [1500, 5000, 10000, 21097.5, 42195].forEach((d) => {
      const tt = res.predict(d);
      ok(tt > prev, m.id + ' not monotonic at ' + d);
      prev = tt;
    });
  });
});
t('each model echoes the input race exactly', () => {
  const r = E.compute({ distance: RACE.distance, time: RACE.time, sex: 'm', lthr: 178 });
  E.METHODS.forEach((m) => {
    const res = r.results[m.id];
    if (!res.predict) return;
    near(res.predict(RACE.distance), RACE.time, 1, m.id);
  });
});
t('Riegel reproduces its own formula', () => {
  const r = E.compute({ distance: 10000, time: 2400, sex: 'm', lthr: 178 });
  near(r.results.riegel.predict(21097.5), 2400 * Math.pow(21097.5 / 10000, 1.06), 1);
});
t('Hansons uses exponent 1.08 below 3 km and 1.06 above 4 km', () => {
  eq(E.HAN.k(3000), 1.08);
  eq(E.HAN.k(2 * U.MILE), 1.07);
  eq(E.HAN.k(5000), 1.06);
});
t('the LTHR-anchored HR systems resolve from LTHR alone', () => {
  const lthrSystems = E.HR.systems.filter((s) => !s.anchor);
  eq(lthrSystems.length, 6);
  lthrSystems.forEach((s) => ok(E.HR.zonesFor(s, 178), s.id + ' needed more than an LTHR'));
  const z = E.HR.zonesFor(E.HR.systems.find((s) => s.id === '8020'), 178);
  eq(z.length, 7);
  eq(z[3].lo, Math.round(178 * 0.95));
});
t('Karvonen needs a reserve and is absent without one', () => {
  const k = E.HR.systems.find((s) => s.id === 'karvonen');
  ok(k, 'no Karvonen system');
  eq(E.HR.zonesFor(k, 178), null, 'resolved with no max or resting HR');
  eq(E.HR.zonesFor(k, 178, { maxHr: 192 }), null, 'resolved with no resting HR');
  eq(E.HR.zonesFor(k, 178, { maxHr: 40, restHr: 50 }), null, 'accepted a max below the resting HR');

  // the reserve, not the threshold, is what moves the bands
  const z = E.HR.zonesFor(k, 178, { maxHr: 192, restHr: 48 });
  eq(z.length, 5);
  eq(z[1].lo, Math.round(48 + 0.60 * (192 - 48)));
  eq(z[1].hi, Math.round(48 + 0.70 * (192 - 48)));
  const other = E.HR.zonesFor(k, 120, { maxHr: 192, restHr: 48 });
  eq(other[1].lo, z[1].lo, 'changing LTHR must not move a reserve-anchored band');
  const lowRest = E.HR.zonesFor(k, 178, { maxHr: 192, restHr: 60 });
  ok(lowRest[1].lo > z[1].lo, 'a higher resting HR must raise the band');
});
t('Karvonen appears in the resolved set only once a reserve is given', () => {
  const base = { unit: 'km', lthr: 178, sex: 'm', race: { distance: 21097.5, time: 5100 }, paceSource: 'suggested', hrSource: 'suggested', weather: 'ideal' };
  const without = Z.resolve(base);
  ok(!without.hrSets.systems.some((s) => s.id === 'karvonen'), 'leaked in without a reserve');
  const withIt = Z.resolve(Object.assign({}, base, { maxHr: 192, restHr: 48 }));
  ok(withIt.hrSets.systems.some((s) => s.id === 'karvonen'), 'missing with a reserve');
  // and it must be selectable as the active source
  const sel = Z.resolve(Object.assign({}, base, { maxHr: 192, restHr: 48, hrSource: 'karvonen' }));
  // rep pace is neuromuscular, so no system here gives it a heart-rate band
  const friel = Z.resolve(Object.assign({}, base, { hrSource: 'friel-run' }));
  Z.ZONE_KEYS.forEach((k) => {
    const hr = sel.zones[k].hr, ref = friel.zones[k].hr;
    if (!ref || ref.min == null) return;
    ok(hr && hr.min > 0 && hr.max >= hr.min, 'bad Karvonen band for ' + k);
  });
});
t('critical speed fit returns a positive D-prime', () => {
  const r = E.compute({ distance: 5000, time: 1080, sex: 'm', lthr: 178 });
  const cs = r.results.vdot.metrics;
  ok(cs.cs > 3 && cs.cs < 8, 'cs ' + cs.cs);
  ok(cs.dprime > 0 && cs.dprime < 1000, 'dprime ' + cs.dprime);
});

/* ================= zones ================= */
t('all seven models produce a full zone ladder', () => {
  eq(Zres.paceSets.models.length, 7);
  Zres.paceSets.models.forEach((m) => {
    Z.ZONE_KEYS.forEach((k) => ok(m.zones[k], m.id + ' missing ' + k));
  });
});
t('zone paces are ordered from slowest to fastest', () => {
  /* Marathon pace and sub-T long reps are the same metabolic intensity
   * (~2.0-2.5 mmol), so which one is nominally faster depends on the runner:
   * identical for a 2:30 marathoner, MP nearly 10 s/km slower for a 4:15 one.
   * They are therefore checked as an unordered pair rather than a sequence. */
  const order = ['recovery', 'easy', 'steady', ['mp', 'subt_long'], 'subt_med', 'subt_short', 'lt2', 'cv', 'ivl', 'vo2', 'rep', 'strides'];
  ['suggested', 'average', 'vdot', 'mcmillan', 'tinman', 'hansons', 'riegel', '8020', 'cameron'].forEach((src) => {
    const r = Z.resolve(Object.assign({}, baseState, { paceSource: src }));
    let prev = Infinity;
    order.forEach((step) => {
      const keys = Array.isArray(step) ? step : [step];
      const mids = keys.map((k) => (r.zones[k].pace ? (r.zones[k].pace[0] + r.zones[k].pace[1]) / 2 : null)).filter((v) => v != null);
      if (!mids.length) return;
      const slowest = Math.max.apply(null, mids);
      const fastest = Math.min.apply(null, mids);
      ok(slowest <= prev + 0.5, src + ': ' + keys.join('/') + ' (' + U.fmtPace(slowest, 'km') + ') is slower than the zone above it');
      prev = fastest;
    });
  });
});
t('marathon pace and sub-T long reps sit at the same intensity', () => {
  // they must stay within a few seconds of each other across the fitness range
  [9000, 11700, 15300].forEach((time) => {
    const r = Z.resolve(Object.assign({}, baseState, { race: { distance: 42195, time } }));
    const mp = (r.zones.mp.pace[0] + r.zones.mp.pace[1]) / 2;
    const sl = (r.zones.subt_long.pace[0] + r.zones.subt_long.pace[1]) / 2;
    ok(Math.abs(mp - sl) < 20, 'MP and sub-T long diverged by ' + Math.abs(mp - sl).toFixed(0) + ' s/km at marathon ' + U.fmtClock(time));
  });
});
t('sub-threshold tiers never cross their own LT2', () => {
  Zres.paceSets.models.forEach((m) => {
    const lt = (m.zones.lt2[0] + m.zones.lt2[1]) / 2;
    ['subt_long', 'subt_med', 'subt_short'].forEach((k) => {
      ok(m.zones[k][0] >= lt * 0.995, m.id + ' ' + k + ' fast end is faster than LT2');
    });
  });
});
t('average sits between the fastest and slowest model', () => {
  Z.ZONE_KEYS.forEach((k) => {
    const vals = Zres.paceSets.models.filter((m) => m.zones[k]).map((m) => (m.zones[k][0] + m.zones[k][1]) / 2);
    if (vals.length < 2 || !Zres.paceSets.average[k]) return;
    const avg = (Zres.paceSets.average[k][0] + Zres.paceSets.average[k][1]) / 2;
    ok(avg >= Math.min.apply(null, vals) - 0.5 && avg <= Math.max.apply(null, vals) + 0.5, k);
  });
});
t('every HR system maps every heart-rate zone', () => {
  Zres.hrSets.systems.forEach((s) => {
    Z.ZONE_META.forEach((zm) => {
      if (!zm.hr) return;
      ok(s.training[zm.key], s.id + ' missing ' + zm.key);
      ok(s.training[zm.key].min < s.training[zm.key].max, s.id + ' ' + zm.key + ' inverted');
    });
  });
});
t('HR zones rise monotonically through the ladder', () => {
  ['suggested', 'average', 'friel-run', '8020', 'coggan', 'coros', 'garmin'].forEach((src) => {
    const r = Z.resolve(Object.assign({}, baseState, { hrSource: src }));
    let prev = 0;
    ['recovery', 'easy', 'steady', 'mp', 'subt_long', 'subt_med', 'subt_short', 'lt2'].forEach((k) => {
      const z = r.zones[k].hr;
      if (!z) return;
      ok(z.max >= prev - 1, src + ': ' + k + ' max ' + z.max + ' below the zone beneath it (' + prev + ')');
      prev = z.max;
    });
  });
});
t('suggested LT2 band straddles LTHR', () => {
  const lt2 = Zres.hrSets.suggested.lt2;
  ok(lt2.min <= 178 && lt2.max >= 178, 'LT2 band ' + lt2.min + '-' + lt2.max + ' should contain LTHR 178');
});
t('heat de-rating slows paces and leaves heart rate alone', () => {
  const hot = Z.resolve(Object.assign({}, baseState, { weather: 'hot' }));
  ok(hot.zones.lt2.pace[0] > Zres.zones.lt2.pace[0], 'paces should ease in heat');
  eq(hot.zones.lt2.hr.max, Zres.zones.lt2.hr.max);
});
t('manual pace entry overrides every model', () => {
  const mp = Z.seedPace(Zres);
  mp.lt2 = { fast: 200, slow: 210 };
  const r = Z.resolve(Object.assign({}, baseState, { paceSource: 'manual', manualPace: mp }));
  near(r.zones.lt2.pace[0], 200, 0.5);
});
t('no race entered still yields heart-rate zones', () => {
  const r = Z.resolve(Object.assign({}, baseState, { race: { distance: 0, time: 0 } }));
  eq(r.raceOk, false);
  ok(r.zones.lt2.hr, 'HR zones should survive without a race');
  eq(r.zones.lt2.pace, null);
});


/* ================= fitness-scaled sub-threshold tiers ================= */
t('sub-threshold spread widens as fitness falls', () => {
  const spread = (time) => {
    const r = Z.resolve(Object.assign({}, baseState, { race: { distance: 42195, time } }));
    const mid = (k) => (r.zones[k].pace[0] + r.zones[k].pace[1]) / 2;
    return mid('subt_short') - mid('lt2');
  };
  const elite = spread(7500), mid = spread(11700), slow = spread(18000);
  ok(elite < mid && mid < slow, 'spread should grow as fitness falls: ' + [elite, mid, slow].map((v) => v.toFixed(1)).join(' / '));
  // and should land near the lactate-curve expectation of roughly 2-4 / 5-8 / 8-15 s/km per mmol
  ok(elite >= 1.5 && elite <= 3.5, 'elite sub-T short spread ' + elite.toFixed(1) + ' s/km');
  ok(mid >= 4 && mid <= 7, 'well-trained sub-T short spread ' + mid.toFixed(1) + ' s/km');
  ok(slow >= 7 && slow <= 13, 'recreational sub-T short spread ' + slow.toFixed(1) + ' s/km');
});
t('the fastest tier is scaled more than the slowest', () => {
  const f = Z.spreadFactor(300, 'subt_short');
  const m = Z.spreadFactor(300, 'subt_med');
  const l = Z.spreadFactor(300, 'subt_long');
  ok(f > m && m > l, 'tier weights should decrease down the ladder: ' + [f, m, l].map((v) => v.toFixed(3)).join(' / '));
  eq(Z.spreadFactor(171, 'subt_short'), 1, 'at the elite reference pace nothing should be scaled');
  ok(Z.spreadFactor(400, 'subt_short') <= 2.3, 'scaling must stay bounded');
});

/* ================= two-race model ================= */
t('a second race adds a model and a personal exponent', () => {
  const one = Z.resolve(baseState);
  eq(one.twoRace, null);
  eq(one.paceSets.models.length, 7);
  const two = Z.resolve(Object.assign({}, baseState, { race2: { distance: 42195, time: 11700 } }));
  eq(two.paceSets.models.length, 8);
  ok(two.twoRace, 'no two-race block');
  ok(two.twoRace.metrics.k > 0.95 && two.twoRace.metrics.k < 1.3, 'implausible exponent ' + two.twoRace.metrics.k);
});
t('the two-race model produces a valid, correctly ordered zone ladder', () => {
  [[3000, 660, 10000, 2400], [5000, 1140, 21097.5, 5400], [10000, 2460, 42195, 11700], [1500, 300, 5000, 1110]].forEach((p) => {
    const r = Z.resolve(Object.assign({}, baseState, { race: { distance: p[0], time: p[1] }, race2: { distance: p[2], time: p[3] } }));
    const m = r.paceSets.models.find((x) => x.id === 'tworace');
    ok(m, 'no two-race model for ' + p.join('/'));
    let prev = Infinity;
    ['recovery', 'easy', 'steady', 'subt_long', 'subt_med', 'subt_short', 'lt2', 'cv', 'ivl', 'vo2'].forEach((k) => {
      ok(m.zones[k], 'missing ' + k);
      const mid = (m.zones[k][0] + m.zones[k][1]) / 2;
      ok(mid <= prev + 0.5, p.join('/') + ': ' + k + ' out of order');
      prev = mid;
    });
  });
});
t('critical speed is only used when the races justify it', () => {
  // two short races: CS is inside its window and should be the CV anchor
  const shortPair = Z.resolve(Object.assign({}, baseState, { race: { distance: 1500, time: 300 }, race2: { distance: 5000, time: 1110 } }));
  eq(shortPair.twoRace.metrics.csUsable, true);
  // a 10k and a marathon: CS collapses towards the marathon asymptote and must be rejected
  const longPair = Z.resolve(Object.assign({}, baseState, { race: { distance: 10000, time: 2460 }, race2: { distance: 42195, time: 11700 } }));
  eq(longPair.twoRace.metrics.csUsable, false);
  ok(longPair.twoRace.warnings.length > 0, 'an unusable CS fit must be explained');
  const m = longPair.paceSets.models.find((x) => x.id === 'tworace');
  const cv = (m.zones.cv[0] + m.zones.cv[1]) / 2;
  const lt2 = (m.zones.lt2[0] + m.zones.lt2[1]) / 2;
  ok(cv < lt2, 'critical velocity must still be faster than threshold, got ' + U.fmtPace(cv, 'km'));
});
t('the two-race model is optional and never required', () => {
  const r = Z.resolve(Object.assign({}, baseState, { paceSource: 'tworace' }));
  ok(r.zones.lt2.pace, 'selecting an unavailable source must still yield zones');
  const src = Z.PACE_SOURCES.find((x) => x.id === 'tworace');
  ok(src && src.needsRace2, 'the two-race source must be flagged as needing a second race');
});
t('every pace model can be rendered without a computed.results entry', () => {
  /* The two-race fit is not one of the engine's METHODS, so it has no entry in
   * computed.results. Anything iterating models and indexing results must cope
   * with that — assuming otherwise crashed the whole Zones tab. */
  const r = Z.resolve(Object.assign({}, baseState, { race2: { distance: 42195, time: 11700 } }));
  const orphans = r.paceSets.models.filter((m) => !r.computed.results[m.id]);
  eq(orphans.length, 1, 'expected exactly one model outside computed.results');
  eq(orphans[0].id, 'tworace');
  ok(orphans[0].twoRace, 'a model outside computed.results must be flagged so the UI can special-case it');
  ok(r.twoRace.races && r.twoRace.races.length, 'the two-race model must supply its own race predictions');
  r.twoRace.races.forEach((x) => ok(x.t > 0 && isFinite(x.t), 'bad two-race prediction at ' + x.label));
});
t('identical or near-identical second races are rejected', () => {
  const same = Z.resolve(Object.assign({}, baseState, { race2: { distance: 21097.5, time: 5100 } }));
  eq(same.twoRace, null, 'the same race twice must not produce a fit');
});

/* ================= library ================= */
t('every template builds in a weekday and a long-run slot', () => {
  [62, 122, 40].forEach((slot) => {
    const ctx = { zones: Zres.zones, unit: 'km', slotMin: slot };
    Lib.TEMPLATES.forEach((tp) => {
      const b = Lib.build(tp.id, ctx);
      ok(b, tp.id + ' failed to build at ' + slot + ' min');
      ok(b.rest || b.totalMin > 0, tp.id + ' produced no time');
      b.segments.forEach((s) => ok(isFinite(s.min) && s.min >= 0, tp.id + ' bad segment duration'));
    });
  });
});
t('no session overruns its slot by more than 10%', () => {
  const ctx = { zones: Zres.zones, unit: 'km', slotMin: 62 };
  Lib.TEMPLATES.filter((tp) => !LONG_SLOT.test(tp.id)).forEach((tp) => {
    const b = Lib.build(tp.id, ctx);
    ok(b.totalMin <= 62 * 1.12, tp.id + ' runs ' + b.totalMin + ' min in a 62 min slot');
  });
});
t('every dose lands inside its band with default settings', () => {
  Lib.TEMPLATES.forEach((tp) => {
    const slot = LONG_SLOT.test(tp.id) ? 122 : 62;
    const b = Lib.build(tp.id, { zones: Zres.zones, unit: 'km', slotMin: slot });
    if (!b.dose) return;
    ok(b.dose.verdict !== 'low' && b.dose.verdict !== 'high', tp.id + ' dose ' + b.dose.verdict + ' (' + b.dose.value + ' ' + b.dose.unit + ')');
  });
});
t('alternatives always share the stimulus', () => {
  const ctx = { zones: Zres.zones, unit: 'km', slotMin: 62 };
  Lib.TEMPLATES.forEach((tp) => {
    Lib.alternatives(tp.id, ctx, {}).forEach((a) => eq(a.template.stim, tp.stim, tp.id + ' alternative'));
  });
});
t('every stimulus with alternatives offers at least one flat option', () => {
  Object.keys(Lib.BY_STIM).forEach((st) => {
    const flat = Lib.BY_STIM[st].filter((tp) => tp.terrain !== 'hill');
    if (HILL_ONLY[st]) return;   // these stimuli only exist as hill work
    ok(flat.length > 0, st + ' has no flat option');
  });
});
t('editing reps changes the dose', () => {
  const ctx = { zones: Zres.zones, unit: 'km', slotMin: 62 };
  const a = Lib.build('subt_m_5x6', ctx, { reps: 3 });
  const b = Lib.build('subt_m_5x6', ctx, { reps: 7 });
  eq(a.params.reps, 3);
  eq(b.params.reps, 7);
  ok(b.dose.value > a.dose.value);
});
t('rep bounds are respected and advertised', () => {
  const ctx = { zones: Zres.zones, unit: 'km', slotMin: 62 };
  const b = Lib.build('subt_m_5x6', ctx);
  ok(b.bounds.reps.min >= 1 && b.bounds.reps.max > b.bounds.reps.min);
  ok(b.bounds.repDur, 'rep duration should be editable');
});
t('every recovery segment names a modality and a reason', () => {
  const ctx = { zones: Zres.zones, unit: 'km', slotMin: 62 };
  Lib.TEMPLATES.forEach((tp) => {
    const b = Lib.build(tp.id, ctx);
    b.segments.filter((s) => s.phase === 'REC').forEach((s) => {
      ok(s.rec, tp.id + ' recovery with no modality');
      ok(s.rec.allow && s.rec.why, tp.id + ' modality missing text');
    });
  });
});
t('distance-based reps scale to the runner, not to the elite who invented them', () => {
  const fast = Z.resolve(Object.assign({}, baseState, { race: { distance: 5000, time: 840 } }));   // 14:00 5k
  const slow = Z.resolve(Object.assign({}, baseState, { race: { distance: 5000, time: 1500 } }));  // 25:00 5k
  const a = Lib.build('subt_s_400s', { zones: fast.zones, unit: 'km', slotMin: 62 });
  const b = Lib.build('subt_s_400s', { zones: slow.zones, unit: 'km', slotMin: 62 });
  ok(a.params.reps > b.params.reps, 'the faster runner should get more 400s (' + a.params.reps + ' vs ' + b.params.reps + ')');
  ok(a.dose.verdict !== 'high' && b.dose.verdict !== 'high');
});


/* ================= recovery prescriptions ================= */
t('every recovery modality is fully documented', () => {
  Object.keys(Lib.RECOVERY_MODES).forEach((k) => {
    const m = Lib.RECOVERY_MODES[k];
    eq(m.code, k, 'modality code mismatch for ' + k);
    ok(m.label && m.label.length > 3, k + ' has no label');
    ok(m.icon, k + ' has no icon');
    ok(m.allow && m.allow.length > 15, k + ' does not say what is allowed');
    ok(m.why && m.why.length > 30, k + ' does not say why');
    ok(m.paceMult || m.zone, k + ' has neither a pace multiplier nor a zone');
  });
});
t('recovery modalities are physiologically consistent with their sessions', () => {
  const HILL_OK = { walk_down: 1, downhill_jog: 1, uphill_return: 1, must_walk: 1, jog_or_walk: 1, full_rest: 1, walk_or_stand: 1 };
  const ACTIVE = { must_jog: 1, must_float: 1, jog_or_walk: 1, jog_walk_jog: 1, downhill_jog: 1 };
  [62, 122].forEach((slot) => {
    Lib.TEMPLATES.forEach((tp) => {
      const b = Lib.build(tp.id, { zones: Zres.zones, unit: 'km', slotMin: slot });
      b.segments.filter((s) => s.phase === 'REC').forEach((s) => {
        const c = s.rec && s.rec.code;
        ok(c, tp.id + ' has a recovery with no modality');
        // you cannot stand still or jog on the flat halfway up a hill
        if (tp.terrain === 'hill') ok(HILL_OK[c], tp.id + ' is a hill session but recovers with "' + c + '"');
        // oxygen kinetics matter in VO2max work, so the recovery must stay active
        if (/^vo2/.test(tp.stim || '')) ok(ACTIVE[c], tp.id + ' is VO2max work recovering passively with "' + c + '"');
        // threshold work and below should never demand complete standing rest
        if (/^(subt_|lt2|mp_|buildup)/.test(tp.stim || '')) ok(c !== 'full_rest', tp.id + ' demands full rest for threshold work');
      });
    });
  });
});
t('maximal hill sprints walk back down rather than jogging', () => {
  ['hill_sprints_10', 'hill_sprints_8s', 'hill_15s_steep', 'easy_strides_hill'].forEach((id) => {
    const b = Lib.build(id, { zones: Zres.zones, unit: 'km', slotMin: 62 });
    const rec = b.segments.find((s) => s.phase === 'REC');
    ok(rec, id + ' has no recovery');
    eq(rec.rec.code, 'walk_down', id + ' should walk back down, not ' + rec.rec.code);
  });
});
t('downhill reps recover on the way back up', () => {
  const b = Lib.build('downhill_reps', { zones: Zres.zones, unit: 'km', slotMin: 62 });
  eq(b.segments.find((s) => s.phase === 'REC').rec.code, 'uphill_return');
});
t('over/unders and alternations float, never jog', () => {
  ['ou_6x_2over_2under', 'ou_4x_3over_3under', 'ou_km_alt', 'ou_cont_wave', 'ou_mona', 'fart_mona', 'long_mp_alt'].forEach((id) => {
    const b = Lib.build(id, { zones: Zres.zones, unit: 'km', slotMin: id === 'long_mp_alt' ? 122 : 62 });
    ok(b.segments.some((s) => s.rec && s.rec.code === 'must_float'), id + ' has no float segment');
    ok(!b.segments.some((s) => s.rec && (s.rec.code === 'walk_or_stand' || s.rec.code === 'full_rest')),
      id + ' lets the float become a standing rest');
  });
});
t('repetition and special-endurance work gets a genuine recovery', () => {
  const FULLISH = { walk_or_stand: 1, full_rest: 1, must_walk: 1, walk_down: 1, must_jog: 1, jog_or_walk: 1, must_float: 1 };
  Lib.BY_STIM.rep_speed.concat(Lib.BY_STIM.special_endurance).forEach((tp) => {
    const b = Lib.build(tp.id, { zones: Zres.zones, unit: 'km', slotMin: 62 });
    b.segments.filter((s) => s.phase === 'REC').forEach((s) => {
      ok(FULLISH[s.rec.code], tp.id + ' recovers with "' + s.rec.code + '"');
    });
  });
});
t('Easy Interval Method uses equal-distance recoveries on the short reps', () => {
  [['eim_200s', 200], ['eim_300s', 300], ['eim_400s', 400]].forEach((pair) => {
    const tp = Lib.BY_ID[pair[0]];
    eq(tp.recDist, pair[1], pair[0] + ' recovery distance should equal the rep distance');
    eq(tp.rec, 'jog_walk_jog', pair[0] + ' should use Lok\'s jog-walk-jog recovery');
  });
  // the long reps are already sub-threshold, so the equal-distance rule is dropped
  eq(Lib.BY_ID.eim_1000s.recDur, 2);
  ok(!Lib.BY_ID.eim_1000s.recDist, 'the kilometre session should not use an equal-distance recovery');
});
t('every recovery modality is actually used by at least one workout', () => {
  const used = {};
  Lib.TEMPLATES.forEach((tp) => {
    [62, 122].forEach((slot) => {
      Lib.build(tp.id, { zones: Zres.zones, unit: 'km', slotMin: slot })
        .segments.forEach((s) => { if (s.rec) used[s.rec.code] = (used[s.rec.code] || 0) + 1; });
    });
  });
  Object.keys(Lib.RECOVERY_MODES).forEach((k) => ok(used[k], 'modality "' + k + '" is documented but never prescribed'));
});

/* ================= methods ================= */
t('every method reference resolves to a real stimulus or template', () => {
  Meth.METHODS.forEach((m) => {
    (m.variants || [{ id: undefined }]).forEach((v) => {
      for (let i = 0; i < m.cycleWeeks; i++) {
        const p = m.patternFor(i, { variant: v.id });
        const names = [];
        (p.q || []).forEach((q) => { if (typeof q === 'object') { names.push(q.am, q.pm); } else names.push(q); });
        if (p.long) names.push(p.long);
        if (p.easy) names.push(p.easy);
        names.forEach((n) => ok(Lib.BY_STIM[n] || Lib.BY_ID[n], m.id + ' references unknown ' + n));
        Object.keys(p.prefer || {}).forEach((k) => { if (p.prefer[k]) ok(Lib.BY_ID[p.prefer[k]], m.id + ' prefers unknown template ' + p.prefer[k]); });
        if (p.longPrefer) ok(Lib.BY_ID[p.longPrefer], m.id + ' longPrefer unknown');
      }
    });
  });
});
t('every method documents itself fully', () => {
  Meth.METHODS.forEach((m) => {
    ['name', 'short', 'tag', 'family', 'tid', 'summary', 'bestFor', 'research', 'why', 'qualityDays'].forEach((f) => {
      ok(m[f] && String(m[f]).length > 2, m.id + ' missing ' + f);
    });
    ok(Meth.TID[m.tid], m.id + ' unknown intensity distribution ' + m.tid);
    ok(m.cycleWeeks >= 1 && m.cycleWeeks <= 4, m.id + ' odd cycle length');
  });
});
t('method ids are unique', () => {
  const seen = {};
  Meth.METHODS.forEach((m) => { ok(!seen[m.id], 'duplicate method ' + m.id); seen[m.id] = 1; });
});

/* ================= planner ================= */
t('quality days are spread out, never back to back where avoidable', () => {
  // Fri rest, Sun long, 3 quality days: Tue/Thu/Sat is the only arrangement
  // with no two quality days adjacent.
  eq(JSON.stringify(Pl.placeQuality(5, 0, 3, 6)), JSON.stringify([2, 4, 6]));
  eq(JSON.stringify(Pl.placeQuality(5, 0, 2, 6)), JSON.stringify([2, 4]));
  // and it holds for every rest/long combination that leaves room
  for (let rest = 0; rest < 7; rest++) {
    for (let long = 0; long < 7; long++) {
      if (long === rest) continue;
      const days = Pl.placeQuality(rest, long, 3, (rest + 1) % 7);
      eq(days.length, 3, 'rest ' + rest + ' long ' + long);
      days.forEach((d) => ok(d !== rest && d !== long, 'quality landed on the rest or long day'));
      const sorted = days.slice().sort((a, b) => a - b);
      let adjacent = 0;
      for (let i = 1; i < sorted.length; i++) if (sorted[i] - sorted[i - 1] === 1) adjacent++;
      if ((sorted[0] - 0 + 7) % 7 === 0) adjacent++;
      // with 3 quality days plus a rest day and a long run in seven days,
      // one adjacency is sometimes forced — two never should be
      ok(adjacent <= 1, 'rest ' + rest + ' long ' + long + ' produced ' + adjacent + ' adjacent quality pairs: ' + sorted);
    }
  }
});
t('the default week matches the classic Tue/Thu/Sat shape', () => {
  const p = Pl.plan(baseState, Zres);
  p.weeks.forEach((w) => {
    const q = w.days.filter((d) => d.role === 'quality' || d.role === 'double').map((d) => d.dow).sort();
    const easy = w.days.filter((d) => d.role === 'easy').map((d) => d.dow).sort();
    q.forEach((a) => q.forEach((b) => {
      if (a !== b) ok(Math.abs(a - b) !== 1, 'quality days ' + a + ' and ' + b + ' are back to back');
    }));
    ok(easy.length >= 2, 'expected easy days between the quality days');
  });
});
t('the hardest session never sits the day before a quality long run', () => {
  Meth.METHODS.forEach((m) => {
    const st = Object.assign({}, baseState, { methodId: m.id, variant: m.variants ? m.variants[0].id : null, durationValue: 4 });
    const p = Pl.plan(st, Z.resolve(st));
    p.weeks.forEach((w) => {
      const longDay = w.days.find((d) => /^long/.test(d.role));
      if (!longDay) return;
      const longSess = longDay.sessions[0];
      const longHard = longSess && /^(long_prog|long_mp|long_subt)$/.test(longSess.stim);
      if (!longHard) return;
      const before = w.days.find((d) => U.diffDays(d.iso, longDay.iso) === 1);
      if (!before || (before.role !== 'quality' && before.role !== 'double')) return;
      const beforeRank = Math.max.apply(null, before.sessions.map((s) => Pl.INTENSITY[s.stim] || 3));
      const others = w.days.filter((d) => (d.role === 'quality' || d.role === 'double') && d !== before);
      if (!others.length) return;
      /* The guarantee is that the week's single hardest session is moved away
       * from a quality long run — not that the day before it is the easiest,
       * which is impossible for a method with two above-threshold sessions. */
      const hardestElsewhere = Math.max.apply(null, others.map((d) =>
        Math.max.apply(null, d.sessions.map((s) => Pl.INTENSITY[s.stim] || 3))));
      ok(beforeRank <= hardestElsewhere,
        m.id + ' week ' + (w.index + 1) + ': the week\'s hardest session is the day before a quality long run');
    });
  });
});
t('at most one heavy neuromuscular add-on per week', () => {
  Meth.METHODS.forEach((m) => {
    const st = Object.assign({}, baseState, { methodId: m.id, variant: m.variants ? m.variants[0].id : null, durationValue: 4 });
    const p = Pl.plan(st, Z.resolve(st));
    p.weeks.forEach((w) => {
      const heavy = w.days.filter((d) => d.sessions.some((s) => s.id === 'easy_strides_hill'));
      ok(heavy.length <= 1, m.id + ' week ' + (w.index + 1) + ' has ' + heavy.length + ' hill-sprint days');
    });
  });
});
t('every method plans cleanly in both modes', () => {
  let n = 0;
  Meth.METHODS.forEach((m) => {
    (m.variants || [{ id: undefined }]).forEach((v) => {
      ['continuous', 'race'].forEach((mode) => {
        n++;
        const st = Object.assign({}, baseState, {
          methodId: m.id, variant: v.id, mode: mode, durationValue: 6,
          raceId: 'hm', raceDate: '2027-02-28', taperMode: 'suggested'
        });
        const p = Pl.plan(st, Z.resolve(st));
        ok(p.weeks.length > 0, m.id + ' produced no weeks');
        p.weeks.forEach((w) => {
          eq(w.days.length, 7, m.id + ' week without 7 days');
          w.days.forEach((d) => {
            ok(d.sessions.length > 0, m.id + ' empty day');
            d.sessions.forEach((s) => ok(isFinite(s.totalMin), m.id + ' NaN duration'));
          });
        });
      });
    });
  });
  ok(n >= 50, 'expected to cover many configurations, covered ' + n);
});
t('the rest day and long run day land where asked', () => {
  for (let rest = 0; rest < 7; rest++) {
    const long = (rest + 2) % 7;
    const st = Object.assign({}, baseState, { restDay: rest, longDay: long });
    const p = Pl.plan(st, Z.resolve(st));
    p.weeks.forEach((w) => {
      const r = w.days.find((d) => d.dow === rest);
      const l = w.days.find((d) => d.dow === long);
      eq(r.role, 'rest', 'rest day ' + rest);
      ok(l.role === 'long' || l.role === 'race' || l.role === 'post-race', 'long day ' + long + ' got ' + l.role);
    });
  }
});
t('continuous mode honours weeks and months', () => {
  const w = Pl.plan(Object.assign({}, baseState, { durationValue: 9, durationUnit: 'weeks' }), Zres);
  eq(w.totalWeeks, 9);
  const m = Pl.plan(Object.assign({}, baseState, { durationValue: 3, durationUnit: 'months' }), Zres);
  eq(m.totalWeeks, 13);
});
t('race mode ends on race day with a race session', () => {
  const st = Object.assign({}, baseState, { mode: 'race', raceId: 'm', raceDate: '2027-02-28', taperMode: 'suggested' });
  const p = Pl.plan(st, Z.resolve(st));
  const last = p.weeks[p.weeks.length - 1];
  const day = last.days.find((d) => d.iso === '2027-02-28');
  ok(day, 'race day not in the final week');
  eq(day.role, 'race');
  ok(/RACE/.test(day.sessions[0].title));
  eq(p.taperDays, 16);
});
t('taper cuts volume progressively and keeps session frequency', () => {
  const st = Object.assign({}, baseState, { mode: 'race', raceId: 'm', raceDate: '2027-02-28', taperMode: 'suggested', startDate: '2026-12-07' });
  const p = Pl.plan(st, Z.resolve(st));
  const pw = p.summary.perWeek;
  const taperWeeks = pw.filter((w) => w.load.kind === 'taper');
  ok(taperWeeks.length >= 2, 'expected at least two taper weeks, got ' + taperWeeks.length);
  const normal = pw.filter((w) => w.load.kind === 'normal');
  const avgNormal = normal.reduce((a, w) => a + w.km, 0) / normal.length;
  const lastTraining = taperWeeks[taperWeeks.length - 1];
  // the final week includes the race itself, so measure the week before it
  const penult = taperWeeks[taperWeeks.length - 2];
  ok(penult.km < avgNormal * 0.85, 'penultimate taper week ' + penult.km + ' vs normal ' + avgNormal);
  ok(lastTraining.runDays >= 4, 'taper should keep frequency, got ' + lastTraining.runDays + ' run days');
});
t('custom taper length is used', () => {
  const st = Object.assign({}, baseState, { mode: 'race', raceId: 'm', raceDate: '2027-02-28', taperMode: 'custom', taperDays: 8 });
  const p = Pl.plan(st, Z.resolve(st));
  eq(p.taperDays, 8);
  eq(p.taper.start, U.addDays('2027-02-28', -7));
});
t('no strength work and no double days in the final ten days', () => {
  const st = Object.assign({}, baseState, { mode: 'race', raceId: 'm', raceDate: '2027-02-28', methodId: 'norwegian_double', variant: 'two_doubles', includeStrength: true });
  const p = Pl.plan(st, Z.resolve(st));
  p.weeks.forEach((w) => w.days.forEach((d) => {
    const dte = U.diffDays(d.iso, '2027-02-28');
    if (dte >= 0 && dte <= 10) {
      ok(!d.strength, 'strength scheduled ' + dte + ' days out');
      ok(d.role !== 'double', 'double day scheduled ' + dte + ' days out');
    }
  }));
});
t('excluding hills removes every hill session', () => {
  Meth.METHODS.forEach((m) => {
    const st = Object.assign({}, baseState, { methodId: m.id, variant: m.variants ? m.variants[0].id : null, excludeHills: true, durationValue: 4 });
    const p = Pl.plan(st, Z.resolve(st));
    p.weeks.forEach((w) => w.days.forEach((d) => d.sessions.forEach((s) => {
      eq(s.terrain === 'hill', false, m.id + ' still scheduled a hill session: ' + s.title);
    })));
  });
});
t('deload weeks land on the right cadence and reduce load', () => {
  const st = Object.assign({}, baseState, { deloadEvery: 4, durationValue: 8 });
  const p = Pl.plan(st, Z.resolve(st));
  const dl = p.summary.perWeek.filter((w) => w.load.kind === 'deload').map((w) => w.index);
  eq(JSON.stringify(dl), JSON.stringify([3, 7]));
  ok(p.summary.perWeek[3].km < p.summary.perWeek[2].km);
});
t('swapping a session keeps the stimulus', () => {
  const st = Object.assign({}, baseState, { overrides: { subt_m_5x6: { templateId: 'subt_m_ladder', params: null } } });
  const p = Pl.plan(st, Z.resolve(st));
  let found = false;
  p.weeks.forEach((w) => w.days.forEach((d) => d.sessions.forEach((s) => {
    if (s.id === 'subt_m_ladder') { found = true; eq(s.stim, 'subt_med'); ok(s.swapped); }
  })));
  ok(found, 'the swapped template never appeared');
});
t('editing reps through an override reaches the plan', () => {
  const st = Object.assign({}, baseState, { overrides: { subt_m_5x6: { templateId: null, params: { reps: 7 } } } });
  const p = Pl.plan(st, Z.resolve(st));
  let seen = null;
  p.weeks.forEach((w) => w.days.forEach((d) => d.sessions.forEach((s) => { if (s.id === 'subt_m_5x6') seen = s; })));
  ok(seen, 'session not found');
  eq(seen.params.reps, 7);
  ok(seen.edited);
});
t('weekly volume is in a believable range for the default setup', () => {
  const p = Pl.plan(baseState, Zres);
  p.summary.perWeek.forEach((w) => {
    ok(w.km > 60 && w.km < 110, 'week ' + (w.index + 1) + ' came out at ' + w.km + ' km');
    ok(w.runDays === 6, 'expected 6 run days, got ' + w.runDays);
  });
});
t('easy running dominates every method', () => {
  Meth.METHODS.forEach((m) => {
    const st = Object.assign({}, baseState, { methodId: m.id, variant: m.variants ? m.variants[0].id : null, durationValue: 4 });
    const p = Pl.plan(st, Z.resolve(st));
    ok(p.summary.tid.easy > 45, m.id + ' only ' + p.summary.tid.easy.toFixed(0) + '% easy');
    ok(p.summary.tid.hard < 25, m.id + ' ' + p.summary.tid.hard.toFixed(0) + '% hard');
  });
});


/* ================= distance suitability ================= */
t('every method declares race-distance suitability and a note', () => {
  Meth.METHODS.forEach((m) => {
    ok(m.dist && typeof m.dist === 'object', m.id + ' has no dist map');
    ok(m.distNote && m.distNote.length > 20, m.id + ' has no distance note');
    const keys = Object.keys(m.dist);
    ok(keys.length > 0, m.id + ' rates no distance');
    keys.forEach((k) => {
      ok(Meth.DISTANCES.some((d) => d.k === k), m.id + ' rates unknown distance ' + k);
      ok([1, 2, 3].indexOf(m.dist[k]) >= 0, m.id + ' bad rating for ' + k);
    });
    ok(keys.some((k) => m.dist[k] === 3), m.id + ' is not "built for" any distance');
  });
});
t('every race distance has methods built for it', () => {
  Meth.DISTANCES.forEach((d) => {
    const ideal = Meth.METHODS.filter((m) => Meth.suitability(m, d.k) === 3);
    ok(ideal.length >= 2, d.k + ' has only ' + ideal.length + ' method(s) built for it');
  });
});
t('suitability and bestDistances agree', () => {
  const m = Meth.get('hansons_sos');
  eq(Meth.suitability(m, 'm'), 3);
  eq(Meth.suitability(m, '800'), 0);
  ok(Meth.bestDistances(m).some((d) => d.k === 'm'));
  ok(!Meth.bestDistances(m).some((d) => d.k === '800'));
});
t('race ids map onto distance keys', () => {
  Pl.RACES.forEach((r) => {
    ok(Object.prototype.hasOwnProperty.call(Meth.RACE_TO_DIST, r.id), 'no distance mapping for race ' + r.id);
  });
  eq(Meth.RACE_TO_DIST.m, 'm');
  eq(Meth.RACE_TO_DIST['50k'], 'ultra');
});
t('a mismatched method and target race raises a notice', () => {
  const st = Object.assign({}, baseState, { methodId: 'billat_vvo2', mode: 'race', raceId: 'm', raceDate: '2027-03-28' });
  const p = Pl.plan(st, Z.resolve(st));
  ok(p.summary.notices.some((n) => /not a Marathon method/.test(n.text)), 'expected a suitability warning');
  const st2 = Object.assign({}, baseState, { methodId: 'hansons_sos', mode: 'race', raceId: 'm', raceDate: '2027-03-28' });
  const p2 = Pl.plan(st2, Z.resolve(st2));
  ok(!p2.summary.notices.some((n) => /not a/.test(n.text)), 'a matched method should not warn');
});

/* ================= the new methods ================= */
t('the library grew without breaking anything', () => {
  ok(Meth.METHODS.length >= 36, 'expected at least 36 methods, got ' + Meth.METHODS.length);
  ok(Lib.TEMPLATES.length >= 138, 'expected at least 138 workouts, got ' + Lib.TEMPLATES.length);
  ok(Object.keys(Lib.BY_STIM).length >= 33, 'expected at least 33 stimuli');
});
t('back-to-back weeks put two long runs on consecutive days', () => {
  const st = Object.assign({}, baseState, { methodId: 'koop_ultra', variant: 'alternate', durationValue: 4 });
  const p = Pl.plan(st, Z.resolve(st));
  const b2b = p.weeks.filter((w) => w.b2bDay != null);
  ok(b2b.length >= 1, 'no back-to-back week was produced');
  b2b.forEach((w) => {
    const first = w.days.find((d) => d.b2bFirst);
    const second = w.days.find((d) => d.b2bSecond);
    ok(first && second, 'back-to-back pair incomplete');
    eq(U.diffDays(first.iso, second.iso), 1, 'the two long runs must be consecutive');
    ok(second.sessions[0].stim === 'b2b_long', 'day two should carry the back-to-back stimulus');
    ok(first.sessions[0].totalMin > second.sessions[0].totalMin, 'day two should be the shorter of the pair');
  });
});
t('heart-rate-controlled sessions state the ceiling and the floor', () => {
  const b = Lib.build('gerschler_200', { zones: Zres.zones, unit: 'km', slotMin: 62 });
  const lbl = b.segments.find((s) => s.phase === 'LBL');
  ok(lbl, 'no rule line in the session');
  ok(/heart rate reaches/.test(lbl.text) && /falls to/.test(lbl.text), 'the rule must name both bounds');
  ok(/stop/.test(lbl.text), 'the rule must say when to stop');
});
t('build-up runs never contain a recovery', () => {
  ['buildup_kenyan', 'buildup_3stage', 'buildup_long_fin', 'buildup_2stage'].forEach((id) => {
    const b = Lib.build(id, { zones: Zres.zones, unit: 'km', slotMin: 62 });
    eq(b.segments.filter((s) => s.phase === 'REC').length, 0, id + ' has a recovery in it');
  });
});
t('build-up stages get progressively faster', () => {
  const b = Lib.build('buildup_kenyan', { zones: Zres.zones, unit: 'km', slotMin: 62 });
  const work = b.segments.filter((s) => s.phase === 'RUN' || s.phase === 'WORK');
  let prev = Infinity;
  work.forEach((s) => {
    if (!s.paceSec) return;
    ok(s.paceSec <= prev + 0.5, 'build-up went backwards at "' + s.text + '"');
    prev = s.paceSec;
  });
});
t('terrain-only stimuli substitute when hills are excluded', () => {
  ['mountain_vert', 'koop_ultra'].forEach((id) => {
    const st = Object.assign({}, baseState, { methodId: id, excludeHills: true, durationValue: 4 });
    const p = Pl.plan(st, Z.resolve(st));
    p.weeks.forEach((w) => w.days.forEach((d) => d.sessions.forEach((s) => {
      eq(s.terrain === 'hill', false, id + ' kept a hill session');
    })));
    ok(p.summary.notices.some((n) => /terrain-led/.test(n.text)), id + ' should warn that hills are its point');
  });
});
t('strides are not counted as high intensity', () => {
  const b = Lib.build('easy_strides', { zones: Zres.zones, unit: 'km', slotMin: 62 });
  eq(b.split.hard, 0, 'strides should not register as hard minutes');
});


/* ================= training load ================= */
t('session load is computed from pace alone and is plausible', () => {
  const lt = (Zres.zones.lt2.pace[0] + Zres.zones.lt2.pace[1]) / 2;
  const easy = Lib.build('easy_plain', { zones: Zres.zones, unit: 'km', slotMin: 60 });
  const subt = Lib.build('subt_m_5x6', { zones: Zres.zones, unit: 'km', slotMin: 62 });
  const vo2 = Lib.build('vo2_4x8', { zones: Zres.zones, unit: 'km', slotMin: 62 });
  const le = global.Load.sessionLoad(easy, lt), ls = global.Load.sessionLoad(subt, lt), lv = global.Load.sessionLoad(vo2, lt);
  ok(le > 20 && le < 70, '60 min easy scored ' + le);
  ok(ls > le && lv > le, 'quality sessions must outscore an easy run of the same length');
  ok(ls > 55 && ls < 115, '62 min sub-T scored ' + ls);
  // an hour at threshold is 100 by definition
  const probe = { segments: [{ min: 60, paceSec: lt, zone: 'lt2' }] };
  near(global.Load.sessionLoad(probe, lt), 100, 1);
});
t('the intensity factor is capped so sprints cannot dominate', () => {
  const lt = 260;
  const sprint = { segments: [{ min: 60, paceSec: 60, zone: 'rep' }] };   // absurdly fast
  eq(global.Load.sessionLoad(sprint, lt), Math.round(global.Load.IF_CAP * global.Load.IF_CAP * 100));
});
t('monotony rises when every day is the same size', () => {
  const flat = global.Load.monotonyOf([80, 80, 80, 80, 80, 80, 80]);
  const varied = global.Load.monotonyOf([40, 120, 35, 130, 0, 45, 150]);
  ok(flat.monotony > varied.monotony, 'a flat week should be more monotonous');
  eq(varied.monotony < 2, true, 'a properly varied week should sit under 2.0');
});
t('a plan carries load statistics on every week', () => {
  const p = Pl.plan(baseState, Zres);
  ok(p.summary.load, 'no load block');
  eq(p.summary.load.perWeek.length, p.totalWeeks);
  p.summary.load.perWeek.forEach((w) => {
    ok(w.load > 0, 'week with no load');
    ok(w.monotony >= 0, 'bad monotony');
    ok(w.qualityShare >= 0 && w.qualityShare <= 100, 'quality share out of range: ' + w.qualityShare);
  });
  ok(p.summary.perWeek[0].loadStats, 'load stats not attached to the summary');
});
t('too many quality days for the volume is flagged', () => {
  // three quality days on a deliberately tiny weekly volume
  const st = Object.assign({}, baseState, { weekdayMin: 30, longMin: 50, methodId: 'nsa_pure' });
  const p = Pl.plan(st, Z.resolve(st));
  ok(p.summary.notices.some((n) => /quality session/.test(n.text)), 'expected a quality-density warning');
});

/* ================= weekly volume as an input ================= */
t('the solver hits a kilometre target', () => {
  [70, 85, 100].forEach((target) => {
    const st = Object.assign({}, baseState, { volumeMode: 'drive', weeklyTarget: target, weeklyTargetUnit: 'km' });
    const p = Pl.plan(st, Zres);
    ok(p.volumeFit, 'no volume fit');
    ok(Math.abs(p.summary.avgKm - target) / target < 0.04, 'target ' + target + ' km produced ' + p.summary.avgKm);
    eq(p.weekdayMin, p.volumeFit.weekdayMin);
  });
});
t('the solver hits a minutes target, independent of the pace model', () => {
  const mk = (raceTime) => {
    const st = Object.assign({}, baseState, { race: { distance: 42195, time: raceTime }, volumeMode: 'drive', weeklyTarget: 420, weeklyTargetUnit: 'min' });
    return Pl.plan(st, Z.resolve(st));
  };
  const fast = mk(9000), slow = mk(16200);
  ok(Math.abs(fast.summary.avgMin - 420) < 15, 'fast runner got ' + fast.summary.avgMin + ' min');
  ok(Math.abs(slow.summary.avgMin - 420) < 15, 'slow runner got ' + slow.summary.avgMin + ' min');
  // a time target must give the same slot length regardless of how fast you run
  eq(fast.volumeFit.weekdayMin, slow.volumeFit.weekdayMin);
});
t('drift from a stated volume is flagged in inform mode', () => {
  const st = Object.assign({}, baseState, { volumeMode: 'inform', weeklyTarget: 55, weeklyTargetUnit: 'km' });
  const p = Pl.plan(st, Zres);
  ok(p.summary.notices.some((n) => /averages/.test(n.text)), 'expected a drift warning');
  const ok2 = Object.assign({}, baseState, { volumeMode: 'inform', weeklyTarget: Math.round(Pl.plan(baseState, Zres).summary.avgKm), weeklyTargetUnit: 'km' });
  ok(!Pl.plan(ok2, Zres).summary.notices.some((n) => /averages/.test(n.text)), 'a matching target should not warn');
});

/* ================= progression ================= */
t('progression grows the quality dose and holds templates steady in a cycle', () => {
  const st = Object.assign({}, baseState, { progression: 'standard', durationValue: 16 });
  const p = Pl.plan(st, Z.resolve(st));
  const tue = p.weeks.map((w) => w.days.find((d) => d.role === 'quality')).filter(Boolean).map((d) => d.sessions[0]);
  ok(tue[15].quality > tue[0].quality, 'quality did not grow: ' + tue[0].quality + ' -> ' + tue[15].quality);
  // the same template must repeat within a cycle so a session can be measured against itself
  eq(tue[0].id, tue[1].id, 'template changed inside a cycle');
  eq(tue[1].id, tue[2].id, 'template changed inside a cycle');
});
t('progression never pushes a session past its effective dose range', () => {
  ['gentle', 'standard'].forEach((mode) => {
    const st = Object.assign({}, baseState, { progression: mode, durationValue: 52 });
    const p = Pl.plan(st, Z.resolve(st));
    p.weeks.forEach((w) => w.days.forEach((d) => d.sessions.forEach((s) => {
      if (s.dose) ok(s.dose.verdict !== 'high', mode + ' week ' + (w.index + 1) + ': ' + s.title + ' reached a "high" dose');
    })));
  });
});
t('progression is bounded over a long plan', () => {
  const st = Object.assign({}, baseState, { progression: 'standard', durationValue: 52 });
  const p = Pl.plan(st, Z.resolve(st));
  const last = p.weeks[p.weeks.length - 1].load;
  ok(last.progression, 'no progression data on the final week');
  ok(last.progression.scale <= Pl.PROGRESSION.standard.ceiling + 0.001, 'progression exceeded its ceiling: ' + last.progression.scale);
  ok(last.progression.capped, 'a year-long plan should reach the ceiling');
});
t('progression off leaves every cycle identical', () => {
  const p = Pl.plan(Object.assign({}, baseState, { progression: 'off', durationValue: 12 }), Zres);
  p.weeks.forEach((w) => ok(!w.load.progression || w.load.progression.scale === 1, 'week ' + (w.index + 1) + ' was scaled'));
});

/* ================= zone reconciliation ================= */
t('a pace and heart rate taken from the prescribed bands reconcile', () => {
  const z = Z.resolve(Object.assign({}, baseState, { race: { distance: 42195, time: 11700 } }));
  const pace = (z.zones.subt_med.paceRaw[0] + z.zones.subt_med.paceRaw[1]) / 2;
  const hr = Math.round((z.zones.subt_med.hr.min + z.zones.subt_med.hr.max) / 2);
  const r = Z.reconcile(z, pace, hr, 25);
  eq(r.verdict, 'agree', 'self-consistent inputs gave ' + r.verdict + ' (' + Math.round(r.deltaSec) + ' s/km)');
});
t('reconciliation detects an anchor being off in each direction', () => {
  const z = Z.resolve(Object.assign({}, baseState, { race: { distance: 42195, time: 11700 } }));
  const pace = (z.zones.subt_med.paceRaw[0] + z.zones.subt_med.paceRaw[1]) / 2;
  const mid = (z.zones.subt_med.hr.min + z.zones.subt_med.hr.max) / 2;
  eq(Z.reconcile(z, pace, Math.round(mid + 10), 25).verdict, 'pace_optimistic');
  eq(Z.reconcile(z, pace, Math.round(mid - 10), 25).verdict, 'pace_conservative');
});
t('reconciliation refuses observations it cannot use', () => {
  const z = Z.resolve(Object.assign({}, baseState, { race: { distance: 42195, time: 11700 } }));
  eq(Z.reconcile(z, 400, 120, 40).outOfRange, 'low');
  eq(Z.reconcile(z, 230, 195, 15).outOfRange, 'high');
  ok(Z.reconcile(z, 270, 168, 5).caveats.some((c) => /Ten minutes/.test(c)), 'a short effort should be caveated');
});
t('a stale race result is flagged', () => {
  const old = Object.assign({}, baseState, { raceDate1: U.addDays(U.todayISO(), -200) });
  ok(Pl.plan(old, Zres).summary.notices.some((n) => /months old/.test(n.text)), 'expected a staleness warning');
  const recent = Object.assign({}, baseState, { raceDate1: U.addDays(U.todayISO(), -20) });
  ok(!Pl.plan(recent, Zres).summary.notices.some((n) => /old/.test(n.text)), 'a recent race should not warn');
  const future = Object.assign({}, baseState, { raceDate1: U.addDays(U.todayISO(), 30) });
  ok(Pl.plan(future, Zres).summary.notices.some((n) => /future/.test(n.text)), 'a future-dated race should warn');
});


/* ================= intervals.icu export ================= */
const DX = global.DeviceExport;
t('every intervals.icu step line is valid syntax', () => {
  const p = Pl.plan(baseState, Zres);
  const styles = [
    { target: 'pace', paceStyle: 'percent' }, { target: 'pace', paceStyle: 'absolute' },
    { target: 'hr' }, { target: 'none' }
  ];
  // the documented forms: duration or distance, then an optional target
  const END = '(\\d+h)?(\\d+m)?(\\d+s)?|[\\d.]+(km|mi|mtr)';
  const TGT = '(\\d+(-\\d+)?% (Pace|HR|LTHR))|(\\d+:\\d\\d(-\\d+:\\d\\d)?/(km|mi) Pace)|(Z\\d(-Z\\d)? (Pace|HR))';
  const RE = new RegExp('^- (.*? )?(' + END + ')( (' + TGT + '))?$');
  styles.forEach((o) => {
    const text = DX.icuPlanText(p, baseState, Zres, Object.assign({ lthr: baseState.lthr }, o));
    const lines = text.split('\n').filter((l) => l.startsWith('- '));
    ok(lines.length > 20, 'too few steps for ' + JSON.stringify(o));
    lines.forEach((l) => ok(RE.test(l), JSON.stringify(o) + ' produced an unparseable line: ' + l));
  });
});
t('repeat blocks are well formed and never nested', () => {
  const text = DX.icuPlanText(Pl.plan(baseState, Zres), baseState, Zres, {});
  const lines = text.split('\n');
  let open = 0;
  lines.forEach((l, i) => {
    if (/^\w.*\s\d+x$/.test(l)) {
      open++;
      eq(lines[i - 1], '', 'no blank line before a repeat header: ' + l);
      ok(/^- /.test(lines[i + 1]), 'repeat header not followed by a step: ' + l);
    }
    if (/^- /.test(l) && open > 1) throw new Error('nested repeat');
    if (l === '') open = 0;
  });
  ok(text.indexOf('x\n\n') === -1, 'empty repeat block');
});
t('repeats are detected and collapse the step count', () => {
  const st = Object.assign({}, baseState, { methodId: 'nsa_plus' });
  const p = Pl.plan(st, Z.resolve(st));
  const s = p.weeks[0].days.find((d) => d.role === 'quality').sessions[0];
  const g = DX.groupRepeats(s.segments.filter((x) => x.phase !== 'LBL'));
  ok(g.some((x) => x.reps > 1), 'a rep workout produced no repeat block');
  const flat = g.reduce((n, x) => n + x.reps * x.block.length, 0);
  eq(flat, s.segments.filter((x) => x.phase !== 'LBL').length, 'grouping lost or duplicated steps');
});
t('pace percentages are the right way round', () => {
  const lt = DX.thresholdOf(Zres);
  ok(DX.icuPct(lt * 0.9, lt) > 100, 'faster than threshold must be over 100%');
  ok(DX.icuPct(lt * 1.3, lt) < 100, 'slower than threshold must be under 100%');
  eq(DX.icuPct(lt, lt), 100);
});
t('easy and recovery steps carry no target unless asked', () => {
  const p = Pl.plan(baseState, Zres);
  const s = p.weeks[0].days.find((d) => d.role === 'quality').sessions[0];
  const off = DX.icuWorkout(s, Zres, { notes: false }).description.split('\n');
  off.forEach((l) => { if (/Warm-up|Cool-down|Recovery/.test(l)) ok(!/Pace|HR/.test(l), 'target leaked onto an easy step: ' + l); });
  const on = DX.icuWorkout(s, Zres, { notes: false, easyTargets: true }).description;
  ok(/Warm-up [^\n]*Pace/.test(on), 'easyTargets did not add a target');
});
t('widening a range moves both bounds outwards', () => {
  const p = Pl.plan(baseState, Zres);
  const s = p.weeks[0].days.find((d) => d.role === 'quality').sessions[0];
  const o = { notes: false, paceStyle: 'absolute', unit: 'km' };
  const tight = DX.icuWorkout(s, Zres, o).description;
  const wide = DX.icuWorkout(s, Zres, Object.assign({}, o, { padSec: 10 })).description;
  ok(tight !== wide, 'padding changed nothing');
  const g = (x) => (x.match(/(\d+):(\d\d)-(\d+):(\d\d)\/km/) || []).slice(1).map(Number);
  const a = g(tight), b = g(wide);
  ok(b[0] * 60 + b[1] > a[0] * 60 + a[1], 'slow bound did not widen');
  ok(b[2] * 60 + b[3] < a[2] * 60 + a[3], 'fast bound did not widen');
});
t('the bulk JSON is shaped for the intervals.icu events endpoint', () => {
  const p = Pl.plan(baseState, Zres);
  const ev = JSON.parse(DX.icuBulkJSON(p, baseState, Zres, {}));
  const n = p.weeks.reduce((a, w) => a + w.days.reduce((b, d) => b + d.sessions.length, 0), 0);
  eq(ev.length, n, 'every day should reach the calendar, rest days as notes');
  ok(ev.some((e) => e.category === 'NOTE'), 'rest days should become notes');
  ok(ev.filter((e) => e.category === 'WORKOUT').length > 0, 'no workouts');
  const ids = {};
  ev.forEach((e) => {
    ok(e.category === 'WORKOUT' || e.category === 'NOTE', 'bad category: ' + e.category);
    if (e.category === 'WORKOUT') { eq(e.type, 'Run'); ok(e.description, 'empty workout'); }
    ok(/^\d{4}-\d\d-\d\dT/.test(e.start_date_local), 'bad date: ' + e.start_date_local);
    ok(e.name, 'unnamed event');
    ok(!ids[e.external_id], 'duplicate external_id: ' + e.external_id);
    ids[e.external_id] = 1;
  });
});

/* ================= qdomyos-zwift export ================= */
t('the XML matches the shape qdomyos-zwift parses', () => {
  const p = Pl.plan(baseState, Zres);
  const s = p.weeks[0].days.find((d) => d.role === 'quality').sessions[0];
  const x = DX.qzXML(s, Zres, baseState, {});
  ok(x.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<rows device="treadmill">'), 'bad header');
  ok(x.trim().endsWith('</rows>'), 'bad footer');
  const rows = x.match(/<row [^>]*>/g) || [];
  eq(rows.length, s.segments.filter((g) => g.phase !== 'LBL').length);
  rows.forEach((r) => {
    ok(/duration="\d\d:\d\d:\d\d"/.test(r), 'bad duration: ' + r);
    ok(/speed="\d+(\.\d+)?"/.test(r), 'bad speed: ' + r);
    ok(/forcespeed="1"/.test(r), 'missing forcespeed: ' + r);
    ok(/looptimehr="\d+"/.test(r), 'missing looptimehr: ' + r);
  });
  eq((x.match(/<textevent timeoffset="0" message="[^"]*"\/>/g) || []).length, rows.length);
});
t('speed is km per hour, rounded to the belt step', () => {
  const o = { step: 0.1, maxSpeed: 20, minSpeed: 1 };
  eq(DX.qzSpeed(360, o), 10);          // 6:00/km  -> 10.0 km/h
  eq(DX.qzSpeed(240, o), 15);          // 4:00/km  -> 15.0 km/h
  eq(DX.qzSpeed(243.8, o), 14.8);
  eq(DX.qzSpeed(180, o), 20);          // 3:00/km  -> 20.0 km/h
  eq(DX.qzSpeed(150, o), 20, 'must be capped at the belt limit');
  eq(DX.qzSpeed(0, o), 0);
  eq(DX.qzSpeed(240, { step: 0.5, maxSpeed: 20, minSpeed: 1 }), 15);
  eq(DX.qzSpeed(250, { step: 0.5, maxSpeed: 20, minSpeed: 1 }), 14.5);
});
t('durations round-trip through the clock format', () => {
  eq(DX.qzClock(0), '00:00:00');
  eq(DX.qzClock(90), '00:01:30');
  eq(DX.qzClock(3600), '01:00:00');
  eq(DX.qzClock(62 * 60), '01:02:00');
  const p = Pl.plan(baseState, Zres);
  p.weeks[0].days.forEach((d) => d.sessions.forEach((s) => {
    const x = DX.qzXML(s, Zres, baseState, {});
    const secs = (x.match(/duration="(\d\d):(\d\d):(\d\d)"/g) || [])
      .map((m) => m.match(/(\d\d):(\d\d):(\d\d)/).slice(1).map(Number))
      .reduce((a, h) => a + h[0] * 3600 + h[1] * 60 + h[2], 0);
    near(secs / 60, s.totalMin, 1.5, s.title + ' lost time in export');
  }));
});
t('standing rest writes speed zero and walk rest writes a walk', () => {
  const st = Object.assign({}, baseState, { methodId: 'nsa_plus' });
  const p = Pl.plan(st, Z.resolve(st));
  const s = p.weeks[0].days.find((d) => d.role === 'quality').sessions[0];
  ok(/speed="0"/.test(DX.qzXML(s, Zres, st, { restMode: 'stand' })), 'standing rest did not stop the belt');
  ok(/speed="5"/.test(DX.qzXML(s, Zres, st, { restMode: 'walk', walkSpeed: 5 })), 'walk rest did not use the walk speed');
  ok(!/speed="0"/.test(DX.qzXML(s, Zres, st, { restMode: 'prescribed' })), 'prescribed rest should keep the belt moving');
});
t('a slow belt caps or omits the segments it cannot run', () => {
  const p = Pl.plan(baseState, Zres);
  const fast = { maxSpeed: 12, overspeed: 'cap' };
  let capped = 0, speeds = [];
  p.weeks[0].days.forEach((d) => d.sessions.forEach((s) => {
    const x = DX.qzXML(s, Zres, baseState, fast);
    (x.match(/speed="([\d.]+)"/g) || []).forEach((m) => speeds.push(Number(m.match(/[\d.]+/)[0])));
    if (/capped at belt max/.test(x)) capped++;
  }));
  ok(capped > 0, 'a 12 km/h belt should have capped something');
  ok(Math.max.apply(null, speeds) <= 12, 'a speed exceeded the belt limit: ' + Math.max.apply(null, speeds));
  ok(DX.qzWarnings(p, baseState, Zres, fast).length > 0, 'capping was not reported');

  // omitting must take the orphaned recoveries with the reps
  const omit = { maxSpeed: 16, overspeed: 'omit' };
  p.weeks[0].days.forEach((d) => d.sessions.forEach((s) => {
    const r = DX.qzRows(s, Zres, baseState, omit);
    if (!r.dropped.length) return;
    r.rows.forEach((row, i) => {
      if (!/Recovery/.test(row.message)) return;
      ok(r.rows[i - 1] && !/Recovery/.test(r.rows[i - 1].message) ||
         r.rows[i + 1] && !/Recovery/.test(r.rows[i + 1].message), 'orphaned recovery left in ' + s.title);
    });
  }));
});
t('every session in a plan exports to a uniquely named file', () => {
  const p = Pl.plan(Object.assign({}, baseState, { durationValue: 6 }), Zres);
  const files = DX.qzFiles(p, baseState, Zres, {});
  const seen = {};
  files.forEach((f) => {
    ok(/^W\d\d_\d{4}-\d\d-\d\d_[\w-]+\.xml$/.test(f.name), 'bad filename: ' + f.name);
    ok(!seen[f.name], 'duplicate filename: ' + f.name);
    seen[f.name] = 1;
    ok(f.xml.indexOf('<row ') > 0, 'empty workout: ' + f.name);
  });
});
t('text that would break the XML is escaped', () => {
  const s = { segments: [{ phase: 'RUN', min: 10, paceSec: 300, text: 'Rep "A" & <b> 3 min' }] };
  const x = DX.qzXML(s, Zres, baseState, {});
  ok(x.indexOf('&quot;A&quot; &amp; &lt;b&gt;') > 0, 'not escaped: ' + x);
  ok(x.indexOf('<b>') === -1, 'raw markup survived');
});


t('a single session can be exported on its own', () => {
  const p = Pl.plan(baseState, Zres);
  const w = p.weeks[1];
  const d = w.days.find((x) => x.sessions.some((s) => s.quality > 0));
  const s = d.sessions[0];

  // the shape the session menu hands to the calendar exporter
  const one = { weeks: [{ index: w.index, label: w.label, load: w.load, days: [{ iso: d.iso, dow: d.dow, role: d.role, sessions: [s] }] }], method: p.method, totalWeeks: 1 };
  const ics = Ex.toICS(one, baseState);
  eq((ics.match(/BEGIN:VEVENT/g) || []).length, 1, 'expected exactly one event');
  ok(ics.indexOf('DTSTART;VALUE=DATE:' + d.iso.replace(/-/g, '')) > 0, 'wrong date');
  ok(/END:VCALENDAR\s*$/.test(ics), 'calendar not closed');

  // and the two device formats for the same session
  const wk = DX.icuWorkout(s, Zres, { unit: 'km', lthr: baseState.lthr });
  ok(wk.name && wk.description.split('\n').some((l) => l.startsWith('- ')), 'no steps in the single-session workout');
  const xml = DX.qzXML(s, Zres, baseState, {});
  eq((xml.match(/<row /g) || []).length, s.segments.filter((g) => g.phase !== 'LBL').length);
});
t('a rest day exports nothing rather than an empty file', () => {
  const p = Pl.plan(baseState, Zres);
  let rest = null;
  p.weeks[0].days.forEach((d) => d.sessions.forEach((s) => {
    if (!(s.segments || []).filter((g) => g.phase !== 'LBL' && g.min > 0).length) rest = s;
  }));
  ok(rest, 'no rest day in the plan to test');
  eq(DX.qzFiles({ weeks: [{ index: 0, label: 'x', load: {}, days: [{ iso: '2026-01-01', dow: 1, sessions: [rest] }] }] }, baseState, Zres, {}).length, 0);
});


/* ================= acting on a zone check ================= */
const chkState = { unit: 'km', lthr: 178, sex: 'm', race: { distance: 21097.5, time: 5100 }, paceSource: 'suggested', hrSource: 'suggested', weather: 'ideal' };
const chkZ = Z.resolve(chkState);
const chkLt = (chkZ.zones.lt2.paceRaw[0] + chkZ.zones.lt2.paceRaw[1]) / 2;

t('the race back-solver lands on the threshold it was asked for', () => {
  [chkLt - 20, chkLt - 5, chkLt + 8, chkLt + 25].forEach((target) => {
    const r = Z.solveRaceTimeFor(chkState, target, Z.resolve);
    ok(r, 'no solution for ' + Math.round(target));
    near(r.achieved, target, 0.5, 'solved to ' + Math.round(r.achieved) + ' not ' + Math.round(target));
    // and the direction must make sense: a slower threshold needs a slower race
    if (target > chkLt) ok(r.time > chkState.race.time, 'a slower target gave a faster race time');
    else ok(r.time < chkState.race.time, 'a faster target gave a slower race time');
  });
});
t('the back-solver refuses targets it cannot reach', () => {
  eq(Z.solveRaceTimeFor(chkState, 20, Z.resolve), null, 'accepted an impossible threshold');
  eq(Z.solveRaceTimeFor(chkState, 2000, Z.resolve), null, 'accepted an absurd threshold');
  eq(Z.solveRaceTimeFor({ unit: 'km', lthr: 178 }, chkLt, Z.resolve), null, 'solved with no race');
});
t('applying the race repair actually moves the zones onto the reading', () => {
  const rec = Z.reconcile(chkZ, 265, 170, 25);
  const sug = Z.suggest(chkZ, rec, chkState, [], Z.resolve);
  const act = sug.actions.find((a) => a.id === 'race');
  ok(act, 'no race action offered');
  const after = Z.resolve(Object.assign({}, chkState, { race: { distance: chkState.race.distance, time: act.apply.raceTime } }));
  const newLt = (after.zones.lt2.paceRaw[0] + after.zones.lt2.paceRaw[1]) / 2;
  near(newLt, rec.impliedLt, 1.5, 'applying the fix did not reach the implied threshold');
  // re-checking the same run against the repaired zones must now agree
  eq(Z.reconcile(after, 265, 170, 25).verdict, 'agree', 'the repair did not settle the disagreement');
});
t('the LTHR repair is the inverse of the reconciliation', () => {
  // a pace and heart rate drawn from the app's own bands must imply the same LTHR
  const mid = (chkZ.zones.subt_med.paceRaw[0] + chkZ.zones.subt_med.paceRaw[1]) / 2;
  const hr = Math.round((chkZ.zones.subt_med.hr.min + chkZ.zones.subt_med.hr.max) / 2);
  near(Z.solveLthrFor(chkZ, mid, hr), 178, 1.5, 'round trip through the ladder lost the LTHR');
  // and applying it must settle the disagreement
  const rec = Z.reconcile(chkZ, 265, 170, 25);
  const sug = Z.suggest(chkZ, rec, chkState, [], Z.resolve);
  const act = sug.actions.find((a) => a.id === 'lthr');
  if (act) {
    const after = Z.resolve(Object.assign({}, chkState, { lthr: act.apply.lthr }));
    eq(Z.reconcile(after, 265, 170, 25).verdict, 'agree', 'the LTHR repair did not settle it');
  }
});
t('a large LTHR correction is flagged rather than offered flatly', () => {
  const rec = Z.reconcile(chkZ, 275, 172, 25);
  const sug = Z.suggest(chkZ, rec, chkState, [], Z.resolve);
  const act = sug.actions.find((a) => a.id === 'lthr');
  if (act && Math.abs(act.apply.lthr - 178) > 8) {
    ok(act.implausible, 'a big LTHR jump was not flagged');
    ok(/large correction/.test(act.why), 'the caution text is missing');
  }
});
t('agreement offers no repairs at all', () => {
  const mid = (chkZ.zones.subt_med.paceRaw[0] + chkZ.zones.subt_med.paceRaw[1]) / 2;
  const hr = Math.round((chkZ.zones.subt_med.hr.min + chkZ.zones.subt_med.hr.max) / 2);
  const sug = Z.suggest(chkZ, Z.reconcile(chkZ, mid, hr, 25), chkState, [], Z.resolve);
  eq(sug.verdict, 'agree');
  eq(sug.actions.length, 0, 'offered a repair when nothing was wrong');
  eq(sug.recommend, 'none');
});
t('confidence tracks agreement between readings, not their number', () => {
  const rec = Z.reconcile(chkZ, 265, 170, 25);
  const mk = (vals) => Z.suggest(chkZ, rec, chkState, vals.map((v) => ({ impliedLt: v })), Z.resolve);
  eq(mk([260]).summary.confidence, 'weak', 'one reading should never be strong');
  eq(mk([260, 263]).summary.confidence, 'fair');
  eq(mk([260, 263, 261]).summary.confidence, 'good');
  eq(mk([245, 263, 280]).summary.confidence, 'weak', 'scattered readings must not count as evidence');
  // a weak signal must never recommend a change
  eq(mk([245, 263, 280]).recommend, 'wait');
  eq(mk([260]).recommend, 'wait');
  ok(mk([260, 263, 261]).recommend !== 'wait', 'tight readings should recommend a repair');
});
t('the suggestion works from the median of the record, not the latest reading', () => {
  const rec = Z.reconcile(chkZ, 265, 170, 25);
  const sug = Z.suggest(chkZ, rec, chkState, [{ impliedLt: 250 }, { impliedLt: 256 }, { impliedLt: 300 }], Z.resolve);
  eq(Math.round(sug.target), 256, 'did not use the median');
  eq(sug.summary.n, 3);
});
t('every offered repair carries what it would change', () => {
  const sug = Z.suggest(chkZ, Z.reconcile(chkZ, 265, 170, 25), chkState, [], Z.resolve);
  sug.actions.forEach((a) => {
    ok(a.id && a.label && a.detail && a.why, 'incomplete action: ' + a.id);
    if (a.apply) {
      ok(a.from && a.to, a.id + ' does not say what it changes');
      Object.keys(a.apply).forEach((k) => ok(['raceTime', 'lthr'].indexOf(k) >= 0, a.id + ' writes an unexpected key: ' + k));
    }
  });
  ok(sug.actions.some((a) => a.id === 'wait'), 'doing nothing was not offered');
});

/* ================= Vickers-Vertosick ================= */
t('the marathon model reproduces its published behaviour', () => {
  // from a 1:45 half: about 20 min slower than Riegel at 20 mi/wk, about 1 at 60
  const at = (mi) => E.VV.predict(21097.5, 6300, mi * 1.609344);
  near(at(20).deltaSec / 60, 19, 2, 'the low-mileage correction is off');
  near(at(60).deltaSec / 60, 0, 1.5, 'the high-mileage correction is off');
  // more volume always predicts a faster marathon
  let prev = Infinity;
  [30, 50, 70, 90, 110].forEach((km) => {
    const r = E.VV.predict(21097.5, 5100, km);
    ok(r.sec < prev, 'more volume did not predict a faster marathon at ' + km);
    prev = r.sec;
  });
});
t('the marathon model refuses inputs it was not fitted for', () => {
  eq(E.VV.predict(42195, 10800, 80), null, 'predicted a marathon from a marathon');
  eq(E.VV.predict(3000, 600, 80), null, 'predicted from a 3 km');
  eq(E.VV.predict(21097.5, 5100, 0), null, 'predicted with no volume');
  eq(E.VV.predict(21097.5, 5100, null), null);
  ok(E.VV.predict(21097.5, 5100, 10).outsideFit, 'did not flag volume below the fitted range');
  ok(E.VV.predict(21097.5, 5100, 200).outsideFit, 'did not flag volume above the fitted range');
  ok(!E.VV.predict(21097.5, 5100, 80).outsideFit, 'flagged a volume well inside the range');
});
t('the marathon model is slower than Riegel across the recreational range', () => {
  [[10000, 2400], [21097.5, 5100], [21097.5, 7200], [15000, 3900]].forEach(([d, s]) => {
    const r = E.VV.predict(d, s, 55);
    ok(r.sec > r.riegelSec, 'was not more conservative than Riegel for ' + d + 'm in ' + s + 's');
  });
});


/* ================= manual fatigue exponent ================= */
const kState = { unit: 'km', lthr: 178, sex: 'm', race: { distance: 21097.5, time: 5100 }, paceSource: 'suggested', hrSource: 'suggested', weather: 'ideal' };

t('the manual exponent appears only when it is switched on', () => {
  const off = Z.resolve(kState);
  ok(!off.paceSets.models.some((m) => m.id === 'manualk'), 'leaked in while off');
  const noVal = Z.resolve(Object.assign({}, kState, { useManualK: true, manualK: null }));
  ok(!noVal.paceSets.models.some((m) => m.id === 'manualk'), 'resolved with no value');
  const on = Z.resolve(Object.assign({}, kState, { useManualK: true, manualK: 1.09 }));
  ok(on.paceSets.models.some((m) => m.id === 'manualk'), 'missing when on');
});
t('the exponent does what an exponent is supposed to do', () => {
  const at = (k) => {
    const z = Z.resolve(Object.assign({}, kState, { useManualK: true, manualK: k }));
    return z.computed.manualK.predict;
  };
  // the race itself is always echoed back unchanged, whatever k is
  [1.02, 1.06, 1.12].forEach((k) => near(at(k)(21097.5), 5100, 1, 'k = ' + k + ' moved the input race'));
  // a bigger exponent means fading more: slower long, faster short
  let lastLong = 0, lastShort = Infinity;
  [1.02, 1.06, 1.10, 1.14].forEach((k) => {
    const p = at(k);
    ok(p(42195) > lastLong, 'a higher k did not slow the marathon');
    ok(p(5000) < lastShort, 'a higher k did not speed up the 5 km');
    lastLong = p(42195); lastShort = p(5000);
  });
  // k = 1.06 must agree with the plain Riegel projection
  near(at(1.06)(42195), 5100 * Math.pow(42195 / 21097.5, 1.06), 1);
});
t('a manual exponent reproduces a two-race fit when given its own k', () => {
  const two = Object.assign({}, kState, { race2: { distance: 10000, time: 2250 } });
  const zTwo = Z.resolve(two);
  const fitted = zTwo.computed.two.metrics.k;
  ok(isFinite(fitted), 'no fitted exponent');
  const zK = Z.resolve(Object.assign({}, two, { useManualK: true, manualK: fitted }));
  const mk = zK.paceSets.models.find((m) => m.id === 'manualk');
  const tr = zK.paceSets.models.find((m) => m.id === 'tworace');
  ok(mk && tr, 'both models should be present');
  // the two-race model derives its threshold the same way, from the same exponent
  near(mk.zones.lt2[0], tr.zones.lt2[0], 1.5, 'the same exponent gave a different threshold');
  near(mk.zones.lt2[1], tr.zones.lt2[1], 1.5);
});
t('the manual exponent produces a complete, ordered zone ladder', () => {
  const z = Z.resolve(Object.assign({}, kState, { useManualK: true, manualK: 1.085, paceSource: 'manualk' }));
  const m = z.paceSets.models.find((x) => x.id === 'manualk');
  Z.ZONE_KEYS.forEach((k) => {
    const b = m.zones[k];
    ok(b && b[0] > 0 && b[1] >= b[0], 'bad band for ' + k + ' : ' + JSON.stringify(b));
  });
  // and selecting it must drive the resolved zones
  ok(z.zones.lt2.pace[0] > 0, 'selecting the manual exponent gave no threshold');
  const other = Z.resolve(Object.assign({}, kState, { useManualK: true, manualK: 1.02, paceSource: 'manualk' }));
  ok(Math.abs(other.zones.lt2.pace[0] - z.zones.lt2.pace[0]) > 0.5, 'changing k did not move the resolved zones');
});
t('it warns about exponents that will mislead', () => {
  const W = (k, race, fitted) => Z.manualKWarnings(k, race || kState.race, fitted);
  eq(W(1.06).length, 0, 'warned about the generic value');
  eq(W(1.075).length, 0, 'warned about a perfectly ordinary value');
  ok(W(1.02).length > 0, 'did not warn about an implausibly low exponent');
  ok(W(1.15).length > 0, 'did not warn about an implausibly high exponent');
  // projecting a long way in the wrong direction
  ok(W(1.09, { distance: 42195 }).some((x) => /come out slow/.test(x)), 'no warning for a high k from a long race');
  ok(W(1.04, { distance: 5000 }).some((x) => /marathon/.test(x)), 'no warning for a low k from a short race');
  // and a fitted value that disagrees
  ok(W(1.06, kState.race, 1.095).some((x) => /1\.095/.test(x)), 'did not surface the fitted exponent');
  eq(W(1.06, kState.race, 1.062).length, 0, 'warned about a fitted value that effectively agrees');
});
t('the manual exponent is offered as a pace source and is bounded', () => {
  const src = Z.PACE_SOURCES.find((x) => x.id === 'manualk');
  ok(src && src.needsK, 'the source is not gated on an exponent being set');
  ok(E.MANUAL_K.MIN < E.MANUAL_K.DEFAULT && E.MANUAL_K.DEFAULT < E.MANUAL_K.MAX, 'bad bounds');
  eq(E.calcManualK(null, 1.06), null);
  eq(E.calcManualK({ m: 5000, t: 1200 }, NaN), null);
  eq(E.calcManualK({ m: 5000, t: 1200 }, 0), null);
});


/* ================= Norwegian singles methods follow the published rules ================= */
const NSA_VARIANTS = ['balanced', 'threshold_heavy', 'speed_leaning'];
const SINGLES = ['nsa_evergreen', 'nsa_pure', 'lgtit', 'tjelta_subt'].reduce((out, methodId) => {
  const m = Meth.get(methodId);
  return out.concat((m.variants || [{ id: null }]).map((v) => ({ methodId, variant: v.id })));
}, []);
const isHard = (d) => d.sessions.some((s) => s.quality >= 12);
t('singles methods never schedule more than three hard days in a week', () => {
  SINGLES.forEach((sel) => {
    for (let r = 0; r < 7; r++) for (let l = 0; l < 7; l++) {
      if (r === l) continue;
      const p = Pl.plan(Object.assign({}, baseState, sel, { restDay: r, longDay: l, durationValue: 12 }), Zres);
      p.weeks.forEach((w) => {
        const n = w.days.filter(isHard).length;
        ok(n <= 3, sel.methodId + '/' + sel.variant + ' rest ' + r + ' long ' + l + ' week ' + (w.index + 1) + ': ' + n + ' hard days');
      });
    }
  });
});
t('singles methods have no back-to-back hard days unless the calendar forces one', () => {
  // a Sunday or Monday long run with Tue, Thu or Sat off cannot avoid one pair a cycle
  const forced = (r, l) => (l === 0 || l === 1) && [2, 4, 6].indexOf(r) >= 0;
  SINGLES.forEach((sel) => {
    for (let r = 0; r < 7; r++) for (let l = 0; l < 7; l++) {
      if (r === l) continue;
      const p = Pl.plan(Object.assign({}, baseState, sel, { restDay: r, longDay: l, durationValue: 12 }), Zres);
      const hard = [].concat.apply([], p.weeks.map((w) => w.days.map(isHard)));
      const pairs = hard.filter((h, i) => h && hard[i + 1]).length;
      const cycles = 12 / Meth.get(sel.methodId).cycleWeeks;
      ok(pairs <= (forced(r, l) ? cycles : 0), sel.methodId + '/' + sel.variant + ' rest ' + r + ' long ' + l + ': ' + pairs + ' back-to-back pairs');
    }
  });
});
t('Pure Norwegian Singles keeps the long run easy every week', () => {
  Meth.get('nsa_pure').variants.forEach((v) => {
    const p = Pl.plan(Object.assign({}, baseState, { methodId: 'nsa_pure', variant: v.id, durationValue: 24 }), Zres);
    p.weeks.forEach((w) => {
      eq(w.days.find((d) => d.role === 'long').sessions[0].id, 'long_easy');
      eq(w.days.filter((d) => d.role === 'quality').length, 3);
    });
  });
});
t('NSA+ easy long runs stay easy and quality time stays inside 25%', () => {
  NSA_VARIANTS.forEach((variant) => {
    const p = Pl.plan(Object.assign({}, baseState, { variant, durationValue: 24 }), Zres);
    p.weeks.forEach((w) => {
      let q = 0, m = 0;
      w.days.forEach((d) => d.sessions.forEach((s) => { q += s.quality || 0; m += s.totalMin || 0; }));
      ok(q / m <= 0.25, variant + ' week ' + (w.index + 1) + ' is ' + Math.round(q / m * 100) + '% quality');
      const long = w.days.find((d) => d.role === 'long').sessions[0];
      if (w.days.filter((d) => d.role === 'quality').length === 3) eq(long.id, 'long_easy', variant + ' week ' + (w.index + 1));
    });
  });
});
t('NSA+ keeps above-threshold sessions off the days next to the long run', () => {
  [[5, 0], [5, 6]].forEach(([restDay, longDay]) => ['balanced', 'speed_leaning'].forEach((variant) => {
    const p = Pl.plan(Object.assign({}, baseState, { variant, restDay, longDay, durationValue: 8 }), Zres);
    p.weeks.forEach((w) => w.days.forEach((d) => {
      if (!/^(vo2|cv)_/.test(d.sessions[0].id)) return;
      const gap = Math.min((longDay - d.dow + 7) % 7, (d.dow - longDay + 7) % 7);
      ok(gap > 1, variant + ' long ' + longDay + ': ' + d.sessions[0].title + ' is next to the long run');
    }));
  }));
});

/* ================= methods match their sources ================= */
const allPlans = (extra, fn) => Meth.METHODS.forEach((m) => (m.variants || [{ id: null }]).forEach((v) => {
  const st = Object.assign({}, baseState, { methodId: m.id, variant: v.id, durationValue: 12 }, extra || {});
  const z = Z.resolve(st);
  fn(m, v.id, Pl.plan(st, z), z);
}));
const eachSession = (p, fn) => p.weeks.forEach((w) => w.days.forEach((d) => d.sessions.forEach((s) => fn(s, d, w))));
const HM_TIMES = [4200, 5100, 6300, 7200, 8400];
const secs = (g) => g.min * 60;

t('interval pace is what you could race for about 12 to 15 minutes', () => {
  HM_TIMES.forEach((time) => {
    const z = Z.resolve(Object.assign({}, baseState, { race: { distance: 21097.5, time } }));
    const mid = (z.zones.ivl.pace[0] + z.zones.ivl.pace[1]) / 2;
    const predict = z.computed.results.vdot.predict;
    const at = (min) => { const d = Z.distanceForTime(predict, min * 60); return min * 60 / d * 1000; };
    ok(mid > at(10) && mid < at(18), 'HM ' + time + ': interval pace ' + U.fmtPace(mid, 'km') + ' is outside 10–18 minute race pace');
  });
});
t('no session holds vVO2max pace for more than two minutes at a time', () => {
  Lib.TEMPLATES.forEach((tpl) => {
    const s = Lib.build(tpl.id, { zones: Zres.zones, unit: 'km', slotMin: 62 });
    (s.segments || []).forEach((g) => {
      if (g.phase !== 'WORK' || g.zone !== 'vo2' || g.band || /^\d+ × \d+ s/.test(g.text)) return;
      ok(g.min <= 2.05, tpl.id + ' asks for ' + g.min + ' min at vVO2max pace');
    });
  });
});
t('no 3 to 5 minute rep outlasts five minutes, whatever the runner', () => {
  HM_TIMES.forEach((time) => {
    const z = Z.resolve(Object.assign({}, baseState, { race: { distance: 21097.5, time } }));
    Lib.BY_STIM.vo2_long.forEach((tpl) => {
      const s = Lib.build(tpl.id, { zones: z.zones, unit: 'km', slotMin: 62 });
      s.segments.forEach((g) => { if (g.phase === 'WORK' && g.zone === 'ivl' && !g.band) ok(g.min <= 5.15, tpl.id + ' HM ' + time + ': ' + g.min + ' min rep'); });
    });
  });
});
t('no rep asks for more than three quarters of what you could race at that pace', () => {
  HM_TIMES.forEach((time) => {
    const z = Z.resolve(Object.assign({}, baseState, { race: { distance: 21097.5, time } }));
    const predict = z.computed.results.vdot.predict;
    const raceSecs = (pace) => {                       // how long this pace could be raced
      let lo = 300, hi = 90000;
      for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (predict(m) / m * 1000 < pace) lo = m; else hi = m; }
      return predict(lo);
    };
    Lib.TEMPLATES.forEach((tpl) => {
      if (tpl.terrain === 'hill') return;
      const s = Lib.build(tpl.id, { zones: z.zones, unit: 'km', slotMin: LONG_SLOT.test(tpl.id) ? 122 : 62 });
      (s.segments || []).forEach((g) => {
        if (g.phase !== 'WORK' || !g.paceSec || g.zone === 'strides' || /^\d+ × /.test(g.text)) return;
        const share = secs(g) / raceSecs(g.paceSec);
        ok(share <= 0.76, tpl.id + ' HM ' + time + ': "' + g.text + '" is ' + Math.round(share * 100) + '% of race duration');
      });
    });
  });
});
t('the 4 × 8 is run near 10 km pace, not at VO2max pace', () => {
  const s = Lib.build('vo2_4x8', { zones: Zres.zones, unit: 'km', slotMin: 62 });
  const g = s.segments.find((x) => x.phase === 'WORK');
  const tenK = Zres.computed.results.vdot.predict(10000) / 10;
  near(g.paceSec, tenK, 5, '4 × 8 pace');
});
t('sessions at a race pace use the predicted pace for that distance', () => {
  const predicted = (m) => { const b = Zres.zones.racePace(m); return (b[0] + b[1]) / 2; };
  [['se_2x300_300', 800], ['se_broken_800', 800], ['se_600s', 1500], ['hw_800', 800], ['hw_1500', 1500], ['hw_3k', 3000], ['hw_5k', 5000], ['hw_10k', 10000], ['hw_hm', 21097.5]].forEach(([id, m]) => {
    const g = Lib.build(id, { zones: Zres.zones, unit: 'km', slotMin: 62 }).segments.find((x) => x.phase === 'WORK');
    near(g.paceSec, predicted(m), 0.6, id);
  });
  near(predicted(21097.5), RACE.time / 21.0975, 3, 'half-marathon race pace');
  ok(!Z.ZONE_KEYS.concat(Object.keys(Zres.zones)).includes('racePace'), 'race paces must not appear as a zone');
});
t('manual paces without an interval zone still get one', () => {
  const manualPace = Z.seedPace(Zres);
  delete manualPace.ivl;
  const z = Z.resolve(Object.assign({}, baseState, { paceSource: 'manual', manualPace }));
  const mid = (k) => (z.zones[k].pace[0] + z.zones[k].pace[1]) / 2;
  ok(mid('ivl') > mid('vo2') && mid('ivl') < mid('cv'), 'interval pace should sit between VO2max and CV');
  ok(z.zones.racePace(800), 'race paces need a stand-in under manual paces');
});
t('Billat 30/30 recovers at half speed', () => {
  const s = Lib.build('vo2_3030', { zones: Zres.zones, unit: 'km', slotMin: 62 });
  const on = s.segments.find((g) => g.phase === 'WORK'), off = s.segments.find((g) => /inside the set/.test(g.text));
  near(off.paceSec / on.paceSec, 2, 0.01);
});
t('an easy long run is easy in every method unless the method asks for a lift', () => {
  allPlans({ durationValue: 24 }, (m, v, p) => eachSession(p, (s) => {
    if (s.id === 'long_easy_steady_fin') eq(m.id, 'pfitz_endurance', 'steady finish turned up in ' + m.id);
  }));
});
t('no method schedules more than three hard days, or hard days back to back, in a normal week', () => {
  /* Easy intervals, Iglói sets and strong aerobic runs are frequent by design. */
  const soft = /^(eim_|igloi_set|aero_steady)/;
  const hard = (d) => d.sessions.some((s) => s.quality >= 12 && !soft.test(s.stim));
  [[5, 0], [0, 6], [1, 0]].forEach(([restDay, longDay]) => allPlans({ restDay, longDay }, (m, v, p) => {
    const days = [].concat.apply([], p.weeks.map((w) => { ok(w.days.filter(hard).length <= 3, m.id + '/' + v + ' week ' + (w.index + 1)); return w.days.map(hard); }));
    eq(days.filter((h, i) => h && days[i + 1]).length, 0, m.id + '/' + v + ' rest ' + restDay + ' long ' + longDay + ' back-to-back pairs');
  }));
});
t('each corrected method schedules what its source describes', () => {
  const ids = (methodId, variant) => {
    const st = Object.assign({}, baseState, { methodId, variant: variant || null, durationValue: 12 });
    const out = {};
    eachSession(Pl.plan(st, Z.resolve(st)), (s) => { out[s.id] = (out[s.id] || 0) + 1; });
    return out;
  };
  const has = (o, re) => Object.keys(o).some((k) => re.test(k));
  let o = ids('norwegian_double', 'two_doubles');
  ok(o.hill_20x200 === 12 && !has(o, /^long_(subt|mp|prog)/), 'Norwegian double: hills every Saturday, easy long run');
  o = ids('daniels_cruise'); ok(!has(o, /^subt_/) && has(o, /^cruise_/), 'Daniels cruise must be at T pace');
  o = ids('daniels_2q'); ok(!o.vo2_4x8 && !has(o, /^subt_/) && o.vo2_5x1k && has(o, /^rep_/), 'Daniels 2Q');
  o = ids('hansons_sos'); ok(o.han_12x400 && o.han_strength_mile && !has(o, /^vo2_|^subt_/), 'Hansons');
  o = ids('tinman_cv'); ok(o.mp_tinman_tempo && !has(o, /^lt2_/), 'Tinman');
  o = ids('lok_eim'); eq(Object.keys(o).filter((k) => /^eim_/.test(k)).reduce((a, k) => a + o[k], 0), 48, 'four easy-interval days a week'); eq(o.long_fartlek_run, 12);
  o = ids('igloi_sets'); ok(!has(o, /^(cv|vo2)_/), 'Iglói used neither 1 km reps nor 30/15');
  o = ids('kenyan_iten', 'classic'); ok(!o.fart_jono && o.fart_iten_1_1 && o.fart_iten_2_1, 'Iten fartlek');
  o = ids('polarized_hybrid'); ok(o.vo2_3015 !== 12, 'VO2max and CV alternate');
  o = ids('durability_first'); ok(!has(o, /^subt_/), 'nothing hard on fresh legs');
  o = ids('maf_base'); eq(Object.keys(o).filter((k) => /strides/.test(k)).length, 0, 'MAF has no strides');
  o = ids('mountain_vert'); ok(has(o, /^downhill/), 'descending'); eq(o.downhill_reps + (o.downhill_long || 0) + (o.downhill_mixed || 0), 12, 'descending every week');
  o = ids('subt_plus_strides'); ok(!o.easy_strides_hill && o.easy_plain === 12, 'two stride days, one plain');
  o = ids('lydiard_evergreen'); ok(!has(o, /^subt_/) && has(o, /^steady_/), 'Lydiard strong run');
});
t('no method contradicts its own stated intensity shape at default settings', () => {
  allPlans(null, (m, v, p) => ok(!p.summary.notices.some((n) => /is described as/.test(n.text)), m.id + '/' + v + ' says ' + m.tid + ', comes out ' + p.summary.shape));
});
t('Gerschler recoveries wait for a low heart rate, near his 120 bpm', () => {
  const lbl = Lib.build('gerschler_200', { zones: Zres.zones, unit: 'km', slotMin: 62 }).segments.find((g) => g.phase === 'LBL').text;
  const floor = Number(lbl.match(/falls to ≈ (\d+) bpm/)[1]);
  near(floor, 120, 6, 'floor');
});
t('McMillan covers all four zones inside every fortnight', () => {
  const st = Object.assign({}, baseState, { methodId: 'mcmillan_allround', variant: null, durationValue: 12 });
  const p = Pl.plan(st, Z.resolve(st));
  for (let i = 0; i < 12; i += 2) {
    const stims = {};
    p.weeks.slice(i, i + 2).forEach((w) => w.days.forEach((d) => d.sessions.forEach((s) => { stims[s.stim] = 1; })));
    ok(stims.vo2_long && stims.rep_speed && stims.lt2_cruise, 'fortnight ' + (i / 2 + 1));
  }
});
t('each Horwill fortnight runs its five paces once', () => {
  Meth.get('horwill_five_pace').variants.forEach((v) => {
    const st = Object.assign({}, baseState, { methodId: 'horwill_five_pace', variant: v.id, durationValue: 4 });
    const p = Pl.plan(st, Z.resolve(st));
    const seen = {};
    p.weeks.slice(0, 2).forEach((w) => w.days.forEach((d) => d.sessions.forEach((s) => { if (s.stim === 'five_pace') seen[s.id] = (seen[s.id] || 0) + 1; })));
    eq(Object.keys(seen).length, 5, v.id);
    Object.keys(seen).forEach((k) => eq(seen[k], 1, v.id + ' ' + k));
  });
});
t('hill sprints are never doubled up in the Hudson method', () => {
  allPlans(null, (m, v, p) => { if (m.id === 'hudson_adaptive') p.weeks.forEach((w) => ok(!w.days.some((d) => d.sessions.some((s) => s.id === 'easy_strides_hill')) && w.days.filter((d) => d.addon).length === 1)); });
});
t('Canova alternations average out at marathon pace', () => {
  const g = Lib.build('ou_km_alt', { zones: Zres.zones, unit: 'km', slotMin: 62 }).segments.filter((x) => x.phase === 'WORK');
  const avg = g.reduce((a, x) => a + x.min, 0) * 60 / g.length;
  const mp = (Zres.zones.mp.pace[0] + Zres.zones.mp.pace[1]) / 2;
  near(avg, mp, 5);
});
t('a pace set by race distance exports with its own band', () => {
  const s = Lib.build('hw_800', { zones: Zres.zones, unit: 'km', slotMin: 62 });
  const g = s.segments.find((x) => x.phase === 'WORK');
  const text = DX.icuWorkout(s, Zres, { paceStyle: 'absolute', rangeStyle: 'mid', padSec: 0 }).description;
  ok(text.indexOf(DX.icuPace((g.band[0] + g.band[1]) / 2, 'km')) >= 0, 'expected ' + U.fmtPace(g.paceSec, 'km') + ' in the export');
});

/* ================= titles describe the workout ================= */
t('a title always states the rep count actually prescribed', () => {
  Lib.TEMPLATES.forEach((tpl) => [35, 50, 62, 90, 120].forEach((slotMin) => {
    const s = Lib.build(tpl.id, { zones: Zres.zones, unit: 'km', slotMin });
    const m = s && s.title.match(/(\d+) × /);
    if (m && s.params && s.params.reps != null) eq(Number(m[1]), s.params.reps, tpl.id + ' at ' + slotMin + ' min: ' + s.title);
  }));
  const ed = Lib.build('subt_s_10x3', { zones: Zres.zones, unit: 'km', slotMin: 62 }, { reps: 8, repDur: 4 });
  eq(ed.title, '8 × 4 min sub-T', 'an edited session kept its old title');
});

/* ================= published Norwegian Singles paces ================= */
t('published singles paces are off by default and match their race-pace definition', () => {
  const mid = (z, k) => (z.zones[k].paceRaw[0] + z.zones[k].paceRaw[1]) / 2;
  eq(Zres.nsm.paces, false);
  const z = Z.resolve(Object.assign({}, baseState, { nsaPaces: 'published' }));
  eq(z.nsm.paces, true);
  near(z.zones.subt_med.paceRaw[1], 5100 / 21.0975, 1, '6 min reps should end at half-marathon pace');
  ok(mid(z, 'subt_short') < mid(z, 'subt_med') && mid(z, 'subt_med') < mid(z, 'subt_long'), 'tiers out of order');
  ['subt_short', 'subt_med', 'subt_long'].forEach((k) => ok(mid(z, k) < mid(Zres, k), k + ' should be faster than the default'));
  ['easy', 'mp', 'lt2', 'cv', 'vo2'].forEach((k) => near(mid(z, k), mid(Zres, k), 0.01, k + ' should not move'));
});
t('published singles paces never leak into other methods or manual paces', () => {
  const same = (ex) => {
    const a = Z.resolve(Object.assign({}, baseState, ex)), b = Z.resolve(Object.assign({}, baseState, ex, { nsaPaces: 'published' }));
    eq(b.nsm.paces, false);
    eq(JSON.stringify(b.zones.subt_short.pace), JSON.stringify(a.zones.subt_short.pace));
  };
  same({ methodId: 'norwegian_double' });
  same({ paceSource: 'manual', manualPace: { subt_short: { fast: 250, slow: 260 } } });
  Z.PACE_SOURCES.filter((x) => x.kind === 'model' && !x.needsK && !x.needsRace2).forEach((x) =>
    ok(Z.resolve(Object.assign({}, baseState, { nsaPaces: 'published', paceSource: x.id })).nsm.paces, x.id + ' gave no published paces'));
});
t('the published easy cap needs a maximum heart rate and only ever lowers the cap', () => {
  const at = (maxHr) => Z.resolve(Object.assign({}, baseState, { nsaPaces: 'published', maxHr }));
  eq(at(0).nsm.easyHr, false);
  eq(at(0).zones.easy.hr.cap, Zres.zones.easy.hr.cap);
  eq(at(195).zones.easy.hr.cap, 137);
  ok(at(195).zones.easy.hr.min < at(195).zones.easy.hr.max);
  eq(at(225).zones.easy.hr.cap, Zres.zones.easy.hr.cap, 'raised the cap');
});

/* ================= exports ================= */
t('ICS output is well formed', () => {
  const p = Pl.plan(baseState, Zres);
  const ics = Ex.toICS(p, baseState);
  ok(/^BEGIN:VCALENDAR/.test(ics));
  ok(/END:VCALENDAR$/.test(ics.trim()));
  eq((ics.match(/BEGIN:VEVENT/g) || []).length, (ics.match(/END:VEVENT/g) || []).length);
  ok((ics.match(/BEGIN:VEVENT/g) || []).length >= 24, 'expected an event per session');
  ics.split('\r\n').forEach((l) => ok(l.length <= 75, 'unfolded line too long: ' + l.slice(0, 40)));
});
t('CSV has one row per session plus a header', () => {
  const p = Pl.plan(baseState, Zres);
  const csv = Ex.toCSV(p, baseState, Zres);
  const lines = csv.split('\r\n');
  let sessions = 0;
  p.weeks.forEach((w) => w.days.forEach((d) => { sessions += d.sessions.length; }));
  eq(lines.length, sessions + 1);
  eq(lines[0].split(',')[0], 'Date');
});
t('text export contains the zone table and every week', () => {
  const p = Pl.plan(baseState, Zres);
  const txt = Ex.toText(p, baseState, Zres);
  ok(/TRAINING ZONES/.test(txt));
  for (let i = 1; i <= p.totalWeeks; i++) ok(txt.indexOf('WEEK ' + i + ' ') >= 0, 'week ' + i + ' missing');
});
t('settings JSON round-trips', () => {
  const j = JSON.parse(Ex.toJSON(baseState));
  eq(j.app, 'evergreen-run-planner');
  eq(j.state.methodId, baseState.methodId);
});

/* ---------------- report ---------------- */
console.log('\nEvergreen Run Planner — engine tests\n' + '='.repeat(42));
console.log(results.join('\n'));
console.log('='.repeat(42));
console.log(pass + ' passed, ' + fail + ' failed\n');
process.exit(fail ? 1 : 0);
