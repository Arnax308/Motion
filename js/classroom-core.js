/* ==========================================================================
   MOTION × GOOGLE CLASSROOM — your assignments as tasks, from classes you're a student in.
   Pure functions (no DOM, no network), so they run in Node.

   The desktop app (main.js) fetches, for courses where you're a *student* (classes you teach
   or TA are never asked for): the course names, their assignments, and your own submissions.
   Each assignment with a due date, due from LOOKBACK_DAYS ago to LOOKAHEAD_DAYS ahead, is the
   task `classroom-<course>-<assignment>`:
   - the teacher moves the due date -> the task's deadline follows (unless you rescheduled it)
   - you turn it in                 -> the task completes, at the time you turned it in
   - it's deleted or falls out of the window -> the task goes away (a missed one is
     auto-missed by Motion after 72 h overdue first)
   The assignment's Classroom page is kept as the task's `link` (the Open action).
   ========================================================================== */

(function (root) {
  const SourcesCore = root.Motion && root.Motion.SourcesCore ? root.Motion.SourcesCore
    : (typeof require === 'function' ? require('./sources-core.js') : null);

  const SOURCE = 'classroom';
  const LOOKBACK_DAYS = 4;
  const LOOKAHEAD_DAYS = 21;
  const BASE_PP = 120;
  const DONE_STATES = new Set(['TURNED_IN', 'RETURNED']);

  /** Classroom's due date and time are in UTC; with no time, the end of that day here. */
  function dueOf(work) {
    const d = work && work.dueDate;
    if (!d || !d.year || !d.month || !d.day) return null;
    const t = work.dueTime;
    if (t && (t.hours != null || t.minutes != null)) {
      return new Date(Date.UTC(d.year, d.month - 1, d.day, t.hours || 0, t.minutes || 0));
    }
    return new Date(d.year, d.month - 1, d.day, 23, 59);
  }

  /** The assignment's Classroom page, only if it really is one (it's opened in your browser). */
  function linkOf(work) {
    try {
      const u = new URL(work.alternateLink);
      return u.protocol === 'https:' && u.hostname === 'classroom.google.com' ? u.href : null;
    } catch (e) {
      return null;
    }
  }

  /**
   * @param snapshot { courses: [{id, name}], work: [{id, courseId, title, dueDate, dueTime, alternateLink}],
   *                   submissions: [{courseId, courseWorkId, state, updateTime}] }
   */
  function items(snapshot, now) {
    if (!snapshot || !Array.isArray(snapshot.work)) return [];
    now = now ? new Date(now) : new Date();
    const names = new Map((snapshot.courses || []).map(c => [c.id, c.name || 'Class']));
    const subs = new Map((snapshot.submissions || []).map(s => [`${s.courseId}-${s.courseWorkId}`, s]));
    const from = now.getTime() - LOOKBACK_DAYS * 86400000;
    const to = now.getTime() + LOOKAHEAD_DAYS * 86400000;
    const out = [];
    for (const w of snapshot.work) {
      if (!w || !w.id || !w.courseId || !names.has(w.courseId)) continue;
      const due = dueOf(w);
      if (!due || due.getTime() < from || due.getTime() > to) continue;
      const key = `${w.courseId}-${w.id}`;
      const sub = subs.get(key);
      const done = !!sub && DONE_STATES.has(sub.state);
      const when = due.toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
      out.push({
        key,
        title: `${names.get(w.courseId)}: ${(w.title || 'Assignment').trim()}`,
        description: `Google Classroom · due ${when}`,
        link: linkOf(w),
        deadline: due.toISOString(),
        fixed: true,
        done,
        doneAt: done && sub.updateTime ? sub.updateTime : null,
        base_pp: BASE_PP,
        severity: 'high'
      });
    }
    return out.sort((a, b) => new Date(a.deadline) - new Date(b.deadline));
  }

  function reconcile(data, snapshot, opts) {
    opts = opts || {};
    if (!snapshot || !Array.isArray(snapshot.work)) return { added: [], updated: [], completed: [], deleted: [], changed: false };
    return SourcesCore.reconcile(data, SOURCE, items(snapshot, opts.now), {
      now: opts.now,
      seen: opts.seen,
      gone: () => 'delete',
      category: SourcesCore.pickCategory(data, [/college|school|class|uni|course/i])
    });
  }

  const ClassroomCore = { SOURCE, LOOKBACK_DAYS, LOOKAHEAD_DAYS, dueOf, linkOf, items, reconcile };
  root.Motion = root.Motion || {};
  root.Motion.ClassroomCore = ClassroomCore;
  if (typeof module !== 'undefined' && module.exports) module.exports = ClassroomCore;
})(typeof window !== 'undefined' ? window : globalThis);
