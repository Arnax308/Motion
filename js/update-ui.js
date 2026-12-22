// Tells you when a new version of Motion is out.
// Laptop: the main process checks GitHub (updater.js); an installed copy downloads the update
// itself and asks to restart, the portable exe and the Mac app link to the download. Phone: checks GitHub's
// latest release now and then, and links to the new APK. Browsers and dev copies never check.
(function () {
  const M = (window.Motion = window.Motion || {});
  const Core = M.UpdateCore;
  const DISMISSED = 'motion-update-dismissed';
  const CHECKED = 'motion-update-checked';
  const PHONE_EVERY_MS = 6 * 60 * 60 * 1000;

  let status = { state: 'idle' };
  let manualPending = false;
  let prompting = false;
  const listeners = [];

  const isDesktop = () => !!(window.api && window.api.updates);
  const isPhone = () => M.Platform && M.Platform.kind === 'capacitor';

  function emit(next) {
    status = next || { state: 'idle' };
    listeners.forEach(fn => { try { fn(status); } catch (e) { /* a closed screen */ } });
    if (manualPending && ['none', 'error'].includes(status.state)) {
      manualPending = false;
      notify(status.state === 'none' ? `You’re on the latest version (${status.current}).` : status.message || 'Couldn’t check for updates.');
    }
    if (status.state === 'ready' || status.state === 'available') {
      const manual = manualPending;
      manualPending = false;
      prompt(status, manual);
    }
  }

  function notify(text) {
    if (M.P) M.P.snack({ title: 'Updates', body: text, icon: 'refresh' });
    else if (M.UI) M.UI.toast({ title: 'Updates', body: text, icon: 'refresh' });
  }

  // What to say about the current state, for Settings
  function describe(s) {
    s = s || status;
    switch (s.state) {
      case 'checking': return 'Checking for updates…';
      case 'none': return 'You’re on the latest version.';
      case 'downloading': return `Downloading ${s.version}${s.percent ? ` · ${s.percent}%` : ''}…`;
      case 'ready': return `${s.version} is ready: restart Motion to install it.`;
      case 'available': return `${s.version} is available.`;
      case 'error': return s.message || 'Couldn’t check for updates.';
      case 'dev': return 'Updates are off when running from source.';
      default: return 'Motion checks for updates on its own.';
    }
  }

  function copy(s) {
    if (s.state === 'ready') {
      return {
        title: `Motion ${s.version} is ready`,
        text: 'It downloaded in the background. Restart now to finish updating, or it installs the next time you close Motion. Your tasks and progress stay as they are.',
        yes: 'Restart and update'
      };
    }
    if (isPhone()) {
      return {
        title: `Motion ${s.version} is available`,
        text: `You have ${s.current}. Download the update, then open it to install. Your tasks and progress stay as they are.`,
        yes: 'Download update'
      };
    }
    if (s.mac) {
      return {
        title: `Motion ${s.version} is available`,
        text: `You have ${s.current}. Download it, quit Motion, open the download and drag Motion into Applications to replace this one. Your tasks and progress stay as they are.`,
        yes: 'Download'
      };
    }
    return {
      title: `Motion ${s.version} is available`,
      text: `You have ${s.current}. Download the new portable app and use it in place of this one. Your tasks and progress stay as they are.`,
      yes: 'Download'
    };
  }

  async function prompt(s, manual) {
    const key = `${s.version}:${s.state}`;
    if (!manual && (await M.Platform.get(DISMISSED)) === key) return;
    if (prompting) return;
    prompting = true;
    // Not on top of the first-run tour
    while (M.Tour && M.Tour.isOpen()) await new Promise(r => setTimeout(r, 2000));
    const c = copy(s);
    const opts = { title: c.title, text: c.text, confirmLabel: c.yes, cancelLabel: 'Later' };
    const yes = await (M.P ? M.P.confirmSheet(opts) : M.UI.confirm(opts));
    prompting = false;
    if (yes) act(s);
    else M.Platform.set(DISMISSED, key);
  }

  function act(s) {
    if (s.state === 'ready' && isDesktop()) return window.api.updates.install();
    if (s.state !== 'available' || !s.url) return;
    if (isDesktop()) return window.api.openExternal(s.url);
    // Phone: a link to another site opens in the browser, which downloads the APK
    const a = document.createElement('a');
    a.href = s.url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  async function phoneVersion() {
    const App = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
    if (!App || !App.getInfo) return null;
    try { return (await App.getInfo()).version; } catch (e) { return null; }
  }

  async function checkPhone(manual) {
    const current = await phoneVersion();
    if (!current) return emit({ state: 'dev' });
    if (!manual) {
      const last = Number(await M.Platform.get(CHECKED)) || 0;
      if (Date.now() - last < PHONE_EVERY_MS) return;
    }
    emit({ state: 'checking', current });
    try {
      const res = await fetch(Core.LATEST_API, { headers: { Accept: 'application/vnd.github+json' } });
      if (!res.ok) throw new Error(String(res.status));
      const rel = Core.readRelease(await res.json());
      await M.Platform.set(CHECKED, String(Date.now()));
      if (rel && Core.compareVersions(rel.version, current) > 0) emit({ state: 'available', version: rel.version, url: rel.apk || rel.page, current });
      else emit({ state: 'none', current });
    } catch (e) {
      emit({ state: 'error', current, message: 'Couldn’t reach GitHub to check for updates.' });
    }
  }

  // manual: from Settings, so it answers even when you're up to date or said "Later" before
  async function check(manual) {
    if (manual) manualPending = true;
    if (isDesktop()) {
      const s = await window.api.updates.check();
      if (s.state === 'dev' || s.state === 'ready') emit(s);
      return;
    }
    if (isPhone()) return checkPhone(!!manual);
    manualPending = false;
  }

  async function init() {
    if (isDesktop()) {
      window.api.updates.onStatus(emit);
      emit(await window.api.updates.status());
    } else if (isPhone()) {
      checkPhone(false);
      document.addEventListener('visibilitychange', () => { if (!document.hidden) checkPhone(false); });
    }
  }

  M.Updates = {
    init, check, describe, act,
    get status() { return status; },
    enabled: () => isDesktop() || isPhone(),
    onChange(fn) { listeners.push(fn); return () => listeners.splice(listeners.indexOf(fn), 1); }
  };
})();
