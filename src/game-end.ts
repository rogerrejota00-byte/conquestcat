/* Final de la simulació: pantalla de campió i bloqueig del panell. */
import { G, SIM } from "./store";
import { $ } from "./dom";
import { clearBattleFocus } from "./highlights";
import { frame } from "./camera";
import { sfx } from "./sound";
import { confetti } from "./confetti";
import { championCard } from "./finale";
import { getSimStats } from "./sim-battle";
import type { Muni } from "./types";

export interface GameEndDeps {
  M: () => Muni[];
  unit: () => "m" | "c" | "p";
  UL: () => { pl: string };
  SK: () => string;
  seed: () => number;
  scope: () => string;
  emblemUrl: (id: number) => string;
  msg: (h: string, noAnim?: boolean) => void;
  libreGuard: () => unknown;
  closeAll: () => void;
  refreshFront: () => void;
  scheduleSync: () => void;
  hideSimNav: () => void;
  setNext: (on: boolean) => void;
  stopPanelTimer: () => void;
  wasDouble: () => boolean;
}
let d: GameEndDeps;
export const initGameEnd = (deps: GameEndDeps) => { d = deps; };

let finalTok = -1, finalHtml = "";
export const resetFinal = () => { finalTok = -1; };
/** Amb el final en pantalla, el panell ja no se sobrescriu. */
export const finalLocked = (h: string, pn: Element) => finalTok === SIM.tok && !h.includes("champ") && !!pn.querySelector(".champ");

export function fin(){if(d.libreGuard())return;d.closeAll();G.over=1;clearBattleFocus();d.refreshFront();d.scheduleSync();d.hideSimNav();d.setNext(false);const t=[...G.E.entries()].sort((x,y)=>y[1].m.size-x[1].m.size)[0],c=d.scope()||"Catalunya";
 if(!t){sfx.final();d.msg(`<div class="vs-end"><b>🏆 ${c}</b><br><button class="g" id="mn">🏠 Menú</button></div>`);return}
 const st=getSimStats();
 const winId=t[0],winEmp=t[1],title=G.E.size>1?"Major imperi":"Conquesta "+c+"!";
 G.txt=`Conquesta Catalunya 🎰 Simulació${d.unit()=="c"?" de comarques":""} (${c})\n🏆 ${d.M()[winId][0]} domina ${winEmp.m.size} de ${G.S.size} ${d.UL().pl} en ${G.round} batalles`;
 try{localStorage.removeItem(d.SK());localStorage.setItem(d.unit()=="p"?"cc_simp":d.unit()=="c"?"cc_simc":"cc_sim",JSON.stringify({seed:d.seed(),c,winner:d.M()[winId][0],size:winEmp.m.size,total:G.S.size,rounds:G.round}))}catch(e){}
 const html=championCard({title,name:d.M()[winId][0],emblem:d.emblemUrl(winId),unit:d.UL().pl,territories:winEmp.m.size,total:G.S.size,battles:G.round,population:winEmp.pop,massacres:d.unit()=="p"?-1:st.massacres,doubles:st.doubles,
  buttons:`<button id="again">🔄 Una altra vegada</button><button class="g" id="mn">🏠 Menú</button>`});
 const again=finalTok===SIM.tok;
 if(again&&html===finalHtml)return;   // segunda llamada (afterBattle): solo repinta si cambian las cifras
 finalTok=SIM.tok;finalHtml=html;
 if(!again){d.stopPanelTimer();$("#pn").classList.remove("leave");$("#pn").innerHTML="";sfx.final()}
 d.msg(html,again||d.wasDouble());
 requestAnimationFrame(()=>{frame([...G.S],700)});   // el mapa ja ocupa tota la pantalla
 if(!again)confetti()}