const test = require('node:test');
const assert = require('node:assert/strict');
const V = require('../js/valtr-core.js');
const C = require('../js/classroom-core.js');
const R = require('../js/recall-core.js');
const E = require('../js/engine.js');
const SyncCore = require('../js/sync-core.js');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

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

test('Valtr: a password due within 15 days becomes a task in Lifestyle; later ones wait', () => {
  const data = makeData();
  const file = rotation([
    { id: 1, site: 'github.com', changed: '2026-09-17', due: '2026-12-16' },
    { id: 2, site: 'bank.example', changed: '2026-12-01', due: '2027-03-01' },
    { id: 4, site: 'in16.example', changed: '2026-09-27', due: '2026-12-27' } // 16 days out
  ]);
  assert.equal(V.LEAD_DAYS, 15);
  const out = V.reconcile(data, file, { now: NOW, seen: new Set() });
  assert.equal(out.added.length, 1);
  const t = data.active_tasks[0];
  assert.equal(t.id, 'valtr-1-2026-09-17');
  assert.equal(t.title, 'Change your github.com password');
  assert.equal(t.category, 'Lifestyle');
  assert.equal(t.description, 'Cipher: due for rotation in 5 days.');
  assert.equal(new Date(t.deadline).getTime(), new Date(2026, 11, 16, 21).getTime());
  assert.equal(V.reconcile(data, file, { now: NOW, seen: new Set(['1-2026-09-17']) }).changed, false);
});

test('Valtr: a password 15 days from rotation gets a task the day it enters the window', () => {
  const data = makeData();
  const file = rotation([{ id: 5, site: 'in15.example', changed: '2026-09-26', due: '2026-12-26' }]);
  const out = V.reconcile(data, file, { now: NOW, seen: new Set() });
  assert.equal(out.added.length, 1);
  assert.equal(out.added[0].description, 'Cipher: due for rotation in 15 days.');
  assert.equal(new Date(out.added[0].deadline).getTime(), new Date(2026, 11, 26, 21).getTime());
});

