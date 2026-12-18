import { getState, update } from '../store.js?v=20261218183426';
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
  fmtDate,
  clamp,
} from '../ui.js?v=20261218183426';
import { bindTaskDrag } from '../task-drag.js?v=20261218183426';

const GROUP_TONES = [
  { id: 'jade', label: 'Jade' },
  { id: 'amber', label: 'Amber' },
  { id: 'slate', label: 'Slate' },
  { id: 'plum', label: 'Plum' },
  { id: 'terracotta', label: 'Terracotta' },
];

let selectedGroup = 'all';
const expandedCompleted = new Set();

function normalizeGroups(state) {
  if (!Array.isArray(state.taskGroups)) state.taskGroups = [];
  return state.taskGroups;
}

function taskProgress(task) {
  if (task.done) return 100;
  const n = Number(task.progress);
  return Number.isFinite(n) ? clamp(Math.round(n), 0, 100) : 0;
}

function progressTier(pct) {
  if (pct >= 100) return 'done';
  if (pct >= 60) return 'high';
  if (pct > 0) return 'mid';
  return 'empty';
}

function formatDue(dueDate, today) {
  if (!dueDate || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) return null;
  if (dueDate === today) return { text: 'Today', tone: 'today' };
  if (dueDate < today) return { text: `Overdue · ${fmtDate(dueDate, 'short')}`, tone: 'overdue' };
  return { text: fmtDate(dueDate, 'short'), tone: 'upcoming' };
}

function heroDial(avgPct, doneCount, totalCount) {
  const r = 68;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - clamp(avgPct, 0, 100) / 100);
  return `
    <div class="poster-art tasks-art">
      <svg class="tasks-dial" viewBox="0 0 164 164" aria-hidden="true">
        <defs>
          <linearGradient id="tasks-dial-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#f0ce8b"/>
            <stop offset="55%" stop-color="#9dd8b4"/>
            <stop offset="100%" stop-color="#5db89e"/>
          </linearGradient>
        </defs>
        <circle class="tasks-dial-rim" cx="82" cy="82" r="76"/>
        <circle class="tasks-dial-track" cx="82" cy="82" r="${r}"/>
        <circle class="tasks-dial-fill" cx="82" cy="82" r="${r}"
          stroke="url(#tasks-dial-grad)"
          stroke-dasharray="${circ.toFixed(2)}"
          stroke-dashoffset="${offset.toFixed(2)}"
          transform="rotate(-90 82 82)"/>
      </svg>
      <div class="tasks-dial-readout">
        <strong>${avgPct}<em>%</em></strong>
        <span>${totalCount ? `${doneCount}/${totalCount} done` : 'ready'}</span>
      </div>
    </div>`;
}

