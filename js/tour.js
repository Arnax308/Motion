/* ==========================================================================
   MOTION TOUR — the first-run walkthrough. Shared by the laptop and phone apps:
   each passes its own steps. A step spotlights an element (or none, for a
   centred card) and explains it; Back, Next and Skip move through them.
   ========================================================================== */

(function () {
  const M = window.Motion;
  const { UI, Platform } = M;
  const { esc, icon } = UI;
  const DONE_KEY = 'motion-tour-done';
  const PAD = 6;

  let active = null;

  // steps: [{ target?: selector or () => element, icon, title, text, before?: () => void }]
  // Resolves when the tour is finished or skipped.
  function start(steps) {
    if (active) active.finish();
    return new Promise(resolve => {
      let i = 0;
      const root = UI.el(`<div class="tour" role="dialog" aria-modal="true" aria-label="Motion tour">
        <div class="tour-block"></div>
        <div class="tour-spot" hidden></div>
        <div class="tour-card">
          <div class="tour-ic"></div>
          <div class="tour-step"></div>
          <h3 class="tour-title"></h3>
          <p class="tour-text"></p>
          <div class="tour-foot">
            <button type="button" class="tour-skip" data-skip>Skip tour</button>
            <span class="tour-dots"></span>
            <button type="button" class="tour-btn ghost" data-back>Back</button>
            <button type="button" class="tour-btn" data-next>Next</button>
          </div>
        </div>
      </div>`);
      const spot = root.querySelector('.tour-spot');
      const card = root.querySelector('.tour-card');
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
        const w = Math.min(380, vw - 24);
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
        if (r.bottom + PAD + 12 + h <= vh - 12) top = r.bottom + PAD + 12;
        else if (r.top - PAD - 12 - h >= 12) top = r.top - PAD - 12 - h;
        else top = Math.max(12, Math.min(vh - h - 12, r.top));
        let left = r.left + r.width / 2 - w / 2;
        const besideRight = r.right + PAD + 12;
        if (top === Math.max(12, Math.min(vh - h - 12, r.top)) && besideRight + w <= vw - 12) left = besideRight;
        card.style.left = `${Math.max(12, Math.min(vw - w - 12, left))}px`;
        card.style.top = `${top}px`;
      }

      function show() {
        const step = steps[i];
        if (step.before) step.before();
        const el = targetOf(step);
        if (el) el.scrollIntoView({ block: 'nearest' });
        root.querySelector('.tour-ic').innerHTML = icon(step.icon || 'sparkles');
        root.querySelector('.tour-step').textContent = `${i + 1} of ${steps.length}`;
        root.querySelector('.tour-title').textContent = step.title;
        root.querySelector('.tour-text').innerHTML = step.html || esc(step.text);
        root.querySelector('.tour-dots').innerHTML = steps.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('');
        root.querySelector('[data-back]').hidden = i === 0;
        root.querySelector('[data-next]').textContent = i === steps.length - 1 ? 'Get started' : 'Next';
        root.querySelector('[data-skip]').hidden = i === steps.length - 1;
        // Let the screen settle (a page switch, a scroll) before measuring
        requestAnimationFrame(() => requestAnimationFrame(place));
      }

      function finish() {
        Platform.set(DONE_KEY, '1');
        window.removeEventListener('resize', place);
        document.removeEventListener('keydown', onKey, true);
        root.remove();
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

  M.Tour = { start, startIfNew, isOpen: () => !!active, close: () => { if (active) active.finish(); } };
})();
