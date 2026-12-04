/* Shared helpers: units, time/pace formatting, dates. No DOM, usable in Node. */
(function (root) {
  'use strict';

  const MILE = 1609.344;
  const MARATHON = 42195;
  const HALF = 21097.5;
  const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const avg = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
  const round1 = (v) => Math.round(v * 10) / 10;
  const uniq = (a) => Array.from(new Set(a));

  /* ---- time ---- */
  function fmtClock(sec) {
    if (sec == null || !isFinite(sec)) return '–';
    sec = Math.round(sec);
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return (h ? h + ':' + String(m).padStart(2, '0') : String(m)) + ':' + String(s).padStart(2, '0');
  }

  function fmtClockDec(sec) {
    if (sec == null || !isFinite(sec)) return '–';
    const m = Math.floor(sec / 60);
    const s = sec - m * 60;
    return (m ? m + ':' + (s < 10 ? '0' : '') : '') + s.toFixed(1);
  }

  function parseClock(str) {
    if (str == null) return null;
    const parts = String(str).trim().split(':').map(Number);
    if (parts.some((n) => !isFinite(n))) return null;
    if (parts.length === 1) return parts[0];
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }

  function fmtDuration(min) {
    if (min == null || !isFinite(min)) return '–';
    const m = Math.round(min);
    if (m < 60) return m + ' min';
    const h = Math.floor(m / 60);
    const r = m % 60;
    return r ? h + 'h ' + String(r).padStart(2, '0') + 'm' : h + 'h';
  }

  /* ---- pace (always stored as seconds per km) ---- */
  function paceIn(secPerKm, unit) {
    return unit === 'mi' ? secPerKm * MILE / 1000 : secPerKm;
  }
  function fmtPace(secPerKm, unit, withUnit) {
    if (secPerKm == null || !isFinite(secPerKm)) return '–';
    const v = paceIn(secPerKm, unit);
    const m = Math.floor(v / 60);
    const s = Math.round(v - m * 60);
    const str = (s === 60 ? m + 1 + ':00' : m + ':' + String(s).padStart(2, '0'));
    return withUnit ? str + '/' + (unit === 'mi' ? 'mi' : 'km') : str;
  }
  function fmtPaceRange(range, unit, withUnit) {
    if (!range) return '–';
    const [a, b] = Array.isArray(range) ? range : [range.fast, range.slow];
    if (a == null && b == null) return '–';
    if (a == null) return '≤ ' + fmtPace(b, unit, withUnit);
    if (b == null) return '≥ ' + fmtPace(a, unit, withUnit);
    if (Math.abs(a - b) < 0.6) return fmtPace(a, unit, withUnit);
    return fmtPace(a, unit, false) + '–' + fmtPace(b, unit, withUnit);
  }
  function fmtSpeed(mps) {
    if (mps == null || !isFinite(mps)) return '–';
    return (mps * 3.6).toFixed(2) + ' km/h';
  }

  function fmtDistance(km, unit) {
    if (km == null || !isFinite(km)) return '–';
    if (unit === 'mi') return (km / 1.609344).toFixed(1) + ' mi';
    return (km >= 10 ? km.toFixed(0) : km.toFixed(1)) + ' km';
  }
  function fmtRepDistance(metres, unit) {
    if (unit === 'mi') {
      const mi = metres / MILE;
      if (Math.abs(mi - Math.round(mi)) < 0.03 && mi >= 1) return Math.round(mi) + ' mi';
      if (metres < 500) return Math.round(metres) + ' m';
      return mi.toFixed(2) + ' mi';
    }
    if (Math.abs(metres - MILE) < 10) return '1 mile';
    return metres >= 1000 ? round1(metres / 1000) + ' km' : Math.round(metres) + ' m';
  }

  function fmtHrRange(zone, showCap) {
    if (!zone) return '–';
    if (zone.min == null && zone.max == null) return '–';
    const base = zone.min == null ? '≤ ' + zone.max : zone.max == null ? '≥ ' + zone.min : zone.min + '–' + zone.max;
    if (showCap && zone.cap && zone.cap > (zone.max || 0)) return base + ' bpm (cap ' + zone.cap + ')';
    return base + ' bpm';
  }

  /* ---- dates (local, no timezone drift) ---- */
  function todayISO() {
    const n = new Date();
    return isoOf(n.getFullYear(), n.getMonth() + 1, n.getDate());
  }
  function isoOf(y, m, d) {
    return y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  }
  function parseISO(iso) {
    const [y, m, d] = String(iso).split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0);
  }
  function addDays(iso, delta) {
    const dt = parseISO(iso);
    dt.setDate(dt.getDate() + delta);
    return isoOf(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
  }
  function dayOfWeek(iso) {
    return parseISO(iso).getDay();
  }
  function diffDays(isoA, isoB) {
    return Math.round((parseISO(isoB) - parseISO(isoA)) / 86400000);
  }
  function fmtDate(iso, style) {
    const dt = parseISO(iso);
    const mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][dt.getMonth()];
    if (style === 'short') return dt.getDate() + ' ' + mon;
    if (style === 'day') return DAY_SHORT[dt.getDay()] + ' ' + dt.getDate() + ' ' + mon;
    return DAY_SHORT[dt.getDay()] + ', ' + dt.getDate() + ' ' + mon + ' ' + dt.getFullYear();
  }
  /* Monday-start week index */
  function weekStart(iso) {
    const dow = dayOfWeek(iso);
    return addDays(iso, dow === 0 ? -6 : 1 - dow);
  }

  function slug(s) {
    return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  const API = {
    MILE, MARATHON, HALF, DAY_NAMES, DAY_SHORT,
    clamp, avg, round1, uniq,
    fmtClock, fmtClockDec, parseClock, fmtDuration,
    paceIn, fmtPace, fmtPaceRange, fmtSpeed, fmtDistance, fmtRepDistance, fmtHrRange,
    todayISO, isoOf, parseISO, addDays, dayOfWeek, diffDays, fmtDate, weekStart,
    slug, esc
  };
  root.U = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
