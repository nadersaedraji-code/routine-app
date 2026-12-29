import { getState, update, autoWeightTitle, isAutoWeightTitle } from '../store.js?v=20261229123050';
import {
  $,
  $$,
  icon,
  escapeHtml,
  toast,
  confirmDialog,
  formModal,
  emptyState,
  todayISO,
  fmtDate,
  parseISO,
  relativeDay,
  uid,
} from '../ui.js?v=20261229123050';
import { daysBetweenKeys } from '../program.js?v=20261229123050';
import { weightChart } from '../charts.js?v=20261229123050';

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

export function formatWeight(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
  return String(Number(number.toFixed(2)));
}

export function weightLogsOf(state) {
  const raw = state.weightLogs;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return [];
  return Object.entries(raw)
    .map(([date, entry]) => ({
      date,
      weight: Number(entry && entry.weight),
      note: (entry && entry.note) || '',
    }))
    .filter((log) => ISO_RE.test(log.date) && Number.isFinite(log.weight) && log.weight > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function weightCheckpointsOf(state) {
  if (!state || !Array.isArray(state.weightCheckpoints)) return [];
  return state.weightCheckpoints
    .map((cp) => ({
      id: cp.id || uid('wcp'),
      date: String(cp.date || ''),
      weight: Number(cp.weight),
      label: String(cp.label || '').trim(),
    }))
    .filter((cp) => ISO_RE.test(cp.date) && Number.isFinite(cp.weight) && cp.weight > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function weightSummary(state) {
  const logs = weightLogsOf(state);
  const checkpoints = weightCheckpointsOf(state);
  const start = logs[0] || null;
  const current = logs.length ? logs[logs.length - 1] : null;
  const goal = Number(state.settings && state.settings.weightGoal) > 0
    ? Number(state.settings.weightGoal)
    : 0;
  const goalDate = (state.settings && state.settings.weightGoalDate) || '';
  const delta = start && current ? Number((current.weight - start.weight).toFixed(2)) : null;

  let pct = 0;
  let toGo = null;
  let reached = false;
  let direction = '';
  let moved = null;
  if (goal > 0 && start && current) {
    const total = Math.abs(goal - start.weight);
    const gaining = goal > start.weight;
    direction = gaining ? 'gain' : goal < start.weight ? 'loss' : 'maintain';
    moved = gaining ? current.weight - start.weight : start.weight - current.weight;
    if (total > 0) {
      pct = Math.max(0, Math.min(100, Math.round((moved / total) * 100)));
      reached = gaining ? current.weight >= goal : current.weight <= goal;
    } else {
      reached = Math.abs(current.weight - goal) < 0.005;
      pct = reached ? 100 : 0;
    }
    toGo = reached ? 0 : Number(Math.abs(current.weight - goal).toFixed(2));
  }

  return {
    logs,
    checkpoints,
    start,
    current,
    goal,
    goalDate,
    delta,
    pct,
    toGo,
    reached,
    direction,
    moved,
  };
}

export function weightSparkline(logs, goal = 0) {
  const points = logs.slice(-10);
  if (!points.length) return '';
  const w = 220;
  const h = 64;
  const pad = 6;
  const values = points.map((point) => point.weight);
  if (goal > 0) values.push(goal);
  const min = Math.min(...values) - 1;
  const max = Math.max(...values) + 1;
  const span = max - min || 1;
  const x = (index) => pad + (index / Math.max(points.length - 1, 1)) * (w - pad * 2);
  const y = (value) => h - pad - ((value - min) / span) * (h - pad * 2);
  const line = points
    .map((point, index) => `${index ? 'L' : 'M'}${x(index).toFixed(1)},${y(point.weight).toFixed(1)}`)
    .join(' ');
  const lastX = x(points.length - 1);
  const lastY = y(points[points.length - 1].weight);
  const area = `${line} L${lastX.toFixed(1)},${h - pad} L${pad},${h - pad} Z`;
  const gid = uid('weightspark');
  const goalY = goal > 0 ? y(goal) : null;
  return `<svg class="weight-spark-svg" viewBox="0 0 ${w} ${h}" aria-hidden="true">
    <defs>
      <linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1">
        <stop stop-color="currentColor" stop-opacity=".22"></stop>
        <stop offset="1" stop-color="currentColor" stop-opacity="0"></stop>
      </linearGradient>
    </defs>
    ${
      goalY != null
        ? `<line x1="${pad}" y1="${goalY.toFixed(1)}" x2="${w - pad}" y2="${goalY.toFixed(
            1
          )}" stroke="#e6c370" stroke-width="1" stroke-dasharray="4 4" opacity=".75"></line>`
        : ''
    }
    <path d="${area}" fill="url(#${gid})"></path>
    <path d="${line}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"></path>
    <circle cx="${lastX.toFixed(1)}" cy="${lastY.toFixed(1)}" r="3.4" fill="currentColor"></circle>
  </svg>`;
}

function weightDial(current, goal, pct) {
  const hasProgress = current && goal;
  const track = 'M 23 139 A 96 96 0 0 1 215 139';
  return `<div class="weight-dial">
    <svg class="weight-dial-face" viewBox="0 0 238 153" aria-hidden="true">
      ${Array.from({ length: 25 }, (_, i) => {
        const angle = (i / 24) * Math.PI;
        const point = (r) => `${(119 - r * Math.cos(angle)).toFixed(2)} ${(139 - r * Math.sin(angle)).toFixed(2)}`;
        return `<path class="${i % 6 === 0 ? 'dial-tick-major' : ''}" d="M ${point(111)} L ${point(i % 6 === 0 ? 102 : 106)}"/>`;
      }).join('')}
      <path class="weight-dial-track" d="${track}"/>
      ${hasProgress && pct > 0 ? `<path class="weight-dial-progress" d="${track}" pathLength="100" stroke-dasharray="${pct} 100"/>` : ''}
    </svg>
    <div class="weight-dial-readout">
      <span class="weight-art-label">Latest weigh-in</span>
      <div class="weight-current${current ? '' : ' weight-empty'}">${current ? `${formatWeight(current.weight)}<em>kg</em>` : '—'}</div>
      <span class="weight-dial-caption">${hasProgress ? `${pct}% of the way to your goal` : current ? fmtDate(current.date, 'medium') : 'No weigh-ins yet'}</span>
    </div>
  </div>`;
}

function fmtShortDate(iso) {
  if (!ISO_RE.test(iso || '')) return '';
  const d = parseISO(iso);
  const nowYear = new Date().getFullYear();
  return d.getFullYear() === nowYear
    ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function openEditWeightCheckpoint(cp) {
  const linked = (getState().checkpoints || []).find((c) => c.weightCheckpointId === cp.id);
  const initialLabel = cp.label || (linked && !isAutoWeightTitle(linked.title) ? linked.title : '');
  formModal({
    title: 'Edit weight checkpoint',
    body: `
      <div class="form-grid">
        <div class="field">
          <label for="edit-wcp-date">Date</label>
          <input class="input" id="edit-wcp-date" name="date" type="date" value="${escapeHtml(cp.date)}" required />
        </div>
        <div class="field">
          <label for="edit-wcp-weight">Target weight (kg)</label>
          <input class="input" id="edit-wcp-weight" name="weight" type="number" min="20" max="500" step="0.01" inputmode="decimal" value="${escapeHtml(cp.weight)}" required />
        </div>
      </div>
      <div class="field">
        <label for="edit-wcp-label">Label (optional)</label>
        <input class="input" id="edit-wcp-label" name="label" placeholder="e.g. Month 1, Cut checkpoint" maxlength="60" value="${escapeHtml(initialLabel)}" />
      </div>`,
    submitText: 'Save checkpoint',
    onSubmit: (data) => {
      const date = (data.date || '').trim();
      const weight = Number(data.weight);
      if (!ISO_RE.test(date)) {
        toast('Choose a valid date', 'error');
        return false;
      }
      if (!Number.isFinite(weight) || weight < 20 || weight > 500) {
        toast('Enter a weight between 20 and 500 kg', 'error');
        return false;
      }
      const roundedWeight = Number(weight.toFixed(2));
      const label = (data.label || '').trim();
      const now = new Date().toISOString();
      update((s) => {
        if (!Array.isArray(s.weightCheckpoints)) s.weightCheckpoints = [];
        if (!Array.isArray(s.checkpoints)) s.checkpoints = [];
        const target = s.weightCheckpoints.find((x) => x.id === cp.id);
        if (!target) return;
        target.date = date;
        target.weight = roundedWeight;
        target.label = label;
        const homeCp = s.checkpoints.find((c) => c.weightCheckpointId === cp.id);
        if (homeCp) {
          homeCp.date = date;
          homeCp.weightTarget = roundedWeight;
          if (label) homeCp.title = label;
          else if (!homeCp.title || isAutoWeightTitle(homeCp.title)) {
            homeCp.title = autoWeightTitle(roundedWeight);
          }
          homeCp.updatedAt = now;
        } else {
          s.checkpoints.push({
            id: `cp_w_${cp.id}`,
            weightCheckpointId: cp.id,
            title: label || autoWeightTitle(roundedWeight),
            date,
            weightTarget: roundedWeight,
            objectives: [],
            createdAt: now,
            updatedAt: now,
          });
        }
        s.weightCheckpoints.sort((a, b) => a.date.localeCompare(b.date));
        s.checkpoints.sort((a, b) => a.date.localeCompare(b.date));
      });
      toast('Weight checkpoint & Home updated');
    },
  });
}

export function render(root) {
  document.title = 'Body weight · Greatest';
  const state = getState();
  const summary = weightSummary(state);
  const { logs, checkpoints, start, current, goal, goalDate, delta, pct, toGo, reached, direction } = summary;
  const today = todayISO();
  const todayLog = state.weightLogs ? state.weightLogs[today] : null;
  const lastWeight = current ? current.weight : '';
  const initialWeight = todayLog && todayLog.weight ? todayLog.weight : '';
  const initialNote = (todayLog && todayLog.note) || '';
  const goalDateValid = ISO_RE.test(goalDate);
  const hasChartData = logs.length > 0 || checkpoints.length > 0 || (goal > 0 && goalDateValid);
  const history = logs.slice().reverse();
  const previous = new Map();
  logs.forEach((log, index) => {
    previous.set(log.date, index === 0 ? null : log.weight - logs[index - 1].weight);
  });
  const sub = !current
    ? 'Record your first weigh-in, set your final goal date, and map intermediate checkpoints on the graph.'
    : reached
    ? 'You’ve reached your target weight.'
    : goal
    ? `You’re ${formatWeight(toGo)} kg from your ${formatWeight(goal)} kg target.`
    : 'See how your weight changes over time, with checkpoints and a target date.';

  root.innerHTML = `
    <div class="weight-page">
    <section class="poster poster-weight">
      <div class="poster-body">
        <div class="poster-kicker">
          <a class="poster-back" href="#/sport">${icon('left')} Training</a>
          <span class="poster-category">Weight log</span>
        </div>
        <h1 class="poster-title">Body <em>weight</em></h1>
        <p class="poster-sub">${escapeHtml(sub)}</p>
        <div class="poster-actions">
          <button class="btn poster-btn" id="weight-jump">${icon('plus')} Log weight</button>
          <button class="btn poster-btn-ghost" id="goal-jump">${icon('target')} ${goal ? 'Edit goal' : 'Set a goal'}</button>
          <button class="btn poster-btn-ghost" id="wcp-jump">${icon('flag')} Checkpoints</button>
        </div>
      </div>
      <div class="poster-art weight-art">
        ${weightDial(current, goal, pct)}
      </div>
      <div class="poster-stats">
        <div class="poster-stat"><b>${start ? `${formatWeight(start.weight)}<em> kg</em>` : '—'}</b><span>Starting weight</span></div>
        <div class="poster-stat"><b>${delta != null ? `${delta > 0 ? '+' : ''}${formatWeight(delta)}<em> kg</em>` : '—'}</b><span>Since start</span></div>
        <div class="poster-stat"><b>${goal ? `${formatWeight(goal)}<em> kg</em>` : '—'}</b><span>${goalDateValid ? `Goal · ${escapeHtml(fmtShortDate(goalDate))}` : 'Goal weight'}</span></div>
        <div class="poster-stat"><b class="${reached ? 'tone-green' : ''}">${
    goal && current ? `${formatWeight(toGo)}<em> kg</em>` : checkpoints.length ? `${checkpoints.length}` : '—'
  }</b><span>${goal && current ? 'To goal' : checkpoints.length ? 'Checkpoints' : 'To goal'}</span></div>
      </div>
    </section>

    <section class="card weight-panel weight-curve ${hasChartData ? '' : 'chart-card is-empty'}" aria-labelledby="weight-curve-title">
      <div class="weight-panel-head">
        <div>
          <span class="weight-kicker">01 / Trend</span>
          <h2 id="weight-curve-title">Weight over time</h2>
        </div>
        ${
          hasChartData
            ? `<div class="weight-legend">
                <span><i></i>Weigh-ins</span>
                ${checkpoints.length ? '<span><i class="cp"></i>Checkpoints</span>' : ''}
                ${goal ? '<span><i class="goal"></i>Final goal</span>' : ''}
              </div>`
            : ''
        }
      </div>
      ${
        hasChartData
          ? `<div class="chart-wrap"><canvas id="weight-chart" role="img" aria-label="Weight in kilograms over time with checkpoints and final goal."></canvas></div>`
          : emptyState({
              iconName: 'scale',
              title: 'Your curve starts with one weigh-in or checkpoint',
              text: 'Log your weight, set a goal date, and add intermediate checkpoints — every milestone appears right on the graph.',
            })
      }
    </section>

    <div class="weight-controls">
      <section class="card weight-panel" id="weight-form-card" aria-labelledby="weight-form-title">
        <div class="weight-panel-head">
          <div><span class="weight-kicker">02 / Record</span><h2 id="weight-form-title">Log weight</h2></div>
          <span class="weight-panel-icon" aria-hidden="true">${icon('scale')}</span>
        </div>
        <form id="weight-form">
          <div class="form-grid">
            <div class="field">
              <label for="weight-date">Date</label>
              <input class="input" id="weight-date" name="date" type="date" value="${today}" max="${today}" required />
            </div>
            <div class="field">
              <label for="weight-value">Weight (kg)</label>
               <input class="input" id="weight-value" name="weight" type="number" min="20" max="500" step="0.01" inputmode="decimal" placeholder="${lastWeight ? escapeHtml(lastWeight) : 'e.g. 80.75'}" value="${escapeHtml(
                initialWeight
              )}" required />
            </div>
          </div>
          <div class="field mt-3">
            <label for="weight-note">Note (optional)</label>
            <textarea class="input" id="weight-note" name="note" rows="2" placeholder="Morning, after training, how you feel…">${escapeHtml(
              initialNote
            )}</textarea>
          </div>
          <div class="row wrap mt-4">
            <button class="btn btn-primary" type="submit">${icon('check')} Save weigh-in</button>
            <span class="weight-form-hint">One weigh-in per day.</span>
          </div>
        </form>
      </section>

      <section class="card weight-panel weight-objective" id="weight-goal-card" aria-labelledby="weight-goal-title">
        <div class="weight-panel-head">
          <div><span class="weight-kicker">03 / Goal</span><h2 id="weight-goal-title">Final weight goal</h2></div>
          <span class="weight-panel-icon" aria-hidden="true">${icon('target')}</span>
        </div>
        <form id="goal-form">
          <div class="form-grid">
            <div class="field">
              <label for="weight-goal">Target weight (kg)</label>
              <input class="input" id="weight-goal" name="goal" type="number" min="20" max="500" step="0.01" inputmode="decimal" placeholder="e.g. 75" value="${goal ? escapeHtml(goal) : ''}" />
            </div>
            <div class="field">
              <label for="weight-goal-date">Target date</label>
              <input class="input" id="weight-goal-date" name="goalDate" type="date" value="${goalDateValid ? escapeHtml(goalDate) : ''}" />
            </div>
          </div>
          <div class="row wrap mt-4">
            <button class="btn btn-primary" type="submit">${icon('target')} Save goal</button>
            ${goal ? `<button class="btn btn-ghost" type="button" id="clear-goal">Clear goal</button>` : ''}
          </div>
        </form>
        ${goal ? `<div class="goal-progress">
          <div class="goal-progress-meta">
            <span>${reached ? 'Goal reached' : current ? `${pct}% of the way` : 'Log a weigh-in to begin'}</span>
            ${current && !reached ? `<span>${formatWeight(toGo)} kg to go</span>` : ''}
          </div>
          <div class="bar-track" role="progressbar" aria-label="Weight goal progress" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><div class="bar-fill ${reached ? 'reached' : ''}" style="width:${pct}%"></div></div>
        </div>
        <p class="weight-form-hint mt-3">
          ${
            start
              ? `Starting at ${formatWeight(start.weight)} kg.`
              : 'Your starting weight becomes the first weigh-in.'
          }
          ${
            goalDateValid
              ? ` Target date: ${fmtShortDate(goalDate)} (${(() => {
                  const d = daysBetweenKeys(today, goalDate);
                  return d > 0 ? `in ${d} days` : d === 0 ? 'today' : 'passed';
                })()}).`
              : ''
          }
        </p>` : '<p class="weight-form-hint mt-3">Set a target weight and date to plot your destination on the graph.</p>'}
      </section>
    </div>

    <section class="card weight-panel weight-checkpoints-panel" id="weight-checkpoints-card" aria-labelledby="weight-cp-title">
      <div class="weight-panel-head">
        <div>
          <span class="weight-kicker">04 / Milestones</span>
          <h2 id="weight-cp-title">Weight checkpoints</h2>
        </div>
        <span class="weight-form-hint">${checkpoints.length} checkpoint${checkpoints.length === 1 ? '' : 's'} on graph</span>
      </div>
      <form id="wcp-form" class="wcp-form">
        <div class="wcp-form-grid">
          <div class="field">
            <label for="wcp-date">Date</label>
            <input class="input" id="wcp-date" name="date" type="date" required />
          </div>
          <div class="field">
            <label for="wcp-weight">Target weight (kg)</label>
            <input class="input" id="wcp-weight" name="weight" type="number" min="20" max="500" step="0.01" inputmode="decimal" placeholder="e.g. 78.5" required />
          </div>
          <div class="field">
            <label for="wcp-label">Label (optional)</label>
            <input class="input" id="wcp-label" name="label" placeholder="e.g. Phase 1" maxlength="60" />
          </div>
          <div class="wcp-submit-wrap">
            <button class="btn btn-primary" type="submit">${icon('plus')} Add checkpoint</button>
          </div>
        </div>
      </form>
      ${
        checkpoints.length
          ? `<div class="list mt-4">${checkpoints
              .map((cp) => {
                const daysUntil = daysBetweenKeys(today, cp.date);
                const whenText =
                  daysUntil === 0
                    ? 'Today'
                    : daysUntil > 0
                    ? `In ${daysUntil} ${daysUntil === 1 ? 'day' : 'days'}`
                    : `${Math.abs(daysUntil)}d ago`;
                let cpReached = false;
                let diffText = '';
                if (current) {
                  const diff = Number((cp.weight - current.weight).toFixed(2));
                  if (direction === 'gain') cpReached = current.weight >= cp.weight;
                  else if (direction === 'loss') cpReached = current.weight <= cp.weight;
                  else if (start) cpReached = cp.weight >= start.weight ? current.weight >= cp.weight : current.weight <= cp.weight;
                  diffText = cpReached
                    ? 'Reached'
                    : `${diff > 0 ? '+' : '−'}${formatWeight(Math.abs(diff))} kg from current`;
                }
                const homeCp = (state.checkpoints || []).find((c) => c.weightCheckpointId === cp.id);
                const objList = Array.isArray(homeCp?.objectives) ? homeCp.objectives : [];
                const objDone = objList.filter((o) => o.done).length;
                const objLinkId = homeCp ? homeCp.id : `cp_w_${cp.id}`;
                return `<div class="list-item wcp-item ${cpReached ? 'is-reached' : ''}">
                  <div class="list-main">
                    <div class="row" style="gap:8px;flex-wrap:wrap">
                      <span class="wcp-diamond" aria-hidden="true"></span>
                      <div class="list-title">${escapeHtml(cp.label || (homeCp && !isAutoWeightTitle(homeCp.title) ? homeCp.title : fmtShortDate(cp.date)))}</div>
                      ${cp.label || (homeCp && !isAutoWeightTitle(homeCp.title)) ? `<span class="badge muted">${escapeHtml(fmtShortDate(cp.date))}</span>` : ''}
                      <span class="badge ${daysUntil >= 0 ? 'amber' : 'muted'}">${escapeHtml(whenText)}</span>
                      ${diffText ? `<span class="badge ${cpReached ? 'green' : 'muted'}">${escapeHtml(diffText)}</span>` : ''}
                      <a class="wcp-home-link" href="#/today?cp=${encodeURIComponent(objLinkId)}" title="Define or view objectives for this checkpoint on Home">${icon('target')} ${
                        objList.length ? `${objDone}/${objList.length} objectives` : 'Add objectives'
                      }</a>
                    </div>
                  </div>
                  <div class="list-side">
                    <div class="weight-history-value">${formatWeight(cp.weight)}<small> kg</small></div>
                    <button class="icon-btn" data-edit-wcp="${escapeHtml(cp.id)}" title="Edit checkpoint" aria-label="Edit checkpoint">${icon('pencil')}</button>
                    <button class="icon-btn danger" data-del-wcp="${escapeHtml(cp.id)}" title="Delete checkpoint" aria-label="Delete checkpoint">${icon('trash')}</button>
                  </div>
                </div>`;
              })
              .join('')}</div>`
          : `<p class="weight-form-hint mt-3">Add intermediate target weights and dates — each checkpoint plots as a gold diamond along your weight curve.</p>`
      }
    </section>

    <section class="card weight-panel weight-history" aria-labelledby="weight-history-title">
      <div class="weight-panel-head">
        <div><span class="weight-kicker">05 / Journal</span><h2 id="weight-history-title">Weigh-in history</h2></div>
        <span class="weight-form-hint">${logs.length} weigh-in${logs.length === 1 ? '' : 's'}</span>
      </div>
      ${
        history.length
          ? `<div class="list">${history
              .map((log) => {
                const diff = previous.get(log.date);
                 const change = diff === null ? null : Number(diff.toFixed(2));
                return `<div class="list-item">
                  <div class="list-main">
                    <div class="row" style="gap:8px;flex-wrap:wrap">
                      <div class="list-title">${escapeHtml(relativeDay(log.date))}</div>
                      ${
                        change == null
                          ? `<span class="badge muted">Start</span>`
                          : `<span class="badge muted">${change > 0 ? '+' : change < 0 ? '−' : ''}${formatWeight(
                              Math.abs(change)
                            )} kg</span>`
                      }
                    </div>
                    ${log.note ? `<div class="list-sub">${escapeHtml(log.note)}</div>` : ''}
                  </div>
                  <div class="list-side">
                    <div class="weight-history-value">${formatWeight(log.weight)}<small> kg</small></div>
                    <button class="icon-btn" data-edit-weight="${log.date}" title="Edit weigh-in" aria-label="Edit weigh-in">${icon('pencil')}</button>
                    <button class="icon-btn danger" data-del-weight="${log.date}" title="Delete weigh-in" aria-label="Delete weigh-in">${icon('trash')}</button>
                  </div>
                </div>`;
              })
              .join('')}</div>`
          : emptyState({
              iconName: 'scale',
              title: 'No weigh-ins yet',
              text: 'Your first weigh-in becomes the baseline. Add checkpoints and a goal above to plot your full trajectory.',
            })
      }
    </section>
    </div>
  `;

  const jumpTo = (card, field) => {
    $(card)?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    $(field)?.focus({ preventScroll: true });
  };
  $('#weight-jump').addEventListener('click', () => jumpTo('#weight-form-card', '#weight-value'));
  $('#goal-jump').addEventListener('click', () => jumpTo('#weight-goal-card', '#weight-goal'));
  $('#wcp-jump').addEventListener('click', () => jumpTo('#weight-checkpoints-card', '#wcp-date'));

  const dateInput = $('#weight-date');
  const weightInput = $('#weight-value');
  const noteInput = $('#weight-note');

  dateInput.addEventListener('change', () => {
    const log = getState().weightLogs ? getState().weightLogs[dateInput.value] : null;
    weightInput.value = log && log.weight ? log.weight : '';
    noteInput.value = (log && log.note) || '';
  });

  $('#weight-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const date = dateInput.value;
    const weight = Number(weightInput.value);
    if (!date || date > today) {
      toast('Choose today or an earlier date', 'error');
      return;
    }
    if (!Number.isFinite(weight) || weight < 20 || weight > 500) {
      toast('Enter a weight between 20 and 500 kg', 'error');
      return;
    }
    update((s) => {
      if (!s.weightLogs || typeof s.weightLogs !== 'object') s.weightLogs = {};
      s.weightLogs[date] = {
        weight: Number(weight.toFixed(2)),
        note: noteInput.value.trim(),
      };
    });
    toast('Weigh-in saved');
  });

  $('#goal-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const raw = $('#weight-goal').value.trim();
    if (!raw) {
      update((s) => {
        s.settings.weightGoal = 0;
        s.settings.weightGoalDate = '';
      });
      toast('Goal cleared');
      return;
    }
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 20 || value > 500) {
      toast('Enter a goal between 20 and 500 kg', 'error');
      return;
    }
    const goalDateValue = $('#weight-goal-date').value;
    update((s) => {
      s.settings.weightGoal = Number(value.toFixed(2));
      s.settings.weightGoalDate = goalDateValue || '';
      if (goalDateValue) {
        s.settings.programDeadline = goalDateValue;
      }
    });
    toast(goalDateValue ? 'Goal & Home deadline synced' : 'Goal saved');
  });

  const clear = $('#clear-goal');
  if (clear) {
    clear.addEventListener('click', () => {
      update((s) => {
        s.settings.weightGoal = 0;
        s.settings.weightGoalDate = '';
      });
      toast('Goal cleared');
    });
  }

  $('#wcp-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const date = $('#wcp-date').value.trim();
    const weight = Number($('#wcp-weight').value);
    const label = $('#wcp-label').value.trim();
    if (!ISO_RE.test(date)) {
      toast('Choose a checkpoint date', 'error');
      return;
    }
    if (!Number.isFinite(weight) || weight < 20 || weight > 500) {
      toast('Enter a weight between 20 and 500 kg', 'error');
      return;
    }
    const now = new Date().toISOString();
    const roundedWeight = Number(weight.toFixed(2));
    update((s) => {
      if (!Array.isArray(s.weightCheckpoints)) s.weightCheckpoints = [];
      if (!Array.isArray(s.checkpoints)) s.checkpoints = [];
      const wcpId = uid('wcp');
      s.weightCheckpoints.push({
        id: wcpId,
        date,
        weight: roundedWeight,
        label,
      });
      s.checkpoints.push({
        id: `cp_w_${wcpId}`,
        weightCheckpointId: wcpId,
        title: label || autoWeightTitle(roundedWeight),
        date,
        weightTarget: roundedWeight,
        objectives: [],
        createdAt: now,
        updatedAt: now,
      });
      s.weightCheckpoints.sort((a, b) => a.date.localeCompare(b.date));
      s.checkpoints.sort((a, b) => a.date.localeCompare(b.date));
    });
    toast('Checkpoint added & synced to Home');
  });

  $$('[data-edit-wcp]', root).forEach((btn) => {
    btn.addEventListener('click', () => {
      const cp = weightCheckpointsOf(getState()).find((x) => x.id === btn.dataset.editWcp);
      if (cp) openEditWeightCheckpoint(cp);
    });
  });

  $$('[data-del-wcp]', root).forEach((btn) => {
    btn.addEventListener('click', async () => {
      const cp = weightCheckpointsOf(getState()).find((x) => x.id === btn.dataset.delWcp);
      if (!cp) return;
      const homeCp = (getState().checkpoints || []).find((c) => c.weightCheckpointId === cp.id);
      const hasObjs = Array.isArray(homeCp?.objectives) && homeCp.objectives.length > 0;
      const extra = hasObjs
        ? ' Its Home objectives will be kept as a standalone checkpoint.'
        : ' It will also be removed from your Home timeline.';
      const ok = await confirmDialog({
        title: 'Delete this checkpoint?',
        message: `${cp.label ? `“${cp.label}” (` : ''}${formatWeight(cp.weight)} kg on ${fmtShortDate(cp.date)}${cp.label ? ')' : ''} will be removed from your graph.${extra}`,
        confirmText: 'Delete checkpoint',
      });
      if (!ok) return;
      update((s) => {
        s.weightCheckpoints = (s.weightCheckpoints || []).filter((x) => x.id !== cp.id);
        if (Array.isArray(s.checkpoints)) {
          const linked = s.checkpoints.find((c) => c.weightCheckpointId === cp.id);
          if (linked) {
            if (Array.isArray(linked.objectives) && linked.objectives.length > 0) {
              delete linked.weightCheckpointId;
              delete linked.weightTarget;
            } else {
              s.checkpoints = s.checkpoints.filter((c) => c.id !== linked.id);
            }
          }
        }
      });
      toast('Checkpoint deleted');
    });
  });

  $$('[data-edit-weight]', root).forEach((btn) => {
    btn.addEventListener('click', () => {
      const log = getState().weightLogs ? getState().weightLogs[btn.dataset.editWeight] : null;
      if (!log) return;
      dateInput.value = btn.dataset.editWeight;
      weightInput.value = log.weight || '';
      noteInput.value = log.note || '';
      jumpTo('#weight-form-card', '#weight-value');
      toast('Editing this weigh-in');
    });
  });

  $$('[data-del-weight]', root).forEach((btn) => {
    btn.addEventListener('click', async () => {
      const date = btn.dataset.delWeight;
      const ok = await confirmDialog({
        title: 'Delete this weigh-in?',
        message: `The weigh-in from ${fmtDate(date, 'medium')} will be removed from your curve.`,
        confirmText: 'Delete weigh-in',
      });
      if (!ok) return;
      update((s) => {
        if (s.weightLogs) delete s.weightLogs[date];
      });
      toast('Weigh-in deleted');
    });
  });

  if ($('#weight-chart')) {
    weightChart($('#weight-chart'), {
      points: logs,
      goal,
      goalDate: goalDateValid ? goalDate : '',
      checkpoints,
    });
  }
}
