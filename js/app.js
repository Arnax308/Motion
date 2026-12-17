/* ==========================================================================
   MOTION APP — routing, sidebar, right rail, shortcuts and timers.
   ========================================================================== */

(function () {
  const M = window.Motion;
  const { Engine, UI, Store } = M;
  const { esc, icon } = UI;

  const NAV = [
    { id: 'today', label: 'Today', icon: 'sun' },
    { id: 'all', label: 'All tasks', icon: 'list-check' },
    { id: 'history', label: 'History', icon: 'history' },
    { id: 'stats', label: 'Stats', icon: 'chart-dots-3' },
    { id: 'settings', label: 'Settings', icon: 'settings' }
  ];
  const TASK_PAGES = ['today', 'all'];

  function readPref(key, fallback) {
    try { return localStorage.getItem(key) || fallback; } catch (e) { return fallback; }
  }

  M.State = {
    page: 'today',
    category: null,
    layout: (v => (v === 'board' || v === 'sky' ? 'orbit' : ['list', 'orbit'].includes(v) ? v : 'list'))(readPref('motion-layout', 'list'))
  };

  const $ = sel => document.querySelector(sel);

  // ROUTING
  function navigate(page) {
    if (!NAV.some(n => n.id === page)) return;
    UI.closePopover();
    M.State.page = page;
    const section = TASK_PAGES.includes(page) ? 'tasks' : page;
    document.querySelectorAll('.page').forEach(p => p.classList.toggle('on', p.id === `page-${section}`));
    $('.app').classList.toggle('no-rail', !TASK_PAGES.includes(page));
    $('.main').scrollTop = 0;
    renderAll();
  }

  function setCategory(name) {
    M.State.category = name || null;
    if (!TASK_PAGES.includes(M.State.page)) navigate('all');
    else renderAll();
  }

  function setLayout(layout) {
    M.State.layout = layout;
    try { localStorage.setItem('motion-layout', layout); } catch (e) { /* not persisted */ }
    renderCurrent();
  }

  function renderCurrent() {
    const page = M.State.page;
    if (TASK_PAGES.includes(page)) M.Views.tasks.render(page);
    else M.Views[page].render();
  }

  function renderAll() {
    renderSidebar();
    renderCurrent();
    if (TASK_PAGES.includes(M.State.page)) renderRail();
  }

  // SIDEBAR — folds down to an icon rail; the choice is remembered
  function applySidebar(collapsed) {
    $('.app').classList.toggle('side-collapsed', collapsed);
    const btn = $('[data-side-toggle]');
    const label = collapsed ? 'Expand sidebar' : 'Collapse sidebar';
    btn.setAttribute('aria-label', label);
    btn.title = `${label} ([)`;
    btn.innerHTML = icon(collapsed ? 'layout-sidebar-left-expand' : 'layout-sidebar-left-collapse');
  }

  function toggleSidebar() {
    const collapsed = !$('.app').classList.contains('side-collapsed');
    try { localStorage.setItem('motion-sidebar', collapsed ? 'collapsed' : 'open'); } catch (e) { /* not persisted */ }
    applySidebar(collapsed);
  }

  function renderSidebar() {
    const data = Store.get();
    const now = new Date();
    let dueToday = 0, overdue = 0;
    data.active_tasks.forEach(t => {
      const b = Engine.bucketFor(t.deadline, now);
      if (b === 'overdue') overdue++;
      if (b === 'today' || b === 'overdue') dueToday++;
    });
    // Only Today carries a count: it's the one number worth glancing at
    const counts = { today: dueToday };

    $('[data-nav]').innerHTML = NAV.map((n, i) => `
      <button class="nav-item ${M.State.page === n.id && !(n.id === 'all' && M.State.category) ? 'on' : ''}" data-page="${n.id}" title="${n.label} (${i + 1})">
        ${icon(n.icon)}<span>${n.label}</span>
        ${counts[n.id] ? `<span class="count ${n.id === 'today' && overdue ? 'hot' : ''}">${counts[n.id]}</span>` : ''}
      </button>`).join('');

    renderPlayer(data);
  }

  function renderPlayer(data) {
    const lp = Engine.levelProgress(data.total_pp);
    const ring = $('[data-player] .ring');
    const pulsing = ring && ring.classList.contains('pulse');
    $('[data-player]').innerHTML = `
      <div class="player-kit" aria-hidden="true"></div>
      <div class="player-body">
        <div class="ring ${pulsing ? 'pulse' : ''}" style="--p:${Math.round(lp.ratio * 100)}" title="${UI.fmtNum(lp.toNext)} PP to level ${lp.nextLevel}"><b>${lp.level}</b></div>
        <div class="player-text">
          <div class="p-title">${esc(lp.title)}</div>
          <div class="p-sub" data-player-pp>${UI.fmtNum(lp.pp)} PP</div>
        </div>
      </div>`;
  }

  function renderSyncPill() {
    const d = M.Views.settings.describeSync(M.Sync.status());
    $('[data-sync-pill]').innerHTML = `<span class="sync-dot ${d.tone}"></span><span>${esc(d.label)}</span>`;
  }

  // RIGHT RAIL
  let orb = null;
  function renderRail() {
    const data = Store.get();
    const now = new Date();
    const todayKey = Engine.dateKey(now);
    const todayHist = data.history.filter(h => Engine.dateKey(h.completion_time) === todayKey);
    const done = todayHist.filter(h => h.status === 'completed').length;
    const remaining = data.active_tasks.filter(t => ['overdue', 'today'].includes(Engine.bucketFor(t.deadline, now)));
    const missedToday = todayHist.filter(h => h.status === 'missed').length;
    const total = done + missedToday + remaining.length;
    const pct = total ? Math.round(done / total * 100) : 0;
    const net = todayHist.reduce((s, h) => s + (h.pp_earned || 0), 0);
    const onTable = remaining.reduce((s, t) => s + Engine.ppBreakdown(data, t, now).total, 0);

    const daily = Engine.dailyAggregate(data.history);
    const streak = Engine.effectiveStreak(data, now);
    const best = Math.max(data.best_streak || 0, streak);
    // Last seven days, oldest first: filled when you finished something that day
    const last7 = [];
    for (let i = 6; i >= 0; i--) {
      const key = Engine.dateKey(Engine.addDays(now, -i));
      last7.push(`<i class="${daily[key] && daily[key].completed ? 'on' : ''} ${i === 0 ? 'now' : ''}"></i>`);
    }
    const streakNote = !streak ? 'Finish a task to start one'
      : data.last_completion_date === todayKey ? 'Today’s covered' : 'Finish one today to keep it';

    // The Today card holds the shape; it's built once so its spin and fill survive re-renders
    const rail = $('.rail');
    if (!rail.querySelector('[data-orb]')) {
      rail.innerHTML = `<div class="card tile orb-card">
          <div class="card-h">Today${icon('target')}</div>
          <div class="orb-host" data-orb title="Drag to spin"></div>
          <div data-orb-stats></div>
        </div>
        <div data-rail-rest></div>`;
      orb = M.Orb.create(rail.querySelector('[data-orb]'));
    }
    orb.set(done, total);
    const left = remaining.length;
    const note = !total ? 'Nothing due today. Spin it anyway.'
      : !left ? (missedToday ? 'Done for today, with a miss or two.' : 'Whole. Everything due today is done.')
        : `${left} to go. Finish them all to complete the shape.`;
    rail.querySelector('[data-orb-stats]').innerHTML = `
      <div class="orb-count"><b>${done}</b><span>/ ${total} done</span><span class="orb-pct">${pct}%</span></div>
      <p class="orb-note">${note}</p>
      <div class="today-kv"><span>Earned<b class="${net < 0 ? 'neg' : 'gold'}">${UI.fmtSigned(net)}</b></span><span style="text-align:right">On table<b>+${UI.fmtNum(onTable)}</b></span></div>`;

    rail.querySelector('[data-rail-rest]').innerHTML = `
        <div class="card tile" style="--c:var(--tang)">
          <div class="card-h">Streak${icon('flame')}</div>
          <div class="streak-v">${streak}<small>day${streak === 1 ? '' : 's'}</small></div>
          <div class="streak-days" title="The last seven days">${last7.join('')}</div>
          <div class="streak-note">${streakNote}</div>
          <div class="streak-note">Best ${best}</div>
        </div>`;
  }

  function celebrateLevel(level) {
    UI.toast({
      title: `Level ${level} — ${Engine.titleFor(level)}`,
      body: level > 1 ? `You crossed ${UI.fmtNum(Engine.levelStart(level))} PP` : 'Your first PP is in',
      icon: 'arrow-big-up-lines', tone: 'level', duration: 7000
    });
    const ring = $('[data-player] .ring');
    if (ring) {
      ring.classList.add('pulse');
      setTimeout(() => { const r = $('[data-player] .ring'); if (r) r.classList.remove('pulse'); }, 2600);
    }
  }

  // EVENTS
  function bindShell() {
    $('.side').addEventListener('click', e => {
      const page = e.target.closest('[data-page]');
      if (page) {
        M.State.category = null;
        navigate(page.dataset.page);
      } else if (e.target.closest('[data-side-toggle]')) toggleSidebar();
    });

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        if (UI.closeTop()) e.preventDefault();
        else if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
        return;
      }
      const target = e.target;
      const typing = target.closest && target.closest('input, textarea, select, [contenteditable="true"]');
      if (typing || UI.isLayerOpen() || e.altKey) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        if (Store.undo()) UI.toast({ title: 'Undone', icon: 'arrow-back-up', tone: 'info', duration: 2000 });
        else UI.toast({ title: 'Nothing to undo', icon: 'arrow-back-up', tone: 'info', duration: 2000 });
        return;
      }
      if (e.ctrlKey || e.metaKey) return;

      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        if (!TASK_PAGES.includes(M.State.page)) navigate('today');
        M.Views.tasks.focusQuickAdd();
      } else if (e.key === '/') {
        e.preventDefault();
        if (M.State.page !== 'history') navigate('history');
        M.Views.history.focusSearch();
      } else if (e.key === '[') {
        toggleSidebar();
      } else if (/^[1-5]$/.test(e.key)) {
        M.State.category = null;
        navigate(NAV[+e.key - 1].id);
      }
    });
  }

  // INIT
  async function init() {
    await Store.load();
    M.Views.tasks.init($('#page-tasks'));
    M.Views.history.init($('#page-history'));
    M.Views.stats.init($('#page-stats'));
    bindShell();
    UI.fx.bindPress();
    applySidebar(readPref('motion-sidebar', 'open') === 'collapsed');
    M.Views.settings.init($('#page-settings'));
    Store.subscribe(() => renderAll());
    M.Sync.onStatus(renderSyncPill);
    renderSyncPill();

    navigate('today');
    // Pull the other device's changes first so the auto-miss doesn't fight them
    await M.Sync.start(5000);
    M.Lifecycle.runAutoMiss();
    // Offer an account once, the first time Motion opens with sync set up and nobody signed in
    if (await M.Sync.shouldPrompt()) {
      M.Sync.promptShown();
      M.Views.settings.openSignIn('sign-in');
    }
    // Today's DSA revision task from Recall (desktop only; does nothing if Recall isn't running)
    if (M.Recall) M.Recall.start();
    // Password rotations from Valtr and assignments from Google Classroom (desktop only)
    if (M.Sources) M.Sources.start();

    // Keep relative times fresh and catch tasks that pass the auto-miss window
    setInterval(() => {
      if (M.Lifecycle.runAutoMiss()) return;
      if (!UI.isLayerOpen()) renderAll();
    }, 60 * 1000);
  }

  M.App = { navigate, setCategory, setLayout, renderRail, celebrateLevel };
  document.addEventListener('DOMContentLoaded', init);
})();
