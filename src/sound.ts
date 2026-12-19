// ============================================================
// Conquesta Catalunya · sound.ts  (v2 · graves)
// Efectos de sonido SINTETIZADOS con WebAudio: no hay archivos que cargar, funcionan sin conexión (PWA)
// y se ajustan solos a la velocidad de la simulación.
//
//   sfx.slot(kind,last)  ruleta del nombre (tic grave en cada paso; «fijado» distinto atacante/defensor)
//   sfx.dieTick(n)       dados: golpecito en cada cara que aparece al girar
//   sfx.dieLock(atk)     dados: sonido de fijación al quedarse en su valor
//   sfx.winner()         resultado de la batalla
//   sfx.fusion(ms)       fusión = CARGA estilo arcade, sutil (escalera de notas que sube + bip de listo)
//   sfx.coin() / coinResult(cara)   moneda de la conquista doble
//   sfx.rank()           popup de clasificación
//   sfx.final()          fin de la simulación
//   sfx.toggle()         silenciar / activar (se recuerda en localStorage: cc_snd)
//
// Todo pasa por un filtro paso-bajo (TONE_HZ) que recorta los agudos: bájalo para sonar aún más grave.
// Los navegadores solo dejan sonar tras un gesto del usuario: el contexto se activa con el primer toque.
// ============================================================

type Ctx = AudioContext;
const KEY = "cc_snd";
const TONE_HZ = 2200;     // corte de agudos del conjunto (más bajo = más grave/apagado)
const VOLUME = 0.6;       // volumen general

let ac: Ctx | null = null;
let master: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
let wetBus: GainNode | null = null;
let brightBus: GainNode | null = null;
   // salida directa (sin el paso-bajo general): chasquidos de dados y madera
let muted = false;
try { muted = localStorage.getItem(KEY) === "0"; } catch { /* sin almacenamiento */ }

/** Velocidad de la simulación (la fija main.ts). Con velocidades altas se omiten los sonidos menudos. */
let speedFn: () => number = () => 1;

function ctx(): Ctx | null {
  if (!ac) {
    const C = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!C) return null;
    ac = new C() as Ctx;
    // cadena: master → paso-bajo (recorta agudos) → compresor (evita saturar al grabar) → salida
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 6; comp.attack.value = 0.003; comp.release.value = 0.2;
    const lp = ac.createBiquadFilter();
    lp.type = "lowpass"; lp.frequency.value = TONE_HZ; lp.Q.value = 0.6;
    master = ac.createGain();
    master.gain.value = VOLUME;
    master.connect(lp); lp.connect(comp); comp.connect(ac.destination);
    brightBus = ac.createGain(); brightBus.gain.value = VOLUME; brightBus.connect(comp);
    // bus de eco: retardo corto realimentado y oscurecido → da cuerpo/espacio sin añadir agudos
    wetBus = ac.createGain();
    const dl = ac.createDelay(0.5); dl.delayTime.value = 0.11;
    const fb = ac.createGain(); fb.gain.value = 0.38;
    const wl = ac.createBiquadFilter(); wl.type = "lowpass"; wl.frequency.value = 900;
    const wo = ac.createGain(); wo.gain.value = 0.5;
    wetBus.connect(dl); dl.connect(wl); wl.connect(fb); fb.connect(dl); wl.connect(wo); wo.connect(lp);
    // 1 s de ruido blanco reutilizable
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ac.state === "suspended") ac.resume().catch(() => {});
  return ac;
}

const unlock = () => { ctx(); };
if (typeof document !== "undefined") {
  ["pointerdown", "touchstart", "keydown"].forEach(e => document.addEventListener(e, unlock, { passive: true }));
}

