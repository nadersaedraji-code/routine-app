import { getState, update } from '../store.js?v=20270102073928';
import {
  $,
  $$,
  icon,
  escapeHtml,
  toast,
  confirmDialog,
  formModal,
  emptyState,
  badge,
  todayISO,
  isoDate,
  addDays,
  sleepTimesForDate,
  parseISO,
  timeToMin,
  minToTime,
  clockToAxis,
  axisToClock,
  deltaInfo,
  fmtDate,
  mean,
  fmtDuration,
} from '../ui.js?v=20270102073928';
import { destroyCharts, sleepChart } from '../charts.js?v=20270102073928';
import { sleepStreak } from '../sleep-streak.js?v=20270102073928';
import {
  currentWeekKey,
  weekDaysForKey,
  weekIndexForKey,
} from '../program.js?v=20270102073928';

const streakStatus = {
  hit: ['flame', 'Wake-up target met'],
  miss: ['x', 'Outside the target window'],
  missing: ['minus', 'No wake-up logged'],
  pending: ['moon', 'Awaiting wake-up'],
};

function avgClock(entries, key) {
  const vals = entries
    .map((e) => e[key])
    .filter(Boolean)
    .map((v) => timeToMin(v))
    .filter((v) => v != null)
    .map((v) => clockToAxis(v));
  if (!vals.length) return null;
  return axisToClock(mean(vals));
}

function nightLabel(date, log) {
  return fmtDate(log.bed ? isoDate(addDays(parseISO(date), -1)) : date, 'medium');
}

function sleepMinutes(log) {
  const wake = timeToMin(log?.wake);
  const bed = timeToMin(log?.bed);
  return wake != null && bed != null ? (wake - bed + 1440) % 1440 : null;
}

