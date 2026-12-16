// The wax itself: melting letters, drips and the little dot with eyes.
import { NDRIP, NCRUMB, MELT_W as GW, MELT_H as GH } from './gfx.js?v=740a9963';

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const rnd = (a, b) => a + Math.random() * (b - a);

// ---- letters: a displacement field that heat pushes and cold pulls back ----
export function createMelt(gfx) {
  const n = GW * GH, d = gfx.meltData, vx = new Float32Array(n), vy = new Float32Array(n);
  let awake = false;
  return {
    heatAt(u, v) { const i = clamp(Math.round(u * GW - .5), 0, GW - 1) | 0, j = clamp(Math.round(v * GH - .5), 0, GH - 1) | 0; return d[(j * GW + i) * 4 + 2]; },
    step(dt, tr, fl, power, scale) {
      const [x0, y0, w, h] = tr, rx = .17 * scale, fx = fl.x, fy = fl.y + fl.h * .45;
      const near = fx > x0 - rx && fx < x0 + w + rx && fy > y0 - rx && fy < y0 + h + rx;
      if (!near && !awake) return;
      let max = 0;
      const cool = Math.exp(-dt * .55), back = dt * .95, hot = near ? power * dt * 1.5 : 0;
      const pull = clamp(dt * 8), fvx = clamp(fl.vx, -2.5, 2.5), fvy = clamp(fl.vy, -2.5, 2.5);
      for (let j = 0, k = 0; j < GH; j++) {
        const y = y0 + (j + .5) / GH * h, dy = (y - fy) / rx;
        for (let i = 0; i < GW; i++, k++) {
          const q = k * 4, x = x0 + (i + .5) / GW * w, dx = (x - fx) / rx, r2 = dx * dx + dy * dy;
          let T = d[q + 2];
          if (r2 < 6 && hot) T += (1.25 - T) * Math.min(1, hot * Math.exp(-r2 * 1.1) * 1.4);
          T *= cool;
          const soft = T > .16 ? Math.min(1, (T - .16) * 1.5) : 0;
          const b = r2 < 6 ? Math.exp(-r2 * 1.3) : 0;
          // dragged by the flame, sagging under its own weight
          const ax = soft * fvx * b * .42, ay = soft * (fvy * b * .42 - .11 * scale);
          vx[k] += (ax - vx[k]) * pull; vy[k] += (ay - vy[k]) * pull;
          const r = Math.max(0, 1 - back * (1 - soft));
          let X = (d[q] + vx[k] * dt) * r, Y = (d[q + 1] + vy[k] * dt) * r;
          const l = Math.hypot(X, Y), L = .17 * scale; if (l > L) { X *= L / l; Y *= L / l; }
          d[q] = X; d[q + 1] = Y; d[q + 2] = T; max = Math.max(max, Math.abs(X), Math.abs(Y), T * .02);
        }
      }
      // surface tension: neighbours even each other out
      for (let j = 1; j < GH - 1; j++) for (let i = 1; i < GW - 1; i++) {
        const q = (j * GW + i) * 4;
        for (let c = 0; c < 3; c++) { const a = (d[q - 4 + c] + d[q + 4 + c] + d[q - GW * 4 + c] + d[q + GW * 4 + c]) * .25; d[q + c] += (a - d[q + c]) * .16; }
      }
      awake = max > .0006;
      if (!awake) d.fill(0);
      gfx.meltChanged();
    },
  };
}

// ---- hot drops running down the letters and falling off ----
export function createDrips(sampleF) {
  const list = Array.from({ length: NDRIP }, () => ({ r: 0 }));
  const a = new Float32Array(NDRIP * 4), b = new Float32Array(NDRIP * 4);
  let wait = 0;
  const box = [0, 0, -1, -1];
  return {
    a, b, box,
    step(dt, fl, heat, floor, scale, onFall) {
      wait -= dt;
      if (heat > .42 && wait < 0) {
        const p = list.find(q => q.r <= 0), x = fl.x + rnd(-.05, .05) * scale, y = fl.y + fl.h * .45 + rnd(-.04, .04) * scale, f = sampleF(x, y);
        if (p && f > .0006 * scale * scale) { Object.assign(p, { x, y, y0: y, z: 0, v: 0, r: .004, R: rnd(.017, .026) * scale, tail: 0, hang: 0, free: false }); wait = rnd(.35, .9); }
      }
      let x0 = 9, x1 = -9, y0 = 99, y1 = -99;
      list.forEach((p, i) => {
        if (p.r > 0) {
          const f = sampleF(p.x, p.y);
          if (!p.free) {
            p.r = Math.min(p.R, p.r + dt * .03 * scale);
            const on = f > 0;
            if (on) { p.v += (.16 * scale * (p.r / p.R) - p.v) * dt * 3; p.z += (Math.sqrt(f * .62) * .92 - p.z) * Math.min(1, dt * 9); }
            else { p.hang += dt; p.v += (.035 * scale + p.hang * p.hang * .10 - p.v) * Math.min(1, dt * 4); p.z *= 1 - dt * 2; if (p.hang > 1.5) { p.free = true; onFall && onFall(p); } }
            p.tail = Math.min(p.tail + p.v * dt, on ? .06 * scale : .30 * scale);
          } else { p.v += 2.6 * dt; p.tail += (Math.min(.10, p.v * .05) - p.tail) * Math.min(1, dt * 7); }
          p.y -= p.v * dt;
          if (p.y < floor) p.r = 0;
        }
        a.set([p.x || 0, p.y || 0, p.z || 0, p.r], i * 4);
        b.set([p.tail || 0, p.r * (p.free ? .12 : .42), p.free ? .0001 : .02 * scale, 0], i * 4);
        if (p.r > 0) { x0 = Math.min(x0, p.x - p.r); x1 = Math.max(x1, p.x + p.r); y0 = Math.min(y0, p.y - p.r); y1 = Math.max(y1, p.y + p.tail + p.r); }
      });
      box[0] = (x0 + x1) / 2; box[1] = (y0 + y1) / 2; box[2] = (x1 - x0) / 2; box[3] = (y1 - y0) / 2; if (x1 < x0) box[2] = -1;
    },
  };
}

