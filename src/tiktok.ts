import { dieFace } from "./dice";
import { asset } from "./assets.ts";
import { $, nameFs } from "./dom";

export interface TikTokDeps{msg:(h:string)=>void;renderCtl:()=>void;fitAll:()=>void;hideSimNav:()=>void;showMenu:()=>void;refit:()=>void}
let deps:TikTokDeps;
/* ---------- Ajustes TikTok: márgenes de seguridad, tamaño y posición del panel ---------- */
interface TTCfg{on:boolean;top:number;bottom:number;left:number;right:number;guide:boolean;seen:boolean;split:number;gap:number;splitPub:number;gapPub:number;w:number;h:number;frameY:number;navY:number}
/* IMPORTANTE: NO MODIFICAR esta configuración de Ajustes TikTok (--tt-w, --tt-h, --tt-fy, --tt-ny).
   Debe mantenerse sincronizada con body.tiktok #frame y body.tiktok #ctl en src/style.css. */
const TT_DEF:TTCfg={on:false,top:7,bottom:12,left:6,right:15,guide:false,seen:false,split:50,gap:0,splitPub:50,gapPub:0,w:100,h:97,frameY:-8,navY:18};
/** Herramientas de desarrollo (TikTok, episodio inicial…): solo con `vite dev` o VITE_DEV_TOOLS=true. En el build público quedan desactivadas. */
export const DEV_TOOLS:boolean=import.meta.env.DEV||import.meta.env.VITE_DEV_TOOLS==="true";
if(!DEV_TOOLS)document.querySelectorAll<HTMLElement>("[data-dev]").forEach(e=>e.style.display="none");
export const TT:TTCfg={...TT_DEF};
if(DEV_TOOLS){
try{const r=localStorage.getItem("cc_tt");if(r)Object.assign(TT,JSON.parse(r))}catch(e){}
TT.on=true}   // dev mode = layout TikTok (sin dock público)
const ttEl=$("#ttcfg");
function applyTT(){
 const b=document.body,st=b.style;
 b.classList.toggle("tiktok",TT.on);
 b.classList.toggle("tt-guide",TT.on&&TT.guide);
 (["top","bottom","left","right"] as const).forEach(k=>st.setProperty("--tt-"+k,String(TT[k])));
 st.setProperty("--split",String(TT.on?TT.split:TT.splitPub));
 st.setProperty("--vs-top",String(TT.on?TT.gap:TT.gapPub));
 st.setProperty("--tt-w",String(TT.w??100));
 st.setProperty("--tt-h",String(TT.h??100));
 st.setProperty("--tt-fy",String(TT.frameY??0));
 st.setProperty("--tt-ny",String(TT.navY??0));
 ttEl.querySelectorAll<HTMLInputElement|HTMLSelectElement>("[data-k]").forEach(el=>{const k=el.dataset.k as keyof TTCfg;
  if(el instanceof HTMLInputElement&&el.type==="checkbox")el.checked=Boolean(TT[k]);else el.value=String(TT[k]);
  const o=el.parentElement?.querySelector("output");if(o)o.textContent=TT[k]+(k==="frameY"||k==="navY"?"px":"%")});
 deps.refit();
 if(DEV_TOOLS)try{localStorage.setItem("cc_tt",JSON.stringify(TT))}catch(e){}}
let ttPrev=false;
const demoCards=()=>{const c=(k:string,r:string,n:string,v:number[],w:string)=>`<div class="vs-card ${k} locked${w}"><div class="vs-role">${r}</div><div class="vs-name"><div class="reel locked"><b style="font-size:${nameFs(n)}">${n}</b></div></div><div class="vs-chips"><span class="vs-chip-row"><img class="vs-chip-ico vs-chip-ico-pop" src="${asset("icons/poblacion.svg")}" alt="">2mil <span class="vs-chip-gold">(x1.0)</span></span><span class="vs-chip-row"><img class="vs-chip-ico" src="${asset("icons/castillo.svg")}" alt="">1</span></div><div class="vs-dice">${v.map(x=>`<span class="die">${dieFace(x)}</span>`).join("")}</div><div class="vs-sum"><span class="f">x 1.0</span><span class="r">${v.reduce((a,b)=>a+b,0)}.0</span></div></div>`;
  return `<div class="versus"><div class="vs-side atk">${c("atk","","Vilamòs",[4,2,6],"")}</div><img class="vs-mid" src="${asset("icons/vs_icon.png")}" alt="VS"><div class="vs-side def">${c("def","","Sant Pau de Segúries",[5,6,3]," win")}</div></div><button class="g" disabled>⏭ Següent batalla</button>`};
/** Abre/cierra el panel. Si no hay partida, enseña una vista previa con datos de ejemplo para ajustar con el mapa real detrás. */
export function ttOpen(open:boolean){
 if(open){if(!document.body.classList.contains("playing")){ttPrev=true;document.body.classList.add("playing","sim","tt-prev");
   $("#h1").innerHTML="<b>947</b> imperis";$("#h2").innerHTML="Episodi <b>1</b> · Batalla <b>1</b>";deps.msg(demoCards());deps.renderCtl();deps.fitAll()}
  ttEl.hidden=false}
 else{ttEl.hidden=true;if(ttPrev){ttPrev=false;document.body.classList.remove("tt-prev");deps.hideSimNav();deps.msg("");deps.showMenu()}}}


/** Conecta el panel de ajustes con el juego y aplica la configuración guardada. */
export function initTikTok(d:TikTokDeps){
deps=d;
ttEl.addEventListener("input",e=>{const el=e.target as HTMLInputElement|HTMLSelectElement;
 const k=el.dataset.k as keyof TTCfg|undefined;if(!k)return;
 (TT as any)[k]=el instanceof HTMLInputElement&&el.type==="checkbox"?el.checked:el instanceof HTMLInputElement&&el.type==="range"?+el.value:el.value;
 if(k==="on"&&TT.on&&!TT.seen){TT.seen=true;TT.guide=true}   // primera vez: se enseña la guía para ver las zonas de TikTok
 applyTT()});
$("#tt-x").onclick=$("#tt-ok").onclick=()=>ttOpen(false);
$("#tt-reset").onclick=()=>{Object.assign(TT,TT_DEF,{on:TT.on});applyTT()};
$("#btt").onclick=()=>ttOpen(true);
applyTT();
}