function renderTaskRow(group, task, today) {
  const pct = taskProgress(task);
  const tier = progressTier(pct);
  const due = !task.done ? formatDue(task.dueDate, today) : null;

  return `
    <div class="task-item ${task.done ? 'is-done' : ''}" data-task-id="${escapeHtml(task.id)}" data-group-id="${escapeHtml(group.id)}">
      <div class="task-row-top">
        ${task.done ? '' : `<button type="button" class="task-grip"
          data-drag-handle="task" data-drag-id="${escapeHtml(task.id)}"
          title="Drag to reorder" aria-label="Reorder ${escapeHtml(task.title)}">${icon('grip')}</button>`}
        <button type="button" class="check ${task.done ? 'on' : ''}"
          data-task-toggle="${escapeHtml(task.id)}" data-group="${escapeHtml(group.id)}"
          aria-pressed="${task.done}"
          aria-label="Mark ${escapeHtml(task.title)} ${task.done ? 'not done' : 'done'}">
          ${icon('check')}
        </button>
        <div class="task-main">
          <div class="task-title-line">
            <span class="task-title">${escapeHtml(task.title)}</span>
            ${due ? `<span class="task-due is-${due.tone}">${escapeHtml(due.text)}</span>` : ''}
          </div>
          ${task.note ? `<div class="task-note">${escapeHtml(task.note)}</div>` : ''}
        </div>
        <div class="task-actions">
          <button type="button" class="icon-btn" data-task-edit="${escapeHtml(task.id)}" data-group="${escapeHtml(group.id)}"
            title="Edit task" aria-label="Edit ${escapeHtml(task.title)}">${icon('pencil')}</button>
          <button type="button" class="icon-btn danger" data-task-del="${escapeHtml(task.id)}" data-group="${escapeHtml(group.id)}"
            title="Delete task" aria-label="Delete ${escapeHtml(task.title)}">${icon('trash')}</button>
        </div>
      </div>

      ${!task.done ? `
        <div class="task-progress-row" data-tier="${tier}">
          <div class="task-slider-wrap">
            <div class="task-slider-track" aria-hidden="true">
              <div class="task-slider-ticks"><i></i><i></i><i></i></div>
              <div class="task-slider-fill" style="width:${pct}%"></div>
              <div class="task-slider-thumb" style="left:${pct}%"></div>
            </div>
            <input type="range" class="task-slider-input"
              min="0" max="100" step="5" value="${pct}"
              data-task-progress="${escapeHtml(task.id)}" data-group="${escapeHtml(group.id)}"
              aria-label="Progress for ${escapeHtml(task.title)}"
              aria-valuetext="${pct} percent" />
          </div>
          <span class="task-pct" data-pct-label>${pct}%</span>
        </div>` : `
        <div class="task-done-meta">
          <span class="task-pct is-done">100%</span>
        </div>`}
    </div>`;
}

function renderGroupCard(group, today, focused, sortable) {
  const tasks = Array.isArray(group.tasks) ? group.tasks : [];
  const active = tasks.filter((t) => !t.done);
  const completed = tasks.filter((t) => t.done);
  const avg = tasks.length
    ? Math.round(tasks.reduce((sum, t) => sum + taskProgress(t), 0) / tasks.length)
    : 0;
  const tone = GROUP_TONES.some((t) => t.id === group.color) ? group.color : 'jade';
  const showCompleted = expandedCompleted.has(group.id);

  return `
    <article class="card task-group tone-${tone} ${focused ? 'is-focused' : ''}" data-group-card="${escapeHtml(group.id)}">
      <div class="task-group-head">
        <div class="task-group-title-wrap">
          ${sortable ? `<button type="button" class="task-grip task-group-grip"
            data-drag-handle="group" data-drag-id="${escapeHtml(group.id)}"
            title="Drag to reorder this list" aria-label="Reorder list ${escapeHtml(group.name)}">${icon('grip')}</button>` : ''}
          <span class="task-group-dot" aria-hidden="true"></span>
          <div>
            <h2 class="task-group-name">${escapeHtml(group.name)}</h2>
            <div class="task-group-sub">${
              tasks.length
                ? `${completed.length} of ${tasks.length} done · ${avg}% overall`
                : 'No tasks yet'
            }</div>
          </div>
        </div>
        <div class="task-group-tools">
          <button type="button" class="icon-btn" data-group-edit="${escapeHtml(group.id)}"
            title="Edit list" aria-label="Edit ${escapeHtml(group.name)}">${icon('pencil')}</button>
          <button type="button" class="icon-btn danger" data-group-del="${escapeHtml(group.id)}"
            title="Delete list" aria-label="Delete ${escapeHtml(group.name)}">${icon('trash')}</button>
        </div>
      </div>

      <div class="task-group-meter" role="progressbar" aria-label="${escapeHtml(group.name)} progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${avg}">
        <div class="task-group-meter-fill" style="width:${avg}%"></div>
      </div>

      <form class="task-quick-add" data-quick-add="${escapeHtml(group.id)}">
        <span class="task-quick-icon" aria-hidden="true">${icon('plus')}</span>
        <input class="task-quick-input" name="title" placeholder="Add a task to ${escapeHtml(group.name)}…" maxlength="120" autocomplete="off" />
        <button type="submit" class="task-quick-submit" aria-label="Add task">Add</button>
      </form>

      ${active.length
        ? `<div class="task-list">${active.map((task) => renderTaskRow(group, task, today)).join('')}</div>`
        : completed.length
          ? `<div class="task-all-done">${icon('check')}<span>Everything in this list is done.</span></div>`
          : `<div class="task-empty-inline">Add your first task above, then slide its bar to track progress.</div>`
      }

      ${completed.length ? `
        <div class="task-completed-section ${showCompleted ? 'is-open' : ''}">
          <div class="task-completed-head">
            <button type="button" class="task-completed-toggle" data-toggle-completed="${escapeHtml(group.id)}" aria-expanded="${showCompleted}">
              <span class="task-chevron">${icon('down')}</span>
              <span>Completed (${completed.length})</span>
            </button>
            ${showCompleted ? `<button type="button" class="task-clear-done" data-clear-completed="${escapeHtml(group.id)}">Clear</button>` : ''}
          </div>
          ${showCompleted
            ? `<div class="task-list is-completed">${completed.map((task) => renderTaskRow(group, task, today)).join('')}</div>`
            : ''}
        </div>` : ''}
    </article>`;
}

