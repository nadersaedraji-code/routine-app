import { getState, update, autoWeightTitle, isAutoWeightTitle } from '../store.js?v=20270102073928';
import {
  $,
  $$,
  icon,
  escapeHtml,
  toast,
  confirmDialog,
  formModal,
  emptyState,
  uid,
  todayISO,
  isoDate,
  addDays,
  parseISO,
  sleepTimesForDate,
  fmtDate,
  fmtDuration,
  timeToMin,
  deltaInfo,
  progressRing,
  activityRings,
  animateDash,
  badge,
  round2,
} from '../ui.js?v=20270102073928';
import {
  currentWeekKey,
  weekDaysForKey,
  weekNumberForKey,
  weekLabelForKey,
  todayIndexInWeek,
  programStartsIn,
  programStartKey,
  horizonInfo,
} from '../program.js?v=20270102073928';

const OBJECTIVE_CATEGORIES = ['Training', 'Body', 'Sleep', 'Habits', 'Study', 'Life', 'Other'];

function normalizeObjectives(state) {
  if (!Array.isArray(state.objectives)) state.objectives = [];
  return state.objectives;
}

function normalizeCheckpoints(state) {
  if (!Array.isArray(state.checkpoints)) state.checkpoints = [];
  return state.checkpoints;
}

