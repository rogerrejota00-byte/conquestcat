// Conquista doble: moneda, sorteo del imperio vecino y fusión.
import { $, escH, reducedMotion } from "./dom";
import { G, SIM } from "./store";
import { frame } from "./camera";
import { planDouble } from "./rules";
import { DEV_TOOLS } from "./tiktok";
import { sfx } from "./sound";
import { sfxX } from "./sound-extra";
import { delayMs, pause } from "./timing";
import type { Muni } from "./types";

type Ids=Iterable<number>;
export interface DobleDeps{M:()=>Muni[];rng:()=>number;stopPanelTimer:()=>void;markDouble:()=>void;
 msg:(h:string,noAnim?:boolean)=>void;lab:(id:number)=>string;embUrl:(id:number)=>string;loadEmb:(id:number)=>Promise<string>;
 setBattleFocus:(f:{atk?:number;def?:number;cands?:Ids;munis?:Ids;spinMuni?:number;outline?:boolean}|null)=>void;clearBattleFocus:()=>void;
 spinFocus:(kind:"atk"|"def",id:number)=>void;spinMuniFocus:(id:number)=>void;
 neighEmpires:(id:number)=>Set<number>;neighborMunis:(id:number)=>number[];
 runFusion:(w:number,lo:number)=>{done:Promise<unknown>};pulseBorder:(w:number)=>void;
 scheduleSync:()=>void;refreshFront:()=>void;saveSimState:()=>void}
let d:DobleDeps;
export const initDoble=(deps:DobleDeps)=>{d=deps};

/** Crea (una vez) la conquista doble DENTRO de #pn, para que fluya como contenido del panel, no como overlay. */
function ensureDoblePopup(): HTMLElement {
  let p = document.getElementById('doble-popup');
  if (p && p.dataset.v === '9' && p.parentElement?.id === 'pn') return p;
  p?.remove();
  p = document.createElement('div');
  p.id = 'doble-popup'; p.className = 'dc-pn hidden'; p.dataset.v = '9';
  p.innerHTML = `<div class="popup-card">
    <div class="dc-badge">🪙 CONQUESTA DOBLE</div>
    <div class="dc-coin"><div class="coin-wrapper"><div class="coin-toss"><div class="coin" id="doble-coin">
      <div class="coin-face coin-front"><img id="doble-face" alt="" width="52" height="52" onerror="window.__embFb(this)"><span>CARA</span></div>
      <div class="coin-face coin-back"><i>✖</i><span>CREU</span></div></div></div></div></div>
    <div class="dc-target" id="doble-target"></div></div>`;
  document.getElementById('pn')!.appendChild(p);
  return p;
}

/**
 * Moneda + sorteo del imperio vecino. NO hace la conquista ni cierra el popup si salió cara:
 * el popup se mantiene hasta que acaba la fusión (lo cierra runDoble). Devuelve el imperio elegido o null.
 * Orden del RNG: moneda → objetivo.
 */