export function render(root) {
  const state = getState();
  const groups = normalizeGroups(state);
  const today = todayISO();

  if (selectedGroup !== 'all' && !groups.some((g) => g.id === selectedGroup)) {
    selectedGroup = 'all';
  }

  const visibleGroups = selectedGroup === 'all'
    ? groups
    : groups.filter((g) => g.id === selectedGroup);

  const scopedTasks = visibleGroups.flatMap((g) => Array.isArray(g.tasks) ? g.tasks : []);
  const totalCount = scopedTasks.length;
  const doneCount = scopedTasks.filter((t) => t.done).length;
  const activeCount = totalCount - doneCount;
  const inProgressCount = scopedTasks.filter((t) => !t.done && taskProgress(t) > 0).length;
  const avgPct = totalCount
    ? Math.round(scopedTasks.reduce((sum, t) => sum + taskProgress(t), 0) / totalCount)
    : 0;
  const focusedGroup = selectedGroup === 'all' ? null : visibleGroups[0] || null;

  root.innerHTML = `
    <div class="tasks-shell">
      <section class="poster poster-tasks">
        <div class="poster-body">
          <div class="poster-kicker">
            <span>06 / Focus &amp; Lists</span>
          </div>
          <div class="poster-chips">
            <span class="glass-chip">${focusedGroup ? escapeHtml(focusedGroup.name) : `${groups.length} ${groups.length === 1 ? 'list' : 'lists'}`}</span>
            ${inProgressCount ? `<span class="glass-chip">${inProgressCount} in progress</span>` : ''}
          </div>
          <h1 class="poster-title">Tasks<em>.</em></h1>
          <p class="poster-sub">${
            !totalCount
              ? 'Organize tasks into lists and slide each bar to track how far along you are.'
              : doneCount === totalCount
                ? 'Every task in view is complete.'
                : `${activeCount} open ${activeCount === 1 ? 'task' : 'tasks'} · ${avgPct}% average progress.`
          }</p>
          <div class="poster-actions">
            <button type="button" class="btn poster-btn" id="tasks-new-task">${icon('plus')} New task</button>
            <button type="button" class="btn poster-btn-ghost" id="tasks-new-group">${icon('layers')} New list</button>
          </div>
        </div>
        ${heroDial(avgPct, doneCount, totalCount)}
        <div class="poster-stats">
          <div class="poster-stat"><b>${activeCount}</b><span>Open</span></div>
          <div class="poster-stat"><b>${inProgressCount}</b><span>In progress</span></div>
          <div class="poster-stat"><b>${doneCount}</b><span>Completed</span></div>
          <div class="poster-stat"><b>${groups.length}</b><span>Lists</span></div>
        </div>
      </section>

      ${groups.length ? `
        <div class="task-tabs-bar" role="tablist" aria-label="Task lists">
          <button type="button" role="tab" class="task-tab ${selectedGroup === 'all' ? 'active' : ''}"
            aria-selected="${selectedGroup === 'all'}" data-select-group="all">
            <span>All lists</span>
            <em>${groups.reduce((n, g) => n + (g.tasks || []).filter((t) => !t.done).length, 0)}</em>
          </button>
          ${groups.map((g) => {
            const open = (g.tasks || []).filter((t) => !t.done).length;
            const tone = GROUP_TONES.some((t) => t.id === g.color) ? g.color : 'jade';
            const active = selectedGroup === g.id;
            return `<button type="button" role="tab" class="task-tab tone-${tone} ${active ? 'active' : ''}"
              aria-selected="${active}" data-select-group="${escapeHtml(g.id)}">
              <i class="task-tab-dot" aria-hidden="true"></i>
              <span>${escapeHtml(g.name)}</span>
              <em>${open}</em>
            </button>`;
          }).join('')}
          <button type="button" class="task-tab task-tab-add" id="tabs-new-group">
            ${icon('plus')}<span>New list</span>
          </button>
        </div>

        <div class="task-board ${focusedGroup ? 'is-single' : ''}">
          ${visibleGroups.map((group) => renderGroupCard(group, today, Boolean(focusedGroup), visibleGroups.length > 1)).join('')}
        </div>
      ` : `
        <div class="card">
          ${emptyState({
            iconName: 'plan',
            title: 'Create your first task list',
            text: 'Group your tasks by project or area — like Personal, Work, or Errands — and track progress on every item.',
            action: `<button type="button" class="btn btn-primary" id="empty-new-group">${icon('plus')} Create a list</button>`,
          })}
        </div>
      `}
    </div>
  `;

  /* header & empty actions */
  $('#tasks-new-group', root)?.addEventListener('click', () => openGroupModal());
  $('#tabs-new-group', root)?.addEventListener('click', () => openGroupModal());
  $('#empty-new-group', root)?.addEventListener('click', () => openGroupModal());
  $('#tasks-new-task', root)?.addEventListener('click', () => {
    const defaultGroup = focusedGroup ? focusedGroup.id : groups[0]?.id || '';
    openTaskModal({ groupId: defaultGroup });
  });

  /* group tabs */
  $$('[data-select-group]', root).forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedGroup = btn.dataset.selectGroup;
      render(root);
    });
  });

  /* quick-add forms */
  $$('[data-quick-add]', root).forEach((form) => {
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const groupId = form.dataset.quickAdd;
      const input = $('.task-quick-input', form);
      const title = (input.value || '').trim();
      if (!title) {
        input.focus();
        return;
      }
      const now = new Date().toISOString();
      update((s) => {
        const g = normalizeGroups(s).find((x) => x.id === groupId);
        if (!g) return;
        if (!Array.isArray(g.tasks)) g.tasks = [];
        g.tasks.unshift({
          id: uid('t'),
          title,
          note: '',
          progress: 0,
          done: false,
          dueDate: '',
          createdAt: now,
          updatedAt: now,
        });
      });
      toast('Task added');
      const nextInput = root.querySelector(`[data-quick-add="${CSS.escape(groupId)}"] .task-quick-input`);
      nextInput?.focus({ preventScroll: true });
    });
  });

  /* inline progress slider: live preview on input, persist on change */
  $$('[data-task-progress]', root).forEach((slider) => {
    const row = slider.closest('.task-progress-row');
    const fill = $('.task-slider-fill', row);
    const thumb = $('.task-slider-thumb', row);
    const label = $('[data-pct-label]', row);

    slider.addEventListener('input', () => {
      const value = clamp(Number(slider.value) || 0, 0, 100);
      if (fill) fill.style.width = `${value}%`;
      if (thumb) thumb.style.left = `${value}%`;
      if (label) label.textContent = `${value}%`;
      if (row) row.dataset.tier = progressTier(value);
      slider.setAttribute('aria-valuetext', `${value} percent`);
    });

    slider.addEventListener('change', () => {
      const value = clamp(Number(slider.value) || 0, 0, 100);
      const groupId = slider.dataset.group;
      const taskId = slider.dataset.taskProgress;
      update((s) => {
        const g = normalizeGroups(s).find((x) => x.id === groupId);
        const task = g?.tasks?.find((t) => t.id === taskId);
        if (!task) return;
        task.progress = value;
        task.done = value >= 100;
        if (value < 100) task.prevProgress = value;
        task.updatedAt = new Date().toISOString();
      });
      if (value >= 100) toast('Task completed');
    });
  });

  /* toggle task completion */
  $$('[data-task-toggle]', root).forEach((btn) => {
    btn.addEventListener('click', () => {
      const groupId = btn.dataset.group;
      const taskId = btn.dataset.taskToggle;
      let becameDone = false;
      update((s) => {
        const g = normalizeGroups(s).find((x) => x.id === groupId);
        const task = g?.tasks?.find((t) => t.id === taskId);
        if (!task) return;
        if (task.done) {
          task.done = false;
          const prev = Number(task.prevProgress);
          task.progress = Number.isFinite(prev) && prev >= 0 && prev < 100 ? prev : 0;
        } else {
          task.prevProgress = taskProgress(task) < 100 ? taskProgress(task) : 0;
          task.done = true;
          task.progress = 100;
          becameDone = true;
        }
        task.updatedAt = new Date().toISOString();
      });
      if (becameDone) {
        const next = root.querySelector(`[data-task-toggle="${CSS.escape(taskId)}"]`);
        next?.classList.add('check-celebrate');
      }
    });
  });

  /* edit & delete tasks */
  $$('[data-task-edit]', root).forEach((btn) => {
    btn.addEventListener('click', () => {
      const groupId = btn.dataset.group;
      const taskId = btn.dataset.taskEdit;
      const group = normalizeGroups(getState()).find((g) => g.id === groupId);
      const task = group?.tasks?.find((t) => t.id === taskId);
      if (group && task) openTaskModal({ groupId, task });
    });
  });

  $$('[data-task-del]', root).forEach((btn) => {
    btn.addEventListener('click', async () => {
      const groupId = btn.dataset.group;
      const taskId = btn.dataset.taskDel;
      const group = normalizeGroups(getState()).find((g) => g.id === groupId);
      const task = group?.tasks?.find((t) => t.id === taskId);
      if (!task) return;
      const ok = await confirmDialog({
        title: 'Delete this task?',
        message: `“${task.title}” will be removed from ${group.name}.`,
        confirmText: 'Delete task',
      });
      if (!ok) return;
      update((s) => {
        const g = normalizeGroups(s).find((x) => x.id === groupId);
        if (g && Array.isArray(g.tasks)) {
          g.tasks = g.tasks.filter((t) => t.id !== taskId);
        }
      });
      toast('Task deleted');
    });
  });

  /* completed drawer toggle & clear */
  $$('[data-toggle-completed]', root).forEach((btn) => {
    btn.addEventListener('click', () => {
      const groupId = btn.dataset.toggleCompleted;
      if (expandedCompleted.has(groupId)) expandedCompleted.delete(groupId);
      else expandedCompleted.add(groupId);
      render(root);
    });
  });

  $$('[data-clear-completed]', root).forEach((btn) => {
    btn.addEventListener('click', async () => {
      const groupId = btn.dataset.clearCompleted;
      const group = normalizeGroups(getState()).find((g) => g.id === groupId);
      if (!group) return;
      const count = (group.tasks || []).filter((t) => t.done).length;
      const ok = await confirmDialog({
        title: 'Clear completed tasks?',
        message: `${count} completed ${count === 1 ? 'task' : 'tasks'} will be removed from ${group.name}.`,
        confirmText: 'Clear completed',
      });
      if (!ok) return;
      expandedCompleted.delete(groupId);
      update((s) => {
        const g = normalizeGroups(s).find((x) => x.id === groupId);
        if (g && Array.isArray(g.tasks)) g.tasks = g.tasks.filter((t) => !t.done);
      });
      toast('Completed tasks cleared');
    });
  });

  /* edit & delete groups */
  $$('[data-group-edit]', root).forEach((btn) => {
    btn.addEventListener('click', () => {
      const group = normalizeGroups(getState()).find((g) => g.id === btn.dataset.groupEdit);
      if (group) openGroupModal(group);
    });
  });

  $$('[data-group-del]', root).forEach((btn) => {
    btn.addEventListener('click', async () => {
      const group = normalizeGroups(getState()).find((g) => g.id === btn.dataset.groupDel);
      if (!group) return;
      const count = (group.tasks || []).length;
      const ok = await confirmDialog({
        title: 'Delete this list?',
        message: count
          ? `“${group.name}” and its ${count} ${count === 1 ? 'task' : 'tasks'} will be permanently removed.`
          : `“${group.name}” will be removed.`,
        confirmText: 'Delete list',
      });
      if (!ok) return;
      if (selectedGroup === group.id) selectedGroup = 'all';
      expandedCompleted.delete(group.id);
      update((s) => {
        s.taskGroups = normalizeGroups(s).filter((g) => g.id !== group.id);
      });
      toast('List deleted');
    });
  });

  /* drag to reorder lists and the tasks inside them */
  bindTaskDrag($('.task-board', root), {
    onReorderTasks: (list, ids) => {
      const groupId = list.closest('[data-group-card]')?.dataset.groupCard;
      if (!groupId) return;
      update((s) => {
        const group = normalizeGroups(s).find((g) => g.id === groupId);
        if (!group || !Array.isArray(group.tasks)) return;
        const byId = new Map(group.tasks.map((task) => [task.id, task]));
        const ordered = ids.map((id) => byId.get(id)).filter(Boolean);
        const rest = group.tasks.filter((task) => !ids.includes(task.id));
        group.tasks = [...ordered, ...rest];
      });
    },
    onReorderGroups: (board, ids) => {
      update((s) => {
        const groups = normalizeGroups(s);
        const byId = new Map(groups.map((group) => [group.id, group]));
        const ordered = ids.map((id) => byId.get(id)).filter(Boolean);
        if (ordered.length === groups.length) s.taskGroups = ordered;
      });
    },
  });
}

