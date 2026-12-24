// Rótulo entre batallas del episodio (solo modo TikTok).
import { $, reducedMotion } from "./dom";
import { shake } from "./effects";
import { sfxX } from "./sound-extra";
import { SIM } from "./store";
import { delayMs } from "./timing";

// Imágenes en public/icons/ (se precargan para que no aparezcan en blanco).
import { asset } from "./assets.ts";
const IMG={2:asset("icons/sec_bat.png"),3:asset("icons/ult_bat.png")} as const;
const IMG_ESP={2:asset("icons/sec_bat_esp.png"),3:asset("icons/ult_bat_esp.png")} as const;
const preload=(src:string)=>{const im=new Image();im.src=src};
Object.values(IMG).forEach(preload);
if(document.body.classList.contains("spain"))Object.values(IMG_ESP).forEach(preload);

/** Anuncio animado entre batallas: ágil con rebote en la 2, golpe épico con destello en la última (3). */
export async function showBattleBanner(n:2|3):Promise<void>{
 document.querySelector("#banner")?.remove();
 if(reducedMotion())return;
 sfxX.banner(n);
 const e=document.createElement("div");e.id="banner";if(n===3)e.className="ult";
 const imgs=document.body.classList.contains("spain")?IMG_ESP:IMG;
 const img=document.createElement("img");img.src=imgs[n];img.alt=n===3?"Última batalla":"Segunda batalla";e.appendChild(img);
 $("#frame").appendChild(e);
 const kf:Keyframe[]=n===3?[
  {transform:"scale(1.85)",opacity:0,filter:"drop-shadow(0 0 0 rgba(252,196,25,0))",easing:"cubic-bezier(.15,.9,.2,1)"},
  {transform:"scale(.96)",opacity:1,filter:"drop-shadow(0 0 26px rgba(252,196,25,.9))",offset:.22,easing:"ease-out"},
  {transform:"scale(1.03)",opacity:1,filter:"drop-shadow(0 0 14px rgba(218,18,26,.85))",offset:.36,easing:"ease-in-out"},
  {transform:"scale(1)",opacity:1,filter:"drop-shadow(0 0 10px rgba(252,196,25,.55))",offset:.78,easing:"cubic-bezier(.7,0,.9,.2)"},
  {transform:"scale(1.12)",opacity:0,filter:"drop-shadow(0 0 0 rgba(252,196,25,0))"}
 ]:[
  {transform:"translateX(65%) scale(.72) rotate(-3deg)",opacity:0,filter:"drop-shadow(0 0 0 rgba(252,196,25,0))",easing:"cubic-bezier(.1,.85,.25,1)"},
  {transform:"translateX(-2%) scale(1.06) rotate(1deg)",opacity:1,filter:"drop-shadow(0 0 18px rgba(252,196,25,.75))",offset:.25,easing:"ease-out"},
  {transform:"translateX(0) scale(1) rotate(0deg)",opacity:1,filter:"drop-shadow(0 0 8px rgba(252,196,25,.35))",offset:.75,easing:"cubic-bezier(.7,0,.9,.2)"},
  {transform:"translateX(-75%) scale(.9)",opacity:0,filter:"drop-shadow(0 0 0 rgba(252,196,25,0))"}
 ];
 const dur=delayMs(n===3?1050:850,SIM.speed);
 const bg=e.animate([{opacity:0},{opacity:1,offset:.15},{opacity:1,offset:.8},{opacity:0}],{duration:dur,fill:"both"});
 const a=img.animate(kf,{duration:dur,fill:"both"});
 if(n===3)setTimeout(()=>{if(e.isConnected)shake()},Math.round(dur*.22));
 await Promise.all([bg.finished,a.finished]).catch(()=>{});
 e.remove();
}