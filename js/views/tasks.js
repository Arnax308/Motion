/* ==========================================================================
   TASKS VIEW — Today and All tasks pages: quick add, list / orbit / sky, actions.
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
      dropCosmos();
      groupsEl.className = '';
      groupsEl.innerHTML = emptyState(tasks.length, filter);
      const btn = groupsEl.querySelector('[data-goto-all]');
      if (btn) btn.addEventListener('click', () => M.App.navigate('all'));
      return;
    }

    if (M.State.layout === 'orbit' || M.State.layout === 'sky') renderCosmos(groups, data, now, M.State.layout);
    else { dropCosmos(); renderGroups(groups, data, now); }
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
          <button class="${M.State.layout === 'list' ? 'on' : ''}" data-layout="list" title="List" aria-label="List view">${icon('list')}</button>
          <button class="${M.State.layout === 'orbit' ? 'on' : ''}" data-layout="orbit" title="Orbit" aria-label="Orbit view">${icon('planet')}</button>
          <button class="${M.State.layout === 'sky' ? 'on' : ''}" data-layout="sky" title="Constellations" aria-label="Constellation view">${icon('stars')}</button>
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

  // COSMOS: the orbit and sky views (js/views/cosmos.js). The instance is kept
  // across renders so planets and stars keep their places and motion.
  let cosmos = null;
  function dropCosmos() { if (cosmos) { cosmos.destroy(); cosmos = null; } }

  function colorOf(data, name) { const c = Engine.findCategory(data, name); return c ? c.color : '#8D93B8'; }

  function cardHead(color, cat, dueText, dueCls) {
    return `<div class="cz-card-h"><span class="dot"></span>${esc(cat || 'Uncategorized')}<span class="due ${dueCls}">${esc(dueText)}</span></div>`;
  }

  function activeCard(t, data, now, bucket) {
    const due = dueLabel(t, bucket, now);
    const src = UI.sourceLink(t) ? UI.sourceOf(t) : null;
    return `${cardHead(colorOf(data, t.category), t.category, due.text, due.cls)}
      <div class="cz-card-t">${esc(t.title)}</div>
      <div class="cz-card-pp">${ppHtml(t, data, now)}</div>
      <div class="cz-card-hint">Click to act on it</div>
      <div class="cz-card-a">
        <button class="btn btn-sm btn-primary" data-act="check">${icon('check')}Complete</button>
        ${src ? `<button class="icon-btn" data-act="open" title="${src.open}" aria-label="${src.open}">${icon('external-link')}</button>` : ''}
        <button class="icon-btn" data-act="reschedule" title="Reschedule" aria-label="Reschedule">${icon('calendar-repeat')}</button>
        <button class="icon-btn" data-act="defer" title="Defer (no PP change)" aria-label="Defer">${icon('player-pause')}</button>
        <button class="icon-btn" data-act="edit" title="Edit" aria-label="Edit">${icon('pencil')}</button>
        <button class="icon-btn" data-act="more" title="More" aria-label="More">${icon('dots')}</button>
      </div>`;
  }

  function histCard(h, data) {
    const when = new Date(h.completion_time);
    const day = when.toLocaleDateString('en-US', { weekday: 'short' });
    const label = { completed: 'Done', missed: 'Missed', deferred: 'Deferred' }[h.status] || h.status;
    const pp = h.pp_earned || 0;
    return `${cardHead(colorOf(data, h.category), h.category, `${label} ${day} ${UI.fmtTime(when)}`, h.status === 'missed' ? 'late' : '')}
      <div class="cz-card-t">${esc(h.title)}</div>
      <div class="cz-card-pp">${pp > 0 ? UI.ppTag(pp) : `<span class="cz-lost ${pp < 0 ? 'neg' : ''}">${UI.fmtSigned(pp)} PP</span>`}</div>`;
  }

  function renderCosmos(groups, data, now, layout) {
    if (!cosmos || cosmos.mode !== layout || !groupsEl.contains(cosmos.el)) {
      dropCosmos();
      groupsEl.className = 'cosmos-host';
      groupsEl.innerHTML = '';
      cosmos = M.Cosmos.create(groupsEl, layout);
    }
    const sizes = M.Cosmos.sizes;
    const items = Object.values(groups).flat().map(t => {
      const bucket = Engine.bucketFor(t.deadline, now);
      const b = Engine.ppBreakdown(data, t, now);
      const tier = UI.tierOf(b.total), late = bucket === 'overdue';
      const due = dueLabel(t, bucket, now);
      return {
        key: t.id, id: t.id, title: t.title, cat: t.category, color: colorOf(data, t.category), bucket,
        deadline: new Date(t.deadline).getTime(), late, size: sizes[layout][tier],
        cls: `t-${tier}${late ? ' late' : ''}${t.id === nextUpId ? ' next' : ''}`,
        showLabel: layout === 'sky' || ['overdue', 'today', 'tomorrow'].includes(bucket) || tier === 'gold' || tier === 'elite',
        aria: `${t.title}, ${late ? 'overdue by' : 'due'} ${due.text.replace('−', '')}`,
        card: activeCard(t, data, now, bucket)
      };
    });
    let categories = [];
    if (layout === 'sky') {
      // The week so far: what you finished (lit) and missed, from the start of the week or 3 days back
      const d0 = Engine.startOfDay(now).getTime();
      const t0 = Math.min(Engine.startOfWeek(now).getTime(), d0 - 3 * 864e5);
      const filter = M.State.category;
      (data.history || []).forEach(h => {
        const at = new Date(h.deadline || h.completion_time).getTime();
        if (!(at >= t0 && at <= now.getTime() + 30 * 864e5) || (filter && h.category !== filter)) return;
        if (!['completed', 'missed', 'deferred'].includes(h.status)) return;
        const tier = UI.tierOf(Math.abs(h.pp_earned || h.base_pp || 0));
        items.push({
          key: `h:${h.id}`, taskId: h.task_id, hist: true, status: h.status, title: h.title, cat: h.category,
          color: colorOf(data, h.category), deadline: at, size: sizes.hist[tier],
          cls: `hist ${h.status === 'completed' ? 'done' : h.status}`, showLabel: false,
          aria: `${h.title}, ${h.status}`, card: histCard(h, data)
        });
      });
      const names = [...new Set(items.map(i => i.cat))];
      const order = data.categories.map(c => c.name);
      names.sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99));
      categories = names.map(name => ({
        name, color: colorOf(data, name),
        lit: items.filter(i => i.cat === name && i.hist && i.status === 'completed').length,
        left: items.filter(i => i.cat === name && !i.hist).length
      }));
    }
    cosmos.update({ now, items, categories });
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
      // In the space views a planet or star opens its card (cosmos.js); the card's buttons act
      if (item.closest('.cosmos')) {
        if (!actEl || act === 'peek') return;
        if (act === 'check') {
          const node = groupsEl.querySelector(`.cz-node[data-id="${CSS.escape(id)}"]`);
          if (cosmos) cosmos.unpin();
          if (node) complete(id, node.querySelector('.cz-body'), node);
          return;
        }
        if (cosmos && !['why', 'more', 'open'].includes(act)) cosmos.unpin();
      }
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