function openGroupModal(existing = null) {
  const currentTone = existing?.color || 'jade';
  formModal({
    title: existing ? 'Edit list' : 'New task list',
    body: `
      <div class="field">
        <label for="group-name">List name</label>
        <input class="input" id="group-name" name="name" placeholder="e.g. Work, Personal, Side project"
          value="${escapeHtml(existing?.name || '')}" maxlength="60" required />
      </div>
      <div class="field">
        <label>Accent</label>
        <div class="tone-picker">
          ${GROUP_TONES.map((tone) => `
            <label class="tone-swatch tone-${tone.id}">
              <input type="radio" name="color" value="${tone.id}" ${tone.id === currentTone ? 'checked' : ''} />
              <span class="tone-chip"><i></i>${tone.label}</span>
            </label>
          `).join('')}
        </div>
      </div>`,
    submitText: existing ? 'Save list' : 'Create list',
    onSubmit: (data) => {
      const name = (data.name || '').trim();
      if (!name) {
        toast('Give the list a name', 'error');
        return false;
      }
      const color = GROUP_TONES.some((t) => t.id === data.color) ? data.color : 'jade';
      if (existing) {
        update((s) => {
          const target = normalizeGroups(s).find((g) => g.id === existing.id);
          if (target) {
            target.name = name;
            target.color = color;
          }
        });
        toast('List updated');
      } else {
        const id = uid('tg');
        update((s) => {
          normalizeGroups(s).push({
            id,
            name,
            color,
            createdAt: new Date().toISOString(),
            tasks: [],
          });
        });
        toast('List created');
      }
    },
  });
}

