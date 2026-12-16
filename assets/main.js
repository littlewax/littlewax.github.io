import { createGfx, NCRUMB, NCOL } from './gfx.js?v=740a9963';
import { createMelt, createDrips, createDot, clamp, mix, smooth, rnd } from './wax.js?v=740a9963';
import { createSound } from './sound.js?v=740a9963';

const $ = s => document.querySelector(s), root = document.documentElement, canvas = $('#wax');
const paper = document.body.classList.contains('paper'), lost = document.body.classList.contains('lost');
const calm = matchMedia('(prefers-reduced-motion: reduce)'), base = canvas.dataset.assets;
const Q = new URLSearchParams(location.search);          // ?freeze, ?dpr, ?stats are for checks only
const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
const lin = h => [1, 3, 5].map(i => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 2.2));

const COATS = [                                            // index 0 hangs over the top of the page
  { c: lin('#7a2fd6'), m: 0, s: 9, a: [.22, .18, .62] },
  //
  // pigment, relief, ambient light
  { c: lin('#43199a'), m: 0, s: 1, a: [.22, .18, .62] },
  { c: lin('#cf1b55'), m: 0, s: 2, a: [.62, .30, .42] },
  { c: lin('#ffb02e'), m: 1, s: 3, a: [1.35, .85, .42] },
  { c: lin('#12408f'), m: 2, s: 4, a: [.16, .30, .62] },
  { c: lin('#ffe3b8'), m: 0, s: 5, a: [2.9, 2.5, 2.1] },
];
const still = () => { root.classList.add('still'); root.classList.remove('live'); };

