/**
 * Program weeks: the training program starts on a fixed date (default
 * 2026-12-19, Saturday) and every week is a 7-day block from that day.
 */
import { getState } from './store.js?v=20261219130001';
import { isoDate, parseISO, addDays } from './ui.js?v=20261219130001';
import { DEFAULT_PROGRAM_START } from './data-defaults.js?v=20261219130001';
export { DEFAULT_PROGRAM_START };

export function programStartKey() {
  const state = getState();
  const value = state && state.settings ? state.settings.programStart : '';
  return /^\d{4}-\d{2}-\d{2}$/.test(value || '') ? value : DEFAULT_PROGRAM_START;
}

export function programStartDate() {
  return parseISO(programStartKey());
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

export const CHALLENGE_DAYS = 88;

export function isFirstWeek(key) {
  return weekIndexForKey(key) <= 0;
}

/**
 * 88-day chapter calendar anchored to programStartKey().
 * When Day 1 is 2026-12-19: Day 88 is 2027-03-16, and Test Day is 2027-03-17.
 */
export function challengeInfo(date = new Date()) {
  const start = programStartDate();
  const startKey = isoDate(start);
  const endDate = addDays(start, CHALLENGE_DAYS - 1);
  const endKey = isoDate(endDate);
  const testDate = addDays(start, CHALLENGE_DAYS);
  const testKey = isoDate(testDate);
  const rawDay = programDayNumber(date);

  if (rawDay < 1) {
    const startsIn = 1 - rawDay;
    return {
      totalDays: CHALLENGE_DAYS,
      startKey,
      endKey,
      testKey,
      rawDay,
      day: 0,
      daysLeft: CHALLENGE_DAYS,
      pct: 0,
      status: 'upcoming',
      chipLabel: `${CHALLENGE_DAYS} days · starts in ${startsIn}d`,
      headline: `${CHALLENGE_DAYS} days ahead`,
      subline: `Day 1 ${startsIn === 1 ? 'tomorrow' : `in ${startsIn} days`} · Ends ${endDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`,
    };
  }

  if (rawDay < CHALLENGE_DAYS) {
    const daysLeft = CHALLENGE_DAYS - rawDay;
    const pct = Math.max(1, Math.min(99, Math.round((rawDay / CHALLENGE_DAYS) * 100)));
    return {
      totalDays: CHALLENGE_DAYS,
      startKey,
      endKey,
      testKey,
      rawDay,
      day: rawDay,
      daysLeft,
      pct,
      status: 'active',
      chipLabel: `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left`,
      headline: `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left`,
      subline: `Day ${rawDay} of ${CHALLENGE_DAYS}`,
    };
  }

  if (rawDay === CHALLENGE_DAYS) {
    return {
      totalDays: CHALLENGE_DAYS,
      startKey,
      endKey,
      testKey,
      rawDay,
      day: CHALLENGE_DAYS,
      daysLeft: 0,
      pct: 100,
      status: 'final',
      chipLabel: 'Final day · Day 88',
      headline: 'Final day',
      subline: `Day ${CHALLENGE_DAYS} of ${CHALLENGE_DAYS} · Test tomorrow`,
    };
  }

  if (rawDay === CHALLENGE_DAYS + 1) {
    const testLabel = testDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    return {
      totalDays: CHALLENGE_DAYS,
      startKey,
      endKey,
      testKey,
      rawDay,
      day: CHALLENGE_DAYS,
      daysLeft: 0,
      pct: 100,
      status: 'test',
      chipLabel: `Test day · ${testLabel}`,
      headline: 'Test day',
      subline: `${CHALLENGE_DAYS} days complete`,
    };
  }

  return {
    totalDays: CHALLENGE_DAYS,
    startKey,
    endKey,
    testKey,
    rawDay,
    day: CHALLENGE_DAYS,
    daysLeft: 0,
    pct: 100,
    status: 'complete',
    chipLabel: `${CHALLENGE_DAYS} days complete`,
    headline: 'Complete',
    subline: `${CHALLENGE_DAYS} days finished`,
  };
}
