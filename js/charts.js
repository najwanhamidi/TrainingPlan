// Zero-Dependency Inline SVG Analytics Charts

import { kmToDisplayDist } from './physiology.js';

const PHASE_COLORS = {
  normal: '#38bdf8',
  deload: '#94a3b8',
  taper: '#f59e0b',
  race: '#ef4444'
};

export function renderVolumeSvgChart(plan, unit = 'km') {
  const weeks = plan.weeks || [];
  if (weeks.length === 0) {
    return '<div class="empty-chart">No weeks to display.</div>';
  }

  const width = Math.max(680, weeks.length * 44 + 80);
  const height = 240;
  const padL = 48;
  const padR = 20;
  const padT = 22;
  const padB = 38;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const vals = weeks.map((w) => kmToDisplayDist(w.totalKm, unit));
  const maxVal = Math.max(20, Math.ceil(Math.max(...vals) * 1.15 / 10) * 10);
  const avgVal = kmToDisplayDist(plan.summary.avgWeeklyKm, unit);
  const avgY = padT + plotH - (avgVal / maxVal) * plotH;

  const slotW = plotW / weeks.length;
  const barW = Math.min(30, Math.max(10, slotW * 0.64));

  const gridSteps = 4;
  let gridLines = '';
  for (let i = 0; i <= gridSteps; i++) {
    const val = Math.round((maxVal / gridSteps) * i);
    const y = padT + plotH - (i / gridSteps) * plotH;
    gridLines += `
      <line x1="${padL}" y1="${y.toFixed(1)}" x2="${width - padR}" y2="${y.toFixed(1)}" stroke="currentColor" stroke-opacity="0.1" />
      <text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="10" fill="currentColor" opacity="0.65">${val}</text>
    `;
  }

  const bars = weeks.map((wk, idx) => {
    const dist = vals[idx];
    const barH = Math.max(2, (dist / maxVal) * plotH);
    const x = padL + idx * slotW + (slotW - barW) / 2;
    const y = padT + plotH - barH;
    const color = PHASE_COLORS[wk.phaseType] || PHASE_COLORS.normal;
    const showLabel = weeks.length <= 24 || idx % 2 === 0 || idx === weeks.length - 1;
    const minsH = (wk.totalMin / 60).toFixed(1);
    return `
      <g class="chart-bar-group">
        <title>Week ${wk.weekNumber} (${wk.phase}): ${dist.toFixed(1)} ${unit} (${minsH}h)</title>
        <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}" rx="4" fill="${color}" fill-opacity="0.88" />
        ${weeks.length <= 18 ? `<text x="${(x + barW / 2).toFixed(1)}" y="${(y - 5).toFixed(1)}" text-anchor="middle" font-size="9.5" fill="currentColor" opacity="0.85">${dist.toFixed(0)}</text>` : ''}
        ${showLabel ? `<text x="${(x + barW / 2).toFixed(1)}" y="${height - 14}" text-anchor="middle" font-size="10" fill="currentColor" opacity="0.7">W${wk.weekNumber}</text>` : ''}
      </g>
    `;
  }).join('');

  return `
    <svg viewBox="0 0 ${width} ${height}" class="analytics-svg" role="img" aria-label="Weekly Running Volume Chart">
      ${gridLines}
      <line x1="${padL}" y1="${avgY.toFixed(1)}" x2="${width - padR}" y2="${avgY.toFixed(1)}" stroke="#22c55e" stroke-dasharray="5,4" stroke-width="1.5" />
      <text x="${width - padR - 4}" y="${Math.max(12, avgY - 5).toFixed(1)}" text-anchor="end" font-size="10" fill="#22c55e" font-weight="600">Avg ${avgVal.toFixed(1)} ${unit}/wk</text>
      ${bars}
      <text x="14" y="${padT + plotH / 2}" text-anchor="middle" font-size="10" fill="currentColor" opacity="0.6" transform="rotate(-90, 14, ${padT + plotH / 2})">${unit.toUpperCase()} / WEEK</text>
    </svg>
  `;
}

export function renderIntensitySvgChart(plan) {
  const weeks = plan.weeks || [];
  if (weeks.length === 0) return '';

  const width = Math.max(680, weeks.length * 44 + 80);
  const height = 220;
  const padL = 48;
  const padR = 20;
  const padT = 18;
  const padB = 36;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const totals = weeks.map((w) => {
    const im = w.intensityMinutes;
    return im.z1 + im.z2_mp + im.z3_subT + im.z4_ceiling;
  });
  const maxMin = Math.max(60, Math.ceil(Math.max(...totals) * 1.12 / 60) * 60);

  const slotW = plotW / weeks.length;
  const barW = Math.min(30, Math.max(10, slotW * 0.64));

  let gridLines = '';
  for (let i = 0; i <= 4; i++) {
    const val = Math.round((maxMin / 4) * i);
    const y = padT + plotH - (i / 4) * plotH;
    gridLines += `
      <line x1="${padL}" y1="${y.toFixed(1)}" x2="${width - padR}" y2="${y.toFixed(1)}" stroke="currentColor" stroke-opacity="0.1" />
      <text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="10" fill="currentColor" opacity="0.65">${val}m</text>
    `;
  }

  const stackColors = [
    { key: 'z1', color: '#22c55e', label: 'Easy Z1' },
    { key: 'z2_mp', color: '#3b82f6', label: 'Steady/MP' },
    { key: 'z3_subT', color: '#f59e0b', label: 'Sub-T' },
    { key: 'z4_ceiling', color: '#a855f7', label: 'Ceiling/VO2' }
  ];

  const bars = weeks.map((wk, idx) => {
    const x = padL + idx * slotW + (slotW - barW) / 2;
    let curY = padT + plotH;
    const im = wk.intensityMinutes;
    const showLabel = weeks.length <= 24 || idx % 2 === 0 || idx === weeks.length - 1;

    const segs = stackColors.map((sc) => {
      const v = im[sc.key] || 0;
      if (v <= 0) return '';
      const h = (v / maxMin) * plotH;
      curY -= h;
      return `<rect x="${x.toFixed(1)}" y="${curY.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" fill="${sc.color}" fill-opacity="0.9" />`;
    }).join('');

    return `
      <g>
        <title>W${wk.weekNumber}: Easy ${im.z1}m | MP/Steady ${im.z2_mp}m | Sub-T ${im.z3_subT}m | Ceiling ${im.z4_ceiling}m</title>
        ${segs}
        ${showLabel ? `<text x="${(x + barW / 2).toFixed(1)}" y="${height - 12}" text-anchor="middle" font-size="10" fill="currentColor" opacity="0.7">W${wk.weekNumber}</text>` : ''}
      </g>
    `;
  }).join('');

  return `
    <svg viewBox="0 0 ${width} ${height}" class="analytics-svg" role="img" aria-label="Weekly Intensity Distribution Chart">
      ${gridLines}
      ${bars}
    </svg>
  `;
}