/** Tono con envolvente (ataque corto, caída exponencial). `to` desliza la frecuencia; `swell` = crecimiento lento (en vez de caída). */
function tone(f: number, dur: number, o: { type?: OscillatorType; vol?: number; at?: number; to?: number; a?: number; swell?: boolean; wet?: number; bright?: boolean } = {}) {
  const c = ctx(); if (!c || !master || muted) return;
  const t = c.currentTime + (o.at ?? 0), a = o.a ?? 0.008, v = o.vol ?? 0.3;
  const osc = c.createOscillator(), g = c.createGain();
  osc.type = o.type ?? "sine";
  osc.frequency.setValueAtTime(f, t);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  if (o.swell) {                       // sube hasta el final y corta (progreso)
    g.gain.exponentialRampToValueAtTime(v, t + dur * 0.92);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
  } else {
    g.gain.linearRampToValueAtTime(v, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }
  osc.connect(g); g.connect(o.bright && brightBus ? brightBus : master);
  if (o.wet && wetBus) { const w = c.createGain(); w.gain.value = o.wet; g.connect(w); w.connect(wetBus); }
  osc.start(t); osc.stop(t + dur + 0.05);
}

/** Ráfaga de ruido filtrado (traqueteo, succión). `swell` = crece hasta el final. */
function noise(dur: number, o: { vol?: number; at?: number; freq?: number; to?: number; q?: number; type?: BiquadFilterType; swell?: boolean; wet?: number; pan?: [number, number]; bright?: boolean } = {}) {
  const c = ctx(); if (!c || !master || !noiseBuf || muted) return;
  const t = c.currentTime + (o.at ?? 0), v = o.vol ?? 0.2;
  const src = c.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
  const f = c.createBiquadFilter(); f.type = o.type ?? "bandpass"; f.Q.value = o.q ?? 1.2;
  f.frequency.setValueAtTime(o.freq ?? 1200, t);
  if (o.to) f.frequency.exponentialRampToValueAtTime(Math.max(40, o.to), t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  if (o.swell) {
    g.gain.exponentialRampToValueAtTime(v, t + dur * 0.9);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
  } else {
    g.gain.linearRampToValueAtTime(v, t + Math.min(0.01, dur / 3));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }
  src.connect(f); f.connect(g);
  if (o.pan && c.createStereoPanner) {   // barrido estéreo (p. ej. de los lados al centro)
    const p = c.createStereoPanner();
    p.pan.setValueAtTime(o.pan[0], t); p.pan.linearRampToValueAtTime(o.pan[1], t + dur);
    g.connect(p); p.connect(o.bright && brightBus ? brightBus : master);
  } else g.connect(o.bright && brightBus ? brightBus : master);
  if (o.wet && wetBus) { const w = c.createGain(); w.gain.value = o.wet; g.connect(w); w.connect(wetBus); }
  src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.05);
}

/** Zumbido de «carga»: diente de sierra suavizado cuyo tono sube y cuyo trémolo se acelera (energía acumulándose). */
function charge(f0: number, f1: number, dur: number, vol: number, r0: number, r1: number) {
  const c = ctx(); if (!c || !master || muted) return;
  const t = c.currentTime;
  const osc = c.createOscillator(); osc.type = "sawtooth";
  osc.frequency.setValueAtTime(f0, t); osc.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.Q.value = 2;
  lp.frequency.setValueAtTime(260, t); lp.frequency.exponentialRampToValueAtTime(1100, t + dur);
  const trem = c.createGain(); trem.gain.value = 0.55;
  const lfo = c.createOscillator(); lfo.type = "sine";
  lfo.frequency.setValueAtTime(r0, t); lfo.frequency.exponentialRampToValueAtTime(r1, t + dur);
  const depth = c.createGain(); depth.gain.value = 0.45;
  lfo.connect(depth); depth.connect(trem.gain);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.92);
  g.gain.linearRampToValueAtTime(0.0001, t + dur);
  osc.connect(lp); lp.connect(trem); trem.connect(g); g.connect(master);
  if (wetBus) { const w = c.createGain(); w.gain.value = 0.35; g.connect(w); w.connect(wetBus); }
  osc.start(t); lfo.start(t); osc.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
}

// --- notas (Hz), una a dos octavas más graves que la v1 ---
const N = { C2: 65.41, G2: 98, C3: 130.81, E3: 164.81, G3: 196, A3: 220, C4: 261.63, D4: 293.66, E4: 329.63, G4: 392, A4: 440, C5: 523.25, E5: 659.25 };

let tickN = 0, lastTick = 0, lastDieTick = 0;
let diceBuf: AudioBuffer | null = null, diceLoading = false;
function playDiceSample() {
  if (muted || turbo()) return;
  const c = ctx();
  if (!diceBuf) {
    if (!diceLoading) {
      diceLoading = true;
      fetch("sfx/dados.mp3").then(r => r.arrayBuffer()).then(b => c ? c.decodeAudioData(b) : null)
        .then(buf => { if (buf) diceBuf = buf; }).catch(() => {});
    }
    return;
  }
  if (!c) return;
  const s = c.createBufferSource();
  s.buffer = diceBuf;
  const g = c.createGain();
  g.gain.value = 0.65;
  s.connect(g).connect(c.destination);
  s.start();
}
const fast = () => speedFn() >= 10;     // x10 o más: solo los sonidos importantes
const turbo = () => speedFn() >= 30;    // x30 / x100: casi todo en silencio

