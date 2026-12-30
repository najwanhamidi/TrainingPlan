/* Exports aimed at devices and training platforms, rather than at a human
 * reading a page:
 *
 *   - intervals.icu   workout-builder text, and the JSON shape its bulk
 *                     endpoint accepts, for a watch to execute.
 *   - qdomyos-zwift   the treadmill XML QZ runs, with the speed of every
 *                     segment resolved to the belt.
 *
 * Both are deliberately configurable, because the right output depends on
 * hardware the app cannot see: which alerts a watch fires, how fast a belt
 * goes, what speed step it accepts.
 */
(function (root) {
  'use strict';
  const U = root.U;

  /* ==================== shared ==================== */

  /* Segments carry a single mid pace; the band lives on the zone. Recovery
   * steps are the exception — their prescribed pace is deliberately slower
   * than the easy band they are nominally in, so the segment wins there. */
  function bandFor(seg, zones) {
    const z = zones && zones.zones && zones.zones[seg.zone];
    if (seg.band) {
      /* Zone bands are exported before any heat adjustment, so take it back
       * out here too or the two kinds of step would disagree. */
      const wx = (zones && zones.weather && zones.weather.factor) || 1;
      return [seg.band[0] / wx, seg.band[1] / wx];
    }
    if (seg.phase === 'REC' || !z || !z.paceRaw) {
      return seg.paceSec ? [seg.paceSec, seg.paceSec] : null;
    }
    return [z.paceRaw[0], z.paceRaw[1]];          // [faster, slower]
  }

  function hrBandFor(seg, zones) {
    const z = zones && zones.zones && zones.zones[seg.zone];
    if (!z || !z.hr || z.hr.min == null) return null;
    return [z.hr.min, z.hr.max];
  }

  function thresholdOf(zones) {
    const p = zones && zones.zones && zones.zones.lt2 && zones.zones.lt2.pace;
    return p ? (p[0] + p[1]) / 2 : null;
  }

  /* Real segments only: labels are presentation, not steps. */
  function steps(session) {
    return (session.segments || []).filter((g) => g.phase !== 'LBL' && (g.min > 0 || g.distM > 0));
  }

  /* A signature that ignores the rep number in the text, so "Rep 1 — 3 min"
   * and "Rep 2 — 3 min" collapse into one repeated block. */
  function sig(g) {
    return [g.phase, Math.round((g.min || 0) * 60), g.zone, Math.round(g.paceSec || 0), Math.round(g.distM || 0)].join('|');
  }

  /* Collapse consecutive repeats into {reps, block} groups. Nested repeats
   * are not supported by intervals.icu, so this stays one level deep. */
  function groupRepeats(segs) {
    const out = [];
    let i = 0;
    while (i < segs.length) {
      let best = null;
      for (let len = 1; len <= 6 && i + len * 2 <= segs.length; len++) {
        let n = 1;
        while (i + (n + 1) * len <= segs.length) {
          let same = true;
          for (let k = 0; k < len; k++) {
            if (sig(segs[i + k]) !== sig(segs[i + n * len + k])) { same = false; break; }
          }
          if (!same) break;
          n++;
        }
        if (n >= 2 && (!best || n * len > best.n * best.len)) best = { len, n };
      }
      if (best) {
        out.push({ reps: best.n, block: segs.slice(i, i + best.len) });
        i += best.n * best.len;
      } else {
        out.push({ reps: 1, block: [segs[i]] });
        i++;
      }
    }
    return out;
  }

  /* ==================== intervals.icu ==================== */

  const ICU_DEFAULTS = {
    target: 'pace',        // pace | hr | none
    paceStyle: 'percent',  // percent | absolute | zone
    rangeStyle: 'range',   // range | mid
    padSec: 0,             // widen each side of a pace range, s/km
    easyTargets: false,    // targets on easy, warm-up, cool-down and recovery steps
    useDistance: true,     // km steps where the workout prescribes a distance
    cues: true,            // zone label as the step cue
    notes: true,           // session rationale in the description
    name: 'stimulus',      // stimulus | title
    lthr: null             // needed for heart-rate targets
  };

  function icuDur(min) {
    const s = Math.round((min || 0) * 60);
    if (s < 60) return s + 's';
    const m = Math.floor(s / 60), r = s % 60;
    return r ? m + 'm' + r + 's' : m + 'm';
  }

  function icuDist(m, unit) {
    if (unit === 'mi') {
      const mi = m / 1609.344;
      return (Math.round(mi * 100) / 100) + 'mi';
    }
    const km = m / 1000;
    return (Math.round(km * 1000) / 1000) + 'km';
  }

  /* mm:ss for a pace in seconds per km or mile. */
  function icuPace(sec, unit) {
    const per = unit === 'mi' ? sec * 1.609344 : sec;
    const s = Math.round(per);
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }

  /* % of threshold pace. Faster than threshold is above 100, matching the
   * way intervals.icu reads a running pace target. */
  function icuPct(paceSec, lt) { return Math.round(lt / paceSec * 100); }

  function icuTarget(seg, zones, o) {
    if (o.target === 'none') return '';
    const easy = !seg.quality && (seg.phase === 'REC' || seg.phase === 'WU' || seg.phase === 'CD' || seg.zone === 'easy' || seg.zone === 'recovery');
    if (easy && !o.easyTargets) return '';

    if (o.target === 'hr') {
      const hb = hrBandFor(seg, zones);
      if (!hb || !o.lthr) return '';
      /* intervals.icu has no absolute-bpm target. The documented forms are a
       * percentage of max HR, a percentage of LTHR, or an HR zone. Our bands
       * are derived from LTHR, so %LTHR is both valid and the form that keeps
       * following the athlete if their threshold moves. */
      const lo = Math.round(hb[0] / o.lthr * 100), hi = Math.round(hb[1] / o.lthr * 100);
      if (o.rangeStyle === 'mid' || lo === hi) return Math.round((lo + hi) / 2) + '% LTHR';
      return lo + '-' + hi + '% LTHR';
    }

    const b = bandFor(seg, zones);
    if (!b) return '';
    const lt = thresholdOf(zones);

    if (o.paceStyle === 'zone' && seg.zone && zones.zones[seg.zone] && zones.zones[seg.zone].icuZone) {
      return zones.zones[seg.zone].icuZone + ' Pace';
    }

    if (o.paceStyle === 'percent' && lt) {
      if (o.rangeStyle === 'mid') return icuPct((b[0] + b[1]) / 2, lt) + '% Pace';
      const fast = icuPct(b[0] - o.padSec, lt), slow = icuPct(b[1] + o.padSec, lt);
      return slow === fast ? fast + '% Pace' : slow + '-' + fast + '% Pace';
    }

    const u = o.unit === 'mi' ? '/mi' : '/km';
    if (o.rangeStyle === 'mid') return icuPace((b[0] + b[1]) / 2, o.unit) + u + ' Pace';
    const f = icuPace(b[0] - o.padSec, o.unit), s = icuPace(b[1] + o.padSec, o.unit);
    /* Slower bound first: that is the order intervals.icu's own running
     * examples use, and a mm:ss range reads naturally as low to high. */
    return s === f ? f + u + ' Pace' : s + '-' + f + u + ' Pace';
  }

  function icuStep(seg, zones, o) {
    const cue = o.cues ? cueFor(seg) : '';
    const end = (o.useDistance && seg.distM) ? icuDist(seg.distM, o.unit) : icuDur(seg.min);
    const tgt = icuTarget(seg, zones, o);
    return '- ' + (cue ? cue + ' ' : '') + end + (tgt ? ' ' + tgt : '');
  }

  function cueFor(seg) {
    if (seg.phase === 'WU') return 'Warm-up';
    if (seg.phase === 'CD') return 'Cool-down';
    if (seg.phase === 'REC') {
      if (!seg.rec) return 'Recovery';
      /* The modality matters more than the word "recovery": whether you may
       * walk is the thing a runner needs to read mid-rep. */
      const c = seg.rec.code;
      if (c === 'must_jog') return 'Recovery — jog, do not walk';
      if (c === 'must_float') return 'Float — keep running';
      if (c === 'must_walk') return 'Recovery — walk';
      if (c === 'full_rest') return 'Full rest — stand';
      if (c === 'walk_down' || c === 'uphill_return') return 'Recovery — walk back down';
      if (c === 'walk_or_stand') return 'Recovery — walk or stand';
      if (c === 'jog_walk_jog') return 'Recovery — jog, walk, jog';
      return 'Recovery — jog, walk or stand';
    }
    return seg.zoneLabel || '';
  }

  /* The workout-builder text for one session. */
  function icuWorkout(session, zones, opts) {
    const o = Object.assign({}, ICU_DEFAULTS, opts || {});
    const L = [];

    if (o.notes) {
      if (session.why) L.push(session.why);
      if (session.dose) L.push('Dose: ' + session.dose.value + ' ' + session.dose.unit + ' (effective ' + session.dose.band[0] + '–' + session.dose.band[2] + ', optimum ' + session.dose.band[1] + ').');
      if (session.src) L.push('Source: ' + session.src);
      /* With the heart-rate target left off the steps, the band still belongs
       * in the notes — it is guidance the watch will not alert on. */
      if (o.target === 'pace') {
        const q = steps(session).filter((g) => g.quality)[0];
        const hb = q ? hrBandFor(q, zones) : null;
        if (hb) L.push('Heart rate for the quality work, as a guide only: ' + hb[0] + '–' + hb[1] + ' bpm.');
      }
      (session.recoveryModes || []).forEach((m) => L.push('Recovery, ' + m.label.replace(/^[A-Z]/, (c) => c.toLowerCase()) + ' — ' + m.allow));
      if (L.length) L.push('');
    }

    const groups = groupRepeats(steps(session));
    groups.forEach((g, i) => {
      if (g.reps > 1) {
        if (L.length && L[L.length - 1] !== '') L.push('');
        L.push('Main set ' + g.reps + 'x');
        g.block.forEach((seg) => L.push(icuStep(seg, zones, o)));
        if (i < groups.length - 1) L.push('');
      } else {
        const after = i > 0 && groups[i - 1].reps > 1;
        g.block.forEach((seg, k) => {
          const line = icuStep(seg, zones, o);
          /* A workout of ten reps becomes "9x" plus one, because the last rep
           * has no recovery after it. Say so, or it reads as a stray step. */
          L.push(after && k === 0 && seg.quality ? line.replace(/^- /, '- Final rep ') : line);
        });
      }
    });

    return {
      name: (o.name === 'title' ? session.title : (session.stimulusLabel || session.title)),
      description: L.join('\n').replace(/\n{3,}/g, '\n\n').trim()
    };
  }

  /* One text file holding the whole plan, to paste session by session. */
  function icuPlanText(plan, state, zones, opts) {
    const o = Object.assign({}, ICU_DEFAULTS, { unit: state.unit, lthr: state.lthr }, opts || {});
    const L = [];
    L.push('# ' + plan.method.name + ' — intervals.icu workouts');
    L.push('');
    L.push('Paste each block below into the intervals.icu workout builder, or');
    L.push('use the JSON export to upload the plan in one go.');
    L.push('');
    if (o.target === 'pace') {
      const lt = thresholdOf(zones);
      L.push('Pace targets are ' + (o.paceStyle === 'percent'
        ? 'percentages of threshold pace. Set your intervals.icu threshold pace to ' + icuPace(lt, o.unit) + (o.unit === 'mi' ? '/mi' : '/km') + ' so they resolve to the paces this plan intends.'
        : 'absolute, taken straight from this plan. They do not follow your intervals.icu threshold pace if you change it.'));
    } else if (o.target === 'hr') {
      L.push('Steps are heart-rate targeted. Pace is in the notes only.');
    } else {
      L.push('Steps carry no targets at all — duration and cue text only, so the watch has nothing to alert against.');
    }
    if (!o.easyTargets) L.push('Easy, warm-up, cool-down and recovery steps carry no target, which is where most range alerts come from.');
    L.push('');
    L.push('---');

    plan.weeks.forEach((w) => {
      L.push('');
        /* w.label is the week's place in the rolling cycle, not in the plan,
         * so "Week 5 — Week 1" has to say which is which. */
        const cyc = w.label && w.label !== 'Week ' + (w.index + 1) ? w.label.replace(/^Week /, 'cycle week ') : null;
        const tag = [cyc, w.load.label].filter(Boolean);
        L.push('## Week ' + (w.index + 1) + (tag.length ? ' — ' + tag.join(', ') : ''));
      w.days.forEach((d) => {
        d.sessions.forEach((s) => {
          if (!steps(s).length) return;              // rest days have no steps
          const wk = icuWorkout(s, zones, o);
          L.push('');
          L.push('### ' + d.iso + ' ' + U.DAY_SHORT[d.dow] + ' — ' + wk.name);
          L.push('');
          L.push('```');
          L.push(wk.description);
          L.push('```');
        });
      });
    });
    return L.join('\n');
  }

  /* The array the intervals.icu events bulk endpoint accepts. */
  function icuBulkJSON(plan, state, zones, opts) {
    const o = Object.assign({}, ICU_DEFAULTS, { unit: state.unit, lthr: state.lthr }, opts || {});
    const events = [];
    plan.weeks.forEach((w) => {
      w.days.forEach((d) => {
        d.sessions.forEach((s, i) => {
          const wk = icuWorkout(s, zones, o);
          /* A rest day has no steps. It still belongs on the calendar, as a
           * note rather than a workout, so the week reads as planned. */
          if (!steps(s).length) {
            if (o.restNotes !== false) {
              events.push({
                start_date_local: d.iso + 'T00:00:00',
                category: 'NOTE',
                name: s.title || 'Rest day',
                description: s.why || '',
                external_id: 'erp-' + d.iso + '-' + i
              });
            }
            return;
          }
          events.push({
            start_date_local: d.iso + 'T00:00:00',
            category: 'WORKOUT',
            type: 'Run',
            name: wk.name,
            description: wk.description,
            moving_time: Math.round(s.totalMin * 60),
            external_id: 'erp-' + d.iso + '-' + i
          });
        });
      });
    });
    return JSON.stringify(events, null, 2);
  }

  /* ==================== qdomyos-zwift ==================== */

  const QZ_DEFAULTS = {
    maxSpeed: 20,          // belt ceiling, km/h
    minSpeed: 1,           // below this the belt is treated as stopped
    step: 0.1,             // belt speed increment
    inclination: 0,        // held constant; see note in qzRows
    setInclination: true,
    forcespeed: true,      // QZ drives the belt rather than only displaying
    looptimehr: 10,
    restMode: 'prescribed',// prescribed | walk | stand
    walkSpeed: 5,
    fanspeed: 0,           // 0 omits the attribute
    overspeed: 'cap',      // cap | omit — segments faster than the belt
    device: true           // emit device="treadmill" on <rows>
  };

  function qzClock(sec) {
    const s = Math.max(0, Math.round(sec));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
    return [h, m, r].map((n) => String(n).padStart(2, '0')).join(':');
  }

  function qzSpeed(paceSec, o) {
    if (!paceSec || paceSec <= 0) return 0;
    let kmh = 3600 / paceSec;
    kmh = Math.round(kmh / o.step) * o.step;
    kmh = Math.min(o.maxSpeed, kmh);
    if (kmh < o.minSpeed) kmh = 0;
    /* Trim binary noise: 0.1 steps are not exact in floating point. */
    return Math.round(kmh * 1000) / 1000;
  }

  function xmlEscape(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function qzRows(session, zones, state, opts) {
    const o = Object.assign({}, QZ_DEFAULTS, opts || {});
    const rows = [];
    const dropped = [];
    const over = (g) => g.paceSec > 0 && 3600 / g.paceSec > o.maxSpeed + 1e-9;

    let list = steps(session);
    if (o.overspeed === 'omit') {
      /* Strides and sprints are the usual casualty. A belt cannot be
       * accelerated to and held at 20 km/h for twenty seconds, and capping
       * them to the belt limit turns a neuromuscular stimulus into a tempo
       * rep — a different workout wearing the same name.
       *
       * Dropping a rep has to take its recovery with it, or the file is left
       * with jogs recovering from nothing. */
      const keep = list.map(over).map((x) => !x);
      list.forEach((g, i) => {
        if (g.phase !== 'REC' || keep[i] === false) return;
        const prevWork = list[i - 1] && list[i - 1].phase !== 'REC' ? i - 1 : -1;
        const nextWork = list[i + 1] && list[i + 1].phase !== 'REC' ? i + 1 : -1;
        const orphanBefore = prevWork >= 0 ? !keep[prevWork] : true;
        const orphanAfter = nextWork >= 0 ? !keep[nextWork] : true;
        if (orphanBefore && orphanAfter) keep[i] = false;
      });
      list.forEach((g, i) => { if (!keep[i]) dropped.push(g.text); });
      list = list.filter((g, i) => keep[i]);
    }

    list.forEach((seg) => {
      let paceSec = seg.paceSec;
      let note = seg.text;
      const tooFast = over(seg);

      if (seg.phase === 'REC') {
        if (o.restMode === 'stand') { paceSec = 0; note = seg.text + ' — standing'; }
        else if (o.restMode === 'walk') { paceSec = 3600 / o.walkSpeed; note = seg.text + ' — walk'; }
      }

      rows.push({
        duration: qzClock((seg.min || 0) * 60),
        speed: paceSec === 0 ? 0 : qzSpeed(paceSec, o),
        message: note + (tooFast ? ' (capped at belt max)' : ''),
        capped: tooFast
      });
    });
    rows.forEach((r, i) => { r.message = (i + 1) + '. ' + r.message; });
    return { rows, dropped, opts: o };
  }

  function qzXML(session, zones, state, opts) {
    const r = qzRows(session, zones, state, opts), o = r.opts;
    const L = ['<?xml version="1.0" encoding="UTF-8"?>'];
    L.push('<rows' + (o.device ? ' device="treadmill"' : '') + '>');
    r.rows.forEach((row) => {
      const a = [];
      a.push('duration="' + row.duration + '"');
      a.push('speed="' + row.speed + '"');
      /* Inclination is written on every row and held constant. QZ's incline
       * compensation has been reported to override an explicit forcespeed
       * target when the incline changes mid-workout, so the exporter does not
       * vary it. */
      if (o.setInclination) a.push('inclination="' + o.inclination + '"');
      if (o.fanspeed > 0) a.push('fanspeed="' + o.fanspeed + '"');
      if (o.forcespeed) a.push('forcespeed="1"');
      a.push('looptimehr="' + o.looptimehr + '"');
      L.push('    <row ' + a.join(' ') + '>');
      L.push('        <textevent timeoffset="0" message="' + xmlEscape(row.message) + '"/>');
      L.push('    </row>');
    });
    L.push('</rows>');
    return L.join('\n');
  }

  function slug(s) {
    return String(s).replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '_').slice(0, 48) || 'workout';
  }

  /* One XML file per session. QZ loads a single training program at a time. */
  function qzFiles(plan, state, zones, opts) {
    const files = [];
    plan.weeks.forEach((w) => {
      w.days.forEach((d) => {
        d.sessions.forEach((s) => {
          if (!steps(s).length) return;              // nothing for a belt to do
          files.push({
            name: 'W' + String(w.index + 1).padStart(2, '0') + '_' + d.iso + '_' + slug(s.title) + '.xml',
            xml: qzXML(s, zones, state, opts),
            session: s,
            iso: d.iso
          });
        });
      });
    });
    return files;
  }

  /* Belt ceiling is the one setting that silently changes the workout, so
   * the caller is told which sessions it touched. */
  function qzWarnings(plan, state, zones, opts) {
    const o = Object.assign({}, QZ_DEFAULTS, opts || {});
    const hit = [], drop = [];
    plan.weeks.forEach((w) => w.days.forEach((d) => d.sessions.forEach((s) => {
      const r = qzRows(s, zones, state, o);
      if (r.rows.some((x) => x.capped)) hit.push(d.iso + ' ' + s.title);
      if (r.dropped.length) drop.push(d.iso + ' ' + s.title);
    })));
    const out = [];
    if (hit.length) {
      out.push({
        kind: 'warn',
        text: hit.length + ' session' + (hit.length > 1 ? 's have' : ' has') + ' a prescribed speed above the ' + o.maxSpeed +
          ' km/h belt limit, so those segments were slowed to it. The stimulus will be lower than the plan intends — strides and sprints in particular stop being strides. First: ' + hit[0] + '.'
      });
    }
    if (drop.length) {
      out.push({
        kind: 'info',
        text: drop.length + ' session' + (drop.length > 1 ? 's have' : ' has') + ' segments above the belt limit, and those segments were left out. Run them outside — strides need ground you can accelerate on, not a belt. First: ' + drop[0] + '.'
      });
    }
    return out;
  }


  /* ==================== zip ====================
   * QZ loads one training program at a time, so a plan is many files. A
   * store-only (uncompressed) zip is a few dozen lines and avoids pulling a
   * library into an app that otherwise has no dependencies. */

  const CRC_TABLE = (function () {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  function utf8(str) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(str);
    const out = [];
    for (let i = 0; i < str.length; i++) {
      let c = str.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xC0 | (c >> 6), 0x80 | (c & 63));
      else out.push(0xE0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return new Uint8Array(out);
  }

  function zip(files) {
    const chunks = [], central = [];
    let offset = 0;
    const dv = (n, len) => {
      const b = new Uint8Array(len);
      for (let i = 0; i < len; i++) b[i] = (n >>> (i * 8)) & 0xFF;
      return b;
    };
    const push = (arr, parts) => parts.forEach((p) => arr.push(p));

    files.forEach((f) => {
      const name = utf8(f.name), data = utf8(f.text), crc = crc32(data);
      const local = [];
      push(local, [dv(0x04034b50, 4), dv(20, 2), dv(0x0800, 2), dv(0, 2), dv(0, 2), dv(0, 2),
        dv(crc, 4), dv(data.length, 4), dv(data.length, 4), dv(name.length, 2), dv(0, 2), name, data]);
      const size = local.reduce((a, b) => a + b.length, 0);
      push(chunks, local);
      push(central, [dv(0x02014b50, 4), dv(20, 2), dv(20, 2), dv(0x0800, 2), dv(0, 2), dv(0, 2), dv(0, 2),
        dv(crc, 4), dv(data.length, 4), dv(data.length, 4), dv(name.length, 2), dv(0, 2), dv(0, 2),
        dv(0, 2), dv(0, 2), dv(0, 4), dv(offset, 4), name]);
      offset += size;
    });

    const cSize = central.reduce((a, b) => a + b.length, 0);
    const end = [dv(0x06054b50, 4), dv(0, 2), dv(0, 2), dv(files.length, 2), dv(files.length, 2),
      dv(cSize, 4), dv(offset, 4), dv(0, 2)];
    const all = chunks.concat(central, end);
    const total = all.reduce((a, b) => a + b.length, 0);
    const out = new Uint8Array(total);
    let p = 0;
    all.forEach((b) => { out.set(b, p); p += b.length; });
    return out;
  }

  function downloadZip(name, files) {
    const blob = new Blob([zip(files)], { type: 'application/zip' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  const API = {
    ICU_DEFAULTS, QZ_DEFAULTS, zip, downloadZip, crc32,
    icuWorkout, icuPlanText, icuBulkJSON, icuPace, icuPct, icuDur, icuDist,
    qzXML, qzRows, qzFiles, qzSpeed, qzClock, qzWarnings,
    groupRepeats, thresholdOf, slug
  };
  root.DeviceExport = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