function openTaskModal({ groupId = '', task = null } = {}) {
  const groups = normalizeGroups(getState());
  const pct = task ? taskProgress(task) : 0;
  const activeGroupId = groupId || groups[0]?.id || '';

  formModal({
    title: task ? 'Edit task' : 'New task',
    body: `
      <div class="field">
        <label for="task-title-input">Task</label>
        <input class="input" id="task-title-input" name="title" placeholder="What needs to get done?"
          value="${escapeHtml(task?.title || '')}" maxlength="120" required />
      </div>
      ${groups.length ? `
        <div class="field">
          <label for="task-group-select">List</label>
          <select class="select" id="task-group-select" name="groupId">
            ${groups.map((g) => `<option value="${escapeHtml(g.id)}" ${g.id === activeGroupId ? 'selected' : ''}>${escapeHtml(g.name)}</option>`).join('')}
          </select>
        </div>` : `
        <div class="field">
          <label for="task-new-group">List name</label>
          <input class="input" id="task-new-group" name="newGroupName" value="My tasks" maxlength="60" required />
        </div>`}
      <div class="form-grid">
        <div class="field">
          <label for="task-progress-range">Progress · <b id="task-modal-pct">${pct}%</b></label>
          <input class="input task-modal-range" id="task-progress-range" name="progress" type="range" min="0" max="100" step="1" value="${pct}" />
        </div>
        <div class="field">
          <label for="task-due-input">Due date (optional)</label>
          <input class="input" id="task-due-input" name="dueDate" type="date" value="${escapeHtml(task?.dueDate || '')}" />
        </div>
      </div>
      <div class="field">
        <label for="task-note-input">Notes (optional)</label>
        <textarea class="input" id="task-note-input" name="note" rows="2" placeholder="Details, links, next steps…">${escapeHtml(task?.note || '')}</textarea>
      </div>`,
    submitText: task ? 'Save task' : 'Add task',
    onMount: (backdrop) => {
      const range = $('#task-progress-range', backdrop);
      const readout = $('#task-modal-pct', backdrop);
      if (range && readout) {
        range.addEventListener('input', () => {
          readout.textContent = `${range.value}%`;
        });
      }
    },
    onSubmit: (data) => {
      const title = (data.title || '').trim();
      if (!title) {
        toast('Give the task a title', 'error');
        return false;
      }
      const progress = clamp(Math.round(Number(data.progress) || 0), 0, 100);
      const done = progress >= 100;
      const note = (data.note || '').trim();
      const dueDate = /^\d{4}-\d{2}-\d{2}$/.test(data.dueDate || '') ? data.dueDate : '';
      const now = new Date().toISOString();

      update((s) => {
        const list = normalizeGroups(s);
        let targetGroupId = data.groupId;
        if (!list.length) {
          const created = {
            id: uid('tg'),
            name: (data.newGroupName || '').trim() || 'My tasks',
            color: 'jade',
            createdAt: now,
            tasks: [],
          };
          list.push(created);
          targetGroupId = created.id;
        }
        const targetGroup = list.find((g) => g.id === targetGroupId) || list[0];
        if (!Array.isArray(targetGroup.tasks)) targetGroup.tasks = [];

        if (task) {
          const sourceGroup = list.find((g) => g.id === groupId);
          const existing = sourceGroup?.tasks?.find((t) => t.id === task.id);
          if (!existing) return;
          existing.title = title;
          existing.note = note;
          existing.dueDate = dueDate;
          existing.progress = progress;
          existing.done = done;
          if (!done) existing.prevProgress = progress;
          existing.updatedAt = now;
          if (sourceGroup.id !== targetGroup.id) {
            sourceGroup.tasks = sourceGroup.tasks.filter((t) => t.id !== task.id);
            targetGroup.tasks.unshift(existing);
          }
        } else {
          targetGroup.tasks.unshift({
            id: uid('t'),
            title,
            note,
            dueDate,
            progress,
            done,
            ...(done ? {} : { prevProgress: progress }),
            createdAt: now,
            updatedAt: now,
          });
        }
      });
      toast(task ? 'Task updated' : 'Task added');
    },
  });
}
