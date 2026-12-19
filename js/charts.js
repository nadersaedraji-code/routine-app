/* Chart.js setup + chart builders. Global `Chart` comes from vendor/chart.umd.min.js */
/* global Chart */

import {
  axisToClock,
  minToTime,
  clockToAxis,
  timeToMin,
  fmtDate,
  round2,
} from './ui.js?v=20261219130849';

const FONT =
  '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, sans-serif';

const ACCENT = '#3E6B8F';
const ACCENT_HI = '#6290B5';
const BRAND = '#1F6356';
const GREEN = '#358E64';
const ORANGE = '#C48D4A';
const PURPLE = '#756091';
const RED = '#B85442';
const MUTED = '#6E7F79';
const SURFACE = 'rgba(255,255,255,0.98)';
const BORDER = 'rgba(20,38,32,0.1)';
const GRID = 'rgba(20,38,32,0.065)';

const registry = [];
const ink = (name, fallback) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;

export function initCharts() {
  if (typeof Chart === 'undefined') return;
  Chart.defaults.font.family = FONT;
  Chart.defaults.font.size = 10.5;
  Chart.defaults.color = ink('--muted', MUTED);
  Chart.defaults.borderColor = ink('--border', BORDER);
  Chart.defaults.plugins.legend.display = true;
  Chart.defaults.plugins.legend.position = 'bottom';
  Chart.defaults.plugins.legend.align = 'start';
  Chart.defaults.plugins.legend.labels.usePointStyle = true;
  Chart.defaults.plugins.legend.labels.pointStyle = 'circle';
  Chart.defaults.plugins.legend.labels.boxWidth = 6;
  Chart.defaults.plugins.legend.labels.boxHeight = 6;
  Chart.defaults.plugins.legend.labels.padding = 12;
  Chart.defaults.plugins.legend.labels.color = ink('--muted', MUTED);
  Chart.defaults.plugins.tooltip.backgroundColor = ink('--surface', SURFACE);
  Chart.defaults.plugins.tooltip.borderColor = ink('--border-strong', BORDER);
  Chart.defaults.plugins.tooltip.borderWidth = 1;
  Chart.defaults.plugins.tooltip.titleColor = ink('--text', '#1C1C1E');
  Chart.defaults.plugins.tooltip.bodyColor = ink('--muted', '#6C6C70');
  Chart.defaults.plugins.tooltip.padding = 12;
  Chart.defaults.plugins.tooltip.cornerRadius = 12;
  Chart.defaults.plugins.tooltip.displayColors = true;
  Chart.defaults.plugins.tooltip.boxPadding = 4;
  Chart.defaults.maintainAspectRatio = false;
}

export function destroyCharts() {
  while (registry.length) {
    const chart = registry.pop();
    try {
      chart.destroy();
    } catch (_) {
      /* already gone */
    }
  }
}

function mount(canvas, config) {
  if (!canvas) return null;
  const context = typeof Chart === 'undefined' ? null : canvas.getContext('2d');
  const frame = canvas.parentElement;
  if (!context) {
    const message = document.createElement('p');
    message.className = 'small muted chart-unavailable';
    message.textContent = 'The chart couldn’t load. Your entries are still in the history below.';
    canvas.replaceWith(message);
    return null;
  }

  // Measure the chart's frame rather than letting canvas sizing feed back into it.
  // New logs replace this canvas; draw its replacement immediately instead of animating from blank.
  canvas.width = Math.max(1, frame.clientWidth);
  canvas.height = Math.max(1, frame.clientHeight);
  let observer;
  const chart = new Chart(context, {
    ...config,
    options: { ...config.options, responsive: false, animation: false },
    plugins: [
      ...(config.plugins || []),
      { id: 'chartFrame', afterDestroy: () => observer?.disconnect() },
    ],
  });
  if (typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(() => {
      const { clientWidth, clientHeight } = frame;
      if (!clientWidth || !clientHeight) return;
      if (chart.width === clientWidth && chart.height === clientHeight) return;
      chart.resize(clientWidth, clientHeight);
      chart.update('none');
    });
    observer.observe(frame);
  }
  registry.push(chart);
  return chart;
}

