const test = require('node:test');
const assert = require('node:assert/strict');
const V = require('../js/valtr-core.js');
const C = require('../js/classroom-core.js');

function makeData(overrides) {
  return Object.assign({
    total_pp: 0, baseline_pp: 0, streak: 0, best_streak: 0, last_completion_date: null,
    categories: [{ name: 'Self Study', weight: 1 }, { name: 'College', weight: 2 }, { name: 'Leetcode', weight: 1.5 },
      { name: 'Lifestyle', weight: 1 }],
    active_tasks: [], history: []
  }, overrides);
}

const NOW = new Date(2026, 11, 11, 10, 0); // 11 Dec 2026, 10:00 local

function rotation(passwords) {
  return { app: 'valtr', version: 1, passwords };
}

// ------------------------------------------------------------------ Valtr

test('Valtr: a password due within a week becomes a task in Lifestyle; later ones wait', () => {
  const data = makeData();
  const file = rotation([
    { id: 1, site: 'github.com', changed: '2026-09-17', due: '2026-12-16' },
    { id: 2, site: 'bank.example', changed: '2026-12-01', due: '2027-03-01' }
  ]);
  const out = V.reconcile(data, file, { now: NOW, seen: new Set() });
  assert.equal(out.added.length, 1);
  const t = data.active_tasks[0];
  assert.equal(t.id, 'valtr-1-2026-09-17');
  assert.equal(t.title, 'Change your github.com password');
  assert.equal(t.category, 'Lifestyle');
  assert.equal(t.description, 'Valtr: due for rotation in 5 days.');
  assert.equal(new Date(t.deadline).getTime(), new Date(2026, 11, 16, 21).getTime());
  assert.equal(V.reconcile(data, file, { now: NOW, seen: new Set(['1-2026-09-17']) }).changed, false);
});

test('Valtr: changing the password completes the task; deleting it or a longer period removes it', () => {
  const data = makeData();
  const seen = new Set();
  V.reconcile(data, rotation([
    { id: 1, site: 'github.com', changed: '2026-09-17', due: '2026-12-16' },
    { id: 2, site: 'x.com', changed: '2026-09-13', due: '2026-12-12' },
    { id: 3, site: 'y.com', changed: '2026-11-13', due: '2026-12-13' }
  ]), { now: NOW, seen });
  assert.equal(data.active_tasks.length, 3);

  const later = new Date(2026, 11, 12, 9);
  const out = V.reconcile(data, rotation([
    { id: 1, site: 'github.com', changed: '2026-12-12', due: '2027-03-12' }, // rotated
    { id: 3, site: 'y.com', changed: '2026-11-13', due: '2027-11-13' } // only the period changed
  ]), { now: later, seen });
  assert.equal(out.completed.length, 1);
  assert.equal(out.completed[0].task.id, 'valtr-1-2026-09-17');
  assert.ok(out.completed[0].earned > 0);
  assert.deepEqual(out.deleted.map(t => t.id).sort(), ['valtr-2-2026-09-13', 'valtr-3-2026-11-13']);
  assert.equal(data.active_tasks.length, 0);
  assert.equal(data.history.filter(h => h.status === 'completed').length, 1);
});

test('Valtr: an old vault adds at most 3 tasks, most overdue first, due tomorrow night', () => {
  const data = makeData();
  const pw = [1, 2, 3, 4, 5].map(i => ({ id: i, site: `s${i}.com`, due: `2026-0${i}-01` }));
  const out = V.reconcile(data, rotation(pw), { now: NOW, seen: new Set() });
  assert.deepEqual(out.added.map(t => t.title), ['Change your s1.com password', 'Change your s2.com password', 'Change your s3.com password']);
  assert.match(out.added[0].description, /overdue for rotation by \d+ days/);
  assert.equal(new Date(out.added[0].deadline).getTime(), new Date(2026, 11, 12, 21).getTime());
});

