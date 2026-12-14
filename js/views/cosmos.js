/* ==========================================================================
   COSMOS — the Orbit view of the task pages. "Now" is a sun; tasks are
   planets whose distance is the time left, colour the category, size the
   reward. Overdue ones fall into the sun.
   A canvas draws the backdrop (stars, sun, orbits); tasks are DOM
   buttons on top, so they stay clickable, focusable and work with UI.fx.
   tasks.js builds the hover-card HTML; this module only places and animates.
   ========================================================================== */

(function () {
  const M = window.Motion;
  const TAU = Math.PI * 2;
  const H24 = 864e5;
  const SIZES = {
    orbit: { bronze: 18, silver: 23, gold: 30, elite: 40 }

  };

  const calm = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  function hash01(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return ((h >>> 0) % 100000) / 100000;
  }
  function rgb(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
    if (!m) return [141, 147, 184];
    const n = parseInt(m[1], 16);
    return [n >> 16 & 255, n >> 8 & 255, n & 255];
  }
  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

  // Seeded starfield, the same every time
  function starfield(n) {
    let s = 7;
    const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    return Array.from({ length: n }, () => ({ x: rnd(), y: rnd(), r: rnd() < 0.9 ? 0.4 + rnd() * 0.7 : 1.1 + rnd() * 0.7, a: 0.25 + rnd() * 0.6, sp: 0.4 + rnd() * 1.6, ph: rnd() * TAU, d: 0.3 + rnd() * 0.7 }));
  }

  function create(host, mode) {
    const el = document.createElement('div');
    el.className = `cosmos cz-${mode}`;
    el.innerHTML = `<canvas class="cz-canvas" aria-hidden="true"></canvas>
      <div class="cz-layer"></div>
      <div class="cz-hud"></div>
      <div class="cz-card" hidden></div>`;
    host.appendChild(el);
    const canvas = el.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    const layer = el.querySelector('.cz-layer');
    const hud = el.querySelector('.cz-hud');
    const card = el.querySelector('.cz-card');

    const st = {
      W: 0, H: 0, model: null, nodes: new Map(), stars: starfield(240),
      T: 0, last: 0, raf: 0, born: performance.now(),
      rot: 0, rotVel: 0, tilt: 0.68, drag: null, hover: null, pinned: null,
      mx: 0, my: 0, effects: [], meteor: null, nextMeteor: performance.now() + 4000,
      positions: new Map() // last place of each node, for effects when one leaves
    };

    // NODES ---------------------------------------------------------------
    function nodeHtml(it) {
      return `<button class="cz-body" data-act="peek" aria-label="${M.UI.esc(it.aria)}"></button>${it.showLabel ? `<span class="cz-label"><span>${M.UI.esc(it.title)}</span><em>${M.UI.esc(it.when)}</em></span>` : ''}`;
    }

    function sync(items) {
      const keep = new Set(items.map(i => i.key));
      st.nodes.forEach((n, key) => {
        if (keep.has(key)) return;
        const p = st.positions.get(key);
        if (p && n.el.classList.contains('fx-won')) burstAt(p.x, p.y, p.color, true);
        n.el.remove();
        st.nodes.delete(key);
      });
      items.forEach((it, idx) => {
        let n = st.nodes.get(it.key);
        const sig = [it.cls, it.size, it.color, it.title, it.showLabel, it.aria, it.when].join('|');
        if (!n) {
          const div = document.createElement('div');
          div.dataset.key = it.key;
          div.dataset.id = it.id;
          n = { el: div, sig: '' };
          if (!calm()) div.style.animationDelay = `${(idx % 12) * 40}ms`;
          layer.appendChild(div);
          st.nodes.set(it.key, n);
        }
        if (n.sig !== sig) {
          n.el.className = `cz-node ${it.cls}`;
          n.el.style.setProperty('--c', it.color);
          n.el.style.setProperty('--s', `${it.size}px`);
          n.el.style.setProperty('--tw', `${(hash01(it.key) * 3).toFixed(2)}s`);
          n.el.innerHTML = nodeHtml(it);
          n.sig = sig;
        }
        n.it = it;
      });
      if (st.pinned && !st.nodes.has(st.pinned)) unpin();
    }

    // CARD ------------------------------------------------------------------
    function showCard(key) {
      const n = st.nodes.get(key);
      if (!n) return;
      if (card.dataset.key !== key) {
        card.dataset.key = key;
        card.dataset.id = n.it.id;
        card.style.setProperty('--c', n.it.color);
        card.innerHTML = n.it.card;
      }
      card.hidden = false;
      card.classList.toggle('pinned', st.pinned === key);
      placeCard();
    }
    function hideCard() { card.hidden = true; card.classList.remove('pinned'); delete card.dataset.key; }
    function placeCard() {
      if (card.hidden) return;
      const p = st.positions.get(card.dataset.key);
      if (!p) return;
      const cw = card.offsetWidth, ch = card.offsetHeight, gap = p.s / 2 + 14;
      let x = p.x + gap, y = p.y - ch / 2;
      if (x + cw > st.W - 10) x = p.x - gap - cw;
      card.style.translate = `${clamp(x, 10, st.W - cw - 10)}px ${clamp(y, 10, st.H - ch - 10)}px`;
    }
    function pin(key) { st.pinned = key; showCard(key); }
    function unpin() { st.pinned = null; if (st.hover) showCard(st.hover); else hideCard(); }

    layer.addEventListener('pointerover', e => {
      const node = e.target.closest('.cz-node');
      if (!node) return;
      st.hover = node.dataset.key;
      if (!st.pinned) showCard(st.hover);
    });
    layer.addEventListener('pointerout', e => {
      const node = e.target.closest('.cz-node');
      if (!node || node.contains(e.relatedTarget)) return;
      st.hover = null;
      if (!st.pinned) hideCard();
    });
    layer.addEventListener('focusin', e => { const node = e.target.closest('.cz-node'); if (node && !st.pinned) { st.hover = node.dataset.key; showCard(st.hover); } });
    layer.addEventListener('focusout', () => { if (!st.pinned) { st.hover = null; hideCard(); } });
    layer.addEventListener('click', e => {
      const node = e.target.closest('.cz-node');
      if (!node) return;
      const key = node.dataset.key;
      if (st.pinned === key) unpin(); else pin(key);
    });
    el.addEventListener('keydown', e => { if (e.key === 'Escape' && st.pinned) { unpin(); e.stopPropagation(); } });

    // DRAG (orbit: turn and tilt the system) --------------------------------
    canvas.addEventListener('pointerdown', e => {
      if (st.pinned) unpin();
      st.drag = { x: e.clientX, y: e.clientY };
      st.rotVel = 0;
      canvas.setPointerCapture(e.pointerId);
      el.classList.add('grabbing');
    });
    canvas.addEventListener('pointermove', e => {
      const r = el.getBoundingClientRect();
      st.mx = (e.clientX - r.left) / r.width - 0.5; st.my = (e.clientY - r.top) / r.height - 0.5;
      if (!st.drag) return;
      const dx = e.clientX - st.drag.x, dy = e.clientY - st.drag.y;
      st.drag = { x: e.clientX, y: e.clientY };
      st.rot += dx * 0.006;
      st.rotVel = dx * 0.006 * 60;
      st.tilt = clamp(st.tilt + dy * 0.003, 0.3, 0.8);
    });
    const release = () => { st.drag = null; el.classList.remove('grabbing'); };
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);

    // EFFECTS ---------------------------------------------------------------
    function burstAt(x, y, color, big) {
      if (calm()) return;
      st.effects.push({ x, y, c: rgb(color), t: 0, big });
    }

    // LAYOUT: ORBIT -----------------------------------------------------------
    function orbitGeometry() {
      const { W, H } = st;
      const Rmax = Math.min(W * 0.48, (H * 0.45) / st.tilt);
      const sunR = clamp(Rmax * 0.085, 26, 40);
      const order = ['today', 'tomorrow', 'week', 'later'];
      const present = new Set([...st.nodes.values()].map(n => n.it.bucket));
      const used = order.filter(k => present.has(k) || k === 'today');
      const r0 = Math.max(sunR * 3.6, Rmax * 0.3), span = (Rmax - r0) / used.length;
      const bands = { overdue: [sunR * 1.4, r0 - span * 0.25] };
      used.forEach((k, i) => { bands[k] = [r0 + span * i, r0 + span * (i + 0.78)]; });
      order.forEach(k => { if (!bands[k]) bands[k] = bands[used[used.length - 1]]; });
      return { cx: W / 2, cy: H * 0.5, Rmax, sunR, bands, used };
    }

    function orbitRadius(it, g, now) {
      const b = g.bands[it.bucket] || g.bands.later;
      const t = it.deadline, d0 = M.Engine.startOfDay(now).getTime();
      let f;
      if (it.bucket === 'overdue') f = 1 - clamp((now - t) / (72 * 36e5), 0, 1);
      else if (it.bucket === 'today') f = clamp((t - now) / Math.max(36e5, d0 + H24 - now), 0, 1);
      else if (it.bucket === 'tomorrow') f = clamp((t - d0 - H24) / H24, 0, 1);
      else if (it.bucket === 'week') f = clamp((t - d0 - 2 * H24) / (5 * H24), 0, 1);
      else f = clamp(Math.log(Math.max(1, (t - now) / (7 * H24))) / Math.log(8), 0, 1);
      return lerp(b[0], b[1], f);
    }

    function layoutOrbit(time) {
      const g = orbitGeometry(), now = st.model.now.getTime();
      st.geo = g;
      st.nodes.forEach((n, key) => {
        const it = n.it;
        const r = orbitRadius(it, g, now);
        const w = (it.bucket === 'overdue' ? 0.22 : 0.05) * Math.pow(g.sunR * 2.25 / r, 1.2) + 0.012;
        const th = hash01(it.key) * TAU + st.T * w + st.rot;
        const sin = Math.sin(th);
        const x = g.cx + r * Math.cos(th), y = g.cy + r * sin * st.tilt;
        const depth = (sin + 1) / 2;
        const sc = 0.72 + 0.28 * depth;
        n.el.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
        n.el.style.scale = sc.toFixed(3);
        n.el.style.zIndex = String(100 + Math.round(y));
        n.el.style.opacity = (0.55 + 0.45 * depth).toFixed(2);
        const back = sin < -0.3;
        if (back !== n.back) { n.el.classList.toggle('back', back); n.back = back; }
        n.r = r; n.th = th; n.w = w;
        st.positions.set(key, { x, y, s: it.size * sc, color: it.color });
      });
    }

    function drawOrbit(time) {
      const g = st.geo, { cx, cy, sunR } = g, still = calm();
      const now = st.model.now;
      // Band guides: one dashed ellipse per band, labelled at the front
      ctx.save();
      ctx.font = '700 10px ui-monospace, Consolas, monospace';
      ctx.textAlign = 'center';
      const used = new Set([...st.nodes.values()].map(n => n.it.bucket));
      const labels = { today: 'TODAY', tomorrow: 'TOMORROW', week: 'THIS WEEK', later: 'LATER' };
      g.used.forEach(k => {
        const [a, b] = g.bands[k];
        const R = (a + b) / 2;
        ctx.setLineDash([2, 6]);
        ctx.strokeStyle = used.has(k) ? 'rgba(200,206,255,0.16)' : 'rgba(200,206,255,0.06)';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.ellipse(cx, cy, R, R * st.tilt, 0, 0, TAU); ctx.stroke();
        ctx.setLineDash([]);
        if (used.has(k)) {
          let text = labels[k];
          if (k === 'today') text += ` · ${M.UI.fmtDuration(M.Engine.startOfDay(now).getTime() + H24 - now)} LEFT`;
          if (k === 'tomorrow') text += ` · ${M.Engine.addDays(now, 1).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).toUpperCase()}`;
          ctx.fillStyle = 'rgba(200,206,255,0.42)';
          ctx.fillText(text, cx, cy + R * st.tilt + 16);
        }
      });
      // Each planet trails a fading arc of its own orbit
      st.nodes.forEach(n => {
        const it = n.it, c = rgb(it.color);
        const span = it.bucket === 'overdue' ? 1.4 : 0.9;
        const steps = 18;
        for (let i = 0; i < steps; i++) {
          const a0 = n.th - span * (i / steps), a1 = n.th - span * ((i + 1) / steps);
          ctx.beginPath();
          ctx.moveTo(cx + n.r * Math.cos(a0), cy + n.r * Math.sin(a0) * st.tilt);
          ctx.lineTo(cx + n.r * Math.cos(a1), cy + n.r * Math.sin(a1) * st.tilt);
          ctx.strokeStyle = rgba(it.late ? [255, 77, 60] : c, 0.5 * (1 - i / steps) * (0.5 + 0.5 * (Math.sin(a0) + 1) / 2));
          ctx.lineWidth = it.late ? 2.4 : 1.6;
          ctx.stroke();
        }
      });
      // The sun: now
      const pulse = still ? 0 : Math.sin(time / 900) * 0.04;
      const halo = ctx.createRadialGradient(cx, cy, sunR * 0.4, cx, cy, sunR * 4.2);
      halo.addColorStop(0, 'rgba(255,140,40,0.34)');
      halo.addColorStop(0.35, 'rgba(255,77,141,0.10)');
      halo.addColorStop(1, 'rgba(255,77,141,0)');
      ctx.fillStyle = halo;
      ctx.beginPath(); ctx.arc(cx, cy, sunR * 4.2, 0, TAU); ctx.fill();
      // Slow corona rays
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(still ? 0 : time / 9000);
      for (let i = 0; i < 12; i++) {
        ctx.rotate(TAU / 12);
        const len = sunR * (1.55 + 0.25 * Math.sin(time / 700 + i * 1.7) * (still ? 0 : 1));
        const gr = ctx.createLinearGradient(0, 0, len, 0);
        gr.addColorStop(0.5, 'rgba(255,160,60,0.22)');
        gr.addColorStop(1, 'rgba(255,120,60,0)');
        ctx.fillStyle = gr;
        ctx.beginPath(); ctx.moveTo(sunR * 0.6, -sunR * 0.16); ctx.lineTo(len, 0); ctx.lineTo(sunR * 0.6, sunR * 0.16); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
      const R = sunR * (1 + pulse);
      const core = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.35, R * 0.1, cx, cy, R);
      core.addColorStop(0, '#FFF4DE');
      core.addColorStop(0.35, '#FFB347');
      core.addColorStop(0.8, '#FF7A1A');
      core.addColorStop(1, '#FF4D6D');
      ctx.fillStyle = core;
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fill();
      // Overdue planets burn: a comet tail pointing away from the sun, and embers
      st.nodes.forEach(n => {
        if (!n.it.late) return;
        const p = st.positions.get(n.el.dataset.key);
        const dx = p.x - cx, dy = p.y - cy, l = Math.hypot(dx, dy) || 1;
        const ux = dx / l, uy = dy / l;
        const len = 26 + 10 * Math.sin(time / 120 + n.th * 3) * (still ? 0 : 1);
        const gr = ctx.createLinearGradient(p.x, p.y, p.x + ux * len, p.y + uy * len);
        gr.addColorStop(0, 'rgba(255,90,50,0.75)');
        gr.addColorStop(1, 'rgba(255,45,85,0)');
        ctx.fillStyle = gr;
        const w = p.s * 0.42;
        ctx.beginPath();
        ctx.moveTo(p.x - uy * w, p.y + ux * w);
        ctx.lineTo(p.x + ux * len, p.y + uy * len);
        ctx.lineTo(p.x + uy * w, p.y - ux * w);
        ctx.closePath(); ctx.fill();
      });
      ctx.restore();
    }

    // FRAME ---------------------------------------------------------------------
    function size() {
      const dpr = window.devicePixelRatio || 1;
      const W = el.clientWidth, H = el.clientHeight;
      if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      st.W = W; st.H = H;
    }

    function drawBackdrop(time) {
      const still = calm();
      st.stars.forEach(s => {
        const tw = still ? 1 : 0.65 + 0.35 * Math.sin(time / 1000 * s.sp + s.ph);
        const px = -st.rot * 14 * s.d;
        const x = ((s.x * st.W + px) % st.W + st.W) % st.W, y = s.y * st.H;
        ctx.fillStyle = `rgba(225,230,255,${(s.a * tw).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(x, y, s.r, 0, TAU); ctx.fill();
      });
      // Now and then, a shooting star
      if (!still && !st.meteor && time > st.nextMeteor) {
        st.meteor = { x: Math.random() * st.W * 0.7 + st.W * 0.2, y: Math.random() * st.H * 0.35, t: 0, a: Math.PI * (0.78 + Math.random() * 0.12) };
        st.nextMeteor = time + 9000 + Math.random() * 9000;
      }
      if (st.meteor) {
        const m = st.meteor, len = 120, k = m.t;
        const hx = m.x + Math.cos(m.a) * 420 * k, hy = m.y + Math.sin(m.a) * 420 * k;
        const gr = ctx.createLinearGradient(hx, hy, hx - Math.cos(m.a) * len, hy - Math.sin(m.a) * len);
        const alpha = Math.sin(Math.PI * k);
        gr.addColorStop(0, `rgba(255,255,255,${0.85 * alpha})`);
        gr.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.strokeStyle = gr; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx - Math.cos(m.a) * len, hy - Math.sin(m.a) * len); ctx.stroke();
      }
    }

    function drawEffects(dt) {
      st.effects = st.effects.filter(fx => {
        fx.t += dt / (fx.big ? 0.9 : 0.7);
        if (fx.t >= 1) return false;
        const e = 1 - Math.pow(1 - fx.t, 3);
        const R = (fx.big ? 70 : 42) * e;
        ctx.strokeStyle = rgba(fx.c, 0.8 * (1 - fx.t));
        ctx.lineWidth = (fx.big ? 3 : 2) * (1 - fx.t) + 0.5;
        ctx.beginPath(); ctx.arc(fx.x, fx.y, R, 0, TAU); ctx.stroke();
        // Rays
        for (let i = 0; i < 8; i++) {
          const a = i * TAU / 8 + fx.t;
          ctx.beginPath();
          ctx.moveTo(fx.x + Math.cos(a) * R * 0.5, fx.y + Math.sin(a) * R * 0.5);
          ctx.lineTo(fx.x + Math.cos(a) * R * 1.1, fx.y + Math.sin(a) * R * 1.1);
          ctx.stroke();
        }
        return true;
      });
    }

    function frame(time) {
      st.raf = 0;
      if (!el.isConnected) return;
      st.raf = requestAnimationFrame(frame);
      if (document.hidden || !el.offsetParent || !st.model) return;
      const dt = Math.min(0.05, (time - (st.last || time)) / 1000);
      st.last = time;
      // Time stands still while you look at something
      if (!calm() && !st.hover && !st.pinned) st.T += dt;
      if (!st.drag) { st.rot += st.rotVel * dt; st.rotVel *= Math.pow(0.04, dt); }
      if (st.meteor) { st.meteor.t += dt / 0.9; if (st.meteor.t >= 1) st.meteor = null; }
      size();
      ctx.clearRect(0, 0, st.W, st.H);
      drawBackdrop(time);
      layoutOrbit(time); drawOrbit(time);
      drawEffects(dt);
      placeCard();
      placeHud();
    }

    // HUD -----------------------------------------------------------------------
    function renderHud() {
      const m = st.model;
      const time = m.now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
      const items = m.items;
      const late = items.filter(i => i.late).length;
      hud.innerHTML = `<div class="cz-sun-tag" data-sun>NOW · ${time}</div>
          <div class="cz-stat">${late ? `<span class="burn"><b>${late}</b> falling in</span>` : ''}<span><b>${items.length - late}</b> in orbit</span></div>
          <div class="cz-legend">Closer is sooner · size is PP · colour is category · drag to turn</div>`;
    }
    function placeHud() {
      if (!st.geo) return;
      const t = hud.querySelector('[data-sun]');
      if (t) t.style.translate = `${st.geo.cx}px ${st.geo.cy + st.geo.sunR + 14}px`;
    }

    return {
      mode, el,
      update(model) {
        st.model = model;
        sync(model.items);
        size();
        layoutOrbit(performance.now());
        renderHud();
        placeHud();
        if (card.dataset.key && st.nodes.has(card.dataset.key)) { const k = card.dataset.key; delete card.dataset.key; showCard(k); }
        if (!st.raf) st.raf = requestAnimationFrame(frame);
        // keep HUD anchors in step with resizes
        requestAnimationFrame(placeHud);
      },
      unpin,
      destroy() { cancelAnimationFrame(st.raf); st.raf = 0; el.remove(); }
    };
  }

  M.Cosmos = { create, sizes: SIZES };
})();
