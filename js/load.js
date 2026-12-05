/* Training load.
 *
 * Every segment the library produces already carries a pace and a duration,
 * and the zone engine already knows threshold pace — so a running training
 * stress score can be computed with no extra input from the runner and no
 * heart-rate data at all.
 *
 *   intensity factor  IF   = threshold speed / segment speed
 *                          = threshold pace ÷ segment pace
 *   session load      rTSS = hours × IF² × 100
 *
 * An hour at threshold is 100 by definition, which makes the numbers easy to
 * reason about: a typical 62-minute sub-threshold single lands around 80.
 *
 * On ACWR: the acute:chronic workload ratio is reported here as a descriptive
 * ramp measure only. Its use as an injury-risk predictor has been seriously
 * challenged on methodological grounds — mathematical coupling between the
 * numerator and denominator producing spurious correlation — so this app
 * shows the ramp and declines to make a risk claim from it.
 */
(function (root) {
  'use strict';
  const U = root.U;

  /* A sprint segment should not dominate a session's score, so the intensity
   * factor is capped. 1.6 corresponds to roughly 3 km race pace for a runner
   * whose threshold is an hour effort. */
  const IF_CAP = 1.6;

  function sessionLoad(session, thresholdPace) {
    if (!session || !session.segments || !thresholdPace) return 0;
    let tss = 0;
    session.segments.forEach((s) => {
      if (!s.min || !s.paceSec || s.paceSec <= 0) return;
      const inten = Math.min(IF_CAP, thresholdPace / s.paceSec);
      tss += (s.min / 60) * inten * inten * 100;
    });
    return Math.round(tss);
  }

  /* The share of a session's load produced above the easy band — the part
   * that actually needs recovering from. */
  function qualityLoad(session, thresholdPace) {
    if (!session || !session.segments || !thresholdPace) return 0;
    let tss = 0;
    session.segments.forEach((s) => {
      if (!s.min || !s.paceSec || s.paceSec <= 0) return;
      const bucket = (root.Library.BUCKET || {})[s.zone] || 'easy';
      if (bucket === 'easy') return;
      const inten = Math.min(IF_CAP, thresholdPace / s.paceSec);
      tss += (s.min / 60) * inten * inten * 100;
    });
    return Math.round(tss);
  }

  /* Foster's monotony: the mean daily load divided by its standard deviation
   * across the week. High monotony with a high weekly load — "strain" — is the
   * classic signature of a week that is hard without ever being varied, which
   * is exactly the failure a repeating microcycle can drift into. */
  function monotonyOf(dailyLoads) {
    const days = dailyLoads.slice();
    while (days.length < 7) days.push(0);
    const mean = U.avg(days);
    if (!mean) return { monotony: 0, strain: 0, mean: 0, sd: 0 };
    const variance = days.reduce((a, d) => a + (d - mean) * (d - mean), 0) / days.length;
    const sd = Math.sqrt(variance);
    /* A perfectly flat week has no spread at all, which is the most monotonous
     * a week can be — not the least. Guard the division and cap the result, so
     * the number stays readable instead of running off to infinity. */
    const MONOTONY_CAP = 6;
    const monotony = sd > 0.01 ? Math.min(MONOTONY_CAP, mean / sd) : (mean > 0 ? MONOTONY_CAP : 0);
    return {
      monotony: U.round1(monotony),
      strain: Math.round(days.reduce((a, d) => a + d, 0) * monotony),
      mean: Math.round(mean), sd: Math.round(sd)
    };
  }

  /* Exponentially weighted moving averages over daily load.
   * 42 days for chronic fitness, 7 for acute fatigue. */
  function ewma(series, days) {
    const lambda = 2 / (days + 1);
    let acc = null;
    return series.map((v) => {
      acc = acc == null ? v : acc + lambda * (v - acc);
      return acc;
    });
  }

  /* Build the full load picture for a plan. */
  function analyse(weeks, thresholdPace) {
    if (!thresholdPace) return null;

    const daily = [];
    const perWeek = weeks.map((w) => {
      const dayLoads = [];
      let ql = 0;
      let hardSessions = 0;
      w.days.forEach((d) => {
        let dl = 0;
        d.sessions.forEach((s) => {
          const l = sessionLoad(s, thresholdPace);
          s.load = l;
          s.qualityLoad = qualityLoad(s, thresholdPace);
          dl += l;
          ql += s.qualityLoad;
          if (s.quality > 0 || (s.split && s.split.hard > 4)) hardSessions++;
        });
        d.load = dl;
        dayLoads.push(dl);
        daily.push(dl);
      });
      const total = dayLoads.reduce((a, v) => a + v, 0);
      const mono = monotonyOf(dayLoads);
      return {
        index: w.index, startISO: w.startISO,
        load: Math.round(total), qualityLoad: Math.round(ql),
        qualityShare: total ? ql / total * 100 : 0,
        hardSessions: hardSessions,
        monotony: mono.monotony, strain: mono.strain,
        dayLoads: dayLoads.map(Math.round)
      };
    });

    const chronicSeries = ewma(daily, 42);
    const acuteSeries = ewma(daily, 7);
    perWeek.forEach((w, i) => {
      const endIdx = (i + 1) * 7 - 1;
      w.chronic = Math.round(chronicSeries[endIdx] * 7);   // expressed as a weekly figure
      w.acute = Math.round(acuteSeries[endIdx] * 7);
      w.ratio = w.chronic ? U.round1(w.acute / w.chronic) : null;
      w.ramp = i > 0 && perWeek[i - 1].load
        ? U.round1((w.load - perWeek[i - 1].load) / perWeek[i - 1].load * 100)
        : null;
    });

    const loads = perWeek.map((w) => w.load);
    return {
      perWeek,
      total: loads.reduce((a, v) => a + v, 0),
      avg: Math.round(U.avg(loads)),
      peak: Math.max.apply(null, loads),
      thresholdPace
    };
  }

  /* Interpretive flags. Deliberately conservative, and worded as observations
   * rather than predictions. */
  function flags(load, summary, state) {
    const out = [];
    if (!load) return out;
    const pw = load.perWeek;

    // sustained ramp
    let run = 0, worst = 0;
    pw.forEach((w) => {
      if (w.ramp != null && w.ramp > 10) { run++; worst = Math.max(worst, run); } else run = 0;
    });
    if (worst >= 3) {
      out.push({ level: 'warn', text: 'Training load climbs more than 10% a week for ' + worst + ' weeks running. That is a steep ramp to hold; consider a gentler progression setting or an extra deload.' });
    }

    // monotony and strain
    const highMono = pw.filter((w) => w.monotony >= 2.0 && w.load > load.avg * 0.9);
    if (highMono.length >= Math.max(2, pw.length * 0.4)) {
      out.push({ level: 'info', text: 'Weekly monotony sits at or above 2.0 in ' + highMono.length + ' weeks — the days are all much the same size. Foster’s work links high monotony combined with high load to poor adaptation; making the easy days easier and the hard days harder would lower it without changing the total.' });
    }

    // hard sessions against the volume that has to support them
    const avgKm = summary.avgKm || 0;
    const avgHard = U.avg(pw.map((w) => w.hardSessions));
    if (avgKm > 10) {
      const supported = avgKm / 27;    // roughly one quality session per 25-30 km
      if (avgHard > supported + 0.6) {
        out.push({
          level: 'warn',
          text: 'About ' + avgHard.toFixed(1) + ' quality sessions a week on ' + Math.round(avgKm) +
            ' km. As a rough guide the aerobic volume supports around one quality session per 25–30 km, so roughly ' +
            Math.round(supported) + ' here. Either drop a session or raise the easy volume underneath them.'
        });
      }
    }

    // quality share
    const qs = U.avg(pw.map((w) => w.qualityShare));
    if (qs > 45) {
      out.push({ level: 'warn', text: Math.round(qs) + '% of the training load comes from quality work. Above roughly 40–45% the easy running is no longer doing its job of carrying the week.' });
    }
    return out;
  }

  const API = { IF_CAP, sessionLoad, qualityLoad, monotonyOf, ewma, analyse, flags };
  root.Load = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
