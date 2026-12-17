const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../js/engine.js');

const DEADLINE = new Date(2026, 9, 28, 18, 0);

function makeData(overrides) {
  return Object.assign({
    total_pp: 1000, baseline_pp: 1000, streak: 0, best_streak: 0, last_completion_date: null,
    categories: [{ name: 'Work', weight: 1.5 }], active_tasks: [], history: []
  }, overrides);
}

function makeTask(overrides) {
  return Object.assign({
    id: 'a', title: 'Task', category: 'Work', severity: 'high', base_pp: 100,
    deadline: DEADLINE.toISOString(), recurring: 'none'
  }, overrides);
}

const at = (d, h, m) => new Date(2026, 9, d, h, m || 0);

test('PP: base PP capped by priority, timing, rescheduling and category weight', () => {
  const data = makeData();
  // base_pp 100 is within High's 200; Work weighs 1.5
  assert.equal(E.ppBreakdown(data, makeTask(), at(27, 10)).total, 225); // 100 ×1.5 early ×1.5
  assert.equal(E.ppBreakdown(data, makeTask(), at(28, 16)).total, 150); // 2h early is just on time
  assert.equal(E.ppBreakdown(data, makeTask(), at(28, 19)).total, 75); // late ×½
  assert.equal(E.ppBreakdown(data, makeTask({ rescheduled: true }), at(28, 16)).total, 75); // ×½
  assert.equal(E.ppBreakdown(data, makeTask({ category: 'Gone', severity: 'low' }), at(28, 16)).total, 50); // Low caps at 50
  assert.equal(E.ppBreakdown(data, makeTask({ base_pp: 1000000, severity: 'life_changing' }), at(27, 10)).total, 1125); // 500 cap
});

test('PP: the early bonus needs 24 hours or more, and is ×1.5', () => {
  const data = makeData({ categories: [] });
  const task = makeTask({ category: 'None', severity: 'med' });
  assert.equal(E.ppBreakdown(data, task, at(27, 18)).total, 150); // exactly 24h before
  assert.equal(E.ppBreakdown(data, task, at(27, 18)).timing, 'early');
  assert.equal(E.ppBreakdown(data, task, at(27, 18, 1)).total, 100); // a minute later: on time
  assert.equal(E.ppBreakdown(data, task, at(27, 18, 1)).timing, 'ontime');
  assert.equal(E.maxPp(data, task), 150);
});

test('PP: what a priority allows', () => {
  assert.deepEqual(E.SEVERITY_ORDER.map(k => E.SEVERITY[k].cap), [50, 100, 200, 500]);
  assert.equal(E.basePp({ severity: 'high', base_pp: 20 }), 20);
  assert.equal(E.basePp({ severity: 'high', base_pp: 5000 }), 200);
  assert.equal(E.basePp({ severity: 'low' }), 50);
  assert.equal(E.basePp({ severity: 'nonsense' }), 100);
  assert.equal(E.clampBase(600, 'low'), 50);
  assert.equal(E.clampBase(0, 'low'), 1);
  assert.equal(E.clampBase(37.6, 'high'), 38);
  assert.equal(E.clampBase('abc', 'med'), 100);
  assert.equal(E.baseAfterPriorityChange(100, 'med', 'high'), 200); // left at the max: follows it
  assert.equal(E.baseAfterPriorityChange(80, 'med', 'high'), 80); // your own value is kept
  assert.equal(E.baseAfterPriorityChange(80, 'med', 'low'), 50); // but never above the new max
  assert.deepEqual(E.basePresets('low'), [10, 25, 50]);
  assert.deepEqual(E.basePresets('life_changing'), [100, 250, 500]);
  const d = makeData();
  assert.equal(E.addTask(d, { title: 'x', severity: 'life_changing', base_pp: 99999, deadline: DEADLINE }).base_pp, 500);
  assert.equal(E.addTask(d, { title: 'y', severity: 'low', base_pp: 30, deadline: DEADLINE }).base_pp, 30);
  assert.equal(E.addTask(d, { title: 'z', severity: 'low', deadline: DEADLINE }).base_pp, 50);
});

