/* Sonidos propios de massacre, conquesta doble y cambio de líder (WebAudio, sin ficheros).
   Respetan el botón de silencio de ./sound. */
import { sfx } from "./sound";

let ac: AudioContext | null = null;
function ctx(): AudioContext | null {
  try {
    if (!ac) {
      const C = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (!C) return null;
      ac = new C();
    }
    if (ac && ac.state === "suspended") void ac.resume();
    return ac;
  } catch { return null; }
}

function tone(c: AudioContext, type: OscillatorType, f0: number, f1: number, t0: number, dur: number, vol: number) {
  const o = c.createOscillator(), g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t0);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(c.destination);
  o.start(t0); o.stop(t0 + dur + 0.02);
}

function noise(c: AudioContext, t0: number, dur: number, vol: number, cut: number) {
  const n = Math.floor(c.sampleRate * dur), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = b; f.type = "lowpass"; f.frequency.value = cut; g.gain.value = vol;
  s.connect(f); f.connect(g); g.connect(c.destination);
  s.start(t0);
}

function play(fn: (c: AudioContext, t: number) => void) {
  try { if (sfx.muted()) return; } catch { /* sin API de silencio */ }
  const c = ctx(); if (!c) return;
  fn(c, c.currentTime + 0.01);
}

export const sfxX = {
  /** Massacre: golpe grave descendente + ruido + estocada disonante. */
  massacre() { play((c, t) => { tone(c, "sine", 150, 45, t, 0.6, 0.12); tone(c, "triangle", 110, 55, t, 0.45, 0.06); noise(c, t, 0.3, 0.05, 400); }); },
  /** Conquesta doble: arpegio ascendente brillante con destello final. */
  doble() {},
  /** Cambio de líder: pequeña fanfarria de tres notas. */
  leader() { play((c, t) => { ([[392, 0], [523.25, 0.11], [659.25, 0.22]] as const).forEach(([f, d]) => tone(c, "square", f, f, t + d, 0.22, 0.07)); tone(c, "triangle", 784, 784, t + 0.33, 0.4, 0.12); }); },
  /** Rótulo entre batallas (2/3 y última): swoosh minimalista + toc cálido de madera (+ armónico suave en la última). */
  banner(n: 2 | 3) {
    play((c, t) => {
      noise(c, t, 0.16, 0.045, n === 3 ? 1100 : 900);
      tone(c, "triangle", 220, 140, t + 0.03, 0.07, 0.08);
      if (n === 3) tone(c, "sine", 880, 880, t + 0.05, 0.18, 0.05);
    });
  },
};