function baseScales(extra = {}) {
  return {
    x: {
      grid: { display: false },
      border: { display: false },
      ticks: {
        maxRotation: 0,
        autoSkip: true,
        maxTicksLimit: 7,
        padding: 6,
        font: { size: 10 },
      },
      ...(extra.x || {}),
    },
    y: {
      grid: { color: ink('--chart-grid', GRID), drawTicks: false },
      border: { display: false },
      ticks: { padding: 8, maxTicksLimit: 5, font: { size: 10 } },
      ...(extra.y || {}),
    },
  };
}

/* ---------------- Sleep ---------------- */
export function sleepChart(canvas, { dates, wake, bed, wakeTarget, bedTarget }) {
  const targetWake = timeToMin(wakeTarget);
  const targetBed = timeToMin(bedTarget);
  const tw = targetWake == null ? null : clockToAxis(targetWake);
  const tb = targetBed == null ? null : clockToAxis(targetBed);

  const all = [...wake, ...bed].filter((v) => v != null);
  if (tw != null) all.push(tw);
  if (tb != null) all.push(tb);
  let lo = 240;
  let hi = 900;
  if (all.length) {
    lo = Math.min(...all) - 30;
    hi = Math.max(...all) + 30;
    if (hi - lo < 120) {
      const mid = (hi + lo) / 2;
      lo = mid - 60;
      hi = mid + 60;
    }
    lo = Math.floor(lo / 30) * 30;
    hi = Math.ceil(hi / 30) * 30;
  }

  const clockTick = (v) => minToTime(axisToClock(v));

  return mount(canvas, {
    type: 'line',
    data: {
      labels: dates.map((d) => fmtDate(d, 'short')),
      datasets: [
        {
          label: 'Wake',
          data: wake,
          borderColor: ink('--chart-accent', ACCENT),
          backgroundColor: ink('--chart-accent', ACCENT),
          borderWidth: 2.4,
          pointRadius: 3.5,
          pointHitRadius: 11,
          pointHoverRadius: 5,
          pointBackgroundColor: ink('--chart-accent', ACCENT),
          tension: 0.35,
          spanGaps: true,
          order: 1,
        },
        {
          label: 'Bed',
          data: bed,
          borderColor: ink('--purple', PURPLE),
          backgroundColor: ink('--purple', PURPLE),
          borderWidth: 2.4,
          pointRadius: 3.5,
          pointHitRadius: 11,
          pointHoverRadius: 5,
          pointBackgroundColor: ink('--purple', PURPLE),
          tension: 0.35,
          spanGaps: true,
          order: 2,
        },
        {
          label: 'Wake goal',
          data: dates.map(() => tw),
          borderColor: ink('--chart-goal', 'rgba(60,60,67,0.32)'),
          borderDash: [5, 5],
          borderWidth: 1.4,
          pointRadius: 0,
          pointHitRadius: 0,
          pointHoverRadius: 0,
          tension: 0,
          order: 0,
        },
        {
          label: 'Bed goal',
          data: dates.map(() => tb),
          borderColor: ink('--chart-bed-goal', 'rgba(94,92,230,0.42)'),
          borderDash: [5, 5],
          borderWidth: 1.4,
          pointRadius: 0,
          pointHitRadius: 0,
          pointHoverRadius: 0,
          tension: 0,
          order: 0,
        },
      ],
    },
    options: {
      responsive: true,
      animation: false,
      interaction: { mode: 'nearest', axis: 'xy', intersect: true },
      layout: { padding: { top: 27, right: 8 } },
      scales: baseScales({
        x: {
          offset: true,
        },
        y: {
          suggestedMin: lo,
          suggestedMax: hi,
          ticks: {
            callback: clockTick,
            padding: 8,
            maxTicksLimit: 6,
            font: { size: 10 },
          },
        },
      }),
      plugins: {
        legend: { labels: { filter: (item) => !item.text.includes('goal') } },
        tooltip: { enabled: false },
      },
    },
  });
}

/* ---------------- Exercise ---------------- */
function shortLabels(logs) {
  return logs.map((l) => fmtDate(l.date, 'short'));
}

function areaFill(canvas, hex) {
  try {
    const ctx = canvas.getContext('2d');
    const gradient = ctx.createLinearGradient(0, 0, 0, 260);
    gradient.addColorStop(0, hex);
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    return gradient;
  } catch (_) {
    return 'rgba(31,99,86,0.08)';
  }
}

