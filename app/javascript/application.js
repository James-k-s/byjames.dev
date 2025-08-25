// Configure your import map in config/importmap.rb. Read more: https://github.com/rails/importmap-rails
import "@hotwired/turbo-rails"
import "controllers"
import "@popperjs/core"
import "bootstrap"


(() => {

  const container = document.querySelector('.home-box-balls');
  if (!container) return;

  const ballsEls = container.querySelectorAll('.home-circle-1, .home-circle-2, .home-circle-3');
  if (!ballsEls.length) return;

  let running = false;
  let rafId = null;
  let last = 0;

  const g = 2000;      // px/s^2
  const bounce = 0.75; // restitution
  const air = 0.01;    // damping

  // Measure initial positions (use current CSS layout)
  const balls = [];
  function measure() {
    const c = container.getBoundingClientRect();
    balls.length = 0;
    ballsEls.forEach((el) => {
      const r = el.offsetWidth / 2 || 50;
      const rect = el.getBoundingClientRect();
      const x = rect.left - c.left + r;
      const y = rect.top  - c.top  + r;
      balls.push({ el, x, y, vx: 0, vy: 0, r, dragging: false, lp: null, detached: false });
    });
  }
  measure();

  function detachForPhysics() {
    // Start controlling via transform (keep visual position)
    balls.forEach((b) => {
      if (b.detached) return;
      b.el.style.left = '0px';
      b.el.style.top  = '0px';
      b.el.style.transform = `translate(${b.x - b.r}px, ${b.y - b.r}px)`;
      b.el.style.willChange = 'transform';
      b.detached = true;
    });
  }

  function render() {
    balls.forEach((b) => {
      if (!b.detached) return; // CSS is positioning it
      b.el.style.transform = `translate(${b.x - b.r}px, ${b.y - b.r}px)`;
    });
  }

  function step(t) {
    const dt = Math.min((t - last) / 1000, 0.033);
    last = t;

    const { width, height } = container.getBoundingClientRect();

    for (const b of balls) {
      if (b.dragging) continue;

      // integrate
      b.vy += g * dt;
      b.vx *= (1 - air);
      b.vy *= (1 - air);

      b.x += b.vx * dt;
      b.y += b.vy * dt;

      // walls
      if (b.x - b.r < 0) { b.x = b.r; b.vx = -b.vx * bounce; }
      if (b.x + b.r > width) { b.x = width - b.r; b.vx = -b.vx * bounce; }
      if (b.y - b.r < 0) { b.y = b.r; b.vy = -b.vy * bounce; }
      if (b.y + b.r > height) {
        b.y = height - b.r;
        b.vy = -b.vy * bounce;
        if (Math.abs(b.vy) < 5) b.vy = 0;
      }
    }

    render();
    rafId = requestAnimationFrame(step);
  }

  // Drag only when physics is running
  container.addEventListener('pointerdown', (e) => {
    if (!running) return;

    const c = container.getBoundingClientRect();
    const px = e.clientX - c.left;
    const py = e.clientY - c.top;

    // hit test circles regardless of z-index
    let hit = null;
    for (const b of balls) {
      const dx = px - b.x, dy = py - b.y;
      if (dx*dx + dy*dy <= b.r*b.r) { hit = b; break; }
    }
    if (!hit) return;

    e.preventDefault();
    document.body.style.userSelect = 'none';
    hit.dragging = true;
    hit.vx = 0; hit.vy = 0;
    hit.lp = { x: e.clientX, y: e.clientY, t: performance.now() };

    const move = (ev) => {
      const now = performance.now();
      const px2 = ev.clientX - c.left;
      const py2 = ev.clientY - c.top;

      const dt = Math.max((now - hit.lp.t) / 1000, 0.001);
      hit.vx = (ev.clientX - hit.lp.x) / dt;
      hit.vy = (ev.clientY - hit.lp.y) / dt;
      hit.lp = { x: ev.clientX, y: ev.clientY, t: now };

      hit.x = px2;
      hit.y = py2;
      render();
    };

    const up = () => {
      hit.dragging = false;
      hit.lp = null;
      document.body.style.userSelect = '';
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };

    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  });

  window.addEventListener('resize', () => {
    if (!running) {
      // recompute initial layout if paused
      measure();
      return;
    }
    // keep balls inside if running
    const { width, height } = container.getBoundingClientRect();
    balls.forEach((b) => {
      b.x = Math.min(Math.max(b.r, b.x), width - b.r);
      b.y = Math.min(Math.max(b.r, b.y), height - b.r);
    });
    render();
  });

  const btn = container.querySelector('.physics-toggle');
  if (btn) {
    btn.addEventListener('click', () => {
      if (!running) {
        running = true;
        btn.textContent = 'Disable Gravity';
        detachForPhysics();
        last = performance.now();
        rafId = requestAnimationFrame(step);
      } else {
        running = false;
        btn.textContent = 'Enable Gravity';
        if (rafId) cancelAnimationFrame(rafId);
        rafId = null;
        // leave balls where they are; they’ll be static until re-enabled
      }
    });
  }
    function render() {
    balls.forEach((b) => {
      if (!b.detached) return; // CSS is positioning it
      b.el.style.transform = `translate(${b.x - b.r}px, ${b.y - b.r}px)`;
    });
  }

  // Resolve circle-circle collisions (elastic)
  function resolveBallCollisions(list, restitution) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        const dx = b.x - a.x, dy = b.y - a.y;
        const rSum = a.r + b.r;
        const dist2 = dx * dx + dy * dy;
        if (dist2 >= rSum * rSum) continue;

        let dist = Math.sqrt(dist2);
        let nx, ny;
        if (dist === 0) { // perfectly overlapping; pick a stable normal
          nx = 1; ny = 0;
          dist = rSum;
        } else {
          nx = dx / dist; ny = dy / dist;
        }

        const penetration = rSum - dist;

        // Treat dragged balls as infinite mass (don’t move them)
        const movableA = !a.dragging;
        const movableB = !b.dragging;
        const mA = movableA ? 1 : 0;
        const mB = movableB ? 1 : 0;
        const mSum = mA + mB;
        if (mSum === 0) continue;

        // Positional correction
        const corr = penetration / mSum;
        if (movableA) { a.x -= nx * corr; a.y -= ny * corr; }
        if (movableB) { b.x += nx * corr; b.y += ny * corr; }

        // Relative velocity along normal
        const rvx = b.vx - a.vx;
        const rvy = b.vy - a.vy;
        const velN = rvx * nx + rvy * ny;
        if (velN > 0) continue; // separating

        // Elastic impulse
        let jImp = -(1 + restitution) * velN;
        jImp /= mSum;

        const ix = jImp * nx, iy = jImp * ny;
        if (movableA) { a.vx -= ix; a.vy -= iy; }
        if (movableB) { b.vx += ix; b.vy += iy; }

        // Small tangential friction to reduce jitter
        const tx = rvx - velN * nx, ty = rvy - velN * ny;
        const tLen = Math.hypot(tx, ty);
        if (tLen > 1e-6) {
          const tnx = tx / tLen, tny = ty / tLen;
          const mu = 0.02;
          const jT = -mu * jImp;
          const fx = jT * tnx, fy = jT * tny;
          if (movableA) { a.vx -= fx; a.vy -= fy; }
          if (movableB) { b.vx += fx; b.vy += fy; }
        }
      }
    }
  }

  function step(t) {
    const dt = Math.min((t - last) / 1000, 0.033);
    last = t;

    const { width, height } = container.getBoundingClientRect();

    for (const b of balls) {
      if (b.dragging) continue;

      // integrate
      b.vy += g * dt;
      b.vx *= (1 - air);
      b.vy *= (1 - air);

      b.x += b.vx * dt;
      b.y += b.vy * dt;

      // walls
      if (b.x - b.r < 0) { b.x = b.r; b.vx = -b.vx * bounce; }
      if (b.x + b.r > width) { b.x = width - b.r; b.vx = -b.vx * bounce; }
      if (b.y - b.r < 0) { b.y = b.r; b.vy = -b.vy * bounce; }
      if (b.y + b.r > height) {
        b.y = height - b.r;
        b.vy = -b.vy * bounce;
        if (Math.abs(b.vy) < 5) b.vy = 0;
      }
    }

    // Resolve ball-ball collisions (a couple of iterations for stability)
    resolveBallCollisions(balls, bounce);
    resolveBallCollisions(balls, bounce);

    render();
    rafId = requestAnimationFrame(step);
  }

})();
