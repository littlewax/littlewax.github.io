// Tiny synth: everything is made on the spot, nothing is loaded. Off until asked for.
export function createSound(btn) {
  let ac, out, hum, on = false, crackle = 0;
  const label = () => { btn.setAttribute('aria-pressed', on); };
  btn.hidden = !(window.AudioContext);
  btn.addEventListener('click', () => {
    on = !on; label();
    if (on && !ac) {
      ac = new AudioContext(); out = ac.createGain(); out.gain.value = 0; out.connect(ac.destination);
      hum = ac.createGain(); hum.gain.value = .05;
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420;
      for (const [f, g] of [[110, .5], [164.8, .3], [220.6, .25], [277.2, .12]]) { const o = ac.createOscillator(), q = ac.createGain(); o.type = 'triangle'; o.frequency.value = f; q.gain.value = g; o.connect(q).connect(lp); o.start(); }
      lp.connect(hum).connect(out);
    }
    if (ac) { ac.resume(); out.gain.setTargetAtTime(on ? .8 : 0, ac.currentTime, .12); if (on) chirp(); }
  });
  const tone = (f0, f1, d, g, type = 'sine', delay = 0) => {
    if (!on || !ac) return; const t = ac.currentTime + delay, o = ac.createOscillator(), q = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d);
    q.gain.setValueAtTime(0, t); q.gain.linearRampToValueAtTime(g, t + .012); q.gain.exponentialRampToValueAtTime(.0001, t + d);
    o.connect(q).connect(out); o.start(t); o.stop(t + d + .05);
  };
  const noise = (d, g, f) => {
    if (!on || !ac) return; const n = Math.floor(ac.sampleRate * d), b = ac.createBuffer(1, n, ac.sampleRate), a = b.getChannelData(0);
    for (let i = 0; i < n; i++) a[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
    const s = ac.createBufferSource(), q = ac.createGain(), bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = .8;
    s.buffer = b; q.gain.value = g; s.connect(bp).connect(q).connect(out); s.start();
  };
  const chirp = (k = 1) => { tone(520 * k, 880 * k, .11, .10); tone(760 * k, 620 * k, .14, .07, 'sine', .10); };
  return {
    chirp, plop: () => tone(420, 130, .16, .14), stretch: () => tone(180, 430, .38, .07, 'triangle'),
    whoosh: () => { noise(.9, .5, 500); [392, 494, 587, 784].forEach((f, i) => tone(f, f * 1.002, 1.4, .07, 'triangle', .12 + i * .11)); },
    tick(speed) { if (!on) return; if (Math.random() < .006 + speed * .002) noise(.03, .12, 2400 + Math.random() * 2500); },
    hush() { if (ac) ac.suspend(); btn.setAttribute('aria-pressed', on = false); if (out) out.gain.value = 0; },
  };
}