test('Valtr: a task deleted by hand stays deleted; a bad file changes nothing', () => {
  const data = makeData();
  const seen = new Set();
  const file = rotation([{ id: 1, site: 'github.com', due: '2026-12-16' }]);
  V.reconcile(data, file, { now: NOW, seen });
  data.active_tasks = [];
  assert.equal(V.reconcile(data, file, { now: NOW, seen }).changed, false);
  assert.equal(V.reconcile(makeData(), { nope: 1 }, { now: NOW }).changed, false);
  assert.equal(V.reconcile(makeData(), null, { now: NOW }).changed, false);
});

// ------------------------------------------------------------------ Classroom

function snapshot(work, submissions) {
  return {
    courses: [{ id: 'c1', name: 'Operating Systems' }],
    work,
    submissions: submissions || []
  };
}

test('Classroom: an upcoming assignment becomes a College task at its UTC due time', () => {
  const data = makeData();
  const s = snapshot([
    { id: 'w1', courseId: 'c1', title: 'Lab 4', dueDate: { year: 2026, month: 12, day: 14 }, dueTime: { hours: 18, minutes: 29 } },
    { id: 'w2', courseId: 'c1', title: 'No due date' },
    { id: 'w3', courseId: 'c1', title: 'Far away', dueDate: { year: 2027, month: 3, day: 1 } },
    { id: 'w4', courseId: 'c9', title: 'Course not in the list', dueDate: { year: 2026, month: 12, day: 14 } }
  ]);
  const out = C.reconcile(data, s, { now: NOW, seen: new Set() });
  assert.equal(out.added.length, 1);
  const t = data.active_tasks[0];
  assert.equal(t.id, 'classroom-c1-w1');
  assert.equal(t.title, 'Operating Systems: Lab 4');
  assert.equal(t.category, 'College');
  assert.equal(t.deadline, '2026-12-14T18:29:00.000Z');
});

test('Classroom: a moved due date follows; turning it in completes at that time', () => {
  const data = makeData();
  const seen = new Set();
  const w = { id: 'w1', courseId: 'c1', title: 'Lab 4', dueDate: { year: 2026, month: 12, day: 14 }, dueTime: { hours: 18 } };
  C.reconcile(data, snapshot([w]), { now: NOW, seen });
  const moved = Object.assign({}, w, { dueDate: { year: 2026, month: 12, day: 16 } });
  const out = C.reconcile(data, snapshot([moved]), { now: NOW, seen });
  assert.equal(out.updated.length, 1);
  assert.equal(data.active_tasks[0].deadline, '2026-12-16T18:00:00.000Z');

  const turnedIn = '2026-12-15T10:00:00Z';
  const done = C.reconcile(data, snapshot([moved], [{ courseId: 'c1', courseWorkId: 'w1', state: 'TURNED_IN', updateTime: turnedIn }]),
    { now: new Date(2026, 11, 15, 20), seen });
  assert.equal(done.completed.length, 1);
  assert.equal(data.active_tasks.length, 0);
  assert.equal(data.history[0].status, 'completed');
  // already turned in when first seen: no task at all
  const fresh = makeData();
  C.reconcile(fresh, snapshot([moved], [{ courseId: 'c1', courseWorkId: 'w1', state: 'RETURNED' }]), { now: NOW, seen: new Set() });
  assert.equal(fresh.active_tasks.length, 0);
});

test('Classroom: a deleted assignment removes its task; tasks from other sources are untouched', () => {
  const data = makeData();
  data.active_tasks.push({ id: 'task-1', title: 'Mine', category: 'Self Study', deadline: NOW.toISOString(), base_pp: 10 });
  const seen = new Set();
  C.reconcile(data, snapshot([{ id: 'w1', courseId: 'c1', title: 'Lab', dueDate: { year: 2026, month: 12, day: 14 } }]), { now: NOW, seen });
  const out = C.reconcile(data, snapshot([]), { now: NOW, seen });
  assert.deepEqual(out.deleted.map(t => t.id), ['classroom-c1-w1']);
  assert.deepEqual(data.active_tasks.map(t => t.id), ['task-1']);
});
