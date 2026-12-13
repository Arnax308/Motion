/* ==========================================================================
   TASKS VIEW — Today and All tasks pages: quick add, list/board, actions.
   ========================================================================== */

(function () {
  const M = window.Motion;
  const { Engine, UI, Store } = M;
  const { esc, icon } = UI;

  const GROUP_LABELS = { overdue: 'Overdue', today: 'Today', tomorrow: 'Tomorrow', week: 'This week', later: 'Later' };
  const PAGE_GROUPS = {
    today: ['overdue', 'today', 'tomorrow'],
    all: ['overdue', 'today', 'tomorrow', 'week', 'later']
  };
  const REPEAT_LABELS = { none: 'Repeat', daily: 'Daily', weekly: 'Weekly' };
  const TIMING_LABELS = { early: 'early ×2', ontime: 'on time', late: 'late ×½' };

  let root, groupsEl, filtersEl, chipsEl, titleInput, errorEl;
  let currentPage = 'today';
  let nextUpId = null; // the soonest task due today, flagged on its row
  let qa = null;

  // QUICK ADD STATE
  function activeCategories() {
    return Store.get().categories.filter(c => c.active !== false);
  }

  function resetQuickAdd(keepCategory) {
    const cats = activeCategories();
    const keep = keepCategory && qa && cats.some(c => c.name === qa.category) ? qa.category : null;
    qa = {
      category: keep || (cats[0] ? cats[0].name : ''),
      severity: 'med',
      base: 100,
      due: UI.defaultDue(),
      recurring: 'none',
      note: ''
    };
  }

  function quickTask() {
    return { deadline: qa.due, base_pp: qa.base, severity: qa.severity, category: qa.category };
  }

  // LAYOUT
  function init(pageEl) {
    root = pageEl;
    root.innerHTML = `
      <header class="page-head">
        <h1><span data-title>Today</span><span class="outline" data-left></span></h1><span class="sub" data-sub></span>
        <span class="grow"></span>
        <button class="btn btn-primary" data-new>${icon('plus')}New task<span class="kbd">N</span></button>
      </header>
      <form class="quick" data-quick autocomplete="off">
        <div class="quick-input">${icon('circle-plus')}<input data-qa-title maxlength="200" placeholder="Add a task, then press Enter"></div>
        <div class="quick-chips">
          <button type="button" class="chip" data-chip="category"></button>
          <button type="button" class="chip" data-chip="severity"></button>
          <button type="button" class="chip" data-chip="due"></button>
          <button type="button" class="chip" data-chip="base"></button>
          <button type="button" class="chip" data-chip="repeat"></button>
          <button type="button" class="chip" data-chip="note"></button>
          <span class="quick-est"><small>Up to</small><span data-est></span><button type="submit" class="btn btn-primary btn-sm">Add</button></span>
        </div>
        <div class="quick-error" data-qa-error hidden></div>
      </form>
      <div class="filters" data-filters></div>
      <div data-groups></div>`;

    groupsEl = root.querySelector('[data-groups]');
    filtersEl = root.querySelector('[data-filters]');
    chipsEl = root.querySelector('.quick-chips');
    titleInput = root.querySelector('[data-qa-title]');
    errorEl = root.querySelector('[data-qa-error]');

    resetQuickAdd();
    bindQuickAdd();
    bindList();
    root.querySelector('[data-new]').addEventListener('click', focusQuickAdd);
  }

  function updateChips() {
    const data = Store.get();
    const cat = Engine.findCategory(data, qa.category);
    const sev = Engine.severityOf(qa.severity);
    const chip = name => chipsEl.querySelector(`[data-chip="${name}"]`);

    chip('category').innerHTML = cat
      ? `<span class="dot" style="background:${esc(cat.color)}"></span>${esc(cat.name)} · ${cat.weight}×`
      : `${icon('tag')}No category`;
    chip('category').classList.add('set');
    chip('severity').innerHTML = `${icon('flag-3')}${sev.label} ×${sev.mult}`;
    chip('severity').classList.toggle('set', qa.severity !== 'med');
    chip('due').innerHTML = `${icon('calendar')}${dueChipLabel(qa.due)}`;
    chip('due').classList.add('set');
    chip('base').innerHTML = `${icon('coin')}${UI.fmtNum(qa.base)} base`;
    chip('base').classList.toggle('set', qa.base !== 100);
    chip('repeat').innerHTML = `${icon('repeat')}${REPEAT_LABELS[qa.recurring]}`;
    chip('repeat').classList.toggle('set', qa.recurring !== 'none');
    chip('note').innerHTML = `${icon('notes')}${qa.note ? 'Note added' : 'Note'}`;
    chip('note').classList.toggle('set', !!qa.note);
    root.querySelector('[data-est]').textContent = `+${UI.fmtNum(Engine.maxPp(data, quickTask()))} PP`;
  }

  function dueChipLabel(d) {
    const bucket = Engine.bucketFor(d, new Date());
    const day = bucket === 'today' ? 'Today' : bucket === 'tomorrow' ? 'Tomorrow' : bucket === 'overdue' ? 'Past' : UI.fmtDay(d);
    return `${day}, ${UI.fmtTime(d)}`;
  }

  function bindQuickAdd() {
    chipsEl.addEventListener('click', e => {
      const chip = e.target.closest('[data-chip]');
      if (!chip) return;
      const kind = chip.dataset.chip;

      if (kind === 'category') {
        const items = activeCategories().map(c => ({
          label: c.name, dot: c.color, hint: `${c.weight}×`, active: c.name === qa.category,
          onSelect: () => { qa.category = c.name; updateChips(); }
        }));
        items.push('sep', { label: 'Manage categories', icon: 'settings', onSelect: () => M.App.navigate('settings') });
        UI.menu(chip, items);
      } else if (kind === 'severity') {
        UI.menu(chip, Engine.SEVERITY_ORDER.map(key => ({
          label: Engine.SEVERITY[key].label, icon: 'flag-3', hint: `×${Engine.SEVERITY[key].mult}`, active: key === qa.severity,
          onSelect: () => { qa.severity = key; updateChips(); }
        })));
      } else if (kind === 'due') {
        const picker = UI.whenPicker({ value: qa.due, onChange: d => { qa.due = d; updateChips(); } });
        UI.popover(chip, picker.el, { padded: true, autofocus: false });
      } else if (kind === 'base') {
        const box = UI.el(`<div style="width:240px">
          <div class="popover-title">Base PP</div>
          <input class="input mono" type="number" min="1" max="10000" step="1" value="${qa.base}">
          <div class="when-times" style="margin-top:8px">${[25, 50, 100, 200, 500].map(v => `<button type="button" data-v="${v}" class="${v === qa.base ? 'on' : ''}">${v}</button>`).join('')}</div>
          <p class="field-hint" style="margin-top:8px">Severity, category weight and timing multiply this.</p>
        </div>`);
        const input = box.querySelector('input');
        const set = v => {
          qa.base = Math.min(10000, Math.max(1, parseInt(v, 10) || 1));
          box.querySelectorAll('[data-v]').forEach(b => b.classList.toggle('on', +b.dataset.v === qa.base));
          updateChips();
        };
        input.addEventListener('input', () => set(input.value));
        input.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); UI.closePopover(); titleInput.focus(); } });
        box.querySelectorAll('[data-v]').forEach(b => b.addEventListener('click', () => { input.value = b.dataset.v; set(b.dataset.v); }));
        UI.popover(chip, box, { padded: true });
      } else if (kind === 'repeat') {
        UI.menu(chip, [['none', 'Does not repeat', 'circle-off'], ['daily', 'Every day', 'repeat'], ['weekly', 'Every week', 'calendar-repeat']].map(([v, label, ic]) => ({
          label, icon: ic, active: qa.recurring === v, onSelect: () => { qa.recurring = v; updateChips(); }
        })));
      } else if (kind === 'note') {
        const box = UI.el(`<div style="width:280px"><div class="popover-title">Note</div>
          <textarea class="textarea" rows="3" maxlength="500" placeholder="Chapters 4–7, focus on scheduling"></textarea></div>`);
        const ta = box.querySelector('textarea');
        ta.value = qa.note;
        ta.addEventListener('input', () => { qa.note = ta.value; updateChips(); });
        UI.popover(chip, box, { padded: true });
      }
    });

    titleInput.addEventListener('input', () => { errorEl.hidden = true; });

    // The option chips stay folded away until you start adding a task
    const form = root.querySelector('[data-quick]');
    const setOpen = open => form.classList.toggle('open', open);
    form.addEventListener('focusin', () => setOpen(true));
    form.addEventListener('mousedown', () => setOpen(true));
    document.addEventListener('mousedown', e => {
      if (!form.classList.contains('open') || titleInput.value.trim()) return;
      if (form.contains(e.target) || e.target.closest('.popover, .dialog-overlay')) return;
      setOpen(false);
    });
    titleInput.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !titleInput.value) { setOpen(false); titleInput.blur(); }
    });

    root.querySelector('[data-quick]').addEventListener('submit', e => {
      e.preventDefault();
      const title = titleInput.value.trim();
      if (!title) {
        errorEl.textContent = 'Give the task a name first.';
        errorEl.hidden = false;
        titleInput.focus();
        return;
      }
      const due = new Date(qa.due);
      Store.mutate(d => Engine.addTask(d, {
        title, category: qa.category, severity: qa.severity, base_pp: qa.base,
        deadline: due, recurring: qa.recurring, description: qa.note.trim()
      }), { undoable: true });
      UI.toast({ title: 'Task added', body: `${title} · due ${UI.fmtDay(due)}, ${UI.fmtTime(due)}`, icon: 'plus', undo: true });
      titleInput.value = '';
      resetQuickAdd(true);
      updateChips();
      titleInput.focus();
    });
  }

  function focusQuickAdd() {
    root.querySelector('[data-quick]').classList.add('open');
    titleInput.focus();
    titleInput.scrollIntoView({ block: 'nearest' });
  }

  // RENDERING
  function render(page) {
    if (page) currentPage = page;
    const data = Store.get();
    const now = new Date();
    const filter = M.State.category;

    // Keep the quick-add category valid if categories changed
    if (!activeCategories().some(c => c.name === qa.category)) resetQuickAdd();
    updateChips();

    renderFilters(data);

    const tasks = data.active_tasks
      .filter(t => !filter || t.category === filter)
      .sort((a, b) => new Date(a.deadline) - new Date(b.deadline));
    const groups = {};
    PAGE_GROUPS[currentPage].forEach(g => { groups[g] = []; });
    tasks.forEach(t => {
      const b = Engine.bucketFor(t.deadline, now);
      if (groups[b]) groups[b].push(t);
    });

    const shown = Object.values(groups).reduce((n, g) => n + g.length, 0);
    // On Today, "left" and "up to" cover what's due by tonight, matching the nav badge and the ring
    const dueSet = currentPage === 'today' ? (groups.overdue || []).concat(groups.today || []) : Object.values(groups).flat();
    const onTable = dueSet.reduce((sum, t) => sum + Engine.ppBreakdown(data, t, now).total, 0);
    nextUpId = currentPage === 'today' && groups.today && groups.today[0] ? groups.today[0].id : null;
    root.querySelector('[data-title]').textContent = currentPage === 'today' ? 'Today' : 'All tasks';
    root.querySelector('[data-left]').textContent = dueSet.length ? `${dueSet.length} left` : '';
    root.querySelector('[data-sub]').textContent = [
      currentPage === 'today' ? now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) : `${data.active_tasks.length} active`,
      onTable ? `up to +${UI.fmtNum(onTable)} PP${currentPage === 'today' ? ' today' : ''}` : ''
    ].filter(Boolean).join(' · ');

    if (shown === 0) {
      groupsEl.className = '';
      groupsEl.innerHTML = emptyState(tasks.length, filter);
      const btn = groupsEl.querySelector('[data-goto-all]');
      if (btn) btn.addEventListener('click', () => M.App.navigate('all'));
      return;
    }

    groupsEl.style.removeProperty('--gutter');
    if (M.State.layout === 'board') renderGraph(groups, data, now);
    else renderGroups(groups, data, now);
  }

  function emptyState(totalForFilter, filter) {
    if (currentPage === 'today' && totalForFilter > 0) {
      return `<div class="empty">${icon('mood-smile')}<h3>Nothing due today or tomorrow</h3>
        <p>You have ${totalForFilter} task${totalForFilter === 1 ? '' : 's'} coming up later.</p>
        <button class="btn" data-goto-all>${icon('list-check')}See all tasks</button></div>`;
    }
    return `<div class="empty">${icon('sparkles')}<h3>${filter ? `No ${esc(filter)} tasks` : 'Plan your next win'}</h3>
      <p>Type a task above and press Enter. Finish it early to earn double PP.</p></div>`;
  }

  function renderFilters(data) {
    const counts = {};
    data.active_tasks.forEach(t => { counts[t.category] = (counts[t.category] || 0) + 1; });
    const cats = data.categories.filter(c => c.active !== false || counts[c.name]);
    filtersEl.innerHTML = `<button class="filter ${!M.State.category ? 'on' : ''}" data-cat="">All</button>`
      + cats.map(c => `<button class="filter ${M.State.category === c.name ? 'on' : ''}" data-cat="${esc(c.name)}"><span class="dot" style="background:${esc(c.color)}"></span>${esc(c.name)}</button>`).join('')
      + `<div class="seg push" role="group" aria-label="Layout">
          <button class="${M.State.layout === 'list' ? 'on' : ''}" data-layout="list" title="List">${icon('list')}</button>
          <button class="${M.State.layout === 'board' ? 'on' : ''}" data-layout="board" title="Graph">${icon('git-branch')}</button>
        </div>`;
    filtersEl.querySelectorAll('[data-cat]').forEach(b => b.addEventListener('click', () => M.App.setCategory(b.dataset.cat || null)));
    filtersEl.querySelectorAll('[data-layout]').forEach(b => b.addEventListener('click', () => M.App.setLayout(b.dataset.layout)));
  }

  function groupHeader(key, list, data, now) {
    let sum = '';
    if (key === 'overdue' && list.length) {
      const soonest = Math.min(...list.map(t => Engine.autoMissAt(t).getTime()));
      sum = `auto-missed in ${UI.fmtDuration(soonest - now)}`;
    } else if (list.length) {
      const total = list.reduce((s, t) => s + Engine.ppBreakdown(data, t, now).total, 0);
      sum = `up to +${UI.fmtNum(total)} PP`;
    }
    const plateIcon = { overdue: 'alert-triangle', today: 'sun', tomorrow: 'sunrise', week: 'calendar-week', later: 'calendar' }[key];
    return `<div class="g-head g-${key}"><span class="plate"><span>${icon(plateIcon)}${GROUP_LABELS[key]}</span></span><span class="n">${list.length}</span><span class="sum">${sum}</span></div>`;
  }

  function renderGroups(groups, data, now) {
    groupsEl.className = 'task-groups';
    groupsEl.innerHTML = Object.keys(groups).filter(k => groups[k].length).map(k => `
      <div class="group">${groupHeader(k, groups[k], data, now)}
        ${groups[k].map(t => rowHtml(t, k, data, now)).join('')}
      </div>`).join('');
  }

  // GRAPH: your tasks as a git log. Each category is a branch forked off main,
  // each task a commit on it (bigger node, bigger reward), HEAD marks now.
  const ROW_H = { task: 58, sep: 36, head: 36 };
  const LANE_X0 = 14, LANE_GAP = 22;

  function shortHash(id) {
    let h = 2166136261;
    for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(16).padStart(8, '0').slice(0, 7);
  }

  function branchName(name) {
    return String(name || 'uncategorized').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  }

  function dayLabel(d, now) {
    const key = Engine.dateKey(d);
    const date = d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
    if (key === Engine.dateKey(now)) return `Today · ${date}`;
    if (key === Engine.dateKey(Engine.addDays(now, 1))) return `Tomorrow · ${date}`;
    return date;
  }

  function renderGraph(groups, data, now) {
    const tasks = Object.values(groups).flat().sort((a, b) => new Date(a.deadline) - new Date(b.deadline));
    // Lanes: main, then one per category in order of first appearance
    const lanes = [];
    tasks.forEach(t => { if (!lanes.includes(t.category)) lanes.push(t.category); });
    const laneX = cat => LANE_X0 + (lanes.indexOf(cat) + 1) * LANE_GAP;
    const gutter = LANE_X0 + (lanes.length + 1) * LANE_GAP;

    // Rows top to bottom: overdue commits, HEAD, then a header per day
    const rows = [];
    let headDone = false, lastDay = null;
    tasks.forEach(t => {
      const d = new Date(t.deadline);
      if (d >= now && !headDone) { rows.push({ kind: 'head' }); headDone = true; }
      if (d < now) {
        if (!rows.length) rows.push({ kind: 'sep', label: 'Overdue', late: true });
      } else {
        const key = Engine.dateKey(d);
        if (key !== lastDay) { rows.push({ kind: 'sep', label: dayLabel(d, now) }); lastDay = key; }
      }
      rows.push({ kind: 'task', t, late: d < now });
    });
    if (!headDone) rows.push({ kind: 'head' });
    let y = 0;
    rows.forEach(r => { r.y = y + ROW_H[r.kind] / 2; y += ROW_H[r.kind]; });
    const H = y;

    // Branch lines: fork off main above the first commit, merge back below the last
    const paths = [];
    paths.push(`<line x1="${LANE_X0}" y1="0" x2="${LANE_X0}" y2="${H}" class="gg-main"/>`);
    lanes.forEach(cat => {
      const mine = rows.filter(r => r.kind === 'task' && r.t.category === cat);
      const x = laneX(cat), y0 = mine[0].y, y1 = mine[mine.length - 1].y;
      const c = Engine.findCategory(data, cat);
      const color = c ? esc(c.color) : 'var(--text-3)';
      const bend = 16;
      paths.push(`<path d="M${LANE_X0} ${Math.max(0, y0 - 26)} C${LANE_X0} ${y0 - 26 + bend}, ${x} ${y0 - bend}, ${x} ${y0} L${x} ${y1} C${x} ${y1 + bend}, ${LANE_X0} ${y1 + 26 - bend}, ${LANE_X0} ${Math.min(H, y1 + 26)}" stroke="${color}" class="gg-branch-line"/>`);
    });
    const head = rows.find(r => r.kind === 'head');
    const nowText = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

    groupsEl.className = 'gitgraph';
    groupsEl.style.setProperty('--gutter', `${gutter}px`);
    groupsEl.innerHTML = `
      <svg class="gg-lines" width="${gutter}" height="${H}" aria-hidden="true">${paths.join('')}</svg>
      ${rows.map(r => {
        if (r.kind === 'head') return `<div class="gg-head" style="height:${ROW_H.head}px"><span class="gg-head-tag">HEAD → now</span><span class="gg-head-time">${nowText}</span></div>`;
        if (r.kind === 'sep') return `<div class="gg-sep ${r.late ? 'late' : ''}" style="height:${ROW_H.sep}px">${esc(r.label)}</div>`;
        return graphRowHtml(r.t, data, now, laneX(r.t.category), r.late);
      }).join('')}`;
  }

  function graphRowHtml(task, data, now, x, late) {
    const bucket = Engine.bucketFor(task.deadline, now);
    const due = dueLabel(task, bucket, now);
    const b = Engine.ppBreakdown(data, task, now);
    const cat = Engine.findCategory(data, task.category);
    const color = cat ? esc(cat.color) : 'var(--text-3)';
    const size = { bronze: 12, silver: 14, gold: 17, elite: 20 }[UI.tierOf(b.total)];
    const tags = [];
    if (task.recurring && task.recurring !== 'none') tags.push(`<span class="tag tag-repeat">${task.recurring === 'daily' ? 'DAILY' : 'WEEKLY'}</span>`);
    const src = UI.sourceOf(task);
    if (src) tags.push(`<span class="tag tag-src" title="From ${src.label}">${icon(src.icon)}${src.label.toUpperCase()}</span>`);
    if ((task.severity || 'med') !== 'med') tags.push(sevHtml(task, Engine.severityOf(task.severity)));
    return `<div class="gg-row ${late ? 'late' : ''} ${task.id === nextUpId ? 'next' : ''}" data-id="${esc(task.id)}" style="height:${ROW_H.task}px">
      <button class="check gg-node" style="--c:${color};--x:${x}px;--s:${size}px" data-act="check" aria-label="Complete ${esc(task.title)}" title="Complete">${icon('check')}</button>
      <code class="gg-hash">${shortHash(task.id)}</code>
      <div class="gg-body">
        <div class="gg-title">${esc(task.title)}${task.id === nextUpId ? '<span class="next-up"><span>Next up</span></span>' : ''}</div>
        <div class="gg-meta"><span class="gg-branch" style="--c:${color}">${icon('git-branch')}${esc(branchName(task.category))}</span>${tags.join('')}</div>
      </div>
      ${toolsHtml(task)}
      <span class="due ${due.cls}">${due.text}</span>
      ${ppHtml(task, data, now)}
    </div>`;
  }

  function dueLabel(task, bucket, now) {
    const d = new Date(task.deadline);
    const diff = d - now;
    if (bucket === 'overdue') return { text: `−${UI.fmtDuration(diff)}`, cls: 'late' };
    if (bucket === 'today') return diff <= 2 * 3600 * 1000 ? { text: `in ${UI.fmtDuration(diff)}`, cls: 'soon' } : { text: UI.fmtTime(d), cls: '' };
    if (bucket === 'tomorrow') return { text: UI.fmtTime(d), cls: '' };
    if (bucket === 'week') return { text: `${d.toLocaleDateString('en-US', { weekday: 'short' })} ${UI.fmtTime(d)}`, cls: '' };
    return { text: UI.fmtShortDate(d), cls: '' };
  }

  function metaHtml(task, data) {
    const cat = Engine.findCategory(data, task.category);
    const parts = [cat
      ? `<span><span class="dot" style="background:${esc(cat.color)}"></span><span class="cat-name">${esc(cat.name)}</span></span>`
      : `<span class="uncat" title="This category was deleted"><span class="dot" style="background:var(--text-3)"></span>${esc(task.category || 'Uncategorized')}</span>`];
    if (task.recurring && task.recurring !== 'none') parts.push(`<span class="tag tag-repeat">${task.recurring === 'daily' ? 'DAILY' : 'WEEKLY'}</span>`);
    if (task.rescheduled) parts.push(`<span class="tag tag-resched" title="${esc(task.rescheduled_reason || 'Rescheduled')}">RESCHEDULED</span>`);
    const src = UI.sourceOf(task);
    if (src) parts.push(`<span class="tag tag-src" title="From ${src.label}">${icon(src.icon)}${src.label.toUpperCase()}</span>`);
    if (task.description) parts.push(`<span class="note">${icon('notes')} ${esc(task.description)}</span>`);
    return parts.join('');
  }

  function ppHtml(task, data, now) {
    const b = Engine.ppBreakdown(data, task, now);
    const why = TIMING_LABELS[b.timing] + (b.rescheduled ? ' · ½' : '');
    const tier = b.timing === 'late' ? 'late' : UI.tierOf(b.total);
    const note = b.timing === 'late' || b.rescheduled ? `<small>${why}</small>` : '';
    return `<span class="pp">${UI.ppTag(b.total, { late: tier === 'late' })}${note}</span>
      <button class="pp-info" data-act="why" title="How this is worked out" aria-label="How +${UI.fmtNum(b.total)} PP is worked out">${icon('info-circle')}</button>`;
  }

  // The "i" beside the points: how the number is worked out, and what missing it costs
  function breakdownHtml(task, data, now) {
    const b = Engine.ppBreakdown(data, task, now);
    const tip = b.timing === 'early' ? 'If you finish it now.'
      : b.timing === 'ontime' ? 'Within the last hour: no early bonus.'
        : 'Already late: PP is halved.';
    return `<div class="why">
      <div class="why-h">How “+${UI.fmtNum(b.total)}” is worked out</div>
      <ul class="breakdown">
        ${b.steps.map(s => `<li><span>${esc(s.label)}</span><span>${esc(s.value)}</span></li>`).join('')}
        <li class="total"><span>Total</span><span>${UI.fmtNum(b.total)} PP</span></li>
      </ul>
      <p class="bd-note">${tip} Missing it costs ${Engine.missPenalty(task)} PP.</p>
    </div>`;
  }

  function openWhy(id, anchor) {
    const task = findTask(id);
    if (task) UI.popover(anchor, breakdownHtml(task, Store.get(), new Date()), { padded: true, autofocus: false });
  }

  // Medium is the default, so only other severities get a badge
  function sevHtml(task, sev) {
    const key = task.severity || 'med';
    if (key === 'med') return '<span class="sev sev-none"></span>';
    return `<span class="sev sev-${esc(key)}">${sev.short}${key === 'life_changing' ? ' ×5' : ''}</span>`;
  }

  // The checkbox wears the task's category colour
  function checkHtml(task, data) {
    const cat = Engine.findCategory(data, task.category);
    const color = cat ? esc(cat.color) : 'var(--text-3)';
    return `<button class="check" style="--c:${color}" data-act="check" aria-label="Complete ${esc(task.title)}">${icon('check')}</button>`;
  }

  function toolsHtml(task) {
    const src = UI.sourceLink(task) ? UI.sourceOf(task) : null;
    return `<div class="r-tools">
      <button class="icon-btn ok" data-act="complete" title="Complete">${icon('check')}</button>
      ${src ? `<button class="icon-btn" data-act="open" title="${src.open}" aria-label="${src.open}">${icon('external-link')}</button>` : ''}
      <button class="icon-btn" data-act="reschedule" title="Reschedule">${icon('calendar-repeat')}</button>
      <button class="icon-btn" data-act="defer" title="Defer (no PP change)">${icon('player-pause')}</button>
      <button class="icon-btn" data-act="more" title="More">${icon('dots')}</button>
    </div>`;
  }

  function rowHtml(task, bucket, data, now) {
    const sev = Engine.severityOf(task.severity);
    const due = dueLabel(task, bucket, now);
    return `<div class="row ${bucket === 'overdue' ? 'late' : ''}" data-id="${esc(task.id)}">
      ${checkHtml(task, data)}
      <div class="r-body"><div class="r-title">${esc(task.title)}${task.id === nextUpId ? '<span class="next-up"><span>Next up</span></span>' : ''}</div><div class="r-meta">${metaHtml(task, data)}</div></div>
      ${toolsHtml(task)}
      ${sevHtml(task, sev)}
      <span class="due ${due.cls}">${due.text}</span>
      ${ppHtml(task, data, now)}
    </div>`;
  }

  // ACTIONS
  function bindList() {
    groupsEl.addEventListener('click', e => {
      const item = e.target.closest('[data-id]');
      if (!item) return;
      const id = item.dataset.id;
      const actEl = e.target.closest('[data-act]');
      const act = actEl ? actEl.dataset.act : 'edit';
      if (act === 'check' || act === 'complete') complete(id, item.querySelector('.check'), item);
      else if (act === 'reschedule') openReschedule(id);
      else if (act === 'defer') defer(id);
      else if (act === 'open') openLink(id);
      else if (act === 'more') openMore(id, actEl);
      else if (act === 'why') openWhy(id, actEl);
      else openEdit(id);
    });
  }

  function catchUpNote(res) {
    if (!res.catchUp) return '';
    return ` · ${res.catchUp} skipped repeat${res.catchUp === 1 ? '' : 's'} missed (−${res.catchUpLoss} PP)`;
  }

  function findTask(id) {
    return Store.get().active_tasks.find(t => t.id === id);
  }

  function complete(id, checkEl, itemEl) {
    const task = findTask(id);
    if (!task) return;
    if (itemEl.classList.contains('fx-won')) return; // already on its way out
    const preview = Engine.ppBreakdown(Store.get(), task, new Date());
    const wait = UI.fx.win({
      check: checkEl, item: itemEl, text: `+${UI.fmtNum(preview.total)}`,
      tier: preview.timing === 'late' ? 'late' : UI.tierOf(preview.total),
      getTarget: () => document.querySelector('[data-player] .ring')
    });

    const wasDue = ['overdue', 'today'].includes(Engine.bucketFor(task.deadline, new Date()));
    setTimeout(() => {
      const res = Store.mutate(d => Engine.completeTask(d, id), { undoable: true });
      if (!res) return;
      if (wasDue && UI.fx.dayCleared(Store.get(), new Date())) {
        UI.fx.rain();
        UI.toast({ title: 'Today cleared', body: 'Everything due today is done. Take the win.', icon: 'confetti', tone: 'level', duration: 6000 });
      }
      const why = { early: 'early bonus ×2', ontime: 'on time', late: 'late, halved' }[res.breakdown.timing];
      UI.toast({
        title: `+${UI.fmtNum(res.earned)} PP`,
        body: `${res.task.title} — ${why}${res.respawned ? ' · next one added' : ''}${catchUpNote(res)}`,
        icon: 'check', tone: 'success', undo: true
      });
      if (res.levelAfter > res.levelBefore) M.App.celebrateLevel(res.levelAfter);
    }, wait);
  }

  function defer(id) {
    const res = Store.mutate(d => Engine.deferTask(d, id), { undoable: true });
    if (res) UI.toast({ title: 'Task deferred', body: `${res.task.title} · no PP change${res.respawned ? ' · next one added' : ''}${catchUpNote(res)}`, icon: 'player-pause', tone: 'info', undo: true });
  }

  function miss(id) {
    const task = findTask(id);
    if (!task) return;
    const item = groupsEl.querySelector(`[data-id="${CSS.escape(id)}"]`);
    const wait = UI.fx.lose({
      item, anchor: item && item.querySelector('.pts'), text: `−${Engine.missPenalty(task)}`,
      getTarget: () => document.querySelector('[data-player] .ring')
    });
    setTimeout(() => {
      const res = Store.mutate(d => Engine.missTask(d, id), { undoable: true });
      if (res) UI.toast({ title: `Missed · −${res.loss + res.catchUpLoss} PP`, body: `${res.task.title}${catchUpNote(res)}`, icon: 'x', tone: 'danger', undo: true });
    }, wait);
  }

  function remove(id) {
    const res = Store.mutate(d => Engine.deleteTask(d, id), { undoable: true });
    if (res) UI.toast({ title: 'Task deleted', body: res.title, icon: 'trash', tone: 'danger', undo: true });
  }

  function openLink(id) {
    const task = findTask(id);
    if (!task) return;
    UI.openSource(task).then(ok => {
      if (!ok) UI.toast({ title: 'Couldn’t open that page', body: task.link, icon: 'external-link', tone: 'danger' });
    });
  }

  function openMore(id, anchor) {
    const task = findTask(id);
    if (!task) return;
    const src = UI.sourceLink(task) ? UI.sourceOf(task) : null;
    UI.menu(anchor, [
      ...(src ? [{ label: src.open, icon: 'external-link', onSelect: () => openLink(id) }, 'sep'] : []),
      { label: 'Edit', icon: 'pencil', onSelect: () => openEdit(id) },
      { label: 'Reschedule', icon: 'calendar-repeat', onSelect: () => openReschedule(id) },
      { label: 'Defer', icon: 'player-pause', hint: '±0 PP', onSelect: () => defer(id) },
      { label: 'Mark missed', icon: 'x', hint: `−${Engine.missPenalty(task)} PP`, onSelect: () => miss(id) },
      'sep',
      { label: 'Delete', icon: 'trash', danger: true, onSelect: () => remove(id) }
    ]);
  }

  function openReschedule(id) {
    const task = findTask(id);
    if (!task) return;
    const start = new Date(task.deadline) > new Date() ? new Date(task.deadline) : UI.defaultDue();
    const picker = UI.whenPicker({ value: start });
    const body = UI.el(`<div style="display:flex;flex-direction:column;gap:14px">
      <p class="dialog-text"><b>${esc(task.title)}</b> is due ${UI.fmtDay(task.deadline)}, ${UI.fmtTime(task.deadline)}.
        ${task.rescheduled ? 'It’s already been rescheduled, so its PP stays halved.' : 'Rescheduling halves the PP you’ll earn for it.'}</p>
      <div data-picker></div>
      <div class="field"><label class="field-label" for="resched-reason">Reason (optional)</label>
        <textarea id="resched-reason" autofocus class="textarea" rows="2" maxlength="300" placeholder="Blocked by a dependency"></textarea></div>
    </div>`);
    body.querySelector('[data-picker]').appendChild(picker.el);
    picker.el.style.width = '100%';
    UI.dialog({
      title: 'Reschedule task', icon: 'calendar-repeat', body, width: 420,
      actions: [
        { label: 'Cancel', kind: 'ghost' },
        {
          label: 'Reschedule', kind: 'primary', onClick: () => {
            const when = picker.get();
            const reason = body.querySelector('textarea').value.trim();
            Store.mutate(d => Engine.rescheduleTask(d, id, when, reason), { undoable: true });
            UI.toast({ title: 'Rescheduled', body: `${task.title} · due ${UI.fmtDay(when)}, ${UI.fmtTime(when)}`, icon: 'calendar-repeat', undo: true });
          }
        }
      ]
    });
  }

  function openEdit(id) {
    const task = findTask(id);
    if (!task) return;
    const data = Store.get();
    const cats = data.categories.filter(c => c.active !== false || c.name === task.category);
    const hasCat = cats.some(c => c.name === task.category);
    const body = UI.el(`<div style="display:flex;flex-direction:column;gap:14px">
      <div class="field"><label class="field-label" for="edit-title">Title</label>
        <input id="edit-title" class="input" maxlength="200" value="${esc(task.title)}"><span class="field-error" hidden></span></div>
      <div class="field"><label class="field-label" for="edit-note">Note</label>
        <textarea id="edit-note" class="textarea" rows="2" maxlength="500">${esc(task.description || '')}</textarea></div>
      <div class="field-row">
        <div class="field"><label class="field-label" for="edit-cat">Category</label>
          <select id="edit-cat" class="select">
            ${hasCat ? '' : `<option value="${esc(task.category)}" selected>${esc(task.category || 'Uncategorized')} (deleted)</option>`}
            ${cats.map(c => `<option value="${esc(c.name)}" ${c.name === task.category ? 'selected' : ''}>${esc(c.name)} · ${c.weight}×</option>`).join('')}
          </select></div>
        <div class="field"><label class="field-label" for="edit-base">Base PP</label>
          <input id="edit-base" class="input mono" type="number" min="1" max="10000" value="${parseInt(task.base_pp, 10) || 100}"></div>
      </div>
      <div class="field"><span class="field-label">Severity</span>
        <div class="seg seg-block" data-sev>${Engine.SEVERITY_ORDER.map(k => `<button type="button" data-v="${k}" class="${k === (task.severity || 'med') ? 'on' : ''}">${k === 'life_changing' ? 'Life' : Engine.SEVERITY[k].label} ×${Engine.SEVERITY[k].mult}</button>`).join('')}</div></div>
      <div class="field-row">
        <div class="field"><label class="field-label" for="edit-repeat">Repeat</label>
          <select id="edit-repeat" class="select">
            ${[['none', 'Does not repeat'], ['daily', 'Every day'], ['weekly', 'Every week']].map(([v, l]) => `<option value="${v}" ${v === (task.recurring || 'none') ? 'selected' : ''}>${l}</option>`).join('')}
          </select></div>
        <div class="field"><span class="field-label">Due</span>
          <button type="button" class="btn" data-resched style="justify-content:flex-start">${icon('calendar-repeat')}${UI.fmtDay(task.deadline)}, ${UI.fmtTime(task.deadline)}</button></div>
      </div>
    </div>`);

    let severity = task.severity || 'med';
    body.querySelectorAll('[data-sev] button').forEach(b => b.addEventListener('click', () => {
      severity = b.dataset.v;
      body.querySelectorAll('[data-sev] button').forEach(x => x.classList.toggle('on', x === b));
    }));

    const dlg = UI.dialog({
      title: 'Edit task', icon: 'pencil', body, width: 480,
      actions: [
        { label: 'Delete', kind: 'ghost', icon: 'trash', onClick: () => remove(id) },
        { label: 'Cancel', kind: 'ghost' },
        {
          label: 'Save', kind: 'primary', onClick: () => {
            const title = body.querySelector('#edit-title').value.trim();
            if (!title) {
              const err = body.querySelector('.field-error');
              err.textContent = 'Enter a title.';
              err.hidden = false;
              return false;
            }
            Store.mutate(d => {
              const t = d.active_tasks.find(x => x.id === id);
              if (!t) return null;
              t.title = title;
              t.description = body.querySelector('#edit-note').value.trim();
              t.category = body.querySelector('#edit-cat').value;
              t.base_pp = Math.min(10000, Math.max(1, parseInt(body.querySelector('#edit-base').value, 10) || 1));
              t.severity = severity;
              t.recurring = body.querySelector('#edit-repeat').value;
              return t;
            }, { undoable: true });
            UI.toast({ title: 'Task updated', body: title, icon: 'pencil', undo: true });
          }
        }
      ]
    });
    body.querySelector('[data-resched]').addEventListener('click', () => { dlg.close(); openReschedule(id); });
  }

  M.Views = M.Views || {};
  M.Views.tasks = { init, render, focusQuickAdd };
})();
