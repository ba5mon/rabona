"use client";
/** Tiny synthesised sound kit (no audio files): kick, whistle, crowd, reel ticks. */

let ctx: AudioContext | null = null;
let muted = false;
try {
  muted = typeof window !== "undefined" && localStorage.getItem("rb_muted") === "1";
} catch {}

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  try {
    localStorage.setItem("rb_muted", m ? "1" : "0");
  } catch {}
}

/** Must be called from a user gesture (e.g. the Kick off button) before sounds can play. */
export function unlockAudio() {
  if (typeof window === "undefined") return;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return;
  ctx ??= new AC();
  if (ctx.state === "suspended") ctx.resume();
}

function ready(): AudioContext | null {
  return !muted && ctx && ctx.state === "running" ? ctx : null;
}

function noise(c: AudioContext, seconds: number) {
  const buf = c.createBuffer(1, Math.floor(c.sampleRate * seconds), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  return src;
}

export const sfx = {
  kick(strength = 0.5) {
    const c = ready();
    if (!c) return;
    const t = c.currentTime;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = "square";
    o.frequency.setValueAtTime(220, t);
    o.frequency.exponentialRampToValueAtTime(55, t + 0.12);
    g.gain.setValueAtTime(0.12 + strength * 0.08, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    o.connect(g).connect(c.destination);
    o.start(t);
    o.stop(t + 0.22);
    const n = noise(c, 0.05);
    const ng = c.createGain();
    ng.gain.setValueAtTime(0.25, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    n.connect(ng).connect(c.destination);
    n.start(t);
  },

  whistle(blasts = 1, long = false) {
    const c = ready();
    if (!c) return;
    for (let b = 0; b < blasts; b++) {
      const t = c.currentTime + b * 0.42;
      const len = long && b === blasts - 1 ? 0.9 : 0.28;
      const g = c.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.09, t + 0.02);
      g.gain.setValueAtTime(0.09, t + len - 0.05);
      g.gain.linearRampToValueAtTime(0, t + len);
      const lfo = c.createOscillator();
      const lfoGain = c.createGain();
      lfo.frequency.value = 28;
      lfoGain.gain.value = 90;
      lfo.connect(lfoGain);
      for (const f of [2750, 2900]) {
        const o = c.createOscillator();
        o.type = "triangle";
        o.frequency.value = f;
        lfoGain.connect(o.frequency);
        o.connect(g);
        o.start(t);
        o.stop(t + len);
      }
      lfo.start(t);
      lfo.stop(t + len);
      g.connect(c.destination);
    }
  },

  /** Crowd roar; intensity 0..1 scales loudness and length. */
  roar(intensity: number) {
    const c = ready();
    if (!c) return;
    const t = c.currentTime;
    const dur = 1.2 + intensity * 2.4;
    const n = noise(c, dur);
    const bp = c.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 700;
    bp.Q.value = 0.6;
    const g = c.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.exponentialRampToValueAtTime(0.06 + intensity * 0.22, t + 0.35);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    n.connect(bp).connect(g).connect(c.destination);
    n.start(t);
  },

  groan() {
    const c = ready();
    if (!c) return;
    const t = c.currentTime;
    const n = noise(c, 1.3);
    const lp = c.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(900, t);
    lp.frequency.exponentialRampToValueAtTime(180, t + 1.2);
    const g = c.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.exponentialRampToValueAtTime(0.14, t + 0.15);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.3);
    n.connect(lp).connect(g).connect(c.destination);
    n.start(t);
  },

  tick(freq = 1400, vol = 0.05) {
    const c = ready();
    if (!c) return;
    const t = c.currentTime;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = "square";
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.03);
    o.connect(g).connect(c.destination);
    o.start(t);
    o.stop(t + 0.04);
  },

  /** Chiptune goal jingle: longer and higher the better the finish (level 0..1). */
  goal(level: number) {
    const c = ready();
    if (!c) return;
    const t0 = c.currentTime;
    const scale = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98, 2093];
    const notes = 3 + Math.round(level * 4);
    for (let i = 0; i < notes; i++) {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = "square";
      o.frequency.value = scale[Math.min(i, scale.length - 1)];
      const t = t0 + i * 0.085;
      const len = i === notes - 1 ? 0.35 : 0.08;
      g.gain.setValueAtTime(0.06, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + len);
      o.connect(g).connect(c.destination);
      o.start(t);
      o.stop(t + len + 0.02);
    }
    this.roar(level);
  },

  /** Descending "wah-wah" when the keeper saves it. */
  save() {
    const c = ready();
    if (!c) return;
    const t0 = c.currentTime;
    [392, 370, 349, 262].forEach((f, i) => {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = "square";
      const t = t0 + i * 0.16;
      o.frequency.setValueAtTime(f, t);
      o.frequency.linearRampToValueAtTime(f * 0.94, t + 0.15);
      g.gain.setValueAtTime(0.05, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + (i === 3 ? 0.5 : 0.15));
      o.connect(g).connect(c.destination);
      o.start(t);
      o.stop(t + 0.55);
    });
  },

  /** Schedule clicks at the given offsets (seconds) — used for the rarity reel. */
  ticksAt(offsets: number[]) {
    const c = ready();
    if (!c) return;
    const t0 = c.currentTime;
    for (const off of offsets) {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = "square";
      o.frequency.value = 1800;
      g.gain.setValueAtTime(0.025, t0 + off);
      g.gain.exponentialRampToValueAtTime(0.0005, t0 + off + 0.025);
      o.connect(g).connect(c.destination);
      o.start(t0 + off);
      o.stop(t0 + off + 0.03);
    }
  },
};
