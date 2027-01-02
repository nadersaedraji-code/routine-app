import { getState, update } from '../store.js?v=20270102073928';
import {
  $,
  $$,
  icon,
  escapeHtml,
  toast,
  confirmDialog,
  formModal,
  animateDash,
  uid,
  todayISO,
  fmtDate,
  parseISO,
} from '../ui.js?v=20270102073928';
import {
  currentWeekKey,
  weekDaysForKey,
  weekLabelForKey,
  shiftWeekKey,
  isFirstWeek,
  programStartKey,
  programStartsIn,
} from '../program.js?v=20270102073928';
import { bindPlanDrag } from '../plan-drag.js?v=20270102073928';

let planWeek = null;

export function render(root) {
  if (planWeek) {
    planWeek = planWeek < programStartKey() ? currentWeekKey() : currentWeekKey(parseISO(planWeek));
  }
  const state = getState();
  const activeWeek = planWeek || currentWeekKey();
  const label = weekLabelForKey(activeWeek);
  const days = weekDaysForKey(activeWeek);
  const sessions = state.plans[activeWeek] || [];
  const done = sessions.filter((s) => s.done).length;
  const planned = sessions.length;
  const percent = planned ? Math.round((done / planned) * 100) : 0;
  const dash = planned ? 100 * (1 - done / planned) : 100;
  const previous = root.querySelector('.plan-gauge-fill');
  const previousDash = previous?.dataset.week === activeWeek
    ? Number.parseFloat(getComputedStyle(previous).strokeDashoffset) : NaN;
  const isCurrent = activeWeek === currentWeekKey();
  const first = isFirstWeek(activeWeek);
  const todayIndex = days.indexOf(todayISO());
  const startsIn = programStartsIn();
  const preStart = startsIn > 0;
  const pad = String(label.number).padStart(2, '0');

  root.innerHTML = `
    <div class="plan-shell">
      <section class="poster poster-plan">
        <div class="poster-body">
          <div class="poster-kicker">
            <span>02 / Schedule</span>
          </div>
          <div class="poster-chips">
            <span class="glass-chip">${escapeHtml(label.range)}</span>
            ${
              preStart
                ? `<span class="glass-chip">${
                    startsIn === 1 ? 'Starts tomorrow' : `Starts in ${startsIn} days`
                  }</span>`
                : ''
            }
          </div>
          <h1 class="poster-title">Weekly plan</h1>
          <p class="poster-sub">${
            planned
              ? `${done} of ${planned} ${planned === 1 ? 'session' : 'sessions'} complete.`
              : 'No sessions planned for this week.'
          }</p>
          <div class="poster-actions">
            <button class="btn poster-btn" id="add-session">${icon('plus')} Add session</button>
            <div class="poster-controls">
              ${
                isCurrent
                  ? `<span class="badge">${
                      preStart
                        ? startsIn === 1
                          ? 'Starts tomorrow'
                          : `Starts in ${startsIn} days`
                        : 'This week'
                    }</span>`
                  : `<button class="btn btn-ghost btn-sm" data-week-now>This week</button>`
              }
              <button class="icon-btn" data-week="-1" aria-label="Previous week" ${
                first ? 'disabled' : ''
              }>${icon('left')}</button>
              <button class="icon-btn" data-week="1" aria-label="Next week">${icon(
                'right'
              )}</button>
            </div>
          </div>
        </div>
         <div class="poster-art plan-art">
           <svg class="plan-gauge ${planned && done === planned ? 'is-complete' : ''}" viewBox="0 0 160 160" aria-hidden="true">
             <circle class="plan-gauge-rim" cx="80" cy="80" r="73"/>
             <circle class="plan-gauge-track" cx="80" cy="80" r="62"/>
             <circle class="plan-gauge-fill" cx="80" cy="80" r="62" pathLength="100"
               stroke-dasharray="100 100" stroke-dashoffset="${dash.toFixed(2)}"
               transform="rotate(-90 80 80)" data-week="${activeWeek}"/>
           </svg>
          <div class="plan-big-week">${pad}</div>
          <div class="plan-big-label">week</div>
        </div>
        <div class="poster-stats">
           <div class="poster-stat"><b>${done}</b><span>Completed</span></div>
          <div class="poster-stat"><b>${planned}</b><span>Planned</span></div>
           <div class="poster-stat"><b>${Math.max(0, planned - done)}</b><span>Remaining</span></div>
          <div class="poster-stat"><b>${planned ? `${percent}%` : '—'}</b><span>Completion</span></div>
        </div>
         <div class="poster-progress" role="progressbar" aria-label="Weekly session completion" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}" aria-valuetext="${done} of ${planned} sessions complete">
          <div class="bar-track"><div class="bar-fill ${
            percent === 100 ? 'green' : ''
          }" style="width:${percent}%"></div></div>
          <div class="poster-progress-meta"><span>${done}/${planned} sessions</span><span>${percent}%</span></div>
        </div>
        <div class="poster-week">
          ${days
            .map((date, i) => {
              const daySessions = sessions.filter((s) => Number(s.day) === i);
              const dayDone = daySessions.length > 0 && daySessions.every((s) => s.done);
              const has = daySessions.length > 0;
              const title = `${fmtDate(date, 'full')} — ${
                daySessions.length ? daySessions.map((s) => s.title).join(', ') : 'no sessions'
              }`;
              return `<div class="pw-day ${i === todayIndex ? 'today' : ''} ${
                dayDone ? 'done' : ''
              } ${has ? 'has' : ''}" title="${escapeHtml(title)}"><span>${escapeHtml(
                 fmtDate(date, 'day')
              )}</span><i></i></div>`;
            })
            .join('')}
        </div>
      </section>

      <div class="plan-body">
        <div class="week-grid">
          ${days
            .map((date, index) => {
              const daySessions = sessions.filter((s) => Number(s.day) === index);
              const isToday = date === todayISO();
               return `<div class="day-col ${isToday ? 'is-today' : ''}" data-plan-day="${index}">
                <div class="day-head">
                  <span class="day-name">${escapeHtml(fmtDate(date, 'day'))}</span>
                  <span class="day-num">${parseISO(date).getDate()}</span>
                </div>
                ${daySessions
                  .map((session) => {
                    const overdue = !session.done && date < todayISO();
                     return `<div class="session ${session.done ? 'done' : ''}" data-plan-session="${escapeHtml(session.id)}" draggable="false">
                       <div class="session-heading">
                         <div class="session-title">${escapeHtml(session.title)}</div>
                         <span class="session-grip" title="Drag to move" aria-hidden="true"></span>
                       </div>
                      ${
                        overdue
                          ? `<span class="badge red" style="font-size:8.5px;padding:1px 6px;align-self:flex-start">Missed</span>`
                          : ''
                      }
                      ${
                        session.comment
                          ? `<div class="session-note">${escapeHtml(session.comment)}</div>`
                          : ''
                      }
                      <div class="session-actions">
                        <button class="check ${session.done ? 'on' : ''}" data-session-done="${
                          session.id
                        }" aria-pressed="${session.done}" aria-label="Mark ${
                          session.done ? 'not done' : 'done'
                        }" title="${session.done ? 'Mark not done' : 'Mark done'}">
                          ${icon('check')}
                        </button>
                        <span style="flex:1"></span>
                         <button class="icon-btn" data-session-note="${
                           session.id
                         }" title="Edit session or move to another day" aria-label="Edit session">${icon('pencil')}</button>
                        <button class="icon-btn danger" data-session-del="${
                          session.id
                        }" title="Delete session" aria-label="Delete session">${icon(
                          'trash'
                        )}</button>
                      </div>
                    </div>`;
                  })
                  .join('')}
                <button class="add-session-btn" data-add-day="${index}" aria-label="Add session on ${fmtDate(
                  date,
                  'full'
                )}" title="Add session">${icon('plus')}<span>Add session</span></button>
              </div>`;
            })
            .join('')}
        </div>

        <div class="row wrap mt-4" style="justify-content:space-between">
           <span class="tiny faint">Drag a session to move it. On a phone, press and hold first.</span>
          ${
            isCurrent
              ? `<button class="btn btn-secondary btn-sm" data-week="1">Plan next week ${icon(
                  'right'
                )}</button>`
              : `<button class="btn btn-secondary btn-sm" data-week-now>Jump to this week</button>`
          }
        </div>
      </div>
    </div>
  `;

  const gauge = root.querySelector('.plan-gauge-fill');
  if (previous?.getAttribute('stroke-dashoffset') !== gauge.getAttribute('stroke-dashoffset')) {
    animateDash(gauge, previousDash);
  }
  bindPlanDrag($('.week-grid', root), (id, day) => {
    const existing = (getState().plans[activeWeek] || []).find((item) => item.id === id);
    if (!existing || !days[day] || Number(existing.day) === day) return;
    let moved = false;
    update((s) => {
      const target = (s.plans[activeWeek] || []).find((item) => item.id === id);
      if (target && Number(target.day) !== day) {
        target.day = day;
        moved = true;
      }
    });
    if (moved) toast(`Moved to ${fmtDate(days[day], 'weekday')}`);
  });

  $('#add-session').addEventListener('click', () => openAddSession(activeWeek));

  $$('[data-week]', root).forEach((btn) => {
    btn.addEventListener('click', () => {
      planWeek = shiftWeekKey(activeWeek, Number(btn.dataset.week));
      const y = window.scrollY;
      render(root);
      window.scrollTo(0, y);
    });
  });

  $$('[data-week-now]', root).forEach((btn) => {
    btn.addEventListener('click', () => {
      planWeek = currentWeekKey();
      const y = window.scrollY;
      render(root);
      window.scrollTo(0, y);
    });
  });

  $$('[data-add-day]', root).forEach((btn) => {
    btn.addEventListener('click', () =>
      openAddSession(activeWeek, Number(btn.dataset.addDay))
    );
  });

  $$('[data-session-done]', root).forEach((btn) => {
    btn.addEventListener('click', (event) => {
      const id = btn.dataset.sessionDone;
      update((s) => {
        const list = s.plans[activeWeek] || [];
        const session = list.find((x) => x.id === id);
        if (session) session.done = !session.done;
      });
      const next = root.querySelector(`[data-session-done="${CSS.escape(id)}"]`);
      if (next?.getAttribute('aria-pressed') === 'true') next.classList.add('check-celebrate');
      if (event.detail === 0) next?.focus({ preventScroll: true });
    });
  });

  $$('[data-session-note]', root).forEach((btn) => {
    btn.addEventListener('click', () => {
      const session = (getState().plans[activeWeek] || []).find(
        (x) => x.id === btn.dataset.sessionNote
      );
      if (session) openEditSession(session, activeWeek);
    });
  });

  $$('[data-session-del]', root).forEach((btn) => {
    btn.addEventListener('click', async () => {
      const session = (getState().plans[activeWeek] || []).find(
        (x) => x.id === btn.dataset.sessionDel
      );
      if (!session) return;
      const ok = await confirmDialog({
        title: 'Delete this session?',
        message: `“${session.title}” will be removed from ${weekLabelForKey(activeWeek).title}.`,
        confirmText: 'Delete session',
      });
      if (!ok) return;
      update((s) => {
        s.plans[activeWeek] = (s.plans[activeWeek] || []).filter((x) => x.id !== session.id);
        if (!s.plans[activeWeek].length) delete s.plans[activeWeek];
      });
      toast('Session deleted');
    });
  });
}