test('missing a task costs the most it could have earned', () => {
  const data = makeData();
  assert.equal(E.missPenalty(makeTask(), data), 225);
  assert.equal(E.missPenalty(makeTask({ rescheduled: true }), data), 225); // rescheduling doesn't soften it
  assert.equal(E.missPenalty(makeTask({ severity: 'life_changing', base_pp: undefined }), data), 1125);
  assert.equal(E.missPenalty(makeTask({ severity: 'low' })), 75); // capped at 50; no data: weight 1
  assert.equal(E.missPenalty(makeTask({ miss_pp: 5 }), data), 5); // a task's own penalty wins
  const d = makeData({ baseline_pp: 500 });
  d.active_tasks.push(makeTask());
  assert.equal(E.missTask(d, 'a', at(28, 20)).loss, 225);
  assert.equal(d.total_pp, 275);
});

test('levels: 500 PP to level 2, then each one takes 250 PP more than the last', () => {
  assert.equal(E.levelFor(0), 0);
  assert.equal(E.levelFor(1), 1);
  assert.equal(E.levelFor(499), 1);
  assert.equal(E.levelFor(500), 2);
  assert.equal(E.levelFor(1249), 2);
  assert.equal(E.levelFor(1250), 3);
  assert.equal(E.levelFor(2250), 4);
  assert.deepEqual([2, 3, 4, 5, 10, 20].map(E.levelStart), [500, 1250, 2250, 3500, 13500, 52250]);
  for (let l = 1; l < 60; l++) assert.equal(E.levelFor(E.levelStart(l + 1)), l + 1);
  const lp = E.levelProgress(1500);
  assert.equal(lp.level, 3);
  assert.equal(lp.start, 1250);
  assert.equal(lp.next, 2250);
  assert.equal(lp.toNext, 750);
  assert.equal(lp.nextTitle, 'Disciplined Doer');
  assert.equal(lp.nextTitleLevel, 4);
  assert.equal(lp.nextLevel, 4);
  assert.equal(E.levelProgress(0).nextLevel, 2);
});

test('titles', () => {
  assert.equal(E.TITLE_BANDS.length, 13);
  assert.equal(E.titleFor(0), 'Casual Rookie');
  assert.equal(E.titleFor(1), 'Casual Rookie');
  assert.equal(E.titleFor(2), 'Steady Starter');
  assert.equal(E.titleFor(12), 'Versatile Grinder');
  assert.equal(E.titleFor(25), 'Unstoppable');
  assert.equal(E.titleFor(49), 'Living Legend');
  assert.equal(E.titleFor(80), 'Motion Master');
});

test('streaks are derived from completion days in local time', () => {
  const d = makeData();
  const done = (id, when) => d.history.push({ id, status: 'completed', pp_earned: 10, completion_time: when.toISOString() });
  done('a', at(27, 0, 30)); // just after midnight still counts for the 27th
  E.recomputeDerived(d);
  assert.equal(d.last_completion_date, '2026-10-27');
  done('b', at(28, 1));
  done('c', at(28, 23));
  E.recomputeDerived(d);
  assert.equal(d.streak, 2);
  assert.equal(E.effectiveStreak(d, at(29, 12)), 2);
  assert.equal(E.effectiveStreak(d, at(30, 12)), 0);
  done('d', new Date(2026, 10, 3));
  E.recomputeDerived(d);
  assert.equal(d.streak, 1);
  assert.equal(d.best_streak, 2);
  assert.equal(d.total_pp, 1040);
});

test('PP replays history in order from the baseline, floored at 0', () => {
  const d = makeData({ baseline_pp: 15 });
  d.history.push(
    { id: 'h2', pp_earned: 100, completion_time: at(28, 12).toISOString() },
    { id: 'h1', pp_earned: -50, completion_time: at(28, 9).toISOString() }
  );
  E.recomputeDerived(d);
  assert.equal(d.total_pp, 100); // 15 − 50 floors at 0, then +100
  assert.equal(E.baselineFor(d.history, 960), 910);
});