export function exerciseChart(canvas, { exercise, logs }) {
  if (!logs.length) return null;
  const labels = shortLabels(logs);

  if (exercise.kind === 'strength') {
    const top = logs.map((log) => {
      const weights = (log.sets || []).map((s) => Number(s.weight) || 0);
      return weights.length ? Math.max(...weights) : 0;
    });
    const volume = logs.map((log) =>
      round2((log.sets || []).reduce((a, s) => a + (Number(s.reps) || 0) * (Number(s.weight) || 0), 0))
    );
    return mount(canvas, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            type: 'bar',
            label: 'Volume (kg)',
            data: volume,
            yAxisID: 'y1',
            backgroundColor: 'rgba(36,103,95,0.13)',
            hoverBackgroundColor: 'rgba(36,103,95,0.24)',
            borderRadius: 5,
            borderSkipped: false,
            barPercentage: 0.6,
            categoryPercentage: 0.75,
            order: 3,
          },
          {
            type: 'line',
            label: 'Top set (kg)',
            data: top,
            yAxisID: 'y',
            borderColor: BRAND,
            backgroundColor: BRAND,
            borderWidth: 2.4,
            pointRadius: 3,
            pointHoverRadius: 5.5,
            pointBackgroundColor: BRAND,
            tension: 0.3,
            order: 1,
          },
        ],
      },
      options: {
        responsive: true,
        interaction: { mode: 'index', intersect: false },
        scales: {
          ...baseScales(),
          y: {
            position: 'left',
            grid: { color: GRID, drawTicks: false },
            border: { display: false },
            ticks: { padding: 8, maxTicksLimit: 5, font: { size: 10 } },
            title: { display: false },
          },
          y1: {
            position: 'right',
            grid: { display: false },
            border: { display: false },
            ticks: {
              padding: 8,
              maxTicksLimit: 4,
              font: { size: 9.5 },
              color: MUTED,
            },
          },
        },
        plugins: {
          tooltip: {
            callbacks: {
              label: (ctx) =>
                ctx.dataset.yAxisID === 'y1'
                  ? `Volume: ${ctx.parsed.y} kg`
                  : `Top set: ${ctx.parsed.y} kg`,
            },
          },
        },
      },
    });
  }

  if (exercise.kind === 'cardio') {
    const distance = logs.map((l) => Number(l.distanceKm) || 0);
    const pace = logs.map((l) => {
      const d = Number(l.distanceKm) || 0;
      const m = Number(l.durationMin) || 0;
      return d > 0 && m > 0 ? round2(m / d) : null;
    });
    const hasDistance = distance.some((d) => d > 0);
    const hasPace = pace.some((p) => p != null);

    const datasets = [];
    if (hasDistance) {
      datasets.push({
        type: 'bar',
        label: 'Distance (km)',
        data: distance,
        backgroundColor: 'rgba(196,141,74,0.28)',
        hoverBackgroundColor: 'rgba(196,141,74,0.46)',
        borderRadius: 6,
        borderSkipped: false,
        barPercentage: 0.55,
        categoryPercentage: 0.72,
        yAxisID: 'y',
        order: 3,
      });
    }
    if (hasPace) {
      datasets.push({
        type: 'line',
        label: 'Pace (min/km)',
        data: pace,
        borderColor: BRAND,
        backgroundColor: BRAND,
        borderWidth: 2.2,
        pointRadius: 3,
        pointHoverRadius: 5,
        tension: 0.3,
        spanGaps: true,
        yAxisID: hasDistance ? 'y1' : 'y',
        order: 1,
      });
    }
    if (!datasets.length) {
      datasets.push({
        type: 'line',
        label: 'Duration (min)',
        data: logs.map((l) => Number(l.durationMin) || 0),
        borderColor: BRAND,
        backgroundColor: BRAND,
        borderWidth: 2.4,
        pointRadius: 3,
        tension: 0.3,
        yAxisID: 'y',
      });
    }

    const scales = baseScales();
    if (hasDistance && hasPace) {
      scales.y1 = {
        position: 'right',
        reverse: true,
        grid: { display: false },
        border: { display: false },
        ticks: { padding: 8, maxTicksLimit: 4, font: { size: 9.5 }, color: MUTED },
      };
    }
    return mount(canvas, {
      type: hasDistance ? 'bar' : 'line',
      data: { labels, datasets },
      options: {
        responsive: true,
        interaction: { mode: 'index', intersect: false },
        scales,
        plugins: {
          tooltip: {
            callbacks: {
              label: (ctx) => {
                if (ctx.dataset.label.startsWith('Pace')) {
                  const v = ctx.parsed.y;
                  if (v == null) return 'Pace: —';
                  const mins = Math.floor(v);
                  const secs = Math.round((v - mins) * 60);
                  return `Pace: ${mins}:${String(secs).padStart(2, '0')} /km`;
                }
                return `${ctx.dataset.label}: ${ctx.parsed.y}`;
              },
            },
          },
        },
      },
    });
  }

  // hold / default: duration
  return mount(canvas, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: 'Duration (min)',
          data: logs.map((l) => Number(l.durationMin) || 0),
          borderColor: ink('--purple', PURPLE),
          backgroundColor: areaFill(canvas, 'rgba(117,96,145,0.16)'),
          fill: true,
          borderWidth: 2.6,
          pointRadius: 3.5,
          pointHoverRadius: 6,
          pointBackgroundColor: ink('--purple', PURPLE),
          tension: 0.32,
        },
      ],
    },
    options: {
      responsive: true,
      interaction: { mode: 'index', intersect: false },
      scales: baseScales(),
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: (ctx) => `${ctx.parsed.y} min` } },
      },
    },
  });
}

