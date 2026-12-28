const HOLD_MS = 240;
const TOUCH_SLOP = 12;
const MOUSE_SLOP = 4;
const GAP_TOLERANCE = 32;
const VERTICAL_TOLERANCE = 56;
const INTERACTIVE = 'button, a, input, textarea, select, [contenteditable="true"]';

/**
 * Drag a training session between day columns reliably on both desktop and touch.
 * - Mouse / pen: drag anywhere on the card (outside buttons) after 4px.
 * - Touch: drag the grip handle immediately, or press-and-hold the card for 240ms.
 *   Normal vertical swipes outside the grip still scroll the page smoothly.
 */
export function bindPlanDrag(grid, moveSession) {
  if (!grid) return;
  let gesture = null;
  let suppressClick = false;
  let suppressTimer = null;

  function blockClickOnce() {
    suppressClick = true;
    clearTimeout(suppressTimer);
    suppressTimer = setTimeout(() => {
      suppressClick = false;
    }, 350);
  }

  function clear({ notifyIdle = true } = {}) {
    const drag = gesture;
    if (!drag) return;
    gesture = null;
    clearTimeout(drag.timer);
    cancelAnimationFrame(drag.frame);
    drag.events.abort();
    drag.ghost?.remove();
    drag.target?.classList.remove('plan-drop-target');
    drag.card.classList.remove('plan-drag-source');
    grid.classList.remove('plan-is-dragging');
    document.body.classList.remove('plan-is-dragging');
    if (notifyIdle && drag.ghost) {
      window.dispatchEvent(new Event('better:drag-end'));
    }
  }

  function findDropDay(x, y, sourceCol) {
    const hit = document.elementFromPoint(x, y)?.closest?.('[data-plan-day]');
    if (hit && grid.contains(hit)) {
      return hit !== sourceCol ? hit : null;
    }

    // Bridge grid gaps and slight edge misses so drops never silently fail.
    const cols = grid.querySelectorAll('[data-plan-day]');
    let best = null;
    let bestDist = Infinity;
    for (const col of cols) {
      const r = col.getBoundingClientRect();
      const dx = Math.max(r.left - x, 0, x - r.right);
      const dy = Math.max(r.top - y, 0, y - r.bottom);
      const inColumnBand = x >= r.left - GAP_TOLERANCE && x <= r.right + GAP_TOLERANCE && dy <= VERTICAL_TOLERANCE;
      const inNearGap = dx <= GAP_TOLERANCE && dy <= GAP_TOLERANCE;
      if (!inColumnBand && !inNearGap) continue;
      const dist = Math.hypot(dx, dy);
      if (dist < bestDist) {
        bestDist = dist;
        best = col;
      }
    }
    if (!best || best === sourceCol) return null;
    return best;
  }

  function start(card, kind, id, x, y, { immediate = false } = {}) {
    if (gesture) return;
    const events = new AbortController();
    const sourceCol = card.closest('[data-plan-day]');
    gesture = {
      card,
      sourceCol,
      kind,
      id,
      x,
      y,
      x0: x,
      y0: y,
      events,
      target: null,
      ghost: null,
      timer: null,
      frame: null,
    };

    window.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        if (gesture?.ghost) event.preventDefault();
        clear();
      }
    }, { signal: events.signal });

    window.addEventListener('blur', () => clear(), { signal: events.signal });

    if (kind === 'mouse') {
      window.addEventListener('pointermove', (event) => {
        const drag = gesture;
        if (drag?.kind !== 'mouse' || event.pointerId !== drag.id) return;
        drag.x = event.clientX;
        drag.y = event.clientY;
        if (!drag.ghost && Math.hypot(drag.x - drag.x0, drag.y - drag.y0) >= MOUSE_SLOP) {
          activate();
        }
        if (drag.ghost) {
          if (event.cancelable) event.preventDefault();
          paint();
        }
      }, { signal: events.signal, passive: false });

      window.addEventListener('pointerup', (event) => {
        if (gesture?.kind === 'mouse' && event.pointerId === gesture.id) {
          finish(event.clientX, event.clientY);
        }
      }, { signal: events.signal });

      window.addEventListener('pointercancel', (event) => {
        if (gesture?.kind === 'mouse' && event.pointerId === gesture.id) clear();
      }, { signal: events.signal });

      window.addEventListener('selectstart', (event) => {
        if (gesture?.ghost) event.preventDefault();
      }, { signal: events.signal });
      return;
    }

    // Touch gesture
    if (immediate) {
      activate();
    } else {
      gesture.timer = setTimeout(activate, HOLD_MS);
      // A scroll that started during the hold should never pick a card up.
      window.addEventListener('scroll', () => {
        if (gesture && !gesture.ghost) clear();
      }, { signal: events.signal, passive: true });
    }
  }

  function activate() {
    const drag = gesture;
    if (!drag || drag.ghost) return;
    if (!grid.isConnected || !drag.card.isConnected) {
      clear();
      return;
    }
    const rect = drag.card.getBoundingClientRect();
    drag.offsetX = Math.max(12, Math.min(drag.x0 - rect.left, Math.max(12, rect.width - 12)));
    drag.offsetY = Math.max(12, Math.min(drag.y0 - rect.top, Math.max(12, rect.height - 12)));
    const ghost = drag.card.cloneNode(true);
    ghost.classList.add('plan-drag-ghost');
    ghost.classList.remove('plan-drag-source');
    ghost.removeAttribute('data-plan-session');
    ghost.querySelectorAll('button').forEach((btn) => btn.setAttribute('tabindex', '-1'));
    ghost.setAttribute('aria-hidden', 'true');
    ghost.inert = true;
    ghost.style.width = `${rect.width}px`;
    ghost.style.boxSizing = 'border-box';
    drag.ghost = ghost;
    drag.card.classList.add('plan-drag-source');
    grid.classList.add('plan-is-dragging');
    document.body.classList.add('plan-is-dragging');
    document.body.append(ghost);
    if (drag.kind === 'touch') {
      try {
        navigator.vibrate?.(12);
      } catch (_) {
        /* haptics optional */
      }
    }
    window.getSelection?.()?.removeAllRanges?.();
    paint();
    drag.frame = requestAnimationFrame(scrollFrame);
  }

  function paint() {
    const drag = gesture;
    if (!drag?.ghost) return;
    drag.ghost.style.transform = `translate3d(${drag.x - drag.offsetX}px, ${drag.y - drag.offsetY}px, 0)`;
    const target = findDropDay(drag.x, drag.y, drag.sourceCol);
    if (target !== drag.target) {
      drag.target?.classList.remove('plan-drop-target');
      drag.target = target;
      target?.classList.add('plan-drop-target');
    }
  }

  function scrollFrame() {
    const drag = gesture;
    if (!drag?.ghost) return;
    if (!grid.isConnected) {
      clear();
      return;
    }
    const header = document.querySelector('.daily-masthead');
    const tabbar = document.querySelector('.tabbar');
    const topEdge = Math.max(64, (header?.getBoundingClientRect().height || 0) + 20);
    const bottomEdge = Math.max(76, (tabbar?.getBoundingClientRect().height || 0) + 56);
    let by = 0;
    if (drag.y < topEdge) by = -Math.ceil(Math.min(54, topEdge - drag.y) / 3);
    if (drag.y > window.innerHeight - bottomEdge) {
      by = Math.ceil(Math.min(54, drag.y - (window.innerHeight - bottomEdge)) / 3);
    }
    if (by) {
      const prevY = window.scrollY;
      window.scrollBy({ top: by, behavior: 'instant' });
      if (window.scrollY !== prevY) paint();
    }
    drag.frame = requestAnimationFrame(scrollFrame);
  }

  function finish(x, y) {
    if (!gesture) return;
    const dragging = Boolean(gesture.ghost);
    let targetDay = null;
    let sessionId = null;
    if (dragging) {
      gesture.x = x;
      gesture.y = y;
      paint();
      sessionId = gesture.card.dataset.planSession;
      if (gesture.target) {
        targetDay = Number(gesture.target.dataset.planDay);
      }
      blockClickOnce();
    }
    clear({ notifyIdle: targetDay === null });
    if (dragging && sessionId && Number.isInteger(targetDay)) {
      moveSession(sessionId, targetDay);
      window.dispatchEvent(new Event('better:drag-end'));
    }
  }

  function cardAt(event) {
    const target = event.target;
    if (!(target instanceof Element) || target.closest(INTERACTIVE)) return null;
    return target.closest('[data-plan-session]');
  }

  grid.addEventListener('dragstart', (event) => {
    if (event.target instanceof Element && event.target.closest('[data-plan-session]')) {
      event.preventDefault();
    }
  });

  grid.addEventListener('click', (event) => {
    if (!suppressClick) return;
    event.preventDefault();
    event.stopPropagation();
    suppressClick = false;
  }, true);

  grid.addEventListener('pointerdown', (event) => {
    if (gesture || event.pointerType === 'touch' || event.button !== 0 || !event.isPrimary) return;
    const card = cardAt(event);
    if (!card) return;
    start(card, 'mouse', event.pointerId, event.clientX, event.clientY);
  });

  grid.addEventListener('touchstart', (event) => {
    if (event.touches.length !== 1) {
      if (gesture?.kind === 'touch') clear();
      return;
    }
    const card = cardAt(event);
    if (!card) return;
    const t = event.changedTouches[0];
    const fromGrip = event.target instanceof Element && Boolean(event.target.closest('.session-grip'));
    start(card, 'touch', t.identifier, t.clientX, t.clientY, { immediate: fromGrip });
  }, { passive: true });

  grid.addEventListener('touchmove', (event) => {
    const drag = gesture;
    if (drag?.kind !== 'touch') return;
    const t = Array.from(event.changedTouches).find((touch) => touch.identifier === drag.id);
    if (!t) return;
    drag.x = t.clientX;
    drag.y = t.clientY;
    if (!drag.ghost) {
      if (Math.hypot(drag.x - drag.x0, drag.y - drag.y0) > TOUCH_SLOP) clear();
      return;
    }
    if (event.cancelable) event.preventDefault();
    paint();
  }, { passive: false });

  grid.addEventListener('touchend', (event) => {
    if (gesture?.kind !== 'touch') return;
    const t = Array.from(event.changedTouches).find((touch) => touch.identifier === gesture.id);
    if (!t) return;
    if (gesture.ghost && event.cancelable) event.preventDefault();
    finish(t.clientX, t.clientY);
  }, { passive: false });

  grid.addEventListener('touchcancel', () => {
    if (gesture?.kind === 'touch') clear();
  });

  grid.addEventListener('contextmenu', (event) => {
    if (gesture?.kind === 'touch') event.preventDefault();
  });
}