async function boot() {
  if (Q.has('nogl')) return still();
  let gfx, meta;
  try {
    const [img, m] = paper ? [null, { atlas: [1, 1], range: [-1, 1], em: 1, pad: 0, words: [], row: 0 }] : await Promise.all([load(base + 'title.png?v=740a9963'), fetch(base + 'title.json?v=740a9963').then(r => r.json())]);
    meta = m; gfx = createGfx(canvas, img, meta);
  } catch (e) { console.warn(e); }
  if (!gfx) return still();
  root.classList.add('live');

  // ---------------- layout ----------------
  const secs = [...document.querySelectorAll('[data-pin]')], L = {};
  let dpr = 1;
  const letters = () => gfx.titleSize(L.tr[2] * L.S * Math.max(dpr, 1) * .8, L.tr[3] * L.S * Math.max(dpr, 1) * .8);
  function layout() {
    const vw = canvas.clientWidth, vh = canvas.clientHeight, S = vh / 2, a = vw / vh, tall = a < 1;
    Object.assign(L, { vw, vh, S, a, tall, side: tall ? null : { x: -Math.min(a - .26, 1.20), y: .02 }, u: clamp(a / 1.6, .62, 1) });
    const top = el => el.getBoundingClientRect().top + scrollY;
    let pinned = 0;
    L.secs = secs.map(el => {
      const t = top(el), pin = Math.max(0, el.offsetHeight - vh), o = { start: t, pin, cam: (t - pinned) / S };
      pinned += pin; return o;
    });
    const foot = $('footer');
    L.foot = foot && !paper ? (top(foot) - pinned) / S : 1e3;
    if (paper) {
      const h = $('h1').getBoundingClientRect(), wide = a > 1.25, hy = 1 - (h.top + scrollY) / S;
      L.words = []; L.tr = [0, 50, 1, 1]; L.t = { uTR: L.tr }; L.iTop = { x: 0, y: 99 }; L.label = { x: 0, y: 0, w: 0, h: 0 };
      L.candle = { x: 0, y: -99, r: .1 };
      L.sit = lost ? { x: 0, y: hy + (tall ? .24 : .30), r: tall ? .13 : .19, stay: true } : wide ? { x: Math.min(a - .30, 1.30), y: -.02, r: .17, stay: false } : { x: -a + .07 * 2 * a + .10, y: hy + .17, r: .095, stay: true };
      const m = (lost ? $('h1') : $('main')).getBoundingClientRect();
      L.calm = [(m.left - vw / 2) / S - .10, (m.right - vw / 2) / S + .10, Math.max(.06, (lost ? .80 : .66) - hy - (lost ? .10 : .12)), 0];
      const m2 = $('main').getBoundingClientRect(); L.hush = lost ? { x: 0, y: hy - .22, w: Math.min(a * .7, 1), h: .26 } : null;
      L.dot = L.sit; gfx.resize(Math.round(vw * dpr), Math.round(vh * dpr)); gfx.titleSize(64, 64); return;
    }
    // title: one line on a wide screen, two on a tall one
    const W = meta.words, w0 = W[0].box[5][2], w1 = W[1].box[2][2];
    L.words = tall
      ? (() => { const full = 2 * a * .86, e0 = full / w0, e1 = full * .80 / w1, x = -full / 2; return [[x, .24, e0], [x + full * .02, .24 - e1 * .86, e1]]; })()
      : (() => { const e = Math.min(2 * a * .86 / (w0 + w1 + .20), .62), x = -(w0 + w1 + .20) * e / 2, y = -.13; return [[x, y, e], [x + (w0 + .20) * e, y, e]]; })();
    const pad = .30 * L.u, x0 = Math.min(L.words[0][0], L.words[1][0]) - pad * .7, x1 = Math.max(L.words[0][0] + w0 * L.words[0][2], L.words[1][0] + w1 * L.words[1][2]) + pad * .7;
    const y1 = L.words[0][1] + .74 * L.words[0][2] + pad * .5, y0 = L.words[1][1] - .62 * L.words[1][2];
    L.tr = [x0, y0, x1 - x0, y1 - y0];
    const ib = W[0].box[1], [ix, iy, ie] = L.words[0];
    L.dot = { x: ix + (ib[0] + ib[2]) / 2 * ie + .012 * ie, y: iy + (.515 + .155) * ie, r: .155 * ie };
    L.iTop = { x: L.dot.x, y: iy + .47 * ie };
    L.t = {
      uTR: L.tr, uW0: [...L.words[0], W[0].base], uW1: [...L.words[1], W[1].base],
      uWS0: [W[0].w, W[0].h, 0, 0], uWS1: [W[1].w, W[1].h, meta.row, 0],
    };
    gfx.resize(Math.round(vw * dpr), Math.round(vh * dpr));
    letters();
    // where the dot likes to be in each scene (units from the middle of the screen)
    const R = tall ? .125 : .20;
    L.home = [null,
      { x: tall ? .12 : a * .46, y: tall ? -.38 : -.06, r0: R * .62, r1: R * 1.15 },
      { x: 0, y: tall ? .72 : .70, r0: R * .95, r1: R * .95 },
      tall ? { x: -.29, y: -.24, r0: R * .80, r1: R * .80 } : { x: a * .46 - .52, y: -.10, r0: R * .80, r1: R * .80 }];
    L.candle = tall ? { x: .03, y: -.44, r: .30 } : { x: a * .46, y: -.34, r: .43 };
    L.keep = [0, 1, 2, 3, 4].map(i => {               // no runs over the words
      const el = i === 4 ? $('.mail') : i ? secs[i].querySelector('.say') : null; if (!el) return [9, 9, 9, 0];
      const q = el.getBoundingClientRect(); return [(q.left - vw / 2) / S - .14, (q.right - vw / 2) / S + .14, tall ? .05 : .16, 0];
    });
    const rect = (el, c) => { const q = el.getBoundingClientRect(), y0 = q.top + scrollY; return { x: (q.left + q.width / 2 - vw / 2) / S, w: q.width / 2 / S + .03, h: q.height / 2 / S, y: c }; };
    L.quiet = secs.map((el, i) => { const t = el.querySelector(i ? '.say' : '.under'), p = el.querySelector('.pin').getBoundingClientRect(), q = t.getBoundingClientRect(), r = rect(t);
      r.y = -L.secs[i].cam + 1 - (q.top + q.height / 2 - p.top) / S; return r; });
    const lb = $('#puddle'); const b = lb.getBoundingClientRect(), hp = secs[2].getBoundingClientRect();
    L.label = { x: (b.left + b.width / 2 - vw / 2) / S, y: -(lb.offsetTop + lb.offsetHeight / 2 - vh / 2) / S, w: (b.width / 2) / S, h: (b.height / 2) / S };
  }
  // the wax has a budget of pixels, not a scale: a modest one at the start, so that the first second is smooth on any laptop.
  // The words are DOM text and stay sharp by themselves.
  const START = innerWidth < 700 ? .52e6 : 1.6e6, KEY = 'wax-pixels';
  let budget = START, decided = false; try { const v = +sessionStorage.getItem(KEY); if (v > 1e5) { budget = v; decided = v >= START; } } catch (e) { /* private mode */ }
  const maxDpr = () => Math.min(window.devicePixelRatio || 1, 2);
  const fit = () => Q.has('dpr') ? +Q.get('dpr') : calm.matches ? maxDpr() : clamp(Math.sqrt(budget / (canvas.clientWidth * canvas.clientHeight)), Math.min(.6, maxDpr()), maxDpr());
  dpr = fit(); layout();

  // ---------------- state ----------------
  const melt = createMelt(gfx), sound = createSound($('#sound'), base);
  const A = createDot(L.dot.x, L.dot.y), B = createDot(0, 0); A.r = L.dot.r; B.on = false; B.bridge = 0;
  const fl = { x: L.a * .62, y: -.55, vx: 0, vy: 0, h: .20, p: 0, lean: 0, sq: 1, tx: 0, ty: 0, own: true };
  const sampleF = (x, y) => {
    let best = -1;
    L.words.forEach(([wx, wy, e], i) => {
      const w = meta.words[i], qx = ((x - wx) / e + meta.pad) * meta.em, qy = ((wy - y) / e + w.base) * meta.em;
      if (qx > 1 && qy > 1 && qx < w.w - 2 && qy < w.h - 2) best = Math.max(best, gfx.F[((qy | 0) + (i ? meta.row : 0)) * meta.atlas[0] + (qx | 0)] * e * e);
    });
    return best;
  };
  const drips = createDrips(sampleF);
  const crumbs = Array.from({ length: NCRUMB }, (_, i) => ({ a: i * 2.4 + rnd(-.2, .2), d: .34 + .30 * (i % 3) / 2 + rnd(0, .08), s: rnd(.8, 1.25), gone: 0 }));
  const runs = new Float32Array(NCOL * 8), hash = n => { const x = Math.sin(n * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x); };
  const crumbBuf = new Float32Array(NCRUMB * 4), cellF = new Float32Array(4096);
  for (let i = 0; i < 4096; i++) cellF[i] = Math.random() < .34 ? rnd(.15, 1) : 0;
  let hush = 0, time = 0, lit = 0, litGoal = 0, awakeAt = 0, idle = 0, freed = false, thread = 0, camPrev = 0, lastMove = -99, held = 0, touch = false, yawnIn = 9, slept = true, scrollPrev = scrollY, px = 0, py = 0;

  const camAt = s => { let c = s; for (const q of L.secs) c -= clamp(s - q.start, 0, q.pin); return c; };
  const pinOf = (k, s) => paper ? 0 : L.secs[k].pin ? clamp((s - L.secs[k].start) / L.secs[k].pin) : clamp((s - L.secs[k].start) / L.vh);
  function light() { if (litGoal) return; litGoal = 1; A.startle(-1, 1); sound.whoosh(); root.classList.add('lit'); $('#light').setAttribute('aria-pressed', 'true'); $('#after').removeAttribute('aria-hidden'); }
  $('#light') && $('#light').addEventListener('click', light);

  // ---------------- the letter: it reads what you write and is glad when it's sent ----------------
  let field = null, gladTill = -1;
  document.addEventListener('focusin', e => { field = e.target.matches('.letter input, .letter textarea') ? e.target : null; });
  document.addEventListener('focusout', () => { field = null; });
  document.addEventListener('letter', e => { if (e.detail === 'sent') { gladTill = time + 5; A.sv += 5; sound.chirp(1.2); } else if (e.detail === 'failed' || e.detail === 'empty') { A.wide = 1; sound.plop(); } });
  const gaze = () => { if (!field) return null; const b = field.getBoundingClientRect(); return { x: (b.left + Math.min(b.width, 40 + (field.value.length % 60) * 8) - L.vw / 2) / L.S, y: camPrev - (b.top + b.height / 2 - L.vh / 2) / L.S }; };

  // ---------------- the hand ----------------
  const aim = (e, lift) => { fl.tx = (e.clientX - L.vw / 2) / L.S; fl.ty = -(e.clientY - L.vh / 2) / L.S + lift; fl.own = false; lastMove = time; idle = 0; touch = !!lift && lift > 0; px = e.clientX / L.vw * 2 - 1; py = e.clientY / L.vh * 2 - 1; };
  addEventListener('pointermove', e => aim(e, e.pointerType === 'touch' ? .10 : -.01), { passive: true });
  addEventListener('pointerdown', e => { aim(e, e.pointerType === 'touch' ? .10 : -.01); held = 1; }, { passive: true });
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => { held = 0; }, { passive: true });
  addEventListener('touchmove', e => { const t = e.touches[0]; aim({ clientX: t.clientX, clientY: t.clientY }, .10); }, { passive: true });
  document.documentElement.addEventListener('mouseleave', () => { fl.own = true; });
  document.documentElement.addEventListener('mouseenter', () => { if (!touch) fl.own = false; });

  // ---------------- one step of the world ----------------
  const U = {};
  // physics may take several steps per picture; whatever is only for the picture is done once, with the whole frame's time (-1: no picture after this step)
  function step(dt, frame = dt) {
    time += dt; idle += dt;
    const s = scrollY, cam = camAt(s) / L.S, camY = -cam;       // world y of the viewport centre
    const dCam = camY - camPrev; camPrev = camY;
    const f = paper ? 9 : cam / 2, k = clamp(Math.floor(f + 1e-4), 0, 3), tr = clamp(f - k);
    const p1 = pinOf(1, s), p2 = pinOf(2, s), p3 = pinOf(3, s);
    if (s !== scrollPrev) idle = Math.min(idle, 2); scrollPrev = s;

    // flame: follows the hand; on its own it wanders like a firefly
    if (touch && !held && time - lastMove > 2.5) fl.own = true;
    if (fl.own) {
      const w = time * .42;
      let gx, gy;
      if (paper) { gx = L.sit.x + (L.sit.x > .3 ? -.34 : .30) + .05 * Math.sin(w * 1.7); gy = (L.sit.stay ? L.sit.y - camY : L.sit.y) + .06 * Math.sin(w * 2.6) - .06; }
      else if (f < .45) { gx = L.dot.x + (.5 + .5 * Math.sin(w - 1.2)) * L.tr[2] * .55 + .10 * L.u; gy = (L.tall ? .02 : -.02) + .10 * Math.sin(w * 2.3); }
      else if (k === 3 || f > 2.5) { gx = L.candle.x + (L.tall ? .30 : .62) + .05 * Math.sin(w * 2); gy = L.candle.y + .25 + .06 * Math.sin(w * 3); }
      else { gx = A.x + (L.tall ? .22 : .42) * Math.cos(w * 1.7); gy = A.y - camY + .16 * Math.sin(w * 2.6) + .04; }
      fl.tx = gx; fl.ty = gy;
    }
    const gx = fl.tx, gy = fl.ty + camY, st = fl.own ? 14 : 260, da = fl.own ? 7 : 27;
    fl.y += dCam;
    const ax = (gx - fl.x) * st - fl.vx * da, ay = (gy - fl.y) * st - fl.vy * da;
    fl.vx += ax * dt; fl.vy += ay * dt; fl.x += fl.vx * dt; fl.y += fl.vy * dt;
    fl.p += ((time > .35 ? 1 : 0) - fl.p) * Math.min(1, dt * 3.2);
    fl.lean += (clamp(-fl.vx * .30, -.8, .8) - fl.lean) * Math.min(1, dt * 12);
    fl.sq = 1 + clamp(Math.hypot(fl.vx, fl.vy) * -.06, -.25, 0) + .03 * Math.sin(time * 5.1);
    fl.h = (L.tall ? .17 : .20) * (1 + .03 * Math.sin(time * 7.3)) * (held ? 1.18 : 1);
    const speed = Math.hypot(fl.vx, fl.vy), flick = fl.p * (1 + .035 * Math.sin(time * 9.1) + .03 * Math.sin(time * 5.7)) * (held ? 1.2 : 1);

    // letters
    const titleOn = camY > -2.15 - (L.tall ? .3 : 0);
    if (titleOn) {
      melt.step(dt, L.tr, fl, fl.p * (fl.own ? .75 : 1.15) * (held ? 1.5 : 1), L.u);
      const heat = melt.heatAt((fl.x - L.tr[0]) / L.tr[2], (fl.y + fl.h * .45 - L.tr[1]) / L.tr[3]);
      drips.step(dt, fl, heat, camY - 1.3, L.u, () => sound.plop());
    }

    // ------- the dot -------
    const toFlame = Math.hypot(fl.x - A.x, fl.y - A.y);
    if (slept && ((toFlame < .42 * L.u + .1 && time > 1.6) || time > 3.4 || s > 8)) { slept = false; A.yawn = 1.7; awakeAt = time; A.sv += 3; sound.chirp(); }
    const nap = idle > 26 && !litGoal && k === 0;
    if (speed > 4.2 && toFlame < .55 && !slept && A.wide <= 0 && !fl.own) { A.startle(A.x - fl.x, A.y - fl.y); sound.chirp(1.4); }
    yawnIn -= dt; if (yawnIn < 0) { yawnIn = rnd(11, 19); if (idle > 4 && !slept) A.yawn = 1.7; }
    const release = !paper && cam > .22;
    if (release && !freed) { freed = true; thread = 1; A.vy -= .6; A.wide = 1; slept = false; sound.stretch(); }
    if (!release && freed && cam < .06) { freed = false; }
    let hx, hy, r, o = { k: 70, c: 11, asleep: slept || nap, happy: false, mouth: 0 };
    if (paper) { hx = L.sit.x; hy = L.sit.y + (L.sit.stay ? 0 : camY); r = L.sit.r; if (!L.sit.stay) A.y += dCam * .7; o.k = 90; }
    else if (!freed) { hx = L.dot.x; hy = L.dot.y; r = L.dot.r; o.k = 190; o.c = 13; }
    else {
      const H = L.home, h = j => ({ x: H[j].x, y: H[j].y, r: mix(H[j].r0, H[j].r1, j === 1 ? smooth(.1, .9, p1) : 1) });
      const a0 = k === 0 ? { x: L.dot.x * .75, y: -.02, r: L.dot.r * 1.1 } : h(Math.min(k, 3)), a1 = h(Math.min(k + 1, 3));
      const e = smooth(.12, .92, tr); r = mix(a0.r, k === 0 ? a1.r : (k === 1 ? H[2].r0 : H[3].r0), e); if (k >= 3) r = a0.r;
      hx = mix(a0.x, a1.x, e); hy = mix(a0.y, a1.y, k === 1 ? smooth(.04, .60, tr) : e);
      if (k === 0) {                                        // it takes the way where there are no words
        if (L.tall) { const gap = -1.03 - camY, q = smooth(.50, .74, tr); hy = mix(Math.max(gap, -.80), a1.y, q); hx = mix(a0.x, a1.x, e) + Math.sin(q * Math.PI) * .22; }
        else hx = mix(L.dot.x, a1.x, smooth(.42, .80, tr));
      }
      if (k === 1 && tr < .02) { hx += .10 * L.u * Math.sin(time * 1.1 + p1 * 9); hy += .05 * Math.sin(time * 2.2 + p1 * 12); }
      A.y += dCam * .55; o.k = 42; o.c = 8.5; hy += camY;
      if (k === 3 || f > 2.97) { A.y -= k === 3 ? dCam * .55 : -dCam * .45; o.k = 120; o.c = 12; }
      if (k === 3) {
        hy = -L.secs[3].cam + L.home[3].y;
        const q = L.side ? smooth(L.foot - 1.1, L.foot - .2, cam) : 0;   // on a wide screen it comes down to see to the mail
        if (q > 0) { hx = mix(hx, L.side.x, q); hy = mix(hy, camY + L.side.y, smooth(0, .8, q)); A.y += dCam * .7 * q; r = mix(r, .19, q); }
      }
    }
    // crumbs: pulled into the mouth as the page scrolls
    const here = !paper && f > .35 && f < 1.9; let chew = 0;
    if (here) {
      const cy = -2 + L.home[1].y, e1 = L.home[1];
      crumbs.forEach((c, i) => {
        const at = .10 + .78 * i / NCRUMB, eaten = f >= 1.98 ? 1 : smooth(at - .10, at, p1), q = L.tall ? .62 : 1;
        const bx = e1.x + Math.cos(c.a) * c.d * q * 1.05, by = cy + Math.sin(c.a) * c.d * q * .95 + .02 * Math.sin(time * 1.3 + i);
        const m = eaten * eaten, x = mix(bx, A.x, m), y = mix(by, A.y - .2 * A.r, m);
        if (eaten > .55 && eaten < 1) chew = Math.max(chew, smooth(.55, .8, eaten));
        if (eaten >= 1 && !c.gone) { c.gone = 1; A.sv += 5; sound.chirp(1 + i * .07); }
        if (eaten < .9) c.gone = 0;
        crumbBuf.set([x, y, mix(.06, .02, m), eaten >= 1 ? 0 : .038 * c.s * L.u * mix(1, .55, m)], i * 4);
      });
      o.mouth = chew;
    }
    // two of them
    const apart = smooth(.16, .46, p2) * (1 - smooth(.66, .94, p2)), around = smooth(.5, 1, p2);
    const split = p2 > .06 && p2 < .985 && freed;
    let hbx = 0, hby = 0;
    if (p2 > 0 && freed) {
      const X = L.tall ? .27 : Math.min(L.a * .72, L.label.w + .42), y0 = L.home[2].y, y1 = L.tall ? -.70 : -.72;
      const ph = mix(0, Math.PI, smooth(.12, .95, p2)), cy = (y0 + y1) / 2, ry = (y0 - y1) / 2;
      const wx = L.tall ? Math.min(1, Math.abs(Math.sin(ph)) * 1.2) * X : Math.sin(ph) * X;
      const yy = L.tall ? mix(y0, y1, smooth(.44, .80, p2)) : cy + Math.cos(ph) * ry;
      if (p3 <= 0 && k === 2 && tr < .02) { hx = -wx; hy = yy + camY; }
      else if (k === 2) { hx = mix(0, L.home[3].x, smooth(0, .85, tr)); hy = mix(y1, L.home[3].y, smooth(0, .85, tr)) + camY; }
      hbx = wx; hby = yy + camY;
      o.k = 120; o.c = 14;
    }
    if (split && !B.on) { B.on = true; Object.assign(B, { x: A.x + .02, y: A.y, vx: A.vx, vy: A.vy, r: A.r * .8, tx: A.tx, ty: A.ty, mood: 0 }); sound.stretch(); }
    if (B.on) {
      r *= .80; B.y += dCam;
      const d0 = Math.hypot(A.x - B.x, A.y - B.y), snap = A.r * 4.4;
      if (d0 > snap && B.bridge > 0) { B.bridge = 0; B.torn = true; A.sv -= 6; B.sv -= 6; A.wide = B.wide = .8; sound.plop(); }
      if (d0 < A.r * 2.2) B.torn = false;
      B.bridge = B.torn ? 0 : A.r * .52 * Math.pow(clamp(1 - d0 / snap), .8) + .004;
      if (!split) { hbx = A.x; hby = A.y; }
      B.step(dt, hbx, hby, split ? r : 0, B.torn ? (toFlame < .5 ? fl : { x: fl.x, y: fl.y }) : fl, { k: 120, c: 14, asleep: apart > .85 && toFlame > .9 });
      if (!split) { B.r -= dt * .1; B.bridge = 0; if (d0 < A.r * .5 || B.r < .02) { B.on = false; A.sv += 5; sound.chirp(.8); } }
    }
    if (!paper && f > 2.9) { o.happy = lit > .35 && (time * .35) % 1 < .62; if (lit > .2 && cam < L.foot - 1) hy += .07 * Math.abs(Math.sin(time * 2.6)) * smooth(.3, .8, lit); }
    if (time < gladTill) { o.happy = true; hy += .10 * Math.abs(Math.sin(time * 5.2)); }
    if (!paper) A.r = Math.max(A.r, .02);
    A.step(dt, hx, hy, r, gaze() || (litGoal && lit > .6 && time % 7 > 4 ? { x: 0, y: camY } : fl), o);
    // thread of wax between the letter and the runaway
    if (thread > 0) { const d = Math.hypot(A.x - L.iTop.x, A.y - L.iTop.y), q = 1 - d / (.95 * L.u + .25); thread = freed && q > 0 ? q : 0; if (thread <= 0) { A.sv -= 5; sound.plop(); } }

    // honeycomb cells fill where the light or the dot has been
    const hexOn = f > 1.4 && f < 3.05, hs = .185 * mix(.8, 1, L.u), hy0 = paper ? 0 : -L.secs[2].cam;
    if (hexOn && frame >= 0) {
      for (let iy = -24; iy < 24; iy++) for (let ix = -24; ix < 24; ix++) {
        if ((ix ^ iy) & 1) continue;
        const cx = ix / 2 * hs, cy = iy * .8660254 * hs + hy0, id = (iy & 63) * 64 + (ix & 63);
        const near = Math.min(Math.hypot(cx - fl.x, cy - fl.y - .08), Math.hypot(cx - A.x, cy - A.y) + .04, B.on ? Math.hypot(cx - B.x, cy - B.y) + .04 : 9);
        const goal = near < .17 ? 1 : 0; cellF[id] += goal ? (1 - cellF[id]) * Math.min(1, frame * 5) : -cellF[id] * frame * .010;
        gfx.cellData[id] = cellF[id] * 255;
      }
      gfx.cellsChanged();
    }

    // the Wick
    const s3 = paper ? 0 : L.secs[3].cam;
    const wick = { x: L.candle.x + .085 * L.candle.r, y: -s3 + L.candle.y + .16 * L.candle.r, z: .10 * L.candle.r };
    if (!litGoal && !paper && f > 2.6 && !fl.own && Math.hypot(fl.x - wick.x, fl.y + .05 - wick.y) < .13) light();
    lit += (litGoal - lit) * Math.min(1, dt * 2.0);

    if (frame < 0) return;

    // ------- uniforms -------
    const edge = paper ? (j => j === 0 ? (lost ? .80 : .84) : lost ? -1e3 : .66) : j => j > 4 ? -1e3 : j === 0 ? .86 : -(L.secs[j] ? L.secs[j].cam : L.foot) + 1;
    const hi = paper ? 0 : clamp(Math.floor(f + .5), 0, 4), c = i => COATS[paper ? (lost ? [0, 1, 1] : [1, 2, 5])[clamp(i + 1, 0, 2)] : clamp(i + 1, 0, 5)];
    const cols = [c(hi - 1), c(hi), c(hi + 1)], end = paper ? 0 : smooth(2.2, 3, f);
    const amb = [0, 1, 2].map(i => paper ? c(1).a[i] : mix(c(k).a[i], c(k + 1).a[i], smooth(.2, .8, tr)) * (1 - .35 * end * (1 - lit)) * (1 + .5 * lit));
    const nightly = cols.map(q => q.c.map((v, i) => q === COATS[4] ? mix(v, lin('#ff9a1c')[i], lit * .85) : v));
    // behind light words the flame itself steps back, so that they can be read
    const quiet = (q => q && q.w * (1 - lit * (k >= 3 ? 1 : 0)) > 0 ? [q.x, q.y, q.w, q.h] : [0, 0, 0, 0])(paper ? L.hush : [L.quiet[0], L.quiet[1], lit < .5 ? L.quiet[3] : null].reduce((m, q) => q && (!m || Math.abs(q.y - fl.y) - q.h < Math.abs(m.y - fl.y) - m.h) ? q : m, null));
    const fy = fl.y + fl.h * .4, hd = quiet[2] ? Math.hypot(Math.max(Math.abs(fl.x - quiet[0]) - quiet[2], 0), Math.max(Math.abs(fy - quiet[1]) - quiet[3], 0)) : 1;
    hush += (1 - smooth(.04, .16, hd) - hush) * Math.min(1, frame * 9);
    const keepOf = i => paper ? L.calm : i === 0 ? [L.tr[0] + .04, L.tr[0] + L.tr[2] - .04, L.tall ? .16 : .20, 0] : L.keep[Math.min(i, 4)];
    [edge(hi), edge(hi + 1)].forEach((ey, row) => { const keep = keepOf(hi + row);           // every run of wax on the two borders in sight
      const seed = cols[row].s, grow = .75 + .85 * smooth(-1.1, 1.1, ey - camY), gy = Math.exp(-(((ey - .2 - fl.y) / .42) ** 2));
      for (let i = 0; i < NCOL; i++) {
        const id = i - NCOL / 2 + seed * 37, h1 = hash(id), h2 = hash(id + 51.3), h3 = hash(id + 13.7), cx = (i - NCOL / 2 + .5 + .42 * (h2 - .5)) * .205;
        const free = h2 > .64 && h1 < .8, near = smooth(keep[0] - .16, keep[0], cx) * (1 - smooth(keep[1], keep[1] + .16, cx));
        const len = Math.min((.10 + .70 * h1 ** 3 + .16 * h3 * h3) * grow + Math.exp(-(((cx - fl.x) / .17) ** 2)) * gy * .16, mix(.96, keep[2], near));
        runs.set([cx, Math.max(len, .01), free ? 0 : .205 * (.15 + .11 * h3 + .07 * h1), .55 * smooth(.10, .34, len)], (row * NCOL + i) * 4);
      }
    });
    Object.assign(U, {
      uCam: [px * .10, py * -.05 + .02, camY, 4.2], uView: [L.a, 2 / gfx.gl.drawingBufferHeight, time],
      uFlame: [fl.x, fl.y, .17, fl.h], uFlameP: [flick * (1 - .45 * lit), fl.lean, fl.sq, hush], uTR: L.tr,
      uDrip: drips.a, uDripT: drips.b, uDripBox: drips.box,
      uA: [A.x, A.y, freed ? .10 : .035, A.r], uB: [B.x, B.y, .10, B.on ? B.r : 0], uAS: A.stretch([], 0, time), uBS: B.stretch([], 2, time),
      uAT: [A.tx, A.ty, freed ? .0001 : .035 * L.u, 0], uBT: [B.tx, B.ty, 0, B.on ? B.bridge : 0],
      uThread: [L.iTop.x, L.iTop.y, .03, thread > 0 ? .020 * L.u * Math.pow(thread, .6) + .002 : 0],
      uCandle: [L.candle.x, -s3 + L.candle.y, L.candle.r, lit], uBig: [wick.x - .02 * L.candle.r, wick.y, wick.z, (L.tall ? .52 : .82) * (1 + .02 * Math.sin(time * 4.1))],
      uCrumb: crumbBuf, uEdge: [edge(hi), edge(hi + 1)], uCol: nightly.flat(), uMode: cols.map(q => q.m), uSeed: cols.map(q => q.s),
      uQuiet: quiet,
      uRun: runs, uFoot: edge(4), uHex: [0, hy0, hs, 0], uAmb: amb, uWax: lin('#ffdc9c'), uBoost: 1.12,
      uLabel: [L.label.x, -(paper ? 0 : L.secs[2].cam) + L.label.y, !paper && f > 1.2 && f < 3.2 ? L.label.w : 0, L.label.h], uLabelCol: lin('#ffe9c9'),
      uEyeA: [A.lookX, A.lookY, A.open, A.mood], uEyeB: [B.lookX, B.lookY, B.open, B.mood], uMouth: [A.mouth, B.mouth, .9, 1],
    });
    // DOM text is lit by the same flame
    root.style.setProperty('--fx', (fl.x * L.S + L.vw / 2).toFixed(1) + 'px');
    root.style.setProperty('--fy', (-(fl.y + fl.h * .4 - camY) * L.S + L.vh / 2).toFixed(1) + 'px');
    U.key = (titleOn ? 'T' : '') + (here ? 'C' : '') + (f > 1.95 && !paper && (lit > .005 || camY - 1.05 < L.candle.y - s3 + .5 * L.candle.r + .1) ? 'K' : '');
    sound.tick(speed, flick);
  }
  const draw = () => gfx.frame(U.key, U, L.t);

  // ---------------- loop ----------------
  const cold = paper ? [''] : ['T', 'TC', 'C', '', 'K', 'CK']; for (const key of cold) gfx.variant(key);
  step(0);
  let last = 0, due = 0, raf = 0, shown = false; const costs = []; let seen = 0, left = 3, born = 0;
  function tick(now) {
    raf = requestAnimationFrame(tick);
    if (now < due - 2) return;                             // sixty pictures a second are enough, whatever the screen can do
    due = Math.max(due + 1000 / 60, now - 1);
    const ms = now - last; last = now;
    const dt = Math.min(.05, ms / 1000), n = Math.max(1, Math.ceil(dt / .009));
    for (let i = 1; i <= n; i++) step(dt / n, i === n ? dt : -1);
    if (!gfx.isReady(U.key)) return;
    const next = shown && cold.length && gfx.isReady(cold[0]) ? cold.shift() : null;
    try { if (next !== null) gfx.warm(next, U, L.t); draw(); } catch (e) { console.warn(e); stop(); still(); return; }
    if (!shown) { shown = true; born = now; root.classList.add('shown'); return; }
    if (next !== null || ms > 250 || Q.has('dpr')) return;
    if (cold.length && now - born < 3000) return;          // shaders still being built: the card is busy with something else
    if (decided ? seen++ % 6 === 0 : true) gfx.cost(v => { costs.push(v); adapt(); });
  }
  // Pixels are the only thing that gives way: down when the card itself is late, up once and only if it is clearly idle.
  // The gap between pictures says nothing: a phone that saves its battery shows thirty a second with a fast card.
  function adapt() {
    const n = costs.length; if (n < 10 || raf === 0) return;
    const c = [...costs].sort((a, b) => a - b), area = dpr * dpr * L.vw * L.vh;
    const low = c[n >> 2], m = c[n >> 1];                  // a hiccup elsewhere only adds time, so a slow card is slow in its best frames too
    if (low > 13 && left > 0) { left--; costs.length = 0; return pixels(area * clamp(9 / low, .3, .8)); }
    if (decided) { costs.length = 0; return; }
    if (n < 30) return;
    decided = true; costs.length = 0; const k = clamp(8 / Math.max(1, m), 1, Math.max(4, START * 2 / area)); if (k > 1.35) pixels(area * k);
  }
  function pixels(v) {
    budget = v; try { sessionStorage.setItem(KEY, Math.round(v)); } catch (e) { /* private mode */ }
    const d = fit(); if (Math.abs(d / dpr - 1) < .04) return;
    const up = d > dpr; dpr = d; if (up && !paper) letters();
    gfx.resize(Math.round(L.vw * dpr), Math.round(L.vh * dpr));
  }
  const start = () => { if (!raf && !document.hidden && !calm.matches) { last = performance.now(); due = 0; costs.length = 0; raf = requestAnimationFrame(tick); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };
  document.addEventListener('visibilitychange', () => document.hidden ? (stop(), sound.hush()) : start());
  let rs; addEventListener('resize', () => { clearTimeout(rs); rs = setTimeout(() => { if (canvas.clientWidth !== L.vw || Math.abs(canvas.clientHeight - L.vh) > (matchMedia('(pointer: coarse)').matches ? L.vh * .22 : 1)) {   // the address bar of a phone comes and goes: not a reason to start over
      dpr = fit(); layout(); if (calm.matches) pose(); } }, 120); });
  document.fonts && document.fonts.ready.then(() => { layout(); });

  // reduced motion: the same wax, one still picture per scroll position
  let posing = 0;
  function pose() {
    cancelAnimationFrame(posing);
    posing = requestAnimationFrame(function go() {
      fl.own = true; lastMove = -99;
      const t = time; for (let i = 0; i < 240; i++) step(.016); time = t;
      if (!gfx.isReady(U.key)) { posing = requestAnimationFrame(go); return; }
      draw(); root.classList.add('shown');
    });
  }
  if (calm.matches) { slept = false; addEventListener('scroll', pose, { passive: true }); pose(); } else start();
  calm.addEventListener('change', () => { dpr = fit(); layout(); if (calm.matches) { stop(); pose(); } else start(); });
  window.__wax = { gfx, fl, A, B, L, U, step, draw, stop, start, light, melt, sound, get dpr() { return dpr; }, set(d) { dpr = d; layout(); }, get raf() { return raf; } };
}
boot();