export function render(root, requestedWeek) {
  requestedWeek ??= root.querySelector('[data-sleep-week]')?.dataset.sleepWeek;
  const state = getState();
  const wakeTarget = timeToMin(state.settings.wakeTarget) ?? 7 * 60;
  const bedTarget = timeToMin(state.settings.bedTarget) ?? 23 * 60;
  const today = todayISO();
  const streak = sleepStreak(state.sleepLogs, today, wakeTarget);
  const todayLog = state.sleepLogs[today] || {};
  const tomorrow = isoDate(addDays(parseISO(today), 1));
  const tonightLog = state.sleepLogs[tomorrow] || {};
  const todaySleepMinutes = sleepMinutes(todayLog);
  const moonId = `moon${Math.random().toString(36).slice(2, 7)}`;
  const moonSvg = `<svg class="moon-art" viewBox="0 0 200 200" aria-hidden="true">
    <defs>
      <radialGradient id="${moonId}g">
         <stop stop-color="#7CB4F0" stop-opacity=".28"/>
         <stop offset="1" stop-color="#355E93" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="${moonId}m" x1="50" y1="55" x2="145" y2="155" gradientUnits="userSpaceOnUse">
         <stop stop-color="#fdf2d0"/>
         <stop offset=".55" stop-color="#e8c36c"/>
         <stop offset="1" stop-color="#9dbce8"/>
      </linearGradient>
      <mask id="${moonId}k">
        <rect width="200" height="200" fill="#fff"/>
        <circle cx="120" cy="76" r="42" fill="#000"/>
      </mask>
    </defs>
     <circle cx="100" cy="100" r="94" fill="url(#${moonId}g)"/>
     <ellipse cx="100" cy="100" rx="83" ry="59" transform="rotate(-34 100 100)" fill="none" stroke="#9ec4f2" stroke-opacity=".28"/>
     <ellipse cx="100" cy="100" rx="92" ry="65" transform="rotate(-34 100 100)" fill="none" stroke="#f0d58e" stroke-opacity=".24" stroke-dasharray="1 4"/>
    <circle cx="94" cy="104" r="48" fill="url(#${moonId}m)" mask="url(#${moonId}k)" opacity=".95"/>
    <circle cx="154" cy="54" r="2.4" fill="#fff5da" opacity=".82"/>
    <circle cx="168" cy="86" r="1.6" fill="#86b9f5" opacity=".76"/>
    <circle cx="44" cy="48" r="1.5" fill="#f0d084" opacity=".62"/>
    <path d="M34 168c30-14 58-14 86 0s54 14 70 0" fill="none" stroke="#86b9f5" stroke-opacity=".34" stroke-width="1.4" stroke-linecap="round"/>
  </svg>`;

  const sortedLogs = Object.keys(state.sleepLogs)
    .filter((d) => state.sleepLogs[d] && (state.sleepLogs[d].wake || state.sleepLogs[d].bed))
    .sort((a, b) => (a < b ? 1 : -1));
  const currentWeek = currentWeekKey(parseISO(today));
  const oldest = sortedLogs.at(-1);
  const earliest = oldest && state.sleepLogs[oldest].bed ? isoDate(addDays(parseISO(oldest), -1)) : oldest;
  const firstWeek = earliest ? currentWeekKey(parseISO(earliest)) : currentWeek;
  const week = requestedWeek
    && weekIndexForKey(requestedWeek) >= weekIndexForKey(firstWeek)
    && requestedWeek <= currentWeek
    ? requestedWeek
    : currentWeek;
  const weekDates = weekDaysForKey(week);
  const weekEntries = weekDates.map((date) => date <= today ? sleepTimesForDate(state.sleepLogs, date) : {});
  const durations = weekDates.filter((date) => date <= today)
    .map((date) => sleepMinutes(state.sleepLogs[date]))
    .filter((value) => value != null);
  const wakeAvg = avgClock(weekEntries, 'wake');
  const bedAvg = avgClock(weekEntries, 'bed');
  const hasWeekData = weekEntries.some((entry) => entry.wake || entry.bed);

  root.innerHTML = `
    <section class="poster poster-sleep">
      <div class="poster-body">
        <div class="poster-kicker">
          <span>05 / Recovery</span>
        </div>
        <div class="poster-chips">
          <span class="glass-chip">Target ${escapeHtml(state.settings.bedTarget)}–${escapeHtml(state.settings.wakeTarget)}</span>
        </div>
        <h1 class="poster-title">Sleep</h1>
        <p class="poster-sub">${
          todaySleepMinutes != null
            ? `Last night: ${escapeHtml(todayLog.bed)} to ${escapeHtml(todayLog.wake)}.`
            : 'Log your wake-up now and your bedtime tonight, separately.'
        }</p>
        <div class="poster-actions">
          <button class="btn poster-btn" id="sleep-jump">${icon('plus')} Log wake-up or bedtime</button>
        </div>
      </div>
      <div class="poster-art sleep-art">
        ${moonSvg}
        ${
          todaySleepMinutes != null
            ? `<div class="sleep-duration">${fmtDuration(todaySleepMinutes)}</div>
               <div class="sleep-duration-label">last night</div>`
             : `<div class="sleep-duration-label">${todayLog.wake ? 'Wake-up logged' : 'Log your wake-up'}</div>`
        }
      </div>
    </section>

    <section class="card tint-sleep" data-sleep-week="${week}" aria-labelledby="sleep-week-title">
      <div class="card-head">
        <h2 class="card-title sleep" id="sleep-week-title">${icon('chart')} Weekly sleep</h2>
        <div class="row wrap sleep-week-nav" role="group" aria-label="Choose a sleep week">
          <button type="button" class="icon-btn" data-sleep-week-step="-1" aria-label="Previous week" ${week <= firstWeek ? 'disabled' : ''}>${icon('left')}</button>
          <span class="card-hint">${week === currentWeek ? 'This week · ' : ''}${fmtDate(week, 'short')} – ${fmtDate(weekDates[6], 'short')}</span>
          <button type="button" class="icon-btn" data-sleep-week-step="1" aria-label="Next week" ${week >= currentWeek ? 'disabled' : ''}>${icon('right')}</button>
        </div>
      </div>
      <dl class="sleep-week-stats">
        <div><dt>Average sleep</dt><dd>${durations.length ? fmtDuration(mean(durations)) : '—'}</dd></div>
        <div><dt>Average bedtime</dt><dd>${bedAvg != null ? minToTime(bedAvg) : '—'}</dd></div>
        <div><dt>Average wake-up</dt><dd>${wakeAvg != null ? minToTime(wakeAvg) : '—'}</dd></div>
        <div><dt>Complete nights</dt><dd>${durations.length}</dd></div>
      </dl>
      <p class="tiny muted">Average sleep uses nights with both times logged, counted on the morning you woke up.</p>
      ${hasWeekData
        ? `<div class="chart-wrap sleep-chart-wrap mt-3">
             <canvas id="sleep-chart" role="img" aria-label="This week’s bedtime and wake-up times. Tap a point to see its time. Dashed lines show your targets."></canvas>
             <output id="sleep-point-time" class="sleep-point-time" hidden></output>
           </div>`
        : emptyState({ iconName: 'moon', title: 'No sleep logged this week', text: 'Weekly averages will appear as you log bedtime and wake-up.' })}
    </section>

    <section class="card sleep-streak" aria-labelledby="sleep-streak-title">
      <div class="card-head">
        <h2 class="card-title sleep" id="sleep-streak-title">${icon('flame')} Sleep streak</h2>
        <span class="card-hint">Within 15 min, early or late</span>
      </div>
      <div class="sleep-streak-summary${streak.current ? ' is-lit' : ''}">
        <div class="streak-emblem" aria-hidden="true">
          <svg viewBox="0 0 96 96">
            <defs>
              <linearGradient id="${moonId}ember" x2="0" y2="100%">
                <stop stop-color="#f8dda0"/><stop offset="1" stop-color="#d58052"/>
              </linearGradient>
            </defs>
            <circle class="streak-orbit" cx="48" cy="48" r="44"/>
            <circle class="streak-orbit-inner" cx="48" cy="48" r="36"/>
            <path class="streak-flame" fill="url(#${moonId}ember)" d="M51 18c4 16-9 20-7 32 7-1 11-7 13-13 9 10 14 17 14 25a23 23 0 0 1-46 0c0-11 7-21 17-28-3 10 1 14 1 14-1-12 8-18 8-30Z"/>
            <path class="streak-flame-core" d="M51 52c0 8-12 12-12 20a10 10 0 0 0 20 0c0-7-4-10-8-20Z"/>
          </svg>
        </div>
        <div class="sleep-streak-metric"><span>Current streak</span><b>${streak.current} <small>${streak.current === 1 ? 'day' : 'days'}</small></b></div>
        <div class="sleep-streak-metric streak-best"><span>Personal best</span><b>${streak.best} <small>${streak.best === 1 ? 'day' : 'days'}</small></b></div>
      </div>
      <ol class="sleep-streak-strip" aria-label="Last seven days">
        ${streak.recent.map(({ date, status }) => {
          const [symbol, description] = streakStatus[status];
          const label = `${fmtDate(date, 'medium')}: ${description}`;
          return `<li class="sleep-streak-${status}" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}">
            <span aria-hidden="true">${escapeHtml(fmtDate(date, 'day'))}</span>
            <i aria-hidden="true">${icon(symbol)}</i>
            <small aria-hidden="true">${Number(date.slice(-2))}</small>
          </li>`;
        }).join('')}
      </ol>
      <p class="sleep-streak-key">${icon('flame')} Within 15 min of ${minToTime(wakeTarget)} <span>·</span> ${icon('moon')} Awaiting wake-up</p>
    </section>

    <div class="grid-2">
      <div class="card">
        <div class="card-head">
          <div class="card-title">${icon('sunrise')} Wake-up</div>
        </div>
        <form id="sleep-form">
          <div class="form-grid">
            <div class="field">
              <label for="sleep-date">Date you woke up</label>
              <input class="input" type="date" id="sleep-date" name="date" value="${today}" required />
            </div>
            <div class="field">
              <label for="sleep-wake">Wake time</label>
              <input class="input" type="time" id="sleep-wake" name="wake" value="${escapeHtml(todayLog.wake || '')}" required />
            </div>
          </div>
          <div class="field mt-3">
            <label for="sleep-note">Note (optional)</label>
            <textarea class="input" id="sleep-note" name="note" rows="2" placeholder="How did you sleep?">${escapeHtml(
              todayLog.note || ''
            )}</textarea>
          </div>
          <div class="row wrap mt-4">
            <button class="btn btn-primary" type="submit">${icon('check')} Save wake-up</button>
          </div>
        </form>
      </div>

      <div class="card">
        <div class="card-head">
          <div class="card-title sleep">${icon('moon')} Bedtime</div>
        </div>
        <form id="bed-form">
          <div class="form-grid">
            <div class="field">
              <label for="bed-date">Date you went to bed</label>
              <input class="input" type="date" id="bed-date" value="${today}" required />
            </div>
            <div class="field">
              <label for="sleep-bed">Bedtime</label>
              <input class="input" type="time" id="sleep-bed" value="${escapeHtml(tonightLog.bed || '')}" required />
            </div>
          </div>
           <p class="tiny faint mt-3">Bedtime is shown on the date you choose. You can log the next morning’s wake-up separately.</p>
          <div class="row wrap mt-4">
            <button class="btn btn-primary" type="submit">${icon('check')} Save bedtime</button>
          </div>
        </form>
      </div>
    </div>

    <div class="card">
        <div class="card-head">
          <div class="card-title sleep">${icon('target')} Your targets</div>
          <span class="card-hint">Saved automatically</span>
        </div>
        <div class="form-grid">
          <div class="field">
            <label for="target-wake">Target wake-up</label>
            <input class="input" type="time" id="target-wake" value="${escapeHtml(state.settings.wakeTarget)}" />
          </div>
          <div class="field">
            <label for="target-bed">Target bedtime</label>
            <input class="input" type="time" id="target-bed" value="${escapeHtml(state.settings.bedTarget)}" />
          </div>
        </div>
        <p class="tiny faint mt-3" style="line-height:1.6">
          History shows how far each time was from its target.
        </p>
        <div class="divider"></div>
        <div class="row wrap">
          ${badge('Within 15 min', 'green')}
          ${badge('16–45 min away', 'amber')}
          ${badge('Over 45 min away', 'red')}
        </div>
    </div>

    <div class="card">
      <div class="card-head">
        <div class="card-title data">${icon('calendar')} Sleep history</div>
        <span class="card-hint">${sortedLogs.length} night${sortedLogs.length === 1 ? '' : 's'} logged</span>
      </div>
      ${
        sortedLogs.length
          ? `<div class="list">${sortedLogs
              .map((date) => {
                 const log = state.sleepLogs[date];
                 const label = escapeHtml(nightLabel(date, log));
                const wake = timeToMin(log.wake);
                const bed = timeToMin(log.bed);
                const wd = wake != null ? deltaInfo(wake, wakeTarget) : null;
                const bd = bed != null ? deltaInfo(bed, bedTarget) : null;
                return `
                <div class="list-item">
                  <button class="grow" data-edit="${date}" style="background:none;border:0;padding:0;text-align:left;color:inherit;cursor:pointer">
                    <div class="spread" style="justify-content:flex-start;gap:10px;flex-wrap:wrap">
                       <div class="list-title">${log.bed ? 'Night of ' : 'Wake-up · '}${label}</div>
                      ${wd ? badge(wd.label, wd.tone) : ''}
                      ${bd ? badge(`bed ${bd.label}`, bd.tone) : ''}
                    </div>
                    <div class="list-sub">
                       ${log.bed ? `Bed ${escapeHtml(log.bed)} · ` : ''}
                       ${log.wake ? `Up ${escapeHtml(log.wake)}${log.bed ? ` on ${escapeHtml(fmtDate(date, 'short'))}` : ''}` : 'Wake-up not logged'}
                      ${log.note ? ` · ${escapeHtml(log.note)}` : ''}
                    </div>
                  </button>
                  <div class="list-side">
                     <button class="icon-btn" data-edit="${date}" aria-label="Edit ${label}">${icon('pencil')}</button>
                     <button class="icon-btn danger" data-delete="${date}" aria-label="Delete ${label}">${icon('trash')}</button>
                  </div>
                </div>`;
              })
              .join('')}</div>`
          : emptyState({
              iconName: 'calendar',
              title: 'Nothing logged yet',
              text: 'Your nights will be listed here, newest first.',
            })
      }
    </div>
  `;

  /* sleep jump */
  const sleepJump = $('#sleep-jump');
  if (sleepJump) {
    sleepJump.addEventListener('click', () => {
      const formEl = $('#sleep-form');
      if (!formEl) return;
      const top = formEl.getBoundingClientRect().top + window.scrollY - 24;
      window.scrollTo({ top, behavior: 'smooth' });
    });
  }

  /* targets */
  $('#target-wake').addEventListener('change', (e) => {
    if (!e.target.value) return;
    update((s) => {
      s.settings.wakeTarget = e.target.value;
    });
    toast('Wake target updated');
  });
  $('#target-bed').addEventListener('change', (e) => {
    if (!e.target.value) return;
    update((s) => {
      s.settings.bedTarget = e.target.value;
    });
    toast('Bedtime target updated');
  });

  /* log form */
  const form = $('#sleep-form');
  const dateInput = $('#sleep-date');
  const wakeInput = $('#sleep-wake');
  const bedForm = $('#bed-form');
  const bedDateInput = $('#bed-date');
  const bedInput = $('#sleep-bed');
  const noteInput = $('#sleep-note');

  dateInput.addEventListener('change', () => {
    const log = getState().sleepLogs[dateInput.value];
    wakeInput.value = (log && log.wake) || '';
    noteInput.value = (log && log.note) || '';
  });

  bedDateInput.addEventListener('change', () => {
    if (!bedDateInput.value) {
      bedInput.value = '';
      return;
    }
    const wakeDate = isoDate(addDays(parseISO(bedDateInput.value), 1));
    bedInput.value = getState().sleepLogs[wakeDate]?.bed || '';
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const date = dateInput.value;
    const wake = wakeInput.value;
    const note = noteInput.value.trim();
    if (!date || !wake) return;
    update((s) => {
      s.sleepLogs[date] = { ...(s.sleepLogs[date] || {}), wake, note };
    });
    toast('Wake-up saved');
  });

  bedForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const bedDate = bedDateInput.value;
    const bed = bedInput.value;
    if (!bedDate || !bed) return;
    const wakeDate = isoDate(addDays(parseISO(bedDate), 1));
    update((s) => {
      s.sleepLogs[wakeDate] = { ...(s.sleepLogs[wakeDate] || {}), bed };
    });
    toast(`Bedtime saved for ${fmtDate(bedDate, 'short')}`);
  });

  /* history actions */
  $$('[data-delete]', root).forEach((btn) => {
    btn.addEventListener('click', async () => {
      const date = btn.dataset.delete;
      const ok = await confirmDialog({
        title: 'Delete this night?',
        message: `The sleep log labeled ${nightLabel(date, getState().sleepLogs[date] || {})} will be removed.`,
        confirmText: 'Delete night',
      });
      if (!ok) return;
      update((s) => {
        delete s.sleepLogs[date];
      });
      toast('Night deleted');
    });
  });

  $$('[data-edit]', root).forEach((btn) => {
    btn.addEventListener('click', () => openEditor(btn.dataset.edit));
  });

  $$('[data-sleep-week-step]', root).forEach((button) => {
    button.addEventListener('click', () => {
      const step = Number(button.dataset.sleepWeekStep);
      destroyCharts();
      render(root, isoDate(addDays(parseISO(week), step * 7)));
      const next = $(`[data-sleep-week-step="${step}"]:not(:disabled)`, root)
        || $('[data-sleep-week-step]:not(:disabled)', root);
      next?.focus({ preventScroll: true });
    });
  });

  if (hasWeekData) {
    const series = (key) => weekEntries.map((entry) => {
      const time = timeToMin(entry[key]);
      return time == null ? null : clockToAxis(time);
    });
    const chart = sleepChart($('#sleep-chart'), {
      dates: weekDates,
      wake: series('wake'),
      bed: series('bed'),
      wakeTarget: state.settings.wakeTarget,
      bedTarget: state.settings.bedTarget,
    });
    if (chart) bindChartPointLabel(root, chart);
  }
}

