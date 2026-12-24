export type BattleSide = "atk" | "def";

export interface RerollResult {
  minIdx: number;
  newValue: number;
  improved: boolean;
}

export interface DieBounce {
  /** Tiempo de inicio del rebote en ms desde t = 0. */
  at: number;
  /** Duración del segmento de rebote en ms. */
  dur: number;
  /** Energía normalizada del impacto (1 → ~0.22). */
  amp: number;
  /** Eje predominante del giro 2.5D en este segmento. */
  axis: "x" | "y";
}

/**
 * Genera una secuencia orgánica de rebotes para una tirada de dado:
 * arranca rápida y se desacelera progresivamente con ligera variación aleatoria,
 * cubriendo exactamente [0, durationMs].
 */
export function buildBounceSchedule(
  durationMs: number,
  rng: () => number = Math.random,
  suspense = false,
): DieBounce[] {
  const total = Math.max(60, durationMs);
  const raw: number[] = [];
  let gap = suspense ? 52 : 56;
  let acc = 0;
  const growth = suspense ? 1.24 : 1.18;

  while (acc < total) {
    const jitter = 0.86 + rng() * 0.28;
    const step = Math.max(44, gap * jitter);
    raw.push(step);
    acc += step;
    gap *= growth;
    if (raw.length >= 24) break;
  }

  const scale = total / (acc || 1);
  const bounces: DieBounce[] = [];
  let t = 0;
  const n = raw.length;
  for (let i = 0; i < n; i++) {
    const dur = raw[i] * scale;
    const p = n > 1 ? i / (n - 1) : 1;
    // Curva de energía decreciente suave con ligera irregularidad.
    const amp = Math.max(0.2, 1 - 0.78 * Math.pow(p, 0.85));
    bounces.push({
      at: t,
      dur,
      amp,
      axis: i % 2 === 0 ? "x" : "y",
    });
    t += dur;
  }
  return bounces;
}

/** Genera un valor de dado entre 1 y 6 usando el RNG proporcionado. */
export function rollDie(rng: () => number): number {
  return 1 + Math.floor(rng() * 6);
}

/** Genera las 3 tiradas iniciales de atacante y defensor evitando empates ponderados. */
export function rollBattleDice(am: number, dm: number, rng: () => number): { ra: number[]; rb: number[] } {
  const roll3 = () => [rollDie(rng), rollDie(rng), rollDie(rng)];
  let ra: number[];
  let rb: number[];
  let sa0: number;
  let sb0: number;
  do {
    ra = roll3();
    rb = roll3();
    sa0 = ra.reduce((u, v) => u + v, 0) * am;
    sb0 = rb.reduce((u, v) => u + v, 0) * dm;
  } while (Math.round(sa0 * 10) === Math.round(sb0 * 10));
  return { ra, rb };
}

/** Determina si algún bando débil (<= 1/30 de población) va perdiendo y merece reroll. */
export function shouldReroll(
  atkPop: number,
  defPop: number,
  ta: number,
  tb: number,
  am: number,
  dm: number,
): BattleSide | null {
  const atkWeak = atkPop * 30 <= defPop;
  const defWeak = defPop * 30 <= atkPop;
  const atkLosing = ta * am < tb * dm;
  const defLosing = tb * dm < ta * am;
  if (atkWeak && atkLosing) return "atk";
  if (defWeak && defLosing) return "def";
  return null;
}

/** Relanza el dado más bajo del array; solo sustituye si el nuevo valor es estrictamente mayor. */
export function applyReroll(rolls: number[], rng: () => number): RerollResult {
  const minIdx = rolls.indexOf(Math.min(...rolls));
  const rr = rollDie(rng);
  const improved = rr > rolls[minIdx];
  if (improved) {
    rolls[minIdx] = rr;
  }
  return { minIdx, newValue: rolls[minIdx], improved };
}