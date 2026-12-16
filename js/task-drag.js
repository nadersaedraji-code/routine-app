/* Drag to reorder task lists and the tasks inside a list.
   Mouse drags grab immediately; on touch, only the grip handle starts a
   drag so an ordinary swipe still scrolls the page. */

const INTERACTIVE = 'button, a, input, textarea, select, [contenteditable="true"]';
const TASK = '.task-item';
const GROUP = '.task-group';

export function bindTaskDrag(board, { onReorderTasks, onReorderGroups }) {
  if (!board) return;
  let drag = null;

  const selectorFor = (kind) => (kind === 'group' ? GROUP : TASK);
  const idOf = (el) => (el.matches(GROUP) ? el.dataset.groupCard : el.dataset.taskId);
  const idsIn = (container, kind) => [...container.children]
    .filter((el) => el.matches(selectorFor(kind)))
    .map(idOf);

  function start(event) {
    if (drag) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;

    const handle = event.target.closest('[data-drag-handle]');
    let kind = null;
    let item = null;

    if (handle) {
      kind = handle.dataset.dragHandle;
      item = handle.closest(selectorFor(kind));
    } else if (event.pointerType === 'mouse' && !event.target.closest(INTERACTIVE)) {
      const row = event.target.closest('.task-row-top');
      const head = event.target.closest('.task-group-head');
      if (row) {
        kind = 'task';
        item = row.closest(TASK);
      } else if (head) {
        kind = 'group';
        item = head.closest(GROUP);
      }
    }

    if (!kind || !item) return;
    const container = kind === 'group' ? board : item.closest('.task-list');
    if (!container) return;
    if (kind === 'group' && board.querySelectorAll(GROUP).length < 2) return;

    event.preventDefault();
    const before = idsIn(container, kind);
    drag = {
      kind,
      item,
      container,
      before,
      y: event.clientY,
      startY: event.clientY,
      pointerId: event.pointerId,
      frame: null,
      ghost: null,
    };

    item.classList.add('is-placeholder');
    document.body.classList.add('task-reordering');
    liftGhost();
    try {
      board.setPointerCapture(event.pointerId);
    } catch (_) {
      /* pointer capture is best-effort */
    }

    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('keydown', escape);
    window.addEventListener('blur', cancel);
    drag.frame = requestAnimationFrame(glide);
  }

  function liftGhost() {
    if (!drag || drag.ghost) return;
    const rect = drag.item.getBoundingClientRect();
    const ghost = drag.item.cloneNode(true);
    ghost.classList.add('task-drag-ghost');
    ghost.classList.remove('is-placeholder');
    ghost.setAttribute('aria-hidden', 'true');
    ghost.removeAttribute('data-drag-handle');
    ghost.removeAttribute('data-drag-id');
    ghost.querySelectorAll('[data-drag-handle]').forEach((el) => {
      el.removeAttribute('data-drag-handle');
      el.removeAttribute('data-drag-id');
    });
    ghost.inert = true;
    const style = getComputedStyle(drag.item);
    for (const token of ['--tone', '--tone-soft', '--tone-border', '--tone-grad-a', '--tone-grad-b']) {
      const value = style.getPropertyValue(token).trim();
      if (value) ghost.style.setProperty(token, value);
    }
    ghost.style.width = `${rect.width}px`;
    ghost.style.height = `${rect.height}px`;
    ghost.style.left = `${rect.left}px`;
    ghost.style.top = `${rect.top}px`;
    document.body.append(ghost);
    drag.ghost = ghost;
  }

  function paintGhost(y) {
    if (!drag?.ghost) return;
    drag.ghost.style.transform = `translate3d(0, ${y - drag.startY}px, 0)`;
  }

  function move(event) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    event.preventDefault();
    drag.y = event.clientY;
    paintGhost(event.clientY);
    place();
  }

  function place() {
    if (!drag) return;
    const { item, container, kind, y } = drag;
    const box = container.getBoundingClientRect();
    if (y < box.top - 56 || y > box.bottom + 56) return;
    const siblings = [...container.children].filter((el) => el !== item && el.matches(selectorFor(kind)));
    const before = siblings.find((el) => {
      const rect = el.getBoundingClientRect();
      return y < rect.top + rect.height / 2;
    });
    if (before) {
      if (before.previousElementSibling !== item) container.insertBefore(item, before);
    } else if (container.lastElementChild !== item) {
      container.appendChild(item);
    }
  }

  function glide() {
    if (!drag) return;
    const edge = 96;
    const y = drag.y;
    if (y < edge) window.scrollBy(0, -Math.ceil((edge - y) / 6));
    else if (y > window.innerHeight - edge) window.scrollBy(0, Math.ceil((y - (window.innerHeight - edge)) / 6));
    drag.frame = requestAnimationFrame(glide);
  }

  function restore(current) {
    const nodes = new Map([...current.container.children]
      .filter((el) => el.matches(selectorFor(current.kind)))
      .map((el) => [idOf(el), el]));
    for (const id of current.before) {
      const node = nodes.get(id);
      if (node) current.container.appendChild(node);
    }
  }

  function finish(commit) {
    const current = drag;
    if (!current) return;
    drag = null;
    cancelAnimationFrame(current.frame);
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', end);
    window.removeEventListener('pointercancel', cancel);
    window.removeEventListener('keydown', escape);
    window.removeEventListener('blur', cancel);
    current.item.classList.remove('is-placeholder');
    current.ghost?.remove();
    document.body.classList.remove('task-reordering');
    try {
      if (board.hasPointerCapture(current.pointerId)) board.releasePointerCapture(current.pointerId);
    } catch (_) {
      /* already released */
    }

    if (!commit) {
      restore(current);
      return;
    }
    const after = idsIn(current.container, current.kind);
    if (after.join('|') === current.before.join('|')) return;
    if (current.kind === 'group') onReorderGroups?.(current.container, after);
    else onReorderTasks?.(current.container, after);
  }

  function end(event) {
    if (!drag || (event && event.pointerId !== drag.pointerId)) return;
    finish(true);
  }

  function cancel() {
    finish(false);
  }

  function escape(event) {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    cancel();
  }

  board.addEventListener('pointerdown', start);

  board.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    const handle = event.target.closest('[data-drag-handle]');
    if (!handle) return;
    const kind = handle.dataset.dragHandle;
    const item = handle.closest(selectorFor(kind));
    if (!item) return;
    const container = kind === 'group' ? board : item.closest('.task-list');
    if (!container) return;
    const sibling = event.key === 'ArrowUp' ? item.previousElementSibling : item.nextElementSibling;
    if (!sibling) return;
    event.preventDefault();
    if (event.key === 'ArrowUp') container.insertBefore(item, sibling);
    else container.insertBefore(sibling, item);

    const ids = idsIn(container, kind);
    if (kind === 'group') onReorderGroups?.(container, ids);
    else onReorderTasks?.(container, ids);

    const id = idOf(item);
    const scope = kind === 'task'
      ? document.querySelector(`[data-group-card="${CSS.escape(item.dataset.groupId || '')}"]`)
      : document.querySelector('.task-board');
    const next = scope?.querySelector(`[data-drag-handle="${kind}"][data-drag-id="${CSS.escape(id)}"]`);
    next?.focus({ preventScroll: true });
    next?.closest(selectorFor(kind))?.scrollIntoView({ block: 'nearest' });
  });
}