function fmtShortWithYear(iso) {
  if (!iso) return '';
  const d = parseISO(iso);
  const nowYear = new Date().getFullYear();
  return d.getFullYear() === nowYear
    ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function countdownShort(days) {
  if (days == null) return '—';
  if (days < 0) return `${Math.abs(days)}d ago`;
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  return `In ${days} days`;
}

function openDeadlineModal() {
  const state = getState();
  const current = state.settings?.programDeadline || '';
  const start = programStartKey();
  const minDate = start > todayISO() ? start : todayISO();
  const quick30 = isoDate(addDays(new Date(), 30));
  const quick60 = isoDate(addDays(new Date(), 60));
  const quick90 = isoDate(addDays(new Date(), 90));

  formModal({
    title: current ? 'Edit final deadline' : 'Set your final deadline',
    body: `
      <div class="field">
        <label for="program-deadline-input">Final deadline date</label>
        <input class="input" id="program-deadline-input" name="deadline" type="date"
          min="${escapeHtml(minDate)}" value="${escapeHtml(current)}" />
      </div>
      <div class="deadline-presets">
        <button type="button" class="btn btn-secondary btn-sm" data-preset-date="${quick30}">+30 days (${escapeHtml(fmtDate(quick30, 'short'))})</button>
        <button type="button" class="btn btn-secondary btn-sm" data-preset-date="${quick60}">+60 days (${escapeHtml(fmtDate(quick60, 'short'))})</button>
        <button type="button" class="btn btn-secondary btn-sm" data-preset-date="${quick90}">+90 days (${escapeHtml(fmtDate(quick90, 'short'))})</button>
      </div>
      <p class="tiny faint mt-3">Your program started on ${escapeHtml(fmtDate(start, 'full'))}. Add checkpoints along the way to break your goal into milestones.</p>`,
    submitText: 'Save deadline',
    extraHtml: current ? `<button type="button" class="btn btn-ghost" id="clear-deadline-btn" style="margin-right:auto">Clear</button>` : '',
    onMount: (backdrop) => {
      const input = $('#program-deadline-input', backdrop);
      $$('[data-preset-date]', backdrop).forEach((btn) => {
        btn.addEventListener('click', () => {
          if (input) input.value = btn.dataset.presetDate;
        });
      });
      $('#clear-deadline-btn', backdrop)?.addEventListener('click', () => {
        update((s) => {
          const prev = s.settings.programDeadline;
          s.settings.programDeadline = '';
          if (s.settings.weightGoalDate === prev) s.settings.weightGoalDate = '';
        });
        toast('Deadline cleared');
        backdrop.querySelector('[data-close]')?.click();
      });
    },
    onSubmit: (data) => {
      const value = (data.deadline || '').trim();
      if (value && !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        toast('Choose a valid deadline date', 'error');
        return false;
      }
      if (value && value < start) {
        toast('Deadline must be on or after Day 1', 'error');
        return false;
      }
      update((s) => {
        const prev = s.settings.programDeadline;
        s.settings.programDeadline = value;
        if (value) {
          s.settings.weightGoalDate = value;
        } else if (s.settings.weightGoalDate === prev) {
          s.settings.weightGoalDate = '';
        }
      });
      toast(value ? `Deadline & weight goal date set to ${fmtShortWithYear(value)}` : 'Deadline cleared');
    },
  });
}

function openCheckpointModal(existing = null) {
  const start = programStartKey();
  const deadline = getState().settings?.programDeadline || '';
  const defaultDate = existing?.date || (deadline && deadline > todayISO()
    ? isoDate(addDays(new Date(), Math.max(7, Math.round((parseISO(deadline) - new Date()) / (2 * 86400000)))))
    : isoDate(addDays(new Date(), 14)));
  const existingWeight = Number(existing?.weightTarget) > 0 ? Number(existing.weightTarget) : '';

  formModal({
    title: existing ? 'Edit checkpoint' : 'Add checkpoint',
    body: `
      <div class="field">
        <label for="cp-title">Checkpoint name</label>
        <input class="input" id="cp-title" name="title" placeholder="e.g. Phase 1 · First month review"
          value="${escapeHtml(existing?.title || '')}" maxlength="80" required />
      </div>
      <div class="form-grid">
        <div class="field">
          <label for="cp-date">Checkpoint date</label>
          <input class="input" id="cp-date" name="date" type="date"
            min="${escapeHtml(start)}" value="${escapeHtml(defaultDate)}" required />
        </div>
        <div class="field">
          <label for="cp-weight">Target weight (kg, optional)</label>
          <input class="input" id="cp-weight" name="weight" type="number" min="20" max="500" step="0.01" inputmode="decimal"
            placeholder="Syncs to weight graph" value="${escapeHtml(existingWeight)}" />
        </div>
      </div>
      ${
        existing
          ? ''
          : `<div class="field">
              <label for="cp-objs">Objectives for this checkpoint (optional, one per line)</label>
              <textarea class="input" id="cp-objs" name="objectives" rows="3" placeholder="Hit 80 kg bench&#10;Run 5 km under 26 min&#10;Consistent 07:00 wake-up"></textarea>
            </div>`
      }`,
    submitText: existing ? 'Save checkpoint' : 'Add checkpoint',
    onSubmit: (data) => {
      const title = (data.title || '').trim();
      const date = (data.date || '').trim();
      const rawWeight = String(data.weight || '').trim();
      const hasWeight = rawWeight !== '';
      const weight = hasWeight ? Number(rawWeight) : 0;
      if (!title) {
        toast('Give the checkpoint a name', 'error');
        return false;
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        toast('Choose a valid date', 'error');
        return false;
      }
      if (hasWeight && (!Number.isFinite(weight) || weight < 20 || weight > 500)) {
        toast('Enter a weight between 20 and 500 kg', 'error');
        return false;
      }
      const roundedWeight = hasWeight ? Number(weight.toFixed(2)) : 0;
      const now = new Date().toISOString();
      update((s) => {
        const list = normalizeCheckpoints(s);
        if (!Array.isArray(s.weightCheckpoints)) s.weightCheckpoints = [];
        if (existing) {
          const target = list.find((x) => x.id === existing.id);
          if (!target) return;
          target.title = title;
          target.date = date;
          target.updatedAt = now;
          if (hasWeight) {
            target.weightTarget = roundedWeight;
            if (target.weightCheckpointId) {
              const wcp = s.weightCheckpoints.find((w) => w.id === target.weightCheckpointId);
              if (wcp) {
                wcp.date = date;
                wcp.weight = roundedWeight;
                wcp.label = isAutoWeightTitle(title) ? '' : title;
              } else {
                s.weightCheckpoints.push({
                  id: target.weightCheckpointId,
                  date,
                  weight: roundedWeight,
                  label: isAutoWeightTitle(title) ? '' : title,
                });
              }
            } else {
              const wcpId = uid('wcp');
              target.weightCheckpointId = wcpId;
              s.weightCheckpoints.push({
                id: wcpId,
                date,
                weight: roundedWeight,
                label: isAutoWeightTitle(title) ? '' : title,
              });
            }
          } else {
            if (target.weightCheckpointId) {
              s.weightCheckpoints = s.weightCheckpoints.filter((w) => w.id !== target.weightCheckpointId);
              delete target.weightCheckpointId;
            }
            delete target.weightTarget;
          }
        } else {
          const lines = String(data.objectives || '')
            .split(/\r?\n/)
            .map((line) => line.trim())
            .filter(Boolean);
          const cp = {
            id: uid('cp'),
            title,
            date,
            objectives: lines.map((text) => ({
              id: uid('cpo'),
              title: text.slice(0, 120),
              done: false,
            })),
            createdAt: now,
            updatedAt: now,
          };
          if (hasWeight) {
            const wcpId = uid('wcp');
            cp.weightCheckpointId = wcpId;
            cp.weightTarget = roundedWeight;
            s.weightCheckpoints.push({
              id: wcpId,
              date,
              weight: roundedWeight,
              label: isAutoWeightTitle(title) ? '' : title,
            });
          }
          list.push(cp);
        }
        list.sort((a, b) => a.date.localeCompare(b.date));
        s.weightCheckpoints.sort((a, b) => a.date.localeCompare(b.date));
      });
      toast(
        existing
          ? hasWeight
            ? 'Checkpoint & weight graph updated'
            : 'Checkpoint updated'
          : hasWeight
          ? 'Checkpoint added & synced to weight graph'
          : 'Checkpoint added'
      );
    },
  });
}

function openCheckpointObjectiveModal(checkpointId, existing) {
  formModal({
    title: 'Edit checkpoint objective',
    body: `
      <div class="field">
        <label for="cpo-title">Objective</label>
        <input class="input" id="cpo-title" name="title" value="${escapeHtml(existing?.title || '')}" maxlength="120" required />
      </div>`,
    submitText: 'Save',
    onSubmit: (data) => {
      const title = (data.title || '').trim();
      if (!title) {
        toast('Write down the objective first', 'error');
        return false;
      }
      update((s) => {
        const cp = normalizeCheckpoints(s).find((c) => c.id === checkpointId);
        const obj = cp?.objectives?.find((o) => o.id === existing.id);
        if (obj) obj.title = title;
      });
      toast('Objective updated');
    },
  });
}

function openObjectiveModal(existing = null) {
  const currentCat = existing?.category || '';
  const deadline = getState().settings?.programDeadline || '';
  formModal({
    title: existing ? 'Edit final objective' : 'New final objective',
    body: `
      <div class="field">
        <label for="obj-title">Objective</label>
        <input class="input" id="obj-title" name="title" placeholder="e.g. Bench 90 kg for 5 reps"
          value="${escapeHtml(existing?.title || '')}" maxlength="120" required />
      </div>
      <div class="form-grid">
        <div class="field">
          <label for="obj-category">Category (optional)</label>
          <select class="select" id="obj-category" name="category">
            <option value="">None</option>
            ${OBJECTIVE_CATEGORIES.map(
              (cat) => `<option value="${escapeHtml(cat)}" ${cat === currentCat ? 'selected' : ''}>${escapeHtml(cat)}</option>`
            ).join('')}
          </select>
        </div>
        <div class="field">
          <label for="obj-target">Target / benchmark (optional)</label>
          <input class="input" id="obj-target" name="target" placeholder="e.g. 76 kg, 5 km < 24m"
            value="${escapeHtml(existing?.target || '')}" maxlength="60" />
        </div>
      </div>
      <div class="field">
        <label for="obj-note">Notes / how to verify (optional)</label>
        <textarea class="input" id="obj-note" name="note" rows="2" placeholder="${
          deadline ? `Criteria for ${fmtShortWithYear(deadline)}…` : 'Criteria or notes…'
        }">${escapeHtml(existing?.note || '')}</textarea>
      </div>`,
    submitText: existing ? 'Save objective' : 'Add objective',
    onSubmit: (data) => {
      const title = (data.title || '').trim();
      if (!title) {
        toast('Write down your objective first', 'error');
        return false;
      }
      const category = OBJECTIVE_CATEGORIES.includes(data.category) ? data.category : '';
      const target = (data.target || '').trim();
      const note = (data.note || '').trim();
      const now = new Date().toISOString();
      update((s) => {
        const list = normalizeObjectives(s);
        if (existing) {
          const item = list.find((x) => x.id === existing.id);
          if (!item) return;
          item.title = title;
          item.category = category;
          item.target = target;
          item.note = note;
          item.updatedAt = now;
        } else {
          list.push({
            id: uid('obj'),
            title,
            category,
            target,
            note,
            done: false,
            createdAt: now,
            updatedAt: now,
          });
        }
      });
      toast(existing ? 'Objective updated' : 'Objective added');
    },
  });
}

function launchDial(startDate, upcoming) {
  return `<div class="poster-art launch-art">
    <svg viewBox="0 0 250 250" class="launch-engraving" aria-hidden="true">
      <defs>
        <radialGradient id="launch-bloom">
          <stop stop-color="#c99a3e" stop-opacity=".42"/>
          <stop offset="1" stop-color="#14110b" stop-opacity=".86"/>
        </radialGradient>
        <linearGradient id="launch-brass" x2="80%" y2="100%">
          <stop stop-color="#f6de9c"/>
          <stop offset="1" stop-color="#b2822b"/>
        </linearGradient>
      </defs>
      <circle cx="125" cy="125" r="99" fill="url(#launch-bloom)" stroke="#e6c370" stroke-opacity=".28"/>
      <circle cx="125" cy="125" r="111" fill="none" stroke="#e6c370" stroke-opacity=".38" stroke-dasharray="1 5"/>
      <circle cx="125" cy="125" r="79" fill="none" stroke="#e6c370" stroke-opacity=".22"/>
      <path d="M125 26a99 99 0 0 1 86 50" fill="none" stroke="url(#launch-brass)" stroke-width="2.2"/>
      <path d="M39 174a99 99 0 0 0 86 50" fill="none" stroke="url(#launch-brass)" stroke-width="1.1" opacity=".6"/>
      <circle cx="211" cy="76" r="3.6" fill="#f6de9c"/>
    </svg>
    <div class="launch-readout">
      <span class="launch-readout-kicker">Week 1</span>
      <strong>Day 01</strong>
      <span>${escapeHtml(upcoming ? fmtDate(startDate, 'short') : 'Today')}</span>
    </div>
  </div>`;
}

export function render(root) {
  const state = getState();
  const today = todayISO();
  const now = new Date();
  const week = currentWeekKey(now);
  const days = weekDaysForKey(week);
  const todayIndex = todayIndexInWeek(now);
  const weekNum = weekNumberForKey(week);
  const startsIn = programStartsIn(now);
  const preStart = startsIn > 0;
  const startCopy = startsIn === 1 ? 'starts tomorrow' : `starts in ${startsIn} days`;
  const horizon = horizonInfo(now);
  const objectives = normalizeObjectives(state);
  const objDone = objectives.filter((o) => o.done).length;
  const objTotal = objectives.length;
  const objPct = objTotal ? Math.round((objDone / objTotal) * 100) : 0;

  const plan = state.plans[week] || [];
  const todaySessions = plan.filter((s) => Number(s.day) === todayIndex);
  const doneToday = todaySessions.filter((s) => s.done).length;
  const doneSessions = plan.filter((s) => s.done).length;
  const plannedSessions = plan.length;
  const percent = plannedSessions ? Math.round((doneSessions / plannedSessions) * 100) : 0;
  const label = weekLabelForKey(week);
  const upcoming = plan
    .filter((s) => !s.done)
    .sort((a, b) => Number(a.day) - Number(b.day));
  const nextSession = upcoming[0] || null;
  const nextDay = nextSession ? days[Number(nextSession.day)] : null;

  const stretchTarget = Math.max(1, Number(state.settings.stretchPerWeek) || 3);
  const weekSet = new Set(days);
  const daysLogged = days.map((date, i) => ({
    sessions: plan.filter((s) => Number(s.day) === i),
    exercises: state.exerciseLogs.filter((l) => l.date === date),
    stretch: state.stretchLogs.some((l) => l.date === date),
    core: state.coreLogs.some((l) => l.date === date),
    sleep: sleepTimesForDate(state.sleepLogs, date),
  }));
  const exerciseCount = daysLogged.reduce((n, day) => n + day.exercises.length, 0);
  const previousDay = root.querySelector('[data-preview-day][aria-expanded="true"]')?.dataset.date;
  const stretchCount = state.stretchLogs.filter((l) => weekSet.has(l.date)).length;
  const stretchedToday = state.stretchLogs.some((l) => l.date === today);
  const coreDoneToday = state.coreLogs?.some((l) => l.date === today);

  const sleep = state.sleepLogs[today];
  const tonightBed = sleepTimesForDate(state.sleepLogs, today).bed;
  const hasSleep = !!(sleep && (sleep.wake || sleep.bed));
  const firstDay = weekNum === 1 && todayIndex === 0;
  const launch = preStart || (firstDay && !hasSleep && !doneToday && !stretchedToday && !coreDoneToday);
  const startDate = programStartKey();
  const wakeTarget = timeToMin(state.settings.wakeTarget) ?? 7 * 60;
  const bedTarget = timeToMin(state.settings.bedTarget) ?? 23 * 60;
  const wake = hasSleep && sleep.wake ? timeToMin(sleep.wake) : null;
  const bed = hasSleep && sleep.bed ? timeToMin(sleep.bed) : null;
  const wakeDelta = wake != null ? deltaInfo(wake, wakeTarget) : null;
  const bedDelta = bed != null ? deltaInfo(bed, bedTarget) : null;
  const sleepMinutes =
    wake != null && bed != null ? (wake - bed + 1440) % 1440 : null;

  const parts = [];
  if (plannedSessions) parts.push(doneSessions / plannedSessions);
  if (todaySessions.length) parts.push(doneToday / todaySessions.length);
  parts.push(Math.min(1, stretchCount / stretchTarget));
  const consistency = parts.length
    ? Math.round((parts.reduce((a, b) => a + b, 0) / parts.length) * 100)
    : 0;
  const trainingPct = plannedSessions ? (doneSessions / plannedSessions) * 100 : 0;
  const todayPct = todaySessions.length ? (doneToday / todaySessions.length) * 100 : 0;
  const stretchPct = Math.min(100, (stretchCount / stretchTarget) * 100);

  const weightLogsSorted = Object.entries(state.weightLogs || {})
    .map(([date, entry]) => ({ date, weight: Number(entry && entry.weight) }))
    .filter((entry) => /^\d{4}-\d{2}-\d{2}$/.test(entry.date) && Number.isFinite(entry.weight) && entry.weight > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
  const startWeight = weightLogsSorted.length ? weightLogsSorted[0].weight : null;
  const currentWeight = weightLogsSorted.length ? weightLogsSorted[weightLogsSorted.length - 1].weight : null;
  const weightGoalKg = Number(state.settings?.weightGoal) > 0 ? Number(Number(state.settings.weightGoal).toFixed(2)) : 0;
  const weightGoalDateKey = /^\d{4}-\d{2}-\d{2}$/.test(state.settings?.weightGoalDate || '') ? state.settings.weightGoalDate : '';

  const formatKg = (v) => String(Number(Number(v).toFixed(2)));
  const weightDeltaBadge = (targetKg) => {
    if (!(targetKg > 0) || currentWeight == null) return { text: '', reached: false };
    const gaining = weightGoalKg > 0 && startWeight != null
      ? weightGoalKg > startWeight
      : startWeight != null
      ? targetKg > startWeight
      : false;
    const reached = gaining ? currentWeight >= targetKg : currentWeight <= targetKg;
    if (reached) return { text: 'Reached', reached: true };
    const diff = Number((targetKg - currentWeight).toFixed(2));
    return { text: `${diff > 0 ? '+' : '−'}${formatKg(Math.abs(diff))} kg`, reached: false };
  };

  const nextCp = horizon.nextCheckpoint;
  const deadlineValueHtml = horizon.hasDeadline
    ? horizon.isPastDeadline
      ? `Reached`
      : horizon.isDeadlineToday
      ? `0<em> days · Today</em>`
      : `${horizon.daysLeft}<em> ${horizon.daysLeft === 1 ? 'day' : 'days'} left</em>`
    : `<span class="horizon-unset">Not set</span>`;
  const deadlineSub = horizon.hasDeadline
    ? weightGoalKg > 0 && (!weightGoalDateKey || weightGoalDateKey === horizon.deadlineKey)
      ? `Final day · ${fmtShortWithYear(horizon.deadlineKey)} · ${formatKg(weightGoalKg)} kg`
      : `Final day · ${fmtShortWithYear(horizon.deadlineKey)}`
    : 'Pick your target end date';

  const nextCpValueHtml = nextCp
    ? nextCp.daysUntil === 0
      ? `0<em> days · Today</em>`
      : `${nextCp.daysUntil}<em> ${nextCp.daysUntil === 1 ? 'day' : 'days'}</em>`
    : `<span class="horizon-unset">${horizon.checkpoints.length ? 'All passed' : 'None yet'}</span>`;
  const nextCpSub = nextCp
    ? `${nextCp.title}${
        nextCp.weightTarget > 0 && !isAutoWeightTitle(nextCp.title) ? ` · ${formatKg(nextCp.weightTarget)} kg` : ''
      } · ${fmtShortWithYear(nextCp.date)}`
    : horizon.checkpoints.length
    ? `${horizon.checkpoints.length} checkpoint${horizon.checkpoints.length === 1 ? '' : 's'} logged`
    : 'Add milestones along the bar';

  root.innerHTML = `
    <section class="poster poster-today${launch ? ' poster-launch' : ''}">
      <div class="poster-body">
        <div class="poster-kicker">
          <span>01 / Overview</span>
        </div>
        <div class="poster-chips">
          <span class="glass-chip"><i class="live-dot"></i> ${
            preStart ? `Week ${weekNum} ${startCopy}` : `Week ${weekNum} · Day ${todayIndex + 1}`
          }</span>
          <a class="glass-chip challenge-chip" href="#objectives-section" data-jump-objectives>${icon('target')} ${escapeHtml(horizon.chipLabel)}</a>
          ${
            nextCp
              ? `<a class="glass-chip challenge-chip is-checkpoint-chip" href="#cp-${escapeHtml(nextCp.id)}" data-jump-cp="${escapeHtml(nextCp.id)}">${icon('flag')} ${
                  nextCp.daysUntil === 0 ? 'Checkpoint today' : `Next · ${nextCp.daysUntil}d`
                }</a>`
              : ''
          }
        </div>
        <h1 class="poster-title">${preStart ? 'A fresh <em>start.</em>' : firstDay && launch ? 'Day <em>one.</em>' : 'Your day<em>.</em>'}</h1>
        <p class="poster-sub">${
          preStart
             ? `Day 1 is ${escapeHtml(fmtDate(startDate, 'full'))}. You can plan your first week now.`
             : firstDay && launch && !todaySessions.length
             ? 'Your program starts today. Set your deadline, add checkpoints, or log your first session.'
            : todaySessions.length
            ? `${todaySessions.length} ${todaySessions.length === 1 ? 'session' : 'sessions'} planned today · ${doneToday} complete.`
            : 'No sessions on your plan today.'
        }</p>
        <div class="poster-actions">
          ${preStart ? `
            <a class="btn poster-btn" href="#/plan">${icon('calendar')} Plan Week 1</a>
            <a class="btn poster-btn-ghost" href="#/sleep">${icon('moon')} Sleep log</a>
          ` : `
            <a class="btn poster-btn" href="#/sleep">${icon('moon')} ${hasSleep ? 'Sleep log' : 'Log sleep'}</a>
            <a class="btn poster-btn-ghost" href="#/plan">${icon('calendar')} Weekly plan</a>`}
        </div>
      </div>
      ${launch ? launchDial(startDate, preStart) : `<div class="poster-art daily-dial">
        ${activityRings({
          move: trainingPct,
          exercise: todayPct,
          stand: stretchPct,
          centerText: `${consistency}%`,
          label: 'Progress',
          size: window.innerWidth < 640 ? 140 : 220,
        })}
        <div class="dial-caption"><span>Plan</span><span>Today</span><span>Stretch</span></div>
      </div>`}
      <div class="poster-stats">
        <div class="poster-stat"><b>${exerciseCount}</b><span>Exercises logged this week</span></div>
        <div class="poster-stat"><b>${todaySessions.length ? `${doneToday}<em>/${todaySessions.length}</em>` : '—'}</b><span>Today’s sessions</span></div>
        <div class="poster-stat"><b>${stretchCount}<em>/${stretchTarget}</em></b><span>${
          preStart ? `Stretch · Week ${weekNum}` : 'Stretch this week'
        }</span></div>
        <div class="poster-stat"><b>${sleepMinutes != null ? fmtDuration(sleepMinutes) : '—'}</b><span>Last night’s sleep</span></div>
      </div>

      <section class="challenge-strip horizon-frame" aria-label="Program deadline and checkpoints">
        <div class="horizon-header">
          <div class="horizon-counters">
            <div class="horizon-counter">
              <span class="challenge-kicker">Until final day</span>
              <strong class="challenge-countdown">${deadlineValueHtml}</strong>
              <span class="horizon-counter-sub">${escapeHtml(deadlineSub)}</span>
            </div>
            <span class="horizon-divider" aria-hidden="true"></span>
            <div class="horizon-counter">
              <span class="challenge-kicker">Next checkpoint</span>
              <strong class="challenge-countdown is-cp">${nextCpValueHtml}</strong>
              <span class="horizon-counter-sub">${escapeHtml(nextCpSub)}</span>
            </div>
          </div>
          <div class="horizon-controls">
            <button type="button" class="horizon-pill-btn" data-set-deadline>${icon('calendar')} ${horizon.hasDeadline ? 'Edit deadline' : 'Set deadline'}</button>
            <button type="button" class="horizon-pill-btn is-gold" data-add-checkpoint>${icon('plus')} Checkpoint</button>
          </div>
        </div>

        <div class="horizon-track-wrap ${horizon.checkpoints.length ? 'has-pins' : ''}">
          <div class="horizon-rail">
            <div class="challenge-bar horizon-bar" role="progressbar" aria-label="Journey timeline" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(horizon.pct)}">
              <span class="challenge-bar-fill" style="width:${horizon.hasSpan ? horizon.pct.toFixed(2) : 0}%"></span>
            </div>
            <span class="horizon-endcap is-start ${horizon.hasSpan && horizon.pct <= 0.5 ? 'is-active' : ''}" aria-hidden="true" title="Day 1 · ${escapeHtml(fmtShortWithYear(horizon.startKey))}"></span>
            ${
              horizon.hasSpan
                ? `<span class="horizon-endcap is-end ${horizon.pct >= 99.5 ? 'is-active' : ''}" style="left:${horizon.deadlinePosPct.toFixed(2)}%" aria-hidden="true" title="${escapeHtml(horizon.hasDeadline ? `Final day · ${fmtShortWithYear(horizon.deadlineKey)}` : `Last checkpoint · ${fmtShortWithYear(horizon.spanEndKey)}`)}"></span>`
                : ''
            }
            ${
              horizon.hasSpan && horizon.pct > 0.5 && horizon.pct < 99.5
                ? `<span class="horizon-today-tick" style="left:${horizon.pct.toFixed(2)}%" title="Today · Day ${horizon.day}" aria-hidden="true"></span>`
                : ''
            }
            ${horizon.checkpoints
              .map((cp) => {
                const allDone = cp.totalCount > 0 && cp.doneCount === cp.totalCount;
                const cls = [
                  'horizon-pin',
                  `is-${cp.status}`,
                  allDone ? 'is-complete' : '',
                ]
                  .filter(Boolean)
                  .join(' ');
                const tip = `${cp.title}${cp.weightTarget > 0 ? ` · ${formatKg(cp.weightTarget)} kg` : ''} · ${fmtShortWithYear(cp.date)} (${countdownShort(cp.daysUntil)})${
                  cp.totalCount ? ` · ${cp.doneCount}/${cp.totalCount} objectives` : ''
                }`;
                return `<button type="button" class="${cls}" style="left:${cp.posPct.toFixed(2)}%" data-jump-cp="${escapeHtml(cp.id)}" title="${escapeHtml(tip)}" aria-label="${escapeHtml(tip)}"><i class="horizon-pin-diamond" aria-hidden="true"></i></button>`;
              })
              .join('')}
          </div>
          ${
            horizon.checkpoints.length
              ? `<div class="horizon-labels" aria-hidden="true">${(() => {
                  let lastShownPct = -100;
                  return horizon.checkpoints
                    .map((cp) => {
                      const allDone = cp.totalCount > 0 && cp.doneCount === cp.totalCount;
                      const align = cp.posPct <= 11 ? 'is-start' : cp.posPct >= 89 ? 'is-end' : '';
                      const crowded = cp.posPct - lastShownPct < 15;
                      if (!crowded) lastShownPct = cp.posPct;
                      const cls = [
                        'horizon-pin-label',
                        `is-${cp.status}`,
                        allDone ? 'is-complete' : '',
                        align,
                        crowded ? 'is-crowded' : '',
                      ]
                        .filter(Boolean)
                        .join(' ');
                      return `<button type="button" class="${cls}" style="left:${cp.posPct.toFixed(2)}%" data-jump-cp="${escapeHtml(cp.id)}" tabindex="-1">${escapeHtml(fmtDate(cp.date, 'short'))}</button>`;
                    })
                    .join('');
                })()}</div>`
              : ''
          }
        </div>

        <div class="challenge-strip-meta">
          <span>Day 1 · ${escapeHtml(fmtShortWithYear(horizon.startKey))}</span>
          ${
            horizon.checkpoints.length
              ? `<span class="horizon-cp-count">${horizon.checkpoints.length} checkpoint${horizon.checkpoints.length === 1 ? '' : 's'}</span>`
              : ''
          }
          <span class="challenge-test-tag">${
            horizon.hasDeadline
              ? `Final day · ${escapeHtml(fmtShortWithYear(horizon.deadlineKey))}`
              : horizon.spanEndKey
              ? `Last checkpoint · ${escapeHtml(fmtShortWithYear(horizon.spanEndKey))}`
              : 'No deadline set'
          }</span>
        </div>
      </section>

      <section class="week-atlas" aria-labelledby="atlas-title">
        <header><h2 id="atlas-title">Week in view</h2><span>Tap a day to explore</span></header>
        <div class="atlas-grid">
        <div class="atlas-labels" aria-hidden="true"><span></span><span>Plan</span><span>Exercise</span><span>Mobility</span><span>Sleep</span></div>
        ${days
          .map((date, i) => {
            const d = daysLogged[i];
            const marks = [d.sessions.length, d.exercises.length, d.stretch || d.core, d.sleep.wake || d.sleep.bed];
            return `<button type="button" class="atlas-day" data-date="${date}" data-preview-day="${i}"
              aria-controls="day-preview" aria-expanded="false" ${date === today ? 'aria-current="date"' : ''}
              aria-label="${escapeHtml(fmtDate(date, 'full'))}: explore activity">
              <span class="atlas-date"><small>${escapeHtml(fmtDate(date,'day').slice(0,2))}</small><b>${Number(date.slice(-2))}</b></span>
              ${marks.map((value,j) => `<i aria-hidden="true" class="mark-${j} ${value ? 'marked' : ''}"></i>`).join('')}</button>`;
          })
          .join('')}
        </div>
      </section>
      <div id="day-preview" class="day-preview" hidden></div>
    </section>

    <div class="section-heading"><h2>Daily check-in</h2></div>
    <div class="dash-grid">
      <div class="card sleep-card tint-sleep">
        <div class="card-ghost">${icon('moon')}</div>
        <div class="card-head">
          <div class="card-title sleep">${icon('moon')} Last night</div>
          ${hasSleep ? `<a class="btn btn-ghost btn-sm" href="#/sleep">Edit</a>` : ''}
        </div>
        ${
          hasSleep
            ? `<div class="sleep-metrics">
                <div class="sleep-metric">
                  <span>Woke up</span>
                  <b>${escapeHtml(sleep.wake || '—')}</b>
                  ${wakeDelta ? badge(wakeDelta.label, wakeDelta.tone) : ''}
                </div>
                <div class="sleep-metric">
                  <span>Bedtime</span>
                  <b>${escapeHtml(sleep.bed || '—')}</b>
                  ${bedDelta ? badge(bedDelta.label, bedDelta.tone) : ''}
                </div>
                <div class="sleep-metric">
                  <span>Sleep</span>
                  <b>${sleepMinutes != null ? fmtDuration(sleepMinutes) : '—'}</b>
                   <em>Target ${escapeHtml(state.settings.bedTarget)}–${escapeHtml(
                     state.settings.wakeTarget
                  )}</em>
                </div>
              </div>
              ${sleep.note ? `<div class="sleep-note">“${escapeHtml(sleep.note)}”</div>` : ''}`
            : emptyState({
                iconName: 'moon',
                title: 'No sleep logged yet',
                text: 'Log your wake-up and bedtime separately on the Sleep page.',
                action: `<a class="btn btn-primary btn-sm" href="#/sleep">${icon('plus')} Log a time</a>`,
              })
        }
        ${tonightBed ? `<p class="tiny faint mt-3">Tonight’s bedtime saved: ${escapeHtml(tonightBed)}</p>` : ''}
      </div>

      <div class="card train-card tint-train">
        <div class="card-ghost">${icon('dumbbell')}</div>
        <div class="card-head">
          <div class="card-title train">${icon('dumbbell')} Today’s training</div>
          <a class="btn btn-ghost btn-sm" href="#/plan">Weekly plan</a>
        </div>
        ${
          todaySessions.length
            ? `<div class="list">${todaySessions
                .map(
                  (session) => `<div class="check-row ${session.done ? 'done' : ''}">
                    <button class="check ${session.done ? 'on' : ''}" data-session="${
                      session.id
                    }" aria-pressed="${session.done}" aria-label="Mark ${escapeHtml(
                      session.title
                    )} ${session.done ? 'not done' : 'done'}">${icon('check')}</button>
                    <div class="grow">
                      <div class="check-name">${escapeHtml(session.title)}</div>
                      <div class="check-meta">${
                        session.comment
                          ? escapeHtml(session.comment)
                          : session.done
                          ? 'Completed'
                          : 'Planned for today'
                      }</div>
                    </div>
                  </div>`
                )
                .join('')}</div>`
            : emptyState({
                iconName: 'dumbbell',
                title: 'No session planned today',
                 text: 'Add a workout from the weekly plan.',
                action: `<a class="btn btn-secondary btn-sm" href="#/plan">Open weekly plan</a>`,
              })
        }
      </div>

      <div class="card today-stretch-card stretch-card tint-stretch">
        <div class="card-ghost">${icon('stretch')}</div>
        <div class="card-head">
          <div class="card-title stretch">${icon('stretch')} Stretch &amp; core</div>
          <a class="btn btn-ghost btn-sm" href="#/stretch">View log</a>
        </div>
        <div class="ring-row">
          ${progressRing({
            value: stretchCount,
            max: stretchTarget,
            valueText: `${stretchCount}/${stretchTarget}`,
            label: 'week',
            size: 76,
          })}
          <div class="ring-copy grow">
            <div style="font-size:15px;font-weight:600">${
              stretchedToday ? 'Stretch logged' : 'Stretch not logged'
            }</div>
            <div class="small muted mt-2">${
              stretchCount >= stretchTarget
                ? 'Weekly target reached.'
                 : `${round2(stretchTarget - stretchCount)} session${
                    stretchTarget - stretchCount === 1 ? '' : 's'
                  } left this week.`
            }</div>
             <div class="small muted mt-2">${coreDoneToday ? 'Core logged today.' : 'Core not logged today.'}</div>
           </div>
          <button class="btn ${stretchedToday ? 'btn-green' : 'btn-primary'} btn-sm" id="today-stretch">
            ${icon(stretchedToday ? 'check' : 'stretch')} ${
              stretchedToday ? 'Stretched' : 'I stretched'
            }
          </button>
        </div>
      </div>

      <div class="card week-mini tint-plan">
        <div class="card-ghost-number">${String(weekNum).padStart(2, '0')}</div>
        <div class="card-head">
          <div class="card-title plan">${icon('calendar')} ${
            preStart ? `Week ${weekNum}` : 'This week'
          }</div>
          <a class="btn btn-ghost btn-sm" href="#/plan">Open plan</a>
        </div>
        <div class="week-mini-hero">
          <div class="week-mini-number">${percent}%</div>
          <div>
            <div class="week-mini-range">${escapeHtml(label.range)}</div>
            <div class="week-mini-meta">${
              preStart
                ? `${startCopy[0].toUpperCase()}${startCopy.slice(1)} · ${plannedSessions} planned`
                : `${doneSessions} of ${plannedSessions} sessions done`
            }</div>
          </div>
        </div>
        <div class="week-mini-progress">
          <div class="bar-track"><div class="bar-fill ${
            percent === 100 ? 'green' : ''
          }" style="width:${percent}%"></div></div>
        </div>
        <div class="week-mini-next">
          <span>Next up</span>
          <b>${
            nextSession
              ? `${escapeHtml(fmtDate(nextDay, 'day'))} · ${escapeHtml(nextSession.title)}`
              : 'No sessions planned'
          }</b>
        </div>
      </div>
    </div>

    <div class="section-heading">
      <h2>Checkpoints &amp; objectives</h2>
      <span>${escapeHtml(horizon.chipLabel)}</span>
    </div>

    <section class="card checkpoints-panel" id="objectives-section" aria-label="Program checkpoints">
      <div class="card-head">
        <div class="card-title checkpoints">${icon('flag')} Milestones &amp; checkpoints</div>
        <div class="row" style="gap:8px;flex-wrap:wrap">
          <button type="button" class="btn btn-secondary btn-sm" data-set-deadline>${icon('calendar')} ${horizon.hasDeadline ? 'Edit deadline' : 'Set deadline'}</button>
          <button type="button" class="btn btn-primary btn-sm" data-add-checkpoint>${icon('plus')} Add checkpoint</button>
        </div>
      </div>
      ${
        horizon.checkpoints.length
          ? `<div class="cp-list">${horizon.checkpoints
              .map((cp) => {
                const cpPct = cp.totalCount ? Math.round((cp.doneCount / cp.totalCount) * 100) : 0;
                const badgeTone = cp.status === 'next' || cp.status === 'today' ? 'amber' : 'muted';
                const wtStatus = cp.weightTarget > 0 ? weightDeltaBadge(cp.weightTarget) : null;
                return `<article class="cp-card is-${cp.status}" id="cp-${escapeHtml(cp.id)}" data-cp-id="${escapeHtml(cp.id)}">
                  <div class="cp-card-head">
                    <div class="cp-card-meta">
                      <span class="cp-date-pill">${escapeHtml(fmtShortWithYear(cp.date))}</span>
                      <span class="badge ${badgeTone}">${
                        cp.status === 'next'
                          ? `Next · ${countdownShort(cp.daysUntil)}`
                          : countdownShort(cp.daysUntil)
                      }</span>
                      ${
                        cp.weightTarget > 0
                          ? `<a class="cp-weight-pill ${wtStatus?.reached ? 'is-reached' : ''}" href="#/sport/weight" title="Synced with Body weight graph">${icon('scale')} ${formatKg(cp.weightTarget)} kg${wtStatus?.text ? ` <em>${escapeHtml(wtStatus.text)}</em>` : ''}</a>`
                          : ''
                      }
                      ${cp.totalCount ? `<span class="cp-count-tag">${cp.doneCount}/${cp.totalCount} done</span>` : ''}
                    </div>
                    <div class="cp-card-actions">
                      <button type="button" class="icon-btn" data-cp-edit="${escapeHtml(cp.id)}" title="Edit checkpoint" aria-label="Edit ${escapeHtml(cp.title)}">${icon('pencil')}</button>
                      <button type="button" class="icon-btn danger" data-cp-del="${escapeHtml(cp.id)}" title="Delete checkpoint" aria-label="Delete ${escapeHtml(cp.title)}">${icon('trash')}</button>
                    </div>
                  </div>
                  <h3 class="cp-card-title">${escapeHtml(cp.title)}</h3>
                  ${
                    cp.totalCount
                      ? `<div class="bar-track cp-bar"><div class="bar-fill ${cpPct === 100 ? 'green' : ''}" style="width:${cpPct}%"></div></div>`
                      : ''
                  }
                  ${
                    cp.objectives.length
                      ? `<div class="cp-obj-list">${cp.objectives
                          .map(
                            (o) => `<div class="cp-obj-row ${o.done ? 'is-done' : ''}">
                              <button type="button" class="check ${o.done ? 'on' : ''}" data-cpo-toggle="${escapeHtml(cp.id)}::${escapeHtml(o.id)}"
                                aria-pressed="${o.done}" aria-label="Mark ${escapeHtml(o.title)} ${o.done ? 'not done' : 'done'}">${icon('check')}</button>
                              <span class="cp-obj-text">${escapeHtml(o.title)}</span>
                              <div class="cp-obj-actions">
                                <button type="button" class="icon-btn" data-cpo-edit="${escapeHtml(cp.id)}::${escapeHtml(o.id)}" title="Edit objective" aria-label="Edit objective">${icon('pencil')}</button>
                                <button type="button" class="icon-btn danger" data-cpo-del="${escapeHtml(cp.id)}::${escapeHtml(o.id)}" title="Delete objective" aria-label="Delete objective">${icon('trash')}</button>
                              </div>
                            </div>`
                          )
                          .join('')}</div>`
                      : `<p class="cp-obj-empty">No objectives yet for this checkpoint.</p>`
                  }
                  <form class="obj-quick-add cp-quick-add" data-cpo-form="${escapeHtml(cp.id)}">
                    <span class="obj-quick-icon" aria-hidden="true">${icon('plus')}</span>
                    <input class="obj-quick-input" name="title" placeholder="Add an objective for ${escapeHtml(cp.title)}…" maxlength="120" autocomplete="off" />
                    <button type="submit" class="obj-quick-submit">Add</button>
                  </form>
                </article>`;
              })
              .join('')}</div>`
          : `<div class="cp-empty">
              <p>Break your journey into checkpoints — each one appears on your timeline bar above with its own objectives.</p>
              <button type="button" class="btn btn-secondary btn-sm mt-3" data-add-checkpoint>${icon('plus')} Create first checkpoint</button>
            </div>`
      }
    </section>

    <section class="card objectives-card mt-4" id="final-objectives-section" aria-label="Final deadline objectives">
      <div class="card-head">
        <div class="card-title objectives">${icon('trophy')} ${
          horizon.hasDeadline ? `Final goals · ${escapeHtml(fmtShortWithYear(horizon.deadlineKey))}` : 'Final deadline objectives'
        }</div>
        <button type="button" class="btn btn-secondary btn-sm" id="add-objective-btn">${icon('plus')} Add objective</button>
      </div>
      <div class="obj-summary">
        <div class="obj-summary-copy">
          <span>${
            objTotal
              ? `${objDone} of ${objTotal} ${objTotal === 1 ? 'objective' : 'objectives'} reached`
              : horizon.hasDeadline
              ? `Target date: ${escapeHtml(fmtDate(horizon.deadlineKey, 'full'))}`
              : 'Write the main goals you want to reach by your final deadline.'
          }</span>
          <div class="obj-summary-pills">
            ${
              weightGoalKg > 0
                ? `<a class="cp-weight-pill ${weightDeltaBadge(weightGoalKg).reached ? 'is-reached' : ''}" href="#/sport/weight" title="Synced with Body weight goal">${icon('scale')} Goal ${formatKg(weightGoalKg)} kg${
                    weightDeltaBadge(weightGoalKg).text ? ` <em>${escapeHtml(weightDeltaBadge(weightGoalKg).text)}</em>` : ''
                  }</a>`
                : ''
            }
            <span class="obj-days-pill">${escapeHtml(horizon.chipLabel)}</span>
          </div>
        </div>
        ${objTotal ? `<div class="bar-track obj-bar"><div class="bar-fill ${objPct === 100 ? 'green' : ''}" style="width:${objPct}%"></div></div>` : ''}
      </div>
      <form class="obj-quick-add" id="obj-quick-form">
        <span class="obj-quick-icon" aria-hidden="true">${icon('plus')}</span>
        <input class="obj-quick-input" id="obj-quick-input" name="title" placeholder="${
          horizon.hasDeadline ? `Write an objective for ${escapeHtml(fmtShortWithYear(horizon.deadlineKey))}…` : 'Write a final objective…'
        }" maxlength="120" autocomplete="off" />
        <button type="submit" class="obj-quick-submit">Add</button>
      </form>
      ${
        objectives.length
          ? `<div class="obj-list">${objectives.map((obj) => `
              <div class="obj-item ${obj.done ? 'is-done' : ''}" data-obj-id="${escapeHtml(obj.id)}">
                <button type="button" class="check ${obj.done ? 'on' : ''}" data-obj-toggle="${escapeHtml(obj.id)}"
                  aria-pressed="${obj.done}" aria-label="Mark ${escapeHtml(obj.title)} ${obj.done ? 'not reached' : 'reached'}">
                  ${icon('check')}
                </button>
                <div class="obj-main">
                  <div class="obj-title-row">
                    <span class="obj-title">${escapeHtml(obj.title)}</span>
                    ${obj.category ? `<span class="obj-cat">${escapeHtml(obj.category)}</span>` : ''}
                    ${obj.target ? `<span class="obj-target">${escapeHtml(obj.target)}</span>` : ''}
                  </div>
                  ${obj.note ? `<div class="obj-note">${escapeHtml(obj.note)}</div>` : ''}
                </div>
                <div class="obj-actions">
                  <button type="button" class="icon-btn" data-obj-edit="${escapeHtml(obj.id)}" title="Edit objective" aria-label="Edit ${escapeHtml(obj.title)}">${icon('pencil')}</button>
                  <button type="button" class="icon-btn danger" data-obj-del="${escapeHtml(obj.id)}" title="Delete objective" aria-label="Delete ${escapeHtml(obj.title)}">${icon('trash')}</button>
                </div>
              </div>`).join('')}</div>`
          : `<div class="obj-empty">${
              horizon.hasDeadline
                ? `Write down the results you want to achieve by ${escapeHtml(fmtDate(horizon.deadlineKey, 'full'))}.`
                : 'Set your deadline above and list the goals you are working toward.'
            }</div>`
      }
    </section>

    <div class="card data-card">
      <div class="card-ghost">${icon('download')}</div>
      <div class="card-head">
        <div class="card-title data">${icon('download')} Your data</div>
        <span class="card-hint">Cloud &amp; private</span>
      </div>
      <div class="spread" style="gap:14px;flex-wrap:wrap">
        <div class="small muted" style="max-width:560px;line-height:1.6">
          Your routine lives in one private cloud space, protected by your
          connection key. Export a full backup whenever you want.
        </div>
        <div class="row" style="gap:8px;flex-wrap:wrap">
          <button class="btn btn-secondary btn-sm" data-copy-key>${icon('copy')} Copy cloud key</button>
          <button class="btn btn-secondary btn-sm" data-export>${icon('download')} Export backup</button>
        </div>
      </div>
    </div>
  `;

  const preview = $('#day-preview', root);
  const selectors = $$('[data-preview-day]', root);
  selectors.forEach((button) => button.addEventListener('click', () => {
    const show = button.getAttribute('aria-expanded') !== 'true';
    selectors.forEach((el) => el.setAttribute('aria-expanded', String(show && el === button)));
    preview.hidden = !show;
    if (!show) return;
    const i = Number(button.dataset.previewDay);
    const {sessions, exercises, stretch, core, sleep} = daysLogged[i];
    const items = [
      ...sessions.map((s) => [s.done ? 'check' : 'calendar', `${s.done ? 'Completed' : 'Planned'} · ${s.title}`]),
      ...exercises.map((l) => ['dumbbell', state.exercises.find((e) => e.id === l.exerciseId)?.name || 'Exercise entry']),
      ...(stretch ? [['stretch','Stretch logged']] : []), ...(core ? [['check','Core logged']] : []),
      ...(sleep.bed ? [['moon',`Bedtime · ${sleep.bed}`]] : []), ...(sleep.wake ? [['sunrise',`Wake-up · ${sleep.wake}`]] : []),
    ];
    preview.innerHTML = `<div><small>${escapeHtml(fmtDate(days[i], 'full'))}</small>
      ${items.length ? `<ul>${items.map(([symbol,text]) => `<li>${icon(symbol)}${escapeHtml(text)}</li>`).join('')}</ul>` : '<p>No plans or entries for this day.</p>'}</div>
      <a href="#/plan">Open plan →</a>`;
  }));
  selectors.find((button) => button.dataset.date === previousDay)?.click();

  /* sessions */
  $$('[data-session]', root).forEach((btn) => {
    btn.addEventListener('click', (event) => {
      const rings = ['.ar-move', '.ar-exercise'];
      const previous = rings.map((selector) => {
        const ring = root.querySelector(selector);
        return ring ? Number.parseFloat(getComputedStyle(ring).strokeDashoffset) : NaN;
      });
      const id = btn.dataset.session;
      update((s) => {
        const list = s.plans[week] || [];
        const session = list.find((x) => x.id === id);
        if (session) session.done = !session.done;
      });
      rings.forEach((selector, i) => {
        const ring = root.querySelector(selector);
        const from = Number.isFinite(previous[i]) ? previous[i] : Number(ring?.getAttribute('stroke-dasharray'));
        animateDash(ring, from);
      });
      const next = root.querySelector(`[data-session="${CSS.escape(id)}"]`);
      if (next?.getAttribute('aria-pressed') === 'true') next.classList.add('check-celebrate');
      if (event.detail === 0) next?.focus({ preventScroll: true });
    });
  });

  /* deadline & checkpoints */
  const smoothBehavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';

  $('[data-jump-objectives]', root)?.addEventListener('click', (event) => {
    event.preventDefault();
    if (!horizon.hasDeadline && !horizon.checkpoints.length) {
      openDeadlineModal();
      return;
    }
    $('#objectives-section', root)?.scrollIntoView({ behavior: smoothBehavior, block: 'start' });
  });

  $$('[data-jump-cp]', root).forEach((el) => {
    el.addEventListener('click', (event) => {
      event.preventDefault();
      const target = root.querySelector(`#cp-${CSS.escape(el.dataset.jumpCp)}`);
      if (!target) return;
      target.scrollIntoView({ behavior: smoothBehavior, block: 'center' });
      target.classList.remove('cp-flash');
      void target.offsetWidth;
      target.classList.add('cp-flash');
    });
  });

  $$('[data-set-deadline]', root).forEach((btn) => {
    btn.addEventListener('click', () => openDeadlineModal());
  });

  $$('[data-add-checkpoint]', root).forEach((btn) => {
    btn.addEventListener('click', () => openCheckpointModal());
  });

  $$('[data-cp-edit]', root).forEach((btn) => {
    btn.addEventListener('click', () => {
      const cp = normalizeCheckpoints(getState()).find((x) => x.id === btn.dataset.cpEdit);
      if (cp) openCheckpointModal(cp);
    });
  });

  $$('[data-cp-del]', root).forEach((btn) => {
    btn.addEventListener('click', async () => {
      const cp = normalizeCheckpoints(getState()).find((x) => x.id === btn.dataset.cpDel);
      if (!cp) return;
      const weightNote = cp.weightCheckpointId ? ' It will also be removed from your Body weight graph.' : '';
      const ok = await confirmDialog({
        title: 'Delete this checkpoint?',
        message: `“${cp.title}” (${fmtShortWithYear(cp.date)}) and its objectives will be removed.${weightNote}`,
        confirmText: 'Delete checkpoint',
      });
      if (!ok) return;
      update((s) => {
        if (cp.weightCheckpointId && Array.isArray(s.weightCheckpoints)) {
          s.weightCheckpoints = s.weightCheckpoints.filter((w) => w.id !== cp.weightCheckpointId);
        }
        s.checkpoints = normalizeCheckpoints(s).filter((x) => x.id !== cp.id);
      });
      toast('Checkpoint deleted');
    });
  });

  // Deep-link focus when jumping from Body weight checkpoints (`#/today?cp=<id>`)
  const queryPart = location.hash.split('?')[1] || '';
  const focusCpId = new URLSearchParams(queryPart).get('cp');
  if (focusCpId) {
    const target = root.querySelector(`#cp-${CSS.escape(focusCpId)}`);
    if (target) {
      history.replaceState(null, '', '#/today');
      requestAnimationFrame(() => {
        target.scrollIntoView({ behavior: smoothBehavior, block: 'center' });
        target.classList.remove('cp-flash');
        void target.offsetWidth;
        target.classList.add('cp-flash');
      });
    }
  }

  $$('[data-cpo-form]', root).forEach((form) => {
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const cpId = form.dataset.cpoForm;
      const input = form.querySelector('input[name="title"]');
      const title = (input?.value || '').trim();
      if (!title) {
        input?.focus();
        return;
      }
      update((s) => {
        const cp = normalizeCheckpoints(s).find((x) => x.id === cpId);
        if (!cp) return;
        if (!Array.isArray(cp.objectives)) cp.objectives = [];
        cp.objectives.push({ id: uid('cpo'), title, done: false });
      });
      toast('Checkpoint objective added');
      root.querySelector(`[data-cpo-form="${CSS.escape(cpId)}"] input[name="title"]`)?.focus({ preventScroll: true });
    });
  });

  $$('[data-cpo-toggle]', root).forEach((btn) => {
    btn.addEventListener('click', () => {
      const [cpId, objId] = btn.dataset.cpoToggle.split('::');
      let becameDone = false;
      update((s) => {
        const cp = normalizeCheckpoints(s).find((x) => x.id === cpId);
        const obj = cp?.objectives?.find((o) => o.id === objId);
        if (!obj) return;
        obj.done = !obj.done;
        becameDone = obj.done;
      });
      if (becameDone) {
        root.querySelector(`[data-cpo-toggle="${CSS.escape(btn.dataset.cpoToggle)}"]`)?.classList.add('check-celebrate');
      }
    });
  });

  $$('[data-cpo-edit]', root).forEach((btn) => {
    btn.addEventListener('click', () => {
      const [cpId, objId] = btn.dataset.cpoEdit.split('::');
      const cp = normalizeCheckpoints(getState()).find((x) => x.id === cpId);
      const obj = cp?.objectives?.find((o) => o.id === objId);
      if (cp && obj) openCheckpointObjectiveModal(cpId, obj);
    });
  });

  $$('[data-cpo-del]', root).forEach((btn) => {
    btn.addEventListener('click', () => {
      const [cpId, objId] = btn.dataset.cpoDel.split('::');
      update((s) => {
        const cp = normalizeCheckpoints(s).find((x) => x.id === cpId);
        if (cp && Array.isArray(cp.objectives)) {
          cp.objectives = cp.objectives.filter((o) => o.id !== objId);
        }
      });
      toast('Objective removed');
    });
  });

  /* final objectives */
  $('#add-objective-btn', root)?.addEventListener('click', () => openObjectiveModal());

  $('#obj-quick-form', root)?.addEventListener('submit', (event) => {
    event.preventDefault();
    const input = $('#obj-quick-input', root);
    const title = (input?.value || '').trim();
    if (!title) {
      input?.focus();
      return;
    }
    const now = new Date().toISOString();
    update((s) => {
      normalizeObjectives(s).push({
        id: uid('obj'),
        title,
        category: '',
        target: '',
        note: '',
        done: false,
        createdAt: now,
        updatedAt: now,
      });
    });
    toast('Objective added');
    $('#obj-quick-input', root)?.focus({ preventScroll: true });
  });

  $$('[data-obj-toggle]', root).forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.objToggle;
      let becameDone = false;
      update((s) => {
        const target = normalizeObjectives(s).find((x) => x.id === id);
        if (!target) return;
        target.done = !target.done;
        target.updatedAt = new Date().toISOString();
        becameDone = target.done;
      });
      if (becameDone) {
        root.querySelector(`[data-obj-toggle="${CSS.escape(id)}"]`)?.classList.add('check-celebrate');
      }
    });
  });

  $$('[data-obj-edit]', root).forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = normalizeObjectives(getState()).find((x) => x.id === btn.dataset.objEdit);
      if (item) openObjectiveModal(item);
    });
  });

  $$('[data-obj-del]', root).forEach((btn) => {
    btn.addEventListener('click', async () => {
      const item = normalizeObjectives(getState()).find((x) => x.id === btn.dataset.objDel);
      if (!item) return;
      const ok = await confirmDialog({
        title: 'Delete this objective?',
        message: `“${item.title}” will be removed from your final objectives.`,
        confirmText: 'Delete objective',
      });
      if (!ok) return;
      update((s) => {
        s.objectives = normalizeObjectives(s).filter((x) => x.id !== item.id);
      });
      toast('Objective deleted');
    });
  });

  /* stretch */
  $('#today-stretch').addEventListener('click', async () => {
    if (stretchedToday) {
      const ok = await confirmDialog({
        title: 'Undo today’s stretch?',
        message: 'Today’s stretching session will be removed from your history.',
        confirmText: 'Undo session',
      });
      if (!ok) return;
      update((s) => {
        s.stretchLogs = s.stretchLogs.filter((l) => l.date !== today);
      });
      toast('Session removed');
      return;
    }
    update((s) => {
      if (!s.stretchLogs.some((l) => l.date === today)) {
        s.stretchLogs.push({ date: today, note: '' });
      }
    });
    toast('Stretch logged — nice work');
  });
}