/* ---------------- Body weight ---------------- */
export function weightChart(canvas, { points, goal }) {
  const dayMs = 86400000;
  const dateAt = (day) => new Date(day * dayMs).toISOString().slice(0, 10);
  const readings = points.map(({ date, weight }) => ({ x: Date.parse(date) / dayMs, y: weight }));
  const dayPadding = Math.max(1, Math.round((readings.at(-1).x - readings[0].x) * .025));
  const values = points.map((point) => point.weight);
  const all = goal > 0 ? [...values, goal] : values;
  const low = Math.floor(Math.min(...all) - 1);
  const high = Math.ceil(Math.max(...all) + 1);
  const datasets = [
    {
      label: 'Weight',
      data: readings,
      borderColor: ink('--chart-brand', '#24675F'),
      backgroundColor: areaFill(canvas, 'rgba(36,103,95,0.18)'),
      fill: true,
      borderWidth: 2.6,
      pointRadius: (ctx) => ctx.dataIndex === points.length - 1 ? 5 : points.length > 60 ? 0 : 3,
      pointHoverRadius: 6,
      pointBackgroundColor: ink('--chart-brand', '#24675F'),
      pointBorderColor: ink('--surface', '#ffffff'),
      pointBorderWidth: 1.5,
      cubicInterpolationMode: 'monotone',
    },
  ];
  return mount(canvas, {
    type: 'line',
    data: { datasets },
    plugins: [{
      id: 'weightGoalLine',
      afterDatasetsDraw({ ctx, scales, chartArea }) {
        if (!(goal > 0)) return;
        const y = scales.y.getPixelForValue(goal);
        if (y < chartArea.top || y > chartArea.bottom) return;
        ctx.save();
        ctx.setLineDash([5, 5]);
        ctx.strokeStyle = ink('--chart-weight-goal', '#a67a37');
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(chartArea.left, y);
        ctx.lineTo(chartArea.right, y);
        ctx.stroke();
        ctx.restore();
      },
    }],
    options: {
      responsive: true,
      interaction: { mode: 'nearest', axis: 'x', intersect: false },
      scales: baseScales({
        x: {
          type: 'linear',
          min: readings[0].x - dayPadding,
          max: readings.at(-1).x + dayPadding,
          ticks: {
            color: ink('--muted', '#596860'),
            precision: 0,
            maxTicksLimit: 6,
            maxRotation: 0,
            padding: 9,
            callback: (value) => readings.length === 1 && value !== readings[0].x ? '' : fmtDate(dateAt(value), 'short'),
          },
        },
        y: {
          suggestedMin: low,
          suggestedMax: high,
          ticks: {
            precision: 2,
            padding: 8,
            maxTicksLimit: 6,
            color: ink('--muted', '#596860'),
            font: { size: 10 },
            callback: (value) => `${value}`,
          },
        },
      }),
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            title: ([entry]) => fmtDate(dateAt(entry.parsed.x), 'full'),
            label: (ctx) =>
              `${ctx.dataset.label}: ${Number(Number(ctx.parsed.y).toFixed(2))} kg`,
          },
        },
      },
    },
  });
}

