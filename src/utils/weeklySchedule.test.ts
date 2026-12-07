import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WEEK_DAYS,
  createDefaultWeeklySchedule,
  formatScheduleDurationBadge,
  getCurrentWeekRangeLabel,
  getTodayWeeklyDay,
} from './weeklySchedule';

test('getTodayWeeklyDay maps every JS weekday accurately to WeeklyDay', () => {
  assert.equal(getTodayWeeklyDay(new Date(2026, 11, 7)), 'Mon'); // Mon Dec 7 2026
  assert.equal(getTodayWeeklyDay(new Date(2026, 11, 8)), 'Tue');
  assert.equal(getTodayWeeklyDay(new Date(2026, 11, 13)), 'Sun');
});

test('getCurrentWeekRangeLabel formats same-month and cross-month Mon-Sun ranges', () => {
  // Mon Dec 7 2026 -> Dec 7 – 13
  assert.equal(getCurrentWeekRangeLabel(new Date(2026, 11, 7)), 'Dec 7 – 13');
  // Wed Dec 9 2026 -> still Dec 7 – 13
  assert.equal(getCurrentWeekRangeLabel(new Date(2026, 11, 9)), 'Dec 7 – 13');
  // Sun Dec 13 2026 -> still Dec 7 – 13
  assert.equal(getCurrentWeekRangeLabel(new Date(2026, 11, 13)), 'Dec 7 – 13');
  // Thu Dec 31 2026 -> Dec 28 – Jan 3
  assert.equal(getCurrentWeekRangeLabel(new Date(2026, 11, 31)), 'Dec 28 – Jan 3');
});

test('formatScheduleDurationBadge renders crisp duration labels', () => {
  assert.equal(formatScheduleDurationBadge(45), '45 min');
  assert.equal(formatScheduleDurationBadge(60), '1 hr');
  assert.equal(formatScheduleDurationBadge(180), '3 hrs');
  assert.equal(formatScheduleDurationBadge(90), '1h 30m');
});

test('createDefaultWeeklySchedule covers all 7 days of the week with structured slots', () => {
  const items = createDefaultWeeklySchedule();
  assert.ok(items.length >= 14);
  for (const day of WEEK_DAYS) {
    assert.ok(
      items.some((item) => item.day === day),
      `Expected at least one default schedule slot on ${day}`
    );
  }
});
