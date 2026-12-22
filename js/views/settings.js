/* ==========================================================================
   SETTINGS VIEW — account and sync, on the phone alert preferences, on the laptop the
   connections to your other apps.
   ========================================================================== */

(function () {
  const M = window.Motion;
  const { UI, Platform } = M;
  const { esc, icon } = UI;

  const LEAD_OPTIONS = [[0, 'Off'], [15, '15 minutes before'], [30, '30 minutes before'], [60, '1 hour before'], [120, '2 hours before'], [1440, '1 day before']];

  let root;
  let classroom = null; // last status from main.js
  let classroomBusy = false;

  function init(pageEl) {
    root = pageEl;
    if (M.Updates) M.Updates.onChange(paintUpdate);
    root.addEventListener('click', e => {
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      if (btn.dataset.act === 'theme') {
        window.MotionTheme.set(btn.dataset.mode);
        render();
      } else if (btn.dataset.act === 'sign-in' || btn.dataset.act === 'sign-up') {
        openSignIn(btn.dataset.act);
      } else if (btn.dataset.act === 'sign-out') {
        confirmSignOut();
      } else if (btn.dataset.act === 'sync-now') {
        M.Sync.syncNow();
        render();
      } else if (btn.dataset.act === 'test-alert') {
        M.Alerts.sendTest();
      } else if (btn.dataset.act === 'permissions') {
        M.Alerts.requestPermissions().then(render);
      } else if (btn.dataset.act.startsWith('classroom-')) {
        classroomAction(btn.dataset.act.slice('classroom-'.length));
      } else if (btn.dataset.act === 'valtr-check') {
        M.Sources.checkValtr();
      } else if (btn.dataset.act === 'project') {
        UI.openProject(btn.dataset.url);
      } else if (btn.dataset.act === 'win-tray' || btn.dataset.act === 'win-startup') {
        const key = btn.dataset.act === 'win-tray' ? 'tray' : 'startup';
        window.api.windowPrefs.set({ [key]: !(windowPrefs && windowPrefs[key]) }).then(p => { windowPrefs = p; paintWindow(); });
      } else if (btn.dataset.act === 'update-check') {
        M.Updates.check(true);
      } else if (btn.dataset.act === 'update-act') {
        M.Updates.act(M.Updates.status);
      } else if (btn.dataset.act === 'tour') {
        M.App.startTour();
      } else if (btn.dataset.act === 'reset-progress') {
        confirmResetProgress();
      } else if (btn.dataset.act === 'toggle-due') {
        const prefs = M.Alerts.getPrefs();
        M.Alerts.setPrefs({ atDeadline: !prefs.atDeadline }).then(render);
      }
    });
    root.addEventListener('change', e => {
      const field = e.target.dataset.pref;
      if (!field) return;
      const value = e.target.type === 'time' ? e.target.value : parseInt(e.target.value, 10);
      M.Alerts.setPrefs({ [field]: value }).then(render);
    });
    M.Sync.onStatus(() => { if (root.classList.contains('on')) render(); });
    if (M.Sources && M.Sources.available()) {
      M.Sources.onChange(() => { if (root.classList.contains('on')) render(); });
      refreshClassroom();
    }
  }

  async function refreshClassroom() {
    classroom = await window.api.classroom.status();
    if (root.classList.contains('on')) render();
  }

  async function classroomAction(what) {
    if (classroomBusy) return;
    classroomBusy = true;
    render();
    try {
      if (what === 'pick') classroom = await window.api.classroom.pickClient();
      else if (what === 'sign-in') {
        render();
        classroom = await window.api.classroom.signIn();
        if (classroom.signedIn) M.Sources.checkClassroom(true);
      } else if (what === 'sign-out') {
        classroom = await window.api.classroom.signOut();
        M.UI.toast({ title: 'Signed out of Google Classroom', body: 'Its tasks stay; no new ones will be added.', icon: 'logout' });
      } else if (what === 'refresh') await M.Sources.checkClassroom(true);
    } finally {
      classroomBusy = false;
      refreshClassroom();
    }
  }

  const ago = d => d ? new Date(d).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : '';

  // One of your other apps: its icon, what it does, how it's connected, and where to get it
  function appRow(src, line, connected) {
    const get = src.repo
      ? `<button class="btn btn-sm" data-act="project" data-url="${esc(src.repo)}" title="${esc(src.repo)}">${icon('brand-github')}${connected ? 'GitHub' : 'Get it on GitHub'}</button>`
      : '';
    return `<div class="settings-row conn-app">
      ${UI.sourceIcon(src, true)}
      <span class="conn-main"><span class="conn-name">${esc(src.label)}</span><span class="conn-about">${esc(src.about)}</span></span>
      <span class="muted conn-state">${line}</span>${get}
    </div>`;
  }

  function connectionsCard() {
    if (!M.Sources || !M.Sources.available()) return '';
    const st = M.Sources.status();
    const r = M.Recall ? M.Recall.status() : null;
    const v = st.valtr;
    const c = classroom || { configured: false, signedIn: false };
    const cs = st.classroom;
    // Recall is only shown once it's running on this laptop
    const recallLine = r ? (r.needed ? `${esc(r.title)}${r.finished ? ' · done' : ''}` : 'Nothing to revise today') : '';
    const valtrLine = !v.at ? 'Checking…' : !v.found ? 'Not connected'
      : v.count ? `${v.count} password${v.count === 1 ? '' : 's'} due for rotation within ${M.ValtrCore.LEAD_DAYS} days` : `No password is due for rotation in the next ${M.ValtrCore.LEAD_DAYS} days`;
    let classroomBody;
    if (!c.configured) {
      classroomBody = `<div class="settings-row"><span class="conn-label">${UI.sourceIcon('classroom', true)}Google Classroom</span>
          <button class="btn btn-sm" data-act="classroom-pick" ${classroomBusy ? 'disabled' : ''}>${icon('file-upload')}Choose OAuth client…</button></div>
        <p class="field-hint">To connect, Motion needs your own Google Cloud OAuth client (type <b>Desktop app</b>, with the Classroom API turned on). Download its JSON from Google Cloud › Credentials and choose it here.</p>`;
    } else if (!c.signedIn) {
      classroomBody = `<div class="settings-row"><span class="conn-label">${UI.sourceIcon('classroom', true)}Google Classroom</span>
          <span class="grow"></span>
          <button class="btn btn-sm" data-act="classroom-pick" ${classroomBusy ? 'disabled' : ''}>Change client…</button>
          <button class="btn btn-sm btn-primary" data-act="classroom-sign-in" ${classroomBusy ? 'disabled' : ''}>${icon('brand-google')}${c.signingIn || classroomBusy ? 'Waiting for the browser…' : 'Sign in'}</button></div>
        <p class="field-hint">Opens Google in your browser. Motion asks for read-only access to your classes and your own coursework.</p>`;
    } else {
      classroomBody = `<div class="settings-row"><span class="conn-label">${UI.sourceIcon('classroom', true)}Google Classroom</span>
          <span class="grow"></span>
          <button class="btn btn-sm" data-act="classroom-refresh" ${classroomBusy ? 'disabled' : ''}>${icon('refresh')}Check now</button>
          <button class="btn btn-sm" data-act="classroom-sign-out" ${classroomBusy ? 'disabled' : ''}>Sign out</button></div>
        <p class="field-hint">${cs.at ? `${cs.courses} class${cs.courses === 1 ? '' : 'es'} you’re a student in · ${cs.count} assignment${cs.count === 1 ? '' : 's'} due in the next ${M.ClassroomCore.LOOKAHEAD_DAYS} days · checked ${ago(cs.at)}` : 'Checking…'}.
          Classes you teach or TA are skipped. Turning an assignment in completes its task.</p>`;
    }
    const err = c.error || cs.error;
    return `<div class="card settings-card">
      <div class="card-h">Connections</div>
      <p class="field-hint">Optional. If you use ${r ? 'Recall, ' : ''}Cipher or Google Classroom on this laptop, Motion turns them into tasks. Without them, Motion works just the same.</p>
      ${r ? appRow(UI.SOURCES.recall, recallLine, true) : ''}
      ${appRow(UI.SOURCES.valtr, valtrLine, !!v.found)}
      ${v.found ? '<p class="field-hint">Cipher shares only site names and rotation dates, never usernames or passwords. Task titles sync to your phone through your account.</p>' : ''}
      ${classroomBody}
      ${err ? `<p class="field-error">${esc(err)}</p>` : ''}
    </div>`;
  }

  const describeSync = s => M.Sync.describe(s);

  function syncCard() {
    const s = M.Sync.status();
    const d = describeSync(s);
    // The Mac app is released without sync for now
    if (s.state === 'off' && isMac()) {
      return `<div class="card settings-card">
        <div class="card-h">Account and sync</div>
        <p class="dialog-text">Sync isn’t available on Mac yet. Your tasks, history and points are saved on this Mac.</p>
      </div>`;
    }
    if (s.state === 'off') {
      return `<div class="card settings-card">
        <div class="card-h">Account and sync</div>
        <p class="dialog-text">Sync isn’t set up in this copy of Motion. Add a Firebase project to <code>js/sync-config.js</code> (the README explains how), then restart Motion.</p>
      </div>`;
    }
    if (s.state === 'signed-out') {
      return `<div class="card settings-card">
        <div class="card-h">Account and sync</div>
        <div class="sync-state"><span class="sync-dot ${d.tone}"></span>${esc(d.label)}</div>
        <p class="dialog-text">${s.reauth
          ? 'Your sign-in ended, maybe because the password was changed. Sign in again to carry on syncing; nothing on this laptop is lost.'
          : 'Sign in to keep your tasks, history and points the same on your laptop and phone. Without an account, everything stays on this laptop.'}</p>
        <div class="account-actions">
          <button class="btn btn-primary" data-act="sign-in">${icon('login')}Sign in</button>
          ${s.reauth ? '' : `<button class="btn" data-act="sign-up">${icon('user-plus')}Create account</button>`}
        </div>
      </div>`;
    }
    const data = M.Store.get();
    const who = M.Sync.account();
    return `<div class="card settings-card">
      <div class="card-h">Account and sync<button class="btn btn-sm" data-act="sync-now">${icon('refresh')}Sync now</button></div>
      <div class="settings-row account-row"><span>${icon('user-circle')}${esc(who.email)}</span>
        <button class="btn btn-sm btn-ghost" data-act="sign-out">${icon('logout')}Sign out</button></div>
      <div class="sync-state"><span class="sync-dot ${d.tone}"></span>${esc(d.label)}</div>
      ${s.state === 'error' ? `<p class="field-error">${esc(s.error)}</p>` : ''}
      <p class="field-hint">Sign in with the same account on your phone to share your tasks. Each device keeps a full copy and works offline; changes sync whenever it gets online.
        ${data.sync.dirty.length ? ` ${data.sync.dirty.length} change${data.sync.dirty.length === 1 ? '' : 's'} waiting to upload.` : ''}</p>
    </div>`;
  }

  // Sign in, or make an account (mode 'sign-up'). Also opened from the sync pill and on first launch.
  function openSignIn(mode) {
    let creating = mode === 'sign-up';
    let busy = false;
    const data = M.Store.get();
    const status = M.Sync.status();
    const hasLocal = data.active_tasks.length > 0 || data.history.length > 0;
    const body = UI.el(`<div class="signin">
      <p class="dialog-text" data-lead></p>
      <label class="field"><span class="field-label">Email</span>
        <input class="input" type="email" data-email autocomplete="username" spellcheck="false" autofocus></label>
      <label class="field"><span class="field-label">Password</span>
        <input class="input" type="password" data-password></label>
      <p class="field-error" data-err hidden></p>
      <p class="field-hint" data-note hidden></p>
      <div class="signin-links">
        <button type="button" class="link-btn" data-switch></button>
        <button type="button" class="link-btn" data-forgot>Forgot password?</button>
      </div>
    </div>`);
    const $b = sel => body.querySelector(sel);
    const showError = msg => { $b('[data-err]').textContent = msg; $b('[data-err]').hidden = !msg; };
    const showNote = msg => { $b('[data-note]').textContent = msg; $b('[data-note]').hidden = !msg; };

    let dlg;
    function refresh() {
      dlg.el.querySelector('.dialog-head h2').textContent = creating ? 'Create your account' : 'Sign in to Motion';
      $b('[data-lead]').textContent = creating
        ? 'One account keeps your tasks, history and points the same on your laptop and phone.'
        : status.reauth ? 'Sign in with the same account to carry on. A different account replaces what’s on this laptop.'
          : 'Use the account you made on your phone or another laptop.';
      $b('[data-password]').setAttribute('autocomplete', creating ? 'new-password' : 'current-password');
      $b('[data-password]').placeholder = creating ? 'At least 6 characters' : '';
      $b('[data-switch]').textContent = creating ? 'Already have an account? Sign in' : 'New to Motion? Create an account';
      $b('[data-forgot]').hidden = creating;
      dlg.el.querySelector('.dialog-foot .btn-primary').lastChild.textContent = creating ? 'Create account' : 'Sign in';
      showNote(hasLocal && !data.sync.account ? 'The tasks and history on this laptop will be added to the account.' : '');
      showError('');
    }

    async function submit() {
      if (busy) return false;
      const email = $b('[data-email]').value.trim();
      const password = $b('[data-password]').value;
      if (!email) { showError('Enter your email.'); return false; }
      if (!password) { showError(creating ? 'Choose a password.' : 'Enter your password.'); return false; }
      busy = true;
      const btn = dlg.el.querySelector('.dialog-foot .btn-primary');
      btn.disabled = true;
      showError('');
      try {
        const who = await M.Sync.signIn(email, password, { create: creating });
        dlg.close();
        UI.toast({ title: creating ? 'Account created' : 'Signed in', body: `${who.email} · syncing now`, icon: 'cloud-check', tone: 'info' });
      } catch (err) {
        showError(err.message || String(err));
      } finally {
        busy = false;
        btn.disabled = false;
      }
      return false;
    }

    dlg = UI.dialog({
      title: 'Sign in to Motion', icon: 'user-circle', body, width: 420,
      actions: [
        { label: 'Not now', kind: 'ghost' },
        { label: 'Sign in', kind: 'primary', icon: 'login', onClick: () => { submit(); return false; } }
      ]
    });
    $b('[data-switch]').addEventListener('click', () => { creating = !creating; refresh(); });
    $b('[data-forgot]').addEventListener('click', async () => {
      const email = $b('[data-email]').value.trim();
      if (!email) { showError('Enter your email first, then choose Forgot password.'); $b('[data-email]').focus(); return; }
      try {
        await M.Sync.sendPasswordReset(email);
        showError('');
        showNote(`If there’s an account for ${email}, an email to reset its password is on its way.`);
      } catch (err) {
        showError(err.message || String(err));
      }
    });
    refresh();
    return dlg;
  }

  async function confirmSignOut() {
    const pending = await M.Sync.flush();
    const ok = await UI.confirm({
      title: 'Sign out of Motion?',
      html: pending
        ? `<b>${pending} change${pending === 1 ? ' hasn’t' : 's haven’t'} uploaded yet</b> and will be lost. Get online and sync first to keep ${pending === 1 ? 'it' : 'them'}.<br><br>Your tasks and history are removed from this laptop. Everything that synced stays in your account.`
        : 'Your tasks and history are removed from this laptop. They stay in your account and come back when you sign in again.',
      confirmLabel: 'Sign out', danger: true
    });
    if (!ok) return;
    await M.Sync.signOut();
    UI.toast({ title: 'Signed out', body: 'This laptop is back to a fresh start.', icon: 'logout', tone: 'info' });
  }

  function alertsCard() {
    if (!Platform.isNative || !M.Alerts) return '';
    const p = M.Alerts.getPrefs();
    const perm = M.Alerts.permissionState();
    return `<div class="card settings-card">
      <div class="card-h">Alerts<button class="btn btn-sm" data-act="test-alert">${icon('bell-ringing')}Send a test</button></div>
      ${perm.ok ? '' : `<div class="perm-warn">${icon('alert-triangle')}<span>${esc(perm.message)}</span>
        <button class="btn btn-sm" data-act="permissions">Allow</button></div>`}
      <div class="settings-row"><label for="pref-lead">Before a deadline</label>
        <select id="pref-lead" class="select" data-pref="leadMinutes">${LEAD_OPTIONS.map(([v, l]) => `<option value="${v}" ${p.leadMinutes === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="settings-row"><span>At the deadline</span>
        <button class="switch ${p.atDeadline ? 'on' : ''}" data-act="toggle-due" role="switch" aria-checked="${p.atDeadline}" aria-label="Alert at the deadline"></button></div>
      <div class="settings-row"><label for="pref-morning">Morning summary</label>
        <input id="pref-morning" class="input" type="time" data-pref="morning" value="${esc(p.morning)}"></div>
      <div class="settings-row"><label for="pref-streak">Streak reminder</label>
        <input id="pref-streak" class="input" type="time" data-pref="streak" value="${esc(p.streak)}"></div>
      <p class="field-hint">Clear a time to turn that alert off. The streak reminder only fires if you haven’t completed anything that day.</p>
    </div>`;
  }

  function progressCard() {
    const data = M.Store.get();
    const lp = M.Engine.levelProgress(data.total_pp);
    return `<div class="card settings-card">
      <div class="card-h">Progress<button class="btn btn-sm" data-act="tour">${icon('map-route')}Show the tour</button></div>
      <div class="settings-row"><span>Level ${lp.level} · ${esc(lp.title)} · ${UI.fmtNum(data.total_pp)} PP · ${UI.fmtNum(data.history.length)} history ${data.history.length === 1 ? 'entry' : 'entries'}</span>
        <button class="btn btn-sm btn-danger" data-act="reset-progress">${icon('refresh')}Reset progress</button></div>
      <p class="field-hint">Clears your PP, level, streaks and history on every device you’re signed in on. Your tasks and categories stay.</p>
    </div>`;
  }

  // The laptop app: stay in the tray (a Mac's menu bar) when closed, and start when you sign in
  let windowPrefs = null;
  const isMac = () => !!(window.api && window.api.platform === 'darwin');
  function windowCard() {
    if (!(window.api && window.api.windowPrefs)) return '';
    const where = isMac() ? 'menu bar' : 'tray';
    const startLabel = isMac() ? 'Open Motion when you log in' : 'Open Motion when Windows starts';
    return `<div class="card settings-card" data-window-card>
      <div class="card-h">Window</div>
      <div class="settings-row"><span class="sw-text"><b>Keep running in the ${where}</b><small>Closing the window hides Motion to the ${where}, ${isMac() ? 'so auto-miss keeps' : 'so sync and auto-miss keep'} going. Quit from the ${where} icon.</small></span>
        <button class="switch" data-act="win-tray" role="switch" aria-label="Keep running in the ${where}"></button></div>
      <div class="settings-row"><span class="sw-text"><b>${startLabel}</b><small data-startup-hint></small></span>
        <button class="switch" data-act="win-startup" role="switch" aria-label="${startLabel}"></button></div>
    </div>`;
  }

  function paintWindow() {
    const card = root && root.querySelector('[data-window-card]');
    if (!card || !windowPrefs) return;
    const set = (act, on, disabled) => {
      const b = card.querySelector(`[data-act="${act}"]`);
      b.classList.toggle('on', !!on);
      b.setAttribute('aria-checked', !!on);
      b.disabled = !!disabled;
    };
    set('win-tray', windowPrefs.tray);
    set('win-startup', windowPrefs.startup, !windowPrefs.canStartup);
    const where = isMac() ? 'menu bar' : 'tray';
    card.querySelector('[data-startup-hint]').textContent = !windowPrefs.canStartup ? 'Available in the installed app, not when running from source.'
      : windowPrefs.tray ? `Starts quietly in the ${where}, ready when you are.` : `Opens its window when you sign in to ${isMac() ? 'your Mac' : 'Windows'}.`;
  }

  // Which version this is, and whether a newer one is out
  function updateCard() {
    if (!M.Updates || !M.Updates.enabled()) return '';
    return `<div class="card settings-card" data-update-card>
      <div class="card-h">Updates</div>
      <div class="settings-row"><span data-update-line></span><span data-update-btn></span></div>
    </div>`;
  }

  // Fills in the Updates card in place, so a download's progress doesn't re-draw the page
  function paintUpdate(s) {
    const card = root && root.querySelector('[data-update-card]');
    if (!card) return;
    s = s || M.Updates.status;
    const version = s.current ? `Motion ${esc(s.current)}${s.portable ? ' (portable)' : ''}` : 'Motion';
    card.querySelector('[data-update-line]').innerHTML = `<b>${version}</b> <span class="muted">· ${esc(M.Updates.describe(s))}</span>`;
    const busy = s.state === 'checking' || s.state === 'downloading';
    card.querySelector('[data-update-btn]').innerHTML = s.state === 'ready'
      ? `<button class="btn btn-sm btn-primary" data-act="update-act">${icon('refresh')}Restart and update</button>`
      : s.state === 'available'
        ? `<button class="btn btn-sm btn-primary" data-act="update-act">${icon('download')}Download ${esc(s.version)}</button>`
        : s.state === 'dev' ? '' : `<button class="btn btn-sm" data-act="update-check" ${busy ? 'disabled' : ''}>${icon('refresh')}Check for updates</button>`;
  }

  async function confirmResetProgress() {
    const data = M.Store.get();
    const ok = await UI.confirm({
      title: 'Reset your progress?',
      html: `Your <b>${UI.fmtNum(data.total_pp)} PP</b>, level, streaks and ${data.history.length === 1 ? 'your 1 history entry' : `all ${UI.fmtNum(data.history.length)} history entries`} are cleared here and on your other devices. Your tasks and categories stay.`,
      confirmLabel: 'Reset progress', danger: true
    });
    if (!ok) return;
    M.Store.mutate(d => M.Engine.resetProgress(d), { undoable: true });
    UI.toast({ title: 'Progress reset', body: 'Back to level 0. Undo if that was a slip.', icon: 'refresh', undo: true });
    render();
  }

  function appearanceCard() {
    const mode = window.MotionTheme.get();
    return `<div class="card settings-card">
      <div class="card-h">Appearance</div>
      <div class="settings-row"><span>Theme</span>
        <div class="seg" role="group" aria-label="Theme">
          ${[['system', 'device-desktop', 'Match system'], ['light', 'sun', 'Light'], ['dark', 'moon', 'Dark']].map(([m, ic, label]) =>
            `<button data-act="theme" data-mode="${m}" class="${mode === m ? 'on' : ''}" aria-pressed="${mode === m}">${icon(ic)}${label}</button>`).join('')}
        </div></div>
    </div>`;
  }

  function render() {
    root.innerHTML = `
      <header class="page-head"><h1>Settings</h1><span class="grow"></span></header>
      <div class="page-body settings">
        ${syncCard()}
        ${appearanceCard()}
        <section class="settings-section" data-cats-host></section>
        ${alertsCard()}
        ${connectionsCard()}
        ${windowCard()}
        ${progressCard()}
        ${updateCard()}
      </div>`;
    M.Views.categories.mount(root.querySelector('[data-cats-host]'));
    paintUpdate();
    if (window.api && window.api.windowPrefs) window.api.windowPrefs.get().then(p => { windowPrefs = p; paintWindow(); });
  }

  M.Views = M.Views || {};
  M.Views.settings = { init, render, describeSync, openSignIn };
})();
