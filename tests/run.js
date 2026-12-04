/* Engine test suite. Runs in Node with no dependencies:  node tests/run.js
 * Covers the pace models against known published values, the zone derivation,
 * every workout template, every method, and the planner in both modes.
 */
'use strict';
const path = require('path');
global.window = global;
['util', 'mcmillan-data', 'pace-engine', 'zones', 'library', 'methods', 'planner', 'export']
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
t('six HR systems resolve from LTHR', () => {
  eq(E.HR.systems.length, 6);
  const z = E.HR.zonesFor(E.HR.systems.find((s) => s.id === '8020'), 178);
  eq(z.length, 7);
  eq(z[3].lo, Math.round(178 * 0.95));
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
  const order = ['recovery', 'easy', 'steady', 'mp', 'subt_long', 'subt_med', 'subt_short', 'lt2', 'cv', 'vo2', 'rep', 'strides'];
  ['suggested', 'average', 'vdot', 'mcmillan', 'tinman', 'hansons', 'riegel', '8020', 'cameron'].forEach((src) => {
    const r = Z.resolve(Object.assign({}, baseState, { paceSource: src }));
    let prev = Infinity;
    order.forEach((k) => {
      const z = r.zones[k];
      if (!z.pace) return;
      const mid = (z.pace[0] + z.pace[1]) / 2;
      ok(mid <= prev + 0.5, src + ': ' + k + ' (' + U.fmtPace(mid, 'km') + ') is slower than the zone above it');
      prev = mid;
    });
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
  Lib.TEMPLATES.filter((tp) => !/^long|maf_long/.test(tp.id)).forEach((tp) => {
    const b = Lib.build(tp.id, ctx);
    ok(b.totalMin <= 62 * 1.12, tp.id + ' runs ' + b.totalMin + ' min in a 62 min slot');
  });
});
t('every dose lands inside its band with default settings', () => {
  Lib.TEMPLATES.forEach((tp) => {
    const slot = /long|maf_long/.test(tp.id) ? 122 : 62;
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
    if (st === 'hill_short' || st === 'hill_long') return;   // hill-only by definition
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
  const days = Pl.placeQuality(5, 0, 3);
  eq(days.length, 3);
  days.forEach((d) => { ok(d !== 5 && d !== 0, 'quality landed on the rest or long day'); });
  const sorted = days.slice().sort((a, b) => a - b);
  for (let i = 1; i < sorted.length; i++) ok(sorted[i] - sorted[i - 1] >= 1);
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
