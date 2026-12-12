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
    { id: 'categories', label: 'Categories', icon: 'tags' },
    { id: 'settings', label: 'Settings', icon: 'settings' }
  ];
  const TASK_PAGES = ['today', 'all'];

  function readPref(key, fallback) {
    try { return localStorage.getItem(key) || fallback; } catch (e) { return fallback; }
  }

  M.State = {
    page: 'today',
    category: null,
    layout: readPref('motion-layout', 'list'),
    railTaskId: null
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
    renderTopbar();
    renderCurrent();
    if (TASK_PAGES.includes(M.State.page)) renderRail();
  }

  // SIDEBAR
  function renderSidebar() {
    const data = Store.get();
    const now = new Date();
    let dueToday = 0, overdue = 0;
    data.active_tasks.forEach(t => {
      const b = Engine.bucketFor(t.deadline, now);
      if (b === 'overdue') overdue++;
      if (b === 'today' || b === 'overdue') dueToday++;
    });
    const counts = { today: dueToday, all: data.active_tasks.length };

    $('[data-nav]').innerHTML = NAV.map((n, i) => `
      <button class="nav-item ${M.State.page === n.id && !(n.id === 'all' && M.State.category) ? 'on' : ''}" data-page="${n.id}" title="${n.label} (${i + 1})">
        ${icon(n.icon)}<span>${n.label}</span>
        ${counts[n.id] ? `<span class="count ${n.id === 'today' && overdue ? 'hot' : ''}">${counts[n.id]}</span>` : ''}
      </button>`).join('');

    const perCat = {};
    data.active_tasks.forEach(t => { perCat[t.category] = (perCat[t.category] || 0) + 1; });
    $('[data-cats]').innerHTML = data.categories.map(c => `
      <button class="nav-item ${M.State.category === c.name && TASK_PAGES.includes(M.State.page) ? 'on' : ''} ${c.active === false ? 'inactive' : ''}" data-cat="${esc(c.name)}">
        <span class="dot" style="background:${esc(c.color)}"></span><span class="nav-label">${esc(c.name)}</span>
        <span class="count">${perCat[c.name] || 0}</span>
      </button>`).join('');

    renderPlayer(data, now);
  }

  function renderPlayer(data, now) {
    const lp = Engine.levelProgress(data.total_pp);
    const streak = Engine.effectiveStreak(data, now);
    const best = Math.max(data.best_streak || 0, streak);
    const ring = $('[data-player] .ring');
    const pulsing = ring && ring.classList.contains('pulse');
    $('[data-player]').innerHTML = `
      <div class="player-kit" aria-hidden="true"></div>
      <div class="player-body">
        <div class="ring ${pulsing ? 'pulse' : ''}" style="--p:${Math.round(lp.ratio * 100)}" title="${UI.fmtNum(lp.toNext)} PP to level ${lp.level + 1}"><b>${lp.level}</b></div>
        <div class="p-title">${esc(lp.title)}</div>
        <div class="p-sub">${UI.fmtNum(lp.pp)} PP${lp.nextTitle ? ` · ${esc(lp.nextTitle)} at ${lp.nextTitleLevel}` : ''}</div>
        <div class="stats-mini">
          <div title="Current streak">${streak}<small>streak</small></div>
          <div title="Best streak">${best}<small>best</small></div>
        </div>
      </div>`;
  }

  // TOP BAR: this week's scoreline and the LATEST ticker
  function weekResults(data, now) {
    const from = Engine.startOfWeek(now);
    const r = { done: 0, deferred: 0, missed: 0, pp: 0 };
    data.history.forEach(h => {
      if (new Date(h.completion_time) < from) return;
      if (h.status === 'completed') r.done++;
      else if (h.status === 'deferred') r.deferred++;
      else if (h.status === 'missed') r.missed++;
      r.pp += h.pp_earned || 0;
    });
    return r;
  }

  function renderTopbar() {
    const data = Store.get();
    const now = new Date();
    const w = weekResults(data, now);
    $('[data-scoreline]').innerHTML = `
      <span class="score" title="This week: done, deferred, missed">
        <span class="lbl">This week</span>
        <span class="w"><b>${w.done}</b>done</span><span class="sep">·</span>
        <span class="d"><b>${w.deferred}</b>deferred</span><span class="sep">·</span>
        <span class="l"><b>${w.missed}</b>missed</span>
      </span>
      <span class="grow"></span>
      <span class="pp-week">Week PP<b class="${w.pp < 0 ? 'neg' : ''}">${UI.fmtSigned(w.pp)}</b></span>`;

    const items = tickerItems(data, now);
    const ticker = $('[data-ticker]');
    ticker.hidden = !items.length;
    if (!items.length) { ticker.innerHTML = ''; return; }
    const run = items.map(t => `<span class="ticker-item">${t}</span>`).join('');
    // Rewriting the same items would restart the scroll, so only swap when they change
    if (ticker.dataset.run === run) return;
    ticker.dataset.run = run;
    // The run is doubled so the loop is seamless; the copy is hidden from screen readers
    ticker.innerHTML = `<span class="ticker-tag">Latest</span>
      <div class="ticker-track"><div class="ticker-run">${run}<span aria-hidden="true" style="display:contents">${run}</span></div></div>`;
  }

  // Stakes first (what's about to be lost, what's up for grabs), then recent results
  function tickerItems(data, now) {
    const out = [];
    const overdue = data.active_tasks.filter(t => new Date(t.deadline) < now)
      .sort((a, b) => Engine.autoMissAt(a) - Engine.autoMissAt(b))[0];
    if (overdue) out.push(`${esc(overdue.title)} auto-misses in <b class="neg">${UI.fmtDuration(Engine.autoMissAt(overdue) - now)}</b>`);
    const biggest = data.active_tasks
      .map(t => ({ t, pp: Engine.ppBreakdown(data, t, now).total }))
      .filter(x => new Date(x.t.deadline) >= now)
      .sort((a, b) => b.pp - a.pp)[0];
    if (biggest) out.push(`Biggest on the table: ${esc(biggest.t.title)} · <b class="pos">+${UI.fmtNum(biggest.pp)}</b>`);
    const streak = Engine.effectiveStreak(data, now);
    if (streak) out.push(`Streak alive: <b>${streak} day${streak === 1 ? '' : 's'}</b>`);

    // Recent results, with repeats of the same task and outcome folded into one line
    const seen = new Map();
    data.history.slice()
      .sort((a, b) => new Date(b.completion_time) - new Date(a.completion_time))
      .slice(0, 12)
      .forEach(h => {
        const key = h.title + '|' + h.status;
        const g = seen.get(key) || { h, n: 0, pp: 0 };
        g.n++; g.pp += h.pp_earned || 0;
        seen.set(key, g);
      });
    [...seen.values()].slice(0, 3).forEach(({ h, n, pp }) => {
      const times = n > 1 ? `${n}× ` : '';
      if (h.status === 'completed') out.push(`<b class="pos">${UI.fmtSigned(pp)}</b> ${times}${esc(h.title)} done`);
      else if (h.status === 'missed') out.push(`<b class="neg">${UI.fmtSigned(pp)}</b> ${times}${esc(h.title)} missed`);
      else if (h.status === 'deferred') out.push(`${times}${esc(h.title)} deferred`);
    });
    return out;
  }

  function renderSyncPill() {
    const d = M.Views.settings.describeSync(M.Sync.status());
    $('[data-sync-pill]').innerHTML = `<span class="sync-dot ${d.tone}"></span><span>${esc(d.label)}</span>`;
  }

  function renderThemeSwitch() {
    const mode = window.MotionTheme.get();
    $('[data-theme-switch]').innerHTML = `<span>Theme</span><div class="seg" role="group" aria-label="Theme">
      ${[['system', 'device-desktop', 'Match system'], ['light', 'sun', 'Light'], ['dark', 'moon', 'Dark']].map(([m, ic, label]) =>
        `<button data-mode="${m}" class="${mode === m ? 'on' : ''}" title="${label}" aria-label="${label}">${icon(ic)}</button>`).join('')}
    </div>`;
  }

  // RIGHT RAIL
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
    const weekStart = Engine.startOfWeek(now);
    const days = [];
    for (let i = 0; i < 7; i++) {
      const d = Engine.addDays(weekStart, i);
      const key = Engine.dateKey(d);
      days.push({ d, key, agg: daily[key], now: key === todayKey });
    }
    const top = Math.max(1, ...days.map(x => Math.abs(x.agg ? x.agg.pp : 0)));
    const bars = days.map((x, i) => {
      const pp = x.agg ? x.agg.pp : 0;
      const h = pp ? Math.max(4, Math.round(Math.abs(pp) / top * 56)) : 3;
      const tip = `${UI.fmtDay(x.d)}: ${x.agg ? `${x.agg.completed} done, ${x.agg.missed} missed, ${UI.fmtSigned(pp)} PP` : 'nothing yet'}`;
      return `<div class="${x.now ? 'now' : ''}" title="${tip}"><i class="${!pp ? 'nil' : pp < 0 ? 'neg' : ''}" style="height:${h}px"></i>${'MTWTFSS'[i]}</div>`;
    }).join('');
    const w = weekResults(data, now);
    const played = w.done + w.deferred + w.missed;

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

    const lp = Engine.levelProgress(data.total_pp);

    $('.rail').innerHTML = `
      <div class="card level-card">
        <div class="kit" aria-hidden="true"></div>
        <div class="in">
          <div class="badge" title="Level ${lp.level}">${lp.level}</div>
          <div class="big">${UI.fmtNum(lp.pp)}<small>PP</small></div>
          <div class="title">${esc(lp.title)}</div>
          <div class="xp" title="${UI.fmtNum(lp.pp - lp.start)} / ${UI.fmtNum(lp.next - lp.start)} PP this level"><div style="width:${Math.round(lp.ratio * 100)}%"></div></div>
          <div class="xp-row"><span>${UI.fmtNum(lp.toNext)} PP to level ${lp.level + 1}</span>${lp.nextTitle ? `<span>${esc(lp.nextTitle)} at ${lp.nextTitleLevel}</span>` : ''}</div>
        </div>
      </div>
      <div class="tiles-2">
        <div class="card tile" style="--c:var(--pitch)">
          <div class="card-h">Today${icon('target')}</div>
          <div class="big-ring" style="--p:${pct}"><div>${done}/${total}<small>done</small></div></div>
          <div class="today-kv"><span>Earned<b class="${net < 0 ? 'neg' : 'gold'}">${UI.fmtSigned(net)}</b></span><span style="text-align:right">On table<b>+${UI.fmtNum(onTable)}</b></span></div>
        </div>
        <div class="card tile" style="--c:var(--tang)">
          <div class="card-h">Streak${icon('flame')}</div>
          <div class="streak-v">${streak}<small>day${streak === 1 ? '' : 's'}</small></div>
          <div class="streak-days" title="The last seven days">${last7.join('')}</div>
          <div class="streak-note">${streakNote}</div>
          <div class="streak-note">Best ${best}</div>
        </div>
      </div>
      <div class="card tile" style="--c:var(--cyan)">
        <div class="card-h">This week<button class="link" data-goto="stats">Stats</button></div>
        <div class="week-bars">${bars}</div>
        <div class="wdl"><span class="w"><b>${w.done}</b>Done</span><span class="d"><b>${w.deferred}</b>Deferred</span><span class="l"><b>${w.missed}</b>Missed</span></div>
        <div class="split">${played ? `<i style="flex:${w.done};background:var(--pitch)"></i><i style="flex:${w.deferred};background:var(--flood)"></i><i style="flex:${w.missed};background:var(--derby)"></i>` : ''}</div>
      </div>
      ${breakdownCard(data, now)}`;
  }

  function breakdownCard(data, now) {
    let task = data.active_tasks.find(t => t.id === M.State.railTaskId);
    if (!task) {
      task = data.active_tasks.slice().sort((a, b) => new Date(a.deadline) - new Date(b.deadline))
        .find(t => new Date(t.deadline) >= now) || data.active_tasks[0];
    }
    if (!task) {
      return `<div class="card tile" style="--c:var(--violet)"><div class="card-h">How PP works</div>
        <ul class="breakdown">
          <li><span>Base PP you set</span><span>100</span></li>
          <li><span>Done 1h+ early / late</span><span>×2 / ×½</span></li>
          <li><span>Severity</span><span>×0.5 – ×5</span></li>
          <li><span>Category weight</span><span>×0.5 – ×3</span></li>
          <li><span>Rescheduled</span><span>×½</span></li>
        </ul></div>`;
    }
    const b = Engine.ppBreakdown(data, task, now);
    const tip = b.timing === 'early' ? 'If you finish it now.'
      : b.timing === 'ontime' ? 'Within the last hour: no early bonus.'
        : 'Already late: PP is halved.';
    return `<div class="card tile" style="--c:var(--violet)">
      <div class="card-h">How “+${UI.fmtNum(b.total)}” is worked out</div>
      <div class="breakdown-title" title="${esc(task.title)}">${esc(task.title)}</div>
      <ul class="breakdown">
        ${b.steps.map(s => `<li><span>${esc(s.label)}</span><span>${esc(s.value)}</span></li>`).join('')}
        <li class="total"><span>Total</span><span>${UI.fmtNum(b.total)} PP</span></li>
      </ul>
      <p class="bd-note">${tip} Missing it costs ${Engine.missPenalty(task)} PP.</p>
    </div>`;
  }

  function celebrateLevel(level) {
    UI.toast({
      title: `Level ${level} — ${Engine.titleFor(level)}`,
      body: `You crossed ${UI.fmtNum((level - 1) * Engine.LEVEL_SIZE)} PP`,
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
      const cat = e.target.closest('[data-cat]');
      const mode = e.target.closest('[data-mode]');
      if (page) {
        M.State.category = null;
        navigate(page.dataset.page);
      } else if (cat) {
        setCategory(M.State.category === cat.dataset.cat && TASK_PAGES.includes(M.State.page) ? null : cat.dataset.cat);
      } else if (mode) {
        window.MotionTheme.set(mode.dataset.mode);
        renderThemeSwitch();
      } else if (e.target.closest('[data-add-cat]')) {
        M.Views.categories.openEditor(null);
      }
    });

    $('.rail').addEventListener('click', e => {
      const go = e.target.closest('[data-goto]');
      if (go) navigate(go.dataset.goto);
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
      } else if (/^[1-6]$/.test(e.key)) {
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
    M.Views.categories.init($('#page-categories'));
    bindShell();
    M.Views.settings.init($('#page-settings'));
    renderThemeSwitch();
    Store.subscribe(() => renderAll());
    M.Sync.onStatus(renderSyncPill);
    renderSyncPill();

    navigate('today');
    // Pull the other device's changes first so the auto-miss doesn't fight them
    await M.Sync.start(5000);
    M.Lifecycle.runAutoMiss();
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
