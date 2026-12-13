/* ==========================================================================
   MOTION ORB — today's progress as a slowly turning geodesic shape.
   80 faces fill from the bottom up, in the momentum colours, as today's tasks
   get done. Finish them all and the shape is whole: it spins up and shimmers.
   Drag it to spin it. Plain canvas 2D with a hand-rolled projection.
   ========================================================================== */

(function () {
  const M = window.Motion;

  // GEOMETRY: an icosahedron subdivided once (80 faces) on the unit sphere
  function geodesic() {
    const p = (1 + Math.sqrt(5)) / 2;
    const raw = [[-1, p, 0], [1, p, 0], [-1, -p, 0], [1, -p, 0], [0, -1, p], [0, 1, p], [0, -1, -p], [0, 1, -p], [p, 0, -1], [p, 0, 1], [-p, 0, -1], [-p, 0, 1]];
    const verts = raw.map(norm);
    let faces = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
      [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    const mid = new Map();
    const midpoint = (a, b) => {
      const key = a < b ? `${a}-${b}` : `${b}-${a}`;
      if (!mid.has(key)) { verts.push(norm(verts[a].map((v, i) => (v + verts[b][i]) / 2))); mid.set(key, verts.length - 1); }
      return mid.get(key);
    };
    faces = faces.flatMap(([a, b, c]) => {
      const ab = midpoint(a, b), bc = midpoint(b, c), ca = midpoint(c, a);
      return [[a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]];
    });
    return { verts, faces };
  }
  function norm(v) { const l = Math.hypot(...v); return v.map(x => x / l); }

  const STOPS = [[255, 122, 26], [255, 77, 141], [139, 92, 255]]; // momentum: orange, pink, violet
  function momentum(t) {
    const s = t < 0.55 ? 0 : 1;
    const k = s === 0 ? t / 0.55 : (t - 0.55) / 0.45;
    return STOPS[s].map((c, i) => c + (STOPS[s + 1][i] - c) * k);
  }

  const calm = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function create(host) {
    const { verts, faces } = geodesic();
    // Fill order: bottom first, so progress rises like a level. Colour runs orange (bottom) to violet (top).
    const order = faces.map((f, i) => {
      const cy = (verts[f[0]][1] + verts[f[1]][1] + verts[f[2]][1]) / 3;
      return { i, cy };
    }).sort((a, b) => a.cy - b.cy);
    const rank = new Array(faces.length);
    order.forEach((o, r) => { rank[o.i] = r; });
    const tint = faces.map((f, i) => momentum(rank[i] / (faces.length - 1)));

    const canvas = document.createElement('canvas');
    canvas.className = 'orb-canvas';
    canvas.setAttribute('role', 'img');
    host.appendChild(canvas);
    const ctx = canvas.getContext('2d');

    const st = {
      yaw: 0.6, pitch: -0.32, vel: 0.35, target: 0, shown: 0, lit: new Float32Array(faces.length),
      complete: false, pulse: 0, dragging: false, lastX: 0, lastY: 0, raf: 0, last: 0, palette: null, primed: false
    };

    function readPalette() {
      const light = document.documentElement.dataset.theme === 'light';
      st.palette = light
        ? { face: 'rgba(20,23,46,0.035)', edge: 'rgba(20,23,46,0.16)', back: 'rgba(20,23,46,0.06)', litEdge: 'rgba(255,255,255,0.35)' }
        : { face: 'rgba(255,255,255,0.025)', edge: 'rgba(255,255,255,0.14)', back: 'rgba(255,255,255,0.05)', litEdge: 'rgba(11,13,28,0.35)' };
    }

    function size() {
      const dpr = window.devicePixelRatio || 1;
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { w, h };
    }

    function draw(time) {
      const { w, h } = size();
      ctx.clearRect(0, 0, w, h);
      if (!w || !h) return;
      const cx = w / 2, cy = h / 2, R = Math.min(w, h) * 0.36, D = 3.2;
      const cyw = Math.cos(st.yaw), syw = Math.sin(st.yaw), cp = Math.cos(st.pitch), sp = Math.sin(st.pitch);
      const P = verts.map(([x, y, z]) => {
        const x1 = x * cyw + z * syw, z1 = -x * syw + z * cyw;
        const y2 = y * cp - z1 * sp, z2 = y * sp + z1 * cp;
        const k = D / (D + z2);
        return [cx + x1 * R * k, cy - y2 * R * k, z2, x1, y2];
      });
      const light = norm([-0.5, 0.7, -0.6]);
      const list = faces.map((f, i) => {
        const a = P[f[0]], b = P[f[1]], c = P[f[2]];
        // Normal in view space (the sphere's faces point outward, so the centroid works)
        const n = norm([(a[3] + b[3] + c[3]) / 3, (a[4] + b[4] + c[4]) / 3, (a[2] + b[2] + c[2]) / 3]);
        return { i, f, z: (a[2] + b[2] + c[2]) / 3, front: n[2] < 0.12, shade: Math.max(0, n[0] * light[0] + n[1] * light[1] + n[2] * light[2]) };
      }).sort((p, q) => q.z - p.z);

      // Back faces first as a faint wireframe, for depth
      ctx.lineJoin = 'round';
      list.forEach(F => {
        if (F.front) return;
        tri(F.f, P);
        ctx.strokeStyle = st.palette.back; ctx.lineWidth = 1; ctx.stroke();
      });
      list.forEach(F => {
        if (!F.front) return;
        tri(F.f, P);
        const l = st.lit[F.i];
        if (l > 0.01) {
          const shimmer = st.complete ? 0.06 * Math.sin(time / 420 + rank[F.i] * 0.35) : 0;
          const k = 0.82 + 0.3 * F.shade + shimmer;
          const [r, g, b] = tint[F.i];
          ctx.fillStyle = `rgba(${Math.min(255, r * k) | 0},${Math.min(255, g * k) | 0},${Math.min(255, b * k) | 0},${0.12 + 0.88 * l})`;
          ctx.fill();
          ctx.strokeStyle = st.palette.litEdge; ctx.lineWidth = 0.8; ctx.stroke();
        } else {
          ctx.fillStyle = st.palette.face; ctx.fill();
          ctx.strokeStyle = st.palette.edge; ctx.lineWidth = 1; ctx.stroke();
        }
      });

      if (st.pulse > 0) {
        const t = 1 - st.pulse;
        ctx.beginPath(); ctx.arc(cx, cy, R * (1.05 + t * 0.6), 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(255,122,26,${st.pulse * 0.6})`; ctx.lineWidth = 3 * st.pulse + 0.5; ctx.stroke();
      }
    }

    function tri(f, P) {
      ctx.beginPath();
      ctx.moveTo(P[f[0]][0], P[f[0]][1]); ctx.lineTo(P[f[1]][0], P[f[1]][1]); ctx.lineTo(P[f[2]][0], P[f[2]][1]);
      ctx.closePath();
    }

    function step(time) {
      st.raf = 0;
      if (!canvas.isConnected) return;
      const dt = Math.min(0.05, (time - (st.last || time)) / 1000);
      st.last = time;
      const still = calm();
      if (canvas.offsetParent === null || document.hidden) { st.raf = requestAnimationFrame(step); return; }
      // Spin: drift back toward a slow idle turn after a drag or a celebration
      if (!st.dragging) {
        const idle = still ? 0 : 0.35;
        st.vel += (idle - st.vel) * Math.min(1, dt * 1.6);
        st.yaw += st.vel * dt;
      }
      // Faces light one after another toward the target
      const rate = still ? 1e9 : 60;
      st.shown += Math.sign(st.target - st.shown) * Math.min(Math.abs(st.target - st.shown), rate * dt);
      let settled = Math.abs(st.target - st.shown) < 0.01;
      for (let i = 0; i < faces.length; i++) {
        const want = rank[i] < st.shown ? 1 : 0;
        const l = st.lit[i];
        st.lit[i] = still ? want : l + (want - l) * Math.min(1, dt * 7);
        if (Math.abs(st.lit[i] - want) > 0.01) settled = false;
      }
      const nowComplete = st.target >= faces.length && settled;
      if (nowComplete && !st.complete && st.primed && !still) { st.vel = 7; st.pulse = 1; }
      st.complete = nowComplete;
      if (st.pulse > 0) st.pulse = Math.max(0, st.pulse - dt * 0.9);
      draw(time);
      st.raf = requestAnimationFrame(step);
    }

    function kick() { if (!st.raf) st.raf = requestAnimationFrame(step); }

    // Drag to spin, with a fling on release
    canvas.addEventListener('pointerdown', e => {
      st.dragging = true; st.lastX = e.clientX; st.lastY = e.clientY; st.vel = 0;
      canvas.setPointerCapture(e.pointerId);
      canvas.classList.add('grabbing');
    });
    canvas.addEventListener('pointermove', e => {
      if (!st.dragging) return;
      const dx = e.clientX - st.lastX, dy = e.clientY - st.lastY;
      st.lastX = e.clientX; st.lastY = e.clientY;
      st.yaw += dx * 0.012;
      st.pitch = Math.max(-1.2, Math.min(1.2, st.pitch - dy * 0.012));
      st.vel = dx * 0.012 * 60;
    });
    const release = () => { st.dragging = false; canvas.classList.remove('grabbing'); };
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);

    readPalette();
    kick();

    return {
      // done / total of today's tasks; no tasks due means the day is already whole
      set(done, total) {
        const ratio = total ? done / total : 1;
        st.target = Math.round(ratio * faces.length);
        if (!st.primed) {
          // First paint shows the current state without replaying the whole fill
          st.shown = st.target;
          for (let i = 0; i < faces.length; i++) st.lit[i] = rank[i] < st.target ? 1 : 0;
          st.complete = st.target >= faces.length;
          st.primed = true;
        }
        canvas.setAttribute('aria-label', total ? `Today's shape: ${done} of ${total} tasks done` : 'Today’s shape: nothing due today');
        readPalette();
        kick();
      }
    };
  }

  M.Orb = { create };
})();
