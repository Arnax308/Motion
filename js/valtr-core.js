/* ==========================================================================
   MOTION × CIPHER — a task to change a password before it's due for rotation.
   Pure functions (no DOM, no network), so they run in Node.

   Cipher (the password manager, formerly Valtr; its id here stays 'valtr' so existing tasks
   keep matching) writes rotation.json: for each password, its site and the date
   it's due for rotation (never usernames or passwords). A password due within LEAD_DAYS, or
   already overdue, becomes the task `valtr-<id>-<date it was last changed>`:
   - change the password in Cipher -> that date moves on, so the task completes itself
   - delete it from Cipher, mark it "don't care" (Cipher leaves it out of the file), or give it
     a longer rotation period -> the task goes away
   At most MAX_OPEN are open at once (the most overdue first), so an old vault doesn't flood
   the list; the next one appears when you finish one.
   A password task that gets missed (72 h overdue) comes back as a new attempt due the next
   night, so an overdue password never drops out of sight; each miss costs MISS_PP, less than
   a normal task's, because it keeps coming back until the password is changed.
   ========================================================================== */

(function (root) {
  const SourcesCore = root.Motion && root.Motion.SourcesCore ? root.Motion.SourcesCore
    : (typeof require === 'function' ? require('./sources-core.js') : null);

  const SOURCE = 'valtr';
  const LEAD_DAYS = 15;
  const MAX_OPEN = 3;
  const BASE_PP = 40;
  const MISS_PP = 5;
  const DUE_HOUR = 21; // the task's deadline: 9 PM on the due date (or the day after it first shows, if already overdue)

  function localDate(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function daysUntil(iso, now) {
    const a = localDate(iso);
    const b = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.round((a - b) / 86400000);
  }

  const DATE = /^\d{4}-\d{2}-\d{2}$/;

  function changedOf(p) {
    return DATE.test(p.changed || '') ? p.changed : `due${p.due}`;
  }

  function isValid(file) {
    return !!file && file.app === 'valtr' && Array.isArray(file.passwords);
  }

  /** rotation.json -> items for SourcesCore.reconcile, most urgent first. */
  function items(file, now) {
    if (!isValid(file)) return [];
    now = now ? new Date(now) : new Date();
    const out = [];
    for (const p of file.passwords) {
      if (!p || !Number.isInteger(p.id) || typeof p.site !== 'string' || !DATE.test(p.due || '')) continue;
      const left = daysUntil(p.due, now);
      if (left > LEAD_DAYS) continue;
      const site = p.site.trim() || 'a site';
      let deadline = localDate(p.due);
      deadline.setHours(DUE_HOUR, 0, 0, 0);
      if (deadline <= now) { // already overdue: give it until tomorrow night
        deadline = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, DUE_HOUR);
      }
      out.push({
        key: `${p.id}-${changedOf(p)}`,
        title: `Change your ${site} password`,
        description: left < 0 ? `Cipher: overdue for rotation by ${-left} day${left === -1 ? '' : 's'}.`
          : left === 0 ? 'Cipher: due for rotation today.'
            : `Cipher: due for rotation in ${left} day${left === 1 ? '' : 's'}.`,
        deadline: deadline.toISOString(),
        fixed: false, // set once: the description says how overdue it is
        left,
        base_pp: BASE_PP,
        severity: 'med'
      });
    }
    return out.sort((a, b) => a.left - b.left);
  }

  /** What to do with an open task whose item went away: changed since -> done; else drop it. */
  function gone(file) {
    const byId = new Map(isValid(file) ? file.passwords.filter(p => p && Number.isInteger(p.id)).map(p => [p.id, p]) : []);
    return (task, key) => {
      const dash = key.indexOf('-');
      const p = byId.get(Number(key.slice(0, dash)));
      return p && changedOf(p) !== key.slice(dash + 1) ? 'complete' : 'delete';
    };
  }

  function reconcile(data, file, opts) {
    opts = opts || {};
    if (!isValid(file)) return { added: [], updated: [], completed: [], deleted: [], changed: false };
    return SourcesCore.reconcile(data, SOURCE, items(file, opts.now), {
      now: opts.now,
      seen: opts.seen,
      gone: gone(file),
      maxOpen: MAX_OPEN,
      respawnMissed: true,
      missPp: MISS_PP,
      category: SourcesCore.pickCategory(data, [/secur|password|admin/i, /life/i, /personal/i])
    });
  }

  const ValtrCore = { SOURCE, LEAD_DAYS, MAX_OPEN, MISS_PP, items, reconcile };
  root.Motion = root.Motion || {};
  root.Motion.ValtrCore = ValtrCore;
  if (typeof module !== 'undefined' && module.exports) module.exports = ValtrCore;
})(typeof window !== 'undefined' ? window : globalThis);