test('Valtr: a login marked "don\'t care" drops out of rotation.json, and its open task goes away', () => {
  const data = makeData();
  const seen = new Set();
  V.reconcile(data, rotation([{ id: 1, site: 'old-forum.example', changed: '2026-09-17', due: '2026-12-16' }]), { now: NOW, seen });
  assert.equal(data.active_tasks.length, 1);
  const out = V.reconcile(data, rotation([]), { now: NOW, seen });
  assert.deepEqual(out.deleted.map(t => t.id), ['valtr-1-2026-09-17']);
  assert.equal(out.completed.length, 0);
  assert.equal(data.active_tasks.length, 0);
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

test('Classroom: the assignment page is stored as the task link, not in the note', () => {
  const data = makeData();
  C.reconcile(data, snapshot([
    { id: 'w1', courseId: 'c1', title: 'Lab', dueDate: { year: 2026, month: 12, day: 14 }, alternateLink: 'https://classroom.google.com/c/abc/a/def/details' },
    { id: 'w2', courseId: 'c1', title: 'Quiz', dueDate: { year: 2026, month: 12, day: 15 }, alternateLink: 'https://evil.example/c/abc' }
  ]), { now: NOW, seen: new Set() });
  const [lab, quiz] = data.active_tasks;
  assert.equal(lab.link, 'https://classroom.google.com/c/abc/a/def/details');
  assert.doesNotMatch(lab.description, /https?:/);
  assert.equal(quiz.link, undefined);
});

// ------------------------------------------------------------------ 1. Missed password tasks come back

test('Valtr: a missed password task comes back as a new attempt, due the next night, with a gentler penalty', () => {
  const data = makeData();
  const seen = new Set();
  const file = rotation([{ id: 1, site: 'github.com', changed: '2026-09-01', due: '2026-12-01' }]);
  V.reconcile(data, file, { now: NOW, seen });
  const first = data.active_tasks[0];
  assert.equal(first.id, 'valtr-1-2026-09-01');
  assert.equal(first.miss_pp, V.MISS_PP);
  assert.ok(E.missPenalty(first) < E.missPenalty({ severity: first.severity }));

  // 72 h after its deadline it's auto-missed and costs only MISS_PP
  const later = new Date(E.autoMissAt(first).getTime() + 60000);
  const missed = E.autoMissOverdue(data, later);
  assert.equal(missed.length, 1);
  assert.equal(missed[0].loss, V.MISS_PP);
  assert.equal(data.history[0].pp_earned, -V.MISS_PP);
  assert.equal(data.active_tasks.length, 0);

  // The next check brings it back: a new id, a new deadline (tomorrow night), same key
  const out = V.reconcile(data, file, { now: later, seen });
  assert.equal(out.added.length, 1);
  const again = data.active_tasks[0];
  assert.equal(again.id, 'valtr-1-2026-09-01~2');
  assert.equal(again.source_key, '1-2026-09-01');
  assert.equal(again.attempt, 2);
  assert.ok(new Date(again.deadline) > later);
  assert.equal(V.reconcile(data, file, { now: later, seen }).changed, false);

  // Missed again: attempt 3. Changing the password then completes the open attempt.
  const later2 = new Date(E.autoMissAt(again).getTime() + 60000);
  E.autoMissOverdue(data, later2);
  V.reconcile(data, file, { now: later2, seen });
  assert.deepEqual(data.active_tasks.map(t => t.id), ['valtr-1-2026-09-01~3']);
  const rotated = rotation([{ id: 1, site: 'github.com', changed: '2026-12-20', due: '2027-03-20' }]);
  const done = V.reconcile(data, rotated, { now: later2, seen });
  assert.equal(done.completed.length, 1);
  assert.equal(data.active_tasks.length, 0);
});

test('Valtr: a deleted or completed attempt is not brought back; Classroom and Recall misses stay missed', () => {
  const data = makeData();
  const seen = new Set();
  const file = rotation([{ id: 1, site: 'github.com', changed: '2026-09-01', due: '2026-12-01' }]);
  V.reconcile(data, file, { now: NOW, seen });
  E.missTask(data, 'valtr-1-2026-09-01', NOW);
  V.reconcile(data, file, { now: NOW, seen });
  E.deleteTask(data, 'valtr-1-2026-09-01~2'); // deleted by hand
  assert.equal(V.reconcile(data, file, { now: NOW, seen }).changed, false);

  const cdata = makeData();
  const cseen = new Set();
  const s = snapshot([{ id: 'w1', courseId: 'c1', title: 'Lab', dueDate: { year: 2026, month: 12, day: 12 } }]);
  C.reconcile(cdata, s, { now: NOW, seen: cseen });
  const task = cdata.active_tasks[0];
  assert.equal(task.miss_pp, undefined);
  E.missTask(cdata, task.id, NOW);
  assert.equal(cdata.history[0].pp_earned, -E.missPenalty({ severity: 'high' }));
  assert.equal(C.reconcile(cdata, s, { now: NOW, seen: cseen }).changed, false);

  const rdata = makeData();
  const st = { day: '2026-12-11', needed: true, finished: false, total: 3, deadline: new Date(2026, 11, 11, 23).toISOString(), title: 'Revise 3', description: 'Recall: 3 cards.' };
  R.reconcile(rdata, st, NOW, null);
  E.missTask(rdata, 'recall-2026-12-11', NOW);
  assert.equal(R.reconcile(rdata, st, NOW, '2026-12-11').action, 'none');
});

// ------------------------------------------------------------------ 2. Your edits win

test('Sources: a title or note you edited is kept; the fields you left alone still follow the source', () => {
  const data = makeData();
  const seen = new Set();
  const w = { id: 'w1', courseId: 'c1', title: 'Lab 4', dueDate: { year: 2026, month: 12, day: 14 }, dueTime: { hours: 18 } };
  C.reconcile(data, snapshot([w]), { now: NOW, seen });
  const t = data.active_tasks[0];
  assert.equal(t.source_title, 'Operating Systems: Lab 4');
  t.title = 'OS lab 4 (do part B first)'; // your edit

  const renamed = Object.assign({}, w, { title: 'Lab 4 (revised)', dueDate: { year: 2026, month: 12, day: 15 } });
  const out = C.reconcile(data, snapshot([renamed]), { now: NOW, seen });
  assert.equal(out.updated.length, 1);
  assert.equal(t.title, 'OS lab 4 (do part B first)');
  assert.equal(t.source_title, 'Operating Systems: Lab 4 (revised)');
  assert.match(t.description, /Tue 15 Dec|15 Dec|Dec 15/); // note untouched by you: follows
  assert.equal(t.deadline, '2026-12-15T18:00:00.000Z'); // deadline still follows

  // Your note edit sticks too, and once rescheduled the deadline stops following
  t.description = 'Bring the lab kit';
  E.rescheduleTask(data, t.id, new Date(2026, 11, 13, 9));
  const moved = Object.assign({}, renamed, { dueDate: { year: 2026, month: 12, day: 18 } });
  C.reconcile(data, snapshot([moved]), { now: NOW, seen });
  assert.equal(t.description, 'Bring the lab kit');
  assert.equal(t.deadline, new Date(2026, 11, 13, 9).toISOString());
  assert.equal(C.reconcile(data, snapshot([moved]), { now: NOW, seen }).changed, false);
});

test('Sources: a task from before source fields existed follows once, then keeps your later edits', () => {
  const data = makeData();
  data.active_tasks.push({ id: 'valtr-1-2026-09-01', title: 'Change your github.com password', description: 'Cipher: due for rotation in 5 days.',
    category: 'Lifestyle', severity: 'med', base_pp: 40, deadline: NOW.toISOString(), source: 'valtr' });
  const file = rotation([{ id: 1, site: 'github.com', changed: '2026-09-01', due: '2026-12-15' }]);
  V.reconcile(data, file, { now: NOW, seen: new Set(['1-2026-09-01']) });
  const t = data.active_tasks[0];
  assert.equal(t.description, 'Cipher: due for rotation in 4 days.');
  assert.equal(t.source_description, 'Cipher: due for rotation in 4 days.');
  assert.equal(t.miss_pp, V.MISS_PP);
  t.description = 'Use the passkey this time';
  V.reconcile(data, file, { now: new Date(2026, 11, 12, 10), seen: new Set(['1-2026-09-01']) });
  assert.equal(t.description, 'Use the passkey this time');
  assert.equal(t.source_description, 'Cipher: due for rotation in 3 days.');
});

test('Recall: your title edit survives new numbers and completion; the review page is the link', () => {
  const data = makeData();
  const st = n => ({ day: '2026-12-11', needed: true, finished: false, total: n, deadline: new Date(2026, 11, 11, 23).toISOString(),
    title: `Revise ${n} DSA problems`, description: `Recall: ${n} cards due today.`, review_url: 'http://localhost:8000/review' });
  R.reconcile(data, st(5), NOW, null);
  const t = data.active_tasks[0];
  assert.equal(t.link, 'http://localhost:8000/review');
  t.title = 'DSA revision before lunch';
  assert.equal(R.plan(data, st(5)).action, 'none');
  assert.equal(R.plan(data, st(4)).action, 'update');
  R.reconcile(data, st(4), NOW, '2026-12-11');
  assert.equal(t.title, 'DSA revision before lunch');
  assert.equal(t.description, 'Recall: 4 cards due today.');
  const out = R.reconcile(data, Object.assign(st(4), { finished: true, finished_at: new Date(2026, 11, 11, 12).toISOString() }), NOW, '2026-12-11');
  assert.equal(out.action, 'complete');
  assert.equal(data.history[0].title, 'DSA revision before lunch');
  // only a page on this machine is kept as a link
  assert.equal(R.linkOf({ review_url: 'https://evil.example/review' }), null);
});

// ------------------------------------------------------------------ 4. Background checks keep undo

// Loads the real store.js with a stand-in window, as the app does
function loadStore(initial) {
  const saved = [];
  const win = { Motion: { Engine: E, SyncCore, Platform: { loadData: async () => ({ data: initial, status: 'ok' }), saveData: async d => { saved.push(d); return { success: true }; } }, UI: { toast() {} } } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'store.js'), 'utf8'), { window: win, console });
  return win.Motion.Store;
}