/* ---------------- Mobility — stretch + core ---------------- */
export function mobilityChart(canvas, { weeks }) {
  const peak = Math.max(1, ...weeks.flatMap((w) => [w.stretch, w.core]));
  return mount(canvas, {
    type: 'bar',
    data: {
      labels: weeks.map((w) => `W${w.week}`),
      datasets: [
        {
          label: 'Stretch',
          data: weeks.map((w) => w.stretch),
          backgroundColor: 'rgba(62,138,104,0.82)',
          hoverBackgroundColor: 'rgba(46,118,86,0.96)',
          borderRadius: 7,
          borderSkipped: false,
          barPercentage: weeks.length === 1 ? 0.78 : 0.7,
          categoryPercentage: weeks.length === 1 ? 0.22 : 0.56,
          maxBarThickness: 32,
        },
        {
          label: 'Core',
          data: weeks.map((w) => w.core),
          backgroundColor: 'rgba(196,149,72,0.85)',
          hoverBackgroundColor: 'rgba(176,128,54,0.98)',
          borderRadius: 7,
          borderSkipped: false,
          barPercentage: weeks.length === 1 ? 0.78 : 0.7,
          categoryPercentage: weeks.length === 1 ? 0.22 : 0.56,
          maxBarThickness: 32,
        },
      ],
    },
    options: {
      responsive: true,
      interaction: { mode: 'index', intersect: false },
      scales: baseScales({
        y: {
          beginAtZero: true,
          suggestedMax: peak + 1,
          ticks: { precision: 0, padding: 8, maxTicksLimit: 5, font: { size: 10 } },
        },
      }),
      plugins: {
        tooltip: {
          callbacks: {
            label: (ctx) =>
              `${ctx.dataset.label}: ${ctx.parsed.y} session${ctx.parsed.y === 1 ? '' : 's'}`,
          },
        },
      },
    },
  });
}

/* ---------------- Stretching (single track, legacy) ---------------- */
export function stretchChart(canvas, { weeks, target }) {
  return mount(canvas, {
    type: 'bar',
    data: {
      labels: weeks.map((w) => `W${w.week}`),
      datasets: [
        {
          type: 'bar',
          label: 'Sessions',
          data: weeks.map((w) => w.count),
          backgroundColor: weeks.map((w) =>
            w.count >= target ? 'rgba(52,199,89,0.72)' : 'rgba(36,103,95,0.24)'
          ),
          hoverBackgroundColor: weeks.map((w) =>
            w.count >= target ? 'rgba(52,199,89,0.9)' : 'rgba(36,103,95,0.45)'
          ),
          borderRadius: 7,
          borderSkipped: false,
          barPercentage: 0.55,
          categoryPercentage: 0.75,
          maxBarThickness: 42,
          order: 2,
        },
        {
          type: 'line',
          label: 'Target',
          data: weeks.map(() => target),
          borderColor: 'rgba(60,60,67,0.35)',
          borderDash: [5, 5],
          borderWidth: 1.4,
          pointRadius: 0,
          pointHoverRadius: 0,
          order: 1,
        },
      ],
    },
    options: {
      responsive: true,
      scales: baseScales({
        y: {
          beginAtZero: true,
          suggestedMax: Math.max(target, ...weeks.map((w) => w.count), 1) + 1,
          ticks: { precision: 0, padding: 8, maxTicksLimit: 5, font: { size: 10 } },
        },
      }),
      plugins: {
        tooltip: {
          callbacks: {
            label: (ctx) =>
              ctx.dataset.label === 'Target'
                ? `Target: ${target}/week`
                : `${ctx.parsed.y} session${ctx.parsed.y === 1 ? '' : 's'}`,
          },
        },
      },
    },
  });
}
