/**
 * Program weeks & flexible goal horizon:
 * - Program starts on programStartKey() (default 2026-12-29, Tuesday).
 * - Every week is a 7-day block anchored to that start day.
 * - Users set their own final deadline date and intermediate checkpoints
 *   (each with its own objectives), plotted proportionally along the horizon bar.
 */
import { getState } from './store.js?v=20261229142622';
import { isoDate, parseISO, addDays } from './ui.js?v=20261229142622';
import { DEFAULT_PROGRAM_START } from './data-defaults.js?v=20261229142622';
export { DEFAULT_PROGRAM_START };

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

export function programStartKey() {
  const state = getState();
  const value = state && state.settings ? state.settings.programStart : '';
  return ISO_RE.test(value || '') ? value : DEFAULT_PROGRAM_START;
}

export function programStartDate() {
  return parseISO(programStartKey());
}

export function programDeadlineKey() {
  const state = getState();
  const value = state && state.settings ? state.settings.programDeadline : '';
  return ISO_RE.test(value || '') ? value : '';
}

export function daysBetweenKeys(from, to) {
  return Math.round((parseISO(to) - parseISO(from)) / 86400000);
}

/** Day 1 is the program start date. */
export function programDayNumber(date = new Date()) {
  return daysBetweenKeys(programStartKey(), isoDate(date)) + 1;
}

/** Days until Week 1 · Day 1. Zero on the start date (and afterwards). */
export function programStartsIn(date = new Date()) {
  return Math.max(0, daysBetweenKeys(isoDate(date), programStartKey()));
}

export function isBeforeProgram(date = new Date()) {
  return programStartsIn(date) > 0;
}

/** Key = start date (YYYY-MM-DD) of the 7-day block. */
export function currentWeekKey(date = new Date()) {
  if (isBeforeProgram(date)) return programStartKey();
  const index = Math.floor((programDayNumber(date) - 1) / 7);
  return isoDate(addDays(programStartDate(), index * 7));
}

export function weekIndexForKey(key) {
  return Math.floor(daysBetweenKeys(programStartKey(), key) / 7);
}

export function weekNumberForKey(key) {
  return weekIndexForKey(key) + 1;
}

export function weekNumberForDate(date = new Date()) {
  return weekNumberForKey(currentWeekKey(date));
}

export function weekDaysForKey(key) {
  const start = parseISO(key);
  return Array.from({ length: 7 }, (_, i) => isoDate(addDays(start, i)));
}

export function shiftWeekKey(key, delta) {
  return isoDate(addDays(parseISO(key), delta * 7));
}

export function weekLabelForKey(key) {
  const start = parseISO(key);
  const end = addDays(start, 6);
  const month = (d) => d.toLocaleDateString('en-US', { month: 'short' });
  const range =
    start.getMonth() === end.getMonth()
      ? `${month(start)} ${start.getDate()} – ${end.getDate()}`
      : `${month(start)} ${start.getDate()} – ${month(end)} ${end.getDate()}`;
  const number = weekNumberForKey(key);
  return { title: `Week ${number}`, range, number };
}

export function todayIndexInWeek(date = new Date()) {
  if (isBeforeProgram(date)) return -1;
  const diff = daysBetweenKeys(currentWeekKey(date), isoDate(date));
  return Math.max(0, Math.min(6, diff));
}

/** Never navigate before Week 1. */
export function clampWeekKey(key) {
  return weekIndexForKey(key) < 0 ? programStartKey() : key;
}

export function isFirstWeek(key) {
  return weekIndexForKey(key) <= 0;
}

