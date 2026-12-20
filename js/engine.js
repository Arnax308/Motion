/* ==========================================================================
   MOTION ENGINE — points, levels, streaks, task lifecycle.
   Pure functions over the data object; no DOM access, so it runs in Node too.
   ========================================================================== */

(function (root) {
  const DAY_MS = 24 * 3600 * 1000;
  const AUTO_MISS_HOURS = 72;
  const EARLY_HOURS = 24; // done this long before the deadline earns the early bonus
  const EARLY_BONUS = 1.5;

  const UNDO_DAYS = 3; // how long a completion, miss or deferral can be undone from History

  // Level 1 -> 2 takes FIRST_LEVEL PP, and every level after takes LEVEL_STEP more than the last
  const FIRST_LEVEL = 500;
  const LEVEL_STEP = 250;

  // A task's priority caps the base PP you can give it
  const SEVERITY = {
    low: { cap: 50, label: 'Low', short: 'LOW' },
    med: { cap: 100, label: 'Medium', short: 'MED' },
    high: { cap: 200, label: 'High', short: 'HIGH' },
    life_changing: { cap: 500, label: 'Life changing', short: 'LIFE' }
  };
  const SEVERITY_ORDER = ['low', 'med', 'high', 'life_changing'];

  const TITLE_BANDS = [
    { from: 0, title: 'Casual Rookie' },
    { from: 2, title: 'Steady Starter' },
    { from: 4, title: 'Disciplined Doer' },
    { from: 6, title: 'Momentum Builder' },
    { from: 8, title: 'Habit Forger' },
    { from: 10, title: 'Versatile Grinder' },
    { from: 13, title: 'Focused Operator' },
    { from: 16, title: 'Relentless' },
    { from: 20, title: 'Deadline Slayer' },
    { from: 25, title: 'Unstoppable' },
    { from: 30, title: 'Life Prodigy' },
    { from: 40, title: 'Living Legend' },
    { from: 50, title: 'Motion Master' }
  ];

  // DATES (always local time, never UTC)
  function dateKey(d) {
    d = new Date(d);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function keyToDate(key) {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function daysBetweenKeys(a, b) {
    return Math.round((keyToDate(b) - keyToDate(a)) / DAY_MS);
  }

  function startOfDay(d) {
    const x = new Date(d);
    x.setHours(0, 0, 0, 0);
    return x;
  }

  function addDays(d, n) {
    const x = new Date(d);
    x.setDate(x.getDate() + n);
    return x;
  }

  // REPEATS
  // recurring: how a task repeats. repeat_every: the gap in weeks or months. repeat_dates: the
  // custom dates (YYYY-MM-DD), each one copy of the task. repeat_day: the day of the month a
  // monthly or yearly task is due, so 31 Jan → 28 Feb → 31 Mar instead of drifting to the 28th.
  const REPEATS = ['none', 'daily', 'weekly', 'monthly', 'yearly', 'custom'];
  const REPEAT_MAX = { weekly: 4, monthly: 12 };

  function isRepeating(task) {
    return !!task && !!task.recurring && task.recurring !== 'none';
  }

  // Tidies a task's repeat fields in place: unknown kinds become 'none', gaps are clamped, and
  // custom dates are sorted, de-duplicated and kept only if they're real dates
  function normalizeRepeat(task) {
    if (!REPEATS.includes(task.recurring)) task.recurring = 'none';
    const max = REPEAT_MAX[task.recurring];
    if (max) {
      const n = parseInt(task.repeat_every, 10);
      task.repeat_every = Number.isFinite(n) ? Math.min(max, Math.max(1, n)) : 1;
    } else delete task.repeat_every;
    if (task.recurring === 'custom') {
      const dates = Array.isArray(task.repeat_dates) ? task.repeat_dates : [];
      task.repeat_dates = [...new Set(dates.filter(k => typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k) && dateKey(keyToDate(k)) === k))].sort();
      if (!task.repeat_dates.length) task.recurring = 'none';
    }
    if (task.recurring !== 'custom') delete task.repeat_dates;
    if (task.recurring === 'monthly' || task.recurring === 'yearly') {
      const day = parseInt(task.repeat_day, 10);
      if (!(day >= 1 && day <= 31)) task.repeat_day = isNaN(new Date(task.deadline)) ? 1 : new Date(task.deadline).getDate();
    } else delete task.repeat_day;
    return task;
  }

  // `months` after d, on `day` of the month or the month's last day if it's shorter
  function addMonthsOn(d, months, day) {
    const x = new Date(d);
    const target = new Date(x.getFullYear(), x.getMonth() + months, 1, x.getHours(), x.getMinutes(), x.getSeconds(), x.getMilliseconds());
    const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
    target.setDate(Math.min(day, last));
    return target;
  }

  // The deadline of the copy after one due at `d`, or null when the series has ended
  function nextRepeatDate(task, d) {
    d = new Date(d);
    const every = task.repeat_every || 1;
    switch (task.recurring) {
      case 'daily': return addDays(d, 1);
      case 'weekly': return addDays(d, 7 * every);
      case 'monthly': return addMonthsOn(d, every, task.repeat_day || d.getDate());
      case 'yearly': return addMonthsOn(d, 12, task.repeat_day || d.getDate());
      case 'custom': {
        const key = (task.repeat_dates || []).find(k => k > dateKey(d));
        if (!key) return null;
        const x = keyToDate(key);
        x.setHours(d.getHours(), d.getMinutes(), d.getSeconds(), d.getMilliseconds());
        return x;
      }
      default: return null;
    }
  }

  // The custom dates still to come after this copy
  function remainingRepeatDates(task) {
    if (task.recurring !== 'custom') return [];
    const key = dateKey(task.deadline);
    return (task.repeat_dates || []).filter(k => k > key);
  }

  function plural(n, one, many) {
    return `${n} ${n === 1 ? one : many}`;
  }

  // How it repeats, in words ("Every 2 weeks") and as a short tag ("2 WEEKS")
  function repeatText(task) {
    const n = task.repeat_every || 1;
    switch (task.recurring) {
      case 'daily': return 'Every day';
      case 'weekly': return n === 1 ? 'Every week' : `Every ${n} weeks`;
      case 'monthly': return n === 1 ? 'Every month' : `Every ${n} months`;
      case 'yearly': return 'Every year';
      case 'custom': {
        const left = remainingRepeatDates(task).length;
        return left ? `On your dates · ${plural(left, 'more date', 'more dates')}` : 'On your dates · last one';
      }
      default: return 'Does not repeat';
    }
  }

  function repeatTag(task) {
    const n = task.repeat_every || 1;
    switch (task.recurring) {
      case 'daily': return 'DAILY';
      case 'weekly': return n === 1 ? 'WEEKLY' : `${n} WEEKS`;
      case 'monthly': return n === 1 ? 'MONTHLY' : `${n} MONTHS`;
      case 'yearly': return 'YEARLY';
      case 'custom': return 'DATES';
      default: return '';
    }
  }

  // The repeat fields of a task, to copy onto its next copy or a rebuilt one
  function repeatFields(task) {
    const out = { recurring: task.recurring || 'none' };
    ['repeat_every', 'repeat_dates', 'repeat_day'].forEach(k => {
      if (task[k] !== undefined) out[k] = Array.isArray(task[k]) ? task[k].slice() : task[k];
    });
    return out;
  }

  // Monday-based start of week
  function startOfWeek(d) {
    const x = startOfDay(d);
    x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
    return x;
  }

  // CATEGORIES
  function findCategory(data, name) {
    const n = (name || '').toLowerCase();
    return data.categories.find(c => c.name.toLowerCase() === n) || null;
  }

  function categoryWeight(data, name) {
    const cat = findCategory(data, name);
    return cat ? parseFloat(cat.weight || 1.0) : 1.0;
  }

  function severityOf(key) {
    return SEVERITY[key] || SEVERITY.med;
  }

  // POINTS
  // The base PP a task earns: what you gave it, capped by its priority; no value means the cap
  function basePp(task) {
    const cap = severityOf(task && task.severity).cap;
    const own = parseInt(task && task.base_pp, 10);
    return Number.isFinite(own) && own > 0 ? Math.min(own, cap) : cap;
  }

  // What a PP field may hold for a priority: a whole number from 1 to the cap
  function clampBase(value, severity) {
    const cap = severityOf(severity).cap;
    const n = Math.round(Number(value));
    return Number.isFinite(n) ? Math.min(cap, Math.max(1, n)) : cap;
  }

  // Base PP after switching priority: a value left at the old cap follows to the new cap,
  // anything else is kept but never above the new cap
  function baseAfterPriorityChange(base, from, to) {
    return Number(base) === severityOf(from).cap ? severityOf(to).cap : clampBase(base, to);
  }

  // Quick picks for the PP field
  function basePresets(severity) {
    const cap = severityOf(severity).cap;
    return [cap / 5, cap / 2, cap];
  }

  // Returns the total and each step for display
  function ppBreakdown(data, task, at) {
    at = at ? new Date(at) : new Date();
    const deadline = new Date(task.deadline);
    const base = basePp(task);
    const sev = severityOf(task.severity);
    const steps = [{ label: `Base (${sev.label} priority, max ${sev.cap})`, value: String(base) }];

    let timing, earned;
    if (at <= new Date(deadline.getTime() - EARLY_HOURS * 3600 * 1000)) {
      timing = 'early';
      earned = base * EARLY_BONUS;
      steps.push({ label: `Done ${EARLY_HOURS}h+ early`, value: `×${EARLY_BONUS}` });
    } else if (at <= deadline) {
      timing = 'ontime';
      earned = base;
      steps.push({ label: 'Done on time', value: '×1' });
    } else {
      timing = 'late';
      earned = Math.max(1, Math.floor(base / 2));
      steps.push({ label: 'Done late', value: '×½' });
    }

    if (task.rescheduled) {
      earned = Math.max(1, Math.floor(earned / 2));
      steps.push({ label: 'Rescheduled', value: '×½' });
    }

    const weight = categoryWeight(data, task.category);
    steps.push({ label: `${task.category || 'Uncategorized'} weight`, value: `×${weight}` });

    const total = Math.round(earned * weight);
    return { total, timing, rescheduled: !!task.rescheduled, steps };
  }

  // The best case: completed a day or more before the deadline
  function maxPp(data, task) {
    const early = new Date(new Date(task.deadline).getTime() - (EARLY_HOURS + 1) * 3600 * 1000);
    return ppBreakdown(data, task, early).total;
  }

  // Missing a task costs what it could have earned at best. Rescheduling halves what a task
  // earns but not what missing it costs. A task can carry its own, gentler penalty (`miss_pp`,
  // e.g. Valtr's password tasks, which come back every night after a miss).
  function missPenalty(task, data) {
    const own = Number(task && task.miss_pp);
    if (task && task.miss_pp != null && Number.isFinite(own) && own >= 0) return Math.round(own);
    const weight = data ? categoryWeight(data, task.category) : 1;
    return Math.round(basePp(task) * EARLY_BONUS * weight);
  }

  // LEVELS
  // PP needed to reach a level: 0 for level 1, then FIRST_LEVEL, +LEVEL_STEP more each level
  function levelStart(level) {
    const n = Math.max(0, level - 1);
    return FIRST_LEVEL * n + LEVEL_STEP * n * (n - 1) / 2;
  }

  function levelFor(pp) {
    if (!pp || pp <= 0) return 0;
    let level = 1;
    while (levelStart(level + 1) <= pp) level++;
    return level;
  }

  function titleFor(level) {
    let title = TITLE_BANDS[0].title;
    TITLE_BANDS.forEach(b => { if (level >= b.from) title = b.title; });
    return title;
  }

  function levelProgress(pp) {
    pp = Math.max(0, pp || 0);
    const level = levelFor(pp);
    const start = levelStart(level);
    const next = levelStart(Math.max(1, level) + 1);
    const nextBand = TITLE_BANDS.find(b => b.from > level) || null;
    return {
      level,
      title: titleFor(level),
      pp,
      start,
      next,
      nextLevel: Math.max(1, level) + 1, // the bar runs from 0 to level 2 before you have any PP
      toNext: next - pp,
      ratio: Math.min(1, (pp - start) / (next - start)),
      nextTitle: nextBand ? nextBand.title : null,
      nextTitleLevel: nextBand ? nextBand.from : null
    };
  }

  // STREAKS
  function effectiveStreak(data, now) {
    if (!data.last_completion_date) return 0;
    const diff = daysBetweenKeys(data.last_completion_date, dateKey(now || new Date()));
    return diff <= 1 ? data.streak : 0;
  }

  function completionDays(history) {
    return [...new Set(history.filter(h => h.status === 'completed').map(h => dateKey(h.completion_time)))].sort();
  }

  function longestStreakInHistory(history) {
    let best = 0, run = 0, prev = null;
    completionDays(history).forEach(k => {
      run = prev && daysBetweenKeys(prev, k) === 1 ? run + 1 : 1;
      best = Math.max(best, run);
      prev = k;
    });
    return best;
  }

  // History in the order it happened; ids break ties so every device replays identically
  function historyInOrder(history) {
    return history.slice().sort((a, b) =>
      (new Date(a.completion_time) - new Date(b.completion_time)) || String(a.id).localeCompare(String(b.id)));
  }

  function replayPp(history, start) {
    let total = start || 0;
    historyInOrder(history).forEach(h => { total = Math.max(0, total + (h.pp_earned || 0)); });
    return total;
  }

  // PP, streak and best streak are derived from history (plus a baseline from before history
  // was kept), so two devices that hold the same history always show the same numbers.
  function recomputeDerived(data) {
    data.total_pp = replayPp(data.history, data.baseline_pp || 0);
    const days = completionDays(data.history);
    let streak = 0;
    for (let i = days.length - 1; i >= 0; i--) {
      if (i < days.length - 1 && daysBetweenKeys(days[i], days[i + 1]) !== 1) break;
      streak++;
    }
    data.streak = streak;
    data.last_completion_date = days.length ? days[days.length - 1] : null;
    data.best_streak = Math.max(data.baseline_best_streak || 0, longestStreakInHistory(data.history));
    return data;
  }

  // Picks the starting PP that reproduces a stored total, for files from before PP was derived
  function baselineFor(history, storedTotal) {
    let baseline = storedTotal - history.reduce((s, h) => s + (h.pp_earned || 0), 0);
    for (let i = 0; i < 3; i++) {
      const diff = storedTotal - replayPp(history, baseline);
      if (diff === 0) break;
      baseline += diff;
    }
    return baseline;
  }

  // TASK LIFECYCLE (all mutate data in place)
  // The counter keeps ids unique when many are created in the same millisecond
  let idSeq = 0;
  function newId(prefix) {
    idSeq = (idSeq + 1) % 100000;
    return `${prefix}-${Date.now()}-${idSeq}${String(Math.floor(Math.random() * 1000)).padStart(3, '0')}`; // fixed-width tail: 1+234 vs 12+34 can't collide
  }

  // Ids are deterministic, so a record may already exist (e.g. merged from the other device)
  function putHistory(data, entry) {
    const i = data.history.findIndex(h => h.id === entry.id);
    if (i === -1) data.history.push(entry);
    else data.history[i] = entry;
  }

  function takeTask(data, taskId) {
    const idx = data.active_tasks.findIndex(t => t.id === taskId);
    return idx === -1 ? null : data.active_tasks.splice(idx, 1)[0];
  }

  // Schedules the next copy of a repeating task. If occurrences already went by unattended
  // (the app was closed, or the task was resolved late), the next copy jumps to the first
  // upcoming date and the skipped ones cost floor(ignored / 2) misses in total. A missed
  // task's own miss counts toward that total, so 7 ignored days cost 3 misses, not 7.
  function respawnRecurring(data, task, now, wasMissed, status) {
    const none = { next: null, catchUp: 0, catchUpLoss: 0 };
    if (!isRepeating(task)) return none;
    now = now ? new Date(now) : new Date();

    // Calendar steps (not 24h blocks) so the clock time survives DST changes. A custom series
    // ends after its last date.
    let deadline = nextRepeatDate(task, task.deadline);
    const skipped = [];
    while (deadline && deadline < now) {
      skipped.push(deadline);
      deadline = nextRepeatDate(task, deadline);
    }

    const extra = wasMissed
      ? Math.max(1, Math.floor((skipped.length + 1) / 2)) - 1
      : Math.floor(skipped.length / 2);
    // origin ties these records to how the task was resolved, so sync can drop them if another
    // device resolved the same task differently
    const origin = `${task.id}:${wasMissed ? 'missed' : status || 'completed'}`;
    let catchUpLoss = 0;
    skipped.slice(skipped.length - extra).forEach(d => {
      const loss = missPenalty(task, data);
      catchUpLoss += loss;
      const entry = historyEntry(Object.assign({}, task, { deadline: d.toISOString() }), 'missed', -loss, now,
        `hist-${task.id}-skip-${dateKey(d)}`);
      entry.catch_up = true;
      delete entry.task;
      entry.origin = origin;
      putHistory(data, entry);
    });

    if (!deadline) return { next: null, catchUp: extra, catchUpLoss };

    // Same series and date gives the same id on every device
    const series = task.series_id || task.id;
    const next = Object.assign({
      id: `${series}@${dateKey(deadline)}`,
      series_id: series,
      origin,
      title: task.title,
      description: task.description || '',
      category: task.category,
      severity: task.severity,
      base_pp: task.base_pp,
      deadline: deadline.toISOString(),
      rescheduled: false
    }, repeatFields(task));
    if (!data.active_tasks.some(t => t.id === next.id)) data.active_tasks.push(next);
    return { next, catchUp: extra, catchUpLoss };
  }

  // A task is resolved once, so its resolution id is fixed: the same event on two devices merges
  function historyEntry(task, status, pp, at, id) {
    return {
      id: id || `hist-${task.id}`,
      task_id: task.id,
      title: task.title,
      category: task.category,
      severity: task.severity || 'med',
      deadline: task.deadline,
      completion_time: at.toISOString(),
      pp_earned: pp,
      base_pp: task.base_pp,
      status,
      task: Object.assign({}, task)
    };
  }

  function addTask(data, fields) {
    const task = {
      id: newId('task'),
      title: fields.title,
      description: fields.description || '',
      category: fields.category,
      severity: SEVERITY[fields.severity] ? fields.severity : 'med',
      base_pp: basePp({ severity: fields.severity, base_pp: fields.base_pp }),
      deadline: new Date(fields.deadline).toISOString(),
      rescheduled: false,
      recurring: fields.recurring || 'none',
      repeat_every: fields.repeat_every,
      repeat_dates: fields.repeat_dates
    };
    normalizeRepeat(task);
    data.active_tasks.push(task);
    return task;
  }

  function completeTask(data, taskId, now) {
    now = now ? new Date(now) : new Date();
    const task = takeTask(data, taskId);
    if (!task) return null;
    const breakdown = ppBreakdown(data, task, now);
    const levelBefore = levelFor(data.total_pp);
    putHistory(data, historyEntry(task, 'completed', breakdown.total, now));
    const r = respawnRecurring(data, task, now, false, 'completed');
    recomputeDerived(data);
    return {
      task, earned: breakdown.total, breakdown, respawned: r.next, catchUp: r.catchUp, catchUpLoss: r.catchUpLoss,
      levelBefore, levelAfter: levelFor(data.total_pp)
    };
  }

  function missTask(data, taskId, now) {
    now = now ? new Date(now) : new Date();
    const task = takeTask(data, taskId);
    if (!task) return null;
    const loss = missPenalty(task, data);
    putHistory(data, historyEntry(task, 'missed', -loss, now));
    const r = respawnRecurring(data, task, now, true);
    recomputeDerived(data);
    return { task, loss, respawned: r.next, catchUp: r.catchUp, catchUpLoss: r.catchUpLoss };
  }

  function deferTask(data, taskId, now) {
    now = now ? new Date(now) : new Date();
    const task = takeTask(data, taskId);
    if (!task) return null;
    putHistory(data, historyEntry(task, 'deferred', 0, now));
    const r = respawnRecurring(data, task, now, false, 'deferred');
    recomputeDerived(data);
    return { task, respawned: r.next, catchUp: r.catchUp, catchUpLoss: r.catchUpLoss };
  }

  // Puts a completed, missed or deferred task back on the list, as it was before: the history
  // entry goes, and so do the repeat it scheduled and the skipped repeats it charged for.
  // Anything resolved in the last UNDO_DAYS days can be undone, but not a skipped repeat on its
  // own. A task that comes back already past its auto-miss time gets a fresh AUTO_MISS_HOURS.
  function canUndoResolution(data, entry, now) {
    now = now ? new Date(now) : new Date();
    return !!entry && !entry.catch_up && !!entry.task_id
      && (entry.status === 'completed' || entry.status === 'missed' || entry.status === 'deferred')
      && !data.active_tasks.some(t => t.id === entry.task_id)
      && now - new Date(entry.completion_time) <= UNDO_DAYS * DAY_MS;
  }

  function undoResolution(data, histId, now) {
    const entry = data.history.find(h => h.id === histId);
    if (!canUndoResolution(data, entry, now)) return null;
    const origin = `${entry.task_id}:${entry.status}`;
    const next = data.active_tasks.find(t => t.origin === origin) || null;

    // Older entries kept no copy of the task: rebuild it, taking the repeat from its next copy
    const task = entry.task ? Object.assign({}, entry.task) : {
      id: entry.task_id, title: entry.title, description: '', category: entry.category,
      severity: entry.severity || 'med', base_pp: entry.base_pp, deadline: entry.deadline,
      rescheduled: false, recurring: 'none'
    };
    if (!entry.task && next) Object.assign(task, repeatFields(next));
    if (!task.series_id && next && next.series_id) task.series_id = next.series_id;
    // Its next copy was already dealt with: put this one back as a one-off, so it can't
    // schedule that copy a second time
    if (isRepeating(task) && !next) { task.recurring = 'none'; normalizeRepeat(task); }
    const at = now ? new Date(now) : new Date();
    delete task.restored_at;
    if (at > autoMissAt(task)) task.restored_at = at.toISOString();

    data.history = data.history.filter(h => h.id !== histId && h.origin !== origin);
    data.active_tasks = data.active_tasks.filter(t => t.origin !== origin);
    data.active_tasks.push(task);
    recomputeDerived(data);
    return { task, entry, removedRepeat: next };
  }

  // A fresh start: no history, PP, level or streaks. Tasks and categories stay.
  function resetProgress(data) {
    data.history = [];
    data.baseline_pp = 0;
    data.baseline_best_streak = 0;
    recomputeDerived(data);
    return data;
  }

  function deleteTask(data, taskId) {
    return takeTask(data, taskId);
  }

  function rescheduleTask(data, taskId, deadline, reason) {
    const task = data.active_tasks.find(t => t.id === taskId);
    if (!task) return null;
    task.deadline = new Date(deadline).toISOString();
    task.rescheduled = true;
    task.rescheduled_reason = reason || null;
    delete task.restored_at;
    return task;
  }

  function autoMissOverdue(data, now) {
    now = now ? new Date(now) : new Date();
    const due = data.active_tasks.filter(t => now > autoMissAt(t));
    return due.map(t => missTask(data, t.id, now)).filter(Boolean);
  }

  // 72 hours after the deadline, or after the task was put back from History if that was later
  function autoMissAt(task) {
    const from = Math.max(new Date(task.deadline).getTime(), task.restored_at ? new Date(task.restored_at).getTime() : 0);
    return new Date(from + AUTO_MISS_HOURS * 3600 * 1000);
  }

  // GROUPING
  function bucketFor(deadline, now) {
    now = now || new Date();
    deadline = new Date(deadline);
    if (deadline < now) return 'overdue';
    const today = startOfDay(now);
    const diff = Math.round((startOfDay(deadline) - today) / DAY_MS);
    if (diff <= 0) return 'today';
    if (diff === 1) return 'tomorrow';
    if (diff < 7) return 'week';
    return 'later';
  }

  // STATS
  function dailyAggregate(history) {
    const days = {};
    history.forEach(h => {
      const k = dateKey(h.completion_time);
      const d = days[k] || (days[k] = { pp: 0, earned: 0, completed: 0, missed: 0, deferred: 0 });
      d.pp += h.pp_earned || 0;
      if (h.status === 'completed') { d.completed++; d.earned += h.pp_earned || 0; }
      else if (h.status === 'missed') d.missed++;
      else if (h.status === 'deferred') d.deferred++;
    });
    return days;
  }

  function periodStats(history, from, to) {
    const items = history.filter(h => {
      const t = new Date(h.completion_time);
      return t >= from && t < to;
    });
    const completed = items.filter(h => h.status === 'completed');
    const missed = items.filter(h => h.status === 'missed').length;
    const deferred = items.filter(h => h.status === 'deferred').length;
    const earned = completed.reduce((s, h) => s + (h.pp_earned || 0), 0);
    const rate = completed.length + missed > 0 ? completed.length / (completed.length + missed) : null;

    const byDay = dailyAggregate(items);
    let bestDay = null;
    Object.keys(byDay).forEach(k => {
      if (byDay[k].earned > 0 && (!bestDay || byDay[k].earned > bestDay.earned)) bestDay = { key: k, earned: byDay[k].earned };
    });

    return { earned, completed: completed.length, missed, deferred, rate, bestDay, count: items.length };
  }

  function monthStats(history, year, month) {
    return periodStats(history, new Date(year, month, 1), new Date(year, month + 1, 1));
  }

  const Engine = {
    SEVERITY, SEVERITY_ORDER, TITLE_BANDS, FIRST_LEVEL, LEVEL_STEP, AUTO_MISS_HOURS, EARLY_HOURS, EARLY_BONUS, UNDO_DAYS,
    dateKey, keyToDate, daysBetweenKeys, startOfDay, startOfWeek, addDays,
    REPEATS, REPEAT_MAX, isRepeating, normalizeRepeat, nextRepeatDate, remainingRepeatDates, repeatText, repeatTag, repeatFields,
    findCategory, categoryWeight, severityOf,
    basePp, clampBase, baseAfterPriorityChange, basePresets, ppBreakdown, maxPp, missPenalty,
    levelStart, levelFor, titleFor, levelProgress,
    effectiveStreak, longestStreakInHistory, recomputeDerived, baselineFor, historyInOrder,
    newId, addTask, completeTask, missTask, deferTask, deleteTask, rescheduleTask,
    canUndoResolution, undoResolution, resetProgress,
    respawnRecurring, autoMissOverdue, autoMissAt,
    bucketFor, dailyAggregate, periodStats, monthStats
  };

  root.Motion = root.Motion || {};
  root.Motion.Engine = Engine;
  if (typeof module !== 'undefined' && module.exports) module.exports = Engine;
})(typeof window !== 'undefined' ? window : globalThis);
