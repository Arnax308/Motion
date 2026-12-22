/* ==========================================================================
   MOTION APP — routing, sidebar, right rail, shortcuts and timers.
   ========================================================================== */

(function () {
  const M = window.Motion;
  const { Engine, UI, Store } = M;
  const { esc, icon } = UI;

  const NAV = [
    { id: 'tasks', label: 'Tasks', icon: 'list-check' },
    { id: 'history', label: 'History', icon: 'history' },
    { id: 'stats', label: 'Stats', icon: 'chart-dots-3' },
    { id: 'settings', label: 'Settings', icon: 'settings' }
  ];
  const TASK_PAGES = ['tasks'];
  // Today and All tasks became one page; old links still land on it
  const PAGE_ALIASES = { today: 'tasks', all: 'tasks' };

  function readPref(key, fallback) {
    try { return localStorage.getItem(key) || fallback; } catch (e) { return fallback; }
  }

  M.State = {
    page: 'tasks',
    category: null,
    layout: (v => (v === 'board' || v === 'sky' ? 'orbit' : ['list', 'orbit'].includes(v) ? v : 'list'))(readPref('motion-layout', 'list'))
  };

  const $ = sel => document.querySelector(sel);

  // ROUTING
  function navigate(page) {
    page = PAGE_ALIASES[page] || page;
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
    if (!TASK_PAGES.includes(M.State.page)) navigate('tasks');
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
    // Only Tasks carries a count, of what's due today: the one number worth glancing at
    const counts = { tasks: dueToday };

    $('[data-nav]').innerHTML = NAV.map((n, i) => `
      <button class="nav-item ${M.State.page === n.id ? 'on' : ''}" data-page="${n.id}" title="${n.label} (${i + 1})">
        ${icon(n.icon)}<span>${n.label}</span>
        ${counts[n.id] ? `<span class="count ${n.id === 'tasks' && overdue ? 'hot' : ''}" title="${counts[n.id]} due today">${counts[n.id]}</span>` : ''}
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
      } else if (/^[1-9]$/.test(e.key) && NAV[+e.key - 1]) {
        M.State.category = null;
        navigate(NAV[+e.key - 1].id);
      }
    });
  }

  // FIRST-RUN TOUR
  function tourSteps() {
    const E = Engine;
    const quick = () => $('[data-quick]');
    const openQuick = open => { const f = quick(); if (f) f.classList.toggle('open', open); };
    const T = M.Tour;
    return [
      { art: T.art.welcome(), title: 'Welcome to Motion', text: 'Motion turns your to-do list into a game. Finish tasks to earn points (PP), climb levels, and keep a streak alive. Here’s how it works, in about a minute.', before: () => { navigate('tasks'); openQuick(false); } },
      ...T.ppSteps().map(s => Object.assign(s, { before: () => openQuick(false) })),
      { target: '[data-quick]', icon: 'circle-plus', title: 'Add a task', html: '<p>Type what needs doing and press <b>Enter</b>. The chips underneath set its category, priority, due time, base PP, how it repeats, and a note. You’ll see what it can earn before you add it.</p>', before: () => openQuick(true) },
      { target: '#page-tasks .task-groups > .group', icon: 'layout-list', tone: 'flood', title: 'All your tasks, one list', html: '<p>Overdue, today, tomorrow, this week and later. <b>Click a task</b> to open it and read its note, when it repeats and what it’s worth. Click a section’s label to fold it away.</p>', before: () => openQuick(false) },
      { target: '[data-page="history"]', icon: 'history', tone: 'violet', title: 'History and undo', html: `<p>Everything you complete, miss or defer is logged here. Ticked something by mistake? <b>Undo anything from the last ${E.UNDO_DAYS} days</b> and the task goes back on your list.</p>` },
      { target: '[data-page="stats"]', icon: 'chart-dots-3', tone: 'pitch', title: 'Stats', text: 'Your PP by day, completion rate, best days, and how each category is going.' },
      { target: '[data-page="settings"]', icon: 'settings', tone: 'gold', title: 'Settings', text: (M.Sync.status().state === 'off' ? 'Set' : 'Sync with your phone, set') + ' category weights, keep Motion running in the background or start it when you sign in, connect your other apps, and replay this tour.' },
      { art: T.art.done(), tone: 'pink', title: 'You’re all set', html: '<p>Add your first task, and try finishing it a day early for the bonus. Good luck!</p>' }
    ];
  }

  async function startTour(force) {
    if (force) await M.Tour.start(tourSteps());
    else await M.Tour.startIfNew(tourSteps());
    const f = $('[data-quick]');
    if (f) f.classList.remove('open');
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
    // The tour, the first time Motion opens, then the offer of an account
    await startTour(false);
    // Offer an account once, the first time Motion opens with sync set up and nobody signed in
    if (await M.Sync.shouldPrompt()) {
      M.Sync.promptShown();
      M.Views.settings.openSignIn('sign-in');
    }
    // New versions from GitHub (installed copies update themselves)
    M.Updates.init();
    // "Add a task" from the tray icon
    if (window.api && window.api.onQuickAdd) window.api.onQuickAdd(() => { navigate('tasks'); M.Views.tasks.focusQuickAdd(); });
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

  M.App = { navigate, setCategory, setLayout, renderRail, celebrateLevel, startTour: () => startTour(true) };
  document.addEventListener('DOMContentLoaded', init);
})();
