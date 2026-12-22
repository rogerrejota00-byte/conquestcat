// Rótulo entre batallas del episodio (solo modo TikTok).
import { $, reducedMotion } from "./dom";
import { SIM } from "./store";
import { delayMs } from "./timing";

// Imágenes en public/icons/ (se precargan para que no aparezcan en blanco).
const IMG={2:"icons/sec_bat.png",3:"icons/ult_bat.png"} as const;
Object.values(IMG).forEach(src=>{new Image().src=src});

/** Entra rápido por la derecha, casi se frena en el centro y sale por la izquierda. */
export async function showBattleBanner(n:2|3):Promise<void>{
 document.querySelector("#banner")?.remove();
 if(reducedMotion())return;
 const e=document.createElement("div");e.id="banner";
 const img=document.createElement("img");img.src=IMG[n];img.alt=n===3?"Última batalla":"Segunda batalla";e.appendChild(img);
 $("#frame").appendChild(e);
 const a=e.animate([
  {transform:"translateX(100%)",easing:"cubic-bezier(.1,.8,.3,1)"},
  {transform:"translateX(3%)",offset:.25,easing:"linear"},
  {transform:"translateX(-3%)",offset:.75,easing:"cubic-bezier(.7,0,.9,.2)"},
  {transform:"translateX(-100%)"}],{duration:delayMs(800,SIM.speed),fill:"both"});
 await a.finished.catch(()=>{});
 e.remove();
}