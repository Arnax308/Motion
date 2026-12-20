/* ==========================================================================
   MOTION UI KIT — formatting, popovers, menus, dialogs, toasts, date picker.
   ========================================================================== */

(function () {
  const M = window.Motion;

  M.ICONS = [
    'code', 'terminal-2', 'device-laptop', 'briefcase', 'chart-line', 'cash', 'book', 'school', 'brain',
    'bulb', 'pencil', 'language', 'flask', 'activity', 'run', 'barbell', 'bike', 'swimming', 'heart',
    'users', 'microphone', 'square-check', 'home', 'coffee', 'moon', 'leaf', 'music',
    'palette', 'camera', 'plane', 'shopping-cart', 'tools', 'category', 'tag', 'star', 'target', 'flame'
  ];

  M.COLORS = ['#8B5CF6', '#60A5FA', '#38BDF8', '#34D399', '#A3E635', '#F5B544', '#FB923C', '#F87171', '#F472B6', '#94A3B8'];

  // FORMATTING
  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function icon(name, extra) {
    return `<i class="ti ti-${name}${extra ? ' ' + extra : ''}" aria-hidden="true"></i>`;
  }

  function el(html) {
    const t = document.createElement('template');
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  }

  const fmtNum = n => Math.round(n).toLocaleString('en-US');
  const fmtTime = d => new Date(d).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const fmtDay = d => new Date(d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  const fmtShortDate = d => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const fmtMonth = (y, m) => new Date(y, m, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  function fmtDuration(ms) {
    const mins = Math.max(0, Math.round(Math.abs(ms) / 60000));
    if (mins < 60) return `${mins}m`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return mins % 60 ? `${hours}h ${mins % 60}m` : `${hours}h`;
    const days = Math.floor(hours / 24);
    return hours % 24 ? `${days}d ${hours % 24}h` : `${days}d`;
  }

  function fmtSigned(n) {
    return (n > 0 ? '+' : n < 0 ? '−' : '') + fmtNum(Math.abs(n));
  }

  // Points tier, like a player-card finish: bronze < 100 ≤ silver < 200 ≤ gold < 400 ≤ elite
  function tierOf(pp) {
    return pp >= 400 ? 'elite' : pp >= 200 ? 'gold' : pp >= 100 ? 'silver' : 'bronze';
  }

  // POINTS: a coin wearing Motion's bolt, coloured by tier, beside a plain number.
  // The elite coin uses the momentum gradient, defined once per page.
  function ensureCoinDefs() {
    if (document.getElementById('coin-elite') || !document.body) return;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.setAttribute('aria-hidden', 'true');
    svg.style.position = 'absolute';
    svg.innerHTML = '<defs><linearGradient id="coin-elite" x1="0" y1="0" x2="1" y2="1">'
      + '<stop offset="0" stop-color="#FF7A1A"/><stop offset=".55" stop-color="#FF4D8D"/><stop offset="1" stop-color="#8B5CFF"/></linearGradient></defs>';
    document.body.appendChild(svg);
  }

  function ppTag(total, opts) {
    opts = opts || {};
    ensureCoinDefs();
    const tier = opts.late ? 'late' : tierOf(total);
    return `<span class="pts pts-${tier}"${opts.title ? ` title="${esc(opts.title)}"` : ''}>`
      + '<svg class="coin" viewBox="0 0 20 20" aria-hidden="true"><circle class="c-face" cx="10" cy="10" r="9.5"/>'
      + '<circle class="c-rim" cx="10" cy="10" r="7.4"/><path class="c-bolt" d="M11.1 4.4 6.4 10.9h3.3l-.9 4.7 4.9-6.6h-3.4z"/></svg>'
      + `<b>${fmtNum(total)}</b><span class="sr-only"> PP</span></span>`;
  }

  function toHHMM(d) {
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  // POPOVERS
  let currentPopover = null;

  function closePopover() {
    if (!currentPopover) return false;
    const p = currentPopover;
    currentPopover = null;
    p.el.remove();
    document.removeEventListener('mousedown', p.outside, true);
    window.removeEventListener('resize', p.close);
    if (p.anchor) p.anchor.classList.remove('open');
    if (p.onClose) p.onClose();
    return true;
  }

  function positionPopover(pop, anchor) {
    const r = anchor.getBoundingClientRect();
    const w = pop.offsetWidth;
    const hgt = pop.offsetHeight;
    let left = Math.min(r.left, window.innerWidth - w - 12);
    let top = r.bottom + 6;
    if (top + hgt > window.innerHeight - 12) top = Math.max(12, r.top - hgt - 6);
    pop.style.left = `${Math.max(12, left)}px`;
    pop.style.top = `${top}px`;
  }

  function popover(anchor, content, opts) {
    opts = opts || {};
    const sameAnchor = currentPopover && currentPopover.anchor === anchor;
    closePopover();
    if (sameAnchor && !opts.force) return null; // clicking the trigger again toggles it shut

    const pop = document.createElement('div');
    pop.className = 'popover' + (opts.padded ? ' popover-pad' : '');
    if (typeof content === 'string') pop.innerHTML = content;
    else pop.appendChild(content);
    document.body.appendChild(pop);
    positionPopover(pop, anchor);
    anchor.classList.add('open');

    const state = {
      el: pop,
      anchor,
      onClose: opts.onClose,
      close: closePopover,
      reposition: () => positionPopover(pop, anchor),
      outside: e => {
        if (!pop.contains(e.target) && !anchor.contains(e.target)) closePopover();
      }
    };
    currentPopover = state;
    setTimeout(() => document.addEventListener('mousedown', state.outside, true));
    window.addEventListener('resize', state.close);
    const focusable = opts.autofocus === false ? null : pop.querySelector('[autofocus], input, textarea');
    if (focusable) setTimeout(() => focusable.focus());
    return state;
  }

  // items: [{ label, icon, hint, active, danger, onSelect } | 'sep']
  function menu(anchor, items, opts) {
    const wrap = document.createElement('div');
    items.forEach(item => {
      if (item === 'sep') {
        wrap.appendChild(el('<div class="menu-sep"></div>'));
        return;
      }
      const btn = el(`<button class="menu-item${item.active ? ' active' : ''}${item.danger ? ' danger' : ''}">
        ${item.dot ? `<span class="dot" style="background:${esc(item.dot)}"></span>` : ''}
        ${item.icon ? icon(item.icon) : ''}<span>${esc(item.label)}</span>
        ${item.hint ? `<span class="hint">${esc(item.hint)}</span>` : ''}
      </button>`);
      btn.addEventListener('click', () => {
        closePopover();
        item.onSelect();
      });
      wrap.appendChild(btn);
    });
    return popover(anchor, wrap, opts);
  }

  // DIALOGS
  const dialogs = [];

  function dialog(opts) {
    const overlay = el(`<div class="dialog-overlay">
      <div class="dialog" role="dialog" aria-modal="true" style="${opts.width ? `width:${opts.width}px` : ''}">
        <div class="dialog-head">${opts.icon ? icon(opts.icon) : ''}<h2>${esc(opts.title)}</h2>
          <button class="icon-btn" data-close aria-label="Close">${icon('x')}</button></div>
        <div class="dialog-body"></div>
        <div class="dialog-foot"></div>
      </div></div>`);
    const body = overlay.querySelector('.dialog-body');
    if (typeof opts.body === 'string') body.innerHTML = opts.body;
    else if (opts.body) body.appendChild(opts.body);

    const state = { el: overlay, body, close: null };
    state.close = () => {
      const i = dialogs.indexOf(state);
      if (i === -1) return;
      dialogs.splice(i, 1);
      closePopover();
      overlay.remove();
      if (opts.onClose) opts.onClose();
    };

    const foot = overlay.querySelector('.dialog-foot');
    (opts.actions || []).forEach(a => {
      const btn = el(`<button class="btn ${a.kind ? 'btn-' + a.kind : ''}">${a.icon ? icon(a.icon) : ''}${esc(a.label)}</button>`);
      btn.addEventListener('click', () => {
        const keepOpen = a.onClick ? a.onClick(state) === false : false;
        if (!keepOpen) state.close();
      });
      foot.appendChild(btn);
    });
    if (!opts.actions || !opts.actions.length) foot.remove();

    overlay.querySelector('[data-close]').addEventListener('click', state.close);
    overlay.addEventListener('mousedown', e => { if (e.target === overlay) state.close(); });
    // Enter in a single-line input triggers the primary action
    overlay.addEventListener('keydown', e => {
      if (e.key === 'Enter' && e.target.tagName === 'INPUT' && e.target.type !== 'button') {
        const primary = foot.querySelector('.btn-primary, .btn-danger');
        if (primary) { e.preventDefault(); primary.click(); }
      }
    });

    document.body.appendChild(overlay);
    dialogs.push(state);
    const first = overlay.querySelector('[autofocus]') || overlay.querySelector('.dialog-body input, .dialog-body textarea');
    if (first) setTimeout(() => first.focus());
    return state;
  }

  function confirm(opts) {
    return new Promise(resolve => {
      let answered = false;
      dialog({
        title: opts.title,
        body: `<p class="dialog-text">${opts.html || esc(opts.text)}</p>`,
        width: 400,
        onClose: () => { if (!answered) resolve(false); },
        actions: [
          { label: opts.cancelLabel || 'Cancel', kind: 'ghost' },
          { label: opts.confirmLabel || 'Confirm', kind: opts.danger ? 'danger' : 'primary', onClick: () => { answered = true; resolve(true); } }
        ]
      });
    });
  }

  // Esc closes the topmost layer first
  function closeTop() {
    if (closePopover()) return true;
    if (dialogs.length) {
      dialogs[dialogs.length - 1].close();
      return true;
    }
    return false;
  }

  const isLayerOpen = () => !!currentPopover || dialogs.length > 0;

  // TOASTS
  function toast(opts) {
    const container = document.getElementById('toasts');
    const t = el(`<div class="toast ${opts.tone || ''}" role="status">
      <div class="toast-icon">${icon(opts.icon || 'bolt')}</div>
      <div class="toast-text"><div class="toast-title">${esc(opts.title)}</div>
        ${opts.body ? `<div class="toast-body">${esc(opts.body)}</div>` : ''}</div>
      ${opts.undo ? '<button class="toast-undo">Undo</button>' : ''}
    </div>`);
    const dismiss = () => {
      if (!t.isConnected) return;
      t.classList.add('out');
      setTimeout(() => t.remove(), 200);
    };
    if (opts.undo) {
      t.querySelector('.toast-undo').addEventListener('click', () => {
        dismiss();
        if (M.Store.undo()) toast({ title: 'Undone', icon: 'arrow-back-up', tone: 'info', duration: 2000 });
      });
    }
    container.appendChild(t);
    while (container.children.length > 4) container.firstElementChild.remove();
    let timer = setTimeout(dismiss, opts.duration || 5000);
    t.addEventListener('mouseenter', () => clearTimeout(timer));
    t.addEventListener('mouseleave', () => { timer = setTimeout(dismiss, 2000); });
    return dismiss;
  }

  // WHEN PICKER — quick days, time presets, typed time and a calendar
  const TIME_PRESETS = [['09:00', '9 AM'], ['12:00', '12 PM'], ['18:00', '6 PM'], ['21:00', '9 PM'], ['23:59', '11:59']];

  function nextWeekend(now) {
    const d = M.Engine.startOfDay(now);
    const dow = d.getDay();
    if (dow === 0 || dow === 6) return d;
    return M.Engine.addDays(d, 6 - dow);
  }

  // The next preset time that's at least 30 minutes away, used as the default due time
  function defaultDue(now) {
    now = now || new Date();
    for (const [hhmm] of TIME_PRESETS) {
      const [h, m] = hhmm.split(':').map(Number);
      const d = new Date(now);
      d.setHours(h, m, 0, 0);
      if (d - now >= 30 * 60000) return d;
    }
    const d = M.Engine.addDays(M.Engine.startOfDay(now), 1);
    d.setHours(18, 0, 0, 0);
    return d;
  }

  function whenPicker(opts) {
    const Engine = M.Engine;
    let value = new Date(opts.value);
    let calOpen = false;
    let calMonth = new Date(value.getFullYear(), value.getMonth(), 1);

    const root = el(`<div class="when">
      <div class="when-days"></div>
      <div class="when-cal" hidden></div>
      <div class="when-times"></div>
      <div class="when-time-row">${icon('clock', 'muted')}<input class="input" type="time" required></div>
      <div class="when-summary"></div>
    </div>`);
    const daysEl = root.querySelector('.when-days');
    const calEl = root.querySelector('.when-cal');
    const timesEl = root.querySelector('.when-times');
    const timeInput = root.querySelector('input[type="time"]');
    const summaryEl = root.querySelector('.when-summary');

    function setDate(day) {
      const d = new Date(day);
      d.setHours(value.getHours(), value.getMinutes(), 0, 0);
      value = d;
      changed();
    }

    function setTime(hhmm) {
      const [h, m] = hhmm.split(':').map(Number);
      const d = new Date(value);
      d.setHours(h, m, 0, 0);
      value = d;
      changed();
    }

    function changed() {
      render();
      if (opts.onChange) opts.onChange(new Date(value));
    }

    function render() {
      const now = new Date();
      const today = Engine.startOfDay(now);
      const quick = [
        ['Today', today],
        ['Tomorrow', Engine.addDays(today, 1)],
        ['Weekend', nextWeekend(now)]
      ];
      const selectedKey = Engine.dateKey(value);
      const quickMatch = quick.some(([, d]) => Engine.dateKey(d) === selectedKey);
      const showCal = calOpen || !quickMatch;

      daysEl.innerHTML = quick.map(([label, d], i) =>
        `<button type="button" data-day="${i}" class="${!showCal && Engine.dateKey(d) === selectedKey ? 'on' : ''}">${label}<small>${d.toLocaleDateString('en-US', { weekday: 'short' })}</small></button>`
      ).join('') + `<button type="button" data-pick class="${showCal ? 'on' : ''}">${icon('calendar')}<small>Pick</small></button>`;
      daysEl.querySelectorAll('[data-day]').forEach(b => b.addEventListener('click', () => {
        calOpen = false;
        setDate(quick[+b.dataset.day][1]);
      }));
      daysEl.querySelector('[data-pick]').addEventListener('click', () => {
        calOpen = !showCal || !quickMatch ? true : false;
        render();
      });

      calEl.hidden = !showCal;
      if (showCal) renderCalendar(today);

      const hhmm = toHHMM(value);
      timesEl.innerHTML = TIME_PRESETS.map(([v, label]) => `<button type="button" data-t="${v}" class="${v === hhmm ? 'on' : ''}">${label}</button>`).join('');
      timesEl.querySelectorAll('[data-t]').forEach(b => b.addEventListener('click', () => setTime(b.dataset.t)));
      if (document.activeElement !== timeInput) timeInput.value = hhmm;

      const diff = value - now;
      summaryEl.className = 'when-summary' + (diff < 0 ? ' warn' : '');
      summaryEl.textContent = diff < 0
        ? `${fmtDay(value)}, ${fmtTime(value)} has already passed`
        : `Due ${fmtDay(value)}, ${fmtTime(value)} · in ${fmtDuration(diff)}`;
      if (currentPopover && currentPopover.el.contains(root)) currentPopover.reposition();
    }

    function renderCalendar(today) {
      const y = calMonth.getFullYear();
      const m = calMonth.getMonth();
      const first = new Date(y, m, 1);
      const daysInMonth = new Date(y, m + 1, 0).getDate();
      const lead = (first.getDay() + 6) % 7;
      const atCurrentMonth = y === today.getFullYear() && m === today.getMonth();
      let cells = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map(d => `<span class="wd">${d}</span>`).join('');
      for (let i = 0; i < lead; i++) cells += '<span></span>';
      for (let day = 1; day <= daysInMonth; day++) {
        const d = new Date(y, m, day);
        const cls = [Engine.dateKey(d) === Engine.dateKey(value) ? 'on' : '', Engine.dateKey(d) === Engine.dateKey(today) ? 'today' : ''].join(' ');
        cells += `<button type="button" data-d="${day}" class="${cls}" ${d < today ? 'disabled' : ''}>${day}</button>`;
      }
      calEl.innerHTML = `<div class="cal-head">
          <button type="button" class="icon-btn" data-prev ${atCurrentMonth ? 'disabled' : ''} aria-label="Previous month">${icon('chevron-left')}</button>
          <span>${fmtMonth(y, m)}</span>
          <button type="button" class="icon-btn" data-next aria-label="Next month">${icon('chevron-right')}</button>
        </div><div class="cal-grid">${cells}</div>`;
      calEl.querySelector('[data-prev]').addEventListener('click', () => { calMonth = new Date(y, m - 1, 1); calOpen = true; render(); });
      calEl.querySelector('[data-next]').addEventListener('click', () => { calMonth = new Date(y, m + 1, 1); calOpen = true; render(); });
      calEl.querySelectorAll('[data-d]').forEach(b => b.addEventListener('click', () => {
        calOpen = true;
        setDate(new Date(y, m, +b.dataset.d));
      }));
    }

    timeInput.addEventListener('change', () => { if (timeInput.value) setTime(timeInput.value); });
    render();
    return { el: root, get: () => new Date(value) };
  }

  // CONNECTED APPS: where a task came from, and opening its page
  // The apps Motion takes tasks from. `repo` is where to get the app, if it's public.
  const SOURCES = {
    recall: {
      key: 'recall', label: 'Recall', icon: 'brain', open: 'Open in Recall', repo: null,
      about: 'DSA revision with spaced repetition: log the problems you solve and revise them before you forget.'
    },
    valtr: {
      key: 'cipher', label: 'Cipher', icon: 'shield-lock', open: 'Open in Cipher', repo: 'https://github.com/Arnax308/Cipher',
      about: 'A local-first, ML-powered password manager that reminds you when a password is due for rotation.'
    },
    classroom: { key: 'classroom', label: 'Classroom', icon: 'school', open: 'Open in Classroom', repo: null, about: '' }
  };

  function sourceOf(task) {
    return (task && SOURCES[task.source]) || null;
  }

  // The app's icon on its own colour: `tile` for a square badge, otherwise just the coloured glyph
  function sourceIcon(src, tile) {
    if (typeof src === 'string') src = SOURCES[src];
    if (!src) return '';
    return tile ? `<span class="src-tile src-${src.key}" aria-hidden="true">${icon(src.icon)}</span>` : icon(src.icon, `src-glyph src-${src.key}`);
  }

  // Opens one of the project pages above in the browser (the laptop's main process allows only these)
  function openProject(url) {
    if (window.api && window.api.openExternal) return window.api.openExternal(url);
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
    return Promise.resolve(true);
  }

  // The task's page, if this device can open it: the laptop asks the main process (which
  // only opens Recall and Classroom pages); the phone opens Classroom pages in the browser
  // and can't reach Recall, which runs on the laptop.
  function sourceLink(task) {
    if (!task || !task.link || !sourceOf(task)) return null;
    if (window.api && window.api.openExternal) return task.link;
    if (M.Platform && M.Platform.kind !== 'electron' && /^https:\/\/classroom\.google\.com\//.test(task.link)) return task.link;
    return null;
  }

  function openSource(task) {
    const link = sourceLink(task);
    if (!link) return Promise.resolve(false);
    if (window.api && window.api.openExternal) return window.api.openExternal(link);
    // Android: a link to another site leaves the app's web view for the browser
    const a = document.createElement('a');
    a.href = link;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
    return Promise.resolve(true);
  }

  // FX — how a press, a win and a loss feel. Shared by the laptop and the phone.
  const calm = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const WIN_COLORS = ['#FF7A1A', '#FF4D8D', '#8B5CFF', '#FFD23F', '#00D45E'];
  const SPARKS = { bronze: 12, silver: 16, gold: 22, elite: 32, late: 8 };

  // Every button squishes on press and springs back on release
  function bindPress() {
    document.addEventListener('pointerdown', e => {
      if (e.button || calm()) return;
      const b = e.target.closest('button:not(:disabled)');
      if (!b || !b.animate) return;
      const s = b.offsetWidth > 120 ? 0.96 : 0.88;
      const down = b.animate([{ transform: 'scale(1)' }, { transform: `scale(${s})` }], { duration: 90, easing: 'ease-out', fill: 'forwards' });
      const up = () => {
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        down.cancel();
        b.animate([{ transform: `scale(${s})` }, { transform: 'scale(1.04)', offset: 0.55 }, { transform: 'scale(1)' }], { duration: 280, easing: 'ease-out' });
      };
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    }, true);
  }

  // Run a one-shot animation and remove the node after it, even if frames never come
  // (a hidden or background window pauses animations, which would strand the node)
  function play(node, frames, opts) {
    return new Promise(res => {
      let gone = false;
      const done = () => { if (gone) return; gone = true; node.remove(); res(); };
      node.animate(frames, opts).onfinish = done;
      setTimeout(done, (opts.delay || 0) + opts.duration + 300);
    });
  }

  function centerOf(node) {
    const r = node.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  // Sparks flying out of a point, falling a little as they go
  function burst(x, y, count, colors) {
    for (let i = 0; i < count; i++) {
      const p = document.createElement('i');
      p.className = 'fx-spark';
      p.style.background = colors[i % colors.length];
      if (i % 3 === 0) p.style.borderRadius = '50%';
      document.body.appendChild(p);
      const a = (Math.PI * 2 * i) / count + Math.random() * 0.5;
      const dist = 46 + Math.random() * 54;
      const dx = Math.cos(a) * dist, dy = Math.sin(a) * dist;
      const spin = (Math.random() - 0.5) * 540;
      play(p, [
        { transform: `translate(${x}px, ${y}px) rotate(0deg) scale(1)`, opacity: 1 },
        { transform: `translate(${x + dx}px, ${y + dy}px) rotate(${spin / 2}deg) scale(1)`, opacity: 1, offset: 0.55 },
        { transform: `translate(${x + dx * 1.15}px, ${y + dy + 46}px) rotate(${spin}deg) scale(0.4)`, opacity: 0 }
      ], { duration: 760 + Math.random() * 260, easing: 'cubic-bezier(.15,.7,.35,1)' });
    }
    const ring = document.createElement('i');
    ring.className = 'fx-shock';
    ring.style.left = `${x}px`;
    ring.style.top = `${y}px`;
    document.body.appendChild(ring);
    setTimeout(() => ring.remove(), 600);
  }

  // A number that pops up from a point; wins fly to the target, losses fall away
  function number(x, y, text, kind, target) {
    const n = el(`<div class="fx-num ${kind}">${esc(text)}</div>`);
    document.body.appendChild(n);
    const w = n.offsetWidth, h = n.offsetHeight;
    const at = (px, py, extra) => `translate(${px - w / 2}px, ${py - h / 2}px) ${extra || ''}`;
    let frames;
    if (kind === 'win' && target) {
      const t = centerOf(target);
      const midX = (x + t.x) / 2, midY = Math.min(y, t.y) - 90;
      frames = [
        { transform: at(x, y, 'scale(0.6)'), opacity: 0 },
        { transform: at(x, y - 34, 'scale(1.25)'), opacity: 1, offset: 0.22 },
        { transform: at(x, y - 40, 'scale(1)'), opacity: 1, offset: 0.42 },
        { transform: at(midX, midY, 'scale(0.75)'), opacity: 1, offset: 0.72 },
        { transform: at(t.x, t.y, 'scale(0.3)'), opacity: 0.2 }
      ];
    } else if (kind === 'win') {
      frames = [
        { transform: at(x, y, 'scale(0.6)'), opacity: 0 },
        { transform: at(x, y - 36, 'scale(1.25)'), opacity: 1, offset: 0.25 },
        { transform: at(x, y - 60, 'scale(1)'), opacity: 0 }
      ];
    } else {
      frames = [
        { transform: at(x, y, 'scale(1.3)'), opacity: 0 },
        { transform: at(x, y, 'scale(1)'), opacity: 1, offset: 0.2 },
        { transform: at(x - 6, y + 10, 'rotate(-6deg)'), opacity: 1, offset: 0.45 },
        { transform: at(x - 10, y + 90, 'rotate(-14deg)'), opacity: 0 }
      ];
    }
    return play(n, frames, { duration: kind === 'win' && target ? 1050 : 950, easing: kind === 'win' ? 'cubic-bezier(.3,.7,.4,1)' : 'cubic-bezier(.5,0,.9,.5)', fill: 'forwards' });
  }

  function bump(target, cls) {
    if (!target) return;
    target.classList.remove(cls);
    void target.offsetWidth;
    target.classList.add(cls);
    setTimeout(() => target.classList.remove(cls), 700);
  }

  // A win: the check pops, sparks fly, the row floods green, the points fly into your level
  // getTarget is called on arrival, after the screen has re-rendered
  function win(opts) {
    const { check, item, text, tier, getTarget } = opts;
    if (check) check.classList.add('done');
    if (item) item.classList.add('fx-won');
    if (calm()) return 120;
    if (check) {
      const c = centerOf(check);
      burst(c.x, c.y, SPARKS[tier] || 12, tier === 'late' ? ['#FF7A1A', '#8D93B8'] : WIN_COLORS);
      const target = getTarget && getTarget();
      number(c.x, c.y - 6, text, 'win', target && target.offsetParent ? target : null).then(() => bump(getTarget && getTarget(), 'fx-gain'));
    }
    if (item) setTimeout(() => item.classList.add('fx-out'), 430);
    return 620;
  }

  // A loss: the row shakes, drains of colour and drops; the points fall; the screen edges flash red
  function lose(opts) {
    const { item, anchor, text, getTarget } = opts;
    flash();
    if (calm()) return 0;
    if (item) {
      item.classList.add('fx-lost');
      setTimeout(() => item.classList.add('fx-drop'), 420);
    }
    const from = anchor || item;
    if (from) {
      const c = centerOf(from);
      number(c.x, c.y, text, 'lose');
    }
    setTimeout(() => bump(getTarget && getTarget(), 'fx-hit'), 200);
    return item ? 820 : 300;
  }

  // Confetti across the whole screen: for clearing the day
  function rain() {
    if (calm()) return;
    const W = window.innerWidth, H = window.innerHeight;
    for (let i = 0; i < 70; i++) {
      const p = document.createElement('i');
      p.className = 'fx-spark';
      p.style.background = WIN_COLORS[i % WIN_COLORS.length];
      p.style.width = `${6 + Math.random() * 6}px`;
      p.style.height = `${8 + Math.random() * 8}px`;
      document.body.appendChild(p);
      const x = Math.random() * W, drift = (Math.random() - 0.5) * 160, spin = (Math.random() - 0.5) * 900;
      play(p, [
        { transform: `translate(${x}px, -20px) rotate(0deg)`, opacity: 1 },
        { transform: `translate(${x + drift}px, ${H + 20}px) rotate(${spin}deg)`, opacity: 0.9 }
      ], { duration: 1600 + Math.random() * 1400, delay: Math.random() * 500, easing: 'cubic-bezier(.3,.2,.6,1)', fill: 'backwards' });
    }
  }

  // Nothing left due today (or overdue)?
  function dayCleared(data, now) {
    return !data.active_tasks.some(t => ['overdue', 'today'].includes(M.Engine.bucketFor(t.deadline, now)));
  }

  function flash() {
    if (calm()) return;
    const v = document.createElement('div');
    v.className = 'fx-vignette';
    document.body.appendChild(v);
    setTimeout(() => v.remove(), 950);
  }

  const fx = { bindPress, burst, win, lose, flash, rain, dayCleared, calm };

  M.UI = {
    esc, icon, el, fx, sourceOf, sourceLink, openSource, sourceIcon, openProject, SOURCES,
    fmtNum, fmtTime, fmtDay, fmtShortDate, fmtMonth, fmtDuration, fmtSigned, toHHMM, tierOf, ppTag,
    popover, closePopover, menu, dialog, confirm, closeTop, isLayerOpen,
    toast, whenPicker, defaultDue
  };
})();
