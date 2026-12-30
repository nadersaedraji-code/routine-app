import { api } from './api.js?v=20261230074414';
import { toast } from './ui.js?v=20261230074414';

let state = null;
let listeners = new Set();
let timer = null;
let saving = false;
let dirty = false;
let pendingRemote = null;
let syncStarted = false;
let remoteToastAt = 0;
let pendingNotify = false;

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
const fmtKg = (w) => String(Number(Number(w).toFixed(2)));
export const autoWeightTitle = (w) => `${fmtKg(w)} kg checkpoint`;
export const isAutoWeightTitle = (title) => /^\d+(?:\.\d+)?\s*kg checkpoint$/i.test(String(title || '').trim());

/**
 * Keep Weight goal/checkpoints and Home deadline/checkpoints synchronized
 * under a single deterministic link (weightCheckpointId).
 * Never deletes user objectives and never resurrects deleted weight checkpoints.
 */
export function syncWeightAndProgram(s) {
  if (!s) return;
  if (!s.settings || typeof s.settings !== 'object') s.settings = {};
  if (!Array.isArray(s.checkpoints)) s.checkpoints = [];
  if (!Array.isArray(s.weightCheckpoints)) s.weightCheckpoints = [];

  const hasDeadline = ISO_RE.test(s.settings.programDeadline || '');
  const hasWeightDate = ISO_RE.test(s.settings.weightGoalDate || '');
  if (!hasDeadline && hasWeightDate) {
    s.settings.programDeadline = s.settings.weightGoalDate;
  } else if (hasDeadline && !hasWeightDate && Number(s.settings.weightGoal) > 0) {
    s.settings.weightGoalDate = s.settings.programDeadline;
  }

  const now = new Date().toISOString();
  const validWcps = s.weightCheckpoints
    .filter((w) => w && ISO_RE.test(w.date || '') && Number.isFinite(Number(w.weight)) && Number(w.weight) > 0);
  const usedCpIds = new Set();

  for (const wcp of validWcps) {
    if (!wcp.id) {
      wcp.id = `wcp_${wcp.date.replace(/-/g, '')}_${Math.round(Number(wcp.weight) * 100)}`;
    }
    const weight = Number(Number(wcp.weight).toFixed(2));
    wcp.weight = weight;
    const label = String(wcp.label || '').trim();

    let match = s.checkpoints.find((cp) => cp && cp.weightCheckpointId === wcp.id);
    if (!match) {
      match = s.checkpoints.find(
        (cp) => cp && !cp.weightCheckpointId && !usedCpIds.has(cp.id) && cp.date === wcp.date
      );
    }

    if (match) {
      usedCpIds.add(match.id);
      match.weightCheckpointId = wcp.id;
      match.date = wcp.date;
      match.weightTarget = weight;
      if (!Array.isArray(match.objectives)) match.objectives = [];
      if (!String(match.title || '').trim() || isAutoWeightTitle(match.title)) {
        match.title = label || autoWeightTitle(weight);
      }
    } else {
      const cpId = `cp_w_${wcp.id}`;
      usedCpIds.add(cpId);
      s.checkpoints.push({
        id: cpId,
        weightCheckpointId: wcp.id,
        title: label || autoWeightTitle(weight),
        date: wcp.date,
        weightTarget: weight,
        objectives: [],
        createdAt: now,
        updatedAt: now,
      });
    }
  }

  s.weightCheckpoints.sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
  s.checkpoints.sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
}

function normalizeState(s) {
  if (!s) return;
  if (!Array.isArray(s.stretchLogs)) s.stretchLogs = [];
  if (!Array.isArray(s.coreLogs)) s.coreLogs = [];
  if (!s.weightLogs || typeof s.weightLogs !== 'object' || Array.isArray(s.weightLogs)) {
    s.weightLogs = {};
  }
  if (!Array.isArray(s.weightCheckpoints)) s.weightCheckpoints = [];
  if (!Array.isArray(s.taskGroups)) s.taskGroups = [];
  if (!Array.isArray(s.objectives)) s.objectives = [];
  if (!Array.isArray(s.checkpoints)) s.checkpoints = [];
  if (!s.settings || typeof s.settings !== 'object') s.settings = {};
  if (!(Number(s.settings.corePerWeek) > 0)) s.settings.corePerWeek = 3;
  if (!(Number(s.settings.weightGoal) > 0)) s.settings.weightGoal = 0;
  if (typeof s.settings.weightGoalDate !== 'string') s.settings.weightGoalDate = '';
  if (typeof s.settings.programDeadline !== 'string') s.settings.programDeadline = '';
  syncWeightAndProgram(s);
}

export function initStore(initial) {
  normalizeState(initial);
  state = initial;
}