function bindChartPointLabel(root, chart) {
  const { canvas } = chart;
  const label = $('#sleep-point-time', root);
  chart.options.onResize = () => { label.hidden = true; };
  function selectPoint(event) {
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) * chart.width / rect.width;
    const y = (event.clientY - rect.top) * chart.height / rect.height;
    const { left, right } = chart.chartArea;
    let closest = null;
    let distance = 20;

    // Only the two logged series can be selected, even near a target line.
    for (const index of [0, 1]) {
      if (!chart.isDatasetVisible(index)) continue;
      chart.getDatasetMeta(index).data.forEach((point, day) => {
        if (point.skip) return;
        const pos = point.getCenterPoint();
        if (pos.x < left - 1 || pos.x > right + 1) return;
        const gap = Math.hypot(x - pos.x, y - pos.y);
        if (gap >= distance) return;
        distance = gap;
        closest = { ...pos, time: chart.data.datasets[index].data[day] };
      });
    }
    label.hidden = !closest;
    if (!closest) return;

    label.value = minToTime(axisToClock(closest.time));
    const center = closest.x * rect.width / chart.width;
    const halfWidth = label.offsetWidth / 2;
    label.style.left = `${Math.max(halfWidth, Math.min(rect.width - halfWidth, center))}px`;
    label.style.top = `${closest.y * rect.height / chart.height - 7}px`;
  }
  canvas.addEventListener('click', selectPoint);
  canvas.addEventListener('pointerup', (event) => {
    if (event.pointerType === 'touch') selectPoint(event);
  });
}