test('resolutions and respawns get deterministic ids', () => {
  const d = makeData();
  d.active_tasks.push(makeTask({ id: 'run', recurring: 'daily' }));
  E.completeTask(d, 'run', at(28, 16));
  assert.equal(d.history[0].id, 'hist-run');
  assert.equal(d.history[0].task_id, 'run');
  const next = d.active_tasks[0];
  assert.equal(next.id, 'run@2026-10-29');
  assert.equal(next.series_id, 'run');
  assert.equal(next.origin, 'run:completed');
  E.missTask(d, next.id, new Date(2026, 10, 3, 12));
  assert.equal(d.active_tasks[0].id, 'run@2026-11-03');
  assert.ok(d.history.some(h => h.id === 'hist-run@2026-10-29-skip-2026-11-02' && h.origin === 'run@2026-10-29:missed'));
});

test('completing an on-time daily task schedules tomorrow with no catch-up', () => {
  const d = makeData({ total_pp: 0, baseline_pp: 0 });
  d.active_tasks.push(makeTask({ recurring: 'daily' }));
  const r = E.completeTask(d, 'a', at(28, 16));
  assert.equal(r.earned, 150);
  assert.equal(r.catchUp, 0);
  assert.equal(d.active_tasks.length, 1);
  assert.equal(new Date(d.active_tasks[0].deadline).getTime(), at(29, 18).getTime());
});

test('a daily task ignored for 7 days costs 3 misses and resumes in the future', () => {
  // Deadlines from 28 Oct to 3 Nov have passed (7 occurrences); the app is opened on 3 Nov at 7 PM
  const d = makeData();
  d.active_tasks.push(makeTask({ recurring: 'daily', severity: 'med' }));
  const now = new Date(2026, 10, 3, 19);
  const results = E.autoMissOverdue(d, now);
  assert.equal(results.length, 1);
  const misses = d.history.filter(h => h.status === 'missed');
  assert.equal(misses.length, 3);
  assert.equal(misses.filter(h => h.catch_up).length, 2);
  assert.equal(d.total_pp, 1000 - 3 * 225); // 100 ×1.5 ×1.5 each
  assert.equal(d.active_tasks.length, 1);
  const next = new Date(d.active_tasks[0].deadline);
  assert.ok(next > now);
  assert.equal(next.getHours(), 18);
});

test('catch-up rule: floor(ignored / 2), at least the original miss', () => {
  const cases = [
    // [days after the deadline the task is missed, expected total misses]
    [0.5, 1], // nothing skipped
    [1.5, 1], // 2 ignored
    [2.5, 1], // 3 ignored
    [3.5, 2], // 4 ignored
    [29.5, 15] // 30 ignored, no cap
  ];
  cases.forEach(([daysLate, expected]) => {
    const d = makeData();
    d.active_tasks.push(makeTask({ recurring: 'daily' }));
    E.missTask(d, 'a', new Date(DEADLINE.getTime() + daysLate * 86400000));
    assert.equal(d.history.length, expected, `${daysLate} days late`);
  });
});

test('completing a daily task 3 days late charges one skipped repeat', () => {
  const d = makeData({ total_pp: 0, baseline_pp: 0 });
  d.active_tasks.push(makeTask({ recurring: 'daily', severity: 'med' }));
  const r = E.completeTask(d, 'a', at(31, 12)); // the 29th and 30th went by
  assert.equal(r.catchUp, 1);
  assert.equal(r.catchUpLoss, 225);
  assert.equal(d.history.filter(h => h.status === 'completed').length, 1);
  assert.equal(new Date(d.active_tasks[0].deadline).getTime(), at(31, 18).getTime());
});