export function getState() {
  return state;
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function notify() {
  for (const fn of listeners) fn(state);
}

/** Apply a mutation locally, re-render, then persist (debounced). */
export function update(mutator) {
  if (!state) return;
  mutator(state);
  notify();
  dirty = true;
  clearTimeout(timer);
  timer = setTimeout(flush, 250);
}

/** Replace the whole state (after conflict / external reload). */
export function replaceState(next) {
  if (!next) return;
  normalizeState(next);
  state = next;
  notify();
}

/* ---------------- live sync ---------------- */

function isInlineEditing() {
  const el = document.activeElement;
  if (!el) return false;
  const tag = el.tagName;
  if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') return false;
  const view = document.getElementById('view');
  return !!(view && view.contains(el));
}

function showSyncedToast() {
  const now = Date.now();
  if (now - remoteToastAt < 2500) return;
  remoteToastAt = now;
  toast('Synced from another device', 'info');
}

function isUiBusy() {
  if (document.body.classList.contains('plan-is-dragging')) return true;
  if (document.body.classList.contains('task-reordering')) return true;
  return isInlineEditing();
}

function notifyWhenDoneEditing() {
  if (pendingNotify) return;
  pendingNotify = true;
  const finish = () => {
    window.setTimeout(() => {
      if (!isUiBusy()) {
        document.removeEventListener('focusout', finish);
        window.removeEventListener('better:drag-end', finish);
        pendingNotify = false;
        notify();
      }
    }, 60);
  };
  document.addEventListener('focusout', finish);
  window.addEventListener('better:drag-end', finish);
}

/**
 * Apply a state pushed by another device. Never overwrites a local save that
 * is still in flight; it waits for the save to finish instead.
 */
export function applyRemoteState(next, { silent = false } = {}) {
  if (!next || !state) return;
  if (Number(next.rev) <= Number(state.rev)) return;
  if (saving || dirty) {
    pendingRemote = next;
    return;
  }
  const busy = isUiBusy();
  normalizeState(next);
  state = next;
  if (busy) {
    notifyWhenDoneEditing();
  } else {
    notify();
  }
  if (!silent) showSyncedToast();
}

function setSyncStatus(on) {
  const el = document.getElementById('sync-live');
  if (!el) return;
  el.classList.toggle('off', !on);
  const label = el.querySelector('em');
  if (label) label.textContent = on ? 'Cloud sync' : 'Reconnecting…';
}

export async function refreshFromServer({ silent = true } = {}) {
  if (!state) return;
  if (saving || dirty) {
    window.setTimeout(() => refreshFromServer({ silent }), 1200);
    return;
  }
  try {
    const next = await api.loadState();
    setSyncStatus(true);
    if (next) applyRemoteState(next, { silent });
  } catch (_) {
    setSyncStatus(false);
  }
}

export function startSync() {
  if (syncStarted || !state) return;
  syncStarted = true;

  if (api.mode === 'cloud') {
    setSyncStatus(true);
    const poll = () => {
      if (!document.hidden) refreshFromServer({ silent: true });
    };
    window.setInterval(poll, 4000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) refreshFromServer({ silent: true });
    });
    window.addEventListener('online', () => refreshFromServer({ silent: true }));
    poll();
    return;
  }

  if (typeof EventSource !== 'undefined' && api.eventsUrl) {
    const source = new EventSource(api.eventsUrl);
    source.onopen = () => setSyncStatus(true);
    source.addEventListener('hello', () => {
      setSyncStatus(true);
      refreshFromServer({ silent: true });
    });
    source.addEventListener('state', (event) => {
      setSyncStatus(true);
      try {
        const payload = JSON.parse(event.data);
        applyRemoteState(payload.state, { silent: false });
      } catch (_) {
        /* Ignore malformed events. */
      }
    });
    source.onerror = () => setSyncStatus(false);
  }
}

export async function flush() {
  if (!state || !dirty || saving) return;
  saving = true;
  dirty = false;
  try {
    const result = await api.saveState(state);
    if (result && result.conflict) {
      if (result.state) normalizeState(result.state);
      state = result.state || state;
      notify();
      toast('Data refreshed from another device', 'info');
      return;
    }
    if (result && typeof result.rev === 'number') {
      state.rev = result.rev;
    }
    setSyncStatus(true);
  } catch (err) {
    dirty = true;
    setSyncStatus(false);
    toast(err.message || 'Could not save — retrying', 'error');
    clearTimeout(timer);
    timer = setTimeout(flush, 4000);
  } finally {
    saving = false;
    if (!dirty && pendingRemote) {
      const next = pendingRemote;
      pendingRemote = null;
      applyRemoteState(next);
    }
  }
}
