const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../js/engine.js');

function makeData() {
  return { total_pp: 0, baseline_pp: 0, streak: 0, best_streak: 0, last_completion_date: null,
    categories: [{ name: 'Work', weight: 1 }], active_tasks: [], history: [] };
}

const day = (y, m, d, h) => new Date(y, m - 1, d, h === undefined ? 18 : h);
const key = d => E.dateKey(d);

function add(data, fields) {
  return E.addTask(data, Object.assign({ title: 'T', category: 'Work', severity: 'med', base_pp: 50 }, fields));
}

test('every N weeks: the next copy lands N weeks on, at the same time', () => {
  const d = makeData();
  const t = add(d, { deadline: day(2026, 11, 2), recurring: 'weekly', repeat_every: 3 });
  const r = E.completeTask(d, t.id, day(2026, 11, 2, 10));
  assert.ok(r);
  const next = d.active_tasks[0];
  assert.equal(key(next.deadline), '2026-11-23');
  assert.equal(new Date(next.deadline).getHours(), 18);
  assert.equal(next.repeat_every, 3);
  assert.equal(next.recurring, 'weekly');
});

test('weekly gaps are clamped to 1–4 and monthly to 1–12', () => {
  const d = makeData();
  assert.equal(add(d, { deadline: day(2026, 11, 2), recurring: 'weekly', repeat_every: 9 }).repeat_every, 4);
  assert.equal(add(d, { deadline: day(2026, 11, 2), recurring: 'weekly', repeat_every: 0 }).repeat_every, 1);
  assert.equal(add(d, { deadline: day(2026, 11, 2), recurring: 'monthly', repeat_every: 40 }).repeat_every, 12);
  assert.equal(add(d, { deadline: day(2026, 11, 2), recurring: 'daily', repeat_every: 3 }).repeat_every, undefined);
  assert.equal(add(d, { deadline: day(2026, 11, 2), recurring: 'fortnightly' }).recurring, 'none');
});

test('monthly keeps its day: 31 Jan, 28 Feb, 31 Mar, 30 Apr', () => {
  const t = E.normalizeRepeat({ deadline: day(2027, 1, 31).toISOString(), recurring: 'monthly' });
  assert.equal(t.repeat_day, 31);
  let d = new Date(t.deadline);
  const seen = [];
  for (let i = 0; i < 3; i++) { d = E.nextRepeatDate(t, d); seen.push(key(d)); }
  assert.deepEqual(seen, ['2027-02-28', '2027-03-31', '2027-04-30']);
});

test('every 3 months, and the next copy carries the day of the month', () => {
  const d = makeData();
  const t = add(d, { deadline: day(2026, 11, 30), recurring: 'monthly', repeat_every: 3 });
  E.completeTask(d, t.id, day(2026, 11, 29));
  const next = d.active_tasks[0];
  assert.equal(key(next.deadline), '2027-02-28');
  assert.equal(next.repeat_day, 30);
  assert.equal(key(E.nextRepeatDate(next, next.deadline)), '2027-05-30');
});

test('yearly: 29 Feb falls on 28 Feb in other years and comes back in leap years', () => {
  const t = E.normalizeRepeat({ deadline: day(2028, 2, 29).toISOString(), recurring: 'yearly' });
  const a = E.nextRepeatDate(t, t.deadline);
  assert.equal(key(a), '2029-02-28');
  let d = a;
  for (let i = 0; i < 3; i++) d = E.nextRepeatDate(t, d);
  assert.equal(key(d), '2032-02-29');
});

test('custom dates: one copy per date, then the series ends', () => {
  const d = makeData();
  const t = add(d, { deadline: day(2026, 12, 18), recurring: 'custom', repeat_dates: ['2027-01-05', '2026-12-18', '2026-12-25', '2026-12-25', 'nope'] });
  assert.deepEqual(t.repeat_dates, ['2026-12-18', '2026-12-25', '2027-01-05']);
  assert.equal(E.repeatText(t), 'On your dates · 2 more dates');

  E.completeTask(d, t.id, day(2026, 12, 18, 9));
  let next = d.active_tasks[0];
  assert.equal(key(next.deadline), '2026-12-25');
  assert.equal(new Date(next.deadline).getHours(), 18);

  E.completeTask(d, next.id, day(2026, 12, 25, 9));
  next = d.active_tasks[0];
  assert.equal(key(next.deadline), '2027-01-05');
  assert.equal(E.repeatText(next), 'On your dates · last one');

  E.completeTask(d, next.id, day(2027, 1, 5, 9));
  assert.equal(d.active_tasks.length, 0);
});

test('custom dates that went by unattended are charged like skipped repeats', () => {
  const d = makeData();
  const t = add(d, { deadline: day(2026, 12, 1), recurring: 'custom', repeat_dates: ['2026-12-01', '2026-12-03', '2026-12-05', '2026-12-30'] });
  // Done on the 6th: the 3rd and 5th were skipped, which costs one miss
  const r = E.completeTask(d, t.id, day(2026, 12, 6, 9));
  assert.equal(r.catchUp, 1);
  assert.equal(key(d.active_tasks[0].deadline), '2026-12-30');
});

test('a custom series whose dates have all passed ends without a next copy', () => {
  const d = makeData();
  const t = add(d, { deadline: day(2026, 12, 1), recurring: 'custom', repeat_dates: ['2026-12-01', '2026-12-02'] });
  E.completeTask(d, t.id, day(2026, 12, 9));
  assert.equal(d.active_tasks.length, 0);
});

test('custom with no dates left is a one-off', () => {
  assert.equal(E.normalizeRepeat({ deadline: day(2026, 12, 1).toISOString(), recurring: 'custom', repeat_dates: [] }).recurring, 'none');
});

test('labels', () => {
  assert.equal(E.repeatText({ recurring: 'weekly', repeat_every: 2 }), 'Every 2 weeks');
  assert.equal(E.repeatTag({ recurring: 'weekly', repeat_every: 2 }), '2 WEEKS');
  assert.equal(E.repeatText({ recurring: 'monthly', repeat_every: 1 }), 'Every month');
  assert.equal(E.repeatTag({ recurring: 'monthly', repeat_every: 6 }), '6 MONTHS');
  assert.equal(E.repeatTag({ recurring: 'yearly' }), 'YEARLY');
  assert.equal(E.repeatText({ recurring: 'none' }), 'Does not repeat');
});

test('undoing a completion of a monthly task removes its next copy and keeps the repeat', () => {
  const d = makeData();
  const t = add(d, { deadline: day(2026, 12, 15), recurring: 'monthly', repeat_every: 2 });
  E.completeTask(d, t.id, day(2026, 12, 14));
  const hist = d.history[0];
  E.undoResolution(d, hist.id, day(2026, 12, 14, 20));
  assert.equal(d.active_tasks.length, 1);
  assert.equal(d.active_tasks[0].id, t.id);
  assert.equal(d.active_tasks[0].recurring, 'monthly');
  assert.equal(d.active_tasks[0].repeat_every, 2);
});