test('weekly repeats skip whole weeks', () => {
  const d = makeData();
  d.active_tasks.push(makeTask({ recurring: 'weekly' }));
  E.missTask(d, 'a', new Date(2026, 10, 20, 12)); // 3 weekly deadlines skipped, 4 ignored
  assert.equal(d.history.length, 2);
  assert.equal(new Date(d.active_tasks[0].deadline).getTime(), new Date(2026, 10, 25, 18).getTime());
});

test('auto-miss waits 72 hours', () => {
  const d = makeData({ total_pp: 300, baseline_pp: 300 });
  d.active_tasks.push(makeTask());
  assert.equal(E.autoMissOverdue(d, at(31, 17)).length, 0);
  assert.equal(E.autoMissOverdue(d, at(31, 19)).length, 1);
  assert.equal(d.total_pp, 75);
});

test('due-date buckets', () => {
  const now = at(28, 12);
  assert.equal(E.bucketFor(at(28, 11), now), 'overdue');
  assert.equal(E.bucketFor(at(28, 23), now), 'today');
  assert.equal(E.bucketFor(at(29, 1), now), 'tomorrow');
  assert.equal(E.bucketFor(new Date(2026, 10, 2), now), 'week');
  assert.equal(E.bucketFor(new Date(2026, 10, 10), now), 'later');
});

test('ids stay unique within the same millisecond', () => {
  const ids = new Set();
  for (let i = 0; i < 5000; i++) ids.add(E.newId('hist'));
  assert.equal(ids.size, 5000);
});

test('undo a completion: the task comes back as it was and the PP comes off', () => {
  const d = makeData({ baseline_pp: 0 });
  d.active_tasks.push(makeTask({ description: 'note', rescheduled: true, rescheduled_reason: 'sick' }));
  E.completeTask(d, 'a', at(28, 16));
  assert.equal(d.total_pp, 75); // 100 on time, rescheduled ×½, ×1.5
  assert.ok(E.canUndoResolution(d, d.history[0], at(28, 17)));
  const r = E.undoResolution(d, 'hist-a', at(28, 17));
  assert.ok(r);
  assert.equal(d.history.length, 0);
  assert.equal(d.total_pp, 0);
  assert.deepEqual(d.active_tasks, [makeTask({ description: 'note', rescheduled: true, rescheduled_reason: 'sick' })]);
  assert.equal(E.undoResolution(d, 'hist-a', at(28, 17)), null); // nothing left to undo
});

test('undo a repeating task: its next copy and skipped-repeat misses go too', () => {
  const d = makeData({ baseline_pp: 1000 });
  d.active_tasks.push(makeTask({ recurring: 'daily', severity: 'med' }));
  E.completeTask(d, 'a', at(31, 12)); // the 29th and 30th went by: one skipped repeat
  assert.equal(d.history.length, 2);
  assert.equal(d.active_tasks[0].id, 'a@2026-10-31');
  E.undoResolution(d, 'hist-a', at(31, 13));
  assert.equal(d.history.length, 0);
  assert.deepEqual(d.active_tasks.map(t => [t.id, t.recurring]), [['a', 'daily']]);
  assert.equal(d.total_pp, 1000);
  // Completing it again schedules the same next copy
  E.completeTask(d, 'a', at(31, 14));
  assert.equal(d.active_tasks[0].id, 'a@2026-10-31');
});

test('undo a repeating task whose next copy is already done: it comes back as a one-off', () => {
  const d = makeData();
  d.active_tasks.push(makeTask({ recurring: 'daily' }));
  E.completeTask(d, 'a', at(28, 16));
  E.completeTask(d, 'a@2026-10-29', at(29, 16));
  E.undoResolution(d, 'hist-a', at(29, 17));
  const back = d.active_tasks.find(t => t.id === 'a');
  assert.equal(back.recurring, 'none');
  assert.ok(d.history.some(h => h.id === 'hist-a@2026-10-29'));
});

test('undo a miss gives the PP back', () => {
  const d = makeData({ baseline_pp: 500 });
  d.active_tasks.push(makeTask());
  E.missTask(d, 'a', at(28, 20));
  assert.equal(d.total_pp, 275);
  E.undoResolution(d, 'hist-a', at(28, 21));
  assert.equal(d.total_pp, 500);
  assert.equal(d.active_tasks.length, 1);
});

