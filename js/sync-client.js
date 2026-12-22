/* ==========================================================================
   MOTION SYNC CLIENT — connects accounts and the sync engine to this app:
   signing in and out, when to sync, and status for the UI. Sync is off when
   js/sync-config.js has no Firebase project, and waits while nobody is
   signed in; the app works fully offline either way.
   ========================================================================== */

(function () {
  const M = window.Motion;
  const { Store, Platform, SyncCore } = M;
  const config = window.MotionSyncConfig;
  // ?nosync in the URL keeps browser test sessions away from real accounts
  const disabledByUrl = /[?&]nosync\b/.test(window.location.search);
  const enabled = !disabledByUrl && !!(config && config.apiKey && config.projectId);

  const AFTER_CHANGE_MS = 2000;
  const INTERVAL_MS = 60 * 1000;

  let auth = null;
  let account = null; // { uid, email } while signed in
  let reauth = false; // Firebase ended the sign-in (password changed, account deleted)
  let session = null; // { engine, alive } for the current sign-in
  let inflight = null;
  let debounce = null;
  let started = false;
  const listeners = [];
  const accountListeners = [];

  function status() {
    if (!enabled) return { state: 'off', last: null, error: null };
    if (!account) return { state: 'signed-out', last: null, error: null, reauth };
    // The UI asks for status before the first sync has run
    const s = session ? session.engine.status() : { state: 'idle', last: null, error: null };
    return Object.assign({}, s, { last: s.last || (Store.get() && Store.get().sync.last_synced) || null });
  }

  function emitStatus() {
    listeners.forEach(fn => fn(status()));
  }

  function emitAccount() {
    accountListeners.forEach(fn => fn(account));
    emitStatus();
  }

  // Electron sends requests through the main process (see main.js); elsewhere plain fetch works
  function fetcher() {
    return window.api && window.api.netFetch
      ? (url, init) => window.api.netFetch(url, init).then(r => ({ ok: r.ok, status: r.status, text: async () => r.text }))
      : null;
  }

  // One engine per sign-in. Its store stops accepting merges once that sign-in ends, so a sync
  // still in flight can't pour the old account's records into the next one's data.
  function openSession() {
    closeSession();
    const s = { alive: true };
    const store = {
      get: () => Store.get(),
      commitRemote: fn => {
        if (!s.alive) throw Object.assign(new Error('Signed out during sync'), { status: 401, signedOut: true });
        return Store.commitRemote(fn);
      }
    };
    const transport = M.createFirestoreTransport(config, auth, fetcher());
    s.engine = M.createSyncEngine({ transport, store });
    s.engine.onStatus(emitStatus);
    session = s;
  }

  function closeSession() {
    if (session) session.alive = false;
    session = null;
  }

  // Firebase ended the sign-in. The data stays on this device; signing back in carries on.
  function lostSignIn() {
    closeSession();
    account = null;
    reauth = true;
    emitAccount();
  }

  // Never throws: failures show up in status() and the next trigger retries
  function syncNow() {
    clearTimeout(debounce);
    if (!enabled || !session) return Promise.resolve(false);
    const current = session;
    inflight = current.engine.sync().then(() => true, err => {
      if (err.signedOut) {
        if (session === current) lostSignIn();
      } else {
        console.warn('Sync failed:', err.message || err);
      }
      return false;
    });
    return inflight;
  }

  function syncSoon(ms) {
    if (!enabled || !session) return;
    clearTimeout(debounce);
    debounce = setTimeout(syncNow, ms);
  }

  // The first sync gets a head start before the auto-miss runs, so the laptop doesn't
  // auto-miss a task the phone already finished. It keeps running in the background after the timeout.
  async function start(timeoutMs) {
    if (!enabled || started) return false;
    started = true;
    auth = M.Auth.createAuth(config, { get: Platform.get, set: Platform.set, remove: Platform.remove }, fetcher());
    // Before accounts every device shared one anonymous sign-in; it's no use now
    Platform.remove(`motion-auth-${config.projectId}`);

    Store.onLocalChange(() => syncSoon(AFTER_CHANGE_MS));
    setInterval(syncNow, INTERVAL_MS);
    window.addEventListener('online', () => syncSoon(500));
    window.addEventListener('focus', () => syncSoon(500));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) syncSoon(500); });

    account = await auth.current();
    const data = Store.get();
    if (account && data.sync.account && data.sync.account !== account.uid) {
      // Shouldn't happen (signing out clears the data), but never merge two people's tasks
      await auth.signOut();
      account = null;
    }
    if (!account) {
      emitAccount();
      return false;
    }
    if (SyncCore.joinAccount(data, account.uid)) Store.commitRemote(() => 0);
    openSession();
    emitAccount();
    const first = syncNow();
    return Promise.race([first, new Promise(res => setTimeout(() => res(false), timeoutMs))]);
  }

  // Signs in, or with create: true makes a new account. Throws with a message to show the person.
  // Data on this device joins the account; a device holding someone else's data is cleared first.
  async function signIn(email, password, opts) {
    if (!enabled) throw new Error('Sync isn’t set up in this copy of Motion.');
    const create = !!(opts && opts.create);
    const who = await auth.signIn(email, password, { create });
    const owner = Store.get().sync.account;
    if (owner && owner !== who.uid) await Store.reset();
    const data = Store.get();
    SyncCore.joinAccount(data, who.uid, { created: create });
    Store.commitRemote(() => 0);
    account = who;
    reauth = false;
    openSession();
    emitAccount();
    syncNow();
    return who;
  }

  function sendPasswordReset(email) {
    if (!enabled) return Promise.reject(new Error('Sync isn’t set up in this copy of Motion.'));
    return auth.sendPasswordReset(email);
  }

  // Changes not yet uploaded, after one last try. Signing out with any left loses them.
  async function flush() {
    if (session) await syncNow();
    return Store.get().sync.dirty.length;
  }

  // Signs out and clears this device back to a new install. The account's data stays in the
  // cloud and comes back on the next sign-in.
  async function signOut() {
    closeSession();
    clearTimeout(debounce);
    if (inflight) await inflight;
    await auth.signOut();
    account = null;
    reauth = false;
    await Store.reset();
    emitAccount();
  }

  function ago(ts) {
    if (!ts) return 'never';
    const mins = Math.round((Date.now() - ts) / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins} min ago`;
    const hours = Math.round(mins / 60);
    if (hours < 24) return `${hours} h ago`;
    return M.UI.fmtDay(ts);
  }

  // { tone, label } for a sync status, shared by both UIs
  function describe(s) {
    if (s.state === 'off') return { tone: 'muted', label: window.api && window.api.platform === 'darwin' ? 'Saved on this Mac' : 'Sync not set up' };
    if (s.state === 'signed-out') return s.reauth ? { tone: 'warn', label: 'Signed out · sign in again' } : { tone: 'muted', label: 'Sign in to sync' };
    if (s.state === 'syncing') return { tone: 'accent', label: 'Syncing…' };
    if (s.state === 'offline') return { tone: 'warn', label: `Offline · last synced ${ago(s.last)}` };
    if (s.state === 'error') return { tone: 'danger', label: 'Sync problem' };
    if (s.last) return { tone: 'ok', label: `Synced ${ago(s.last)}` };
    return { tone: 'muted', label: 'Waiting to sync' };
  }

  // The stored sign-in, for the Android background runner (see mobile.js)
  async function savedSignIn() {
    if (!enabled || !account) return null;
    return Platform.get(M.Auth.authKey(config));
  }

  // Whether to offer signing in when the app opens: sync is set up, nobody is signed in and
  // the person hasn't said "not now" before
  const PROMPT_KEY = 'motion-signin-prompted';
  async function shouldPrompt() {
    return enabled && !account && !(await Platform.get(PROMPT_KEY));
  }
  function promptShown() {
    return Platform.set(PROMPT_KEY, '1');
  }

  M.Sync = {
    enabled, start, syncNow, syncSoon, status, describe, ago,
    signIn, signOut, sendPasswordReset, flush, savedSignIn, shouldPrompt, promptShown,
    account: () => account,
    onStatus: fn => listeners.push(fn),
    onAccount: fn => accountListeners.push(fn)
  };
})();
