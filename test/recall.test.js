const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../js/engine.js');
const R = require('../js/recall-core.js');

const DAY = '2026-12-10';
const DEADLINE = new Date(2026, 11, 10, 23, 0);

function makeData(overrides) {
  return Object.assign({
    total_pp: 0, baseline_pp: 0, streak: 0, best_streak: 0, last_completion_date: null,
    categories: [{ name: 'Self Study', weight: 1 }, { name: 'Leetcode', weight: 1.5, active: true }],
    active_tasks: [], history: []
  }, overrides);
}

function status(overrides) {
  return Object.assign({
    day: DAY, needed: true, total: 5, done: 0, left: 5, transfers_left: 0, est_minutes: 8,
    finished: false, finished_at: null, deadline: DEADLINE.toISOString(),
    title: 'Revise 5 DSA problems (~8 min)', description: 'Recall: 5 cards due today.'
  }, overrides);
}

const at = (h, m) => new Date(2026, 11, 10, h, m || 0);

test('Recall: adds today\'s task in the LeetCode category once', () => {
  const data = makeData();
  const out = R.reconcile(data, status(), at(9));
  assert.equal(out.action, 'add');
  assert.equal(data.active_tasks.length, 1);
  const t = data.active_tasks[0];
  assert.equal(t.id, 'recall-2026-12-10');
  assert.equal(t.category, 'Leetcode');
  assert.equal(t.title, 'Revise 5 DSA problems (~8 min)');
  assert.equal(t.deadline, DEADLINE.toISOString());
  assert.equal(R.plan(data, status()).action, 'none'); // same numbers: nothing to save
  assert.equal(R.reconcile(data, status(), at(9)).action, 'none');
  assert.equal(data.active_tasks.length, 1);
});

test('Recall: keeps the title current, then completes at the last review\'s time', () => {
  const data = makeData();
  R.reconcile(data, status(), at(9));
  const out = R.reconcile(data, status({ done: 3, left: 2, title: 'Revise 2 DSA problems (~3 min)', description: 'Recall: 3 of 5 reviewed today.' }), at(10));
  assert.equal(out.action, 'update');
  assert.equal(data.active_tasks[0].title, 'Revise 2 DSA problems (~3 min)');

  const done = R.reconcile(data, status({ done: 5, left: 0, finished: true, finished_at: at(10, 20).toISOString(), title: 'Revise 5 DSA problems (done)' }), at(15));
  assert.equal(done.action, 'complete');
  assert.equal(data.active_tasks.length, 0);
  const h = data.history.find(x => x.task_id === 'recall-2026-12-10');
  assert.equal(h.status, 'completed');
  assert.equal(h.completion_time, at(10, 20).toISOString()); // credited when the reviews were done
  assert.equal(h.pp_earned, E.ppBreakdown(data, Object.assign({}, done.task), at(10, 20)).total);
  assert.equal(h.pp_earned, 90); // 60 base (within Med's 100), on time, x1.5 Leetcode
  assert.equal(data.total_pp, 90);

  // Once resolved it's left alone, even if more cards turn up later that day.
  assert.equal(R.reconcile(data, status({ total: 6, left: 1, done: 5 }), at(16)).action, 'none');
  assert.equal(data.active_tasks.length, 0);
});

test('Recall: nothing due, Recall down, or deleted by hand: no task', () => {
  const data = makeData();
  assert.equal(R.reconcile(data, status({ needed: false, total: 0, left: 0 }), at(9)).action, 'none');
  assert.equal(R.reconcile(data, null, at(9)).action, 'none');
  assert.equal(R.reconcile(data, { day: 'garbage' }, at(9)).action, 'none');
  assert.equal(data.active_tasks.length, 0);
  // The user deleted the task we made today: don't put it back.
  assert.equal(R.reconcile(data, status(), at(9), DAY).action, 'none');
  // A new day is a new task.
  assert.equal(R.reconcile(data, status({ day: '2026-12-11' }), at(9), DAY).action, 'add');
});

test('Recall: finished before Motion saw it gets added as done', () => {
  const data = makeData();
  const out = R.reconcile(data, status({ done: 5, left: 0, finished: true, finished_at: at(8).toISOString() }), at(12));
  assert.equal(out.action, 'add-complete');
  assert.equal(data.active_tasks.length, 0);
  assert.equal(data.history[0].status, 'completed');
  assert.equal(data.history[0].completion_time, at(8).toISOString());
});

test('Recall: category falls back to "Leetcode" and matches DSA', () => {
  assert.equal(R.categoryFor(makeData({ categories: [{ name: 'Work' }] })), 'Leetcode');
  assert.equal(R.categoryFor(makeData({ categories: [{ name: 'DSA practice' }] })), 'DSA practice');
  assert.equal(R.categoryFor(makeData({ categories: [{ name: 'LeetCode', active: false }, { name: 'DSA' }] })), 'DSA');
});
