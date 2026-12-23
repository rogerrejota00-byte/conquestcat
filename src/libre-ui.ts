import { G } from "./store";
import { getAttackableNeighbors, libreFollowIds } from "./libre";
import { frame, setLastIds } from "./camera";
import { setBattleFocus } from "./highlights";
import { confetti } from "./confetti";
import { sfx } from "./sound";
import type { Muni } from "./types";

export interface LibreUIDeps {
  M: () => Muni[];
  highlightGroup: SVGGElement;
  getLibreDef: () => number | null;
  msg: (h: string, noAnim?: boolean) => void;
  vsCards: (
    a: number | null,
    d: number | null,
    ra: number[],
    rb: number[],
    win?: "a" | "d",
    intro?: boolean,
    isDouble?: boolean,
    rollingIdx?: number,
  ) => string;
  lab: (id: number) => string;
  setNext: (on: boolean) => void;
  closeAll: () => void;
  hideSimNav: () => void;
}

let d: LibreUIDeps;
export const initLibreUI = (deps: LibreUIDeps) => { d = deps; };

export function updateDefSel() {
  d.highlightGroup.querySelectorAll('[data-def-sel="1"]').forEach(el => el.remove());
  const libreDef = d.getLibreDef();
  if (G.mode !== "l" || libreDef === null) return;
  const emp = G.E.get(libreDef);
  if (!emp) return;
  const NS_ = "http://www.w3.org/2000/svg";
  const M = d.M();
  emp.m.forEach(i => {
    const p = document.createElementNS(NS_, "path");
    p.setAttribute("d", M[i][3]);
    p.setAttribute("data-def-sel", "1");
    p.style.fill = "none";
    p.style.stroke = "#f59e0b";
    p.style.strokeWidth = "3.5px";
    p.style.filter = "drop-shadow(0 0 6px #f59e0b)";
    p.style.transition = "none";
    p.setAttribute("vector-effect", "non-scaling-stroke");
    p.setAttribute("stroke-linecap", "round");
    p.setAttribute("stroke-linejoin", "round");
    d.highlightGroup.appendChild(p);
  });
}

export function renderLibreTargets() {
  const libreDef = d.getLibreDef();
  const confirmHtml = libreDef !== null
    ? `<button class="g libre-confirm-btn" id="libre-confirm">Confirmar atac</button>`
    : "";
  d.msg(d.vsCards(G.playerId ?? -1, libreDef ?? null, [], [], undefined, true, libreDef !== null) + confirmHtml);
  const M = d.M();
  if (G.mode === "l" && G.playerId != null) {
    setBattleFocus({
      atk: G.playerId,
      def: null,
      cands: new Set(getAttackableNeighbors(G, i => M[i][6], G.playerId)),
      outline: true,
    });
  }
  updateDefSel();
}

export function reframeLibre(ms = 500) {
  const M = d.M();
  const ids = libreFollowIds(G, i => M[i][6]);
  if (!ids.length) return;
  setLastIds(ids);
  frame(ids, ms);
}

export function showLibreGameOver() {
  d.setNext(false);
  d.closeAll();
  frame([...G.S], 1400);
  const m = G.playerId !== null ? d.lab(G.playerId!) : "";
  d.msg(`<div class="vs-end"><b>💀 Game Over</b><br>${m} ha estat conquerit.<br><button id="libre-again">🔄 Tornar a jugar</button><button class="g" id="libre-menu">🏠 Menú</button></div>`);
  d.hideSimNav();
}

export function showLibreVictory() {
  d.setNext(false);
  d.closeAll();
  frame([...G.S], 1400);
  const m = G.playerId !== null ? d.lab(G.playerId!) : "";
  sfx.final();
  confetti();
  d.msg(`<div class="vs-end"><b>🏆 Victòria!</b><br>${m} ha conquerit tota Catalunya en ${G.round} rondes!<br><button id="libre-again">🔄 Tornar a jugar</button><button class="g" id="libre-menu">🏠 Menú</button></div>`);
  d.hideSimNav();
}
