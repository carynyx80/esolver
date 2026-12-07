"use client";
/**
 * Tiny Web Audio synth for the Enter App cinematic. No audio files.
 * - riser: two detuned saws + noise through a sweeping low-pass
 * - bass hit: sine pitch drop + short high-passed noise click
 * iOS/Safari: the AudioContext is created/resumed inside a user gesture (primeAudio on first pointerdown,
 * and again synchronously inside the Enter App click).
 */

const MUTE_KEY = "called:muted";
type Ctx = AudioContext;

let ctx: Ctx | null = null;
let master: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
const listeners = new Set<(m: boolean) => void>();

export function isMuted(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
}

export function setMuted(m: boolean) {
  try {
    window.localStorage.setItem(MUTE_KEY, m ? "1" : "0");
  } catch {
    /* private mode */
  }
  if (master && ctx) master.gain.setTargetAtTime(m ? 0 : 1, ctx.currentTime, 0.02);
  listeners.forEach((l) => l(m));
}

export function onMutedChange(fn: (m: boolean) => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

function getCtx(): Ctx | null {
  if (typeof window === "undefined") return null;
  if (ctx) return ctx;
  const AC: typeof AudioContext | undefined =
    window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  try {
    ctx = new AC();
  } catch {
    return null;
  }
  master = ctx.createGain();
  master.gain.value = isMuted() ? 0 : 1;
  master.connect(ctx.destination);
  return ctx;
}

function noise(c: Ctx): AudioBuffer {
  if (noiseBuf && noiseBuf.sampleRate === c.sampleRate) return noiseBuf;
  const len = Math.floor(c.sampleRate * 2);
  noiseBuf = c.createBuffer(1, len, c.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return noiseBuf;
}

/** Call inside a user gesture. Creates/resumes the context and plays a silent tick (iOS unlock). */
export function primeAudio() {
  const c = getCtx();
  if (!c) return;
  if (c.state === "suspended") void c.resume().catch(() => {});
  try {
    const b = c.createBuffer(1, 1, 22050);
    const s = c.createBufferSource();
    s.buffer = b;
    s.connect(c.destination);
    s.start(0);
  } catch {
    /* ignore */
  }
  noise(c);
}

let primedOnce = false;
/** Attach a one-time pointerdown/touchend listener that primes the context. */
export function installAudioPrimer() {
  if (typeof window === "undefined" || primedOnce) return;
  primedOnce = true;
  const handler = () => {
    primeAudio();
    window.removeEventListener("pointerdown", handler, true);
    window.removeEventListener("touchend", handler, true);
    window.removeEventListener("keydown", handler, true);
  };
  window.addEventListener("pointerdown", handler, true);
  window.addEventListener("touchend", handler, true);
  window.addEventListener("keydown", handler, true);
}

export interface Cue {
  stop(): void;
}

/**
 * Schedule the full cinematic score on the audio clock: riser 0..riserEnd, bass hit at hitAt (seconds from now).
 * Returns a handle that fades everything out (for Skip).
 */
export function playCinematic(opts: { riserEnd?: number; hitAt?: number } = {}): Cue {
  const c = getCtx();
  if (!c || !master) return { stop() {} };
  if (c.state === "suspended") void c.resume().catch(() => {});
  const riserEnd = opts.riserEnd ?? 1.55;
  const hitAt = opts.hitAt ?? 1.6;
  const t0 = c.currentTime + 0.02;

  const bus = c.createGain();
  bus.gain.value = 1;
  bus.connect(master);
  const nodes: AudioScheduledSourceNode[] = [];

  // ---- riser
  const lp = c.createBiquadFilter();
  lp.type = "lowpass";
  lp.Q.value = 6;
  lp.frequency.setValueAtTime(180, t0);
  lp.frequency.exponentialRampToValueAtTime(7000, t0 + riserEnd);
  const rg = c.createGain();
  rg.gain.setValueAtTime(0.0001, t0);
  rg.gain.exponentialRampToValueAtTime(0.16, t0 + riserEnd * 0.85);
  rg.gain.exponentialRampToValueAtTime(0.0001, t0 + riserEnd + 0.08);
  lp.connect(rg).connect(bus);
  for (const detune of [-9, 9]) {
    const o = c.createOscillator();
    o.type = "sawtooth";
    o.detune.value = detune;
    o.frequency.setValueAtTime(110, t0);
    o.frequency.exponentialRampToValueAtTime(440, t0 + riserEnd);
    o.connect(lp);
    o.start(t0);
    o.stop(t0 + riserEnd + 0.1);
    nodes.push(o);
  }
  const n = c.createBufferSource();
  n.buffer = noise(c);
  const ng = c.createGain();
  ng.gain.setValueAtTime(0.0001, t0);
  ng.gain.exponentialRampToValueAtTime(0.09, t0 + riserEnd);
  ng.gain.exponentialRampToValueAtTime(0.0001, t0 + riserEnd + 0.06);
  const bp = c.createBiquadFilter();
  bp.type = "bandpass";
  bp.Q.value = 1.2;
  bp.frequency.setValueAtTime(600, t0);
  bp.frequency.exponentialRampToValueAtTime(9000, t0 + riserEnd);
  n.connect(bp).connect(ng).connect(bus);
  n.start(t0);
  n.stop(t0 + riserEnd + 0.1);
  nodes.push(n);

  // ---- bass hit
  const th = t0 + hitAt;
  const sub = c.createOscillator();
  sub.type = "sine";
  sub.frequency.setValueAtTime(140, th);
  sub.frequency.exponentialRampToValueAtTime(38, th + 0.45);
  const sg = c.createGain();
  sg.gain.setValueAtTime(0.0001, th);
  sg.gain.exponentialRampToValueAtTime(0.9, th + 0.008);
  sg.gain.exponentialRampToValueAtTime(0.0001, th + 0.9);
  // gentle saturation for small speakers
  const shaper = c.createWaveShaper();
  const curve = new Float32Array(1024);
  for (let i = 0; i < 1024; i++) {
    const x = (i / 1023) * 2 - 1;
    curve[i] = Math.tanh(2.2 * x);
  }
  shaper.curve = curve;
  sub.connect(sg).connect(shaper).connect(bus);
  sub.start(th);
  sub.stop(th + 1);
  nodes.push(sub);

  const click = c.createBufferSource();
  click.buffer = noise(c);
  const hp = c.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 2500;
  const cg = c.createGain();
  cg.gain.setValueAtTime(0.0001, th);
  cg.gain.exponentialRampToValueAtTime(0.35, th + 0.002);
  cg.gain.exponentialRampToValueAtTime(0.0001, th + 0.04);
  click.connect(hp).connect(cg).connect(bus);
  click.start(th);
  click.stop(th + 0.06);
  nodes.push(click);

  return {
    stop() {
      try {
        const now = c.currentTime;
        bus.gain.cancelScheduledValues(now);
        bus.gain.setValueAtTime(bus.gain.value, now);
        bus.gain.linearRampToValueAtTime(0, now + 0.08);
        nodes.forEach((s) => {
          try {
            s.stop(now + 0.1);
          } catch {
            /* already stopped */
          }
        });
      } catch {
        /* ignore */
      }
    },
  };
}