export const sfx = {
  /** main.ts fija aquí cómo leer la velocidad actual. */
  set speed(fn: () => number) { speedFn = fn; },

  muted: () => muted,
  /** Alterna silencio. Devuelve true si queda silenciado. */
  toggle(): boolean {
    muted = !muted;
    try { localStorage.setItem(KEY, muted ? "0" : "1"); } catch { /* */ }
    if (!muted) { ctx(); tone(N.C4, 0.16, { type: "triangle", vol: 0.28 }); }
    return muted;
  },

  /** Ruleta del nombre: un «tic» grave por paso; al fijarse, un golpe distinto para atacante y defensor. */
  slot(kind: "atk" | "def", last: boolean) {
    if (turbo() && !last) return;
    if (!last) {
      const now = performance.now();
      if (now - lastTick < (fast() ? 45 : 22)) return;
      lastTick = now;
      const f = 190 + Math.min(tickN++, 16) * 9 + Math.random() * 25;
      tone(f, 0.07, { type: "triangle", vol: 0.2 });
      noise(0.025, { vol: 0.06, freq: 900, type: "lowpass" });
      return;
    }
    tickN = 0;
    if (kind === "atk") {           // atacante: golpe medio + campana cálida ascendente
      tone(100, 0.22, { type: "sine", vol: 0.42, to: 55 });
      tone(N.A3, 0.3, { type: "triangle", vol: 0.28, at: 0.02 });
      tone(N.E4, 0.42, { type: "sine", vol: 0.2, at: 0.08 });
    } else {                        // defensor: golpe muy grave + campana oscura
      tone(70, 0.34, { type: "sine", vol: 0.55, to: 36 });
      tone(N.D4 / 2, 0.4, { type: "triangle", vol: 0.28, at: 0.02 });
      tone(N.A3 / 2, 0.55, { type: "sine", vol: 0.22, at: 0.08 });
    }
  },

  /**
   * Dados: un GOLPECITO seco cada vez que aparece una cara nueva mientras gira (como los «tic» de la ruleta del nombre)
   * y un sonido de FIJACIÓN cuando se queda en su valor final.
   * `n` = nº de cara dentro de la tirada (el tono sube un poco: «se va asentando»).
   */	
  dieTick(n: number) {
    if (turbo()) return;
    const now = performance.now();
    if (now - lastDieTick < 25) return;             // los dos dados giran a la vez: un solo golpecito
    lastDieTick = now;
    const f = (300 + Math.min(n, 8) * 16) * (0.95 + Math.random() * 0.1);
    tone(f, 0.05, { type: "sine", vol: 0.24, to: f * 0.7 });                              // cuerpo del golpecito
    noise(0.014, { vol: 0.11, freq: 1500 + Math.random() * 400, q: 2, bright: true });    // «tic» seco
  },
  /** Fijación del dado: golpe firme y breve «toc-clic». `atk` = dado del atacante (más agudo) o del defensor (más grave). */
  dieLock(atk: boolean) {
    if (turbo()) return;
    const p = atk ? 1 : 0.8;
    tone(210 * p, 0.13, { type: "sine", vol: 0.55, to: 150 * p, bright: true });          // toc de madera
    tone(430 * p, 0.07, { type: "sine", vol: 0.28, to: 380 * p, bright: true });
    tone(110 * p, 0.17, { type: "sine", vol: 0.5, to: 60 });                              // golpe grave
    noise(0.02, { vol: 0.22, freq: 1700 * p, q: 2.4, bright: true });                    // clic de ataque
    tone(560 * p, 0.05, { type: "triangle", vol: 0.07, at: 0.04 });                       // «clic» de confirmación
    tone(840 * p, 0.08, { type: "triangle", vol: 0.09, at: 0.08 });
  },
  /** Zoom in suave: brisa breve y sutil. */
  zoomIn() {
    if (turbo()) return;
    noise(0.16, { vol: 0.04, freq: 620, q: 1.2, bright: true });
    tone(360, 0.15, { type: "sine", vol: 0.05, to: 520 });
  },

  /** Se decide la batalla: acorde grave ascendente. */
  winner() {
    [N.C3, N.E3, N.G3, N.C4].forEach((f, i) => tone(f, 0.45, { type: "triangle", vol: 0.28, at: i * 0.08 }));
    tone(N.E4, 0.75, { type: "sine", vol: 0.2, at: 0.3 });
    tone(N.G4, 0.85, { type: "sine", vol: 0.13, at: 0.34 });
    tone(85, 0.45, { type: "sine", vol: 0.5, to: 45 });
  },

  /**
   * Fusión = CARGA estilo ARCADE (power-up), SUTIL. `ms` = duración de la animación.
   *  · escalera de notas cuadradas muy bajitas que SUBEN por una escala pentatónica y se aceleran (barra de carga llenándose)
   *  · un barrido suave de fondo que sube de tono
   *  · al completar: «bip-bip» de listo (quinta ascendente) y un golpecito grave
   */
  fusion(ms: number) {
    const d = Math.max(0.3, Math.min(3, ms / 1000));
    const end = d * 0.88;
    const scale = [N.C4, N.D4, N.E4, N.G4, N.A4, N.C5, 587.33, N.E5, 784, 880];   // pentatónica de Do, 2 octavas aprox.
    // barrido de fondo (casi inaudible, da continuidad)
    tone(150, end, { type: "sine", vol: 0.07, to: 620, swell: true });
    // escalera de carga: pasos que se aceleran
    const steps = Math.max(6, Math.min(18, Math.round(d * (fast() ? 6 : 9))));
    let at = 0, gap = end / steps * 1.55;
    for (let i = 0; i < steps && at < end - 0.04; i++) {
      const p = i / (steps - 1);
      const f = scale[Math.min(scale.length - 1, Math.floor(p * (scale.length - 1) + 0.0001))];
      tone(f, 0.075, { type: "square", vol: 0.035 + p * 0.03, at });
      tone(f * 2, 0.04, { type: "square", vol: 0.012, at });                     // brillo 8 bits muy leve
      at += gap; gap = Math.max(end / steps * 0.45, gap * 0.9);
    }
    // completado: bip-bip + golpecito grave
    tone(N.C5, 0.09, { type: "square", vol: 0.07, at: end });
    tone(N.G4 * 2, 0.16, { type: "square", vol: 0.07, at: end + 0.09 });
    tone(N.C5 * 2, 0.22, { type: "triangle", vol: 0.06, at: end + 0.09, wet: 0.3 });
    tone(120, 0.18, { type: "sine", vol: 0.22, at: end, to: 60 });
  },

  /** Moneda de la conquista doble: giro sincronizado (~1,1 s). */
  coin() {
    let t = 0, gap = 0.048, i = 0;
    while (t < 1.08) {
      const f = 1120 + (i % 2 ? 180 : 0) + Math.random() * 60;
      tone(f, 0.085, { type: "sine", vol: 0.13, at: t });
      tone(f * 1.5, 0.055, { type: "sine", vol: 0.045, at: t + 0.01 });
      t += gap; gap *= 1.11; i++;
    }
  },
  coinResult(heads: boolean) {
    if (heads) {   // ¡cara! acorde brillante ascendente
      tone(N.C4, 0.24, { type: "triangle", vol: 0.28 });
      tone(N.E4, 0.45, { type: "triangle", vol: 0.26, at: 0.09 });
      tone(N.G4, 0.6, { type: "sine", vol: 0.2, at: 0.17 });
    } else {       // cruz: descenso suave
      tone(N.A3, 0.22, { type: "triangle", vol: 0.25 });
      tone(N.E3, 0.5, { type: "triangle", vol: 0.24, at: 0.12 });
      tone(70, 0.38, { type: "sine", vol: 0.32, at: 0.12, to: 46 });
    }
  },

  /** Aparece la clasificación. */
  rank() {
    noise(0.35, { vol: 0.12, freq: 250, to: 1500, q: 0.8, type: "bandpass" });
    [N.G3, N.C4, N.E4, N.G4].forEach((f, i) => tone(f, 0.26, { type: "triangle", vol: 0.2, at: 0.18 + i * 0.09 }));
    tone(N.C5, 0.55, { type: "sine", vol: 0.12, at: 0.55 });
  },

  /** Fin de la simulación: fanfarria grave. */
  final() {
    const seq: [number, number][] = [[N.C3, 0], [N.E3, 0.12], [N.G3, 0.24], [N.C4, 0.38], [N.G3, 0.6], [N.C4, 0.72], [N.E4, 0.86]];
    seq.forEach(([f, at]) => tone(f, 0.45, { type: "triangle", vol: 0.3, at }));
    [N.C3, N.E3, N.G3, N.C4].forEach(f => tone(f, 1.5, { type: "sine", vol: 0.16, at: 1.05 }));
    tone(N.C2, 1.3, { type: "sine", vol: 0.5, at: 1.05, to: 52 });
  },
};