function openAddSession(activeWeek, dayIndex) {
  const days = weekDaysForKey(activeWeek);
  const defaultDay = Number.isInteger(dayIndex)
    ? dayIndex
    : days.indexOf(todayISO()) >= 0
    ? days.indexOf(todayISO())
    : 0;

  formModal({
    title: 'Add a session',
    body: `
      <div class="field">
        <label>Session</label>
        <input class="input" name="title" placeholder="e.g. Push day · 5 km run" maxlength="80" required />
      </div>
      <div class="field">
        <label>Day</label>
        <select class="select" name="day">
          ${days
            .map(
              (date, i) =>
                `<option value="${i}" ${i === defaultDay ? 'selected' : ''}>${fmtDate(
                  date,
                  'weekday'
                )} ${parseISO(date).getDate()}</option>`
            )
            .join('')}
        </select>
      </div>
      <div class="field">
        <label>Note (optional)</label>
        <textarea class="input" name="comment" rows="2" placeholder="Anything to remember"></textarea>
      </div>`,
    submitText: 'Add to plan',
    onSubmit: (data) => {
      const title = (data.title || '').trim();
      if (!title) {
        toast('Give the session a title', 'error');
        return false;
      }
      update((s) => {
        if (!s.plans[activeWeek]) s.plans[activeWeek] = [];
        s.plans[activeWeek].push({
          id: uid('p'),
          day: Number(data.day) || 0,
          title,
          done: false,
          comment: (data.comment || '').trim(),
        });
      });
      toast('Session added to the plan');
    },
  });
}

