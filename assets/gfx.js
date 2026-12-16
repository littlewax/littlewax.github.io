// WebGL2 renderer: cone prepass -> quarter-res shadows -> full-res wax.
import { SHADERS } from './shaders.js?v=9623fec8';

export const NDRIP = 8, NCRUMB = 9, NCOL = 40, TILE = 8, MELT_W = 128, MELT_H = 64;
const HEAD = `#version 300 es\n#define NDRIP ${NDRIP}\n#define NCRUMB ${NCRUMB}\n#define NCOL ${NCOL}\n`;

export function createGfx(canvas, titleImg, meta) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  if (!gl || !gl.getExtension('EXT_color_buffer_float')) return null;
  gl.getExtension('OES_texture_float_linear');
  const par = gl.getExtension('KHR_parallel_shader_compile');
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);

  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const program = (frag, defs = '') => {
    const p = gl.createProgram();
    const v = sh(gl.VERTEX_SHADER, HEAD + SHADERS.full), f = sh(gl.FRAGMENT_SHADER, HEAD + defs + frag);
    gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p);
    return { p, f, v, u: null };
  };
  const ready = q => q.u || !par || gl.getProgramParameter(q.p, par.COMPLETION_STATUS_KHR);
  const use = q => {
    gl.useProgram(q.p);
    if (!q.u) {
      if (!gl.getProgramParameter(q.p, gl.LINK_STATUS)) throw new Error(gl.getShaderInfoLog(q.f) || gl.getProgramInfoLog(q.p) || 'link');
      q.u = {}; const n = gl.getProgramParameter(q.p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(q.p, i); q.u[a.name.replace('[0]', '')] = [gl.getUniformLocation(q.p, a.name), a.type]; }
    }
    return q.u;
  };
  const set = (u, vals) => {
    for (const k in vals) {
      const e = u[k]; if (!e) continue; const v = vals[k], l = e[0];
      switch (e[1]) {
        case gl.FLOAT: gl.uniform1f(l, v); break;
        case gl.FLOAT_VEC2: gl.uniform2fv(l, v); break;
        case gl.FLOAT_VEC3: gl.uniform3fv(l, v); break;
        case gl.FLOAT_VEC4: gl.uniform4fv(l, v); break;
        default: gl.uniform1i(l, v);
      }
    }
  };
  const tex = (w, h, ifmt, fmt, type, filt, data = null, wrap = gl.CLAMP_TO_EDGE) => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, fmt, type, data);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, filt);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, wrap);
    return { t, w, h };
  };
  const target = (w, h, filt) => {
    const q = tex(w, h, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, filt);
    q.f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, q.f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, q.t, 0); return q;
  };
  const fullTarget = (w, h) => {
    const q = tex(w, h, gl.RGBA32F, gl.RGBA, gl.FLOAT, gl.NEAREST);
    q.f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, q.f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, q.t, 0); return q;
  };
  const coneTarget = (w, h) => {
    const q = tex(w, h, gl.R32F, gl.RED, gl.FLOAT, gl.NEAREST);
    q.f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, q.f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, q.t, 0); return q;
  };
  const drop = q => { if (q) { gl.deleteTexture(q.t); gl.deleteFramebuffer(q.f); } };
  const bind = (unit, q) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, q.t); return unit; };
  const pass = (q, w, h) => { gl.bindFramebuffer(gl.FRAMEBUFFER, q ? q.f : null); gl.viewport(0, 0, w, h); gl.drawArrays(gl.TRIANGLES, 0, 3); };

  // --- the baked title (16 bits split over R and G) ---
  const [aw, ah] = meta.atlas, c2 = document.createElement('canvas'); c2.width = aw; c2.height = ah;
  const cx = c2.getContext('2d', { willReadFrequently: true }); if (titleImg) cx.drawImage(titleImg, 0, 0);
  const px = cx.getImageData(0, 0, aw, ah).data, F = new Float32Array(aw * ah), [f0, f1] = meta.range;
  for (let i = 0; i < F.length; i++) F[i] = f0 + (px[i * 4] * 256 + px[i * 4 + 1]) / 65535 * (f1 - f0);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  const half = tex(aw, ah, gl.R16F, gl.RED, gl.FLOAT, gl.LINEAR, F);
  const meltData = new Float32Array(MELT_W * MELT_H * 4);
  const melt = tex(MELT_W, MELT_H, gl.RGBA16F, gl.RGBA, gl.FLOAT, gl.LINEAR, meltData);
  const cellData = new Uint8Array(64 * 64);
  const cells = tex(64, 64, gl.R8, gl.RED, gl.UNSIGNED_BYTE, gl.NEAREST, cellData);

  const pTitle = program(SHADERS.title, 'precision highp float;\n'), pGrad = program(SHADERS.grad, 'precision highp float;\n');
  const variants = {};
  const variant = key => variants[key] || (variants[key] = (() => {
    const d = [...key].map(k => ({ T: '#define TITLE\n', C: '#define CRUMBS\n', K: '#define CANDLE\n' })[k] || '').join('') + SHADERS.common;
    return { cone: program(SHADERS.cone, d), shade: program(SHADERS.shade, d), main: program(SHADERS.main, d) };
  })());
  const isReady = key => { const v = variant(key); return ready(v.cone) && ready(v.shade) && ready(v.main) && ready(pTitle) && ready(pGrad); };

  let W = 0, H = 0, cone, shade, tA, tB, titleDirty = true;
  const api = {
    gl, F, meltData, cellData, variant, isReady,
    resize(w, h, titlePx) {
      if (w !== W || h !== H) {
        W = canvas.width = w; H = canvas.height = h;
        drop(cone); drop(shade);
        cone = coneTarget(Math.ceil(w / TILE), Math.ceil(h / TILE));
        shade = target(Math.ceil(w / 4), Math.ceil(h / 4), gl.LINEAR);
      }
      const tw = Math.min(2400, Math.max(64, Math.round(titlePx[0]))), th = Math.max(64, Math.round(tw * titlePx[1] / titlePx[0]));
      if (!tA || tA.w !== tw || tA.h !== th) { drop(tA); drop(tB); tA = fullTarget(tw, th); tB = target(tw, th, gl.LINEAR); }
      titleDirty = true;
    },
    meltChanged() { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, melt.t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, MELT_W, MELT_H, gl.RGBA, gl.FLOAT, meltData); titleDirty = true; },
    cellsChanged() { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, cells.t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 64, 64, gl.RED, gl.UNSIGNED_BYTE, cellData); },
    // the driver builds a pipeline at the first draw; do that on one pixel, before the scene is needed
    warm(key, u, t) { gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, 1, 1); try { api.frame(key, u, t); } finally { gl.disable(gl.SCISSOR_TEST); } },
    frame(key, u, t) {
      if (titleDirty && key.includes('T') && !gl.isEnabled(gl.SCISSOR_TEST)) {
        titleDirty = false;
        set(use(pTitle), { ...t, uAtlas: bind(0, half), uMelt: bind(1, melt), uAtlasPx: [aw, ah], uMeltPx: [MELT_W, MELT_H], uEm: meta.em, uPad: meta.pad });
        pass(tA, tA.w, tA.h);
        set(use(pGrad), { uF: bind(0, tA), uStep: [t.uTR[2] / tA.w, t.uTR[3] / tA.h] });
        pass(tB, tB.w, tB.h);
      }
      const v = variant(key);
      const com = { ...u, uTitle: bind(0, tB) };
      // tiles are addressed by gl_FragCoord / TILE, so the low-res frame is a hair larger than the canvas
      set(use(v.cone), { ...com, uTile: TILE, uFit: [cone.w * TILE / W, cone.h * TILE / H] }); pass(cone, cone.w, cone.h);
      set(use(v.shade), com); pass(shade, shade.w, shade.h);
      set(use(v.main), { ...com, uTile: TILE, uCone: bind(1, cone), uShade: bind(2, shade), uCells: bind(3, cells) });
      pass(null, W, H);
    },
  };
  return api;
}
