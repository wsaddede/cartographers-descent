'use strict';
/* audio.js — WebAudio-synthesised sound for The Cartographer's Descent. No files, no network. */
window.GameAudio = (function () {
  let ctx = null, master = null, muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    return true;
  }

  function tone(freq, dur, type, vol, slideTo, delay) {
    if (muted || !ensure()) return;
    const t0 = ctx.currentTime + (delay || 0);
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol || 0.2, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(master);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }

  function noise(dur, vol, freq, delay) {
    if (muted || !ensure()) return;
    const t0 = ctx.currentTime + (delay || 0);
    const len = Math.max(1, (ctx.sampleRate * dur) | 0);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq || 900;
    const g = ctx.createGain(); g.gain.value = vol || 0.15;
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t0);
  }

  return {
    unlock: ensure,
    toggleMute() { muted = !muted; return muted; },
    isMuted() { return muted; },
    step() { noise(0.05, 0.05, 500 + Math.random() * 300); },
    bump() { tone(110, 0.09, 'triangle', 0.16, 70); },
    ink() { tone(880, 0.16, 'sine', 0.2, 1320); tone(1760, 0.22, 'sine', 0.1, null, 0.06); },
    compass() { tone(659, 0.14, 'triangle', 0.2); tone(988, 0.2, 'triangle', 0.2, null, 0.1); },
    key() { tone(1175, 0.12, 'square', 0.07); tone(1568, 0.2, 'square', 0.07, null, 0.09); },
    gate() { noise(0.4, 0.2, 240); tone(98, 0.45, 'sawtooth', 0.12, 65); },
    thorn() { tone(320, 0.18, 'sawtooth', 0.16, 140); noise(0.12, 0.12, 2200); },
    wraith() { tone(740, 0.5, 'sine', 0.18, 220); tone(751, 0.5, 'sine', 0.12, 223); },
    tick() { tone(1200, 0.05, 'square', 0.06); },
    win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.34, 'triangle', 0.22, null, i * 0.13)); },
    lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'triangle', 0.2, null, i * 0.16)); },
    level() { [440, 554, 659].forEach((f, i) => tone(f, 0.26, 'triangle', 0.2, null, i * 0.1)); },
  };
})();
