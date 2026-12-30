/* UI controller. */
(function () {
  'use strict';
  const DX = window.DeviceExport;
  const U = window.U, Z = window.Zones, Lib = window.Library, Meth = window.Methods, Pl = window.Planner, Ex = window.Exporter, E = window.PaceEngine;
  const $ = (id) => document.getElementById(id);
  const esc = U.esc;
  const KEY = 'evergreen-run-planner-v2';

  /* ------------------------------------------------------------------ */
  const DEFAULTS = {
    unit: 'km',
    theme: 'light',
    methodId: 'nsa_evergreen',
    distFilter: '',
    variant: 'balanced',
    sex: 'm',
    lthr: 178,
    raceDistKey: 'hm',
    customDist: 10000,
    raceTime: 5100,
    useRace2: false,
    race2DistKey: '10k',
    customDist2: 5000,
    race2Time: 2460,
    paceSource: 'suggested',
    hrSource: 'suggested',
    manualPace: null,
    manualHr: null,
    weather: 'ideal',
    mode: 'continuous',
    startDate: U.todayISO(),
    durationValue: 12,
    durationUnit: 'weeks',
    raceDate: U.addDays(U.todayISO(), 84),
    raceId: 'hm',
    taperMode: 'suggested',
    taperDays: 12,
    restDay: 5,
    longDay: 0,
    weekdayMin: 62,
    longMin: 122,
    deloadEvery: 0,
    raceDate1: '',
    race2Date: '',
    weeklyTarget: 0,
    weeklyTargetUnit: 'km',
    volumeMode: 'inform',
    progression: 'off',
    checkPace: '',
    checkHr: 0,
    checkMin: 20,
    checkLog: [],
    undoStack: [],
    restHr: 0,
    maxHr: 0,
    useManualK: false,
    manualK: 1.06,
    nsaPaces: 'calibrated',
    excludeHills: false,
    /* Export preferences are sticky: the options panel and the per-session
     * menu are two ways into the same settings, and a belt's top speed is
     * not something anyone wants to retype per workout. */
    icuTarget: 'pace',
    icuPaceStyle: 'percent',
    icuRangeStyle: 'range',
    icuPad: 0,
    icuEasy: false,
    icuCues: true,
    icuNotes: true,
    icuDist: true,
    qzMax: 20,
    qzStep: 0.1,
    qzOverspeed: 'cap',
    qzRest: 'prescribed',
    qzWalk: 5,
    qzIncl: 0,
    qzFan: 0,
    qzLoop: 10,
    qzForce: true,
    qzDevice: true,
    includeStrength: false,
    overrides: {},
    tab: 'plan'
  };
  let S = Object.assign({}, DEFAULTS);
  let zones = null, plan = null;
  let modalCtx = null;

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* private mode */ }
  }
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) S = Object.assign({}, DEFAULTS, JSON.parse(raw));
    } catch (e) { /* ignore */ }
    if (!Meth.BY_ID[S.methodId]) S.methodId = DEFAULTS.methodId;
    if (!S.overrides) S.overrides = {};
  }

  /* state → the shape zones.js and planner.js expect */
  function planState() {
    const st = Object.assign({}, S, { race: { distance: raceDistM(), time: S.raceTime } });
    const d2 = race2DistM();
    st.race2 = (S.useRace2 && d2 > 0 && S.race2Time > 0 && Math.abs(d2 - st.race.distance) > 1)
      ? { distance: d2, time: S.race2Time } : null;
    return st;
  }
  function raceDistM() {
    if (S.raceDistKey === 'custom') return Number(S.customDist) || 0;
    const f = E.INPUT_DIST.find((x) => x.k === S.raceDistKey);
    return f ? f.m : 0;
  }
  function race2DistM() {
    if (S.race2DistKey === 'custom') return Number(S.customDist2) || 0;
    const f = E.INPUT_DIST.find((x) => x.k === S.race2DistKey);
    return f ? f.m : 0;
  }

  /* ================================================================== *
   * Sidebar
   * ================================================================== */
  function buildSidebar() {
    // family filter
    const fam = $('fam-sel');
    fam.innerHTML = '<option value="">All families</option>' +
      Meth.FAMILIES.map((f) => '<option value="' + esc(f) + '">' + esc(f) + ' (' + Meth.METHODS.filter((m) => m.family === f).length + ')</option>').join('');
    fam.onchange = () => { render(); };

    const ds = $('dist-sel');
    ds.innerHTML = '<option value="">Any distance</option>' +
      Meth.DISTANCES.map((d) => '<option value="' + d.k + '">' + esc(d.label) + '</option>').join('');
    ds.onchange = () => { S.distFilter = ds.value; render(); };

    // race distances
    $('race-dist').innerHTML = E.INPUT_DIST.map((d) => '<option value="' + d.k + '">' + esc(d.label) + '</option>').join('');
    $('race2-dist').innerHTML = E.INPUT_DIST.map((d) => '<option value="' + d.k + '">' + esc(d.label) + '</option>').join('');
    $('target-race').innerHTML = Pl.RACES.map((r) => '<option value="' + r.id + '">' + esc(r.label) + '</option>').join('');

    // sources

    $('hr-src').innerHTML = Z.HR_SOURCES.map((s) => '<option value="' + s.id + '">' + esc(s.name) + '</option>').join('');
    $('weather').innerHTML = Z.WEATHER.map((w) => '<option value="' + w.id + '">' + esc(w.label) + '</option>').join('');
    $('progression').innerHTML = Object.keys(Pl.PROGRESSION).map((k) =>
      '<option value="' + k + '">' + esc(Pl.PROGRESSION[k].label) + '</option>').join('');

    const dayOpts = U.DAY_NAMES.map((n, i) => '<option value="' + i + '">' + n + '</option>').join('');
    $('rest-day').innerHTML = dayOpts;
    $('long-day').innerHTML = dayOpts;
  }

  function distChips(m, max) {
    const rated = Meth.DISTANCES.map((d) => ({ d: d, r: Meth.suitability(m, d.k) })).filter((x) => x.r > 0);
    rated.sort((a2, b2) => b2.r - a2.r);
    const show = max ? rated.slice(0, max) : rated;
    return '<span class="dchips">' + show.map((x) =>
      '<span class="dchip r' + x.r + '" title="' + esc(Meth.RATING[x.r]) + '">' + esc(x.d.short) + '</span>').join('') +
      (max && rated.length > max ? '<span class="dchip r1">+' + (rated.length - max) + '</span>' : '') + '</span>';
  }

  function filteredMethods() {
    const fam = $('fam-sel') ? $('fam-sel').value : '';
    return Meth.METHODS.filter((m) => {
      if (fam && m.family !== fam) return false;
      if (S.distFilter && Meth.suitability(m, S.distFilter) < 2) return false;
      return true;
    });
  }

  function renderMethodCards() {
    const list = filteredMethods();
    const note = $('dist-filter-note');
    if (note) {
      const d = Meth.DISTANCES.find((x) => x.k === S.distFilter);
      note.textContent = S.distFilter
        ? list.length + ' of ' + Meth.METHODS.length + ' methods suit ' + d.label + '. ' + d.note
        : Meth.METHODS.length + ' methods. Filter by the distance you actually want to race.';
    }
    if (!list.length) {
      $('method-cards').innerHTML = '<div class="notice warn"><span class="ic">!</span><span>No method matches both filters. Widen one of them.</span></div>';
      return;
    }
    $('method-cards').innerHTML = list.map((m) => (
      '<div class="mcard' + (m.id === S.methodId ? ' on' : '') + '" data-m="' + m.id + '">' +
      '<div class="mt">' + esc(m.name) + '</div>' +
      '<div class="mm">' + distChips(m, 5) + '</div>' +
      '<div class="mm"><span class="pill">' + esc(m.tag) + '</span><span class="pill">' + esc((Meth.TID[m.tid] || {}).label || '') + '</span><span class="pill">' + m.cycleWeeks + '-wk cycle</span></div>' +
      '<div class="ms">' + esc(m.summary.slice(0, 140)) + (m.summary.length > 140 ? '…' : '') + '</div>' +
      '</div>'
    )).join('');
    Array.prototype.forEach.call($('method-cards').querySelectorAll('.mcard'), (el) => {
      el.onclick = () => {
        S.methodId = el.getAttribute('data-m');
        const m = Meth.get(S.methodId);
        S.variant = m.variants ? m.variants[0].id : null;
        S.overrides = {};
        render();
      };
    });
  }

  function syncSidebar() {
    const m = Meth.get(S.methodId);
    $('sum-method').textContent = m.short + (S.distFilter ? ' · ' + (Meth.DISTANCES.find((d) => d.k === S.distFilter) || {}).short : '');
    $('sum-fitness').textContent = zones.paceLabel + ' · ' + zones.hrLabel;
    $('sum-sched').textContent = S.mode === 'race' ? 'race ' + U.fmtDate(S.raceDate, 'short') : plan.totalWeeks + ' weeks';
    $('sum-opts').textContent = [S.excludeHills ? 'no hills' : null, S.includeStrength ? 'strength' : null, S.weather !== 'ideal' ? zones.weather.label.split(' ')[0].toLowerCase() : null].filter(Boolean).join(' · ') || 'default';

    // variant
    if (m.variants) {
      $('variant-box').classList.remove('hidden');
      $('variant-sel').innerHTML = m.variants.map((v) => '<option value="' + v.id + '">' + esc(v.name) + '</option>').join('');
      if (!m.variants.some((v) => v.id === S.variant)) S.variant = m.variants[0].id;
      $('variant-sel').value = S.variant;
      const v = m.variants.find((x) => x.id === S.variant);
      $('variant-note').textContent = v ? v.note : '';
    } else { $('variant-box').classList.add('hidden'); }

    $('nsm-box').classList.toggle('hidden', !zones.nsm.available);
    $('nsm-paces').checked = S.nsaPaces === 'published';
    if (zones.nsm.available) {
      const on = S.nsaPaces === 'published';
      $('nsm-note').textContent = !on ? ''
        : (zones.nsm.paces ? 'Short reps now sit close to your threshold pace. If heart rate passes the cap, slow down. '
          : 'Not applied: these paces come from a race result, so they need one, and a pace source other than manual. ')
          + (zones.nsm.easyHr ? 'Easy runs are capped at 70% of your maximum heart rate.'
            : Number(S.maxHr) > 0 ? 'Your easy heart-rate cap is unchanged.'
              : 'Enter your maximum heart rate to also apply the published easy-run cap (70% of maximum).');
    }

    const haveTwo = !!(zones.paceSets.models || []).some((m) => m.id === 'tworace');
    const haveK = !!(zones.paceSets.models || []).some((m) => m.id === 'manualk');
    $('pace-src').innerHTML = Z.PACE_SOURCES
      .filter((x) => (!x.needsRace2 || haveTwo) && (!x.needsK || haveK))
      .map((x) => '<option value="' + x.id + '">' + esc(x.id === 'manualk' && haveK ? 'Your own exponent (k = ' + Number(S.manualK).toFixed(3) + ')' : x.name) + '</option>').join('');
    if (S.paceSource === 'tworace' && !haveTwo) S.paceSource = 'suggested';
    if (S.paceSource === 'manualk' && !haveK) S.paceSource = 'suggested';

    $('use-race2').checked = !!S.useRace2;
    $('race2-box').classList.toggle('hidden', !S.useRace2);
    $('race2-dist').value = S.race2DistKey;
    $('custom-dist2-box').classList.toggle('hidden', S.race2DistKey !== 'custom');
    $('custom-dist2').value = S.customDist2;
    const t2 = S.race2Time;
    $('race2-h').value = Math.floor(t2 / 3600) || '';
    $('race2-m').value = Math.floor((t2 % 3600) / 60);
    $('race2-s').value = Math.round(t2 % 60);
    if (S.useRace2) {
      $('race2-note').innerHTML = zones.twoRace
        ? 'Your exponent: <strong>k = ' + zones.twoRace.metrics.k.toFixed(3) + '</strong> (generic Riegel assumes 1.060). ' +
          (zones.twoRace.metrics.k > 1.06 ? 'You fade slightly more over distance than the generic model expects.' : 'You hold pace over distance slightly better than the generic model expects.') +
          ' Full detail in the Zones tab.'
        : 'Enter a second race at a different distance to fit your own exponent.';
    }

    $('race-dist').value = S.raceDistKey;
    $('custom-dist-box').classList.toggle('hidden', S.raceDistKey !== 'custom');
    $('custom-dist').value = S.customDist;
    const t = S.raceTime;
    $('race-h').value = Math.floor(t / 3600) || '';
    $('race-m').value = Math.floor((t % 3600) / 60);
    $('race-s').value = Math.round(t % 60);
    $('sex-sel').value = S.sex;
    $('lthr').value = S.lthr;
    /* ---- fatigue exponent ---- */
    $('use-manual-k').checked = !!S.useManualK;
    $('manual-k-box').classList.toggle('hidden', !S.useManualK);
    $('manual-k').value = S.manualK;
    $('manual-k-range').value = S.manualK;
    if (S.useManualK) {
      const k = Number(S.manualK), r = zones.computed && zones.computed.manualK;
      const myRace = { distance: raceDistM(), time: S.raceTime };
      const f = (s) => U.fmtClock(Math.round(s));
      $('manual-k-ref').innerHTML = r
        ? 'From your ' + U.fmtDistance(myRace.distance / 1000, S.unit) + ' this projects a <strong>' + f(r.predict(42195)) +
          '</strong> marathon, <strong>' + f(r.predict(10000)) + '</strong> 10 km and <strong>' + f(r.predict(5000)) + '</strong> 5 km. ' +
          (k > 1.062 ? 'Above the generic 1.060, so longer races are projected slower and shorter ones faster.'
            : k < 1.058 ? 'Below the generic 1.060, so longer races are projected faster and shorter ones slower.'
              : 'At the generic value, so this matches the plain Riegel projection.')
        : 'Enter a race result above and this will show what the exponent projects.';

      /* If the two races already fit an exponent, offering to adopt it is
       * more useful than leaving the runner to copy the number across. */
      const fitted = zones.computed && zones.computed.two && zones.computed.two.metrics && zones.computed.two.metrics.k;
      const btn = $('adopt-fitted-k');
      const showFit = fitted != null && isFinite(fitted) && Math.abs(fitted - k) > 0.0005;
      btn.classList.toggle('hidden', !showFit);
      if (showFit) { btn.textContent = fitted.toFixed(3) + ' \u2014 fitted from your two races'; btn.setAttribute('data-setk', fitted.toFixed(5)); }

      const warn = Z.manualKWarnings(k, myRace, fitted);
      $('manual-k-note').innerHTML = warn.length
        ? warn.map((w) => '<div style="margin-top:4px">' + esc(w) + '</div>').join('')
        : '';
    }

    $('rest-hr').value = S.restHr || '';
    $('max-hr').value = S.maxHr || '';
    const rh = Number(S.restHr) || 0, mh = Number(S.maxHr) || 0;
    $('reserve-note').textContent = (rh && mh && mh > rh)
      ? 'Reserve ' + (mh - rh) + ' bpm. Your LTHR sits at ' + Math.round((S.lthr - rh) / (mh - rh) * 100) + '% of it, which unlocks the Karvonen heart-rate system below.'
      : 'Both are optional, and only needed for the Karvonen (heart-rate reserve) system. Leave them blank and nothing else changes.';
    $('pace-src').value = S.paceSource;
    $('hr-src').value = S.hrSource;
    const ps = Z.PACE_SOURCES.find((x) => x.id === S.paceSource);
    const hs = Z.HR_SOURCES.find((x) => x.id === S.hrSource);
    $('pace-src-note').textContent = ps && ps.note ? ps.note : (ps && ps.kind === 'model' ? 'Every zone comes from this model alone; sub-threshold tiers are set as a fraction of its own threshold speed.' : '');
    $('hr-src-note').textContent = hs && hs.note ? hs.note : (hs && hs.kind === 'system' ? 'Each training zone is mapped onto this system’s published zones; the mapping is shown in the Zones tab.' : '');
    $('manual-pace-box').classList.toggle('hidden', S.paceSource !== 'manual');
    $('manual-hr-box').classList.toggle('hidden', S.hrSource !== 'manual');
    if (S.paceSource === 'manual') renderManualPace();
    if (S.hrSource === 'manual') renderManualHr();

    setSeg('mode-seg', 'mode', S.mode);
    $('cont-box').classList.toggle('hidden', S.mode !== 'continuous');
    $('race-box').classList.toggle('hidden', S.mode !== 'race');
    $('start-date').value = S.startDate;
    $('dur-val').value = S.durationValue;
    $('dur-unit').value = S.durationUnit;
    $('race-date').value = S.raceDate;
    $('target-race').value = S.raceId;
    setSeg('taper-seg', 'taper', S.taperMode);
    $('taper-days-box').classList.toggle('hidden', S.taperMode !== 'custom');
    $('taper-days').value = plan.taperDays || S.taperDays;
    const rr = Pl.RACES.find((x) => x.id === S.raceId);
    $('taper-note').innerHTML = '<span class="ic">i</span><span>' + esc((plan.taperDays || 0) + '-day taper. ' + (rr ? rr.note : '')) + '</span>';

    $('race-date-1').value = S.raceDate1 || '';
    $('race2-date').value = S.race2Date || '';
    $('vol-target').value = S.weeklyTarget || '';
    $('vol-unit').value = S.weeklyTargetUnit;
    $('vol-mode').value = S.volumeMode;
    $('progression').value = S.progression;
    $('prog-note').textContent = (Pl.PROGRESSION[S.progression] || {}).note || '';
    if (plan.volumeFit) {
      const vf = plan.volumeFit;
      $('vol-note').textContent = 'Weekday slots solved to ' + vf.weekdayMin + ' min (you had ' + vf.from + '), giving about ' +
        Math.round(vf.achieved) + ' ' + vf.unit + ' a week.' +
        (vf.clamped ? ' That is as ' + (vf.clamped === 'high' ? 'high' : 'low') + ' as the slot length goes — change the long run or the number of run days to get closer.' : '');
    } else if (S.weeklyTarget > 0) {
      $('vol-note').textContent = 'Plan averages ' + (S.weeklyTargetUnit === 'min' ? plan.summary.avgMin + ' min' : plan.summary.avgKm + ' km') +
        ' against your ' + S.weeklyTarget + ' ' + S.weeklyTargetUnit + '.';
    } else {
      $('vol-note').textContent = 'Leave blank and volume is simply whatever the slot lengths produce. Setting it in minutes is safer than kilometres, because the kilometre figure depends on the pace model being right.';
    }

    $('rest-day').value = S.restDay;
    $('long-day').value = S.longDay;
    const solving = !!plan.volumeFit;
    $('weekday-min').value = solving ? plan.volumeFit.weekdayMin : S.weekdayMin;
    $('weekday-min').disabled = solving;
    $('weekday-min').title = solving ? 'Solved from your weekly volume target. Switch the volume setting back to "just warn me" to set this yourself.' : '';
    const wdLbl = $('weekday-min').closest('label');
    if (wdLbl) wdLbl.querySelector('.lbl').innerHTML = 'Weekday session length (min)' +
      (solving ? ' <span class="pill accent">solved</span>' : '');
    $('long-min').value = S.longMin;
    $('deload').value = String(S.deloadEvery);
    $('opt-hills').checked = !!S.excludeHills;
    $('opt-strength').checked = !!S.includeStrength;
    $('weather').value = S.weather;
    $('weather-note').textContent = zones.weather.note;

    if ($('dist-sel')) $('dist-sel').value = S.distFilter || '';
    setSeg('unit-seg', 'unit', S.unit);
    const vd = zones.raceOk && zones.computed.results.vdot && zones.computed.results.vdot.metrics
      ? zones.computed.results.vdot.metrics.vdot : null;
    $('fit-pill').textContent = vd ? 'VDOT ' + vd.toFixed(1) : 'No race entered';
    $('fit-pill').title = vd ? 'From your ' + ($('race-dist').selectedOptions[0] || {}).text + ' in ' + U.fmtClock(S.raceTime) : 'Enter a recent race to unlock the pace models';
    $('brand-sub').textContent = Meth.METHODS.length + ' methods · ' + Lib.TEMPLATES.length + ' workouts';
  }

  function setSeg(id, attr, val) {
    Array.prototype.forEach.call($(id).querySelectorAll('button'), (b) => {
      b.classList.toggle('on', b.getAttribute('data-' + attr) === String(val));
    });
  }

  function renderManualPace() {
    const rows = zones.keys.map((k) => {
      const z = zones.zones[k];
      const m = (S.manualPace || {})[k] || (z.paceRaw ? { fast: Math.round(z.paceRaw[0]), slow: Math.round(z.paceRaw[1]) } : { fast: '', slow: '' });
      return '<tr><td class="zl" style="border-left-color:' + z.color + '">' + esc(z.short) + '</td>' +
        '<td><input type="text" class="mono" data-mp="' + k + '" data-end="fast" value="' + (m.fast ? U.fmtPace(m.fast, S.unit, false) : '') + '" placeholder="m:ss"></td>' +
        '<td><input type="text" class="mono" data-mp="' + k + '" data-end="slow" value="' + (m.slow ? U.fmtPace(m.slow, S.unit, false) : '') + '" placeholder="m:ss"></td></tr>';
    }).join('');
    $('manual-pace-editor').innerHTML = '<table class="t"><thead><tr><th>Zone</th><th>Fast /' + (S.unit === 'mi' ? 'mi' : 'km') + '</th><th>Slow</th></tr></thead><tbody>' + rows + '</tbody></table>';
    Array.prototype.forEach.call($('manual-pace-editor').querySelectorAll('input'), (inp) => {
      inp.onchange = () => {
        const k = inp.getAttribute('data-mp'), end = inp.getAttribute('data-end');
        const sec = U.parseClock(inp.value);
        S.manualPace = S.manualPace || Z.seedPace(zones);
        S.manualPace[k] = S.manualPace[k] || { fast: 300, slow: 320 };
        if (sec) S.manualPace[k][end] = S.unit === 'mi' ? sec / U.MILE * 1000 : sec;
        render();
      };
    });
  }

  function renderManualHr() {
    const rows = zones.keys.filter((k) => Z.zoneMeta(k).hr).map((k) => {
      const z = zones.zones[k];
      const m = (S.manualHr || {})[k] || (z.hr ? { min: z.hr.min, max: z.hr.max, cap: z.hr.cap || z.hr.max } : { min: '', max: '', cap: '' });
      return '<tr><td class="zl" style="border-left-color:' + z.color + '">' + esc(z.short) + '</td>' +
        ['min', 'max', 'cap'].map((e) => '<td><input type="number" data-mh="' + k + '" data-end="' + e + '" value="' + (m[e] || '') + '"></td>').join('') + '</tr>';
    }).join('');
    $('manual-hr-editor').innerHTML = '<table class="t"><thead><tr><th>Zone</th><th>Min</th><th>Max</th><th>Cap</th></tr></thead><tbody>' + rows + '</tbody></table>';
    Array.prototype.forEach.call($('manual-hr-editor').querySelectorAll('input'), (inp) => {
      inp.onchange = () => {
        const k = inp.getAttribute('data-mh'), end = inp.getAttribute('data-end');
        S.manualHr = S.manualHr || Z.seedHr(zones);
        S.manualHr[k] = S.manualHr[k] || { min: 120, max: 140, cap: 145 };
        S.manualHr[k][end] = Math.round(Number(inp.value) || 0);
        render();
      };
    });
  }

  /* ================================================================== *
   * Plan tab
   * ================================================================== */
  function renderPlan() {
    const sum = plan.summary;
    const unitLbl = S.unit === 'mi' ? 'mi' : 'km';
    const conv = (km) => S.unit === 'mi' ? U.round1(km / 1.609344) : km;
    let h = '';

    h += '<div class="kpis">' +
      kpi(conv(sum.avgKm) + ' ' + unitLbl, 'Average week') +
      kpi(U.fmtDuration(sum.avgMin), 'Average time') +
      kpi(conv(sum.peakKm) + ' ' + unitLbl, 'Biggest week') +
      kpi(plan.totalWeeks + (plan.totalWeeks === 1 ? ' week' : ' weeks'), plan.mode === 'race' ? 'To race day' : 'Plan length') +
      kpi(Math.round(sum.tid.easy) + '/' + Math.round(sum.tid.mod) + '/' + Math.round(sum.tid.hard), 'Easy / mod / hard %') +
      kpi((Meth.TID[sum.shape] || {}).label, 'Resulting shape') +
      (sum.load ? kpi(sum.load.avg, 'Avg weekly load') : '') +
      '</div>';
    if (plan.volumeFit) {
      const vf = plan.volumeFit;
      h += '<div class="notice info"><span class="ic">i</span><span>Weekday slots solved to <strong>' + vf.weekdayMin + ' min</strong> to hit your ' +
        vf.requested + ' ' + esc(vf.unit) + ' a week' + (vf.clamped ? ', which is as far as the slot length goes' : '') + '.</span></div>';
    }
    if (S.progression !== 'off') {
      h += '<div class="notice info"><span class="ic">i</span><span>' + esc((Pl.PROGRESSION[S.progression] || {}).label) + ' — ' +
        esc((Pl.PROGRESSION[S.progression] || {}).note) + ' Sessions stop growing once their dose reaches the top of its effective range.</span></div>';
    }

    if (sum.notices.length) {
      h += '<div class="no-print">' + sum.notices.map((n) => '<div class="notice ' + (n.level === 'warn' ? 'warn' : 'info') + '"><span class="ic">' + (n.level === 'warn' ? '!' : 'i') + '</span><span>' + esc(n.text) + '</span></div>').join('') + '</div>';
    }

    const m = plan.method;
    h += '<div class="card"><div class="hd"><div style="flex:1 1 auto;min-width:0"><h3>' + esc(m.name) + '</h3>' +
      '<div class="small muted">' + esc(m.qualityDays) + ' · ' + m.cycleWeeks + '-week rolling cycle · ' + esc((Meth.TID[m.tid] || {}).label) + '</div></div>' +
      '<button class="btn sm no-print" data-goto="methods">Read the method →</button></div>' +
      '<div class="bd"><div style="margin:0 0 10px">' + distChips(m) + '</div>' +
      '<p style="margin:0">' + esc(m.summary) + '</p>' +
      '<p class="small muted" style="margin:8px 0 0"><strong>Race distances:</strong> ' + esc(m.distNote) + '</p>' +
      (plan.mode === 'race' && plan.race ? '<p class="small muted" style="margin:8px 0 0">Target: <strong>' + esc(plan.race.label) + '</strong> on ' + U.fmtDate(plan.raceISO) + '. Taper begins ' + U.fmtDate(plan.taper.start) + ' (' + plan.taperDays + ' days). ' + esc(Pl.TAPER_EVIDENCE) + '</p>' : '') +
      '</div></div>';

    plan.weeks.forEach((w) => {
      const ws = sum.perWeek[w.index];
      const loadPill = w.load.label ? '<span class="pill ' + (w.load.kind === 'taper' ? 'accent' : 'warn') + '" title="' + esc(w.load.why || '') + '">' + esc(w.load.label) + '</span>' : '';
      h += '<div class="card"><div class="hd weekhd">' +
        '<span class="wlabel">Week ' + (w.index + 1) + '</span>' +
        '<span class="pill">' + esc(w.label) + '</span>' + loadPill +
        '<span class="spacer"></span>' +
        '<span class="wdates">' + U.fmtDate(w.startISO, 'short') + ' – ' + U.fmtDate(U.addDays(w.startISO, 6), 'short') + '</span>' +
        '<span class="pill">' + conv(ws.km) + ' ' + unitLbl + '</span>' +
        '<span class="pill">' + U.fmtDuration(ws.min) + '</span>' +
        '<span class="pill">' + ws.quality + ' min quality</span>' +
        '</div>';
      if (w.note) h += '<div class="weeknote">' + esc(w.note) + '</div>';
      h += '<div class="bd tight"><div class="daylist">';
      w.days.forEach((d) => {
        h += dayRow(d, w, conv, unitLbl);
      });
      h += '</div></div></div>';
    });

    $('tab-plan').innerHTML = h;
    bindPlan();
  }

  function kpi(v, k) { return '<div class="kpi"><div class="v">' + esc(v) + '</div><div class="k">' + esc(k) + '</div></div>'; }

  function dayRow(d, w, conv, unitLbl) {
    const today = U.todayISO();
    const isToday = d.iso === today;
    const past = U.diffDays(d.iso, today) > 0;
    const cls = (d.role === 'rest' ? ' is-rest' : d.role === 'race' ? ' is-race' : '') + (isToday ? ' is-today' : '') + (past ? ' is-past' : '');
    let h = '<div class="day' + cls + '">';
    h += '<div class="dcol"><div class="dw">' + U.DAY_SHORT[d.dow] + (isToday ? ' <span class="pill accent tiny">today</span>' : '') + '</div><div class="dd">' + U.fmtDate(d.iso, 'short') + '</div>' +
      '<div class="tiny muted" style="margin-top:2px">' + esc(d.role) + '</div></div>';
    h += '<div>';
    d.sessions.forEach((s, i) => {
      const flags = [];
      if (s.swapped) flags.push('<span class="pill accent">swapped</span>');
      if (s.edited) flags.push('<span class="pill accent">edited</span>');
      if (s.substitutedFor) flags.push('<span class="pill warn">flat substitute</span>');
      if (s.dose) flags.push('<span class="pill ' + doseCls(s.dose.verdict) + '" title="' + esc(s.dose.advice) + '">' + esc(s.dose.verdict) + ' dose</span>');
      h += '<div class="sessionline" data-week="' + w.index + '" data-iso="' + d.iso + '" data-i="' + i + '">' +
        (s.when ? '<span class="pill">' + esc(s.when) + '</span>' : '') +
        '<span class="stitle">' + esc(s.title) + '</span>' +
        '<span class="smeta">' + esc(s.stimulusLabel) + flags.join('') + '</span></div>';
      if (s.split && s.totalMin) {
        const tot = s.split.easy + s.split.mod + s.split.hard || 1;
        h += '<div class="zbar">' +
          '<i style="width:' + (s.split.easy / tot * 100) + '%;background:#22c55e"></i>' +
          '<i style="width:' + (s.split.mod / tot * 100) + '%;background:#f59e0b"></i>' +
          '<i style="width:' + (s.split.hard / tot * 100) + '%;background:#ef4444"></i></div>';
      }
    });
    if (d.addon) h += '<div class="addon"><strong>Add-on:</strong> ' + esc(d.addon.text) + '</div>';
    if (d.strength) h += '<div class="addon"><strong>' + esc(d.strength.title) + '</strong> — ' + esc(d.strength.items[0]) + ' …</div>';
    h += '</div>';
    const tm = d.sessions.reduce((a, s) => a + (s.totalMin || 0), 0);
    const tk = d.sessions.reduce((a, s) => a + (s.estKm || 0), 0);
    h += '<div class="numcol">' + (tm ? '<div class="big">' + tm + ' min</div><div>' + conv(U.round1(tk)) + ' ' + unitLbl + '</div>' : '<div class="muted">—</div>') + '</div>';
    h += '</div>';
    return h;
  }

  function doseCls(v) {
    return v === 'optimal' ? 'good' : v === 'ok' ? 'good' : v === 'light' ? 'warn' : v === 'low' ? 'warn' : 'bad';
  }

  function bindPlan() {
    Array.prototype.forEach.call(document.querySelectorAll('.sessionline'), (el) => {
      el.onclick = () => openSession(+el.getAttribute('data-week'), el.getAttribute('data-iso'), +el.getAttribute('data-i'));
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-goto]'), (el) => {
      el.onclick = () => { S.tab = el.getAttribute('data-goto'); render(); };
    });
  }

  /* ================================================================== *
   * Session modal
   * ================================================================== */
  function openSession(wi, iso, si) {
    const w = plan.weeks[wi];
    const d = w.days.find((x) => x.iso === iso);
    if (!d) return;
    const s = d.sessions[si];
    if (!s) return;
    modalCtx = { wi, iso, si, key: s.key, templateId: s.id, slotMin: s.slotMin || S.weekdayMin, when: s.when };
    $('ovl-expmenu').hidden = true;
    $('ovl-title').textContent = (s.when ? s.when + ' — ' : '') + s.title;
    $('ovl-sub').textContent = U.fmtDate(iso) + ' · ' + s.stimulusLabel + (s.family ? ' · ' + s.family : '') + (s.src ? ' · ' + s.src : '');
    $('ovl-body').innerHTML = sessionBody(s, d, w);
    $('ovl-revert').style.display = (s.swapped || s.edited) ? '' : 'none';
    $('ovl').hidden = false;
    bindModal(s);
  }

  function sessionBody(s, d, w) {
    let h = '';
    if (s.why) h += '<p>' + esc(s.why) + '</p>';
    if (s.substitutedFor) {
      h += '<div class="notice info"><span class="ic">i</span><span>The scheduled stimulus (' + esc((Lib.STIMULI[s.substitutedFor] || {}).label || s.substitutedFor) + ') only exists as hill work, and you have hills excluded, so the nearest flat stimulus has been substituted.</span></div>';
    }
    if (s.overrun) h += '<div class="notice warn"><span class="ic">!</span><span>This session runs about ' + Math.round(s.overrun) + ' min past the slot you allowed. Lengthen the slot or cut the reps.</span></div>';
    if (s.autoReps) h += '<div class="notice info"><span class="ic">i</span><span>Rep count adjusted from ' + s.autoReps.from + ' to ' + s.autoReps.to + ' to fit your slot length and your actual paces. Published rep counts come from elite sessions and do not transfer unchanged.</span></div>';

    // structure
    if (s.segments && s.segments.length) {
      h += '<h4 style="margin:14px 0 6px">Session structure</h4><div class="tbl-wrap"><table class="t segtbl"><thead><tr>' +
        '<th class="ph">Phase</th><th>What</th><th class="num">Time</th><th>Pace</th><th>Heart rate</th></tr></thead><tbody>';
      const recSeen = {};
      s.segments.forEach((g) => {
        if (g.phase === 'LBL') { h += '<tr class="lbl"><td colspan="5">' + esc(g.text) + '</td></tr>'; return; }
        h += '<tr><td><span class="phase ' + g.phase + '">' + g.phase + '</span></td>' +
          '<td style="border-left:3px solid ' + g.color + ';padding-left:8px">' + esc(g.text) +
          (g.note ? '<div class="recnote">' + esc(g.note) + '</div>' : '') +
          (g.rec ? '<div class="recnote"><strong>' + g.rec.icon + ' ' + esc(g.rec.label) + '</strong>' +
            (recSeen[g.rec.code] ? '' : (recSeen[g.rec.code] = 1, ' — ' + esc(g.rec.allow))) + '</div>' : '') +
          '</td>' +
          '<td class="num">' + Lib.fmtMin(g.min) + '</td>' +
          '<td class="mono small">' + esc(g.pace) + '</td>' +
          '<td class="small">' + esc(g.hr) + '</td></tr>';
      });
      h += '</tbody></table></div>';
      h += '<div class="small muted" style="margin-top:6px">Total ' + s.totalMin + ' min · about ' +
        (S.unit === 'mi' ? U.round1(s.estKm / 1.609344) + ' mi' : s.estKm + ' km') +
        (s.quality ? ' · ' + s.quality + ' min of quality' : '') + '.</div>';
    }

    // recovery modality explanations
    if (s.recoveryModes && s.recoveryModes.length) {
      h += '<h4 style="margin:16px 0 6px">Recovery between reps — and why</h4>';
      h += '<div class="altlist">' + s.recoveryModes.map((m) => '<div class="alt"><div><div class="at">' + m.icon + ' ' + esc(m.label) + '</div><div class="aw">' + esc(m.allow) + '</div><div class="am2">' + esc(m.why) + '</div></div></div>').join('') + '</div>';
    }

    // dose
    if (s.dose) {
      const dz = s.dose;
      const max = Math.max(dz.band[2] * 1.3, dz.value * 1.1);
      const bl = dz.band[0] / max * 100, bw = (dz.band[2] - dz.band[0]) / max * 100, op = dz.band[1] / max * 100, mk = Math.min(99, dz.value / max * 100);
      h += '<h4 style="margin:16px 0 6px">Is the dose enough?</h4><div class="dose">' +
        '<div><span class="pill ' + doseCls(dz.verdict) + '">' + esc(dz.verdict) + '</span> <strong>' + dz.value + ' ' + esc(dz.unit) + '</strong> ' +
        '<span class="muted small">· effective range ' + dz.band[0] + '–' + dz.band[2] + ', optimum ' + dz.band[1] + '</span></div>' +
        '<div class="meter"><div class="band" style="left:' + bl + '%;width:' + bw + '%"></div><div class="opt" style="left:' + op + '%"></div><div class="mark" style="left:' + mk + '%"></div>' +
        '<div class="scale"><span>0</span><span>' + Math.round(max) + '</span></div></div>' +
        '<div class="small">' + esc(dz.advice) + '</div>' +
        '<div class="small muted" style="margin-top:6px">' + esc(dz.why) + '</div>' +
        (dz.scaled ? '<div class="tiny muted" style="margin-top:4px">Range scaled to your ' + s.slotMin + '-minute slot.</div>' : '') +
        '</div>';
    }

    // rep editor
    const bounds = s.bounds || {};
    const keys = Object.keys(bounds).filter((k) => bounds[k] && bounds[k].min != null && bounds[k].max != null && bounds[k].max > bounds[k].min);
    if (keys.length) {
      h += '<h4 style="margin:16px 0 6px">Adjust the session</h4><div class="card" style="margin:0"><div class="bd">';
      keys.forEach((k) => {
        const b = bounds[k];
        const v = s.params[k];
        h += '<label class="fld"><span class="lbl">' + esc(b.label) + ' — <span class="mono" id="val-' + k + '">' + v + '</span> ' + esc(b.unit || '') +
          ' <span class="muted">(' + b.min + '–' + b.max + ')</span></span>' +
          '<input type="range" data-param="' + k + '" min="' + b.min + '" max="' + b.max + '" step="' + (b.step || 1) + '" value="' + v + '"></label>';
      });
      h += '<div class="small muted">Changing these updates the dose check immediately. Alternatives below always carry the same stimulus, so swapping never changes what the session trains.</div>';
      h += '</div></div>';
    }

    // alternatives
    const alts = Lib.alternatives(s.id, { zones: zones.zones, unit: S.unit, slotMin: modalCtx.slotMin }, { excludeHills: S.excludeHills });
    if (alts.length) {
      h += '<h4 style="margin:16px 0 6px">Alternatives — same stimulus (' + esc(s.stimulusLabel) + ')</h4>';
      h += '<div class="altlist">' + alts.map((a) => {
        const b = a.built;
        return '<div class="alt"><div style="flex:1 1 auto;min-width:0">' +
          '<div class="at">' + esc(a.template.title) + '</div>' +
          '<div class="aw">' + esc(a.template.why) + '</div>' +
          '<div class="am2"><span class="pill">' + b.totalMin + ' min</span>' +
          (b.quality ? '<span class="pill">' + b.quality + ' min quality</span>' : '') +
          (b.dose ? '<span class="pill ' + doseCls(b.dose.verdict) + '">' + esc(b.dose.verdict) + '</span>' : '') +
          '<span class="pill">' + esc(a.template.terrain || 'any') + '</span>' +
          '<span class="muted">' + esc(a.template.src) + '</span></div></div>' +
          '<button class="btn sm" data-swap="' + a.template.id + '">Use this</button></div>';
      }).join('') + '</div>';
    }

    if (d.strength) {
      h += '<h4 style="margin:16px 0 6px">' + esc(d.strength.title) + '</h4><ul class="small" style="margin:0 0 6px;padding-left:20px">' +
        d.strength.items.map((i) => '<li>' + esc(i) + '</li>').join('') + '</ul><div class="small muted">' + esc(d.strength.why) + '</div>';
    }
    return h;
  }

  function bindModal(s) {
    Array.prototype.forEach.call($('ovl-body').querySelectorAll('[data-param]'), (inp) => {
      inp.oninput = () => { const k = inp.getAttribute('data-param'); const el = $('val-' + k); if (el) el.textContent = inp.value; };
      inp.onchange = () => {
        const k = inp.getAttribute('data-param');
        const cur = S.overrides[modalCtx.key] || {};
        const params = Object.assign({}, cur.params || s.params, {});
        params[k] = Number(inp.value);
        S.overrides[modalCtx.key] = { templateId: cur.templateId || (s.swapped ? s.id : null), params };
        rerenderModal();
      };
    });
    Array.prototype.forEach.call($('ovl-body').querySelectorAll('[data-swap]'), (btn) => {
      btn.onclick = () => {
        S.overrides[modalCtx.key] = { templateId: btn.getAttribute('data-swap'), params: null };
        rerenderModal();
      };
    });
  }

  function rerenderModal() {
    save();
    recompute();
    renderActiveTab();
    $('ovl-expmenu').hidden = true;        // it described the session just replaced
    const w = plan.weeks[modalCtx.wi];
    const d = w.days.find((x) => x.iso === modalCtx.iso);
    const s = d && d.sessions[modalCtx.si];
    if (!s) { $('ovl').hidden = true; return; }
    modalCtx.templateId = s.id;
    $('ovl-title').textContent = (s.when ? s.when + ' — ' : '') + s.title;
    $('ovl-sub').textContent = U.fmtDate(modalCtx.iso) + ' · ' + s.stimulusLabel + (s.src ? ' · ' + s.src : '');
    $('ovl-body').innerHTML = sessionBody(s, d, w);
    $('ovl-revert').style.display = (s.swapped || s.edited) ? '' : 'none';
    bindModal(s);
  }

  /* ================================================================== *
   * Zones tab
   * ================================================================== */
  function renderZones() {
    const un = S.unit;
    let h = '';

    if (!zones.raceOk && S.paceSource !== 'manual') {
      h += '<div class="notice warn"><span class="ic">!</span><span>Enter a recent race result in the sidebar to populate the pace models, or set the pace source to manual.</span></div>';
    }

    // active zones
    h += '<div class="card"><div class="hd"><div style="flex:1"><h3>Your training zones</h3>' +
      '<div class="small muted">Paces from <strong>' + esc(zones.paceLabel) + '</strong> · heart rate from <strong>' + esc(zones.hrLabel) + '</strong> · ' + esc(zones.weather.label) + '</div></div></div>' +
      '<div class="bd tight"><div class="tbl-wrap"><table class="t"><thead><tr>' +
      '<th>Zone</th><th>Pace /' + (un === 'mi' ? 'mi' : 'km') + '</th><th>Heart rate</th><th>Blood lactate</th><th>What it trains</th></tr></thead><tbody>';
    zones.keys.forEach((k) => {
      const z = zones.zones[k];
      const hrCell = z.hr
        ? U.fmtHrRange(z.hr, true) + (z.hr.srcZone ? '<div class="tiny muted">' + esc(z.hr.srcZone) + (z.hr.srcPct ? ' · ' + esc(z.hr.srcPct) : '') + '</div>' : '') +
          (z.hr.wide ? '<div class="tiny" style="color:var(--warn)">This system does not resolve the zone finely — the suggested band is narrower.</div>' : '')
        : '<span class="muted">not heart-rate driven</span>';
      h += '<tr><td class="zl" style="border-left-color:' + z.color + '"><strong>' + esc(z.label) + '</strong>' +
        (z.nativeIn.length ? '<div class="tiny muted">native in: ' + esc(z.nativeIn.join(', ')) + '</div>' : '<div class="tiny muted">derived</div>') + '</td>' +
        '<td class="num">' + esc(U.fmtPaceRange(z.pace, un, false)) + '</td>' +
        '<td class="small">' + hrCell + '</td>' +
        '<td class="small muted">' + esc(z.lactate || '') + '</td>' +
        '<td class="small">' + esc(z.role) + (z.suggestNote && zones.paceSource === 'suggested' ? '<div class="tiny muted" style="margin-top:3px">' + esc(z.suggestNote) + '</div>' : '') + '</td></tr>';
    });
    h += '</tbody></table></div></div></div>';

    // zone reconciliation

    /* ---- what marathon the training actually supports ---- */
    (function () {
      const raceM = planState().race.distance;
      const vol = plan && plan.summary ? plan.summary.avgKm : 0;
      const vv = E.VV.predict(raceM, S.raceTime, vol);
      if (!vv) return;
      h += '<div class="card"><div class="hd"><div style="flex:1"><h3>What marathon does your training actually support?</h3>' +
        '<div class="small muted">Every other model on this page converts one distance into another and knows nothing about you. This one was fitted on 2,303 recreational runners and takes your weekly volume as an input, because that is what decides whether a half-marathon time survives the last 10 km of a marathon.</div></div></div><div class="bd">' +
        '<div class="kpis" style="margin-bottom:12px">' +
        kpi(U.fmtClock(Math.round(vv.sec)), 'Vickers\u2013Vertosick, at ' + Math.round(vol) + ' km/week') +
        kpi(U.fmtClock(Math.round(vv.riegelSec)), 'Riegel at k\u202f=\u202f1.07') +
        kpi('+' + Math.round(vv.deltaSec / 60) + ' min', 'How much slower') +
        kpi(U.fmtPace(vv.sec / 42.195, un, false), 'Marathon pace it implies') +
        '</div>' +
        '<p class="small muted" style="margin:0 0 10px">Riegel is well calibrated up to the half marathon but gives marathon times at least ten minutes too fast for about half of recreational runners. This model was built to fix precisely that, and on its authors\u2019 validation set it roughly halved the error. It is not a better version of the other models \u2014 it answers one question, about one distance.</p>';

      const curve = E.VV.curve(raceM, S.raceTime, [40, 55, 70, 85, 100, 115]);
      if (curve.length > 1) {
        h += '<div class="tblwrap"><table class="tbl"><thead><tr><th>If you averaged</th><th class="num">Predicted marathon</th><th class="num">Against now</th></tr></thead><tbody>';
        curve.forEach((c) => {
          const d = c.sec - vv.sec;
          h += '<tr' + (Math.abs(c.km - vol) < 8 ? ' class="hi"' : '') + '><td>' + c.km + ' km/week</td>' +
            '<td class="num mono">' + U.fmtClock(Math.round(c.sec)) + '</td>' +
            '<td class="num small ' + (d < 0 ? 'good' : 'muted') + '">' + (Math.abs(d) < 30 ? '\u2014' : (d < 0 ? '' : '+') + Math.round(d / 60) + ' min') + '</td></tr>';
        });
        h += '</tbody></table></div>' +
          '<p class="small muted" style="margin:10px 0 0">Read this as a description of what volumes went with what times in that cohort, not as a promise. Running more did not make those runners faster; faster runners ran more.' +
          (vv.outsideFit ? ' Your volume also sits ' + vv.outsideFit + ' the range the model was fitted on, so treat this as an extrapolation.' : '') + '</p>';
      }
      h += '</div></div>';
    })();

    h += '<div class="card"><div class="hd"><div style="flex:1"><h3>Check your zones against a real run</h3>' +
      '<div class="small muted">Paces come from a race, heart-rate bands come from your LTHR, and nothing else in this app checks that the two agree. One steady effort is enough to find out.</div></div></div><div class="bd">' +
      '<div class="row" style="max-width:560px;margin-bottom:10px">' +
      '<label class="fld" style="margin:0"><span class="lbl">Average pace (m:ss per ' + (un === 'mi' ? 'mile' : 'km') + ')</span>' +
      '<input type="text" class="mono" id="chk-pace" placeholder="4:30" value="' + esc(S.checkPace || '') + '"></label>' +
      '<label class="fld" style="margin:0"><span class="lbl">Average heart rate</span>' +
      '<input type="number" id="chk-hr" placeholder="168" value="' + (S.checkHr || '') + '"></label>' +
      '<label class="fld" style="margin:0"><span class="lbl">Minutes of steady running</span>' +
      '<input type="number" id="chk-min" value="' + (S.checkMin || 20) + '"></label>' +
      '</div>';
    const obsPace = U.parseClock(S.checkPace || '');
    const obsPaceSec = obsPace ? (un === 'mi' ? obsPace / U.MILE * 1000 : obsPace) : null;
    const rec = (obsPaceSec && S.checkHr) ? Z.reconcile(zones, obsPaceSec, Number(S.checkHr), Number(S.checkMin) || null) : null;
    const log = Array.isArray(S.checkLog) ? S.checkLog : [];

    if (!rec) {
      h += '<p class="small muted" style="margin:0">Take the average pace and average heart rate from one continuous block of steady-to-threshold running \u2014 ten minutes or more, no surges. Enter them above.</p>';
    } else if (rec.error || rec.outOfRange) {
      h += '<div class="notice info"><span class="ic">i</span><span>' + esc(rec.error || rec.message) + '</span></div>';
    } else {
      h += '<div class="notice ' + (rec.verdict === 'agree' ? 'info' : 'warn') + '"><span class="ic">' + (rec.verdict === 'agree' ? '\u2713' : '!') + '</span>' +
        '<span><strong>' + esc(rec.headline) + '</strong><br>' + esc(rec.detail) + '</span></div>' +
        '<div class="kpis" style="margin:10px 0">' +
        kpi(U.fmtPace(rec.raceLt, un, false), 'Threshold from your race') +
        kpi(U.fmtPace(rec.impliedLt, un, false), 'Threshold implied by this run') +
        kpi((rec.deltaSec > 0 ? '+' : '') + Math.round(rec.deltaSec) + ' s/' + (un === 'mi' ? 'mi' : 'km'), 'Difference') +
        kpi(Math.round(rec.hrPct * 100) + '%', 'of your LTHR') +
        '</div>';

      h += '<div class="row" style="gap:8px;margin:0 0 12px"><button class="btn" id="chk-save">Add this reading to the record</button>' +
        (log.length ? '<button class="btn" id="chk-clear">Clear the record (' + log.length + ')</button>' : '') + '</div>';

      const sug = Z.suggest(zones, rec, planState(), log, Z.resolve);
      if (sug) {
        h += '<div class="panelnote small" style="margin-bottom:10px"><strong>What to do about it.</strong> ' + esc(sug.advice) + '</div>';
        if (sug.actions.length) {
          h += '<div class="altlist">';
          sug.actions.forEach((act) => {
            const rc = sug.recommend === act.id;
            h += '<div class="alt" style="align-items:flex-start">' +
              '<div style="flex:1"><div class="at">' + esc(act.label) +
              (rc ? ' <span class="pill accent">suggested</span>' : '') +
              (act.implausible ? ' <span class="pill">check this</span>' : '') + '</div>' +
              '<div class="aw">' + esc(act.detail) + '</div>' +
              '<div class="aw" style="margin-top:3px;opacity:.85"><em>' + esc(act.why) + '</em></div></div>' +
              (act.apply ? '<button class="btn" data-apply="' + act.id + '">Apply</button>' : '') +
              '</div>';
          });
          h += '</div>';
        }
      }

      h += '<div class="small muted" style="margin-top:12px"><strong>Before you act on it:</strong><ul style="margin:4px 0 0;padding-left:18px">' +
        rec.caveats.map((c) => '<li>' + esc(c) + '</li>').join('') + '</ul></div>';
    }

    /* The record of past checks, and the way back from any change made from
     * here. Both exist because one reading is not evidence and because a
     * button that silently rewrites your zones needs an undo. */
    if (log.length) {
      h += '<div style="margin-top:14px"><div class="lbl">Readings on record</div>' +
        '<div class="tblwrap"><table class="tbl"><thead><tr><th>Date</th><th class="num">Pace</th><th class="num">HR</th><th class="num">Min</th><th class="num">Implied threshold</th><th></th></tr></thead><tbody>';
      log.forEach((r, i) => {
        h += '<tr><td class="small">' + esc(r.date || '\u2014') + '</td>' +
          '<td class="num mono">' + U.fmtPace(r.paceSec, un, false) + '</td>' +
          '<td class="num">' + r.hr + '</td><td class="num">' + (r.min || '\u2014') + '</td>' +
          '<td class="num mono">' + U.fmtPace(r.impliedLt, un, false) + '</td>' +
          '<td class="num"><button class="btn tiny" data-dropchk="' + i + '">Remove</button></td></tr>';
      });
      h += '</tbody></table></div></div>';
    }

    const undo = Array.isArray(S.undoStack) ? S.undoStack : [];
    if (undo.length) {
      const last = undo[undo.length - 1];
      h += '<div class="notice info" style="margin-top:12px"><span class="ic">\u21b6</span><span>' +
        esc(last.label) + ' <button class="btn tiny" id="chk-undo" style="margin-left:8px">Undo</button></span></div>';
    }
    h += '</div></div>';

    // two-race fit
    if (zones.twoRace) {
      const tm = zones.twoRace.metrics;
      h += '<div class="card"><div class="hd"><div style="flex:1"><h3>Your two-race fit</h3>' +
        '<div class="small muted">Fitted from both races rather than extrapolated from one. This is the only model here that is specific to you rather than to a population.</div></div></div><div class="bd">' +
        '<div class="kpis" style="margin-bottom:12px">' +
        kpi(tm.k.toFixed(3), 'Your exponent k') +
        kpi('1.060', 'Generic Riegel') +
        kpi(tm.csUsable ? U.fmtPace(tm.cv, un, true) : '—', 'Critical speed') +
        kpi(tm.csUsable ? Math.round(tm.dprime) + ' m' : '—', 'D′') +
        '</div>' +
        '<p class="small" style="margin:0 0 8px">The exponent describes how your race pace decays with distance. ' +
        (tm.k > 1.06
          ? 'Yours is <strong>' + tm.k.toFixed(3) + '</strong>, above the generic 1.060, so you lose a little more than average as the distance grows — a generic calculator will flatter your long-distance predictions.'
          : 'Yours is <strong>' + tm.k.toFixed(3) + '</strong>, below the generic 1.060, so you hold pace better than average as the distance grows — a generic calculator will understate your long-distance potential.') +
        '</p>';
      if (!tm.csUsable) {
        h += '<p class="small muted" style="margin:0 0 8px">Critical speed and D′ are not shown because they need efforts of roughly 2–20 minutes and at least one of your races is longer. Nothing is lost: no training zone uses them, and your exponent is unaffected.</p>';
      }
      zones.twoRace.warnings.forEach((w) => {
        h += '<div class="notice warn"><span class="ic">!</span><span>' + esc(w) + '</span></div>';
      });
      h += '<p class="small muted" style="margin:8px 0 0">Select <strong>Two-race model</strong> as your pace source in the sidebar to train from this fit, or leave it as one column among the others below.</p>' +
        '</div></div>';
    }

    // model comparison
    if (zones.raceOk) {
      h += '<div class="card"><div class="hd"><div style="flex:1"><h3>Every pace model side by side</h3>' +
        '<div class="small muted">Switch the pace source in the sidebar to use any column. Sub-threshold tiers are each model’s own threshold speed times a fixed fraction, so no model is ever asked to produce a number it does not define.</div></div></div>' +
        '<div class="bd tight"><div class="tbl-wrap"><table class="t"><thead><tr><th>Zone</th>' +
        zones.paceSets.models.map((m) => '<th class="num">' + esc(m.short) + '</th>').join('') +
        '<th class="num">Average</th><th class="num">Suggested</th></tr></thead><tbody>';
      zones.keys.forEach((k) => {
        const z = zones.zones[k];
        h += '<tr><td class="zl" style="border-left-color:' + z.color + '">' + esc(z.label) + '</td>' +
          zones.paceSets.models.map((m) => {
            const v = m.zones[k];
            const nat = m.native && m.native[k];
            return '<td class="num"' + (nat ? ' title="published by this model"' : ' title="derived from this model’s own anchors"') + '>' +
              (v ? esc(U.fmtPaceRange(v, un, false)) + (nat ? '' : '<span class="muted">*</span>') : '<span class="muted">–</span>') + '</td>';
          }).join('') +
          '<td class="num">' + (zones.paceSets.average[k] ? esc(U.fmtPaceRange(zones.paceSets.average[k], un, false)) : '–') + '</td>' +
          '<td class="num"><strong>' + (zones.paceSets.suggested[k] ? esc(U.fmtPaceRange(zones.paceSets.suggested[k], un, false)) : '–') + '</strong></td></tr>';
      });
      h += '</tbody></table></div></div>' +
        '<div class="bd small muted" style="padding-top:8px">* derived rather than published by that calculator. Spread between models is normal: it reflects genuine disagreement about how performance scales with distance, not an error.</div></div>';

      // model metrics
      h += '<div class="card"><div class="hd"><h3>Model fitness metrics</h3></div><div class="bd tight"><div class="tbl-wrap"><table class="t"><thead><tr>' +
        '<th>Model</th><th class="num">Threshold</th><th class="num">CV</th><th class="num">vVO₂max</th><th class="num">Critical speed</th><th class="num">D′</th><th>How this app computes it</th></tr></thead><tbody>';
      zones.paceSets.models.forEach((m) => {
        const mm = m.metrics;
        h += '<tr><td><strong>' + esc(m.name) + '</strong></td>' +
          '<td class="num">' + esc(U.fmtPace(mm.lt, un, false)) + '</td>' +
          '<td class="num">' + esc(U.fmtPace(mm.cv, un, false)) + '</td>' +
          '<td class="num">' + esc(U.fmtPace(mm.vvo2, un, false)) + '</td>' +
          '<td class="num">' + (mm.csUsable === false ? '<span class="muted">n/a</span>' : esc(U.fmtSpeed(mm.cs))) + '</td>' +
          '<td class="num">' + (mm.csUsable === false ? '<span class="muted">n/a</span>' : (mm.dprime != null && isFinite(mm.dprime) ? Math.round(mm.dprime) + ' m' : '–')) + '</td>' +
          '<td class="small muted">' + esc(m.how || '') + '</td></tr>';
      });
      h += '</tbody></table></div></div></div>';

      // race equivalents
      const dists = zones.computed.dists;
      // the two-race fit is not one of the engine's METHODS, so it has no entry
      // in computed.results — it gets its own column from computed.two instead
      const predModels = zones.paceSets.models.filter((m) => {
        const r = zones.computed.results[m.id];
        return r && r.races;
      });
      const twoRaces = zones.twoRace && zones.twoRace.races ? zones.twoRace.races : null;
      h += '<div class="card"><div class="hd"><h3>Equivalent race performances</h3></div><div class="bd tight"><div class="tbl-wrap"><table class="t"><thead><tr><th>Distance</th>' +
        predModels.map((m) => '<th class="num">' + esc(m.short) + '</th>').join('') +
        (twoRaces ? '<th class="num">2-race</th>' : '') +
        '<th class="num">Average</th></tr></thead><tbody>';
      dists.forEach((dd) => {
        const row = zones.computed.overall.races.find((r) => r.k === dd.k);
        if (!row) return;
        const tr = twoRaces ? twoRaces.find((r) => r.k === dd.k) : null;
        h += '<tr><td>' + esc(dd.label) + '</td>' +
          predModels.map((m) => '<td class="num">' + esc(U.fmtClock(row.values[m.id])) + '</td>').join('') +
          (twoRaces ? '<td class="num"><strong>' + esc(tr ? U.fmtClock(tr.t) : '–') + '</strong></td>' : '') +
          '<td class="num">' + esc(U.fmtClock(row.stat ? row.stat.avg : null)) + '</td></tr>';
      });
      h += '</tbody></table></div>' +
        (twoRaces ? '<div class="bd small muted" style="padding-top:8px">The 2-race column uses your own exponent, so it is the only one of these fitted to you rather than to a population.</div>' : '') +
        '</div></div>';
    }

    // HR systems
    h += '<div class="card"><div class="hd"><div style="flex:1"><h3>Published heart-rate systems</h3>' +
      '<div class="small muted">All six systems computed from your LTHR of ' + zones.lthr + ' bpm. The mapping column shows which of each system’s zones this app uses for each training zone when you select it as the source.</div></div></div>' +
      '<div class="bd tight"><div class="tbl-wrap"><table class="t"><thead><tr><th>System</th><th>Zone</th><th class="num">% LTHR</th><th class="num">bpm</th><th>Used for</th></tr></thead><tbody>';
    zones.hrSets.systems.forEach((sy) => {
      const rev = {};
      Object.keys(Z.HR_MAP[sy.id] || {}).forEach((k) => {
        const idx = Z.HR_MAP[sy.id][k];
        (Array.isArray(idx) ? idx : [idx]).forEach((i) => { (rev[i] = rev[i] || []).push(Z.zoneMeta(k).short); });
      });
      h += '<tr class="grp"><td colspan="5">' + esc(sy.name) + ' — ' + esc(sy.src) + '</td></tr>';
      sy.zones.forEach((z, i) => {
        h += '<tr><td class="muted small">' + (i === 0 ? esc(sy.name) : '') + '</td><td>' + esc(z.name) + '</td>' +
          '<td class="num">' + esc(z.pctLabel) + '</td><td class="num">' + esc(z.bpmLabel) + '</td>' +
          '<td class="small muted">' + esc((rev[i] || []).join(', ')) + '</td></tr>';
      });
    });
    h += '</tbody></table></div></div></div>';

    // suggested bands table
    h += '<div class="card"><div class="hd"><h3>Suggested %LTHR bands</h3></div><div class="bd tight"><div class="tbl-wrap"><table class="t"><thead><tr>' +
      '<th>Zone</th><th class="num">% LTHR</th><th class="num">bpm</th><th class="num">Drift cap</th><th>Note</th></tr></thead><tbody>';
    Z.ZONE_META.forEach((zm) => {
      if (!zm.hr) {
        h += '<tr><td>' + esc(zm.label) + '</td><td colspan="3" class="muted small">not heart-rate driven</td><td class="small muted">' + esc(zm.role) + '</td></tr>';
        return;
      }
      const sg = zones.hrSets.suggested[zm.key];
      h += '<tr><td class="zl" style="border-left-color:' + zm.color + '">' + esc(zm.label) + '</td>' +
        '<td class="num">' + Math.round(zm.hr[0] * 100) + '–' + Math.round(zm.hr[1] * 100) + '%</td>' +
        '<td class="num">' + sg.min + '–' + sg.max + '</td><td class="num">' + sg.cap + '</td>' +
        '<td class="small muted">' + esc(zm.lactate) + '</td></tr>';
    });
    h += '</tbody></table></div></div><div class="bd small muted" style="padding-top:8px">The drift cap is the number not to exceed late in a session, when heart rate rises at constant pace. Crossing it means the session has changed intensity even though the watch pace has not.</div></div>';


    (function () {
      const rh = Number(S.restHr) || 0, mh = Number(S.maxHr) || 0;
      if (!rh || !mh || mh <= rh) return;
      const pct = (S.lthr - rh) / (mh - rh);
      /* Karvonen's Z4 ceiling sits at 90% of reserve. If the LTHR is far from
       * there, the two anchors cannot both be right, and the Karvonen bands
       * will disagree with every other system on this page. */
      if (Math.abs(pct - 0.90) <= 0.04) return;
      const at90 = Math.round(rh + 0.90 * (mh - rh));
      h += '<div class="notice warn"><span class="ic">!</span><span><strong>Your three heart-rate numbers do not quite agree.</strong> ' +
        'An LTHR of ' + S.lthr + ' sits at ' + Math.round(pct * 100) + '% of your reserve, where Karvonen puts its threshold boundary at 90% \u2014 ' + at90 + ' bpm for you. ' +
        (pct > 0.94
          ? 'Either the maximum is set too low, or the LTHR too high. A maximum taken from an age formula rather than measured in a hard race is the usual culprit.'
          : 'Either the maximum is set too high, or the LTHR too low. An LTHR guessed rather than taken from a 30-minute time trial is the usual culprit.') +
        ' Until they line up, Karvonen will disagree with every %LTHR system here, and the disagreement is in the inputs rather than the methods.</span></div>';
    })();

    $('tab-zones').innerHTML = h;
    const bindChk = (id, fn) => { const el = $(id); if (el) el.onchange = () => { fn(el.value); render(); }; };

    /* ---- acting on a zone check ---- */

    const logRow = () => {
      const p = U.parseClock(S.checkPace || '');
      const sec = p ? (S.unit === 'mi' ? p / U.MILE * 1000 : p) : null;
      if (!sec || !S.checkHr) return null;
      const r = Z.reconcile(zones, sec, Number(S.checkHr), Number(S.checkMin) || null);
      if (!r || r.error || r.outOfRange) return null;
      return { date: U.todayISO(), paceSec: sec, hr: Number(S.checkHr), min: Number(S.checkMin) || null, impliedLt: r.impliedLt };
    };

    if ($('chk-save')) $('chk-save').onclick = () => {
      const row = logRow();
      if (!row) return;
      S.checkLog = (Array.isArray(S.checkLog) ? S.checkLog : []).concat([row]).slice(-12);
      save(); render();
    };
    if ($('chk-clear')) $('chk-clear').onclick = () => { S.checkLog = []; save(); render(); };
    Array.prototype.forEach.call(document.querySelectorAll('[data-dropchk]'), (el) => {
      el.onclick = () => {
        const i = Number(el.getAttribute('data-dropchk'));
        S.checkLog = (S.checkLog || []).filter((_, j) => j !== i);
        save(); render();
      };
    });

    Array.prototype.forEach.call(document.querySelectorAll('[data-apply]'), (el) => {
      el.onclick = () => {
        const p = U.parseClock(S.checkPace || '');
        const sec = p ? (S.unit === 'mi' ? p / U.MILE * 1000 : p) : null;
        if (!sec || !S.checkHr) return;
        const r = Z.reconcile(zones, sec, Number(S.checkHr), Number(S.checkMin) || null);
        const sug = r && !r.error && !r.outOfRange ? Z.suggest(zones, r, planState(), S.checkLog || [], Z.resolve) : null;
        const act = sug && sug.actions.find((x) => x.id === el.getAttribute('data-apply'));
        if (!act || !act.apply) return;

        /* Snapshot only the fields the change touches, so an undo cannot
         * quietly revert edits made elsewhere in the meantime. */
        const before = {};
        Object.keys(act.apply).forEach((k) => { before[k] = S[k]; });
        S.undoStack = (Array.isArray(S.undoStack) ? S.undoStack : []).concat([{
          label: act.label + ' \u2014 ' + act.from + ' \u2192 ' + act.to + '.',
          before: before
        }]).slice(-5);

        Object.keys(act.apply).forEach((k) => { S[k] = act.apply[k]; });
        /* A reading that has just been acted on should not also keep arguing
         * for the same change next time the tab is opened. */
        S.checkLog = [];
        save(); recompute(); render();
      };
    });

    if ($('chk-undo')) $('chk-undo').onclick = () => {
      const st = (S.undoStack || []).slice();
      const last = st.pop();
      if (!last) return;
      Object.keys(last.before).forEach((k) => { S[k] = last.before[k]; });
      S.undoStack = st;
      save(); recompute(); render();
    };

    bindChk('chk-pace', (v) => { S.checkPace = v; });
    bindChk('chk-hr', (v) => { S.checkHr = U.clamp(Number(v) || 0, 0, 230); });
    bindChk('chk-min', (v) => { S.checkMin = U.clamp(Number(v) || 20, 1, 300); });
  }

  /* ================================================================== *
   * Methods tab
   * ================================================================== */
  function renderMethods() {
    const shown = filteredMethods();
    const shownIds = {};
    shown.forEach((m) => { shownIds[m.id] = 1; });
    const dsel = Meth.DISTANCES.find((x) => x.k === S.distFilter);
    let h = '<div class="card"><div class="bd"><h3>' +
      (S.distFilter ? shown.length + ' methods for ' + esc(dsel.label) : 'All ' + Meth.METHODS.length + ' methods') + '</h3>' +
      (S.distFilter ? '<p class="small muted" style="margin:6px 0 0">Filtered by race distance in the sidebar. ' + esc(dsel.note) + ' <button class="btn sm" id="clear-dist" style="margin-left:6px">Show all</button></p>' : '') +
      '<p class="small muted" style="margin:6px 0 0">Every method here is a rolling microcycle rather than a periodised block, so the plan repeats indefinitely and you stay close to race-ready the whole time. Click a method to select it. Research notes are given so you can judge the evidence yourself — some of these models are far better supported than others, and that is said where it matters.</p></div></div>';

    Meth.FAMILIES.forEach((fam) => {
      const inFam = shown.filter((m) => m.family === fam);
      if (!inFam.length) return;
      h += '<h3 style="margin:18px 0 8px">' + esc(fam) + '</h3>';
      inFam.forEach((m) => {
        const on = m.id === S.methodId;
        h += '<div class="mdetail"' + (on ? ' style="border-color:var(--accent)"' : '') + '>' +
          '<div class="mhd"><div style="display:flex;gap:10px;align-items:flex-start;flex-wrap:wrap">' +
          '<div style="flex:1 1 auto;min-width:200px"><h3>' + esc(m.name) + '</h3>' +
          '<div class="mm small muted" style="margin-top:3px">' + esc(m.tag) + ' · ' + esc((Meth.TID[m.tid] || {}).label) + ' · ' + m.cycleWeeks + '-week cycle · ' + esc(m.qualityDays) + '</div></div>' +
          '<button class="btn ' + (on ? '' : 'primary') + ' sm" data-pick="' + m.id + '"' + (on ? ' disabled' : '') + '>' + (on ? 'Selected' : 'Use this method') + '</button>' +
          '</div></div><div class="mbd">' +
          '<p>' + esc(m.summary) + '</p>' +
          '<div style="margin:0 0 10px">' + distChips(m) + '</div>' +
          '<dl class="deflist">' +
          '<dt>Race distances</dt><dd>' + esc(m.distNote) + '</dd>' +
          '<dt>Best for</dt><dd>' + esc(m.bestFor) + '</dd>' +
          '<dt>Why it works</dt><dd>' + esc(m.why) + '</dd>' +
          '<dt>Research</dt><dd>' + esc(m.research) + '</dd>' +
          (m.caution ? '<dt style="color:var(--warn)">Caution</dt><dd style="color:var(--warn)">' + esc(m.caution) + '</dd>' : '') +
          '<dt>Intensity shape</dt><dd>' + esc((Meth.TID[m.tid] || {}).desc) + '</dd>' +
          (m.variants ? '<dt>Variants</dt><dd>' + m.variants.map((v) => '<strong>' + esc(v.name) + '</strong> — ' + esc(v.note)).join('<br>') + '</dd>' : '') +
          '</dl>' +
          '<h4 style="margin:14px 0 6px">The ' + m.cycleWeeks + '-week cycle</h4><div class="tbl-wrap"><table class="t"><thead><tr><th>Week</th><th>Quality sessions</th><th>Long run</th><th>Other days</th><th>Note</th></tr></thead><tbody>';
        for (let i = 0; i < m.cycleWeeks; i++) {
          const p = m.patternFor(i, { variant: on ? S.variant : (m.variants ? m.variants[0].id : null) });
          const qt = (p.q || []).map((q) => typeof q === 'object'
            ? 'Double: ' + stimLabel(q.am) + ' + ' + stimLabel(q.pm)
            : stimLabel(q)).join(', ') || '—';
          h += '<tr><td><strong>' + esc(p.label) + '</strong></td><td class="small">' + esc(qt) + '</td>' +
            '<td class="small">' + esc(stimLabel(p.long)) + '</td>' +
            '<td class="small">' + esc(stimLabel(p.easy)) + '</td>' +
            '<td class="small muted">' + esc(p.note || '') + '</td></tr>';
        }
        h += '</tbody></table></div></div></div>';
      });
    });
    $('tab-methods').innerHTML = h;
    if ($('clear-dist')) $('clear-dist').onclick = () => { S.distFilter = ''; render(); };
    Array.prototype.forEach.call(document.querySelectorAll('[data-pick]'), (b) => {
      b.onclick = () => {
        S.methodId = b.getAttribute('data-pick');
        const m = Meth.get(S.methodId);
        S.variant = m.variants ? m.variants[0].id : null;
        S.overrides = {};
        S.tab = 'plan';
        render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      };
    });
  }


  /* ================================================================== *
   * Matrix tab — every method against every race distance
   * ================================================================== */
  function renderMatrix() {
    const D = Meth.DISTANCES;
    const sel = S.distFilter;
    let h = '<div class="card"><div class="bd"><h3>Which method for which distance</h3>' +
      '<p class="small muted" style="margin:6px 0 10px">Every method rated against every race distance. Click a column heading to filter the method list in the sidebar to that distance; click a row to select that method. A blank cell means the method is not aimed at that distance — it may still build useful fitness, but it will not make you specifically good at it.</p>' +
      '<div class="matrix-legend">' +
      '<span><span class="dchip r3">3</span> Built for it</span>' +
      '<span><span class="dchip r2">2</span> Works well</span>' +
      '<span><span class="dchip r1">1</span> Usable with adjustment</span>' +
      '<span class="muted">blank — not what it is for</span></div></div></div>';

    h += '<div class="card"><div class="bd tight"><div class="tbl-wrap"><table class="t"><thead><tr>' +
      '<th>Method</th><th>Family</th>' +
      D.map((d) => '<th class="rot num" style="cursor:pointer" data-dcol="' + d.k + '" title="' + esc(d.note) + '">' +
        esc(d.short) + (sel === d.k ? ' ●' : '') + '</th>').join('') +
      '</tr></thead><tbody>';

    const sorted = Meth.METHODS.slice().sort((a2, b2) => {
      if (sel) {
        const diff = Meth.suitability(b2, sel) - Meth.suitability(a2, sel);
        if (diff) return diff;
      }
      return Meth.FAMILIES.indexOf(a2.family) - Meth.FAMILIES.indexOf(b2.family);
    });

    sorted.forEach((m) => {
      const on = m.id === S.methodId;
      h += '<tr' + (on ? ' style="outline:2px solid var(--accent);outline-offset:-2px"' : '') + '>' +
        '<td style="cursor:pointer" data-mrow="' + m.id + '"><strong>' + esc(m.short) + '</strong>' +
        '<div class="tiny muted">' + esc(m.name) + '</div></td>' +
        '<td class="small muted">' + esc(m.family) + '</td>' +
        D.map((d) => {
          const r = Meth.suitability(m, d.k);
          return '<td class="rcell r' + r + '">' + (r || '') + '</td>';
        }).join('') + '</tr>';
    });
    h += '</tbody></table></div></div></div>';

    // best picks per distance
    h += '<div class="card"><div class="hd"><h3>Shortlist by distance</h3></div><div class="bd">';
    D.forEach((d) => {
      const ideal = Meth.METHODS.filter((m) => Meth.suitability(m, d.k) === 3);
      const good = Meth.METHODS.filter((m) => Meth.suitability(m, d.k) === 2);
      h += '<h4 style="margin:12px 0 4px">' + esc(d.label) + '</h4>' +
        '<p class="small muted" style="margin:0 0 5px">' + esc(d.note) + '</p>' +
        '<div class="dchips" style="margin-bottom:4px">' +
        ideal.map((m) => '<button class="dchip r3" data-mrow="' + m.id + '" style="cursor:pointer;border:0">' + esc(m.short) + '</button>').join('') +
        '</div>' +
        (good.length ? '<div class="dchips"><span class="tiny muted">also works:</span>' +
          good.map((m) => '<button class="dchip r2" data-mrow="' + m.id + '" style="cursor:pointer;border:0">' + esc(m.short) + '</button>').join('') + '</div>' : '');
    });
    h += '</div></div>';

    $('tab-matrix').innerHTML = h;
    Array.prototype.forEach.call(document.querySelectorAll('[data-dcol]'), (el) => {
      el.onclick = () => { const k = el.getAttribute('data-dcol'); S.distFilter = S.distFilter === k ? '' : k; render(); };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-mrow]'), (el) => {
      el.onclick = () => {
        S.methodId = el.getAttribute('data-mrow');
        const m = Meth.get(S.methodId);
        S.variant = m.variants ? m.variants[0].id : null;
        S.overrides = {};
        S.tab = 'plan';
        render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      };
    });
  }

  function stimLabel(s) {
    if (!s) return '—';
    if (Lib.STIMULI[s]) return Lib.STIMULI[s].label;
    if (Lib.BY_ID[s]) return Lib.BY_ID[s].title;
    return s;
  }

  /* ================================================================== *
   * Workouts tab
   * ================================================================== */
  function renderWorkouts() {
    const ctx = { zones: zones.zones, unit: S.unit, slotMin: S.weekdayMin };
    const longCtx = { zones: zones.zones, unit: S.unit, slotMin: S.longMin };
    let h = '<div class="card"><div class="bd"><h3>' + Lib.TEMPLATES.length + ' workouts across ' + Object.keys(Lib.BY_STIM).length + ' stimuli</h3>' +
      '<p class="small muted" style="margin:6px 0 0">Workouts are grouped by stimulus. Everything inside a group is interchangeable: when you swap a session in the plan, only workouts from the same group are offered, so the swap changes how the session feels but not what it trains. Durations and paces below use your current zones and slot lengths.</p></div></div>';

    const order = Object.keys(Lib.STIMULI).filter((k) => Lib.BY_STIM[k]);
    order.forEach((stim) => {
      const st = Lib.STIMULI[stim];
      const pool = Lib.BY_STIM[stim];
      const isLong = /^long|maf_aerobic/.test(stim);
      h += '<div class="card"><div class="hd"><div style="flex:1 1 auto;min-width:0"><h3>' + esc(st.label) + '</h3>' +
        '<div class="small muted">' + esc(st.family) + ' · ' + pool.length + ' interchangeable workouts' +
        (st.band ? ' · effective dose ' + st.band[0] + '–' + st.band[2] + ' ' + esc(st.unit) + ', optimum ' + st.band[1] : '') + '</div></div></div>' +
        '<div class="bd"><p class="small" style="margin:0 0 10px">' + esc(st.why) + '</p>' +
        '<div class="tbl-wrap"><table class="t"><thead><tr><th>Workout</th><th class="num">Total</th><th class="num">Quality</th><th>Dose</th><th>Recovery</th><th>Terrain</th><th>Source</th></tr></thead><tbody>';
      pool.forEach((t) => {
        const b = Lib.build(t.id, isLong ? longCtx : ctx);
        h += '<tr><td><strong>' + esc(t.title) + '</strong><div class="tiny muted">' + esc(t.why) + '</div></td>' +
          '<td class="num">' + (b.totalMin || '—') + '</td>' +
          '<td class="num">' + (b.quality ? b.quality : (b.strideCount ? b.strideCount + '×' : '—')) + '</td>' +
          '<td class="small">' + (b.dose ? '<span class="pill ' + doseCls(b.dose.verdict) + '">' + esc(b.dose.verdict) + '</span> ' + b.dose.value + ' ' + esc(b.dose.unit) : '<span class="muted">n/a</span>') + '</td>' +
          '<td class="small">' + ((b.recoveryModes || []).map((m) => m.icon + ' ' + esc(m.label)).join('<br>') || '<span class="muted">—</span>') + '</td>' +
          '<td class="small">' + esc(t.terrain || 'any') + '</td>' +
          '<td class="small muted">' + esc(t.src) + '</td></tr>';
      });
      h += '</tbody></table></div></div></div>';
    });

    // recovery modality reference
    h += '<div class="card"><div class="hd"><div><h3>Recovery modalities</h3><div class="small muted">Every recovery in every session states which of these applies, and why.</div></div></div><div class="bd tight"><div class="tbl-wrap"><table class="t"><thead><tr><th>Modality</th><th>What is allowed</th><th>Why that one</th></tr></thead><tbody>';
    Object.keys(Lib.RECOVERY_MODES).forEach((k) => {
      const m = Lib.RECOVERY_MODES[k];
      h += '<tr><td><strong>' + m.icon + ' ' + esc(m.label) + '</strong></td><td class="small">' + esc(m.allow) + '</td><td class="small muted">' + esc(m.why) + '</td></tr>';
    });
    h += '</tbody></table></div></div></div>';

    // strength
    h += '<div class="card"><div class="hd"><h3>Strength &amp; support work</h3></div><div class="bd">';
    Object.keys(Lib.STRENGTH).forEach((k) => {
      const st = Lib.STRENGTH[k];
      h += '<h4 style="margin:10px 0 4px">' + esc(st.title) + '</h4><ul class="small" style="margin:0 0 4px;padding-left:20px">' +
        st.items.map((i) => '<li>' + esc(i) + '</li>').join('') + '</ul><div class="small muted" style="margin-bottom:10px">' + esc(st.why) + '</div>';
    });
    h += '</div></div>';

    $('tab-workouts').innerHTML = h;
  }

  /* ================================================================== *
   * Analytics tab
   * ================================================================== */
  function renderAnalytics() {
    const pw = plan.summary.perWeek;
    const conv = (km) => S.unit === 'mi' ? km / 1.609344 : km;
    const unitLbl = S.unit === 'mi' ? 'mi' : 'km';
    let h = '';

    // volume chart
    const W = 980, H = 220, pad = { l: 44, r: 12, t: 12, b: 34 };
    const maxKm = Math.max.apply(null, pw.map((w) => conv(w.km))) * 1.12 || 1;
    const bw = (W - pad.l - pad.r) / pw.length;
    let bars = '', axis = '';
    pw.forEach((w, i) => {
      const x = pad.l + i * bw;
      const tot = w.split.easy + w.split.mod + w.split.hard || 1;
      const hgt = (H - pad.t - pad.b) * (conv(w.km) / maxKm);
      const y0 = H - pad.b;
      let acc = 0;
      [['easy', '#22c55e'], ['mod', '#f59e0b'], ['hard', '#ef4444']].forEach((p) => {
        const seg = hgt * (w.split[p[0]] / tot);
        bars += '<rect x="' + (x + bw * 0.14) + '" y="' + (y0 - acc - seg) + '" width="' + (bw * 0.72) + '" height="' + Math.max(0, seg) + '" fill="' + p[1] + '" opacity="' + (w.load.kind === 'taper' ? 0.55 : w.load.kind === 'deload' ? 0.7 : 1) + '"/>';
        acc += seg;
      });
      if (pw.length <= 26 || i % 2 === 0) {
        axis += '<text x="' + (x + bw / 2) + '" y="' + (H - pad.b + 14) + '" font-size="10" text-anchor="middle" fill="currentColor" opacity=".55">' + (i + 1) + '</text>';
      }
      const mark = { taper: 'T', deload: 'D', progress: 'P' }[w.load.kind];
      if (mark) {
        axis += '<text x="' + (x + bw / 2) + '" y="' + (H - pad.b + 26) + '" font-size="8.5" text-anchor="middle" fill="currentColor" opacity=".45">' + mark + '</text>';
      }
    });
    for (let g = 0; g <= 4; g++) {
      const v = maxKm * g / 4;
      const y = H - pad.b - (H - pad.t - pad.b) * (g / 4);
      axis += '<line x1="' + pad.l + '" x2="' + (W - pad.r) + '" y1="' + y + '" y2="' + y + '" stroke="currentColor" opacity=".1"/>' +
        '<text x="' + (pad.l - 6) + '" y="' + (y + 3) + '" font-size="10" text-anchor="end" fill="currentColor" opacity=".55">' + Math.round(v) + '</text>';
    }
    h += '<div class="card"><div class="hd"><div><h3>Weekly volume and intensity split</h3><div class="small muted">Bars are ' + unitLbl + ' per week, stacked by the share of minutes in each intensity band. T marks a taper week, D a deload.</div></div></div>' +
      '<div class="bd"><svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="xMidYMid meet">' + axis + bars + '</svg>' +
      '<div class="legend"><span><i style="background:#22c55e"></i>Easy (recovery + easy)</span><span><i style="background:#f59e0b"></i>Moderate (steady → sub-threshold)</span><span><i style="background:#ef4444"></i>Hard (threshold and above)</span></div></div></div>';

    // TID
    const tid = plan.summary.tid;
    h += '<div class="card"><div class="hd"><div><h3>Training-intensity distribution</h3><div class="small muted">Share of running minutes over the whole plan. This method is described as <strong>' + esc((Meth.TID[plan.summary.declaredTid] || {}).label) + '</strong>; your settings produce a <strong>' + esc((Meth.TID[plan.summary.shape] || {}).label.toLowerCase()) + '</strong> shape.</div></div></div><div class="bd">' +
      '<div class="zbar" style="height:26px;max-width:none;border-radius:8px">' +
      '<i style="width:' + tid.easy + '%;background:#22c55e"></i><i style="width:' + tid.mod + '%;background:#f59e0b"></i><i style="width:' + tid.hard + '%;background:#ef4444"></i></div>' +
      '<div class="legend"><span><i style="background:#22c55e"></i>Easy ' + tid.easy.toFixed(1) + '%</span><span><i style="background:#f59e0b"></i>Moderate ' + tid.mod.toFixed(1) + '%</span><span><i style="background:#ef4444"></i>Hard ' + tid.hard.toFixed(1) + '%</span></div>' +
      '<p class="small muted" style="margin:10px 0 0">Worth keeping in perspective: the 2025 individual-participant network meta-analysis of 13 studies and 348 athletes found no significant difference in VO₂max or time-trial improvement between polarized and pyramidal distributions. The shape matters less than doing the easy running easily and the hard running at the right intensity.</p>' +
      '</div></div>';


    // training load
    const L = plan.summary.load;
    if (L) {
      const lw = L.perWeek;
      const LW = 980, LH = 200, lp = { l: 46, r: 12, t: 12, b: 30 };
      const maxL = Math.max.apply(null, lw.map((w) => Math.max(w.load, w.chronic))) * 1.12 || 1;
      const bwl = (LW - lp.l - lp.r) / lw.length;
      let bars = '', line = '', axis = '';
      lw.forEach((w, i) => {
        const x = lp.l + i * bwl;
        const hgt = (LH - lp.t - lp.b) * (w.load / maxL);
        const col = w.ramp != null && w.ramp > 10 ? '#f59e0b' : '#1d5bd6';
        bars += '<rect x="' + (x + bwl * 0.16) + '" y="' + (LH - lp.b - hgt) + '" width="' + (bwl * 0.68) + '" height="' + Math.max(0, hgt) + '" fill="' + col + '" opacity=".85"><title>Week ' + (i + 1) + ': ' + w.load + ' rTSS</title></rect>';
        const cy = LH - lp.b - (LH - lp.t - lp.b) * (w.chronic / maxL);
        line += (i ? 'L' : 'M') + (x + bwl / 2) + ',' + cy + ' ';
        if (lw.length <= 26 || i % 2 === 0) axis += '<text x="' + (x + bwl / 2) + '" y="' + (LH - lp.b + 14) + '" font-size="10" text-anchor="middle" fill="currentColor" opacity=".55">' + (i + 1) + '</text>';
      });
      for (let g = 0; g <= 3; g++) {
        const y = LH - lp.b - (LH - lp.t - lp.b) * (g / 3);
        axis += '<line x1="' + lp.l + '" x2="' + (LW - lp.r) + '" y1="' + y + '" y2="' + y + '" stroke="currentColor" opacity=".1"/>' +
          '<text x="' + (lp.l - 6) + '" y="' + (y + 3) + '" font-size="10" text-anchor="end" fill="currentColor" opacity=".55">' + Math.round(maxL * g / 3) + '</text>';
      }
      h += '<div class="card"><div class="hd"><div style="flex:1"><h3>Training load</h3>' +
        '<div class="small muted">Running training stress, computed from pace against your threshold of ' + esc(U.fmtPace(L.thresholdPace, S.unit, true)) +
        '. An hour at threshold is 100 by definition. The line is the 42-day chronic load; amber bars rose more than 10% on the week before.</div></div></div>' +
        '<div class="bd"><svg class="chart" viewBox="0 0 ' + LW + ' ' + LH + '" preserveAspectRatio="xMidYMid meet">' + axis + bars +
        '<path d="' + line + '" fill="none" stroke="#ef4444" stroke-width="2" opacity=".85"/></svg>' +
        '<div class="legend"><span><i style="background:#1d5bd6"></i>Weekly load</span><span><i style="background:#f59e0b"></i>Ramped over 10%</span><span><i style="background:#ef4444"></i>Chronic (42-day)</span></div>' +
        '<div class="kpis" style="margin-top:12px">' +
        kpi(L.avg, 'Average weekly load') +
        kpi(L.peak, 'Peak week') +
        kpi(Math.round(U.avg(lw.map((w) => w.qualityShare))) + '%', 'Load from quality work') +
        kpi(U.round1(U.avg(lw.map((w) => w.monotony))), 'Average monotony') +
        '</div>' +
        '<p class="small muted" style="margin:10px 0 0">Monotony is the mean daily load divided by its spread across the week; above about 2.0 the days have become too alike. Foster linked high monotony combined with high load to poor adaptation. The acute-to-chronic ratio is shown in the table below as a description of how sharply load is changing — not as an injury prediction, since that use of it has been heavily criticised for the mathematical coupling between its own numerator and denominator.</p>' +
        '</div></div>';
    }

    // dose audit
    const doses = [];
    plan.weeks.forEach((w) => w.days.forEach((d) => d.sessions.forEach((s) => { if (s.dose) doses.push({ w: w.index + 1, iso: d.iso, s }); })));
    const counts = {};
    doses.forEach((x) => { counts[x.s.dose.verdict] = (counts[x.s.dose.verdict] || 0) + 1; });
    const flagged = doses.filter((x) => x.s.dose.verdict === 'low' || x.s.dose.verdict === 'high');
    h += '<div class="card"><div class="hd"><div style="flex:1"><h3>Dose audit</h3><div class="small muted">Every session checked against the effective dose range for its stimulus.</div></div>' +
      Object.keys(counts).map((k) => '<span class="pill ' + doseCls(k) + '">' + counts[k] + ' ' + esc(k) + '</span>').join('') + '</div><div class="bd">';
    if (!flagged.length) h += '<p class="small" style="margin:0">Every session in the plan sits inside its effective dose range for your current paces and slot lengths.</p>';
    else {
      h += '<div class="tbl-wrap"><table class="t"><thead><tr><th>Week</th><th>Date</th><th>Session</th><th>Dose</th><th>What to change</th></tr></thead><tbody>' +
        flagged.map((x) => '<tr><td>' + x.w + '</td><td>' + U.fmtDate(x.iso, 'short') + '</td><td>' + esc(x.s.title) + '</td>' +
          '<td class="small"><span class="pill ' + doseCls(x.s.dose.verdict) + '">' + esc(x.s.dose.verdict) + '</span> ' + x.s.dose.value + ' ' + esc(x.s.dose.unit) + '</td>' +
          '<td class="small">' + esc(x.s.dose.advice) + '</td></tr>').join('') + '</tbody></table></div>';
    }
    h += '</div></div>';

    // stimulus frequency
    const freq = {};
    plan.weeks.forEach((w) => w.days.forEach((d) => d.sessions.forEach((s) => { if (s.stim && s.stim !== 'rest') freq[s.stim] = (freq[s.stim] || 0) + 1; })));
    const sorted = Object.keys(freq).sort((a, b) => freq[b] - freq[a]);
    const maxF = freq[sorted[0]] || 1;
    h += '<div class="card"><div class="hd"><div><h3>Which stimuli the plan actually delivers</h3><div class="small muted">Session counts over ' + plan.totalWeeks + ' weeks. Use this to check nothing you care about has disappeared.</div></div></div><div class="bd tight"><div class="tbl-wrap"><table class="t"><thead><tr><th>Stimulus</th><th>Family</th><th class="num">Sessions</th><th class="num">Per week</th><th style="width:30%">Share</th></tr></thead><tbody>' +
      sorted.map((k) => {
        const st = Lib.STIMULI[k] || {};
        return '<tr><td>' + esc(st.label || k) + '</td><td class="small muted">' + esc(st.family || '') + '</td>' +
          '<td class="num">' + freq[k] + '</td><td class="num">' + (freq[k] / plan.totalWeeks).toFixed(1) + '</td>' +
          '<td><div class="zbar" style="max-width:none"><i style="width:' + (freq[k] / maxF * 100) + '%;background:var(--accent)"></i></div></td></tr>';
      }).join('') + '</tbody></table></div></div></div>';

    // weekly table
    h += '<div class="card"><div class="hd"><h3>Week by week</h3></div><div class="bd tight"><div class="tbl-wrap"><table class="t"><thead><tr>' +
      '<th>Week</th><th>Starting</th><th>Cycle</th><th>Adjustment</th><th class="num">' + unitLbl + '</th><th class="num">Time</th><th class="num">Runs</th><th class="num">Quality min</th><th class="num">rTSS</th><th class="num">Ramp %</th><th class="num">Mono</th><th class="num">A:C</th><th class="num">Easy %</th><th class="num">Hard %</th></tr></thead><tbody>' +
      pw.map((w) => '<tr><td>' + (w.index + 1) + '</td><td>' + U.fmtDate(w.startISO, 'short') + '</td><td class="small">' + esc(w.label) + '</td>' +
        '<td class="small">' + (w.load.label ? '<span class="pill ' + (w.load.kind === 'taper' ? 'accent' : 'warn') + '">' + esc(w.load.label) + '</span>' : '<span class="muted">full</span>') + '</td>' +
        '<td class="num">' + U.round1(conv(w.km)) + '</td><td class="num">' + U.fmtDuration(w.min) + '</td><td class="num">' + w.sessions + '</td>' +
        '<td class="num">' + w.quality + '</td>' +
        '<td class="num">' + (w.loadStats ? w.loadStats.load : '–') + '</td>' +
        '<td class="num">' + (w.loadStats && w.loadStats.ramp != null ? (w.loadStats.ramp > 0 ? '+' : '') + w.loadStats.ramp : '–') + '</td>' +
        '<td class="num">' + (w.loadStats ? w.loadStats.monotony : '–') + '</td>' +
        '<td class="num">' + (w.loadStats && w.loadStats.ratio != null ? w.loadStats.ratio : '–') + '</td>' +
        '<td class="num">' + w.pct.easy.toFixed(0) + '</td><td class="num">' + w.pct.hard.toFixed(0) + '</td></tr>').join('') +
      '</tbody></table></div></div></div>';

    $('tab-analytics').innerHTML = h;
  }

  /* ================================================================== *
   * About tab
   * ================================================================== */
  function renderAbout() {
    $('tab-about').innerHTML =
      '<div class="card"><div class="bd">' +
      '<h3>What this is</h3>' +
      '<p>A training-plan generator for runners who do not periodise — who want to train week in, week out and be reasonably ready to race whenever a race appears. It holds ' + Meth.METHODS.length + ' documented training methods, ' + Lib.TEMPLATES.length + ' interchangeable workouts, seven race-pace models and six heart-rate systems.</p>' +
      '<h4 style="margin:16px 0 6px">How the zones are built</h4>' +
      '<p class="small">Enter one recent race and the app runs it through seven independent calculators. For each of them it derives the same thirteen training zones, taking each model’s own published values where it has them and deriving the rest from that model’s own anchors — never from another model’s. The three sub-threshold tiers are set as fixed fractions of each model’s threshold speed, following the 2.0–3.5 mmol lactate ladder of the Norwegian model, so they can never cross that model’s own LT2. You can then train from any single model, from the average of all of them, from a curated "suggested" set that picks the calculator built for each zone, or from your own numbers.</p>' +
      '<p class="small">Heart-rate zones work the same way: each training zone is mapped onto the published zones of whichever system you select, so you can see exactly which Friel or COROS or Garmin zone the app is asking you to sit in — and where a system is too coarse to resolve a zone, it says so.</p>' +
      '<h4 style="margin:16px 0 6px">Verification</h4>' +
      '<p class="small">The VDOT, Tinman, Hansons and 80/20 models are direct ports of the published formulas and were verified against their official calculators. McMillan calculates server-side, so it is reproduced by interpolating between seventeen reference results sampled from the official calculator (5 km 12:30 to 50:00); it typically lands within a few seconds. Riegel and Cameron are closed-form equations.</p>' +
      '<h4 style="margin:16px 0 6px">Honest limitations</h4>' +
      '<ul class="small">' +
      '<li>No plan can know how you are recovering. The dose bands here describe what has worked in research and elite practice, not what will work for you this week.</li>' +
      '<li>Where the evidence is genuinely unsettled — polarized versus pyramidal distribution being the clearest case — the app says so rather than picking a side.</li>' +
      '<li>Elite rep counts do not transfer to slower paces. The app rescales them to your actual paces and tells you when it has.</li>' +
      '<li>Several methods here were designed as periodised blocks (Lydiard and Canova above all). What the app renders is a non-periodised reading of them, which is noted on each.</li>' +
      '</ul>' +
      '<h4 style="margin:16px 0 6px">Sources</h4>' +
      '<ul class="small">' +
      '<li>Casado A, Foster C, Bakken M, Tjelta LI. Does lactate-guided threshold interval training within a high-volume low-intensity approach represent the next step in the evolution of distance running training? <em>Int J Environ Res Public Health</em> (2023).</li>' +
      '<li>Rosenblat MA, Watt JA, Arnold JI, et al. Which training intensity distribution intervention will produce the greatest improvements in maximal oxygen uptake and time-trial performance in endurance athletes? A systematic review and network meta-analysis of individual participant data. <em>Sports Medicine</em> (2025).</li>' +
      '<li>Seiler S, et al. Adaptations to aerobic interval training: interactive effects of exercise intensity and total work duration. <em>Scand J Med Sci Sports</em> (2013).</li>' +
      '<li>Almquist NW, et al. Systemic and muscular responses to effort-matched short intervals and long intervals in elite cyclists. <em>Scand J Med Sci Sports</em> (2020).</li>' +
      '<li>Fleckenstein D, et al. Faster intervals, faster recoveries: short versus long VO₂max running intervals. <em>Front Sports Act Living</em> (2024).</li>' +
      '<li>Smyth B, et al., on durability in 82,303 marathon runners. <em>Sports Medicine</em> (2022).</li>' +
      '<li>Wang Z, Wang YT, Gao W, Zhong Y. Effects of tapering on performance in endurance athletes: a systematic review and meta-analysis. <em>PLoS One</em> (2023).</li>' +
      '<li>Spilsbury KL, et al. Tapering strategies in elite British endurance runners. <em>Eur J Sport Sci</em> (2015).</li>' +
      '<li>Llanos-Lagos C, et al. The effect of strength training methods on middle- and long-distance runners’ athletic performance: a systematic review with meta-analysis. <em>Sports Medicine</em> (2024).</li>' +
      '<li>Hunter B, et al. Durability of parameters associated with endurance running in marathoners. <em>Eur J Sport Sci</em> (2025); and Journal of Sports Sciences (2025) on biomechanical durability and decoupling.</li>' +
      '<li>Barnes KR, et al. Effects of different uphill interval-training programs on running economy and performance. <em>Int J Sports Physiol Perform</em> (2013).</li>' +
      '<li>Daniels J. <em>Daniels’ Running Formula</em>; Pfitzinger P & Douglas S. <em>Advanced Marathoning</em>; Humphrey L. <em>Hansons Marathon Method</em>; Hudson B & Fitzgerald M. <em>Run Faster</em>; Verheul H & Lok K. <em>The Easy Interval Method</em>; Lydiard A. <em>Running to the Top</em>; Canova R. <em>Marathon Training: A Scientific Approach</em>.</li>' +
      '</ul>' +
      '<h4 style="margin:16px 0 6px">Not medical or coaching advice</h4>' +
      '<p class="small muted">This is a personal tool. It is not affiliated with any of the coaches, authors, calculators or brands named, and all credit for the methods belongs to their authors. Nothing here is medical advice; if something hurts, stop and see a professional.</p>' +
      '</div></div>';
  }

  /* ================================================================== *
   * Render
   * ================================================================== */
  function recompute() {
    const st = planState();
    zones = Z.resolve(st);
    plan = Pl.plan(st, zones);
  }

  function renderActiveTab() {
    ['plan', 'zones', 'methods', 'matrix', 'workouts', 'analytics', 'about'].forEach((t) => {
      $('tab-' + t).classList.toggle('hidden', t !== S.tab);
    });
    Array.prototype.forEach.call($('tabs').querySelectorAll('button'), (b) => b.classList.toggle('on', b.getAttribute('data-tab') === S.tab));
    if (S.tab === 'plan') renderPlan();
    else if (S.tab === 'zones') renderZones();
    else if (S.tab === 'methods') renderMethods();
    else if (S.tab === 'matrix') renderMatrix();
    else if (S.tab === 'workouts') renderWorkouts();
    else if (S.tab === 'analytics') renderAnalytics();
    else renderAbout();
  }

  function render() {
    document.documentElement.setAttribute('data-theme', S.theme);
    recompute();
    renderMethodCards();
    syncSidebar();
    renderActiveTab();
    save();
  }

  /* ================================================================== *
   * Bindings
   * ================================================================== */
  function bind() {
    const num = (id, key, lo, hi) => {
      $(id).onchange = () => { S[key] = U.clamp(Math.round(Number($(id).value) || 0), lo, hi); render(); };
    };
    $('nsm-paces').onchange = () => { S.nsaPaces = $('nsm-paces').checked ? 'published' : 'calibrated'; render(); };
    $('variant-sel').onchange = () => { S.variant = $('variant-sel').value; S.overrides = {}; render(); };
    $('race-dist').onchange = () => { S.raceDistKey = $('race-dist').value; render(); };
    $('custom-dist').onchange = () => { S.customDist = U.clamp(Number($('custom-dist').value) || 10000, 200, 200000); render(); };
    ['race-h', 'race-m', 'race-s'].forEach((id) => {
      $(id).onchange = () => {
        const t = (Number($('race-h').value) || 0) * 3600 + (Number($('race-m').value) || 0) * 60 + (Number($('race-s').value) || 0);
        S.raceTime = U.clamp(t, 60, 60000);
        render();
      };
    });
    $('use-race2').onchange = () => { S.useRace2 = $('use-race2').checked; render(); };
    $('race2-dist').onchange = () => { S.race2DistKey = $('race2-dist').value; render(); };
    $('custom-dist2').onchange = () => { S.customDist2 = U.clamp(Number($('custom-dist2').value) || 5000, 200, 200000); render(); };
    ['race2-h', 'race2-m', 'race2-s'].forEach((id) => {
      $(id).onchange = () => {
        const t = (Number($('race2-h').value) || 0) * 3600 + (Number($('race2-m').value) || 0) * 60 + (Number($('race2-s').value) || 0);
        S.race2Time = U.clamp(t, 60, 60000);
        render();
      };
    });
    $('sex-sel').onchange = () => { S.sex = $('sex-sel').value; render(); };
    num('lthr', 'lthr', 110, 220);
    num('rest-hr', 'restHr', 0, 110);
    $('use-manual-k').onchange = () => {
      S.useManualK = $('use-manual-k').checked;
      /* Turning it off must not strand the pace source on a model that has
       * just stopped existing. */
      if (!S.useManualK && S.paceSource === 'manualk') S.paceSource = 'suggested';
      render();
    };
    const setK = (v) => {
      /* Three decimals is the slider's own granularity, and the difference
       * a fourth would make is under a second over a marathon. */
      const n = U.clamp(Number(v) || E.MANUAL_K.DEFAULT, E.MANUAL_K.MIN, E.MANUAL_K.MAX);
      S.manualK = Math.round(n * 1000) / 1000;
      render();
    };
    $('manual-k').onchange = () => setK($('manual-k').value);
    $('manual-k-range').oninput = () => { $('manual-k').value = $('manual-k-range').value; setK($('manual-k-range').value); };
    /* The adopt button carries no data-setk in the markup — its value is
     * only known once a two-race fit exists — so it is bound by id rather
     * than swept up with the fixed presets. */
    Array.prototype.forEach.call(document.querySelectorAll('[data-setk]'), (el) => {
      el.onclick = () => setK(el.getAttribute('data-setk'));
    });
    $('adopt-fitted-k').onclick = () => setK($('adopt-fitted-k').getAttribute('data-setk'));
    num('max-hr', 'maxHr', 0, 230);
    $('pace-src').onchange = () => {
      S.paceSource = $('pace-src').value;
      if (S.paceSource === 'manual' && !S.manualPace) { recompute(); S.manualPace = Z.seedPace(zones); }
      render();
    };
    $('hr-src').onchange = () => {
      S.hrSource = $('hr-src').value;
      if (S.hrSource === 'manual' && !S.manualHr) { recompute(); S.manualHr = Z.seedHr(zones); }
      render();
    };
    $('seed-pace').onclick = () => { const keep = S.paceSource; S.paceSource = 'suggested'; recompute(); S.manualPace = Z.seedPace(zones); S.paceSource = keep; render(); };
    $('seed-hr').onclick = () => { const keep = S.hrSource; S.hrSource = 'suggested'; recompute(); S.manualHr = Z.seedHr(zones); S.hrSource = keep; render(); };

    segHandler('mode-seg', 'mode', (v) => { S.mode = v; });
    segHandler('taper-seg', 'taper', (v) => { S.taperMode = v; });
    segHandler('unit-seg', 'unit', (v) => { S.unit = v; });

    $('start-date').onchange = () => { S.startDate = $('start-date').value || U.todayISO(); render(); };
    num('dur-val', 'durationValue', 1, 104);
    $('dur-unit').onchange = () => { S.durationUnit = $('dur-unit').value; render(); };
    $('race-date').onchange = () => { S.raceDate = $('race-date').value; render(); };
    $('target-race').onchange = () => { S.raceId = $('target-race').value; render(); };
    num('taper-days', 'taperDays', 3, 35);
    $('rest-day').onchange = () => { S.restDay = Number($('rest-day').value); render(); };
    $('long-day').onchange = () => { S.longDay = Number($('long-day').value); render(); };
    num('weekday-min', 'weekdayMin', 25, 150);
    num('long-min', 'longMin', 45, 300);
    $('deload').onchange = () => { S.deloadEvery = Number($('deload').value); render(); };
    $('race-date-1').onchange = () => { S.raceDate1 = $('race-date-1').value; render(); };
    $('race2-date').onchange = () => { S.race2Date = $('race2-date').value; render(); };
    $('vol-target').onchange = () => { S.weeklyTarget = U.clamp(Number($('vol-target').value) || 0, 0, 400); render(); };
    $('vol-unit').onchange = () => { S.weeklyTargetUnit = $('vol-unit').value; render(); };
    $('vol-mode').onchange = () => { S.volumeMode = $('vol-mode').value; render(); };
    $('progression').onchange = () => { S.progression = $('progression').value; render(); };
    $('opt-hills').onchange = () => { S.excludeHills = $('opt-hills').checked; S.overrides = {}; render(); };
    $('opt-strength').onchange = () => { S.includeStrength = $('opt-strength').checked; render(); };
    $('weather').onchange = () => { S.weather = $('weather').value; render(); };

    Array.prototype.forEach.call($('tabs').querySelectorAll('button'), (b) => {
      b.onclick = () => { S.tab = b.getAttribute('data-tab'); render(); window.scrollTo({ top: 0 }); };
    });

    $('theme-btn').onclick = () => { S.theme = S.theme === 'dark' ? 'light' : 'dark'; render(); };
    $('reset-btn').onclick = () => {
      if (!confirm('Reset every setting, and discard any sessions you have swapped or edited?')) return;
      S = Object.assign({}, DEFAULTS, { startDate: U.todayISO(), raceDate: U.addDays(U.todayISO(), 84) });
      render();
    };
    $('sb-open').onclick = () => $('sidebar').classList.add('open');
    $('sb-close').onclick = () => $('sidebar').classList.remove('open');

    $('ovl-close').onclick = () => { $('ovl').hidden = true; };
    $('ovl-done').onclick = () => { $('ovl').hidden = true; };
    $('ovl').onclick = (e) => { if (e.target === $('ovl')) $('ovl').hidden = true; };
    $('ovl-revert').onclick = () => { if (modalCtx) { delete S.overrides[modalCtx.key]; rerenderModal(); } };
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!$('ovl-expmenu').hidden) { $('ovl-expmenu').hidden = true; return; }
        $('ovl').hidden = true; $('exp-ovl').hidden = true; $('icu-ovl').hidden = true; $('qz-ovl').hidden = true;
      }
    });

    $('export-btn').onclick = () => { $('exp-ovl').hidden = false; };
    $('exp-close').onclick = () => { $('exp-ovl').hidden = true; };
    $('exp-ovl').onclick = (e) => { if (e.target === $('exp-ovl')) $('exp-ovl').hidden = true; };
    $('exp-ics').onclick = () => { Ex.saveICS(plan, planState()); $('exp-ovl').hidden = true; };
    $('exp-csv').onclick = () => { Ex.saveCSV(plan, planState(), zones); $('exp-ovl').hidden = true; };
    $('exp-txt').onclick = () => { Ex.saveText(plan, planState(), zones); $('exp-ovl').hidden = true; };
    $('exp-json').onclick = () => { Ex.saveJSON(S); $('exp-ovl').hidden = true; };

    /* ---------- device exports ---------- */

    /* The session a preview should show: the first quality session, because
     * that is where every option visibly bites. */
    function previewSession() {
      for (const w of plan.weeks) {
        for (const d of w.days) {
          for (const s of d.sessions) if (s.quality > 0) return s;
        }
      }
      return plan.weeks[0].days.map((d) => d.sessions[0]).find(Boolean);
    }

    function icuOpts() {
      return {
        unit: S.unit, lthr: S.lthr,
        target: S.icuTarget, paceStyle: S.icuPaceStyle, rangeStyle: S.icuRangeStyle,
        padSec: Number(S.icuPad) || 0, easyTargets: !!S.icuEasy,
        cues: !!S.icuCues, notes: !!S.icuNotes, useDistance: !!S.icuDist
      };
    }

    const ICU_FIELDS = [
      ['icu-target', 'icuTarget', 'value'], ['icu-pacestyle', 'icuPaceStyle', 'value'],
      ['icu-rangestyle', 'icuRangeStyle', 'value'], ['icu-pad', 'icuPad', 'num'],
      ['icu-easy', 'icuEasy', 'check'], ['icu-cues', 'icuCues', 'check'],
      ['icu-notes', 'icuNotes', 'check'], ['icu-dist', 'icuDist', 'check']
    ];
    const QZ_FIELDS = [
      ['qz-max', 'qzMax', 'num'], ['qz-step', 'qzStep', 'num'], ['qz-overspeed', 'qzOverspeed', 'value'],
      ['qz-rest', 'qzRest', 'value'], ['qz-walk', 'qzWalk', 'num'], ['qz-incl', 'qzIncl', 'num'],
      ['qz-fan', 'qzFan', 'num'], ['qz-loop', 'qzLoop', 'num'],
      ['qz-force', 'qzForce', 'check'], ['qz-device', 'qzDevice', 'check']
    ];
    function syncFromState(fields) {
      fields.forEach(([id, key, kind]) => {
        const el = $(id);
        if (kind === 'check') el.checked = !!S[key]; else el.value = S[key];
      });
    }
    function bindFields(fields, render) {
      fields.forEach(([id, key, kind]) => {
        const el = $(id);
        const read = () => {
          S[key] = kind === 'check' ? el.checked : kind === 'num' ? Number(el.value) : el.value;
          save(); render();
        };
        el.onchange = read;
        if (el.type === 'number') el.oninput = read;
      });
    }

    function renderICU() {
      const o = icuOpts();
      const pace = o.target === 'pace', hr = o.target === 'hr';
      $('icu-pacestyle').disabled = !pace;
      $('icu-pad').disabled = !pace || o.rangeStyle === 'mid' || o.paceStyle === 'percent';
      $('icu-rangestyle').disabled = o.target === 'none';

      $('icu-target-note').textContent = pace
        ? 'Pace is what a run workout should be built on. The heart-rate band still travels in the notes, where the watch cannot alert on it.'
        : hr
          ? 'intervals.icu runs a planned workout in one metric throughout, so choosing heart rate takes pace off every step.'
          : 'Nothing for the watch to compare you against, so no range alerts at all. The structure, the cues and the durations still come through.';

      $('icu-pace-note').textContent = o.paceStyle === 'percent'
        ? 'Percentages follow whatever threshold pace your intervals.icu profile holds, so the workout keeps up as you get fitter. Set that threshold to ' + DX.icuPace(DX.thresholdOf(zones), S.unit) + (S.unit === 'mi' ? '/mi' : '/km') + ' to match this plan.'
        : 'Exactly the paces on the Zones tab, frozen into the file. They will not follow your intervals.icu threshold if it changes.';

      const warn = [];
      if (hr && !S.lthr) warn.push('Heart-rate targets need your LTHR, which is not set. The steps will come out bare.');
      if (hr) warn.push('Heart rate lags the effort by a minute or more, so on reps shorter than about three minutes it describes the rep you have just finished rather than the one you are in. Pace is the better target for short work.');
      if (o.rangeStyle === 'mid' && o.target !== 'none') warn.push('A single value gives the watch a line to cross in both directions. If the alerts are what you are trying to quieten, a wider range does more.');
      $('icu-warn').hidden = !warn.length;
      $('icu-warn').innerHTML = warn.map((t) => '<div>' + t + '</div>').join('');

      const s = previewSession();
      $('icu-prev').textContent = s ? DX.icuWorkout(s, zones, Object.assign({}, o, { notes: false })).description : '';
    }

    function qzOpts() {
      return {
        maxSpeed: Number(S.qzMax) || 20, step: Number(S.qzStep) || 0.1, minSpeed: 1,
        inclination: Number(S.qzIncl) || 0, setInclination: true,
        forcespeed: !!S.qzForce, looptimehr: Number(S.qzLoop) || 10,
        restMode: S.qzRest, walkSpeed: Number(S.qzWalk) || 5,
        fanspeed: Number(S.qzFan) || 0, overspeed: S.qzOverspeed, device: !!S.qzDevice
      };
    }

    function renderQZ() {
      const o = qzOpts();
      $('qz-walk').disabled = o.restMode !== 'walk';

      $('qz-rest-note').textContent = o.restMode === 'prescribed'
        ? 'Each session states whether its recovery must be jogged, may be walked, or may be stood — and the file follows that. This is the option that keeps the stimulus the plan intends.'
        : o.restMode === 'walk'
          ? 'Overrides the session. Where a recovery was specified as a jog, walking it changes the workout: the clearance between reps is part of the stimulus.'
          : 'Stopping the belt overrides the session and costs time at both ends while it slows and speeds up — on a one-minute recovery that is most of the recovery.';

      const warn = DX.qzWarnings(plan, planState(), zones, o).map((w) => w.text);
      if (o.step >= 0.5) warn.push('A ' + o.step + ' km/h increment rounds every pace to the nearest ' + Math.round(o.step * 100) / 100 + ' km/h, which at threshold is about ' + Math.round(3600 / (3600 / 240 - o.step) - 240) + ' s/km. The tiers in this plan are finer than that.');
      $('qz-warn').hidden = !warn.length;
      $('qz-warn').innerHTML = warn.map((t) => '<div>' + t + '</div>').join('');

      const s = previewSession();
      $('qz-prev').textContent = s ? DX.qzXML(s, zones, planState(), o) : '';
    }

    const openPanel = (id, render, fields) => {
      $('exp-ovl').hidden = true; syncFromState(fields); $(id).hidden = false; render();
    };
    $('exp-icu').onclick = () => openPanel('icu-ovl', renderICU, ICU_FIELDS);
    $('exp-qz').onclick = () => openPanel('qz-ovl', renderQZ, QZ_FIELDS);
    $('icu-close').onclick = () => { $('icu-ovl').hidden = true; };
    $('qz-close').onclick = () => { $('qz-ovl').hidden = true; };
    $('icu-ovl').onclick = (e) => { if (e.target === $('icu-ovl')) $('icu-ovl').hidden = true; };
    $('qz-ovl').onclick = (e) => { if (e.target === $('qz-ovl')) $('qz-ovl').hidden = true; };

    bindFields(ICU_FIELDS, renderICU);
    bindFields(QZ_FIELDS, renderQZ);

    $('icu-dl-text').onclick = () => {
      Ex.download('intervals-icu-workouts.md', 'text/markdown', DX.icuPlanText(plan, planState(), zones, icuOpts()));
      $('icu-ovl').hidden = true;
    };
    $('icu-dl-json').onclick = () => {
      Ex.download('intervals-icu-events.json', 'application/json', DX.icuBulkJSON(plan, planState(), zones, icuOpts()));
      $('icu-ovl').hidden = true;
    };
    $('qz-dl-zip').onclick = () => {
      const files = DX.qzFiles(plan, planState(), zones, qzOpts()).map((f) => ({ name: f.name, text: f.xml }));
      files.push({ name: 'README.txt', text: qzReadme(files.length) });
      DX.downloadZip('qdomyos-treadmill-plan.zip', files);
      $('qz-ovl').hidden = true;
    };
    $('qz-dl-one').onclick = () => {
      const f = DX.qzFiles(plan, planState(), zones, qzOpts())[0];
      if (f) Ex.download(f.name, 'application/xml', f.xml);
      $('qz-ovl').hidden = true;
    };

    function qzReadme(n) {
      const o = qzOpts();
      return ['Evergreen Run Planner — qdomyos-zwift treadmill programs',
        '',
        (n - 1) + ' sessions, one XML file each, named by week and date.',
        'Method: ' + plan.method.name,
        '',
        'Built for a belt with a top speed of ' + o.maxSpeed + ' km/h in ' + o.step + ' km/h steps,',
        'at ' + o.inclination + '% incline' + (o.forcespeed ? ', with the speed forced by qdomyos-zwift.' : ', with the speed shown but not forced.'),
        '',
        'Speeds are km/h, converted from the paces on the Zones tab. If you change',
        'your race result or pace model in the app, export again — these files hold',
        'fixed numbers and will not follow.',
        '',
        'Load a file by copying it into qdomyos-zwift\'s training-program folder and',
        'choosing it from the app.'].join('\n');
    }


    /* ---------- per-session export ---------- */

    function currentSession() {
      if (!modalCtx) return null;
      const w = plan.weeks[modalCtx.wi];
      const d = w && w.days.find((x) => x.iso === modalCtx.iso);
      return d ? { s: d.sessions[modalCtx.si], d, w } : null;
    }

    function sessionFileStem() {
      const c = currentSession();
      return c ? c.d.iso + '_' + DX.slug(c.s.title) : 'session';
    }

    /* Clipboard first: the intervals.icu workout builder is a paste target,
     * so a file would only be a detour. Falls back to a prompt where the
     * clipboard API is unavailable or refused. */
    function copyText(text, btn, label) {
      const done = () => {
        if (!btn) return;
        const was = btn.innerHTML;
        btn.innerHTML = '<strong>' + label + '</strong>';
        setTimeout(() => { btn.innerHTML = was; }, 1400);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, () => window.prompt('Copy the workout:', text));
      } else {
        window.prompt('Copy the workout:', text);
      }
    }

    function buildSessionMenu() {
      const c = currentSession();
      const menu = $('ovl-expmenu');
      if (!c) { menu.hidden = true; return; }
      const steps = (c.s.segments || []).filter((g) => g.phase !== 'LBL' && g.min > 0);
      const o = qzOpts();
      const warn = steps.some((g) => g.paceSec > 0 && 3600 / g.paceSec > o.maxSpeed + 1e-9);

      const item = (id, title, desc) => '<button type="button" data-act="' + id + '"><strong>' + title + '</strong><span class="d">' + desc + '</span></button>';
      let html = '';
      if (!steps.length) {
        html = '<div class="note">A rest day has nothing to export. Enjoy it.</div>';
      } else {
        html += item('copy-icu', 'Copy intervals.icu workout', 'Straight to the clipboard, ready to paste into the workout builder.');
        html += item('dl-icu', 'Download intervals.icu workout (.txt)', 'The same text as a file.');
        html += item('dl-qz', 'Download treadmill program (.xml)', 'For qdomyos-zwift, at ' + o.maxSpeed + ' km/h belt max' + (warn ? ' — this session has segments above that' : '') + '.');
        html += item('dl-ics', 'Add to calendar (.ics)', 'This one session, with its full structure in the description.');
        html += '<div class="sep"></div>';
        html += item('opt-icu', 'intervals.icu options…', 'Targets, ranges, and which steps carry them.');
        html += item('opt-qz', 'Treadmill options…', 'Belt speed, increment, incline and recovery handling.');
        html += '<div class="note">These use the same settings as the main export menu, so changing them here changes them everywhere.</div>';
      }
      menu.innerHTML = html;

      Array.prototype.forEach.call(menu.querySelectorAll('[data-act]'), (btn) => {
        btn.onclick = (e) => {
          e.stopPropagation();
          const cur = currentSession();
          if (!cur) return;
          const act = btn.getAttribute('data-act');
          const stem = sessionFileStem();
          if (act === 'copy-icu') {
            copyText(DX.icuWorkout(cur.s, zones, icuOpts()).description, btn, 'Copied');
            return;                                  // leave the menu open: copying is not navigation
          }
          if (act === 'dl-icu') {
            const wk = DX.icuWorkout(cur.s, zones, icuOpts());
            Ex.download(stem + '.txt', 'text/plain', wk.name + '\n\n' + wk.description);
          } else if (act === 'dl-qz') {
            Ex.download(stem + '.xml', 'application/xml', DX.qzXML(cur.s, zones, planState(), qzOpts()));
          } else if (act === 'dl-ics') {
            const one = { weeks: [{ index: cur.w.index, label: cur.w.label, load: cur.w.load, days: [{ iso: cur.d.iso, dow: cur.d.dow, role: cur.d.role, sessions: [cur.s] }] }], method: plan.method, totalWeeks: 1 };
            Ex.download(stem + '.ics', 'text/calendar', Ex.toICS(one, planState()));
          } else if (act === 'opt-icu') {
            menu.hidden = true; openPanel('icu-ovl', renderICU, ICU_FIELDS);
          } else if (act === 'opt-qz') {
            menu.hidden = true; openPanel('qz-ovl', renderQZ, QZ_FIELDS);
          }
          menu.hidden = true;
        };
      });
      menu.hidden = false;
    }

    $('ovl-export').onclick = (e) => {
      e.stopPropagation();
      if (!$('ovl-expmenu').hidden) { $('ovl-expmenu').hidden = true; return; }
      buildSessionMenu();
    };
    document.addEventListener('click', (e) => {
      const m = $('ovl-expmenu');
      if (!m.hidden && !m.contains(e.target) && e.target !== $('ovl-export')) m.hidden = true;
    });

    $('exp-print').onclick = () => { $('exp-ovl').hidden = true; setTimeout(() => window.print(), 120); };
    $('imp-json').onchange = (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      const fr = new FileReader();
      fr.onload = () => {
        try {
          const o = JSON.parse(fr.result);
          const st = o && o.state ? o.state : o;
          S = Object.assign({}, DEFAULTS, st);
          if (!Meth.BY_ID[S.methodId]) S.methodId = DEFAULTS.methodId;
          $('exp-ovl').hidden = true;
          render();
        } catch (err) { alert('That file could not be read as planner settings.'); }
      };
      fr.readAsText(f);
    };
  }

  function segHandler(id, attr, fn) {
    Array.prototype.forEach.call($(id).querySelectorAll('button'), (b) => {
      b.onclick = () => { fn(b.getAttribute('data-' + attr)); render(); };
    });
  }

  /* ---- go ---- */
  load();
  buildSidebar();
  bind();
  render();
})();
