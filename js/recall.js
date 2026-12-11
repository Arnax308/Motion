/* ==========================================================================
   MOTION × RECALL — desktop poller. Asks the Recall app (running locally) how
   today's DSA revision is going and keeps the `recall-<day>` task in step.
   Desktop only: the phone sees the task through sync.
   ========================================================================== */

(function () {
  const M = window.Motion;
  const { RecallCore, Store } = M;
  const POLL_MS = 2 * 60 * 1000;
  const CREATED_KEY = 'motion-recall-created'; // the day we last added a task, so a deleted one stays deleted

  let timer = null;
  let busy = false;
  let lastStatus = null;

  function createdDay() {
    try { return localStorage.getItem(CREATED_KEY); } catch (e) { return null; }
  }

  function rememberCreated(day) {
    try { localStorage.setItem(CREATED_KEY, day); } catch (e) { /* not persisted */ }
  }

  async function check() {
    if (busy || !window.api || !window.api.recallStatus) return;
    busy = true;
    try {
      const status = await window.api.recallStatus(); // null when Recall isn't running
      lastStatus = status;
      if (!status) return;
      const p = RecallCore.plan(Store.get(), status, createdDay());
      if (p.action === 'none') return;
      const out = Store.mutate(d => RecallCore.reconcile(d, status, new Date(), createdDay()), { background: true });
      if (out.action === 'add' || out.action === 'add-complete') rememberCreated(status.day);
      if (out.result) {
        M.UI.toast({
          title: 'DSA revision done',
          body: `Recall: ${status.total} card${status.total === 1 ? '' : 's'} reviewed · +${out.result.earned} PP`,
          icon: 'brain', tone: 'success', duration: 6000
        });
        if (out.result.levelAfter > out.result.levelBefore && M.App) M.App.celebrateLevel(out.result.levelAfter);
      }
    } catch (e) {
      console.warn('Recall check failed:', e);
    } finally {
      busy = false;
    }
  }

  function start() {
    if (!window.api || !window.api.recallStatus || timer) return;
    check();
    timer = setInterval(check, POLL_MS);
    window.addEventListener('focus', check);
  }

  M.Recall = { start, check, status: () => lastStatus };
})();
