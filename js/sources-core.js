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

   Your edits win: each task keeps what the source last sent (`source_title`,
   `source_description`), and a field is only updated while it still matches that, i.e. you
   haven't changed it. An item's `link` (e.g. the Classroom page) is kept as `task.link`.

   `respawnMissed`: when the item's task was missed (auto-missed 72 h overdue, or marked
   missed), a new attempt `<source>-<key>~2`, `~3`... is added with the item's new deadline,
   so the work doesn't drop out of sight. `missPp` sets the task's own miss penalty.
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

  const ATTEMPT = '~';
  const MAX_ATTEMPTS = 100;

  function clean(text) {
    return String(text || '').trim();
  }

  // The item key a task belongs to: stored on newer tasks, else read from the id
  function keyOf(task, source) {
    if (task.source_key) return String(task.source_key);
    const key = task.id.slice(source.length + 1);
    const at = key.indexOf(ATTEMPT);
    return at === -1 ? key : key.slice(0, at);
  }

  // Attempt n of an item: the first is `<source>-<key>`, later ones `<source>-<key>~n`
  function attemptId(source, key, n) {
    return n > 1 ? `${taskId(source, key)}${ATTEMPT}${n}` : taskId(source, key);
  }
  function attemptSeenKey(key, n) {
    return n > 1 ? `${key}${ATTEMPT}${n}` : key;
  }

  /**
   * Applies what the source sent to an open task without undoing your edits.
   * Returns true when the task changed.
   */
  function follow(task, item, opts) {
    let changed = false;
    const set = (field, value) => {
      if (task[field] !== value) { task[field] = value; changed = true; }
    };
    const title = clean(item.title);
    const desc = clean(item.description);
    // Older tasks have no record of what the source sent: take what they show as the baseline
    const lastTitle = task.source_title !== undefined ? task.source_title : task.title;
    const lastDesc = task.source_description !== undefined ? task.source_description : (task.description || '');
    if (clean(task.title) === clean(lastTitle)) set('title', title);
    if (clean(task.description) === clean(lastDesc)) set('description', desc);
    set('source_title', title);
    set('source_description', desc);
    if (item.link) set('link', item.link);
    else if (task.link) { delete task.link; changed = true; }
    if (item.fixed && !task.rescheduled) set('deadline', new Date(item.deadline).toISOString());
    if (opts && opts.missPp != null) set('miss_pp', opts.missPp);
    return changed;
  }

  function newTask(data, source, key, id, item, opts) {
    const task = {
      id,
      title: clean(item.title),
      description: clean(item.description),
      category: item.category || opts.category || pickCategory(data, [], null),
      severity: item.severity || 'med',
      base_pp: item.base_pp || 50,
      deadline: new Date(item.deadline).toISOString(),
      rescheduled: false,
      recurring: 'none',
      source,
      source_key: key,
      source_title: clean(item.title),
      source_description: clean(item.description)
    };
    if (item.link) task.link = item.link;
    if (opts.missPp != null) task.miss_pp = opts.missPp;
    return task;
  }

  /**
   * @param data    Motion data (changed in place)
   * @param source  'valtr' | 'classroom' | ...
   * @param items   [{ key, title, description?, link?, deadline, fixed?, done?, doneAt?, category?, severity?, base_pp? }]
   * @param opts    { now, seen: Set of keys ever added, gone(task) -> 'complete'|'delete', maxOpen, category,
   *                  respawnMissed, missPp }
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
      const key = keyOf(task, source);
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
      if (follow(task, item, opts)) out.updated.push(task);
    }

    // New items
    const resolved = new Map(data.history.filter(h => h.task_id && h.task_id.startsWith(prefix)).map(h => [h.task_id, h.status]));
    const active = new Set(data.active_tasks.map(t => t.id));
    let open = sourceTasks(data, source).length;
    for (const item of items) {
      const key = String(item.key);
      if (item.done) continue;
      // The latest attempt: move past missed ones when they come back
      let n = 1;
      if (opts.respawnMissed) {
        while (n < MAX_ATTEMPTS && resolved.get(attemptId(source, key, n)) === 'missed') n++;
      }
      const id = attemptId(source, key, n);
      if (resolved.has(id) || active.has(id)) continue;
      if (seen.has(attemptSeenKey(key, n))) continue; // deleted by hand
      if (opts.maxOpen && open >= opts.maxOpen) break;
      const task = newTask(data, source, key, id, item, opts);
      if (n > 1) task.attempt = n;
      data.active_tasks.push(task);
      active.add(id);
      seen.add(attemptSeenKey(key, n));
      out.added.push(task);
      open++;
    }
    out.changed = !!(out.added.length || out.updated.length || out.completed.length || out.deleted.length);
    return out;
  }

  const SourcesCore = { taskId, attemptId, keyOf, follow, reconcile, pickCategory, sourceTasks };
  root.Motion = root.Motion || {};
  root.Motion.SourcesCore = SourcesCore;
  if (typeof module !== 'undefined' && module.exports) module.exports = SourcesCore;
})(typeof window !== 'undefined' ? window : globalThis);