test('undo is open for 3 days, deferrals included, but not for a skipped repeat on its own', () => {
  const d = makeData();
  d.active_tasks.push(makeTask({ recurring: 'daily' }));
  const nov1 = new Date(2026, 10, 1, 12);
  E.missTask(d, 'a', nov1); // four ignored: one skipped-repeat miss
  const skip = d.history.find(h => h.catch_up);
  assert.ok(skip);
  assert.equal(E.canUndoResolution(d, skip, nov1), false);
  const miss = d.history.find(h => h.id === 'hist-a');
  assert.equal(E.canUndoResolution(d, miss, new Date(2026, 10, 4, 12)), true); // 3 days later
  assert.equal(E.canUndoResolution(d, miss, new Date(2026, 10, 4, 12, 1)), false); // past 3 days
  d.active_tasks.push(makeTask({ id: 'b', deadline: at(31, 18).toISOString() }));
  E.deferTask(d, 'b', at(31, 13));
  assert.ok(E.undoResolution(d, 'hist-b', at(31, 14)));
  assert.ok(d.active_tasks.some(t => t.id === 'b'));
});

test('a task put back after its auto-miss time gets another 72 hours', () => {
  const d = makeData();
  d.active_tasks.push(makeTask());
  const later = new Date(2026, 10, 1, 12); // the deadline was 28 Oct, 6 PM: auto-miss time was 31 Oct, 6 PM
  E.completeTask(d, 'a', at(30, 18)); // done two days late
  E.undoResolution(d, 'hist-a', later);
  const back = d.active_tasks[0];
  assert.equal(back.restored_at, later.toISOString());
  assert.equal(E.autoMissOverdue(d, new Date(2026, 11, 1)).length, 1); // after the fresh 72h
  d.active_tasks.push(Object.assign({}, back, { id: 'c', restored_at: later.toISOString() }));
  assert.equal(E.autoMissOverdue(d, new Date(2026, 10, 4, 11)).length, 0); // within it
  // Rescheduling sets a new deadline, so the grace period goes
  E.rescheduleTask(d, 'c', at(29, 9));
  assert.equal(d.active_tasks.find(t => t.id === 'c').restored_at, undefined);
});

test('undo works on history from before entries kept a copy of the task', () => {
  const d = makeData({ baseline_pp: 0 });
  d.history.push({ id: 'hist-old', task_id: 'old', title: 'Old', category: 'Work', severity: 'low', deadline: DEADLINE.toISOString(),
    completion_time: at(28, 12).toISOString(), pp_earned: 200, base_pp: 100, status: 'completed' });
  d.active_tasks.push({ id: 'old@2026-10-29', series_id: 'old', origin: 'old:completed', title: 'Old', category: 'Work', severity: 'low',
    base_pp: 100, deadline: at(29, 18).toISOString(), recurring: 'daily', rescheduled: false });
  E.recomputeDerived(d);
  E.undoResolution(d, 'hist-old', at(28, 13));
  assert.deepEqual(d.active_tasks.map(t => [t.id, t.recurring, t.series_id]), [['old', 'daily', 'old']]);
  assert.equal(d.total_pp, 0);
});

test('reset progress clears PP, streaks and history but keeps tasks', () => {
  const d = makeData({ baseline_pp: 900, baseline_best_streak: 12 });
  d.active_tasks.push(makeTask(), makeTask({ id: 'b' }));
  E.completeTask(d, 'a', at(28, 16));
  E.resetProgress(d);
  assert.equal(d.total_pp, 0);
  assert.equal(d.streak, 0);
  assert.equal(d.best_streak, 0);
  assert.equal(d.history.length, 0);
  assert.deepEqual(d.active_tasks.map(t => t.id), ['b']);
  assert.equal(E.levelFor(d.total_pp), 0);
});