function openEditor(date) {
  const log = getState().sleepLogs[date] || { wake: '', bed: '', note: '' };
  const label = nightLabel(date, log);
  const { root, close } = formModal({
    title: `Edit ${label}`,
    body: `
      <div class="form-grid">
        <div class="field">
          <label>Wake time · ${escapeHtml(fmtDate(date, 'short'))}</label>
          <input class="input" type="time" name="wake" value="${escapeHtml(log.wake || '')}" />
        </div>
        <div class="field">
          <label>Bedtime · ${escapeHtml(fmtDate(isoDate(addDays(parseISO(date), -1)), 'short'))}</label>
          <input class="input" type="time" name="bed" value="${escapeHtml(log.bed || '')}" />
        </div>
      </div>
      <div class="field">
        <label>Note (optional)</label>
        <textarea class="input" name="note" rows="2">${escapeHtml(log.note || '')}</textarea>
      </div>`,
    submitText: 'Save changes',
    extraHtml: `<button type="button" class="btn btn-danger" data-del>${icon('trash')} Delete</button>`,
    onSubmit: (data) => {
      if (!data.wake && !data.bed) {
        toast('Add a wake time or bedtime, or delete the night');
        return false;
      }
      update((s) => {
        s.sleepLogs[date] = {
          wake: data.wake,
          bed: data.bed,
          note: (data.note || '').trim(),
        };
      });
      toast('Night updated');
    },
  });

  $(`[data-del]`, root).addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: 'Delete this night?',
      message: `The sleep log labeled ${label} will be removed.`,
      confirmText: 'Delete night',
    });
    if (!ok) return;
    close();
    update((s) => {
      delete s.sleepLogs[date];
    });
    toast('Night deleted');
  });
}
