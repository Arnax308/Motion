/* ==========================================================================
   MOTION TOUR — the first-run walkthrough. Shared by the laptop and phone apps:
   each passes its own steps. A step spotlights an element (or none, for a
   centred card), can carry an illustration (Tour.art), and explains it.
   Back, Next and Skip move through them; arrow keys and Esc work too.
   ========================================================================== */

(function () {
  const M = window.Motion;
  const { UI, Platform } = M;
  const { esc, icon } = UI;
  const DONE_KEY = 'motion-tour-done';
  const PAD = 6;

  let active = null;

  // steps: [{ target?: selector or () => element, icon, tone?, art?: html, title, text | html, before?: () => void }]
  // Resolves when the tour is finished or skipped.
  function start(steps) {
    if (active) active.finish();
    return new Promise(resolve => {
      let i = 0;
      const root = UI.el(`<div class="tour" role="dialog" aria-modal="true" aria-label="Motion tour">
        <div class="tour-block"></div>
        <div class="tour-spot" hidden></div>
        <div class="tour-card">
          <div class="tour-progress" aria-hidden="true"></div>
          <div class="tour-content" aria-live="polite"></div>
          <div class="tour-foot">
            <button type="button" class="tour-skip" data-skip>Skip tour</button>
            <span class="tour-count"></span>
            <button type="button" class="tour-btn ghost" data-back aria-label="Back">${icon('arrow-left')}</button>
            <button type="button" class="tour-btn" data-next><span></span>${icon('arrow-right')}</button>
          </div>
        </div>
      </div>`);
      const spot = root.querySelector('.tour-spot');
      const card = root.querySelector('.tour-card');
      const content = root.querySelector('.tour-content');
      document.body.appendChild(root);

      function targetOf(step) {
        if (!step.target) return null;
        const el = typeof step.target === 'function' ? step.target() : document.querySelector(step.target);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return r.width && r.height ? el : null;
      }

      function place() {
        const step = steps[i];
        const el = targetOf(step);
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const w = Math.min(el ? 400 : 480, vw - 24);
        card.style.width = `${w}px`;
        if (!el) {
          spot.hidden = true;
          card.classList.add('centred');
          card.style.left = `${(vw - w) / 2}px`;
          card.style.top = `${Math.max(12, (vh - card.offsetHeight) / 2)}px`;
          return;
        }
        card.classList.remove('centred');
        const r = el.getBoundingClientRect();
        spot.hidden = false;
        Object.assign(spot.style, {
          left: `${r.left - PAD}px`, top: `${r.top - PAD}px`,
          width: `${r.width + PAD * 2}px`, height: `${r.height + PAD * 2}px`
        });
        // Below the target if it fits, else above, else beside it
        const h = card.offsetHeight;
        let top;
        let beside = false;
        if (r.bottom + PAD + 14 + h <= vh - 12) top = r.bottom + PAD + 14;
        else if (r.top - PAD - 14 - h >= 12) top = r.top - PAD - 14 - h;
        else { top = Math.max(12, Math.min(vh - h - 12, r.top)); beside = true; }
        let left = r.left + r.width / 2 - w / 2;
        if (beside) {
          if (r.right + PAD + 14 + w <= vw - 12) left = r.right + PAD + 14;
          else if (r.left - PAD - 14 - w >= 12) left = r.left - PAD - 14 - w;
        }
        card.style.left = `${Math.max(12, Math.min(vw - w - 12, left))}px`;
        card.style.top = `${top}px`;
      }

      function show() {
        const step = steps[i];
        if (step.before) step.before();
        const el = targetOf(step);
        if (el) el.scrollIntoView({ block: 'nearest' });
        card.dataset.tone = step.tone || 'tang';
        content.innerHTML = `
          ${step.art ? `<div class="tour-stage">${step.art}</div>` : `<div class="tour-ic">${icon(step.icon || 'sparkles')}</div>`}
          <h3 class="tour-title">${esc(step.title)}</h3>
          <div class="tour-text">${step.html || `<p>${esc(step.text)}</p>`}</div>`;
        // Re-run the entrance so each step slides in
        content.classList.remove('in');
        void content.offsetWidth;
        content.classList.add('in');
        root.querySelector('.tour-progress').innerHTML = steps.map((_, k) => `<i class="${k < i ? 'done' : k === i ? 'on' : ''}"></i>`).join('');
        root.querySelector('.tour-count').textContent = `${i + 1} / ${steps.length}`;
        root.querySelector('[data-back]').hidden = i === 0;
        const last = i === steps.length - 1;
        root.querySelector('[data-next] span').textContent = i === 0 ? 'Show me around' : last ? 'Let’s go' : 'Next';
        root.querySelector('[data-skip]').hidden = last;
        // Let the screen settle (a page switch, a scroll) before measuring
        requestAnimationFrame(() => requestAnimationFrame(place));
      }

      function finish() {
        Platform.set(DONE_KEY, '1');
        window.removeEventListener('resize', place);
        document.removeEventListener('keydown', onKey, true);
        root.classList.add('out');
        setTimeout(() => root.remove(), 180);
        active = null;
        resolve();
      }

      function go(d) {
        const n = i + d;
        if (n < 0) return;
        if (n >= steps.length) { finish(); return; }
        i = n;
        show();
      }

      function onKey(e) {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(); }
        else if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); go(1); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); go(-1); }
      }

      root.querySelector('[data-next]').addEventListener('click', () => go(1));
      root.querySelector('[data-back]').addEventListener('click', () => go(-1));
      root.querySelector('[data-skip]').addEventListener('click', finish);
      window.addEventListener('resize', place);
      document.addEventListener('keydown', onKey, true);
      active = { finish };
      show();
      root.querySelector('[data-next]').focus();
    });
  }

  // The tour shows once per device, the first time Motion opens
  async function startIfNew(steps) {
    if (await Platform.get(DONE_KEY)) return;
    await start(steps);
  }

  // ILLUSTRATIONS for the tour's cards. The numbers come from the engine, so they stay true
  // if the rules change. Each piece animates in with a small stagger (--d).
  const num = n => UI.fmtNum(n);

  const art = {
    welcome() {
      return `<div class="ta-welcome">
        <div class="ta-orb">${icon('bolt')}</div>
        <span class="ta-float f1" style="--d:2">${icon('coin')}+150 PP</span>
        <span class="ta-float f2" style="--d:3">${icon('arrow-big-up-lines')}Level up</span>
        <span class="ta-float f3" style="--d:4">${icon('flame')}7-day streak</span>
      </div>`;
    },

    // How high each priority lets a task's base PP go
    caps() {
      const E = M.Engine;
      const max = Math.max(...E.SEVERITY_ORDER.map(k => E.SEVERITY[k].cap));
      return `<div class="ta-caps">${E.SEVERITY_ORDER.map((k, n) => {
        const s = E.SEVERITY[k];
        return `<div class="ta-cap c-${k}" style="--d:${n + 1};--h:${Math.max(12, Math.round(s.cap / max * 100))}%">
          <b>${num(s.cap)}</b><span class="bar"></span><small>${k === 'life_changing' ? 'Life changing' : s.label}</small></div>`;
      }).join('')}</div>`;
    },

    // When it's done: early, on the last day, late
    timing() {
      const E = M.Engine;
      return `<div class="ta-time">
        <div class="ta-track">
          <span class="seg early" style="--d:1"><b>×${E.EARLY_BONUS}</b><small>${E.EARLY_HOURS}h+ early</small></span>
          <span class="seg ontime" style="--d:2"><b>×1</b><small>Last day</small></span>
          <span class="seg late" style="--d:3"><b>×½</b><small>Late</small></span>
          <span class="ta-deadline" style="--d:4"><i></i><em>Deadline</em></span>
        </div>
        <div class="ta-auto" style="--d:5">${icon('alarm')}Still open ${E.AUTO_MISS_HOURS}h after the deadline? It’s marked missed.</div>
      </div>`;
    },

    // Category weights multiply what a task earns
    weights() {
      const sample = [['Study', '#3FD8C2', 1], ['Work', '#5B8CFF', 1.5], ['Side project', '#B57BFF', 2]];
      return `<div class="ta-weights">${sample.map(([name, color, w], n) => `
        <div class="ta-weight" style="--d:${n + 1};--c:${color}">
          <span class="dot"></span><span class="name">${name}</span><b>${w}×</b>
          <span class="meter"><i style="width:${w / 2 * 100}%"></i></span>
        </div>`).join('')}
        <div class="ta-caption" style="--d:4">For example: you pick the weights</div></div>`;
    },

    // One task worked through, start to finish, using the real rules
    example() {
      const E = M.Engine;
      const data = { categories: [{ name: 'Work', weight: 1.5 }], active_tasks: [], history: [] };
      const now = new Date();
      const task = { id: 'x', title: 'Report', category: 'Work', severity: 'high', base_pp: 100, deadline: new Date(now.getTime() + 3 * 86400e3).toISOString() };
      const b = E.ppBreakdown(data, task, now);
      const miss = E.missPenalty(task, data);
      return `<div class="ta-example">
        <div class="ta-task" style="--d:1"><span class="dot"></span><b>Write the report</b><small>High · base 100 · Work 1.5× · due in 3 days</small></div>
        <div class="ta-sum">
          <span class="ta-chip" style="--d:2"><small>Base</small>100</span><i style="--d:3">×</i>
          <span class="ta-chip early" style="--d:4"><small>Early</small>${E.EARLY_BONUS}</span><i style="--d:5">×</i>
          <span class="ta-chip" style="--d:6"><small>Work</small>1.5</span><i style="--d:7">=</i>
          <span class="ta-chip total" style="--d:8"><small>You earn</small>+${num(b.total)}</span>
        </div>
        <div class="ta-miss" style="--d:9">${icon('circle-x')}Miss it and you lose <b>${num(miss)} PP</b></div>
      </div>`;
    },

    // What each level costs, and the titles along the way
    levels() {
      const E = M.Engine;
      const rows = [2, 3, 4, 10].map((lv, n) => `<div class="ta-lv" style="--d:${n + 1}"><span>Level ${lv}</span><b>${num(E.levelStart(lv))} PP</b></div>`).join('');
      const bands = E.TITLE_BANDS;
      return `<div class="ta-levels">
        <div class="ta-ring" style="--d:1"><svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="27"></circle><circle class="fill" cx="32" cy="32" r="27"></circle></svg><b>3</b></div>
        <div class="ta-lvs">${rows}</div>
        <div class="ta-titles" style="--d:6">${esc(bands[0].title)} ${icon('arrow-right')} … ${icon('arrow-right')} ${esc(bands[bands.length - 1].title)}</div>
      </div>`;
    },

    done() {
      return `<div class="ta-done"><div class="ta-orb">${icon('rocket')}</div>
        ${[1, 2, 3, 4, 5, 6].map(n => `<span class="spark s${n}" style="--d:${n}"></span>`).join('')}</div>`;
    }
  };

  // The steps that explain PP, the same on both apps
  function ppSteps() {
    const E = M.Engine;
    return [
      { tone: 'gold', art: art.caps(), title: 'Every task is worth PP', html: `<p>You decide how much a task is worth, up to a limit set by its <b>priority</b>. Small chores stay small; the things that change your life can be worth up to ${num(E.SEVERITY.life_changing.cap)}.</p>` },
      { tone: 'pitch', art: art.timing(), title: 'Finish early, earn more', html: `<p>Done <b>${E.EARLY_HOURS} hours or more before the deadline</b>: ×${E.EARLY_BONUS}. On the last day: the base PP. Late: half. Rescheduling also halves it, so plan honestly.</p>` },
      { tone: 'flood', art: art.weights(), title: 'Categories weigh in', html: '<p>Each category has a weight that multiplies the PP its tasks earn. Give more weight to what matters most to you in <b>Settings › Categories</b>.</p>' },
      { tone: 'tang', art: art.example(), title: 'Putting it together', html: `<p>Base × timing × category, rounded. Missing a task <b>costs exactly what it could have earned</b>, so a big task is a big risk too. ${M.P ? 'Tap any task to see its own sum.' : 'Click the <b>ⓘ</b> beside any task’s PP to see its own sum.'}</p>` },
      { tone: 'violet', art: art.levels(), title: 'Levels and titles', html: `<p>PP builds your level. Level 2 takes ${num(E.levelStart(2))} PP, and each level after takes ${num(E.LEVEL_STEP)} more than the last. Climb ${E.TITLE_BANDS.length} titles and keep a daily streak going.</p>` }
    ];
  }

  M.Tour = { start, startIfNew, art, ppSteps, isOpen: () => !!active, close: () => { if (active) active.finish(); } };
})();