function storeData() {
  return makeData({ categories: [{ id: 'self', name: 'Self Study', weight: 1 }, { id: 'life', name: 'Lifestyle', weight: 1 }] });
}

test('Store: a background poll keeps undo for your last action, and isn\'t undoable itself', async () => {
  const Store = loadStore(storeData());
  await Store.load();
  Store.mutate(d => E.addTask(d, { title: 'Mine', category: 'Self Study', deadline: new Date(2026, 11, 13, 18) }), { undoable: true });
  assert.equal(Store.canUndo(), true);

  // Valtr's poll adds a task in the background
  const file = rotation([{ id: 1, site: 'github.com', changed: '2026-09-01', due: '2026-12-15' }]);
  Store.mutate(d => V.reconcile(d, file, { now: NOW, seen: new Set() }), { background: true });
  assert.equal(Store.canUndo(), true);
  assert.equal(Store.get().active_tasks.length, 2);

  // Undo removes only your task; the poll's task stays
  assert.equal(Store.undo(), true);
  assert.deepEqual(Store.get().active_tasks.map(t => t.title), ['Change your github.com password']);
  assert.equal(Store.canUndo(), false); // the poll itself can't be undone
});

test('Store: undo after a background completion restores your record and keeps the earned PP', async () => {
  const Store = loadStore(storeData());
  await Store.load();
  const file = rotation([{ id: 1, site: 'github.com', changed: '2026-09-01', due: '2026-12-15' }]);
  Store.mutate(d => V.reconcile(d, file, { now: NOW, seen: new Set() }), { background: true });
  Store.mutate(d => E.addTask(d, { title: 'Mine', category: 'Self Study', deadline: new Date(2026, 11, 13, 18) }), { undoable: true });
  const mine = Store.get().active_tasks.find(t => t.title === 'Mine');
  Store.mutate(d => { const t = d.active_tasks.find(x => x.id === mine.id); t.title = 'Mine, renamed'; return t; }, { undoable: true });

  // The password gets changed: the poll completes its task in the background
  const rotated = rotation([{ id: 1, site: 'github.com', changed: '2026-12-11', due: '2027-03-11' }]);
  Store.mutate(d => V.reconcile(d, rotated, { now: NOW, seen: new Set(['1-2026-09-01']) }), { background: true });
  const pp = Store.get().total_pp;
  assert.ok(pp > 0);

  assert.equal(Store.undo(), true); // the rename
  assert.equal(Store.get().active_tasks.find(t => t.id === mine.id).title, 'Mine');
  assert.equal(Store.undo(), true); // the add
  assert.equal(Store.get().active_tasks.length, 0);
  assert.equal(Store.get().total_pp, pp); // the poll's completion survived both undos
  assert.equal(Store.get().history.length, 1);
});

