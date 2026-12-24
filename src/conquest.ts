/* Conquestes: absorció, animació de fusió i Massacre. */
import { G, SIM } from "./store";
import { escH, reducedMotion } from "./dom";
import { transfer } from "./rules";
import { delayMs, pause } from "./timing";
import { flashLine, shake } from "./effects";
import { setBattleFocus, clearBattleFocus } from "./highlights";
import { frame } from "./camera";
import { sfx } from "./sound";
import { sfxX } from "./sound-extra";
import { playFusion, borderOrigin, type FusionCtx, type FusionJob } from "../fusion";
import { fin } from "./game-end";
import { holdFlags, releaseFlags, revealFlag } from "./flags";
import type { Arc } from "./geo";
import type { Muni } from "./types";

export interface ConquestDeps {
  M: () => Muni[];
  arcs: () => Arc[];
  ctx: () => FusionCtx;
  owner: (i: number) => number | null;
  lab: (id: number) => string;
  col: (id: number) => string;
  paint: (i: number) => void;
  refreshBorders: () => void;
  refreshFront: () => void;
  scheduleSync: () => void;
  saveSimState: () => void;
}
let d: ConquestDeps;
export const initConquest = (deps: ConquestDeps) => { d = deps; };

let fusion: ReturnType<typeof playFusion> | null = null;
export const cancelFusion = () => { fusion?.cancel(); };

function absorb(w: number, lo: number): FusionJob {
  const M = d.M(), arcs = d.arcs(), { owner } = d;
  const Lo = G.E.get(lo)!;
  let contact = -1, loserMuni = -1;
  outer: for (const i of Lo.m) { for (const n of M[i][6]) { if (G.ow[n] === w) { contact = n; loserMuni = i; break outer; } } }
  const origin: [number, number] = contact < 0 ? [M[lo][4], M[lo][5]] : borderOrigin(M, loserMuni, contact);
  let border = '';
  for (const arc of arcs) { const oa = owner(arc.a), ob = arc.b === null ? null : owner(arc.b); if ((oa === w && ob === lo) || (oa === lo && ob === w)) border += arc.d; }
  const { gained: mv, kept: old } = transfer(G.E, G.ow, w, lo);
  let contour = '';
  for (const arc of arcs) { const oa = owner(arc.a), ob = arc.b === null ? null : owner(arc.b); if ((oa === w && (ob === null || ob !== w)) || (ob === w && (oa === null || oa !== w))) contour += arc.d; }
  return { winner: w, loser: lo, kept: old, gained: mv, origin, border, contour };
}
/** absorb + repintado + animación de fusión. Devuelve la animación (usa `.done`). */
export function runFusion(w: number, lo: number) {
  const job = absorb(w, lo);
  holdFlags();   // las banderas viejas siguen puestas hasta que llegue la nueva
  job.kept.forEach(d.paint); d.refreshBorders(); setBattleFocus({ atk: w, def: lo, outline: false });
  sfx.fusion(1900 / SIM.speed);
  const flag = revealFlag(job, reducedMotion() ? 0 : 1900 / SIM.speed);   // España: se expande la bandera
  if (flag) { fusion = flag; clearBattleFocus(); }   // sin contornos del combate sobre la onda
  else { fusion = playFusion(d.ctx(), job); releaseFlags(fusion.done); }
  // última fusión: la celebración entra en cuanto termina, sin esperar al resto del turno
  const tok = SIM.tok;
  if (G.mode !== "l" && G.E.size <= 1) fusion.done.then(() => { if (tok === SIM.tok) fin(); });
  return fusion;
}

/* ---------- Massacre: victoria por más del doble → el ganador absorbe también a su vecino más débil ---------- */
let massT=0;
export function hideMassacre(now = false){clearTimeout(massT);const leave=reducedMotion()?0:delayMs(300,SIM.speed);document.querySelectorAll('#massacre:not(.leaving)').forEach(e=>{if(now||leave<=0){e.remove();return}e.classList.add('leaving');setTimeout(()=>e.remove(),leave)})}
/** Alerta de massacre FLOTANTE sobre la barra del HUD (no dentro del panel). ms = autocierre (0 = hasta hideMassacre). */
function showMassacre(w: number, t: number, ms = 0) {
  hideMassacre(true);
  sfxX.massacre();
  const e = document.createElement('div'); e.id = 'massacre'; e.className = 'vs-massacre';
  e.innerHTML = `💥 <b>Massacre!</b> ${escH(d.lab(w))} absorbeix també ${escH(d.lab(t))}`;
  document.getElementById('frame')!.appendChild(e);
  if (ms > 0) massT = window.setTimeout(hideMassacre, ms / SIM.speed);
}
export function pulseBorder(w: number) {
  const arcs = d.arcs(), { owner } = d;
  const path = arcs.filter(a => a.b === null ? owner(a.a) === w : (owner(a.a) === w && owner(a.b) !== w) || (owner(a.b) === w && owner(a.a) !== w)).map(a => a.d).join("");
  if (path) flashLine(path, d.col(w), true);
}
function smartFrameAfter(w: number) {
  const emp = G.E.get(w);
  if (emp && G.S.size > 0 && emp.m.size / G.S.size >= 0.45) return;
  frame([...G.S]);
}
export async function massacreFusion(w: number, t: number, tok: number) {
  showMassacre(w, t);
  setBattleFocus({ atk: w, def: t });
  await frame([...G.E.get(w)!.m, ...G.E.get(t)!.m], 750);
  if (tok !== SIM.tok) { hideMassacre(); return; }
  flashLine(contactD(w, t), '#da121a', true); shake();
  await runFusion(w, t).done;
  if (tok !== SIM.tok) { hideMassacre(); return; }
  if (reducedMotion()) await pause(1200,SIM.speed,true,1200);
  if (tok !== SIM.tok) { hideMassacre(); return; }
  pulseBorder(w);
  hideMassacre();
  clearBattleFocus(); smartFrameAfter(w); d.scheduleSync(); d.refreshFront(); d.saveSimState();
}

export function contactD(a:number,b:number){const{owner}=d;return d.arcs().filter(x=>x.b!==null&&((owner(x.a)===a&&owner(x.b)===b)||(owner(x.a)===b&&owner(x.b)===a))).map(x=>x.d).join("")}