function openEditSession(session, activeWeek) {
  const days = weekDaysForKey(activeWeek);
  formModal({
    title: 'Session details',
    body: `
      <div class="field">
        <label for="edit-plan-day">Day</label>
        <select class="select" id="edit-plan-day" name="day">
          ${days.map((date, i) => `<option value="${i}" ${i === Number(session.day) ? 'selected' : ''}>${fmtDate(date, 'full')}</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <label>Session</label>
        <input class="input" name="title" value="${escapeHtml(session.title)}" maxlength="80" required />
      </div>
      <div class="field">
        <label>Comment (optional)</label>
        <textarea class="input" name="comment" rows="3" placeholder="How did it go?">${escapeHtml(
          session.comment || ''
        )}</textarea>
      </div>`,
    submitText: 'Save',
    onSubmit: (data) => {
      const title = (data.title || '').trim();
      if (!title) {
        toast('Give the session a title', 'error');
        return false;
      }
      update((s) => {
        const list = s.plans[activeWeek] || [];
        const target = list.find((x) => x.id === session.id);
        if (target) {
          const day = Number(data.day);
          if (Number.isInteger(day) && days[day]) target.day = day;
          target.title = title;
          target.comment = (data.comment || '').trim();
        }
      });
      toast('Session updated');
    },
  });
}
