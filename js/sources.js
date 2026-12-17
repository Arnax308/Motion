/* ==========================================================================
   MOTION × VALTR, GOOGLE CLASSROOM — desktop poller. Reads Valtr's rotation dates and your
   Classroom assignments (through main.js) and keeps their tasks in step (see *-core.js).
   Desktop only: the phone sees the tasks through sync.
   ========================================================================== */

(function () {
  const M = window.Motion;
  const { ValtrCore, ClassroomCore, Store } = M;
  const VALTR_MS = 5 * 60 * 1000;
  const CLASSROOM_MS = 20 * 60 * 1000;
  const FOCUS_MIN_MS = 5 * 60 * 1000; // on window focus, refresh Classroom if older than this

  const state = {
    valtr: { at: null, count: 0, found: false },
    classroom: { at: null, count: 0, error: null }
  };
  const listeners = [];
  let busy = { valtr: false, classroom: false };
  let started = false;

  // Keys ever added, per source, so a task you delete by hand isn't added back
  function seen(source) {
    try { return new Set(JSON.parse(localStorage.getItem(`motion-seen-${source}`) || '[]')); } catch (e) { return new Set(); }
  }
  function saveSeen(source, set) {
    try { localStorage.setItem(`motion-seen-${source}`, JSON.stringify([...set].slice(-500))); } catch (e) { /* not persisted */ }
  }

  function emit() { listeners.forEach(fn => { try { fn(); } catch (e) { /* ignore */ } }); }

  function apply(source, reconcile) {
    const s = seen(source);
    // Dry run on a copy: only touch the store (and sync) when something changes
    const probe = reconcile(JSON.parse(JSON.stringify(Store.get())), new Set(s));
    if (!probe.changed) return probe;
    const out = Store.mutate(d => reconcile(d, s), { background: true }); // keeps your undo history
    saveSeen(source, s);
    return out;
  }

  function announce(out, what) {
    if (out.added.length) {
      M.UI.toast({
        title: out.added.length === 1 ? out.added[0].title : `${out.added.length} new tasks from ${what}`,
        body: out.added.length === 1 ? `New task from ${what}` : out.added.map(t => t.title).join(' · '),
        icon: what === 'Cipher' ? 'key' : 'school', duration: 6000
      });
    }
    for (const r of out.completed) {
      M.UI.toast({ title: r.task.title, body: `Done (${what}) · +${r.earned} PP`, icon: 'check', tone: 'success', duration: 6000 });
      if (r.levelAfter > r.levelBefore && M.App) M.App.celebrateLevel(r.levelAfter);
    }
  }

  async function checkValtr() {
    if (busy.valtr || !window.api || !window.api.valtrRotation) return;
    busy.valtr = true;
    try {
      const file = await window.api.valtrRotation(); // null until Cipher has written one
      state.valtr = { at: new Date(), found: !!file, count: file ? ValtrCore.items(file).length : 0 };
      if (file) announce(apply('valtr', (d, s) => ValtrCore.reconcile(d, file, { seen: s })), 'Cipher');
    } catch (e) {
      console.warn('Valtr check failed:', e);
    } finally {
      busy.valtr = false;
      emit();
    }
  }

  async function checkClassroom(force) {
    if (busy.classroom || !window.api || !window.api.classroom) return;
    if (!force && state.classroom.at && Date.now() - state.classroom.at < FOCUS_MIN_MS) return;
    busy.classroom = true;
    try {
      const snap = await window.api.classroom.snapshot(); // null when not signed in
      if (!snap) { state.classroom = { at: null, count: 0, error: null }; return; }
      if (snap.error) { state.classroom = Object.assign({}, state.classroom, { error: snap.error }); return; }
      state.classroom = { at: new Date(), count: ClassroomCore.items(snap).length, courses: snap.courses.length, error: null };
      announce(apply('classroom', (d, s) => ClassroomCore.reconcile(d, snap, { seen: s })), 'Classroom');
    } catch (e) {
      state.classroom = Object.assign({}, state.classroom, { error: e.message });
    } finally {
      busy.classroom = false;
      emit();
    }
  }

  function start() {
    if (started || !window.api || !window.api.valtrRotation) return;
    started = true;
    checkValtr();
    checkClassroom(true);
    setInterval(checkValtr, VALTR_MS);
    setInterval(() => checkClassroom(true), CLASSROOM_MS);
    window.addEventListener('focus', () => { checkValtr(); checkClassroom(false); });
  }

  M.Sources = {
    start, checkValtr, checkClassroom,
    status: () => state,
    onChange: fn => listeners.push(fn),
    available: () => !!(window.api && window.api.valtrRotation)
  };
})();