test('Store: a background change to the record you just changed drops that undo step; plain changes still clear undo', async () => {
  const Store = loadStore(storeData());
  await Store.load();
  const file = rotation([{ id: 1, site: 'github.com', changed: '2026-09-01', due: '2026-12-15' }]);
  Store.mutate(d => V.reconcile(d, file, { now: NOW, seen: new Set() }), { background: true });
  Store.mutate(d => E.addTask(d, { title: 'Mine', category: 'Self Study', deadline: new Date(2026, 11, 13, 18) }), { undoable: true });
  Store.mutate(d => E.rescheduleTask(d, 'valtr-1-2026-09-01', new Date(2026, 11, 14, 9)), { undoable: true });
  // The poll completes the task you just rescheduled: undoing the reschedule would revive it
  const rotated = rotation([{ id: 1, site: 'github.com', changed: '2026-12-11', due: '2027-03-11' }]);
  Store.mutate(d => V.reconcile(d, rotated, { now: NOW, seen: new Set(['1-2026-09-01']) }), { background: true });
  assert.equal(Store.canUndo(), false);
  assert.equal(Store.get().history.length, 1);

  Store.mutate(d => E.addTask(d, { title: 'Again', category: 'Self Study', deadline: new Date(2026, 11, 13, 18) }), { undoable: true });
  Store.mutate(d => { d.categories[0].active = false; return true; }); // not undoable, not background
  assert.equal(Store.canUndo(), false);
});