// ---- the dot ----
export function createDot(x, y) {
  return {
    x, y, vx: 0, vy: 0, r: 0, tx: 0, ty: 1.15, tvx: 0, tvy: 0, sq: 1, sv: 0, lookX: 0, lookY: 0, open: 0, blink: 2, blinkT: 0, mood: -1, mouth: 0, yawn: 0, wide: 0,
    step(dt, hx, hy, r, look, o = {}) {
      const k = o.k || 70, c = o.c || 11;
      const ax = (hx - this.x) * k - this.vx * c, ay = (hy - this.y) * k - this.vy * c;
      this.vx += ax * dt; this.vy += ay * dt; this.x += this.vx * dt; this.y += this.vy * dt;
      const vm = Math.hypot(this.vx, this.vy); if (vm > 4.5) { this.vx *= 4.5 / vm; this.vy *= 4.5 / vm; }
      this.r += (r - this.r) * Math.min(1, dt * 5);
      // the curl on top is a pendulum turned upside down
      const gx = .20 + clamp(-this.vx * .24 - ax * .008, -.6, .6), gy = 1.15 + clamp(-this.vy * .16, -.08, .30);
      this.tvx += ((gx - this.tx) * 130 - this.tvx * 9) * dt; this.tvy += ((gy - this.ty) * 130 - this.tvy * 11) * dt;
      this.tx += this.tvx * dt; this.ty += this.tvy * dt;
      this.sv += ((1 - this.sq) * 160 - this.sv * 9) * dt; this.sq = clamp(this.sq + this.sv * dt, .80, 1.22);
      const lx = look.x - this.x, ly = look.y - this.y, l = Math.hypot(lx, ly) + .12;
      this.lookX += (lx / l - this.lookX) * Math.min(1, dt * 9); this.lookY += (ly / l - this.lookY) * Math.min(1, dt * 9);
      this.blink -= dt; if (this.blink < 0) { this.blinkT = .16; this.blink = Math.random() < .2 ? .25 : rnd(1.8, 5); }
      this.blinkT = Math.max(0, this.blinkT - dt); this.wide = Math.max(0, this.wide - dt * 1.1);
      this.yawn = Math.max(0, this.yawn - dt);
      const yw = this.yawn > 0 ? Math.sin(clamp(1 - this.yawn / 1.7) * Math.PI) : 0;
      const want = o.asleep ? 0 : (this.blinkT > 0 ? 0 : 1 + .16 * smooth(0, .4, this.wide)) * (1 - .85 * smooth(.25, .8, yw));
      this.open += (want - this.open) * Math.min(1, dt * (want < this.open ? 38 : 20));
      this.mouth += (Math.max(yw, o.mouth || 0) - this.mouth) * Math.min(1, dt * 14);
      this.mood = o.asleep ? (this.open < .12 ? -1 : 0) : (o.happy ? 1 : 0);
    },
    stretch(out, i, t) {
      const v = Math.hypot(this.vx, this.vy), s = 1 + .22 * (1 - Math.exp(-v * .5)), dx = v > 1e-4 ? this.vx / v : 0, dy = v > 1e-4 ? this.vy / v : 1;
      const p = Math.sqrt(s), a = 1 / s, br = 1 + .018 * Math.sin(t * 2.1 + i), q = this.sq * br * (1 + .10 * (this.yawn > 0 ? Math.sin((1 - this.yawn / 1.7) * Math.PI) : 0)), iq = Math.sqrt(q);
      return [(a * dx * dx + p * (1 - dx * dx)) * iq, (a - p) * dx * dy, (a * dy * dy + p * (1 - dy * dy)) / q, p * iq];
    },
    startle(dx, dy) { this.wide = 1; const l = Math.hypot(dx, dy) + 1e-3; this.vx += dx / l * 1.5; this.vy += dy / l * .8 + .5; this.sv -= 4; },
  };
}
export { NCRUMB, rnd };
