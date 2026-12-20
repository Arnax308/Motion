// The repeat picker shared by the laptop and the phone: how often a task comes back (every
// day, every 1-4 weeks, every 1-12 months, every year) or a list of dates you pick yourself.
(function () {
  const M = (window.Motion = window.Motion || {});
  const Engine = M.Engine;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const icon = n => `<i class="ti ti-${n}" aria-hidden="true"></i>`;

  const KINDS = [['none', 'Never'], ['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly'], ['yearly', 'Yearly'], ['custom', 'Dates']];
  const MAX_DATES = 60;

  const ordinal = n => n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');
  const fmtKey = k => Engine.keyToDate(k).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  const fmtMonth = d => d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

  // opts: { value: { recurring, repeat_every, repeat_dates }, due: Date, onChange(value) }
  function create(opts) {
    const v = Engine.repeatFields(opts.value || { recurring: 'none' });
    let due = new Date(opts.due || Date.now());
    const every = { weekly: v.recurring === 'weekly' ? v.repeat_every || 1 : 1, monthly: v.recurring === 'monthly' ? v.repeat_every || 1 : 1 };
    let dates = v.recurring === 'custom' ? (v.repeat_dates || []).slice() : [];
    let kind = v.recurring || 'none';
    let calMonth = new Date(due.getFullYear(), due.getMonth(), 1);

    const root = document.createElement('div');
    root.className = 'rp';
    root.innerHTML = `<div class="rp-kinds" role="radiogroup" aria-label="Repeat">${KINDS.map(([k, l]) =>
      `<button type="button" role="radio" data-kind="${k}">${l}</button>`).join('')}</div>
      <div class="rp-body"></div>
      <p class="rp-summary"></p>`;
    const body = root.querySelector('.rp-body');
    const summary = root.querySelector('.rp-summary');

    function value() {
      if (kind === 'weekly' || kind === 'monthly') return { recurring: kind, repeat_every: every[kind] };
      if (kind === 'custom') return dates.length ? { recurring: 'custom', repeat_dates: dates.slice().sort() } : { recurring: 'none' };
      return { recurring: kind };
    }

    function changed() {
      render();
      if (opts.onChange) opts.onChange(value());
    }

    function summaryText() {
      const weekday = due.toLocaleDateString(undefined, { weekday: 'long' });
      const time = due.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
      switch (kind) {
        case 'daily': return `A new copy every day at ${time}.`;
        case 'weekly': return every.weekly === 1 ? `Every ${weekday} at ${time}.` : `Every ${every.weekly} weeks on ${weekday} at ${time}.`;
        case 'monthly': {
          const gap = every.monthly === 1 ? 'every month' : `every ${every.monthly} months`;
          return `On the ${ordinal(due.getDate())} ${gap} at ${time}${due.getDate() > 28 ? ', or the month’s last day' : ''}.`;
        }
        case 'yearly': return `Every year on ${due.toLocaleDateString(undefined, { day: 'numeric', month: 'long' })} at ${time}.`;
        case 'custom': return dates.length
          ? `${dates.length} date${dates.length === 1 ? '' : 's'}, each due at ${time}. Motion makes a task only for these dates.`
          : 'Pick the dates this task is due. Motion makes a task only for those dates.';
        default: return 'A one-off task.';
      }
    }

    function slider(k, max, unit) {
      const n = every[k];
      const ticks = Array.from({ length: max }, (_, i) => i + 1);
      const tickLabel = i => (k === 'weekly' ? `${i}w` : `${i}m`);
      return `<div class="rp-gap">
        <div class="rp-gap-head"><span>Every</span><b>${n === 1 ? unit : `${n} ${unit}s`}</b></div>
        <input type="range" min="1" max="${max}" step="1" value="${n}" data-gap="${k}" aria-label="Every how many ${unit}s">
        <div class="rp-ticks">${ticks.map(i => `<span class="${i === n ? 'on' : ''}">${max > 6 && i % 3 && i !== 1 ? '' : tickLabel(i)}</span>`).join('')}</div>
      </div>`;
    }

    function calendar() {
      const today = Engine.startOfDay(new Date());
      const y = calMonth.getFullYear();
      const m = calMonth.getMonth();
      const lead = (new Date(y, m, 1).getDay() + 6) % 7;
      const days = new Date(y, m + 1, 0).getDate();
      const atStart = y === today.getFullYear() && m === today.getMonth();
      let cells = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map(d => `<span class="wd">${d}</span>`).join('');
      for (let i = 0; i < lead; i++) cells += '<span></span>';
      for (let d = 1; d <= days; d++) {
        const date = new Date(y, m, d);
        const k = Engine.dateKey(date);
        const cls = [dates.includes(k) ? 'on' : '', k === Engine.dateKey(today) ? 'today' : ''].join(' ');
        cells += `<button type="button" data-date="${k}" class="${cls}" ${date < today ? 'disabled' : ''} aria-pressed="${dates.includes(k)}">${d}</button>`;
      }
      const chips = dates.slice().sort().map(k => `<button type="button" class="rp-date" data-remove="${k}" aria-label="Remove ${fmtKey(k)}">${fmtKey(k)}${icon('x')}</button>`).join('');
      return `<div class="rp-cal">
          <div class="rp-cal-head">
            <button type="button" class="rp-nav" data-month="-1" ${atStart ? 'disabled' : ''} aria-label="Previous month">${icon('chevron-left')}</button>
            <span>${fmtMonth(calMonth)}</span>
            <button type="button" class="rp-nav" data-month="1" aria-label="Next month">${icon('chevron-right')}</button>
          </div>
          <div class="rp-grid">${cells}</div>
        </div>
        ${dates.length ? `<div class="rp-dates">${chips}<button type="button" class="rp-clear" data-clear>Clear</button></div>` : ''}`;
    }

    function render() {
      root.querySelectorAll('[data-kind]').forEach(b => {
        b.classList.toggle('on', b.dataset.kind === kind);
        b.setAttribute('aria-checked', b.dataset.kind === kind);
      });
      body.innerHTML = kind === 'weekly' ? slider('weekly', Engine.REPEAT_MAX.weekly, 'week')
        : kind === 'monthly' ? slider('monthly', Engine.REPEAT_MAX.monthly, 'month')
          : kind === 'custom' ? calendar() : '';
      body.hidden = !body.innerHTML;
      summary.textContent = summaryText();
      if (opts.onResize) opts.onResize();
    }

    root.addEventListener('click', e => {
      const t = e.target;
      const k = t.closest('[data-kind]');
      if (k) {
        kind = k.dataset.kind;
        // Starting a date list from the task's own due date saves a tap
        if (kind === 'custom' && !dates.length && due >= Engine.startOfDay(new Date())) dates = [Engine.dateKey(due)];
        return changed();
      }
      const d = t.closest('[data-date]');
      if (d && !d.disabled) {
        const key = d.dataset.date;
        dates = dates.includes(key) ? dates.filter(x => x !== key) : dates.length < MAX_DATES ? dates.concat(key) : dates;
        return changed();
      }
      const r = t.closest('[data-remove]');
      if (r) { dates = dates.filter(x => x !== r.dataset.remove); return changed(); }
      if (t.closest('[data-clear]')) { dates = []; return changed(); }
      const nav = t.closest('[data-month]');
      if (nav && !nav.disabled) { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + Number(nav.dataset.month), 1); render(); }
    });
    root.addEventListener('input', e => {
      const g = e.target.closest('[data-gap]');
      if (!g) return;
      every[g.dataset.gap] = Number(g.value);
      // Update in place so the slider keeps its grip while dragging
      const n = every[g.dataset.gap];
      const unit = g.dataset.gap === 'weekly' ? 'week' : 'month';
      root.querySelector('.rp-gap-head b').textContent = n === 1 ? unit : `${n} ${unit}s`;
      root.querySelectorAll('.rp-ticks span').forEach((s, i) => s.classList.toggle('on', i + 1 === n));
      summary.textContent = summaryText();
      if (opts.onChange) opts.onChange(value());
    });

    render();
    return {
      el: root,
      get: value,
      // The due date drives the summary ("every Thursday") and where the calendar opens
      setDue(d) { due = new Date(d); render(); }
    };
  }

  // For a task being saved: custom dates decide its due date, the first listed date from today
  // on (or from its current date, if it's overdue and still listed). The clock time stays.
  function applyDates(fields, deadline) {
    const d = new Date(deadline);
    if (fields.recurring !== 'custom' || !fields.repeat_dates || !fields.repeat_dates.length) return d;
    const today = Engine.dateKey(new Date());
    const own = Engine.dateKey(d);
    const from = fields.repeat_dates.includes(own) && own < today ? own : today;
    const key = fields.repeat_dates.find(k => k >= from) || fields.repeat_dates[fields.repeat_dates.length - 1];
    const x = Engine.keyToDate(key);
    x.setHours(d.getHours(), d.getMinutes(), 0, 0);
    return x;
  }

  // Puts a picked repeat on a saved task. Custom dates can move its due date; a monthly task
  // keeps the day of the month it was set up on.
  function applyTo(t, repeat) {
    const keepDay = t.recurring === repeat.recurring ? t.repeat_day : undefined;
    delete t.repeat_every;
    delete t.repeat_dates;
    delete t.repeat_day;
    Object.assign(t, Engine.repeatFields(repeat));
    if (keepDay !== undefined) t.repeat_day = keepDay;
    t.deadline = applyDates(repeat, t.deadline).toISOString();
    Engine.normalizeRepeat(t);
    return t;
  }

  // A short label for a button or chip: "Every 2 weeks", "3 dates"
  function shortLabel(r, none) {
    if (!Engine.isRepeating(r)) return none || 'Never';
    if (r.recurring === 'custom') return `${r.repeat_dates.length} date${r.repeat_dates.length === 1 ? '' : 's'}`;
    return Engine.repeatText(r);
  }

  M.RepeatPicker = { create, applyDates, applyTo, shortLabel, KINDS };
})();
