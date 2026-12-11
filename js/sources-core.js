/* ==========================================================================
   MOTION × OTHER APPS — keep tasks in step with a list of outside items.
   Pure functions over the data object (no DOM, no network), so they run in Node.

   A source (Valtr's password rotations, Google Classroom assignments) hands over its current
   items; each becomes the task `<source>-<key>`. reconcile() then:
   - item new and not done                 -> add the task
   - item changed                          -> update the open task (title, description; the
                                              deadline only when the item's deadline is `fixed`)
   - item done (`done: true`)              -> complete the task at `doneAt`
   - item gone from the list               -> `gone(task)` says: 'complete' (e.g. the password
                                              was changed) or 'delete' (e.g. the assignment was
                                              removed); default 'delete'
   A task already in history is left alone, and a key in `seen` that has no task any more was
   deleted by hand, so it isn't added back. `maxOpen` caps how many of the source's tasks are
   open at once (the first items win), so a backlog doesn't flood the list.
   ========================================================================== */

(function (root) {
  const Engine = root.Motion && root.Motion.Engine ? root.Motion.Engine
    : (typeof require === 'function' ? require('./engine.js') : null);

  function taskId(source, key) {
    return `${source}-${key}`;
  }

  function sourceTasks(data, source) {
    return data.active_tasks.filter(t => t.source === source);
  }

  // A category for this source: the first one whose name matches, else the first active one
  function pickCategory(data, patterns, fallback) {
    const cats = (data.categories || []).filter(c => c.active !== false);
    for (const re of patterns) {
      const hit = cats.find(c => re.test(c.name));
      if (hit) return hit.name;
    }
    return fallback || (cats[0] && cats[0].name) || 'General';
  }

  /**
   * @param data    Motion data (changed in place)
   * @param source  'valtr' | 'classroom' | ...
   * @param items   [{ key, title, description?, deadline, fixed?, done?, doneAt?, category?, severity?, base_pp? }]
   * @param opts    { now, seen: Set of keys ever added, gone(task) -> 'complete'|'delete', maxOpen, category }
   * @returns { added: [task], updated: [task], completed: [result], deleted: [task], changed: bool }
   */
  function reconcile(data, source, items, opts) {
    opts = opts || {};
    const now = opts.now ? new Date(opts.now) : new Date();
    const seen = opts.seen || new Set();
    const out = { added: [], updated: [], completed: [], deleted: [], changed: false };
    const byKey = new Map(items.map(it => [String(it.key), it]));
    const prefix = source + '-';

    // Open tasks first: done, gone or changed
    for (const task of sourceTasks(data, source).slice()) {
      const key = task.id.slice(prefix.length);
      const item = byKey.get(key);
      if (!item) {
        const how = opts.gone ? opts.gone(task, key) : 'delete';
        if (how === 'complete') {
          const r = Engine.completeTask(data, task.id, now);
          if (r) out.completed.push(r);
        } else if (how === 'delete') {
          Engine.deleteTask(data, task.id);
          out.deleted.push(task);
        }
        continue;
      }
      if (item.done) {
        const r = Engine.completeTask(data, task.id, item.doneAt ? new Date(item.doneAt) : now);
        if (r) out.completed.push(r);
        continue;
      }
      let changed = false;
      if (task.title !== item.title) { task.title = item.title; changed = true; }
      if ((task.description || '') !== (item.description || '')) { task.description = item.description || ''; changed = true; }
      if (item.fixed && !task.rescheduled) {
        const d = new Date(item.deadline).toISOString();
        if (task.deadline !== d) { task.deadline = d; changed = true; }
      }
      if (changed) out.updated.push(task);
    }

    // New items
    const inHistory = new Set(data.history.filter(h => h.task_id && h.task_id.startsWith(prefix)).map(h => h.task_id));
    let open = sourceTasks(data, source).length;
    for (const item of items) {
      const key = String(item.key);
      const id = taskId(source, key);
      if (item.done || inHistory.has(id) || data.active_tasks.some(t => t.id === id)) continue;
      if (seen.has(key)) continue; // deleted by hand
      if (opts.maxOpen && open >= opts.maxOpen) break;
      const task = {
        id,
        title: item.title,
        description: item.description || '',
        category: item.category || opts.category || pickCategory(data, [], null),
        severity: item.severity || 'med',
        base_pp: item.base_pp || 50,
        deadline: new Date(item.deadline).toISOString(),
        rescheduled: false,
        recurring: 'none',
        source
      };
      data.active_tasks.push(task);
      seen.add(key);
      out.added.push(task);
      open++;
    }
    out.changed = !!(out.added.length || out.updated.length || out.completed.length || out.deleted.length);
    return out;
  }

  const SourcesCore = { taskId, reconcile, pickCategory, sourceTasks };
  root.Motion = root.Motion || {};
  root.Motion.SourcesCore = SourcesCore;
  if (typeof module !== 'undefined' && module.exports) module.exports = SourcesCore;
})(typeof window !== 'undefined' ? window : globalThis);