async function showDoblePopup(winner: number, pack = false): Promise<number | "cruz" | null> {
  const tok = SIM.tok;
const cands = [...d.neighEmpires(winner)];
  if (cands.length === 0) return null;
const mine = [...G.E.get(winner)!.m];
  const candMunis = cands.flatMap(c => [...G.E.get(c)!.m]);
  const border = candMunis.filter(i => d.M()[i][6].some(j => G.ow[j] === winner));
  const defMunis = [...new Set(d.neighborMunis(winner))];

const reduced = reducedMotion();
d.msg('');
d.stopPanelTimer();
d.setBattleFocus(pack ? { atk: winner, munis: defMunis, outline: true } : { atk: winner, cands, outline: true });
const winnerEmbReady = reduced ? Promise.resolve(d.embUrl(winner)) : d.loadEmb(winner);
if (!pack && !reduced) await new Promise(res => setTimeout(res, 280));
if (tok !== SIM.tok) { return null; }
const pn = $("#pn");
pn.classList.remove("leave", "enter");
pn.innerHTML = "";
const popup = ensureDoblePopup();
const coin = document.getElementById('doble-coin')!;
const tgt = document.getElementById('doble-target')!;
const im = document.getElementById('doble-face') as HTMLImageElement;
const src = await winnerEmbReady;
if (tok !== SIM.tok) { hideDoblePopup(); return null; }
im.decoding = 'async';
im.style.visibility = ''; im.dataset.n = d.lab(winner);
if (im.getAttribute('src') !== src) im.src = src;
tgt.textContent = '';
popup.classList.remove('tossing', 'res-cara', 'res-cruz', 'dc-enter');
coin.style.transition = 'none';
coin.className = 'coin';
popup.classList.remove('hidden');
if (!pack) {
  await frame([...mine, ...border], 650);
  if (tok !== SIM.tok) { hideDoblePopup(); return null; }
}
const { heads: esCara, target: planned } = planDouble(cands, d.rng, DEV_TOOLS ? 0.65 : 0.5);   // resultado primero, animación después
if (reduced) {
  coin.style.transition = 'none';
  coin.className = 'coin ' + (esCara ? 'coin-flip-cara' : 'coin-flip-cruz');
} else {
  popup.classList.add('dc-enter');
  // Espera al siguiente frame para confirmar el estado inicial sin reflujo forzado (offsetWidth).
  await new Promise<void>(r => requestAnimationFrame(() => requestAnimationFrame(() => r())));
  if (tok !== SIM.tok) { hideDoblePopup(); return null; }
  coin.style.transition = '';
  sfx.coin();
  popup.classList.add('tossing');
  coin.classList.add(esCara ? 'coin-flip-cara' : 'coin-flip-cruz');
}
// Sincronizado con la duración real de la moneda (1,4 s en public-ui.css).
await pause(1400, SIM.speed, reduced, 250);
if (tok !== SIM.tok) { hideDoblePopup(); return null; }
popup.classList.add(esCara ? 'res-cara' : 'res-cruz');
sfx.coinResult(esCara);
if (!esCara) {
  d.setBattleFocus(null);
  await pause(1350, SIM.speed, reduced, 600);
  if (tok !== SIM.tok) { hideDoblePopup(); return null; }
  hideDoblePopup();
  return "cruz";
}
await pause(300, SIM.speed, reduced, 0);
if (tok !== SIM.tok) { hideDoblePopup(); return null; }

// cara: mismo sorteo fluido que el inicial (requestAnimationFrame, desaceleración monotónica y sin reflujo)
const target = planned!;
let pool: number[];
let finalMuni: number | null = null;
if (pack) {
  const targetMunis = defMunis.filter(i => G.ow[i] === target);
  const poolMunis = targetMunis.length ? targetMunis : defMunis;
  finalMuni = poolMunis[Math.floor(Math.random() * poolMunis.length)];
  pool = defMunis;
} else {
  pool = [...new Set([...cands, target])];
}
const nSpin = pool.length > 1 ? 10 : 1;
const seq: number[] = new Array(nSpin);
seq[nSpin - 1] = pack ? finalMuni! : target;
for (let k = nSpin - 2; k >= 0; k--) {
  const o = pool.filter(x => x !== seq[k + 1]);
  seq[k] = o[Math.floor(Math.random() * o.length)];
}
tgt.innerHTML = `<div class="dc-fixed"><img class="dc-emb" src="${src}" alt="" width="28" height="28"><span class="dc-who-n">${escH(d.lab(winner))}</span><span class="dc-verb">conquereix també</span></div><div class="dc-slot" id="doble-slot"><b id="doble-slot-b"></b></div>`;
const slotEl = document.getElementById('doble-slot')!;
const slotB = document.getElementById('doble-slot-b')!;
let slotAnim: Animation | null = null;
const stepDelay = (step: number) => {
  const span = Math.max(1, nSpin - 2), t = Math.min(1, step / span);
  const eased = t * t * (0.55 + 0.45 * t);
  return 36 + eased * 240;
};
sfx.slotReset();
if (reduced || nSpin === 1) {
  if (pack) d.setBattleFocus({ atk: winner, munis: defMunis, spinMuni: finalMuni!, outline: true });
  else d.setBattleFocus({ atk: winner, def: target });
  sfx.slot('def', true, 1);
  slotB.textContent = d.lab(target);
  slotEl.classList.add('dc-slot-lock');
} else {
  await new Promise<void>(resolve => {
    let k = 0, nextAt = performance.now();
    const tick = (now: number) => {
      if (tok !== SIM.tok) { slotAnim?.cancel(); resolve(); return; }
      if (now >= nextAt) {
        const e = seq[k], last = k === nSpin - 1, progress = nSpin > 1 ? k / (nSpin - 1) : 1;
        const nextMs = last ? 0 : stepDelay(k);
        if (last) {
          if (pack) d.setBattleFocus({ atk: winner, munis: defMunis, spinMuni: finalMuni!, outline: true });
          else d.setBattleFocus({ atk: winner, def: target });
        } else if (pack) {
          d.spinMuniFocus(e);
        } else {
          d.spinFocus('def', e);
        }
        sfx.slot('def', last, progress);
        slotAnim?.cancel();
        slotAnim = null;
        slotB.textContent = d.lab(last ? target : e);
        if (last) {
          slotEl.classList.add('dc-slot-lock');
          resolve();
          return;
        }
        if (typeof slotB.animate === 'function') {
          const dur = Math.max(45, Math.min(180, Math.round(nextMs * 0.9)));
          slotAnim = slotB.animate(
            [{ transform: 'translateY(38%)', opacity: 0.15 }, { transform: 'translateY(0)', opacity: 1 }],
            { duration: dur, easing: 'cubic-bezier(.22,.9,.32,1)' }
          );
        }
        k++;
        nextAt = Math.max(now + 16, nextAt + delayMs(nextMs, SIM.speed));
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}
if (tok !== SIM.tok) { hideDoblePopup(); return null; }
await pause(650, SIM.speed, reduced, 0);

if (tok !== SIM.tok) { hideDoblePopup(); return null; }
return target;   // el popup SIGUE visible
}

/** Oculta el popup de conquista doble. */
export function hideDoblePopup() {
  document.getElementById('doble-popup')?.classList.add('hidden');
  document.body.classList.remove('doble-on');
}

/** Conquesta doble completa: moneda → imperio → fusión del imperio entero. El popup se mantiene hasta acabar la fusión. */
export async function runDoble(w: number, tok: number, pack = false): Promise<void> {
  const result = await showDoblePopup(w, pack);
  if (tok !== SIM.tok) { hideDoblePopup(); return; }
  if (result === "cruz") {
    d.msg(G.last, true);
    d.markDouble();
    d.clearBattleFocus();
    frame([...G.S]);
    return;
  }
  if (result === null) return;
  const target = result;
  const Tg = G.E.get(target);
  if (!Tg) { hideDoblePopup(); return; }
  if (!pack) await frame([...G.E.get(w)!.m, ...Tg.m], 650);
  if (tok !== SIM.tok) { hideDoblePopup(); return; }
  sfxX.doble();
  await d.runFusion(w, target).done;
  if (tok !== SIM.tok) { hideDoblePopup(); return; }
  d.pulseBorder(w);
  hideDoblePopup();
  d.msg(G.last,true);
  d.markDouble();
  d.clearBattleFocus();
  if (G.E.size > 1) frame([...G.S]);
  d.scheduleSync(); d.refreshFront(); d.saveSimState();
}

