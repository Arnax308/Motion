/* ==========================================================================
   SETTINGS VIEW — sync status, on the phone alert preferences, on the laptop the
   connections to your other apps.
   ========================================================================== */

(function () {
  const M = window.Motion;
  const { UI, Platform } = M;
  const { esc, icon } = UI;

  const LEAD_OPTIONS = [[0, 'Off'], [15, '15 minutes before'], [30, '30 minutes before'], [60, '1 hour before'], [120, '2 hours before']];

  let root;
  let classroom = null; // last status from main.js
  let classroomBusy = false;

  function init(pageEl) {
    root = pageEl;
    root.addEventListener('click', e => {
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      if (btn.dataset.act === 'theme') {
        window.MotionTheme.set(btn.dataset.mode);
        render();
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

  function connectionsCard() {
    if (!M.Sources || !M.Sources.available()) return '';
    const st = M.Sources.status();
    const r = M.Recall ? M.Recall.status() : null;
    const v = st.valtr;
    const c = classroom || { configured: false, signedIn: false };
    const cs = st.classroom;
    const recallLine = r ? (r.needed ? `${esc(r.title)}${r.finished ? ' · done' : ''}` : 'Nothing to revise today')
      : 'Not running (start Recall to get revision tasks)';
    const valtrLine = !v.at ? 'Checking…' : !v.found ? 'No rotation dates yet: open Cipher once and it writes them'
      : v.count ? `${v.count} password${v.count === 1 ? '' : 's'} due for rotation within ${M.ValtrCore.LEAD_DAYS} days` : `No password is due for rotation in the next ${M.ValtrCore.LEAD_DAYS} days`;
    let classroomBody;
    if (!c.configured) {
      classroomBody = `<div class="settings-row"><span>${icon('school')} Google Classroom</span>
          <button class="btn btn-sm" data-act="classroom-pick" ${classroomBusy ? 'disabled' : ''}>${icon('file-upload')}Choose OAuth client…</button></div>
        <p class="field-hint">Motion signs in with your own Google Cloud OAuth client (type <b>Desktop app</b>, with the Classroom API turned on in its project). Download its JSON from Google Cloud › Credentials and choose it here.</p>`;
    } else if (!c.signedIn) {
      classroomBody = `<div class="settings-row"><span>${icon('school')} Google Classroom</span>
          <span class="grow"></span>
          <button class="btn btn-sm" data-act="classroom-pick" ${classroomBusy ? 'disabled' : ''}>Change client…</button>
          <button class="btn btn-sm btn-primary" data-act="classroom-sign-in" ${classroomBusy ? 'disabled' : ''}>${icon('brand-google')}${c.signingIn || classroomBusy ? 'Waiting for the browser…' : 'Sign in'}</button></div>
        <p class="field-hint">Opens Google in your browser. Motion asks for read-only access to your classes and your own coursework.</p>`;
    } else {
      classroomBody = `<div class="settings-row"><span>${icon('school')} Google Classroom</span>
          <span class="grow"></span>
          <button class="btn btn-sm" data-act="classroom-refresh" ${classroomBusy ? 'disabled' : ''}>${icon('refresh')}Check now</button>
          <button class="btn btn-sm" data-act="classroom-sign-out" ${classroomBusy ? 'disabled' : ''}>Sign out</button></div>
        <p class="field-hint">${cs.at ? `${cs.courses} class${cs.courses === 1 ? '' : 'es'} you’re a student in · ${cs.count} assignment${cs.count === 1 ? '' : 's'} due in the next ${M.ClassroomCore.LOOKAHEAD_DAYS} days · checked ${ago(cs.at)}` : 'Checking…'}.
          Classes you teach or TA are skipped. Turning an assignment in completes its task.</p>`;
    }
    const err = c.error || cs.error;
    return `<div class="card settings-card">
      <div class="card-h">Connections</div>
      <div class="settings-row"><span>${icon('brain')} Recall</span><span class="muted conn-state">${recallLine}</span></div>
      <div class="settings-row"><span>${icon('key')} Cipher</span><span class="muted conn-state">${valtrLine}</span></div>
      <p class="field-hint">Cipher shares only site names and rotation dates, never usernames or passwords. Task titles sync to your phone through Firebase.</p>
      ${classroomBody}
      ${err ? `<p class="field-error">${esc(err)}</p>` : ''}
    </div>`;
  }

  const describeSync = s => M.Sync.describe(s);

  function syncCard() {
    const s = M.Sync.status();
    const d = describeSync(s);
    if (s.state === 'off') {
      return `<div class="card settings-card">
        <div class="card-h">Sync</div>
        <p class="dialog-text">Sync isn’t set up on this device. Add your Firebase project and sync key to <code>js/sync-config.js</code> (the README explains how), then restart Motion.</p>
      </div>`;
    }
    const data = M.Store.get();
    return `<div class="card settings-card">
      <div class="card-h">Sync<button class="btn btn-sm" data-act="sync-now">${icon('refresh')}Sync now</button></div>
      <div class="sync-state"><span class="sync-dot ${d.tone}"></span>${esc(d.label)}</div>
      ${s.state === 'error' ? `<p class="field-error">${esc(s.error)}</p>` : ''}
      <p class="field-hint">Your laptop and phone share data through Firebase. Each keeps a full copy and works offline; changes sync whenever both get online.
        ${data.sync.dirty.length ? ` ${data.sync.dirty.length} change${data.sync.dirty.length === 1 ? '' : 's'} waiting to upload.` : ''}</p>
      <p class="field-hint">This device: <code>${esc(data.sync.device_id)}</code></p>
    </div>`;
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
        ${appearanceCard()}
        <section class="settings-section" data-cats-host></section>
        ${syncCard()}
        ${alertsCard()}
        ${connectionsCard()}
      </div>`;
    M.Views.categories.mount(root.querySelector('[data-cats-host]'));
  }

  M.Views = M.Views || {};
  M.Views.settings = { init, render, describeSync };
})();
