import { sfx } from "./sound";
import { delayMs, pause } from "./timing";
import { buildBounceSchedule, type BattleSide } from "./dice-logic";

export { applyReroll, buildBounceSchedule, rollBattleDice, rollDie, shouldReroll, type BattleSide, type DieBounce, type RerollResult } from "./dice-logic";

/** Cara de dado: imagen (dados/1.png … 6.png). */
export const dieFace = (v: number): string =>
  `<img src="dados/${v}.png" alt="${v}" draggable="false" decoding="sync">`;

/** Devuelve una cara inicial distinta del valor final para no revelarlo antes de rodar. */
export const nonFinalDieFace = (finalValue: number): number =>
  ((Math.max(1, Math.min(6, finalValue)) + 1) % 6) + 1;

/** Precarga las 6 caras del dado para evitar parpadeos al girar. */
export function preloadDieFaces(): HTMLImageElement[] {
  return [1, 2, 3, 4, 5, 6].map((n) => {
    const im = new Image();
    im.src = `dados/${n}.png`;
    im.decode?.().catch(() => {});
    return im;
  });
}

export function applyDieFace(el: HTMLElement, f: number): void {
  const imgs = el.querySelectorAll("img");
  if (imgs.length) imgs.forEach((im) => (im.src = `dados/${f}.png`));
  else el.innerHTML = dieFace(f);
}

export interface AnimateDiceOpts {
  targetDie?: HTMLElement;
  getTok: () => number;
  tok: number;
  speed: number;
  reducedMotion: boolean;
  durations?: number[];
  /** Extiende ligeramente la desaceleración final cuando la batalla va muy igualada. */
  suspense?: boolean;
}

/** Pequeño asentamiento amortiguado al aterrizar en la cara final. */
function settleDie(el: HTMLElement, fromRot: number, getTok: () => number, tok: number): void {
  const settleMs = 120;
  const start = performance.now();

  const clear = () => {
    el.style.transform = "";
    el.style.filter = "";
  };

  const step = (ts: number) => {
    if (tok !== getTok() || !el.isConnected) {
      clear();
      return;
    }
    const u = Math.min(1, (ts - start) / settleMs);
    if (u >= 1) {
      clear();
      return;
    }
    const decay = Math.exp(-5.8 * u);
    const bounce = Math.sin(u * Math.PI * 2.1) * decay;
    const squash = Math.sin(u * Math.PI) * (1 - u) * 0.045;
    const sx = 1 + squash;
    const sy = 1 - squash;
    const rot = fromRot * (1 - u) * (1 - u);
    const y = -Math.max(0, bounce) * 2.2;
    const shY = 2.0 + Math.max(0, bounce) * 2.0;
    const shBlur = 2.2 + Math.max(0, bounce) * 1.8;
    const shAlpha = 0.56 - Math.max(0, bounce) * 0.1;

    el.style.transform = `translate3d(0,${y.toFixed(1)}px,0) rotate(${rot.toFixed(1)}deg) scale(${sx.toFixed(3)},${sy.toFixed(3)})`;
    el.style.filter = `drop-shadow(0 ${shY.toFixed(1)}px ${shBlur.toFixed(1)}px rgba(0,0,0,${shAlpha.toFixed(2)}))`;
    requestAnimationFrame(step);
  };

  requestAnimationFrame(step);
}

/**
 * Animación de dado sólido con rebote discreto y rápido (sin flip plano tipo folio):
 * - En cada impacto cambia la cara y dispara `sfx.dieTick` en el mismo frame → sincronía exacta.
 * - Salto vertical compacto, leve squash/stretch rígido, giro sutil y sombra dinámica.
 */
