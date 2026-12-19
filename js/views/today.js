import { getState, update } from '../store.js?v=20261219130556';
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
} from '../ui.js?v=20261219130556';
import {
  currentWeekKey,
  weekDaysForKey,
  weekNumberForKey,
  weekLabelForKey,
  todayIndexInWeek,
  programStartsIn,
  programStartKey,
  challengeInfo,
} from '../program.js?v=20261219130556';

const OBJECTIVE_CATEGORIES = ['Training', 'Body', 'Sleep', 'Habits', 'Study', 'Life', 'Other'];

function normalizeObjectives(state) {
  if (!Array.isArray(state.objectives)) state.objectives = [];
  return state.objectives;
}

function openObjectiveModal(existing = null) {
  const currentCat = existing?.category || '';
  formModal({
    title: existing ? 'Edit 88-day objective' : 'New 88-day objective',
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
        <label for="obj-note">How you will test it (optional)</label>
        <textarea class="input" id="obj-note" name="note" rows="2" placeholder="Criteria or notes for test day…">${escapeHtml(existing?.note || '')}</textarea>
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
          <stop stop-color="#568467" stop-opacity=".55"/>
          <stop offset="1" stop-color="#122e24" stop-opacity=".8"/>
        </radialGradient>
        <linearGradient id="launch-brass" x2="80%" y2="100%">
          <stop stop-color="#f0ce8b"/>
          <stop offset="1" stop-color="#a1814c"/>
        </linearGradient>
      </defs>
      <circle cx="125" cy="125" r="99" fill="url(#launch-bloom)" stroke="#d5c294" stroke-opacity=".24"/>
      <circle cx="125" cy="125" r="111" fill="none" stroke="#d5c294" stroke-opacity=".35" stroke-dasharray="1 5"/>
      <circle cx="125" cy="125" r="79" fill="none" stroke="#d5c294" stroke-opacity=".20"/>
      <path d="M125 26a99 99 0 0 1 86 50" fill="none" stroke="url(#launch-brass)" stroke-width="2"/>
      <path d="M39 174a99 99 0 0 0 86 50" fill="none" stroke="url(#launch-brass)" stroke-width="1" opacity=".6"/>
      <circle cx="211" cy="76" r="3.4" fill="#f0ce8b"/>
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
  const ch = challengeInfo(now);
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
          <a class="glass-chip challenge-chip" href="#objectives-section" data-jump-objectives>${icon('target')} ${escapeHtml(ch.chipLabel)}</a>
        </div>
        <h1 class="poster-title">${preStart ? 'A fresh <em>start.</em>' : firstDay && launch ? 'Day <em>one.</em>' : 'Your day<em>.</em>'}</h1>
        <p class="poster-sub">${
          preStart
             ? `Day 1 is ${escapeHtml(fmtDate(startDate, 'full'))}. You can plan your first week now.`
             : firstDay && launch && !todaySessions.length
             ? 'Your first week starts today. Log your sleep or plan your first workout.'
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
      <section class="challenge-strip" aria-label="88-day countdown">
        <div class="challenge-strip-top">
          <div class="challenge-strip-left">
            <span class="challenge-kicker">${ch.totalDays}-day journey</span>
            <span class="challenge-day-label">${escapeHtml(ch.subline)}</span>
          </div>
          <div class="challenge-strip-right">
            <strong class="challenge-countdown">${
              ch.status === 'active' || ch.status === 'final'
                ? `${ch.daysLeft}<em> ${ch.daysLeft === 1 ? 'day' : 'days'} left</em>`
                : escapeHtml(ch.headline)
            }</strong>
          </div>
        </div>
        <div class="challenge-bar" role="progressbar" aria-label="88-day progress" aria-valuemin="0" aria-valuemax="${ch.totalDays}" aria-valuenow="${ch.day}">
          <span class="challenge-bar-fill" style="width:${ch.pct}%"></span>
        </div>
        <div class="challenge-strip-meta">
          <span>Day 1 · ${escapeHtml(fmtDate(ch.startKey, 'short'))}</span>
          <span>Day ${ch.totalDays} · ${escapeHtml(fmtDate(ch.endKey, 'short'))}</span>
          <span class="challenge-test-tag">Test · ${escapeHtml(fmtDate(ch.testKey, 'short'))}</span>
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
      <h2>${ch.totalDays}-day objectives</h2>
      <span>${escapeHtml(ch.chipLabel)}</span>
    </div>
    <section class="card objectives-card" id="objectives-section" aria-label="88-day objectives">
      <div class="card-head">
        <div class="card-title objectives">${icon('trophy')} Goals for ${escapeHtml(fmtDate(ch.testKey, 'short'))}</div>
        <button type="button" class="btn btn-secondary btn-sm" id="add-objective-btn">${icon('plus')} Add objective</button>
      </div>
      <div class="obj-summary">
        <div class="obj-summary-copy">
          <span>${
            objTotal
              ? `${objDone} of ${objTotal} ${objTotal === 1 ? 'objective' : 'objectives'} reached`
              : `Day ${ch.totalDays}: ${escapeHtml(fmtDate(ch.endKey, 'medium'))} · Results tested ${escapeHtml(fmtDate(ch.testKey, 'medium'))}`
          }</span>
          <span class="obj-days-pill">${escapeHtml(ch.chipLabel)}</span>
        </div>
        ${objTotal ? `<div class="bar-track obj-bar"><div class="bar-fill ${objPct === 100 ? 'green' : ''}" style="width:${objPct}%"></div></div>` : ''}
      </div>
      <form class="obj-quick-add" id="obj-quick-form">
        <span class="obj-quick-icon" aria-hidden="true">${icon('plus')}</span>
        <input class="obj-quick-input" id="obj-quick-input" name="title" placeholder="Write an objective to reach by ${escapeHtml(fmtDate(ch.endKey, 'short'))}…" maxlength="120" autocomplete="off" />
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
          : `<div class="obj-empty">Write down the results you want to test on ${escapeHtml(fmtDate(ch.testKey, 'full'))}.</div>`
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

  /* jump to objectives */
  $('[data-jump-objectives]', root)?.addEventListener('click', (event) => {
    event.preventDefault();
    $('#objectives-section', root)?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' });
  });

  /* 88-day objectives */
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
        message: `“${item.title}” will be removed from your 88-day objectives.`,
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
