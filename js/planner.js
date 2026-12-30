/* Planner: turns a method's rolling microcycle into dated weeks.
 *
 * Two modes:
 *   continuous — repeat the cycle for a set number of weeks or months
 *   race       — count back from a race date and insert a taper
 *
 * The plan is deliberately not periodised: every week is a full training
 * week. The only systematic load changes are optional deload weeks and, in
 * race mode, the taper.
 */
(function (root) {
  'use strict';
  const U = root.U;
  const Lib = root.Library;
  const Meth = root.Methods;

  /* ------------------------------------------------------------------ *
   * Races and suggested tapers
   * ------------------------------------------------------------------ */
  const RACES = [
    { id: '5k', label: '5 km', m: 5000, taper: 7, note: 'Elite 5 km and 10 km runners taper a median of about 6 days. Cut volume, keep the sharpness.' },
    { id: '10k', label: '10 km', m: 10000, taper: 8, note: 'Short taper: hold frequency and intensity, drop the volume.' },
    { id: '15k', label: '15 km', m: 15000, taper: 10, note: 'Middle ground between the short-race and marathon taper.' },
    { id: '10mi', label: '10 miles', m: 16093.44, taper: 11, note: 'Treat it as a long half: 10–12 days is plenty.' },
    { id: 'hm', label: 'Half marathon', m: 21097.5, taper: 12, note: 'Around 10–14 days suits most runners; glycogen matters but not as much as in the marathon.' },
    { id: '30k', label: '30 km', m: 30000, taper: 14, note: 'Approaching marathon demands; take the full fortnight.' },
    { id: 'm', label: 'Marathon', m: 42195, taper: 16, note: 'Elite marathoners taper a median of about 14 days, cutting continuous running volume to roughly half.' },
    { id: '50k', label: '50 km', m: 50000, taper: 18, note: 'Longer taper for the deeper muscular damage of an ultra.' },
    { id: 'other', label: 'Other / custom', m: 0, taper: 12, note: 'Set the taper length yourself.' }
  ];

  const TAPER_EVIDENCE = 'Meta-analysis of tapering in endurance athletes: cutting training volume by 41–60% while holding intensity and frequency, over 8–14 days, in a progressive or step pattern, reliably improves time-trial performance. Reducing intensity instead of volume does not.';

  /* ------------------------------------------------------------------ *
   * Day-role placement
   * ------------------------------------------------------------------ */
  /* Place nQ quality days among the available weekdays so the gaps between
   * them are as even as possible, with a mild preference for starting early
   * in the week after the rest day. */
  function placeQuality(restDay, longDay, nQ, preferredStart, blocked) {
    const block = blocked || [];
    const pool = [];
    for (let d = 0; d < 7; d++) if (d !== restDay && d !== longDay && block.indexOf(d) < 0) pool.push(d);
    if (nQ <= 0) return [];
    if (nQ >= pool.length) return pool.slice(0, nQ);

    const combos = [];
    const walk = (start, chosen) => {
      if (chosen.length === nQ) { combos.push(chosen.slice()); return; }
      for (let i = start; i < pool.length; i++) { chosen.push(pool[i]); walk(i + 1, chosen); chosen.pop(); }
    };
    walk(0, []);

    /* Score by what actually matters: how many hard days end up adjacent.
     *
     * Minimum gap is useless on its own here, because the long run sits next
     * to one of the weekdays in almost every configuration, so every candidate
     * ties at a gap of 1 and the tie-break ends up choosing. Two quality days
     * back to back is the thing to avoid; a quality day next to the long run
     * is tolerable — it is what most people actually run at the weekend — so
     * it costs much less.
     */
    const penalty = (c) => {
      const isQuality = {};
      c.forEach((d) => { isQuality[d] = true; });
      const marks = c.slice().concat([longDay]).sort((a, b) => a - b);
      let p = 0;
      const gaps = [];
      for (let i = 0; i < marks.length; i++) {
        const a = marks[i];
        const b = marks[(i + 1) % marks.length];
        const gap = (b - a + 7) % 7 || 7;
        gaps.push(gap);
        if (gap === 1) p += (isQuality[a] && isQuality[b]) ? 10 : 3;
      }
      // spread the remaining days as evenly as the week allows
      const mean = gaps.reduce((x, y) => x + y, 0) / gaps.length;
      const variance = gaps.reduce((x, y) => x + (y - mean) * (y - mean), 0) / gaps.length;
      p += variance * 0.5;
      // deterministic tie-break: start the week's quality earlier rather than later
      if (preferredStart != null) p += c[0] * 0.001;
      return p;
    };
    combos.sort((a, b) => penalty(a) - penalty(b));
    return combos[0];
  }

  /* ------------------------------------------------------------------ *
   * Resolve a stimulus (or explicit template id) to a template
   * ------------------------------------------------------------------ */
  /* How hard each stimulus is, for ordering purposes only. Higher is harder. */
  const INTENSITY = {
    rest: 0, recovery_run: 0, easy: 0, easy_strides: 1, maf_aerobic: 0,
    long_easy: 1, long_prog: 2, long_subt: 3, long_mp: 3, b2b_long: 2,
    buildup: 3, eim_short: 2, eim_long: 2, igloi_set: 3,
    subt_long: 3, subt_med: 3, subt_short: 4, subt_double_am: 3, subt_double_pm: 4,
    mp_tempo: 4, lt2_cont: 5, over_under: 5, cv: 5, fartlek: 5,
    vo2_long: 6, vo2_short: 6, hr_interval: 6, rep_speed: 5, special_endurance: 6,
    hill_long: 5, hill_short: 2, vert: 3, downhill: 4,
    lt2_cruise: 5, aero_steady: 2, five_pace: 5, long_fartlek: 1
  };
  /* A method can name a template instead of a stimulus; rank it by the
   * stimulus it belongs to. */
  const rankOf = (s) => {
    if (INTENSITY[s] != null) return INTENSITY[s];
    const t = Lib.BY_ID[s];
    return t && INTENSITY[t.stim] != null ? INTENSITY[t.stim] : 3;
  };
  const hardness = (s) => (typeof s === 'object' ? Math.max(rankOf(s.am), rankOf(s.pm)) : rankOf(s));

  /* Stimuli that exist only as hill work. With hills excluded the planner
   * substitutes the nearest flat stimulus rather than silently serving a hill
   * session anyway. */
  /* Easy-day add-ons that are genuine neuromuscular load rather than a few
   * relaxed strides. */
  const HEAVY_EASY = ['easy_strides_hill'];

  const HILL_ONLY_SUBSTITUTE = {
    hill_short: 'rep_speed',
    hill_long: 'vo2_long',
    vert: 'subt_med',
    downhill: 'mp_tempo'
  };

  function pickTemplate(stim, opts) {
    opts = opts || {};
    if (opts.excludeHills && HILL_ONLY_SUBSTITUTE[stim]) {
      const flat = (Lib.BY_STIM[stim] || []).filter((t) => t.terrain !== 'hill');
      if (!flat.length) {
        let sub = pickTemplate(HILL_ONLY_SUBSTITUTE[stim], Object.assign({}, opts, { prefer: null }));
        if (sub) { sub = Object.assign(Object.create(Object.getPrototypeOf(sub)), sub, { substitutedFor: stim }); return sub; }
      }
    }
    if (Lib.BY_ID[stim] && !Lib.BY_STIM[stim]) {
      const direct = Lib.BY_ID[stim];
      if (!(opts.excludeHills && direct.terrain === 'hill')) return direct;
      return pickTemplate(direct.stim, Object.assign({}, opts, { prefer: null }));
    }
    if (opts.prefer && Lib.BY_ID[opts.prefer]) {
      const p = Lib.BY_ID[opts.prefer];
      if (!(opts.excludeHills && p.terrain === 'hill')) return p;
      stim = p.stim;
    }
    /* Opt-in templates are written for one method. They stay available as
     * alternatives, but only turn up on their own where a method names them. */
    let pool = (Lib.BY_STIM[stim] || []).filter((t) => !t.optIn && !(opts.excludeHills && t.terrain === 'hill'));
    if (opts.avoid && opts.avoid.length) {
      const trimmed = pool.filter((t) => opts.avoid.indexOf(t.id) < 0);
      if (trimmed.length) pool = trimmed;
    }
    if (!pool.length) pool = Lib.BY_STIM[stim] || [];
    if (!pool.length) pool = Lib.BY_STIM.easy;
    if (!pool.length) pool = [Lib.BY_ID.easy_plain];
    // rotate deterministically so repeated weeks are not identical
    const idx = (opts.rotate || 0) % pool.length;
    return pool[idx];
  }

  /* ------------------------------------------------------------------ *
   * Build one week
   * ------------------------------------------------------------------ */
  function buildWeek(args) {
    const { state, zones, weekIndex, cycleIndex, cycleNumber, startISO, method, load, taper } = args;
    const raceISO = state.mode === 'race' ? state.raceDate : null;
    const daysToRace = (iso) => (raceISO ? U.diffDays(iso, raceISO) : 999);
    const dayLoad = (iso) => {
      if (!taper || !taper.factorFor) return load;
      const f = taper.factorFor(iso);
      if (!f) return { volume: load.kind === 'taper' ? 1 : load.volume, quality: load.kind === 'taper' ? 1 : load.quality, dropQuality: load.kind === 'taper' ? 0 : load.dropQuality, kind: load.kind === 'taper' ? 'normal' : load.kind };
      return { volume: f.volume, quality: f.quality, dropQuality: f.dropQuality, kind: 'taper' };
    };
    const pat = method.patternFor(cycleIndex, { variant: state.variant });
    const excludeHills = !!state.excludeHills;
    const restDay = Number(state.restDay);
    const longDay = Number(state.longDay);

    const qList = (pat.q || []).slice();
    // a quality entry that is itself a long-run stimulus belongs on the long day
    const longStims = { long_easy: 1, long_prog: 1, long_mp: 1, long_subt: 1, long_hilly: 1, maf_run: 1 };
    const midLong = [];
    for (let i = qList.length - 1; i >= 0; i--) {
      const s = qList[i];
      if (typeof s === 'string' && longStims[s]) { midLong.push(s); qList.splice(i, 1); }
    }

    let nQ = qList.length + midLong.length;
    let qReordered = false;
    if (load.dropQuality > 0) {
      const drop = Math.min(load.dropQuality, qList.length);
      qList.splice(qList.length - drop, drop);
      nQ = qList.length + midLong.length;
    }

    /* Template choice is held constant for the whole of a cycle and changed
     * at the cycle boundary. Rotating it every week, as this did before, meant
     * the runner never repeated a session — which both hides any progression
     * and removes the chance to measure yourself against the same workout. */
    const rot = cycleNumber || 0;

    /* A back-to-back week puts a second long run on the day before the long
     * run, so that day is not available for quality either. */
    let b2bDay = null;
    if (pat.b2bLong) {
      const cand = (longDay + 6) % 7;
      if (cand !== restDay) b2bDay = cand;
    }
    const blocked = b2bDay == null ? [] : [b2bDay];
    let qDays = placeQuality(restDay, longDay, nQ, (restDay + 1) % 7, blocked);
    /* Weeks run Monday to Sunday, so a hard Sunday followed by a hard Monday
     * is invisible to a scheduler that sees one week at a time. Steer clear of
     * Monday after a hard Sunday, and leave Sunday free where the week has
     * room, unless that only moves the back-to-back pair somewhere else. */
    if (pat.guardLong) {
      const longIsHard = hardness(pat.long || 'long_easy') >= 2;
      const clashes = (ds) => {
        const hard = ds.concat(longIsHard ? [longDay] : []);
        return hard.filter((d) => d !== 0 && hard.indexOf((d + 1) % 7) >= 0).length
          + (args.prevSundayHard && hard.indexOf(1) >= 0 ? 1 : 0);
      };
      const cost = (ds) => clashes(ds) * 10 + (ds.indexOf(0) >= 0 ? 1 : 0);
      [[1], [0], [0, 1]].forEach((extra) => {
        const alt = placeQuality(restDay, longDay, nQ, (restDay + 1) % 7, blocked.concat(extra));
        if (alt.length === nQ && cost(alt) < cost(qDays)) qDays = alt;
      });
    }
    /* Sessions are handed out Monday first, so the days have to be in that
     * order too or a Sunday session gets matched to the wrong slot. */
    qDays.sort((x, y) => ((x + 6) % 7) - ((y + 6) % 7));

    /* If the long run itself carries quality, do not also put the week's
     * hardest session on the day before it. Reorder the quality slots so the
     * hardest stimulus moves away from the long run rather than into it. */
    const longHardness = hardness(pat.long || 'long_easy');
    if (longHardness >= 2 && qList.length > 1 && qDays.length === qList.length) {
      const dayBeforeLong = (longDay + 6) % 7;
      const idxBefore = qDays.indexOf(dayBeforeLong);
      if (idxBefore >= 0) {
        let hardest = 0;
        for (let i = 1; i < qList.length; i++) if (hardness(qList[i]) > hardness(qList[hardest])) hardest = i;
        if (hardest === idxBefore && hardness(qList[hardest]) > hardness(qList[0])) {
          // swap the hardest session into the slot furthest from the long run
          let target = 0;
          let bestGap = -1;
          qDays.forEach((d, i) => {
            const gap = Math.min((longDay - d + 7) % 7, (d - longDay + 7) % 7);
            if (gap > bestGap) { bestGap = gap; target = i; }
          });
          const tmp = qList[target];
          qList[target] = qList[idxBefore];
          qList[idxBefore] = tmp;
          qReordered = true;
        }
      }
    }
    /* An easy long run is still the longest run of the week, so a method can
     * ask for its hardest session to stay clear of the days either side. */
    if (pat.guardLong && !qReordered && qList.length > 1 && qDays.length === qList.length) {
      const gapToLong = (d) => Math.min((longDay - d + 7) % 7, (d - longDay + 7) % 7);
      let hardest = 0;
      for (let i = 1; i < qList.length; i++) if (hardness(qList[i]) > hardness(qList[hardest])) hardest = i;
      if (hardness(qList[hardest]) >= 5 && gapToLong(qDays[hardest]) === 1) {
        let target = hardest;
        qDays.forEach((d, i) => { if (gapToLong(d) > gapToLong(qDays[target])) target = i; });
        if (target !== hardest) {
          const tmp = qList[target];
          qList[target] = qList[hardest];
          qList[hardest] = tmp;
          qReordered = true;
        }
      }
    }
    const days = [];
    let heavyUsed = false;
    let easyIdx = 0;
    let qPtr = 0;
    let mlPtr = 0;
    const order = [1, 2, 3, 4, 5, 6, 0];   // Monday-first display order

    order.forEach((dow) => {
      const iso = isoForDow(startISO, dow);
      const dl = dayLoad(iso);
      const entry = { iso, dow, dayName: U.DAY_NAMES[dow], sessions: [], role: 'easy', dayLoad: dl };

      if (dow === restDay) {
        entry.role = 'rest';
        entry.sessions.push(makeSession(pickTemplate('rest', { rotate: state.includeStrength ? 2 : 0 }), args, { slotMin: 0 }));
      } else if (dow === longDay) {
        const pairing = b2bDay != null;
        entry.role = pairing ? 'long (day 2 of 2)' : 'long';
        const stim = pairing ? 'b2b_long' : (pat.long || 'long_easy');
        const t = pickTemplate(stim, { excludeHills, prefer: pairing ? null : pat.longPrefer, rotate: rot });
        entry.sessions.push(makeSession(t, args, { slotMin: Math.round(state.longMin * (pairing ? 0.72 : 1) * dl.volume) }));
        entry.b2bSecond = pairing;
      } else if (dow === b2bDay) {
        entry.role = 'long (day 1 of 2)';
        const t = pickTemplate(pat.long || 'long_easy', { excludeHills, rotate: rot });
        entry.sessions.push(makeSession(t, args, { slotMin: Math.round(state.longMin * dl.volume) }));
        entry.b2bFirst = true;
      } else if (qDays.indexOf(dow) >= 0) {
        // medium-long quality days first, then the ordinary quality slots
        if (mlPtr < midLong.length) {
          const stim = midLong[mlPtr++];
          const t = pickTemplate(stim, { excludeHills, prefer: stim === 'long_easy' ? 'long_easy' : null, rotate: rot });
          entry.role = 'medium-long';
          entry.sessions.push(makeSession(t, args, { slotMin: Math.round(state.weekdayMin * 1.45 * dl.volume) }));
        } else {
          const slotEntry = qList[qPtr++];
          entry.role = 'quality';
          if (slotEntry && typeof slotEntry === 'object' && daysToRace(iso) <= 10) {
            // no double days in the final ten days: keep the morning session only
            const am = pickTemplate(slotEntry.am, { excludeHills, rotate: rot });
            entry.sessions.push(makeSession(am, args, { slotMin: Math.round(state.weekdayMin * dl.volume), doseScale: dl.quality }));
            entry.collapsedDouble = true;
          } else if (slotEntry && typeof slotEntry === 'object') {
            entry.role = 'double';
            const am = pickTemplate(slotEntry.am, { excludeHills, rotate: rot });
            const pm = pickTemplate(slotEntry.pm, { excludeHills, rotate: rot });
            entry.sessions.push(makeSession(am, args, { slotMin: Math.round(state.weekdayMin * dl.volume), when: 'Morning', doseScale: dl.quality }));
            entry.sessions.push(makeSession(pm, args, { slotMin: Math.round(state.weekdayMin * 0.85 * dl.volume), when: 'Evening', doseScale: dl.quality }));
          } else {
            const t = pickTemplate(slotEntry, { excludeHills, prefer: pat.prefer && pat.prefer[slotEntry], rotate: rot });
            entry.sessions.push(makeSession(t, args, { slotMin: Math.round(state.weekdayMin * dl.volume), doseScale: dl.quality }));
          }
        }
      } else {
        entry.role = 'easy';
        let stim = pat.easy || 'easy';
        /* Hill sprints are near-maximal force work. One a week is plenty, and
         * two on consecutive days is a strength session nobody asked for. */
        if (pat.strideDays != null && easyIdx >= pat.strideDays) stim = 'easy';
        const t = pickTemplate(stim, {
          excludeHills, prefer: pat.easyPrefer, rotate: weekIndex + easyIdx,
          avoid: (heavyUsed || pat.hillSprints ? HEAVY_EASY : []).concat(pat.easyAvoid || [])
        });
        if (HEAVY_EASY.indexOf(t.id) >= 0) heavyUsed = true;
        easyIdx++;
        entry.sessions.push(makeSession(t, args, { slotMin: Math.round(state.weekdayMin * dl.volume) }));
      }
      days.push(entry);
    });

    // Hudson-style hill sprints bolted onto the first easy day
    if (pat.hillSprints && !excludeHills) {
      const target = days.find((d) => d.role === 'easy');
      if (target) target.addon = { type: 'hill_sprints', text: '8 × 10 s maximal hill sprints at the end of this run, full recovery between.', why: Lib.STIMULI.hill_short.why };
    }

    // strength placement — never inside the last 10 days before a race
    const nearRace = days.some((d) => daysToRace(d.iso) >= 0 && daysToRace(d.iso) <= 10);
    if ((state.includeStrength || pat.forceStrength) && !nearRace) {
      const q = days.filter((d) => d.role === 'quality').concat(days.filter((d) => d.role === 'double'));
      if (q[0]) q[0].strength = Lib.STRENGTH.heavy;
      if (q[1]) q[1].strength = Lib.STRENGTH.heavy;
      const e = days.filter((d) => d.role === 'easy');
      if (e[0]) e[0].strength = Lib.STRENGTH.plyo;
      const r = days.find((d) => d.role === 'rest');
      if (r && state.includeStrength) r.strength = Lib.STRENGTH.core;
    }

    if (nearRace) {
      days.forEach((d) => { d.strength = null; });
      days.push.call(days);
    }
    return {
      index: weekIndex, cycleIndex, label: pat.label, note: pat.note,
      startISO, days, load, nearRace, b2bDay, qReordered,
      qualityDays: nQ
    };
  }

  function isoForDow(weekStartISO, dow) {
    // weekStartISO is a Monday
    const offset = dow === 0 ? 6 : dow - 1;
    return U.addDays(weekStartISO, offset);
  }

  function makeSession(template, args, o) {
    const { state, zones } = args;
    const ctx = { zones: zones.zones, unit: state.unit, slotMin: o.slotMin || state.weekdayMin };
    const key = template.id;
    const override = (state.overrides || {})[o.when ? key + '|' + o.when : key];
    let built;
    if (o.slotMin === 0 || template.kind === 'rest') {
      built = Lib.build(template.id, ctx, null);
    } else {
      let ov = override && override.params ? Object.assign({}, override.params) : null;
      if (o.doseScale && Math.abs(o.doseScale - 1) > 0.001 && !ov) {
        /* Down for a taper or deload, up for progression. The format and the
         * intensity never change — only how much of it there is. */
        const base = Lib.build(template.id, ctx, null);
        const b = base.bounds || {};
        if (b.reps && base.params.reps) {
          const want = U.clamp(Math.round(base.params.reps * o.doseScale), b.reps.min, b.reps.max);
          ov = { reps: want };
        } else if (b.contDur && base.params.contDur) {
          ov = { contDur: U.clamp(Math.round(base.params.contDur * o.doseScale), b.contDur.min, b.contDur.max) };
        }
        /* Never let progression push a session past the top of its effective
         * dose range — step back until it is inside the band again. */
        if (ov && o.doseScale > 1) {
          let guard = 0;
          while (guard++ < 12) {
            const probe = Lib.build(template.id, ctx, ov);
            if (!probe || !probe.dose || probe.dose.verdict !== 'high') break;
            if (ov.reps != null && ov.reps > (b.reps ? b.reps.min : 1)) ov.reps -= 1;
            else if (ov.contDur != null && ov.contDur > (b.contDur ? b.contDur.min : 1)) ov.contDur -= 1;
            else break;
          }
        }
      }
      built = Lib.build(override && override.templateId ? override.templateId : template.id, ctx, ov);
      if (!built) built = Lib.build(template.id, ctx, ov);
    }
    built.when = o.when || null;
    built.slotMin = o.slotMin;
    built.stimulusLabel = (Lib.STIMULI[built.stim] || {}).label || built.stim;
    built.family = (Lib.STIMULI[built.stim] || {}).family || '';
    built.swapped = !!(override && override.templateId && override.templateId !== template.id);
    built.edited = !!(override && override.params);
    built.key = o.when ? template.id + '|' + o.when : template.id;
    return built;
  }

  /* ------------------------------------------------------------------ *
   * Progression
   *
   * Non-periodised does not mean static: real evergreen training still
   * creeps, a rep at a time, over months. Progression here applies to the
   * QUALITY dose rather than to volume — volume is set by the slot lengths,
   * whereas quality is what the methods define and what the dose bands
   * measure — and it steps once per CYCLE rather than once per week, so each
   * step compares like with like (week 1 of cycle 2 against week 1 of cycle 1,
   * same stimulus).
   *
   * The ceiling is not an arbitrary number: each session stops progressing
   * when its dose would leave the effective range for its stimulus, because
   * the band's own argument is that beyond it you are buying fatigue rather
   * than fitness.
   */
  const PROGRESSION = {
    off: { rate: 0, ceiling: 1, label: 'No progression', note: 'Every cycle is the same. The plan holds fitness rather than building it.' },
    gentle: { rate: 0.02, ceiling: 1.18, label: 'Gentle (+2% a cycle)', note: 'About one extra rep every two or three cycles. Slow enough that you are unlikely to notice it happening.' },
    standard: { rate: 0.04, ceiling: 1.28, label: 'Standard (+4% a cycle)', note: 'Roughly one extra rep per cycle until the dose reaches the top of its effective range.' }
  };

  /* ------------------------------------------------------------------ *
   * Load profile for a week: progression, deload and taper
   * ------------------------------------------------------------------ */
  function loadFor(weekIndex, totalWeeks, state, taper, method) {
    const out = { volume: 1, quality: 1, dropQuality: 0, kind: 'normal', label: null, why: null };
    const prog = PROGRESSION[state.progression || 'off'] || PROGRESSION.off;
    if (prog.rate > 0 && method) {
      /* The stated rate is per cycle; it is applied weekly so that a session
       * repeated through a cycle visibly grows, rather than jumping at the
       * boundary where the template changes anyway. */
      const perWeek = Math.pow(1 + prog.rate, 1 / Math.max(1, method.cycleWeeks)) - 1;
      const grown = Math.min(prog.ceiling, Math.pow(1 + perWeek, weekIndex));
      out.quality = grown;
      out.progression = { scale: Math.round(grown * 1000) / 1000, capped: grown >= prog.ceiling - 1e-9 };
      if (grown > 1.004) {
        out.label = 'Quality +' + Math.round((grown - 1) * 100) + '%';
        out.why = 'Quality dose is ' + Math.round(grown * 100) + '% of week one. Individual sessions stop growing once their dose reaches the top of the effective range for that stimulus, so this is a ceiling rather than a slope that runs away.';
        out.kind = 'progress';
      }
    }
    const dl = Number(state.deloadEvery || 0);
    if (dl > 0 && weekIndex > 0 && (weekIndex + 1) % dl === 0) {
      out.volume = 0.78; out.quality = out.quality * 0.8; out.dropQuality = 1; out.kind = 'deload';
      out.label = 'Deload week';
      out.why = 'Volume down about 22%, one quality session removed, intensity unchanged. Absorb the previous block rather than adding to it.';
    }
    if (taper && taper.weeks[weekIndex]) {
      const t = taper.weeks[weekIndex];
      out.volume = t.volume; out.quality = t.quality; out.dropQuality = t.dropQuality;
      out.kind = 'taper'; out.label = t.label; out.why = t.why;
    }
    return out;
  }

  /* Progressive taper: volume falls day by day, intensity and frequency hold.
   * Targets the 41–60% volume reduction the taper meta-analysis supports,
   * reached progressively rather than in one step. */
  function buildTaper(weeks, raceISO, taperDays, state) {
    if (!raceISO || !taperDays) return null;
    const taperStart = U.addDays(raceISO, -taperDays + 1);
    const factorFor = (iso) => {
      const into = U.diffDays(taperStart, iso);
      if (into < 0) return null;                                  // not tapering yet
      const frac = U.clamp(1 - into / Math.max(1, taperDays - 1), 0, 1);
      return {
        frac,
        volume: 0.42 + 0.46 * frac,
        quality: 0.55 + 0.40 * frac,
        dropQuality: frac < 0.30 ? 1 : 0
      };
    };
    const map = {};
    weeks.forEach((wStart, i) => {
      const fs = [];
      for (let d = 0; d < 7; d++) {
        const f = factorFor(U.addDays(wStart, d));
        if (f) fs.push(f);
      }
      if (!fs.length) return;
      const vols = fs.map((f) => f.volume);
      const lo = Math.min.apply(null, vols), hi = Math.max.apply(null, vols);
      map[i] = {
        volume: U.avg(vols), quality: U.avg(fs.map((f) => f.quality)),
        dropQuality: fs[fs.length - 1].dropQuality,
        label: 'Taper — ' + Math.round(hi * 100) + (hi === lo ? '' : '→' + Math.round(lo * 100)) + '% volume',
        why: 'Volume steps down to ' + Math.round(lo * 100) + '% of normal by the end of this week, with the same number of sessions at the same paces. ' + TAPER_EVIDENCE
      };
    });
    return { start: taperStart, days: taperDays, weeks: map, factorFor };
  }


  /* ------------------------------------------------------------------ *
   * Weekly volume as an input
   *
   * Normally the week's volume is whatever falls out of the slot lengths
   * multiplied by the pace estimates — which means an error in the zones
   * propagates straight into the mileage. If the runner states a weekly
   * target instead, the weekday slot length is solved to hit it.
   *
   * The target can be set in minutes as well as kilometres, and minutes is
   * the safer choice: time is what you actually control and it does not
   * depend on the pace model being right.
   * ------------------------------------------------------------------ */
  function measureCycle(state, zones, method, weekdayMin) {
    const probe = Object.assign({}, state, { weekdayMin: weekdayMin });
    const neutral = { volume: 1, quality: 1, dropQuality: 0, kind: 'normal', label: null, why: null };
    let km = 0, min = 0;
    const n = Math.max(1, method.cycleWeeks);
    for (let i = 0; i < n; i++) {
      const w = buildWeek({
        state: probe, zones, weekIndex: i, cycleIndex: i,
        cycleNumber: 0, startISO: U.weekStart(state.startDate || U.todayISO()), method, load: neutral, taper: null
      });
      w.days.forEach((d) => d.sessions.forEach((s) => { km += s.estKm || 0; min += s.totalMin || 0; }));
    }
    return { km: km / n, min: min / n };
  }

  function solveWeekdayMin(state, zones, method, target, unit) {
    const key = unit === 'min' ? 'min' : 'km';
    let lo = 25, hi = 150;
    const atLo = measureCycle(state, zones, method, lo)[key];
    const atHi = measureCycle(state, zones, method, hi)[key];
    if (target <= atLo) return { value: lo, achieved: atLo, clamped: 'low' };
    if (target >= atHi) return { value: hi, achieved: atHi, clamped: 'high' };
    let best = state.weekdayMin;
    for (let i = 0; i < 14; i++) {
      const mid = (lo + hi) / 2;
      const got = measureCycle(state, zones, method, mid)[key];
      best = mid;
      if (got < target) lo = mid; else hi = mid;
      if (Math.abs(got - target) < (key === 'km' ? 0.2 : 1)) { best = mid; break; }
    }
    const value = Math.round(best);
    return { value, achieved: measureCycle(state, zones, method, value)[key], clamped: null };
  }

  /* ------------------------------------------------------------------ *
   * Public: build the whole plan
   * ------------------------------------------------------------------ */
  function plan(state, zones) {
    const method = Meth.get(state.methodId);
    const startISO = U.weekStart(state.startDate || U.todayISO());

    let volumeFit = null;
    if (state.volumeMode === 'drive' && Number(state.weeklyTarget) > 0) {
      const solved = solveWeekdayMin(state, zones, method, Number(state.weeklyTarget), state.weeklyTargetUnit);
      volumeFit = {
        requested: Number(state.weeklyTarget), unit: state.weeklyTargetUnit || 'km',
        weekdayMin: solved.value, achieved: solved.achieved, clamped: solved.clamped,
        from: state.weekdayMin
      };
      state = Object.assign({}, state, { weekdayMin: solved.value });
    }
    let totalWeeks;
    let raceISO = null;
    let taperDays = 0;
    let race = null;

    if (state.mode === 'race' && state.raceDate) {
      raceISO = state.raceDate;
      race = RACES.find((r) => r.id === state.raceId) || RACES[RACES.length - 1];
      taperDays = state.taperMode === 'custom' ? U.clamp(Number(state.taperDays) || race.taper, 3, 35) : race.taper;
      const span = U.diffDays(startISO, raceISO);
      totalWeeks = Math.max(1, Math.ceil((span + 1) / 7));
    } else {
      const n = Math.max(1, Number(state.durationValue) || 12);
      totalWeeks = state.durationUnit === 'months' ? Math.round(n * 4.345) : n;
    }
    totalWeeks = U.clamp(totalWeeks, 1, 104);

    const weekStarts = [];
    for (let i = 0; i < totalWeeks; i++) weekStarts.push(U.addDays(startISO, i * 7));
    const taper = buildTaper(weekStarts, raceISO, taperDays, state);

    let prevSundayHard = false;
    const weeks = weekStarts.map((ws, i) => {
      const load = loadFor(i, totalWeeks, state, taper, method);
      const cycleIndex = i % method.cycleWeeks;
      const cycleNumber = Math.floor(i / Math.max(1, method.cycleWeeks));
      const wk = buildWeek({ state, zones, weekIndex: i, cycleIndex, cycleNumber, startISO: ws, method, load, taper, prevSundayHard });
      const sun = wk.days.find((d) => d.dow === 0);
      prevSundayHard = !!sun && sun.sessions.some((s) => s.quality >= 12);
      return wk;
    });

    // race day + the final days
    if (raceISO) {
      const wi = weeks.findIndex((w) => U.diffDays(w.startISO, raceISO) >= 0 && U.diffDays(w.startISO, raceISO) <= 6);
      if (wi >= 0) {
        const day = weeks[wi].days.find((d) => d.iso === raceISO);
        if (day) {
          day.role = 'race';
          day.sessions = [raceSession(state, zones, race)];
          day.strength = null;
          day.addon = null;
        }
        // day before the race: short easy shakeout
        const pre = weeks[wi].days.find((d) => d.iso === U.addDays(raceISO, -1));
        if (pre && pre.role !== 'race') {
          pre.role = 'shakeout';
          pre.sessions = [shakeout(state, zones, 'Pre-race shakeout', 'Twenty to thirty minutes easy with three or four 20-second strides. Nothing else.')];
          pre.strength = null; pre.addon = null;
        }
        // two days out: short sharpener keeps the legs awake
        const two = weeks[wi].days.find((d) => d.iso === U.addDays(raceISO, -2));
        if (two && two.role !== 'race' && two.role !== 'rest') {
          two.role = 'sharpener';
          two.sessions = [sharpener(state, zones)];
          two.strength = null; two.addon = null;
        }
        // trim anything after the race
        weeks.forEach((w, i2) => {
          w.days.forEach((d) => {
            if (U.diffDays(raceISO, d.iso) > 0) {
              d.role = 'post-race';
              d.sessions = [shakeout(state, zones, 'Post-race recovery', 'Rest, walk, or 20–30 minutes very easy if you feel like it. Rule of thumb: one easy day per mile raced before any quality.')];
              d.strength = null; d.addon = null;
            }
          });
        });
      }
    }

    const summary = summarise(weeks, state, zones, method);
    if (volumeFit) summary.volumeFit = volumeFit;
    return {
      method, weeks, totalWeeks, startISO, raceISO, race, taper, taperDays, volumeFit,
      summary, mode: state.mode || 'continuous', weekdayMin: state.weekdayMin
    };
  }

  function raceSession(state, zones, race) {
    const z = zones.zones;
    const label = race && race.m ? race.label : 'Race';
    const dist = race && race.m ? race.m : 0;
    const pred = zones.computed && zones.computed.results && zones.computed.results.vdot && zones.computed.results.vdot.predict && dist
      ? zones.computed.results.vdot.predict(dist) : null;
    return {
      id: 'race_day', stim: 'race', title: 'RACE — ' + label, rest: false, race: true,
      src: 'Race day', why: 'Everything in the plan existed to make this day possible.',
      segments: [
        { phase: 'WU', text: 'Race warm-up: 15–20 min easy, drills, 3–4 strides, finish 10 min before the gun', min: 20, zone: 'easy', zoneLabel: z.easy.label, color: z.easy.color, pace: U.fmtPaceRange(z.easy.pace, state.unit, true), paceSec: null, hr: U.fmtHrRange(z.easy.hr, false), rec: null, quality: false },
        { phase: 'WORK', text: label + (pred ? ' — model prediction ' + U.fmtClock(pred) : ''), min: pred ? pred / 60 : 0, zone: 'lt2', zoneLabel: 'Race', color: '#dc2626', pace: dist && pred ? U.fmtPace(pred / dist * 1000, state.unit, true) : '–', paceSec: dist && pred ? pred / dist * 1000 : null, hr: 'Race effort', rec: null, quality: true, note: 'Go out at the pace you can hold, not the pace you hope to hold. The first kilometre is never the one that wins it.' },
        { phase: 'CD', text: 'Cool-down: walk, then 10 min very easy if you can', min: 10, zone: 'recovery', zoneLabel: z.recovery.label, color: z.recovery.color, pace: U.fmtPaceRange(z.recovery.pace, state.unit, true), paceSec: null, hr: '–', rec: null, quality: false }
      ],
      totalMin: 30 + (pred ? Math.round(pred / 60) : 0),
      estKm: dist ? U.round1(dist / 1000 + 5) : 0,
      quality: 0, split: { easy: 30, mod: 0, hard: pred ? pred / 60 : 0 },
      dose: null, recoveryModes: [], params: {}, bounds: {}, stimulusLabel: 'Race', family: 'Competition'
    };
  }

  function shakeout(state, zones, title, text) {
    const z = zones.zones;
    return {
      id: 'shakeout', stim: 'recovery_run', title, src: 'Taper practice', why: 'Keeps the legs moving without adding a single useful gram of fatigue.',
      segments: [{ phase: 'RUN', text, min: 25, zone: 'easy', zoneLabel: z.easy.label, color: z.easy.color, pace: U.fmtPaceRange(z.easy.pace, state.unit, true), paceSec: (z.easy.pace || [330])[0], hr: U.fmtHrRange(z.easy.hr, false), rec: null, quality: false }],
      totalMin: 25, estKm: 0, quality: 0, split: { easy: 25, mod: 0, hard: 0 }, dose: null,
      recoveryModes: [], params: {}, bounds: {}, stimulusLabel: 'Shakeout', family: 'Recovery'
    };
  }

  function sharpener(state, zones) {
    const z = zones.zones;
    return {
      id: 'sharpener', stim: 'recovery_run', title: 'Pre-race sharpener', src: 'Taper practice',
      why: 'A tiny dose of race-pace running two days out keeps neuromuscular recruitment switched on. Frequency and intensity are what the taper literature says to preserve; volume is what you cut.',
      segments: [
        { phase: 'WU', text: '15 min easy', min: 15, zone: 'easy', zoneLabel: z.easy.label, color: z.easy.color, pace: U.fmtPaceRange(z.easy.pace, state.unit, true), paceSec: (z.easy.pace || [330])[0], hr: U.fmtHrRange(z.easy.hr, false), rec: null, quality: false },
        { phase: 'WORK', text: '4 × 60 s at critical-velocity effort, 2 min easy jog between', min: 4, zone: 'cv', zoneLabel: z.cv.label, color: z.cv.color, pace: U.fmtPaceRange(z.cv.pace, state.unit, true), paceSec: (z.cv.pace || [240])[0], hr: U.fmtHrRange(z.cv.hr, true), rec: Lib.RECOVERY_MODES.must_jog, quality: true },
        { phase: 'REC', text: 'Recovery jogs between the reps', min: 6, zone: 'recovery', zoneLabel: z.recovery.label, color: z.recovery.color, pace: U.fmtPaceRange(z.recovery.pace, state.unit, true), paceSec: (z.recovery.pace || [400])[0], hr: U.fmtHrRange(z.recovery.hr, false), rec: Lib.RECOVERY_MODES.must_jog, quality: false },
        { phase: 'CD', text: '8 min easy', min: 8, zone: 'easy', zoneLabel: z.easy.label, color: z.easy.color, pace: U.fmtPaceRange(z.easy.pace, state.unit, true), paceSec: (z.easy.pace || [330])[0], hr: U.fmtHrRange(z.easy.hr, false), rec: null, quality: false }
      ],
      totalMin: 33, estKm: 0, quality: 4, split: { easy: 29, mod: 0, hard: 4 }, dose: null,
      recoveryModes: [Lib.RECOVERY_MODES.must_jog], params: {}, bounds: {}, stimulusLabel: 'Sharpener', family: 'Competition'
    };
  }

  /* ------------------------------------------------------------------ *
   * Summaries & analytics
   * ------------------------------------------------------------------ */
  function summarise(weeks, state, zones, method) {
    const ltZone = zones.zones && zones.zones.lt2 && zones.zones.lt2.pace;
    const thresholdPace = ltZone ? (ltZone[0] + ltZone[1]) / 2 : null;
    const load = root.Load ? root.Load.analyse(weeks, thresholdPace) : null;
    const perWeek = weeks.map((w) => {
      let min = 0, km = 0, quality = 0;
      const split = { easy: 0, mod: 0, hard: 0 };
      const stims = {};
      w.days.forEach((d) => d.sessions.forEach((s) => {
        min += s.totalMin || 0;
        km += s.estKm || 0;
        quality += s.quality || 0;
        if (s.split) { split.easy += s.split.easy; split.mod += s.split.mod; split.hard += s.split.hard; }
        if (s.stim && s.stim !== 'rest') stims[s.stim] = (stims[s.stim] || 0) + 1;
      }));
      const tot = split.easy + split.mod + split.hard || 1;
      return {
        index: w.index, label: w.label, startISO: w.startISO, load: w.load,
        min: Math.round(min), km: U.round1(km), quality: U.round1(quality),
        split, pct: { easy: split.easy / tot * 100, mod: split.mod / tot * 100, hard: split.hard / tot * 100 },
        stims, runDays: w.days.filter((d) => d.sessions.some((s) => (s.totalMin || 0) > 0)).length,
        sessions: w.days.reduce((a, d) => a + d.sessions.filter((s) => (s.totalMin || 0) > 0).length, 0)
      };
    });
    const totKm = perWeek.reduce((a, w) => a + w.km, 0);
    const totMin = perWeek.reduce((a, w) => a + w.min, 0);
    const avgSplit = { easy: 0, mod: 0, hard: 0 };
    perWeek.forEach((w) => { avgSplit.easy += w.split.easy; avgSplit.mod += w.split.mod; avgSplit.hard += w.split.hard; });
    const sum = avgSplit.easy + avgSplit.mod + avgSplit.hard || 1;

    const tid = {
      easy: avgSplit.easy / sum * 100, mod: avgSplit.mod / sum * 100, hard: avgSplit.hard / sum * 100
    };
    const shape = tid.mod > tid.easy ? 'threshold'
      : tid.hard > tid.mod ? 'polarized' : 'pyramidal';

    perWeek.forEach((w, i) => {
      if (load && load.perWeek[i]) w.loadStats = load.perWeek[i];
    });

    const out = {
      perWeek, totalKm: Math.round(totKm), totalMin: totMin,
      avgKm: U.round1(totKm / perWeek.length), avgMin: Math.round(totMin / perWeek.length),
      tid, shape, declaredTid: method.tid, load,
      peakKm: Math.max.apply(null, perWeek.map((w) => w.km)),
      notices: notices(perWeek, state, zones, method, shape)
    };
    if (load && root.Load) out.notices = out.notices.concat(root.Load.flags(load, out, state));
    return out;
  }

  function tidOf(perWeek) {
    const a = { easy: 0, mod: 0, hard: 0 };
    perWeek.forEach((w) => { a.easy += w.split.easy; a.mod += w.split.mod; a.hard += w.split.hard; });
    const s = a.easy + a.mod + a.hard || 1;
    return { easy: a.easy / s * 100, mod: a.mod / s * 100, hard: a.hard / s * 100 };
  }

  function notices(perWeek, state, zones, method, shape) {
    const out = [];
    const staleCheck = (iso, which) => {
      if (!iso) return;
      const age = U.diffDays(iso, U.todayISO());
      if (age < 0) { out.push({ level: 'warn', text: 'Your ' + which + ' is dated in the future. The zones will be wrong until that is corrected.' }); return; }
      if (age > 168) out.push({ level: 'warn', text: 'Your ' + which + ' is ' + Math.round(age / 30) + ' months old. Every pace in this plan rests on it, and that is long enough for it to be well out of date — race again, run a time trial, or use the zone check in the Zones tab against a recent session.' });
      else if (age > 84) out.push({ level: 'info', text: 'Your ' + which + ' is ' + Math.round(age / 7) + ' weeks old. Worth checking the paces still match what your heart rate is doing — there is a zone check in the Zones tab for exactly that.' });
    };
    staleCheck(state.raceDate1, 'race result');
    staleCheck(state.race2Date, 'second race result');
    if (!zones.raceOk && state.paceSource !== 'manual') {
      out.push({ level: 'warn', text: 'No recent race entered, so the pace models have nothing to work from. Enter a race result, or switch the pace source to manual.' });
    }
    const lowHrOk = method.tid === 'lowhr' && tidOf(perWeek).easy > 92;
    /* A mixed method has no single target shape, so there is nothing to miss. */
    if (shape !== method.tid && method.tid !== 'mixed' && !lowHrOk && !(shape === 'pyramidal' && method.tid === 'threshold')) {
      out.push({ level: 'info', text: 'This method is described as ' + (Meth.TID[method.tid] || {}).label + ', but with your session lengths the plan comes out ' + (Meth.TID[shape] || {}).label.toLowerCase() + '. That is usually the weekday slot length — lengthen the easy runs to push it back towards the intended shape.' });
    }
    const avg = perWeek.reduce((a, w) => a + w.km, 0) / perWeek.length;
    const avgMin = perWeek.reduce((a, w) => a + w.min, 0) / perWeek.length;
    const target = Number(state.weeklyTarget) || 0;
    if (target > 0 && state.volumeMode !== 'drive') {
      const unit = state.weeklyTargetUnit === 'min' ? 'min' : 'km';
      const got = unit === 'min' ? avgMin : avg;
      const drift = (got - target) / target * 100;
      if (Math.abs(drift) > 10) {
        out.push({
          level: 'warn',
          text: 'This plan averages ' + Math.round(got) + ' ' + unit + ' a week against your stated ' + target + ' ' + unit +
            ' — ' + (drift > 0 ? 'about ' + Math.round(drift) + '% more' : 'about ' + Math.round(-drift) + '% less') +
            '. Adjust the slot lengths, or switch the volume target to "solve the slot length for me".' +
            (unit === 'km' ? ' Note that the kilometre figure depends on the pace model being right; setting the target in minutes avoids that.' : '')
        });
      }
    }

    if (state.weekdayMin < 40) out.push({ level: 'info', text: 'Weekday slots of ' + state.weekdayMin + ' min leave little room for a warm-up, the quality and a cool-down. Quality doses have been scaled down to fit.' });
    const terrainLed = { mountain_vert: 1, cross_country: 1, lydiard_evergreen: 1, koop_ultra: 1 };
    if (state.excludeHills && terrainLed[method.id]) {
      out.push({ level: 'warn', text: method.short + ' is a terrain-led method, and you have hill work excluded. The climbing and descending sessions have been replaced by flat equivalents, which trains something, but not what this method is for.' });
    }
    if (state.weather && state.weather !== 'ideal') {
      out.push({ level: 'info', text: 'Paces have been eased for ' + (zones.weather.label || '').toLowerCase() + '. ' + zones.weather.note });
    }
    if (state.mode === 'race' && state.raceId) {
      const dk = Meth.RACE_TO_DIST[state.raceId];
      const fit = Meth.suitability(method, dk);
      const dl = (Meth.DISTANCES.find((d) => d.k === dk) || {}).label;
      if (dk && fit === 0) {
        const better = Meth.METHODS.filter((m) => Meth.suitability(m, dk) === 3).slice(0, 3).map((m) => m.short);
        out.push({ level: 'warn', text: method.short + ' is not a ' + dl + ' method — it trains the right systems but not the right specificity. Built for that distance: ' + better.join(', ') + '.' });
      } else if (dk && fit === 1) {
        out.push({ level: 'info', text: method.short + ' is usable for ' + dl + ' but is not built for it. Check the Methods tab for what it is aimed at before committing a whole block.' });
      }
    }
    if (state.mode === 'race' && state.raceDate) {
      const span = U.diffDays(U.weekStart(state.startDate || U.todayISO()), state.raceDate);
      if (span < 21) out.push({ level: 'warn', text: 'Only ' + span + ' days to the race. Most of this plan will be taper; there is no time for the training to change your fitness.' });
    }
    return out;
  }

  const API = { RACES, TAPER_EVIDENCE, INTENSITY, PROGRESSION, measureCycle, solveWeekdayMin, plan, placeQuality, pickTemplate, buildTaper };
  root.Planner = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