function shakeDie(
  el: HTMLElement,
  finalValue: number,
  ms: number,
  atk: boolean,
  getTok: () => number,
  tok: number,
  delay = 0,
  suspense = false,
  isLast = true,
): Promise<void> {
  return new Promise<void>((resolve) => {
    const h = el.offsetHeight || 36;
    const bounces = buildBounceSchedule(ms, Math.random, suspense);
    const start = performance.now() + delay;

    let lastFace = nonFinalDieFace(finalValue);
    applyDieFace(el, lastFace);

    let activeIdx = -1;
    let prevX = 0;
    let prevRot = 0;
    let targetX = 0;
    let targetRot = 0;
    let curRot = 0;

    const rest = () => {
      el.style.transform = "";
      el.style.filter = "";
    };

    const pickFace = (isLast: boolean) => {
      let f: number;
      do {
        f = 1 + Math.floor(Math.random() * 6);
      } while (f === lastFace || (isLast && f === finalValue));
      lastFace = f;
      applyDieFace(el, f);
    };

    const frame = (ts: number) => {
      if (tok !== getTok() || !el.isConnected) {
        rest();
        resolve();
        return;
      }
      if (ts < start) {
        requestAnimationFrame(frame);
        return;
      }

      const elapsed = ts - start;
      if (elapsed >= ms) {
        el.classList.remove("roll");
        applyDieFace(el, finalValue);
        sfx.dieLock(atk, isLast);
        settleDie(el, curRot * 0.45, getTok, tok);
        resolve();
        return;
      }

      let idx = bounces.length - 1;
      for (let i = 0; i < bounces.length; i++) {
        if (elapsed < bounces[i].at + bounces[i].dur) {
          idx = i;
          break;
        }
      }
      const b = bounces[idx];
      const u = Math.max(0, Math.min(1, (elapsed - b.at) / Math.max(1, b.dur)));

      if (idx !== activeIdx) {
        activeIdx = idx;
        prevX = targetX;
        prevRot = targetRot;
        const spread = h * 0.055 * b.amp;
        targetX = (Math.random() * 2 - 1) * spread;
        // Giro sutil (máximo ±8.5°) que se apaga al perder energía.
        targetRot = (Math.random() * 2 - 1) * 8.5 * b.amp;
        // Cambio de cara e impacto sonoro en el mismo frame exacto.
        pickFace(idx >= bounces.length - 1);
        sfx.dieTick(idx, atk, b.amp);
      }

      // Rebote discreto y rápido: salto compacto, mínimo squash rígido y sombra reactiva.
      const lift = Math.sin(u * Math.PI) * b.amp;
      const squash = u < 0.2 ? Math.sin((u / 0.2) * Math.PI) * 0.045 * b.amp : 0;

      const ease = u * u * (3 - 2 * u);
      const dx = prevX + (targetX - prevX) * ease;
      const dy = -lift * h * 0.13 + squash * h * 0.035;
      curRot = prevRot + (targetRot - prevRot) * ease;

      const liftScale = 1 + 0.04 * lift;
      const sx = (1 + squash) * liftScale;
      const sy = (1 - squash) * liftScale;

      const shY = 1.8 + lift * 4.5;
      const shBlur = 2.0 + lift * 4.0;
      const shAlpha = 0.56 - lift * 0.16;

      el.style.transform = `translate3d(${dx.toFixed(1)}px,${dy.toFixed(1)}px,0) rotate(${curRot.toFixed(1)}deg) scale(${sx.toFixed(3)},${sy.toFixed(3)})`;
      el.style.filter = `drop-shadow(0 ${shY.toFixed(1)}px ${shBlur.toFixed(1)}px rgba(0,0,0,${shAlpha.toFixed(2)}))`;

      requestAnimationFrame(frame);
    };

    requestAnimationFrame(frame);
  });
}

/** Anima los dados con `.roll`. Cada uno termina un poco después del anterior. */
export function animateDice(opts: AnimateDiceOpts): Promise<void> {
  const { targetDie, getTok, tok, speed, reducedMotion, durations, suspense = false } = opts;
  if (tok !== getTok()) return Promise.resolve();
  const diceEls = targetDie
    ? [targetDie]
    : Array.from(document.querySelectorAll<HTMLElement>("#pn .die.roll"));
  if (!diceEls.length) return Promise.resolve();

  if (reducedMotion) {
    diceEls.forEach((el, i) => {
      el.classList.remove("roll");
      applyDieFace(el, +(el.dataset.v || 1));
      sfx.dieLock(!!el.closest(".vs-card.atk"), i === diceEls.length - 1);
    });
    return Promise.resolve();
  }

  const base =
    durations ??
    diceEls.map((_, i) => {
      if (suspense) return 1550 + i * 420;
      return 1400 + i * 250;
    });
  const msList = diceEls.map((_, i) => delayMs(base[i] ?? 1400, speed));
  const lastIdx = msList.reduce((best, m, i) => (m >= msList[best] ? i : best), 0);

  return Promise.all(
    diceEls.map((el, i) => {
      const v = +(el.dataset.v || 1);
      const atk = !!el.closest(".vs-card.atk");
      const ms = msList[i];
      const isLast = i === lastIdx;
      if (ms < 60) {
        el.classList.remove("roll");
        applyDieFace(el, v);
        sfx.dieLock(atk, isLast);
        return Promise.resolve();
      }
      return shakeDie(el, v, ms, atk, getTok, tok, 0, suspense, isLast);
    }),
  ).then(() => undefined);
}

export interface AnimateRerollOpts {
  side: BattleSide;
  newValue: number;
  dieIndex: number;
  getTok: () => number;
  tok: number;
  speed: number;
  reducedMotion: boolean;
}

/** Anima el aviso y relanzamiento de un dado específico tras el reroll. */
export async function animateReroll(opts: AnimateRerollOpts): Promise<void> {
  const { side, newValue, dieIndex, getTok, tok, speed, reducedMotion } = opts;
  if (tok !== getTok()) return;
  const ms = delayMs(420, speed);
  const d = document.querySelector<HTMLElement>(`#pn #vs-${side} .die[data-i="${dieIndex}"]`);
  if (!d) return;
  d.dataset.v = String(newValue);
  d.classList.remove("roll");
  if (reducedMotion || ms < 60) {
    d.classList.remove("reroll-pending");
    applyDieFace(d, newValue);
    sfx.dieLock(!!d.closest(".vs-card.atk"));
    return;
  }
  d.classList.add("reroll-pending");
  sfx.dieRerollCue();
  await pause(900, speed, false, 0); // tensión antes de relanzar
  if (tok !== getTok()) return;
  d.classList.remove("reroll-pending");
  d.classList.add("roll");
  await animateDice({ targetDie: d, getTok, tok, speed, reducedMotion, durations: [1550], suspense: true });
}