export function checkpointsOf(state = getState()) {
  if (!state || !Array.isArray(state.checkpoints)) return [];
  return state.checkpoints
    .filter((cp) => cp && ISO_RE.test(cp.date || '') && String(cp.title || '').trim())
    .map((cp) => ({
      ...cp,
      objectives: Array.isArray(cp.objectives) ? cp.objectives : [],
    }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Dynamic goal horizon driven by the user's deadline & checkpoints.
 * Computes days left to final deadline, days to next checkpoint, and
 * proportional marker positions along the long timeline frame.
 */
export function horizonInfo(date = new Date()) {
  const state = getState();
  const startKey = programStartKey();
  const todayKey = isoDate(date);
  const deadlineKey = programDeadlineKey();
  const hasDeadline = Boolean(deadlineKey);
  const rawDay = programDayNumber(date);
  const sortedCheckpoints = checkpointsOf(state);

  const daysLeft = hasDeadline ? Math.max(0, daysBetweenKeys(todayKey, deadlineKey)) : null;
  const isPastDeadline = hasDeadline && daysBetweenKeys(todayKey, deadlineKey) < 0;
  const isDeadlineToday = hasDeadline && daysBetweenKeys(todayKey, deadlineKey) === 0;

  // Timeline span ends at the later of deadlineKey or the furthest checkpoint.
  const furthestCpDate = sortedCheckpoints.length ? sortedCheckpoints[sortedCheckpoints.length - 1].date : '';
  let spanEndKey = deadlineKey || furthestCpDate;
  if (deadlineKey && furthestCpDate && furthestCpDate > deadlineKey) {
    spanEndKey = furthestCpDate;
  }
  const hasSpan = Boolean(spanEndKey && spanEndKey > startKey);
  const spanDays = hasSpan ? Math.max(1, daysBetweenKeys(startKey, spanEndKey)) : 0;
  const totalDays = hasDeadline ? Math.max(0, daysBetweenKeys(startKey, deadlineKey)) : null;

  let pct = 0;
  if (hasSpan) {
    const elapsed = Math.max(0, daysBetweenKeys(startKey, todayKey));
    pct = Math.max(0, Math.min(100, (elapsed / spanDays) * 100));
  }

  let nextFound = false;
  const checkpoints = sortedCheckpoints.map((cp) => {
    const daysUntil = daysBetweenKeys(todayKey, cp.date);
    let status = 'upcoming';
    if (daysUntil < 0) {
      status = 'passed';
    } else if (!nextFound) {
      nextFound = true;
      status = daysUntil === 0 ? 'today' : 'next';
    }
    const rawPos = hasSpan ? (daysBetweenKeys(startKey, cp.date) / spanDays) * 100 : 50;
    const posPct = Math.max(6, Math.min(94, rawPos));
    const objs = cp.objectives;
    const doneCount = objs.filter((o) => o.done).length;
    const weightTarget = Number(cp.weightTarget) > 0 ? Number(Number(cp.weightTarget).toFixed(2)) : 0;
    return {
      ...cp,
      weightTarget,
      daysUntil,
      status,
      posPct,
      doneCount,
      totalCount: objs.length,
    };
  });

  // Keep adjacent checkpoint pins comfortably separated along the rail.
  for (let i = 1; i < checkpoints.length; i++) {
    if (checkpoints[i].posPct - checkpoints[i - 1].posPct < 8) {
      checkpoints[i].posPct = Math.min(94, checkpoints[i - 1].posPct + 8);
    }
  }

  const nextCheckpoint = checkpoints.find((cp) => cp.daysUntil >= 0) || null;

  let deadlinePosPct = 100;
  if (hasDeadline && hasSpan && deadlineKey < spanEndKey) {
    deadlinePosPct = Math.max(6, Math.min(96, (daysBetweenKeys(startKey, deadlineKey) / spanDays) * 100));
  }

  let chipLabel = 'Set deadline';
  if (hasDeadline) {
    if (isPastDeadline) chipLabel = 'Deadline reached';
    else if (isDeadlineToday) chipLabel = 'Final day · Today';
    else chipLabel = `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left`;
  } else if (nextCheckpoint) {
    chipLabel = nextCheckpoint.daysUntil === 0
      ? `Checkpoint today`
      : `${nextCheckpoint.daysUntil}d to checkpoint`;
  }

  return {
    startKey,
    todayKey,
    deadlineKey,
    hasDeadline,
    isPastDeadline,
    isDeadlineToday,
    rawDay,
    day: Math.max(1, rawDay),
    totalDays,
    daysLeft,
    spanEndKey,
    hasSpan,
    spanDays,
    pct,
    deadlinePosPct,
    checkpoints,
    nextCheckpoint,
    chipLabel,
  };
}
