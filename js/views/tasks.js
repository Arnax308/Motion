/* ==========================================================================
   TASKS VIEW — Today and All tasks pages: quick add, list / orbit, actions.
   ========================================================================== */

(function () {
  const M = window.Motion;
  const { Engine, UI, Store } = M;
  const { esc, icon } = UI;

  const GROUP_LABELS = { overdue: 'Overdue', today: 'Today', tomorrow: 'Tomorrow', week: 'This week', later: 'Later' };
  const GROUPS = ['overdue', 'today', 'tomorrow', 'week', 'later'];
  const TIMING_LABELS = { early: 'early ×1.5', ontime: 'on time', late: 'late ×½' };

  let root, groupsEl, filtersEl, chipsEl, titleInput, errorEl;
  // Rows opened to show their note and details, and sections folded away
  const expanded = new Set();
  const folded = new Set((() => { try { return JSON.parse(localStorage.getItem('motion-folded') || '[]'); } catch (e) { return []; } })());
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
      base: Engine.SEVERITY.med.cap,
      due: UI.defaultDue(),
      repeat: { recurring: 'none' },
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
        <h1><span data-title>Tasks</span><span class="outline" data-left></span></h1><span class="sub" data-sub></span>
        <span class="grow"></span>
        <button class="btn" data-repeats title="Your repeating tasks">${icon('repeat')}Repeating<span class="count-pill" data-repeat-count></span></button>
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
    root.querySelector('[data-repeats]').addEventListener('click', e => openRepeats(e.currentTarget));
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
    chip('severity').innerHTML = `${icon('flag-3')}${sev.label}`;
    chip('severity').classList.toggle('set', qa.severity !== 'med');
    chip('due').innerHTML = `${icon('calendar')}${dueChipLabel(qa.due)}`;
    chip('due').classList.add('set');
    chip('base').innerHTML = `${icon('coin')}${UI.fmtNum(qa.base)} base`;
    chip('base').classList.toggle('set', qa.base !== sev.cap);
    chip('repeat').innerHTML = `${icon('repeat')}${M.RepeatPicker.shortLabel(qa.repeat, 'Repeat')}`;
    chip('repeat').classList.toggle('set', Engine.isRepeating(qa.repeat));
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
          label: Engine.SEVERITY[key].label, icon: 'flag-3', hint: `max ${Engine.SEVERITY[key].cap} PP`, active: key === qa.severity,
          onSelect: () => { qa.base = Engine.baseAfterPriorityChange(qa.base, qa.severity, key); qa.severity = key; updateChips(); }
        })));
      } else if (kind === 'due') {
        const picker = UI.whenPicker({ value: qa.due, onChange: d => { qa.due = d; updateChips(); } });
        UI.popover(chip, picker.el, { padded: true, autofocus: false });
      } else if (kind === 'base') {
        const sev = Engine.severityOf(qa.severity);
        const box = UI.el(`<div style="width:240px">
          <div class="popover-title">Base PP</div>
          <input class="input mono" type="number" min="1" max="${sev.cap}" step="1" value="${qa.base}">
          <div class="when-times" style="margin-top:8px">${Engine.basePresets(qa.severity).map(v => `<button type="button" data-v="${v}" class="${v === qa.base ? 'on' : ''}">${v}</button>`).join('')}</div>
          <p class="field-hint" style="margin-top:8px">${sev.label} priority allows up to ${sev.cap}. Finishing a day early and the category weight multiply it.</p>
        </div>`);
        const input = box.querySelector('input');
        const set = v => {
          qa.base = Engine.clampBase(v, qa.severity);
          box.querySelectorAll('[data-v]').forEach(b => b.classList.toggle('on', +b.dataset.v === qa.base));
          updateChips();
        };
        input.addEventListener('input', () => {
          if (input.value === '') return;
          set(input.value);
          if (Number(input.value) > qa.base) input.value = qa.base; // can't go above the priority's max
        });
        input.addEventListener('blur', () => { input.value = qa.base; });
        input.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); input.value = qa.base; UI.closePopover(); titleInput.focus(); } });
        box.querySelectorAll('[data-v]').forEach(b => b.addEventListener('click', () => { input.value = b.dataset.v; set(b.dataset.v); }));
        UI.popover(chip, box, { padded: true });
      } else if (kind === 'repeat') {
        const box = UI.el('<div style="width:300px"><div class="popover-title">Repeat</div></div>');
        let pop = null;
        const picker = M.RepeatPicker.create({
          value: qa.repeat, due: qa.due,
          onChange: v => { qa.repeat = v; updateChips(); },
          onResize: () => { if (pop) pop.reposition(); }
        });
        box.appendChild(picker.el);
        pop = UI.popover(chip, box, { padded: true, autofocus: false });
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
      const due = M.RepeatPicker.applyDates(qa.repeat, qa.due);
      Store.mutate(d => Engine.addTask(d, Object.assign({
        title, category: qa.category, severity: qa.severity, base_pp: qa.base,
        deadline: due, description: qa.note.trim()
      }, qa.repeat)), { undoable: true });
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
  function render() {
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
    GROUPS.forEach(g => { groups[g] = []; });
    tasks.forEach(t => {
      const b = Engine.bucketFor(t.deadline, now);
      if (groups[b]) groups[b].push(t);
    });

    const shown = Object.values(groups).reduce((n, g) => n + g.length, 0);
    // "due today" and "up to" cover what's due by tonight, matching the nav badge and the ring
    const dueSet = groups.overdue.concat(groups.today);
    const onTable = dueSet.reduce((sum, t) => sum + Engine.ppBreakdown(data, t, now).total, 0);
    const later = shown - dueSet.length;
    nextUpId = groups.today[0] ? groups.today[0].id : null;
    root.querySelector('[data-left]').textContent = dueSet.length ? `${dueSet.length} due today` : '';
    root.querySelector('[data-sub]').textContent = [
      now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }),
      onTable ? `up to +${UI.fmtNum(onTable)} PP today` : '',
      later ? `${later} coming up` : ''
    ].filter(Boolean).join(' · ');
    const repeating = data.active_tasks.filter(t => Engine.isRepeating(t)).length;
    root.querySelector('[data-repeats]').hidden = !repeating;
    root.querySelector('[data-repeat-count]').textContent = repeating;
    // Forget rows that are gone
    expanded.forEach(id => { if (!data.active_tasks.some(t => t.id === id)) expanded.delete(id); });

    if (shown === 0) {
      dropCosmos();
      groupsEl.className = '';
      groupsEl.innerHTML = emptyState(filter);
      return;
    }

    if (M.State.layout === 'orbit') renderCosmos(groups, data, now);
    else { dropCosmos(); renderGroups(groups, data, now); }
  }

  function emptyState(filter) {
    return `<div class="empty">${icon('sparkles')}<h3>${filter ? `No ${esc(filter)} tasks` : 'Plan your next win'}</h3>
      <p>Type a task above and press Enter. Finish it a day early for 1.5× PP.</p></div>`;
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
    const isFolded = folded.has(key);
    return `<button type="button" class="g-head g-${key}" data-fold="${key}" aria-expanded="${!isFolded}" title="${isFolded ? 'Show' : 'Hide'} ${GROUP_LABELS[key]}"><span class="plate"><span>${icon(plateIcon)}${GROUP_LABELS[key]}</span></span><span class="n">${list.length}</span><span class="sum">${sum}</span><span class="fold">${icon('chevron-down')}</span></button>`;
  }

  function renderGroups(groups, data, now) {
    groupsEl.className = 'task-groups';
    groupsEl.innerHTML = Object.keys(groups).filter(k => groups[k].length).map(k => `
      <div class="group ${folded.has(k) ? 'folded' : ''}">${groupHeader(k, groups[k], data, now)}
        <div class="g-rows"><div>${groups[k].map(t => rowHtml(t, k, data, now)).join('')}</div></div>
      </div>`).join('');
  }

  // ORBIT VIEW (js/views/cosmos.js). The instance is kept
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
    return `${cardHead(colorOf(data, t.category), t.category, dayWhen(t, bucket, now), due.cls)}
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

  // When a task is due, always with its day: "Today 6:00 PM", "Tomorrow 9:00 PM", "Wed 3:00 PM", "22 Dec"
  function dayWhen(task, bucket, now) {
    const d = new Date(task.deadline);
    if (bucket === 'overdue') return `${UI.fmtDuration(now - d)} late`;
    if (bucket === 'today') return `Today ${UI.fmtTime(d)}`;
    if (bucket === 'tomorrow') return `Tomorrow ${UI.fmtTime(d)}`;
    if (bucket === 'week') return `${d.toLocaleDateString('en-US', { weekday: 'short' })} ${UI.fmtTime(d)}`;
    return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  }

  function renderCosmos(groups, data, now) {
    const layout = 'orbit';
    if (!cosmos || !groupsEl.contains(cosmos.el)) {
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
        showLabel: ['overdue', 'today', 'tomorrow'].includes(bucket) || tier === 'gold' || tier === 'elite',
        when: dayWhen(t, bucket, now),
        aria: `${t.title}, ${late ? 'overdue, ' : 'due '}${dayWhen(t, bucket, now)}`,
        card: activeCard(t, data, now, bucket)
      };
    });
    cosmos.update({ now, items });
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
    if (Engine.isRepeating(task)) parts.push(`<span class="tag tag-repeat" title="${esc(Engine.repeatText(task))}">${Engine.repeatTag(task)}</span>`);
    if (task.rescheduled) parts.push(`<span class="tag tag-resched" title="${esc(task.rescheduled_reason || 'Rescheduled')}">RESCHEDULED</span>`);
    const src = UI.sourceOf(task);
    if (src) parts.push(`<span class="tag tag-src" title="From ${src.label}">${UI.sourceIcon(src)}${src.label.toUpperCase()}</span>`);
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
      : b.timing === 'ontime' ? 'Less than a day to go: no early bonus.'
        : 'Already late: PP is halved.';
    return `<div class="why">
      <div class="why-h">How “+${UI.fmtNum(b.total)}” is worked out</div>
      <ul class="breakdown">
        ${b.steps.map(s => `<li><span>${esc(s.label)}</span><span>${esc(s.value)}</span></li>`).join('')}
        <li class="total"><span>Total</span><span>${UI.fmtNum(b.total)} PP</span></li>
      </ul>
      <p class="bd-note">${tip} Missing it costs ${Engine.missPenalty(task, data)} PP.</p>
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
    return `<span class="sev sev-${esc(key)}">${sev.short}</span>`;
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
      <button class="icon-btn" data-act="edit" title="Edit">${icon('pencil')}</button>
      <button class="icon-btn" data-act="more" title="More">${icon('dots')}</button>
    </div>`;
  }

  // What a row shows when you open it: the whole note and everything else about the task
  function detailHtml(task, bucket, data, now) {
    const sev = Engine.severityOf(task.severity);
    const cat = Engine.findCategory(data, task.category);
    const d = new Date(task.deadline);
    const src = UI.sourceOf(task);
    const late = bucket === 'overdue';
    const facts = [
      ['calendar', 'Due', `${d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}, ${UI.fmtTime(d)} · ${late ? `${UI.fmtDuration(now - d)} late` : `in ${UI.fmtDuration(d - now)}`}`],
      ['flag-3', 'Priority', `${sev.label} · base ${UI.fmtNum(Engine.basePp(task))} of ${UI.fmtNum(sev.cap)} max`],
      ['tag', 'Category', cat ? `${cat.name} · ${cat.weight}× PP` : `${task.category || 'Uncategorized'} (deleted)`]
    ];
    if (Engine.isRepeating(task)) {
      let text = Engine.repeatText(task);
      if (task.recurring === 'custom') {
        const left = Engine.remainingRepeatDates(task);
        if (left.length) text = `Your dates · next ${left.slice(0, 6).map(k => Engine.keyToDate(k).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })).join(', ')}${left.length > 6 ? ` and ${left.length - 6} more` : ''}`;
      } else {
        const next = Engine.nextRepeatDate(task, task.deadline);
        if (next) text += ` · next copy ${next.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}`;
      }
      facts.push(['repeat', 'Repeats', text]);
    }
    if (late) facts.push(['alarm', 'Auto-miss', `in ${UI.fmtDuration(Engine.autoMissAt(task) - now)} if it’s still open`]);
    if (task.rescheduled) facts.push(['calendar-repeat', 'Rescheduled', task.rescheduled_reason ? `${task.rescheduled_reason} · PP halved` : 'PP halved']);
    if (src) facts.push(['plug-connected', 'From', src.label]);

    // What it's worth depending on when it's done, with where it stands now marked
    const at = { early: new Date(d.getTime() - (Engine.EARLY_HOURS + 1) * 3600e3), ontime: new Date(d.getTime() - 3600e3), late: new Date(d.getTime() + 3600e3) };
    const nowTiming = Engine.ppBreakdown(data, task, now).timing;
    const worth = ['early', 'ontime', 'late'].map(k => {
      const reachable = k === 'late' || (k === 'ontime' ? nowTiming !== 'late' : nowTiming === 'early');
      const v = Engine.ppBreakdown(data, task, at[k]).total;
      const label = { early: 'A day early', ontime: 'On time', late: 'Late' }[k];
      return `<div class="rd-worth ${k === nowTiming ? 'now' : ''} ${reachable ? '' : 'gone'}"><span>${label}</span><b>+${UI.fmtNum(v)}</b>${k === nowTiming ? '<em>now</em>' : ''}</div>`;
    }).join('');

    return `<div class="r-detail" data-detail>
      <div class="rd-note ${task.description ? '' : 'empty'}">${task.description ? esc(task.description) : 'No note yet.'}</div>
      <div class="rd-grid">
        <dl class="rd-facts">${facts.map(([ic, k, v]) => `<div><dt>${icon(ic)}${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
        <div class="rd-pp">
          <div class="rd-worths">${worth}</div>
          <div class="rd-miss">${icon('circle-x')}Missing it costs <b>${UI.fmtNum(Engine.missPenalty(task, data))} PP</b></div>
        </div>
      </div>
      <div class="rd-actions">
        <button class="btn btn-sm" data-act="edit">${icon('pencil')}${task.description ? 'Edit' : 'Add a note'}</button>
        <button class="btn btn-sm" data-act="reschedule">${icon('calendar-repeat')}Reschedule</button>
        <button class="btn btn-sm" data-act="why">${icon('info-circle')}How the PP adds up</button>
        <span class="grow"></span>
        <button class="btn btn-sm btn-ghost" data-act="collapse">${icon('chevron-up')}Close</button>
      </div>
    </div>`;
  }

  function rowHtml(task, bucket, data, now) {
    const sev = Engine.severityOf(task.severity);
    const due = dueLabel(task, bucket, now);
    const open = expanded.has(task.id);
    return `<div class="row ${bucket === 'overdue' ? 'late' : ''} ${open ? 'open' : ''}" data-id="${esc(task.id)}" aria-expanded="${open}">
      ${checkHtml(task, data)}
      <div class="r-body"><div class="r-title">${esc(task.title)}${task.id === nextUpId ? '<span class="next-up"><span>Next up</span></span>' : ''}</div><div class="r-meta">${metaHtml(task, data)}</div></div>
      ${toolsHtml(task)}
      ${sevHtml(task, sev)}
      <span class="due ${due.cls}">${due.text}</span>
      ${ppHtml(task, data, now)}
      ${open ? detailHtml(task, bucket, data, now) : ''}
    </div>`;
  }

  // ACTIONS
  function bindList() {
    groupsEl.addEventListener('dblclick', e => {
      const item = e.target.closest('.row[data-id]');
      if (item && !e.target.closest('[data-act], [data-detail]')) openEdit(item.dataset.id);
    });
    groupsEl.addEventListener('click', e => {
      const fold = e.target.closest('[data-fold]');
      if (fold) { toggleFold(fold.dataset.fold); return; }
      const item = e.target.closest('[data-id]');
      if (!item) return;
      const id = item.dataset.id;
      const actEl = e.target.closest('[data-act]');
      // A plain click on a row opens it to show its note and details
      const act = actEl ? actEl.dataset.act : item.closest('.cosmos') ? 'edit' : e.target.closest('[data-detail]') ? null : 'toggle';
      if (!act) return;
      if (act === 'toggle' || act === 'collapse') { toggleRow(id); return; }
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

  function toggleRow(id) {
    if (expanded.has(id)) expanded.delete(id); else expanded.add(id);
    render();
  }

  function toggleFold(key) {
    if (folded.has(key)) folded.delete(key); else folded.add(key);
    try { localStorage.setItem('motion-folded', JSON.stringify([...folded])); } catch (e) { /* not kept */ }
    const group = groupsEl.querySelector(`[data-fold="${key}"]`);
    if (group) {
      group.closest('.group').classList.toggle('folded', folded.has(key));
      group.setAttribute('aria-expanded', !folded.has(key));
    }
  }

  // A small list of every repeating task; picking one opens its row
  function openRepeats(anchor) {
    const data = Store.get();
    const now = new Date();
    const list = data.active_tasks.filter(t => Engine.isRepeating(t)).sort((a, b) => new Date(a.deadline) - new Date(b.deadline));
    const box = UI.el(`<div class="rep-pop">
      <div class="popover-title">Repeating tasks · ${list.length}</div>
      <div class="rep-list">${list.map(t => {
        const d = new Date(t.deadline);
        const late = d < now;
        return `<button type="button" class="rep-item" data-pick="${esc(t.id)}">
          <span class="dot" style="background:${esc(colorOf(data, t.category))}"></span>
          <span class="rep-main"><b>${esc(t.title)}</b><small>${esc(Engine.repeatText(t))}</small></span>
          <span class="rep-next ${late ? 'late' : ''}">${late ? 'Overdue' : esc(dayWhen(t, Engine.bucketFor(d, now), now))}</span>
        </button>`;
      }).join('')}</div>
    </div>`);
    box.addEventListener('click', e => {
      const pick = e.target.closest('[data-pick]');
      if (!pick) return;
      UI.closePopover();
      reveal(pick.dataset.pick);
    });
    UI.popover(anchor, box, { padded: true, autofocus: false });
  }

  // Opens a task's row and brings it into view, unfolding its section and clearing a filter that hides it
  function reveal(id) {
    const task = findTask(id);
    if (!task) return;
    if (M.State.category && M.State.category !== task.category) M.State.category = null;
    if (M.State.layout !== 'list') M.App.setLayout('list');
    folded.delete(Engine.bucketFor(task.deadline, new Date()));
    expanded.add(id);
    render();
    const row = groupsEl.querySelector(`.row[data-id="${CSS.escape(id)}"]`);
    if (row) {
      row.scrollIntoView({ block: 'center', behavior: 'smooth' });
      row.classList.add('flash');
      setTimeout(() => row.classList.remove('flash'), 1400);
    }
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
      const why = { early: 'early bonus ×1.5', ontime: 'on time', late: 'late, halved' }[res.breakdown.timing];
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
      item, anchor: item && item.querySelector('.pts'), text: `−${Engine.missPenalty(task, Store.get())}`,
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
      { label: 'Mark missed', icon: 'x', hint: `−${Engine.missPenalty(task, Store.get())} PP`, onSelect: () => miss(id) },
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
        <div class="field"><label class="field-label" for="edit-base">Base PP <span class="muted" data-base-max></span></label>
          <input id="edit-base" class="input mono" type="number" min="1" value="${Engine.basePp(task)}"></div>
      </div>
      <div class="field"><span class="field-label">Priority</span>
        <div class="seg seg-block" data-sev>${Engine.SEVERITY_ORDER.map(k => `<button type="button" data-v="${k}" class="${k === (task.severity || 'med') ? 'on' : ''}">${k === 'life_changing' ? 'Life' : Engine.SEVERITY[k].label} · max ${Engine.SEVERITY[k].cap}</button>`).join('')}</div></div>
      <div class="field"><span class="field-label">Due</span>
        <button type="button" class="btn" data-resched style="justify-content:flex-start;align-self:flex-start">${icon('calendar-repeat')}${UI.fmtDay(task.deadline)}, ${UI.fmtTime(task.deadline)}</button></div>
      <div class="field"><span class="field-label">Repeat</span><div data-repeat></div></div>
    </div>`);

    let severity = task.severity || 'med';
    let repeat = Engine.repeatFields(task);
    const repeatPicker = M.RepeatPicker.create({ value: repeat, due: task.deadline, onChange: v => { repeat = v; } });
    body.querySelector('[data-repeat]').appendChild(repeatPicker.el);
    const baseIn = body.querySelector('#edit-base');
    const showMax = () => {
      baseIn.max = Engine.SEVERITY[severity].cap;
      body.querySelector('[data-base-max]').textContent = `· max ${Engine.SEVERITY[severity].cap}`;
    };
    showMax();
    baseIn.addEventListener('blur', () => { baseIn.value = Engine.clampBase(baseIn.value, severity); });
    baseIn.addEventListener('input', () => { if (Number(baseIn.value) > Engine.SEVERITY[severity].cap) baseIn.value = Engine.SEVERITY[severity].cap; });
    body.querySelectorAll('[data-sev] button').forEach(b => b.addEventListener('click', () => {
      baseIn.value = Engine.baseAfterPriorityChange(Engine.clampBase(baseIn.value, severity), severity, b.dataset.v);
      severity = b.dataset.v;
      showMax();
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
              t.severity = severity;
              t.base_pp = Engine.clampBase(baseIn.value, severity);
              M.RepeatPicker.applyTo(t, repeat);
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
