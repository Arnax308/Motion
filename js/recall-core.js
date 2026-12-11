/* ==========================================================================
   MOTION × RECALL — today's DSA revision from Recall as one Motion task.
   Pure functions over the data object (no DOM, no network), so they run in Node.

   Recall (the spaced-repetition app, http://localhost:8000) reports the study day's
   reviews at /api/motion. The desktop app polls it and calls reconcile():
   - reviews due today and no task yet       -> add task `recall-<day>`
   - the task is open and the numbers moved  -> update its title and description
   - every card due today has been reviewed  -> complete it at the time of the last review
   Once a day's task is in history (completed here, on the phone, or missed), it's left alone,
   and a task you deleted by hand isn't added back (`createdDay` remembers it was made).
   ========================================================================== */

(function (root) {
  const Engine = root.Motion && root.Motion.Engine ? root.Motion.Engine
    : (typeof require === 'function' ? require('./engine.js') : null);

  const PREFIX = 'recall-';
  const BASE_PP = 60;

  function taskId(day) {
    return PREFIX + day;
  }

  // The category to file it under: one named like LeetCode or DSA, else "Leetcode"
  function categoryFor(data) {
    const cats = (data.categories || []).filter(c => c.active !== false);
    const hit = cats.find(c => /leet\s*code/i.test(c.name)) || cats.find(c => /\bdsa\b/i.test(c.name));
    return hit ? hit.name : 'Leetcode';
  }

  function isValid(status) {
    return !!status && typeof status.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(status.day)
      && typeof status.needed === 'boolean' && typeof status.finished === 'boolean';
  }

  // What reconcile would do, without changing anything: lets the caller skip a save when
  // nothing changed. Returns { action: 'none' | 'add' | 'update' | 'complete', reason }.
  function plan(data, status, createdDay) {
    if (!isValid(status)) return { action: 'none', reason: 'no-status' };
    const id = taskId(status.day);
    const active = data.active_tasks.find(t => t.id === id);
    const resolved = data.history.some(h => h.task_id === id);

    if (active) {
      if (status.finished) return { action: 'complete' };
      if (!status.needed) return { action: 'none', reason: 'nothing-due' };
      const changed = active.title !== status.title || (active.description || '') !== (status.description || '');
      return changed ? { action: 'update' } : { action: 'none', reason: 'up-to-date' };
    }
    if (resolved) return { action: 'none', reason: 'resolved' };
    if (createdDay === status.day) return { action: 'none', reason: 'removed-by-user' };
    if (!status.needed) return { action: 'none', reason: 'nothing-due' };
    // Finished before Motion ever saw it (Motion was closed): record it as done right away.
    return { action: status.finished ? 'add-complete' : 'add' };
  }

  // Applies the plan to data. Returns { action, task, result } (result from Engine.completeTask).
  function reconcile(data, status, now, createdDay) {
    const p = plan(data, status, createdDay);
    const id = isValid(status) ? taskId(status.day) : null;
    const out = { action: p.action, reason: p.reason || null, task: null, result: null };
    if (p.action === 'none') return out;

    if (p.action === 'add' || p.action === 'add-complete') {
      const task = {
        id,
        title: status.title,
        description: status.description || '',
        category: categoryFor(data),
        severity: 'med',
        base_pp: BASE_PP,
        deadline: new Date(status.deadline).toISOString(),
        rescheduled: false,
        recurring: 'none',
        source: 'recall'
      };
      data.active_tasks.push(task);
      out.task = task;
    }
    if (p.action === 'update') {
      const task = data.active_tasks.find(t => t.id === id);
      task.title = status.title;
      task.description = status.description || '';
      out.task = task;
    }
    if (p.action === 'complete' || p.action === 'add-complete') {
      const task = data.active_tasks.find(t => t.id === id);
      task.title = status.title;
      task.description = status.description || '';
      // Credit the time the last review happened, not when Motion noticed
      const at = status.finished_at ? new Date(status.finished_at) : new Date(now || Date.now());
      out.result = Engine.completeTask(data, id, at);
      out.task = out.result ? out.result.task : task;
    }
    return out;
  }

  const RecallCore = { PREFIX, BASE_PP, taskId, categoryFor, plan, reconcile };
  root.Motion = root.Motion || {};
  root.Motion.RecallCore = RecallCore;
  if (typeof module !== 'undefined' && module.exports) module.exports = RecallCore;
})(typeof window !== 'undefined' ? window : globalThis);
