import "./style.css";
import "./sim-ui.css";
import "./public-ui.css";
import "./screen.css";
import type { Muni, Data } from "./types";
import { loadData } from "./data";
import { $, hs, rng, fmt, morph, nm, nameFs, escH, qa } from "./dom";
import type { Empire } from "./types";
import { G, setGame, newGame, SIM } from "./store";
import { computeArcs, makeComarques, calcInscribed, type Arc } from "./geo";
import { initEffects, clearFlashes, flashLine, shake } from "./effects";
import { rankPrev, setRankPrev, hookPending, setHookPending, rankList, closeRank, showRank, showHook } from "./ranking";
import { reducedMotion } from "./dom";
import { initCamera, sz, sc, toW, fitAll, frame, stopCam, camIdle, bb, camBusy, lastIds, idleView, setIdle, setLastIds, resetBounds } from "./camera";
import { isMassacre, weakest, transfer } from "./rules";
import { initDoble, runDoble, hideDoblePopup } from "./doble";
import { watchFrames } from "./perf";
import { initCredits } from "./credits";
import { PAL, dimHex, tint } from "./colors";
import { confetti } from "./confetti";
import { showBattleBanner } from "./banner";
import { TT, DEV_TOOLS, ttOpen, initTikTok } from "./tiktok";
import { playFusion, borderOrigin, resetFusion, syncEmblems, setEmblemFocus, type FusionCtx, type FusionJob } from "../fusion";
import { sfx } from "./sound";
import { getAttackableNeighbors, libreFollowIds } from "./libre";
import { createLibreMode, loadLibreSave, type LibreRuntime } from "./libreMode";
import { badgeUrl } from "./emblem";
import { ESCUDOS_MUNI, ESCUDOS_COMARCA } from "./escudos-disponibles";
import { sfxX } from "./sound-extra";
import { delayMs, pause } from "./timing";
import { empMult } from "./multiplier";
import {
  animateDice as animateDiceUI,
  animateReroll as animateRerollUI,
  applyReroll,
  dieFace,
  preloadDieFaces,
  rollBattleDice,
  shouldReroll,
  type BattleSide,
} from "./dice";
import { validState } from "./state";
import { hasSave, makeSave, readSave, restoreState, writeSave, type SavedEmpire } from "./save";
import { registerSW } from "virtual:pwa-register";

// PWA: registra el service worker sin tocar la UI (autoUpdate en vite.config).
registerSW({ immediate: true });


const D: Data = await loadData();

const MM = D.m;
let M: Muni[] = MM, N = M.length;
type UMode = "m" | "c";
let UM: UMode = "m";   // unidades del mapa: "m" municipios · "c" comarcas
const UL = () => UM == "c" ? { pl: "comarques", ab: "com.", un: "Comarca" } : { pl: "municipis", ab: "mun.", un: "Municipi" };
const SK = () => UM == "c" ? "cc_simc_state" : "cc_sim_state";
const LIBRE_KEY = "cc_libre_state";
const scope = () => UM == "c" ? "" : ($("#sc") as HTMLSelectElement).value;
let COM: { M: Muni[]; arcs: Arc[]; geo: boolean } | null = null;
M.forEach((m,i)=>m[6].forEach(j=>{if(j>=0&&j<N&&!M[j][6].includes(i))M[j][6].push(i)}));
const ll=M.findIndex(m=>m[0]=="Llívia"),pg=M.findIndex(m=>m[0]=="Puigcerdà");
if(ll>=0&&pg>=0){M[ll][6].push(pg);M[pg][6].push(ll)}
const byC:Record<string,number[]>={};M.forEach((m,i)=>(byC[m[1]]=byC[m[1]]||[]).push(i));
const svg=$("#map") as unknown as SVGSVGElement,gg=$("#g") as unknown as SVGGElement;
gg.innerHTML=M.map((m,i)=>`<path data-i="${i}" d="${m[3]}"/>`).join("");
let P=[...gg.children] as SVGPathElement[];
let arcs=computeArcs(M);
const arcsM=arcs;
const borderGroup=document.createElementNS("http://www.w3.org/2000/svg","g");
borderGroup.setAttribute("pointer-events","none");
const highlightGroup=document.createElementNS("http://www.w3.org/2000/svg","g");
highlightGroup.setAttribute("pointer-events","none");
initCamera({svg,w:D.w,h:D.h,paths:()=>P,moved:()=>scheduleSync(),settled:()=>flushSync(),
 prepare:(t,scale)=>{if(!G)return;   // solo los escudos del atacante y posibles defensores se cargan durante el zoom
  const ids=[BF.atk,BF.def,...BF.cands].filter((x):x is number=>x!==null);
  syncEmblems(ctx,t,{scale,focusIds:ids.length?new Set(ids):undefined})},
 onTap:target=>{if(G?.mode!=="l"||libreGuard())return;const di=(target as Element|null)?.getAttribute("data-i");if(di==null)return;
  const ow=G.ow[+di];libreDef=ow!==undefined&&getAttackableNeighbors(G,i=>M[i][6],G.playerId).includes(ow)?ow:null;renderLibreTargets()}});

/* ---------- Unitats del mapa: municipis (947) → comarques ---------- */
function syncContinue(){$("#bc").style.display=hasSave(localStorage,"cc_sim_state")?"inline-block":"none";$("#bcc").style.display=hasSave(localStorage,"cc_simc_state")?"inline-block":"none";$("#blc").style.display=hasSave(localStorage,LIBRE_KEY)?"inline-block":"none"}
const buildCom=()=>COM??=makeComarques(MM,byC,arcsM);
/** Canvia el mapa entre municipis i comarques (repinta els traçats, fronteres i context de fusió). */
function useUnits(k:UMode){
 if(k===UM)return;
 fusion?.cancel();resetFusion();
 BF=BF0();setEmblemFocus(null);clearHighlightCache();highlightGroup.innerHTML="";clearContact();borderGroup.innerHTML="";
 UM=k;
 let C:{M:Muni[];arcs:Arc[]}|null=null;
 if(k=="c"){C=buildCom();M=C.M;arcs=C.arcs}else{M=MM;arcs=arcsM}
 N=M.length;resetBounds();
 gg.innerHTML=M.map((m,i)=>`<path data-i="${i}" d="${m[3]}"${k=="c"?' fill-rule="evenodd"':""}/>`).join("");
 P=[...gg.children] as SVGPathElement[];
 ctx=mkCtx();
 byName.clear();byCodi.clear();M.forEach((m,i)=>{byName.set(m[0].trim().toLowerCase(),i);byCodi.set(String(m[7]),i)});
 if(k=="c"&&COM&&!COM.geo){calcInscribed(COM,svg,P);COM.geo=true}}
/** Pantallas: menú (mapa entero de fondo) / partida (HUD) / simulación (panel de altura fija + controles). */
function showMenu(){setNext(false);closeAll();setIdle(true);useUnits("m");syncContinue();   // «Continuar» aparece en cuanto hay partida guardada
 document.body.classList.remove("playing","sim");$("#menu").style.display="block";fitAll()}
function hideMenu(sim:boolean){setIdle(false);setLastIds([]);document.body.classList.add("playing");document.body.classList.toggle("sim",sim);$("#menu").style.display="none"}
let booted=false;
/** Reencuadra el mapa tras cambiar márgenes o tamaños. */
function refit(){if(idleView)fitAll();else if(G&&G.mode==="l"&&G.playerId!=null){frame(libreFollowIds(G, i=>M[i][6]),250);return}else if(lastIds.length)frame(lastIds,250);else if(G&&G.mode==="s"&&G.S.size)frame([...G.S],250)}
initTikTok({msg:h=>msg(h),renderCtl:()=>renderCtl(),fitAll:()=>fitAll(),hideSimNav:()=>hideSimNav(),showMenu:()=>showMenu(),refit:()=>{if(booted)refit()}});


let pnT=0;
let rerollSide:{atk:boolean;def:boolean}={atk:false,def:false};
/** Panel con entrada/salida suaves (misma duración y curva que la barra): solo anima al pasar de vacío a lleno o al revés, no en cada tirada. */
const msg=(h:string,noAnim=false)=>{const pn=$("#pn"),had=pn.childElementCount>0;
  if(!h){if(!had||pn.classList.contains("leave"))return;if(reducedMotion()){pn.innerHTML="";return}pn.classList.add("leave");pnT=window.setTimeout(()=>{pn.classList.remove("leave");pn.innerHTML=""},280);return}
  clearTimeout(pnT);const wasLeaving=pn.classList.contains("leave");pn.classList.remove("leave");
  if(had&&!wasLeaving){const next=document.createElement("div");next.innerHTML=h;morph(pn,next)}else pn.innerHTML=h;
  if(noAnim)pn.querySelectorAll<HTMLElement>(".vs-card,.vs-card .vs-emb").forEach(el=>{el.style.animation="none"});
  if(!had||wasLeaving){pn.classList.remove("enter");void pn.offsetWidth;pn.classList.add("enter")}};
const libreRuntime:LibreRuntime={
  getUniverse:()=>({S:new Set(M.map((_,i)=>i)),popOf:i=>M[i][2]}),
  load:()=>loadLibreSave(localStorage,LIBRE_KEY,M.length),
  setSession(session,options){
    setGame({mode:"l",key:"",txt:"",S:session.S,ow:session.ow,E:session.E,round:session.round,last:"",over:0,lives:session.lives,playerId:session.playerId,libreOver:options.terminal?true:false});
    if(options.terminal)try{localStorage.removeItem(LIBRE_KEY)}catch(e){}
    else if(options.save)saveLibreFromState()
  },
  patchState(next,options){
    G.lives=next.lives;G.libreOver=next.over;
    if(options.terminal)try{localStorage.removeItem(LIBRE_KEY)}catch(e){}
    else if(options.save)saveLibreFromState()
  },
  snapshot:()=>({lives:G.lives??0,over:G.libreOver??false})
};
const libre=createLibreMode(libreRuntime);
export function libreGuard():boolean{return G.mode==="l"&&(G.libreOver??libre.isOver())}
const owner=(i:number)=>G.ow[i]??null;
/* ---------- FOCO DE BATALLA: único punto de control ----------
   setBattleFocus() decide de una vez qué queda nítido y qué se apaga (municipios, fronteras de imperio y escudos)
   y qué imperio lleva el trazo de resaltado. Colores y estilos: variables --hl-* y --dim-* de style.css. */
type BKind="atk"|"def";
interface BFocus{atk:number|null;def:number|null;cands:Set<number>;spin:{kind:BKind;id:number}|null;spinMuni:number|null;munis:Set<number>;outline:boolean}
const BF0=():BFocus=>({atk:null,def:null,cands:new Set(),spin:null,spinMuni:null,munis:new Set(),outline:true});
let libreDef:number|null=null;
let BF=BF0();
/** Imperio que lleva el trazo de cada bando: el que gira en el sorteo o, si no, el ya elegido. */
const outlineId=(k:BKind)=>BF.spin&&BF.spin.kind===k?BF.spin.id:BF[k];
/** Caché de contornos exteriores y nodos SVG de resaltado durante el sorteo (se invalida al cambiar fronteras). */
let hlBorderCache:Map<number,string>|null=null;
const hlNodeCache=new Map<string,{clip:SVGClipPathElement;group:SVGGElement}>();
const hlRenderedId:{atk:number|null;def:number|null}={atk:null,def:null};
const hlAtkLayer=document.createElementNS("http://www.w3.org/2000/svg","g");
const hlDefLayer=document.createElementNS("http://www.w3.org/2000/svg","g");
const hlMuniLayer=document.createElementNS("http://www.w3.org/2000/svg","g");
function clearHighlightCache(){
 hlBorderCache=null;
 hlNodeCache.clear();
 hlRenderedId.atk=null;
 hlRenderedId.def=null;
}
function ensureHighlightLayers(){
 if(hlAtkLayer.parentNode!==highlightGroup)highlightGroup.appendChild(hlAtkLayer);
 if(hlDefLayer.parentNode!==highlightGroup)highlightGroup.appendChild(hlDefLayer);
 if(hlMuniLayer.parentNode!==highlightGroup)highlightGroup.appendChild(hlMuniLayer);
}
function getOuterBorderD(id:number):string{
 if(!hlBorderCache){
  const byOwner=new Map<number,string[]>();
  const push=(oid:number,d:string)=>{let arr=byOwner.get(oid);if(!arr){arr=[];byOwner.set(oid,arr)}arr.push(d)};
  for(let i=0;i<arcs.length;i++){
   const a=arcs[i],x=owner(a.a);
   if(a.b===null){if(x!==null)push(x,a.d);continue}
   const y=owner(a.b);
   if(x===y)continue;
   if(x!==null)push(x,a.d);
   if(y!==null)push(y,a.d);
  }
  hlBorderCache=new Map();
  byOwner.forEach((parts,oid)=>hlBorderCache!.set(oid,parts.join("")));
 }
 return hlBorderCache.get(id)||"";
}
function getHighlightEntry(kind:BKind,id:number):{clip:SVGClipPathElement;group:SVGGElement}|null{
 const key=`${kind}:${id}`,cached=hlNodeCache.get(key);
 if(cached)return cached;
 const d=getOuterBorderD(id);
 if(!d)return null;
 // recorte al interior del imperio: solo se ve la mitad interior del trazo (no se solapa con el vecino)
 const cid=`hlc-${kind}-${id}`,NS_="http://www.w3.org/2000/svg";
 const clip=document.createElementNS(NS_,"clipPath");clip.setAttribute("id",cid);
 (G.E.get(id)?.m||new Set<number>([id])).forEach(i=>{const q=document.createElementNS(NS_,"path");q.setAttribute("d",M[i][3]);clip.appendChild(q)});
 const group=document.createElementNS(NS_,"g");group.setAttribute("clip-path",`url(#${cid})`);
 // un solo trazo (sin capas de neón); color, grosor y brillo salen de --hl-atk / --hl-def / --hl-width / --hl-filter
 const p=document.createElementNS(NS_,"path");
 p.setAttribute("d",d);
 // inline style: la regla global `path{fill;stroke;stroke-width}` de style.css pisa a los atributos SVG
 p.style.fill="none";
 p.style.stroke=`var(--hl-${kind})`;
 p.style.strokeWidth="var(--hl-width)";
 p.style.filter="var(--hl-filter)";
 p.style.transition="none";
 p.setAttribute("vector-effect","non-scaling-stroke");
 p.setAttribute("stroke-linecap","round");
 p.setAttribute("stroke-linejoin","round");
 group.appendChild(p);
 const entry={clip,group};
 hlNodeCache.set(key,entry);
 return entry;
}
function renderHighlightKind(kind:BKind){
 const layer=kind==="atk"?hlAtkLayer:hlDefLayer;
 const id=BF.outline?outlineId(kind):null;
 if(hlRenderedId[kind]===id&&(id===null||layer.childNodes.length>0))return;
 hlRenderedId[kind]=id;
 if(id===null){layer.replaceChildren();return}
 const entry=getHighlightEntry(kind,id);
 if(entry)layer.replaceChildren(entry.clip,entry.group);
 else layer.replaceChildren();
}
function renderHighlights(onlyKind?:BKind){
 ensureHighlightLayers();
 if(!BF.outline){
  if(hlRenderedId.atk!==null||hlAtkLayer.childNodes.length)hlAtkLayer.replaceChildren();
  if(hlRenderedId.def!==null||hlDefLayer.childNodes.length)hlDefLayer.replaceChildren();
  hlRenderedId.atk=hlRenderedId.def=null;
  hlMuniLayer.replaceChildren();
  return;
 }
 if(onlyKind){
  renderHighlightKind(onlyKind);
 }else{
  renderHighlightKind("atk");
  renderHighlightKind("def");
 }
 if(BF.spinMuni!==null){
  hlMuniLayer.replaceChildren();
  renderMuniOutline(BF.spinMuni,"#fff","4px");
 }else if(hlMuniLayer.childNodes.length){
  hlMuniLayer.replaceChildren();
 }
}
/** Imperios que se mantienen nítidos (null = sin foco, todo normal). */
function focusKeep():Set<number>|null{
  if(BF.atk===null&&BF.def===null&&BF.cands.size===0&&BF.spin===null&&BF.spinMuni===null&&BF.munis.size===0)return null;
  const k=new Set<number>(BF.cands);
  if(BF.atk!==null)k.add(BF.atk);
  if(BF.def!==null)k.add(BF.def);
  if(BF.spin)k.add(BF.spin.id);
  for(const i of BF.munis){const o=G.ow[i];if(o!==null&&o!==undefined)k.add(o)}
  return k}
/** Fronteras de imperio fuera de foco (las nítidas quedan encima de las apagadas). Se reaplica tras cada refreshBorders. */
function dimBorders(keep:Set<number>|null){
 (Array.from(borderGroup.querySelectorAll("path")) as SVGPathElement[]).forEach(p=>{
  const off=keep!==null&&!keep.has(Number(p.dataset.id));
  p.classList.toggle("bdim",off);if(keep!==null&&!off)borderGroup.appendChild(p)})}
function applyFocus(){
  const keep=focusKeep();
  if(keep===null)setFocus(null,null);
  else setFocus(BF.atk,BF.def,[...BF.cands,BF.spin?.id].filter((x):x is number=>x!==null),BF.munis);
  dimBorders(keep);
}
function renderMuniOutline(id:number,color:string,width:string){
  const NS_="http://www.w3.org/2000/svg";
  const p=document.createElementNS(NS_,"path");
  p.setAttribute("d",M[id][3]);
  p.style.fill="none";p.style.stroke=color;p.style.strokeWidth=width;
  p.style.filter="drop-shadow(0 0 6px currentColor)";p.style.transition="none";
  p.setAttribute("vector-effect","non-scaling-stroke");
  p.setAttribute("stroke-linecap","round");p.setAttribute("stroke-linejoin","round");
  hlMuniLayer.appendChild(p)}
/** Describe de una vez el foco completo: atacante, defensor, posibles defensores (ids de imperio), municipios posibles y si lleva trazo.
 *  `null` = sin foco. Cada llamada sustituye por completo a la anterior. */
function setBattleFocus(f:{atk?:number|null|undefined;def?:number|null|undefined;cands?:Iterable<number>;munis?:Iterable<number>;spinMuni?:number|null;outline?:boolean|undefined}|null){
  BF=BF0();
  if(f){BF.atk=f.atk??null;BF.def=f.def??null;BF.cands=new Set(f.cands??[]);BF.munis=new Set(f.munis??[]);BF.spinMuni=f.spinMuni??null;BF.outline=f.outline??true}
  renderHighlights();applyFocus();
}
/** Sorteo: el imperio que gira lleva el trazo de su bando sin cambiar el resto del foco. */
function spinFocus(kind:BKind,id:number){BF.spin={kind,id};BF.spinMuni=null;renderHighlights(kind)}
function spinMuniFocus(id:number){BF.spin=null;BF.spinMuni=id;renderHighlights()}
function clearBattleFocus(){setBattleFocus(null);clearContact()}

/** Foco en el duelo: mapa atenuado salvo los imperios indicados (null = sin foco).
 *  Solución sin filtros CSS: funciona en navegadores móviles. */
function setFocus(a: number | null, d: number | null, extra: number[] = [], keepMunis: Set<number> | null = null) {
 const ex = new Set(extra);
 const keepIds = new Set<number>(ex);
 if (a !== null) keepIds.add(a);
 if (d !== null) keepIds.add(d);
 const munis = keepMunis && keepMunis.size > 0 ? keepMunis : null;

 if (a === null && munis === null) {
  P.forEach((p, i) => {
   if (p.classList.contains("dim")) {
    p.classList.remove("dim");
    if (G && G.S.has(i) && G.E.get(G.ow[i])) paint(i);
   }
  });
 } else {
  G.S.forEach(i => {
   const o = G.ow[i];
   const keep = (a !== null && o === a) || (d !== null && o === d) || ex.has(o) || (munis !== null && munis.has(i));
   const dim = o !== null && !keep;
   const p = P[i];
   p.classList.toggle("dim", dim);
   if (G.E.get(o)) {
    const c = col(o);
    tint(p, dim ? dimHex(c) : c);
   }
  });
 }

 // Escudos: proteger exactamente los mismos imperios que los municipios no atenuados
  const keepEmpires = new Set(keepIds);
  if (munis) for (const i of munis) { const o = G.ow[i]; if (o !== null && o !== undefined) keepEmpires.add(o); }
  setEmblemFocus(keepEmpires.size > 0 ? (id => keepEmpires.has(id)) : null);
}

function refreshBorders(){
 clearHighlightCache();
 const byOwner=new Map<number,string[]>();
 const addArc=(id:number,d:string)=>{const arr=byOwner.get(id)||[];arr.push(d);byOwner.set(id,arr)};
 arcs.forEach(a=>{
  const x=owner(a.a),y=a.b===null?null:owner(a.b);
  if(x===null||y===null||x===y)return;
  addArc(x,a.d);addArc(y,a.d);
 });
 borderGroup.innerHTML="";
 byOwner.forEach((d,id)=>{
  const p=document.createElementNS("http://www.w3.org/2000/svg","path");
  p.setAttribute("d",d.join(""));
  p.setAttribute("fill","none");
  p.dataset.id=String(id);
  p.setAttribute("stroke",col(id));
  p.setAttribute("stroke-width","2");
  p.setAttribute("vector-effect","non-scaling-stroke");
  p.setAttribute("stroke-linecap","round");
  p.setAttribute("stroke-linejoin","round");
  borderGroup.appendChild(p);
 });
 dimBorders(focusKeep());
}

const simnav=$("#simnav");
function onPanelClick(e:Event){const el=e.target as HTMLElement,id=el.id;
  if(id=="again")startSim(UM);
 if(id=="nx")loop();
 if(id=="rd-draw"&&snapDraw){restoreSnap(snapDraw);loop()}
 if(id=="rd-bat"&&snapBat&&snapBat.a!==undefined){const sn=snapBat;restoreSnap(sn);loop({a:sn.a!,d:sn.d!})}
 if(id=="pl"){SIM.auto=true;renderCtl();if(waitNext)loop()}
 if(id=="pa"){SIM.auto=false;renderCtl()}   // la batalla en curso termina y luego se detiene
 if(id=="snd")el.textContent=sfx.toggle()?"🔇":"🔊";
 if(id=="ttb")ttOpen(true);
 if(id=="exp")exportSim(UM);
 if(id=="sx"){setNext(false);SIM.auto=false;SIM.tok++;fusion?.cancel();resetFusion();clearBattleFocus();hideSimNav();showMenu()}
 if(el.dataset.s){SIM.speed=+el.dataset.s;[...el.parentNode!.querySelectorAll<HTMLElement>("[data-s]")].forEach(b=>b.className=b==el?"":"g")}
  if(id=="mn"){hideSimNav();showMenu();$("#note").innerHTML=""}
  if(id=="libre-again"){hideSimNav();showMenu();startLibre(G.playerId??undefined)}
  if(id=="libre-menu"){hideSimNav();showMenu();$("#note").innerHTML=""}
  if(el.dataset.t){battleLibre(+el.dataset.t)}
  if(id=="libre-confirm"){confirmarAtaqueLibre()}
  if(id=="sh"){try{navigator.share?navigator.share({text:G.txt}):navigator.clipboard.writeText(G.txt).then(()=>{el.textContent="✔ Copiat"})}catch(x){}}}
$("#pn").addEventListener("click",onPanelClick);
$("#ctl").addEventListener("click",onPanelClick);
sfx.speed=()=>SIM.speed;
/* El botón «Siguiente batalla» vive en #ctl, fuera del lienzo */
let waitNext=false;
function setNext(on:boolean){waitNext=on;const b=document.getElementById("nx");if(b)b.hidden=!on}
let simSeed=0,simEp="",simRng:()=>number=Math.random;
let fusion: ReturnType<typeof playFusion> | null = null;
let doblePos = -1;     // posición 0, 1 o 2 dentro del grupo de 3 batallas
let dobleConquista = false; // true si la batalla actual debe activar conquista doble
let lastWasDouble=false;
const defs=document.createElementNS("http://www.w3.org/2000/svg","defs");svg.insertBefore(defs,gg);
const emb=document.createElementNS("http://www.w3.org/2000/svg","g");svg.appendChild(emb);
svg.appendChild(borderGroup);
svg.appendChild(highlightGroup);
/* Frontera disputada: la línea de contacto entre atacante y defensor late cada vez más rápido (una vez por ronda) y estalla al resolverse */
const contactGroup=document.createElementNS("http://www.w3.org/2000/svg","g");
contactGroup.setAttribute("pointer-events","none");svg.appendChild(contactGroup);
let burstT=0;
function showContact(a:number,d:number){
 clearContact();
 const dd=arcs.filter(x=>x.b!==null&&((owner(x.a)===a&&owner(x.b)===d)||(owner(x.a)===d&&owner(x.b)===a))).map(x=>x.d).join("");
 if(!dd)return;
 ([["core",2,"#ffffff",.6]] as const).forEach(([cl,w,colr,o])=>{
  const p=document.createElementNS("http://www.w3.org/2000/svg","path");
  p.setAttribute("d",dd);p.setAttribute("class","contact "+cl);
  p.style.fill="none";p.style.stroke=colr;p.style.strokeWidth=String(w);p.style.strokeOpacity=String(o);p.style.transition="none";
  p.setAttribute("vector-effect","non-scaling-stroke");p.setAttribute("stroke-linecap","round");p.setAttribute("stroke-linejoin","round");
  contactGroup.appendChild(p)});
 contactLevel(0)}
/** k = ronda (0,1,2): cada una late más rápido; con la velocidad de simulación también se acorta. */
function contactLevel(_k:number){contactGroup.style.setProperty("--cp",Math.max(.25,1.3/Math.min(SIM.speed,4))+"s")}   // latido constante
function contactBurst(){if(reducedMotion()){clearContact();return}contactGroup.classList.add("burst");clearTimeout(burstT);burstT=window.setTimeout(()=>{contactGroup.classList.remove("burst");contactGroup.innerHTML=""},delayMs(700,SIM.speed))}
function clearContact(){clearTimeout(burstT);contactGroup.classList.remove("burst");contactGroup.innerHTML=""}
/** Foco en el duelo: todo el mapa se apaga salvo los imperios indicados (null = sin foco). */
const fx=document.createElementNS("http://www.w3.org/2000/svg","g");svg.appendChild(fx);
/* Colors d'imperi: paleta curada de 16 tons ben separats. Mai dos imperis veïns comparteixen color:
   en assignar-ne un s'eviten els dels veïns, i fixColors() resol els conflictes que apareixen en fusionar-se. */
const colIdx=new Map<number,number>();
function neighEmpires(id:number):Set<number>{const r=new Set<number>(),e=G.E.get(id);if(!e)return r;
 e.m.forEach(i=>M[i][6].forEach(j=>{const o=G.ow[j];if(o!==undefined&&o!==id&&G.S.has(j))r.add(o)}));return r}
function pickColor(id:number):number{
 const used=new Map<number,number>();neighEmpires(id).forEach(n=>{const k=colIdx.get(n);if(k!==undefined)used.set(k,(used.get(k)||0)+1)});
 const all=new Map<number,number>();colIdx.forEach((k,e)=>{if(G.E.has(e))all.set(k,(all.get(k)||0)+1)});
 let best=-1,bs=1e9;
 for(let k=0;k<PAL.length;k++){const sc=(used.get(k)?1e6+used.get(k)!:0)+(all.get(k)||0);if(sc<bs){bs=sc;best=k}}   // libre de veïns y, entre ellos, el menos usado
 return best}
const col=(id:number)=>{if(!G||!G.E.get(id))return PAL[id%PAL.length];
 let k=colIdx.get(id);if(k===undefined){k=pickColor(id);colIdx.set(id,k)}return PAL[k]};

/** Si dos imperis veïns tenen el mateix color, el més petit en canvia (i es repinta). */
function fixColors(){
 G.E.forEach((e,id)=>{const k=colIdx.get(id);if(k===undefined)return;
  for(const n of neighEmpires(id)){if(colIdx.get(n)!==k)continue;const en=G.E.get(n)!;
   if(e.m.size<en.m.size||(e.m.size===en.m.size&&id>n)){colIdx.delete(id);colIdx.set(id,pickColor(id));e.m.forEach(paint);break}}})}
const lab=(id:number)=>M[id][0];
let ctx!:FusionCtx;
/** Escudo: si el código/nombre está en el manifiesto (generado por scripts/optimize-shields.mjs) → WebP ligero;
 *  si no existe → escudo genérico directo (sin petición que acabe en 404). */
const nfc=(t:string)=>t.normalize("NFC");
const COM_ALIAS:Record<string,string>={"Aran":"Val d'Aran","Anoia":"l'Anoia"};
function emblemUrl(id:number):string{
  const m=M[id];
  if(UM!=="c")return ESCUDOS_MUNI.has(m[7])?`escudos/${m[7]}.webp`:badgeUrl(m[0]);
  const n=nfc(m[0]);const k=COM_ALIAS[n]??n;return ESCUDOS_COMARCA.has(k)?`escudos_comarcas/${encodeURIComponent(k)}.webp`:badgeUrl(m[0])}
(window as any).__embFb=(im:HTMLImageElement)=>{im.onerror=null;im.style.visibility="";im.src=badgeUrl(im.dataset.n||"")};
const mkCtx=():FusionCtx=>({ defs, fx, emb, M, P, bb, scale: sc, members: (id:number)=>G.E.get(id)!.m, empires: ()=>G.E.keys(), color: col, emblem: (id:number)=>emblemUrl(id), badge: (id:number)=>badgeUrl(M[id][0]), paint, speed: ()=> SIM.speed });
ctx = mkCtx();
// escudos: sincronizar con lo que se ve (cámara) sin más de un barrido por frame
let syncQ=0;
const view=()=>{const[a,b]=sz(),[x0,y0]=toW(0,0),[x1,y1]=toW(a,b);return{x:x0,y:y0,w:x1-x0,h:y1-y0}};
let syncT=0,syncLast=0;
/** Barrido de escudos: como mucho uno cada 120 ms y NUNCA mientras la cámara se mueve (animación `camRaf`, gesto `gz` o rueda `wheelRaf`).
 *  Si llega una petición durante el movimiento queda pendiente y se hace UNA sincronización final con la vista real (flushSync). */
let syncPend=false;
function scheduleSync(){if(!G)return;
 if(camBusy()){syncPend=true;return}
 if(syncQ||syncT)return;
 syncT=window.setTimeout(()=>{syncT=0;syncQ=requestAnimationFrame(()=>{syncQ=0;
   if(!G)return;
  if(camBusy()){syncPend=true;return}
  syncLast=performance.now();syncEmblems(ctx,view())})},Math.max(0,syncLast+120-performance.now()))}
function flushSync(){if(syncPend){syncPend=false;scheduleSync()}}
function paint(i:number){const id=G.ow[i],c=col(id),sz=G.E.get(id)!.m.size;P[i].style.fill=c;P[i].style.stroke=c;P[i].style.strokeWidth=sz>1?".35":".6"}
function refreshFront(){fixColors();refreshBorders()}
const T=(f:()=>void,ms:number)=>{const k=SIM.tok;setTimeout(()=>{if(k==SIM.tok)f()},delayMs(ms,SIM.speed))};
function renderCtl(){
 const speeds=DEV_TOOLS?[1,3,10,30,100]:[1,3,10];   // en público solo ×1 ×3 ×10
 simnav.innerHTML=`<div class="seg" role="group" aria-label="Velocitat">${speeds.map(s=>`<button class="${SIM.speed==s?"":"g"}" data-s="${s}">×${s}</button>`).join("")}</div>`+
  `<div class="ico">${DEV_TOOLS?`<button class="g" id="rd-draw" disabled title="Repeteix sorteig" aria-label="Repeteix sorteig">🎲</button><button class="g" id="rd-bat" disabled title="Repeteix batalla" aria-label="Repeteix batalla">⚔️</button>`:""}<button class="g" id="snd" title="So" aria-label="So">${sfx.muted()?"🔇":"🔊"}</button><button class="g" id="exp" title="Desa la partida" aria-label="Desa la partida">💾</button>${DEV_TOOLS?`<button class="g" id="ttb" title="Ajustos TikTok" aria-label="Ajustos TikTok">📱</button>`:""}<button class="g" id="sx" title="Tanca" aria-label="Tanca">✕</button></div>`;
 simnav.classList.add("on");setRedo()}
function hideSimNav(){simnav.classList.remove("on")}
preloadDieFaces();   // precarga: sin parpadeo al girar
function setHud(){if(G.mode==="l"){const pid=G.playerId;$("#h1").innerHTML=`<b>${G.lives??5}</b> ❤️`;$("#h2").innerHTML=pid!==null&&pid!==undefined?`${lab(pid)} · ${(M[pid]?.[2]??0).toLocaleString("ca-ES")} hab.`:"Modo Libre";return}$("#h1").innerHTML="<b>"+G.E.size+"</b> imperis";const done=((G.round%3)+1);const chips=[0,1,2].map(i=>`<i class="hd-chip${i<done?' on':''}"></i>`).join("");$("#h2").innerHTML=`⚔️ <span class="hd-chips">${chips}</span>`}
try{caches?.delete("escudos")}catch{}   // caché antigua con los PNG de ~178 MB (la nueva se llama "escudos-v2")
const embCache=new Map<string,HTMLImageElement>();   // precarga: al redibujar el panel el escudo sale de caché sin parpadeo
const embFinal=new Map<string,string>();   // url pedida → url que SÍ carga (la real o, si falla, el escudo generado)
const embInFlight=new Map<string,Promise<string>>();   // evita descargas duplicadas cuando coinciden llamadas
/** Precarga y decodifica el escudo de `id`. Nunca rechaza: si la imagen real falla, resuelve con el escudo generado. */
function loadEmb(id:number):Promise<string>{
 const u=emblemUrl(id),h=embFinal.get(u);if(h)return Promise.resolve(h);
 const inflight=embInFlight.get(u);if(inflight)return inflight;
 const p=new Promise<string>(res=>{const im=new Image(),done=(f:string)=>{embFinal.set(u,f);embInFlight.delete(u);res(f)};
  im.decoding="async";
  im.onload=()=>{(im.decode?im.decode():Promise.resolve()).catch(()=>{}).then(()=>{embCache.set(u,im);done(u)})};
  im.onerror=()=>done(badgeUrl(lab(id)));
  im.src=u});
 embInFlight.set(u,p);
 return p}
const embUrl=(id:number)=>{const u=emblemUrl(id),f=embFinal.get(u);if(f)return f;if(!embCache.has(u)){const im=new Image();im.decoding="sync";im.src=u;embCache.set(u,im)}return u};
const fmtPop=(p:number)=>p>=1e6?`${(p/1e6).toFixed(1).replace(".",",")}M`:p>=1e3?`${Math.round(p/1e3)}mil`:String(p);
["/icons/poblacion.svg","/icons/castillo.svg"].forEach(s=>{const im=new Image();im.decoding="sync";im.src=s});
const vsChipsHtml=(e?:Empire)=>e?`<span class="vs-chip-row"><img class="vs-chip-ico vs-chip-ico-pop" src="/icons/poblacion.svg" alt="" decoding="sync">${fmtPop(e.pop)} <span class="vs-chip-gold">(x${empMult(e).toFixed(1)})</span></span><span class="vs-chip-row"><img class="vs-chip-ico" src="/icons/castillo.svg" alt="" decoding="sync">${e.m.size}</span>`:"";
const vsCards=(a:number|null,d:number|null,ra:number[],rb:number[],res?:"a"|"d",idle=false,pending=false,settledCount?:number)=>{
 const card=(id:number|null,rolls:number[],kind:"atk"|"def",role:string,win:boolean)=>{
  const e=id===null?undefined:G.E.get(id),m=e?empMult(e):0;
  const settled=settledCount===undefined?rolls:rolls.slice(0,settledCount);
  const sum=settled.reduce((u,v)=>u+v,0);
  const dice=[0,1,2].map(i=>{
    if(!rolls[i])return `<span class="die off"></span>`;
    const rolling=settledCount!==undefined&&i===rolls.length-1&&!res;
    const face=rolling?((rolls[i]+1)%6)+1:rolls[i];
    return `<span class="die${rolling?" roll":""}" data-v="${rolls[i]}" data-i="${i}">${dieFace(face)}</span>`;
  }).join("");
  return `<div class="vs-card ${kind}${id!==null?" locked":""}${kind==="def"&&pending?" pending":""}${res?(win?" win":" lose"):""}" id="vs-${kind}"><div class="vs-role">${role}</div>`+
   `<div class="vs-name">${id===null?"":`<img class="vs-emb" src="${embUrl(id)}" alt="" decoding="sync" width="32" height="32" data-n="${qa(lab(id))}" onerror="window.__embFb(this)">`}<div class="reel${id===null?(idle?" idle":" spinning"):""}"><b style="font-size:${nameFs(id===null?"":lab(id))}">${id===null?(idle?"Per sortejar":""):nm(lab(id))}</b></div></div>`+
   `<div class="vs-chips">${vsChipsHtml(e)}</div>`+
   `<div class="vs-dice">${dice}</div>`+`<div class="vs-sum"${settled.length&&e?"":' style="visibility:hidden"'}><span class="f">x ${m.toFixed(1)}</span><span class="r">${(sum*m).toFixed(1)}</span></div>`+`</div>`};
  return `<div class="versus"><div class="vs-side atk">${card(a,ra,"atk","",res==="a")}</div><img class="vs-mid" src="/icons/vs_icon.png" alt="VS"><div class="vs-side def">${card(d,rb,"def","",res==="d")}</div></div>`};
const slotAnims:{atk:Animation[];def:Animation[]}={atk:[],def:[]};
const slotEmbAnims:{atk:Animation|null;def:Animation|null}={atk:null,def:null};
interface SlotEls{card:HTMLElement|null;r:HTMLElement|null;b:HTMLElement|null;bAlt:HTMLElement|null;nb:Element|null;im:HTMLImageElement|null;cur:number;hasText:boolean}
const slotEls:{atk:SlotEls;def:SlotEls}={
 atk:{card:null,r:null,b:null,bAlt:null,nb:null,im:null,cur:0,hasText:false},
 def:{card:null,r:null,b:null,bAlt:null,nb:null,im:null,cur:0,hasText:false},
};
function cancelSlotAnims(kind:"atk"|"def"){
 const arr=slotAnims[kind];
 for(let i=0;i<arr.length;i++)arr[i].cancel();
 arr.length=0;
 slotEmbAnims[kind]?.cancel();
 slotEmbAnims[kind]=null;
}
function getSlotEls(kind:"atk"|"def"){
 const cur=slotEls[kind];
 if(cur.r?.isConnected&&cur.b?.isConnected&&cur.card?.isConnected)return cur;
 const card=document.getElementById(`vs-${kind}`);
 const r=card?.querySelector(".reel") as HTMLElement|null;
 const b=(r?.firstElementChild as HTMLElement|null)??null;
 let bAlt=(r?.querySelector(".reel-alt") as HTMLElement|null)??null;
 if(r&&b&&!bAlt){
  bAlt=document.createElement("b");
  bAlt.className="reel-alt";
  bAlt.setAttribute("aria-hidden","true");
  r.appendChild(bAlt);
 }
 const nb=card?.querySelector(".vs-name")??null;
 const im=(nb?.querySelector(".vs-emb") as HTMLImageElement|null)??null;
 cur.card=card;cur.r=r;cur.b=b;cur.bAlt=bAlt;cur.nb=nb;cur.im=im;cur.cur=0;cur.hasText=!!(b?.textContent);
 return cur;
}
/** Ruleta del nombre: tira vertical de dos nodos (saliente sube, entrante entra desde abajo) y rebote al fijarse. */
function slot(kind:"atk"|"def",id:number,last:boolean,stepMs=120,progress?:number){
 const els=getSlotEls(kind),{card,r,b,bAlt,nb}=els;if(!r||!b)return;
 if(bAlt)bAlt.style.opacity="0";
 if(card){const ch=card.querySelector(".vs-chips");if(ch)ch.innerHTML=last?vsChipsHtml(G.E.get(id)):""}
 sfx.slot(kind,last,progress);const raw=lab(id),text=nm(raw);
 const rm=reducedMotion();
 if(nb){let im=els.im;
  if(!im||!im.isConnected){const x=document.createElement("img");im=x;x.className="vs-emb";x.alt="";x.decoding="async";x.width=32;x.height=32;x.onerror=()=>(window as any).__embFb(x);nb.prepend(x);els.im=x}
  if(im.dataset.n!==raw)im.dataset.n=raw;
  if(im.style.visibility)im.style.visibility="";
  const nextSrc=embUrl(id);
  if(im.getAttribute("src")!==nextSrc)im.src=nextSrc;
  slotEmbAnims[kind]?.cancel();
  slotEmbAnims[kind]=null;
  im.classList.remove("swap","lock");
  if(!rm){
   if(last){
    im.classList.add("lock");
   }else if(typeof im.animate==="function"){
    const edur=Math.max(45,Math.min(180,Math.round(stepMs*0.85)));
    slotEmbAnims[kind]=im.animate([{transform:"scale(.86)",opacity:.4},{transform:"none",opacity:1}],{duration:edur,easing:"ease-out"});
   }else{
    im.classList.add("swap");
   }
  }
 }
 cancelSlotAnims(kind);
 r.classList.toggle("spinning",!last);r.classList.toggle("locked",last);card?.classList.toggle("locked",last);
 if(last||rm||!bAlt||typeof b.animate!=="function"){
  b.textContent=text;b.style.fontSize=nameFs(text);
  b.style.opacity="";b.style.transform="";b.classList.remove("tick");
  if(bAlt){bAlt.textContent="";bAlt.style.opacity="0";bAlt.style.transform=""}
  els.cur=0;els.hasText=true;
  if(!last&&!rm)b.classList.add("tick");
  return;
 }
 const outEl=els.cur===0?b:bAlt;
 const inEl=els.cur===0?bAlt:b;
 const hadPrev=els.hasText;
 inEl.textContent=text;
 inEl.style.fontSize=nameFs(text);
 inEl.style.opacity="1";
 inEl.style.transform="none";
 inEl.classList.remove("tick");
 outEl.classList.remove("tick");
 els.cur=els.cur===0?1:0;
 els.hasText=true;
 const dur=Math.max(45,Math.min(180,Math.round(stepMs*0.92)));
 const ease="cubic-bezier(.22,.9,.32,1)";
 if(hadPrev&&outEl.textContent){
  outEl.style.opacity="1";
  const aOut=outEl.animate([{transform:"translateY(0)",opacity:.85},{transform:"translateY(-48%)",opacity:0}],{duration:dur,easing:ease,fill:"forwards"});
  slotAnims[kind].push(aOut);
 }else{
  outEl.style.opacity="0";
 }
 const aIn=inEl.animate([{transform:"translateY(48%)",opacity:0},{transform:"translateY(0)",opacity:1}],{duration:dur,easing:ease,fill:"forwards"});
 slotAnims[kind].push(aIn);
}
const animateDice=(targetDie?:HTMLElement,tok=SIM.tok,durations?:number[],suspense=false)=>
  animateDiceUI({targetDie,getTok:()=>SIM.tok,tok,speed:SIM.speed,reducedMotion:reducedMotion(),durations,suspense});

const animateReroll=(side:BattleSide,newValue:number,dieIndex:number,tok=SIM.tok)=>
  animateRerollUI({side,newValue,dieIndex,getTok:()=>SIM.tok,tok,speed:SIM.speed,reducedMotion:reducedMotion()});
const nxt=()=>{setNext(true);return ""};   // el botón vive en #ctl (fuera del lienzo)


/**
 * Muestra el popup de conquista doble, lanza la moneda y espera a que termine la animación.
 * El popup se oculta antes de retornar.
 * Retorna la info de la conquista doble si salió cara y se pudo conquistar, o null en caso contrario.
 */
/* ---------- Conquesta d'imperi: SIEMPRE se conquista el imperio entero (batalla normal, doble y massacre) ---------- */
/** Traspasa TODO el imperio `lo` al ganador `w` (estado + datos para la animación de fusión). No pinta. */
function absorb(w: number, lo: number): FusionJob {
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
function runFusion(w: number, lo: number) {
  const job = absorb(w, lo);
  job.kept.forEach(paint); refreshBorders(); setBattleFocus({ atk: w, def: lo, outline: false });
  sfx.fusion(1900 / SIM.speed);
  fusion = playFusion(ctx, job);
  return fusion;
}

/* ---------- Massacre: victoria por más del doble → el ganador absorbe también a su vecino más débil ---------- */
let massT=0;
function hideMassacre(now = false){clearTimeout(massT);const leave=reducedMotion()?0:delayMs(300,SIM.speed);document.querySelectorAll('#massacre:not(.leaving)').forEach(e=>{if(now||leave<=0){e.remove();return}e.classList.add('leaving');setTimeout(()=>e.remove(),leave)})}
/** Alerta de massacre FLOTANTE sobre la barra del HUD (no dentro del panel). ms = autocierre (0 = hasta hideMassacre). */
function showMassacre(w: number, t: number, ms = 0) {
  hideMassacre(true);
  sfxX.massacre();
  const e = document.createElement('div'); e.id = 'massacre'; e.className = 'vs-massacre';
  e.innerHTML = `💥 <b>Massacre!</b> ${escH(lab(w))} absorbeix també ${escH(lab(t))}`;
  document.getElementById('frame')!.appendChild(e);
  if (ms > 0) massT = window.setTimeout(hideMassacre, ms / SIM.speed);
}
function pulseBorder(w: number) {
  const d = arcs.filter(a => a.b === null ? owner(a.a) === w : (owner(a.a) === w && owner(a.b) !== w) || (owner(a.b) === w && owner(a.a) !== w)).map(a => a.d).join("");
  if (d) flashLine(d, col(w), true);
}
function smartFrameAfter(w: number) {
  const emp = G.E.get(w);
  if (emp && G.S.size > 0 && emp.m.size / G.S.size >= 0.45) return;
  frame([...G.S]);
}
async function massacreFusion(w: number, t: number, tok: number) {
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
  clearBattleFocus(); smartFrameAfter(w); scheduleSync(); refreshFront(); saveSimState();
}

/* ---------- Conquesta doble ---------- */
function neighborMunis(id: number): number[] {
  const e = G.E.get(id);
  if (!e) return [];
  const l: number[] = [];
  e.m.forEach(i => M[i][6].forEach(j => {
   if (G.S.has(j) && G.ow[j] !== id) l.push(j);
  }));
  return l;
}
$("#sc").innerHTML='<option value="">Tota Catalunya</option>'+Object.keys(byC).sort((a,b)=>a.localeCompare(b,"ca")).map(c=>`<option>${c}</option>`).join("");
$("#sc-libre").innerHTML=M.map((m,i)=>`<option value="${i}">${m[0]}</option>`).join("");
$("#bl-aleatori").onclick=()=>{const sel=$<HTMLSelectElement>("#sc-libre");sel.value=String(Math.floor(Math.random()*M.length));};
$("#bl").onclick=()=>{const v=$<HTMLSelectElement>("#sc-libre").value;startLibre(v?+v:undefined);};
$("#blc").onclick=()=>continueLibre();
$("#bs").onclick=()=>startSim("m");
$("#bsc").onclick=()=>startSim("c");
$("#bc").onclick=()=>continueSim("m");
$("#bcc").onclick=()=>continueSim("c");
if(DEV_TOOLS){
try{$<HTMLInputElement>("#ep").value=localStorage.getItem("cc_ep")||""}catch(e){}
try{$<HTMLInputElement>("#epc").value=localStorage.getItem("cc_epc")||""}catch(e){}}
/* ---------- Importar / exportar partida (JSON) ---------- */
function toast(t:string){const e=document.createElement("div");e.className="toast";e.textContent=t;document.body.appendChild(e);setTimeout(()=>e.remove(),2600)}
/* Format de fitxer SIMPLE (versio 2): només cal llistar els imperis. Els municipis que no hi surten són independents. */
const byName=new Map<string,number>(),byCodi=new Map<string,number>();
M.forEach((m,i)=>{byName.set(m[0].trim().toLowerCase(),i);byCodi.set(String(m[7]),i)});
function muniIdx(x:any):number{
 const k=String(x??"").trim(),i=byCodi.get(k)??byName.get(k.toLowerCase());
 if(i===undefined)throw new Error((UM=="c"?"Comarca desconeguda: ":"Municipi desconegut: ")+k);return i}
function exportSim(kind:UMode=UM){const M=kind=="c"?buildCom().M:MM,U=kind=="c"?"comarques":"municipis";
  const key=kind=="c"?"cc_simc_state":"cc_sim_state";
  if(!hasSave(localStorage,key)){toast("No hi ha cap partida per exportar");return}
  const st=readSave(localStorage,key,M.length,"sim");
  if(!st){toast("La partida guardada no és vàlida; es descarta");return}
 const imperis=(st.E as [number,{m:number[];pop:number}][])
  .filter(([id,e])=>e.m.length>1||e.pop!==M[id][2])
  .map(([id,e])=>({capital:M[id][0],habitants:e.pop,[U]:[id,...e.m.filter(i=>i!==id)].map(i=>M[i][0])}));
 const J=(v:any)=>JSON.stringify(v);
 const txt=`{\n  "joc": "conquesta-catalunya",\n  "versio": 2,\n  "unitat": ${J(U)},\n  "ajuda": "Edita la llista d'imperis. Els ${U} que no surten aquí són independents. 'habitants' és opcional (si no hi és, es suma la població dels ${U}).",\n  "llavor": ${J(st.seed)},\n  "comarca": ${J(st.c||"")},\n  "episodi": ${J(Math.max(1,parseInt(st.ep)||1)+Math.floor(st.round/3))},\n  "batalla": ${J(st.round)},\n  "imperis": [\n${imperis.map(x=>"    "+J(x)).join(",\n")}\n  ]\n}\n`;
 const blob=new Blob([txt],{type:"application/json"});
 const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="conquesta-catalunya-"+(kind=="c"?"comarques-":"")+st.seed+"-batalla-"+st.round+".json";
 document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1500);toast("Partida exportada")}
/* Converteix qualsevol format acceptat (simple v2, antic intern o 'conquestcat-simulation') a l'estat intern. */
function parseSim(j:any):any{
 if(!j||typeof j!=="object")throw new Error("bad");
 if(j.unitat&&j.unitat!==UL().pl)throw new Error("Aquest fitxer és de "+j.unitat+", no de "+UL().pl);
 if(Array.isArray(j.E)&&Array.isArray(j.S)){if(!validState(j,M.length))throw new Error("bad");return j}
 let raw:{cap:any;pop?:any;m:any[]}[];
 const fac=j.game?.save?.engine?.factions;
 if(Array.isArray(fac))raw=fac.filter((f:any)=>f?.territories?.length).map((f:any)=>({cap:f.capitalId,pop:f.population,m:f.territories}));
 else if(Array.isArray(j.imperis))raw=j.imperis.map((x:any)=>({cap:x.capital,pop:x.habitants,m:x.municipis??x.comarques}));
 else throw new Error("bad");
 const c=UM=="c"?"":typeof j.comarca==="string"&&byC[j.comarca]?j.comarca:"";
 const S=c?byC[c]:M.map((_,i)=>i),inS=new Set<number>(S);
 const ow:Record<number,number>={},E:[number,{m:number[];pop:number}][]=[];
 for(const x of raw){
  if(!Array.isArray(x.m)||!x.m.length)throw new Error("Imperi sense "+UL().pl);
  const m=[...new Set(x.m.map(muniIdx))] as number[];
  for(const i of m){
   if(!inS.has(i))throw new Error(M[i][0]+" no és dins l'àmbit ("+(c||"Catalunya")+")");
   if(i in ow)throw new Error(M[i][0]+" surt en dos imperis");}
  let cap=x.cap!=null&&x.cap!==""?muniIdx(x.cap):m[0];if(!m.includes(cap))cap=m[0];
  const sum=m.reduce((t,i)=>t+M[i][2],0),h=Number(x.pop);
  m.forEach(i=>{ow[i]=cap});E.push([cap,{m,pop:Number.isFinite(h)&&h>0?Math.round(h):sum}]);}
 const seen=new Set(Object.keys(ow).map(Number));
 S.forEach(i=>{if(!seen.has(i)){ow[i]=i;E.push([i,{m:[i],pop:M[i][2]}])}});
 const seed=Number.isFinite(+j.llavor)&&j.llavor!==null&&j.llavor!==""?+j.llavor:Math.floor(Math.random()*1e9);
 const round=Number.isInteger(j.batalla)&&j.batalla>=0?j.batalla:Number.isInteger(j.game?.save?.battles)?j.game.save.battles:0;
 const cur=parseInt(j.episodi),ep=cur>0?String(Math.max(1,cur-Math.floor(round/3))):"";
 return {seed,ep,c,round,S,ow,E}}
$("#bx").onclick=()=>exportSim("m");
$("#bxc").onclick=()=>exportSim("c");
$("#bic").onclick=()=>$<HTMLInputElement>("#fic").click();
$("#bi").onclick=()=>$<HTMLInputElement>("#fi").click();
const onImport=(kind:UMode)=>async(e:Event)=>{
 const inp=e.target as HTMLInputElement,f=inp.files?.[0];inp.value="";if(!f)return;
 try{useUnits(kind);const st=parseSim(JSON.parse(await f.text()));if(!validState(st,M.length))throw new Error("bad");
  const c=kind=="c"?"":typeof st.c==="string"&&byC[st.c]?st.c:"";
  const key=kind=="c"?"cc_simc_state":"cc_sim_state";if(!writeSave(localStorage,key,makeSave({seed:st.seed,ep:String(st.ep||"").slice(0,4),c,round:st.round,S:st.S,ow:st.ow,E:st.E},"sim"))){toast("No s'ha pogut desar la partida importada");return}
  if(kind=="m")$<HTMLSelectElement>("#sc").value=c;$("#note").innerHTML="";toast("Partida importada");continueSim(kind)}
 catch(x:any){useUnits("m");toast(x?.message&&x.message!=="bad"?x.message:"El fitxer no és una partida vàlida")}};
$<HTMLInputElement>("#fi").onchange=onImport("m");
$<HTMLInputElement>("#fic").onchange=onImport("c");
syncContinue();
function startSim(kind:UMode="m"){libreDef=null;lastWasDouble=false;useUnits(kind);
 snapDraw=snapBat=null;leaderId=null;setRedo();
 closeAll();setHookPending(true);colIdx.clear();resetFusion();
 clearBattleFocus();
 const c=kind=="c"?"":$<HTMLSelectElement>("#sc").value;
 const si=$<HTMLInputElement>(kind=="c"?"#seedc":"#seed").value.trim();
 simSeed=si? (+si >>> 0) || hs(si) : Math.floor(Math.random()*1e9);
 simRng=rng(simSeed);
 simEp=DEV_TOOLS?$<HTMLInputElement>(kind=="c"?"#epc":"#ep").value.trim().slice(0,4):"";try{localStorage.setItem(kind=="c"?"cc_epc":"cc_ep",simEp)}catch(e){}
 const S=new Set<number>(c?byC[c]:M.map((_,i)=>i));
 SIM.tok++;stopCam();P.forEach(p=>{p.setAttribute("class","");p.style.cssText=""});
 setGame(newGame("s",{S}));
 P.forEach((p,i)=>{if(!S.has(i)){p.style.fill="#17212f";p.style.stroke="#243049"}});
 S.forEach(i=>{G.ow[i]=i;G.E.set(i,{m:new Set([i]),pop:M[i][2]});paint(i)});
 setRankPrev(new Map([...G.E.keys()].map(id=>[id,{pos:-1,size:1}])));
 refreshBorders();
 
 hideMenu(true);frame([...G.S],0);renderCtl();setHud();msg(vsCards(null,null,[],[],undefined,true)+`<div class="vs-round">Llesta · <b>${G.E.size}</b> imperis · llavor ${simSeed}</div>`+nxt());

 scheduleSync();saveSimState();}
function saveLibreFromState(){const ok=writeSave(localStorage,LIBRE_KEY,makeSave({seed:simSeed,ep:simEp,c:scope(),round:G.round,S:[...G.S],ow:G.ow,E:[...G.E.entries()].map(([id,e])=>[id,{m:[...e.m],pop:e.pop}] as SavedEmpire),lives:G.lives,playerId:G.playerId},"libre"));if(!ok)console.warn("No s'ha pogut desar la partida lliure")}
function saveSimState(){if(G.mode==="l"){libreRuntime.patchState({lives:G.lives??0,over:G.libreOver??false},{save:true});return}const ok=writeSave(localStorage,SK(),makeSave({seed:simSeed,ep:simEp,c:scope(),round:G.round,S:[...G.S],ow:G.ow,E:[...G.E.entries()].map(([id,e])=>[id,{m:[...e.m],pop:e.pop}] as SavedEmpire)},"sim"));if(!ok)console.warn("No s'ha pogut desar la partida")}
function continueSim(kind:UMode="m"){libreDef=null;lastWasDouble=false;snapDraw=snapBat=null;leaderId=null;setRedo();closeAll();setHookPending(false);colIdx.clear();setRankPrev(null);const key=kind=="c"?"cc_simc_state":"cc_sim_state";const limit=kind=="c"?(COM?.M.length??buildCom().M.length):MM.length;const st=readSave(localStorage,key,limit,"sim");if(!st){toast("Partida guardada no vàlida; comença una partida nova");return}useUnits(kind);resetFusion();clearBattleFocus();simSeed=st.seed;simEp=String(st.ep||"");simRng=rng(simSeed);SIM.tok++;stopCam();P.forEach(p=>{p.setAttribute("class","");p.style.cssText=""});const r=restoreState(st);const S=r.S;setGame(newGame("s",{S,round:st.round}));G.ow=r.ow;G.E=r.E;P.forEach((p,i)=>{if(!S.has(i)){p.style.fill="#17212f";p.style.stroke="#243049"}});G.E.forEach((e,id)=>e.m.forEach(i=>{G.ow[i]=id}));G.E.forEach((e,id)=>e.m.forEach(i=>paint(i)));fixColors();refreshBorders();scheduleSync();hideMenu(true);frame([...G.S],0);if(G.E.size<=1)fin();else{renderCtl();setHud();msg(vsCards(null,null,[],[],undefined,true)+`<div class="vs-round">Simulació restaurada · <b>${G.E.size}</b> imperis · batalla ${G.round+1}</div>`+nxt())}}
function startLibre(muniId?:number){
  useUnits("m");snapDraw=snapBat=null;leaderId=null;setRedo();closeAll();setHookPending(false);colIdx.clear();resetFusion();clearBattleFocus();libreDef=null;
  const si=Math.floor(Math.random()*1e9);simSeed=si;simRng=rng(simSeed);simEp="";SIM.tok++;stopCam();P.forEach(p=>{p.setAttribute("class","");p.style.cssText=""});
  const id=muniId!==undefined?muniId:Math.floor(Math.random()*M.length);
  libre.start(id);
  P.forEach((p,i)=>{paint(i);});
  fixColors();refreshBorders();scheduleSync();
  
  hideMenu(true);frame([...G.S],0);renderCtl();setHud();renderLibreTargets();reframeLibre(650);
  try{localStorage.removeItem(LIBRE_KEY)}catch(e){}
}
function continueLibre(){
  libreDef=null;snapDraw=snapBat=null;leaderId=null;setRedo();closeAll();setHookPending(false);colIdx.clear();resetFusion();clearBattleFocus();
  const result=libre.continueResult();
  if(result.status==="missing"||result.status==="invalid"){toast("Partida lliure no vàlida; comença una partida nova");return}
  useUnits("m");
  simSeed=result.seed;simEp=result.ep;simRng=rng(simSeed);
  SIM.tok++;stopCam();P.forEach(p=>{p.setAttribute("class","");p.style.cssText=""});
  P.forEach((p,i)=>{if(!G.S.has(i)){p.style.fill="#17212f";p.style.stroke="#243049"}});
  G.E.forEach((e,id)=>e.m.forEach(i=>paint(i)));
  fixColors();refreshBorders();scheduleSync();
  
  hideMenu(true);frame([...G.S],0);renderCtl();setHud();renderLibreTargets();
  if(result.status==="victory"){showLibreVictory();return}
  if(result.status==="gameOver"){showLibreGameOver();return}
  reframeLibre(650);
}
function renderLibreTargets(){let confirmHtml="";if(libreDef!==null){confirmHtml=`<button class="g libre-confirm-btn" id="libre-confirm">Confirmar atac</button>`}msg(vsCards(G.playerId??-1,libreDef??null,[],[],undefined,true,libreDef!==null)+confirmHtml);if(G.mode==="l"&&G.playerId!=null)setBattleFocus({atk:G.playerId,def:null,cands:new Set(getAttackableNeighbors(G, i=>M[i][6], G.playerId)),outline:true});updateDefSel()}
function reframeLibre(ms=500){const ids=libreFollowIds(G, i=>M[i][6]);if(!ids.length)return;setLastIds(ids);setBattleFocus({atk:G.playerId!,def:null,cands:new Set(getAttackableNeighbors(G, i=>M[i][6], G.playerId!)),outline:true});frame(ids,ms)}
function updateDefSel(){highlightGroup.querySelectorAll('[data-def-sel="1"]').forEach(el=>el.remove());if(libreDef===null)return;const id=libreDef;const d=arcs.filter(a=>a.b===null?owner(a.a)===id:(owner(a.a)===id&&owner(a.b)!==id)||(owner(a.b)===id&&owner(a.a)!==id)).map(a=>a.d).join("");if(!d)return;const NS_="http://www.w3.org/2000/svg";const cid="hlc-def-"+id;const cp=document.createElementNS(NS_,"clipPath");cp.setAttribute("id",cid);(G.E.get(id)?.m||new Set<number>([id])).forEach(i=>{const q=document.createElementNS(NS_,"path");q.setAttribute("d",M[i][3]);cp.appendChild(q)});const gp=document.createElementNS(NS_,"g");gp.setAttribute("clip-path",`url(#${cid})`);highlightGroup.appendChild(cp);highlightGroup.appendChild(gp);const p=document.createElementNS(NS_,"path");p.setAttribute("d",d);p.setAttribute("data-def-sel","1");p.style.fill="none";p.style.stroke="#fff";p.style.strokeWidth="2px";p.style.filter="drop-shadow(0 0 4px #fff)";p.style.transition="none";p.setAttribute("vector-effect","non-scaling-stroke");p.setAttribute("stroke-linecap","round");p.setAttribute("stroke-linejoin","round");p.classList.add("def-sel-highlight");gp.appendChild(p)}
function confirmarAtaqueLibre(){if(libreGuard())return;const atk=G.playerId??-1;const def=libreDef;if(atk<0||def==null)return;const cands=getAttackableNeighbors(G, i=>M[i][6], atk);if(!cands.includes(def)){libreDef=null;renderLibreTargets();return}battle(atk,def)}
function battleLibreResult(w:number, lo:number){
  const input={
    playerId:G.playerId??-1,
    winner:w,
    loser:lo,
    empireCountAfter:G.E.size,
    playerExistsAfter:G.playerId!=null?G.E.has(G.playerId):false,
    lives:G.lives??0,
    alreadyOver:G.libreOver??false,
  };
  const effect=libre.applyBattleResult(input);
  switch(effect){
    case"alreadyOver":showLibreGameOver();return;
    case"victory":showLibreVictory();return;
    case"win":reframeLibre(650);renderLibreTargets();return;
    case"lose":setHud();reframeLibre(650);renderLibreTargets();return;
    case"gameOver":setHud();showLibreGameOver();return;
    case"uninvolved":reframeLibre(650);renderLibreTargets();return;
    case"invalid":
      console.error("Decisió de batalla lliure no vàlida", input);
      toast("Estat de batalla no vàlid; recarrega la partida");
      return;
  }
}
function battleLibre(def:number){if(libreGuard())return;const atk=G.playerId??-1;if(atk<0)return;battle(atk,def)}
function showLibreGameOver(){setNext(false);closeAll();frame([...G.S],1400);const m=G.playerId!==null?lab(G.playerId!):"";msg(`<div class="vs-end"><b>💀 Game Over</b><br>${m} ha estat conquerit.<br><button id="libre-again">🔄 Tornar a jugar</button><button class="g" id="libre-menu">🏠 Menú</button></div>`);hideSimNav();}
function showLibreVictory(){setNext(false);closeAll();frame([...G.S],1400);const m=G.playerId!==null?lab(G.playerId!):"";msg(`<div class="vs-end"><b>🏆 Victoria!</b><br>${m} ha conquerit tots els ${G.S.size} ${UL().pl}.<br><button id="libre-again">🔄 Tornar a jugar</button><button class="g" id="libre-menu">🏠 Menú</button></div>`);hideSimNav();confetti();}
function spin(c:number[],fin:number,cls:string,cb:()=>void){const kind:"atk"|"def"=cls==="rl"?"atk":"def";
 // Atacantes: c son CLAVES de imperio (se usan tal cual; G.ow[clave] puede apuntar a otro imperio si le quitaron el municipio fundador).
 // Defensores: c son municipios → imperio dueño. Se ilumina la frontera EXTERIOR de todo el imperio (renderHighlights).
 const emp=(i:number)=>kind==="atk"?i:G.ow[i];
 // Secuencia del sorteo (de imperios, no de municipios: dos fronteras del mismo imperio mostrarían el mismo nombre).
 // Se construye de atrás adelante desde el resultado final: dos slots consecutivos nunca son el mismo (a,b,a,c,a,c ✔ · a,b,c,c,c ✖).
  const fe=emp(fin),pool=[...new Set([...c.map(emp),fe])];
  const n=pool.length>1?(kind==="atk"?(pool.length>=6?21:18):14):1;
  const seq:number[]=new Array(n);
  seq[n-1]=fe;for(let k=n-2;k>=0;k--){const o=pool.filter(x=>x!==seq[k+1]);seq[k]=o[Math.floor(Math.random()*o.length)]}
   const stepDelay=(step:number)=>{
    const span=Math.max(1,n-2),t=Math.min(1,step/span);
    // Empieza rápido ("trrrrrr") y desacelera de forma más lenta y progresiva, sin pausa al final.
    const eased = Math.pow(t, 2.8);

    return kind === "atk"
      ? 24 + eased * 300
      : 26 + eased * 320;
   };
  const tok=SIM.tok;
  const run=()=>{
   if(tok!==SIM.tok)return;
   sfx.slotReset();
   if(reducedMotion()||n===1){
    const last=seq[n-1];
    spinFocus(kind,last);
    slot(kind,last,true,0,1);
    T(cb,0);
    return;
   }
   let k=0,nextAt=performance.now();
   const tick=(now:number)=>{
    if(tok!==SIM.tok)return;
    if(now>=nextAt){
     const e=seq[k],nextMs=k<n-1?stepDelay(k):0,progress=n>1?k/(n-1):1;
     spinFocus(kind,e);
     k++;
     slot(kind,e,k===n,nextMs,progress);
     if(k<n){
      nextAt=Math.max(now+16,nextAt+delayMs(nextMs,SIM.speed));
     }else{
      T(cb,450);
      return;
     }
    }
    requestAnimationFrame(tick);
   };
   requestAnimationFrame(tick);
  };
  // Precarga (y decodifica) todos los escudos del sorteo antes de empezar: así salen a la vez que el nombre, sin parpadeo ni errores.
  // Si ya están todos cacheados se arranca al instante sin crear temporizadores extra.
  // Con movimiento reducido se omite la precarga para no retrasar el sorteo.
  const uniq=[...new Set(seq)];
  const missing=reducedMotion()?[]:uniq.filter(id=>!embFinal.has(emblemUrl(id)));
  if(!missing.length){run();return}
  let done=false;
  const finish=()=>{if(done)return;done=true;clearTimeout(timer);run()};
  const timer=setTimeout(finish,delayMs(1500,SIM.speed));
  Promise.all(missing.map(loadEmb)).then(finish)}
let loopSeq=0;
function loop(fx?:{a:number,d:number},announced=false){
  if(libreGuard())return;
  setNext(false);closeAll();
  const pn=$("#pn");clearTimeout(pnT);pn.classList.remove("leave","enter");
  pn.innerHTML=vsCards(null,null,[],[]);
 if(G.E.size<=1)return fin();
 const seq=++loopSeq,tok=SIM.tok;
 if(TT.on&&!announced&&!hookPending&&G.round%3>0){   // la primera batalla no lleva rótulo
  showBattleBanner(G.round%3===1?2:3).then(()=>{if(seq===loopSeq&&tok===SIM.tok)loop(fx,true)});return}
 snapDraw=takeSnap();snapBat=null;setRedo();
 clearBattleFocus();
 const fr=new Map<number,number[]>();G.E.forEach((e,id)=>{const l=neighborMunis(id);if(l.length)fr.set(id,l)});
 const ids=[...fr.keys()];if(!ids.length)return fin();
 refreshBorders();
 setHud();
 if (!fx && G.round % 3 === 0) {
    doblePos = Math.floor(simRng() * 3);
  }
  dobleConquista = (G.round % 3 === doblePos);
  const a=fx&&fr.has(fx.a)?fx.a:ids[Math.floor(simRng()*ids.length)];
 // Precarga anticipada de los escudos candidatos del defensor en segundo plano durante el sorteo del atacante y el zoom.
 if(!reducedMotion()){const pre=new Set<number>(fr.get(a)!.map(j=>G.ow[j]!));pre.forEach(id=>{if(!embFinal.has(emblemUrl(id)))loadEmb(id)})}
 msg(vsCards(null,null,[],[]));
 if(hookPending){setHookPending(false);showHook(scope()||"Catalunya",UL().pl)}
 spin(ids,a,"rl",()=>{setBattleFocus({atk:a,cands:fr.get(a)!.map(j=>G.ow[j]!)});const tokA=SIM.tok;frame([...G.E.get(a)!.m,...fr.get(a)!],550);msg(vsCards(a,null,[],[]));
  const l=fr.get(a)!,d=fx&&l.includes(fx.d)?fx.d:l[Math.floor(simRng()*l.length)];
  if(tokA!==SIM.tok)return;
  spin(l,d,"rd",()=>{setBattleFocus({atk:a,def:G.ow[d]});const tok=SIM.tok;frame([...G.E.get(a)!.m,...G.E.get(G.ow[d])!.m],450).then(camIdle).then(()=>{if(tok===SIM.tok)battle(a,G.ow[d])})})})}
function battle(a:number,d:number){const tok=SIM.tok;snapBat=takeSnap();snapBat.a=a;snapBat.d=d;setRedo();rerollSide={atk:false,def:false};if(G.mode==="l")dobleConquista=false;G.round++;showContact(a,d);const A=G.E.get(a)!,B=G.E.get(d)!,mu=empMult;
  const am=mu(A),dm=mu(B);const {ra,rb}=rollBattleDice(am,dm,simRng);
  let ta=0,tb=0;
  const step=async(k:number)=>{
    if(tok!==SIM.tok)return;
    if(k<3){
      const prevDiff=Math.abs(ta*am-tb*dm);
      const suspense=k===2&&prevDiff<=4;
      ta+=ra[k];tb+=rb[k];
      contactLevel(k);
      // Muestra el dado k girando sin revelar aún su valor en vs-sum / vs-bar
      msg(vsCards(a,d,ra.slice(0,k+1),rb.slice(0,k+1),undefined,false,false,k));
      await animateDice(undefined,tok,undefined,suspense);
      if(tok!==SIM.tok)return;
      // Al fijarse el dado, actualiza vs-sum y vs-bar
      msg(vsCards(a,d,ra.slice(0,k+1),rb.slice(0,k+1)));
      if(k===2){
        const side=shouldReroll(A.pop,B.pop,ta,tb,am,dm);
        if(side){
          rerollSide[side]=true;
          const rolls=side==="atk"?ra:rb;
          // Si el relanzamiento dejara empate, se vuelve a tirar (no hay empates).
          const other=side==="atk"?tb*dm:ta*am,mult=side==="atk"?am:dm;
          let tirada:number[],res:ReturnType<typeof applyReroll>;
          do{tirada=[...rolls];res=applyReroll(tirada,simRng)}while(Math.round(tirada.reduce((u,v)=>u+v,0)*mult*10)===Math.round(other*10));
          rolls.splice(0,rolls.length,...tirada);
          const {minIdx,newValue,improved}=res;
          await animateReroll(side,newValue,minIdx,tok);
          if(tok!==SIM.tok)return;
          if(improved){
            if(side==="atk"){ta=ra.reduce((u,v)=>u+v,0)}
            else{tb=rb.reduce((u,v)=>u+v,0)}
            msg(vsCards(a,d,ra,rb));
          }
          await pause(500,SIM.speed,reducedMotion(),0);
          if(tok!==SIM.tok)return;
          const sa=ta*am,sb=tb*dm;
          resolveBattle(sa>sb);
          return;
        }
        const diff=Math.abs(ta*am-tb*dm);
        await pause(diff<=2?350:200,SIM.speed,reducedMotion(),0);
        if(tok!==SIM.tok)return;
        step(3);
        return;
      }
      await pause(180,SIM.speed,reducedMotion(),0);
      if(tok!==SIM.tok)return;
      step(k+1);
    }else{
      const sa=ta*am,sb=tb*dm;
      resolveBattle(sa>sb);
    }
  };
  const resolveBattle=(win:boolean)=>{
    if(tok!==SIM.tok)return;
    const w=win?a:d,lo=win?d:a;
    G.last=vsCards(a,d,ra,rb,win?"a":"d");lastWasDouble=false;msg(G.last);sfx.winner();contactBurst();
const massacre=isMassacre(ta*am,tb*dm);
      if(massacre){flashLine(contactD(a,d),"#da121a",true);shake()}
    if(G.mode==="l"){libreDef=null;highlightGroup.querySelectorAll('[data-def-sel="1"]').forEach(el=>el.remove())}
    const fu=(win||G.mode!=="l")?runFusion(w,lo):{done:Promise.resolve()};
    T(async()=>{const tok=SIM.tok;await fu.done;if(tok!==SIM.tok)return;if(G.mode==="l"){battleLibreResult(w,lo);return}clearBattleFocus();if(!dobleConquista){frame([...G.S]);}scheduleSync();refreshFront();saveSimState();let extra="";if(massacre){const t=weakest(neighEmpires(w),G.E);if(t!==null){await massacreFusion(w,t,tok);if(tok!==SIM.tok)return}}if(dobleConquista){dobleConquista=false;const defMunis=[...new Set(neighborMunis(w))];if(defMunis.length){const cam=frame(defMunis,650);const pres=runDoble(w,tok,true);await Promise.all([cam,pres]);if(tok!==SIM.tok)return}else{await runDoble(w,tok,false);if(tok!==SIM.tok)return}}afterBattle(extra)},reducedMotion()?0:delayMs(2000,SIM.speed));
  };
  step(0);
}

/* ---------- Massacre: destello rojo en la frontera + temblor de cámara ---------- */
initEffects(svg);
function contactD(a:number,d:number){return arcs.filter(x=>x.b!==null&&((owner(x.a)===a&&owner(x.b)===d)||(owner(x.a)===d&&owner(x.b)===a))).map(x=>x.d).join("")}

/* ---------- Repetir sorteig / batalla (botones fuera del lienzo, no salen en la grabación) ---------- */
interface Snap{E:[number,{m:number[];pop:number}][];ow:Record<number,number>;round:number;last:string;doblePos:number;dobleConquista:boolean;rank:Map<number,{pos:number,size:number}>|null;col:[number,number][];a?:number;d?:number}
let snapDraw:Snap|null=null,snapBat:Snap|null=null,leaderId:number|null=null;
function takeSnap():Snap{return{E:[...G.E.entries()].map(([id,e])=>[id,{m:[...e.m],pop:e.pop}] as [number,{m:number[];pop:number}]),ow:{...G.ow},round:G.round,last:G.last,doblePos,dobleConquista,rank:rankPrev?new Map(rankPrev):null,col:[...colIdx.entries()]}}
function setRedo(){const d=document.getElementById("rd-draw") as HTMLButtonElement|null,b=document.getElementById("rd-bat") as HTMLButtonElement|null;if(d)d.disabled=!snapDraw;if(b)b.disabled=!snapBat}
/** Vuelve al estado guardado y corta cualquier animación en curso. El RNG NO se rebobina: al repetir sale un resultado distinto. */
function restoreSnap(sn:Snap){
 SIM.tok++;stopCam();fusion?.cancel();resetFusion();
 hideDoblePopup();closeAll();hideMassacre();setNext(false);clearBattleFocus();clearFlashes();
 P.forEach(p=>p.classList.remove("pop","dim"));
 G.E=new Map(sn.E.map(([id,e])=>[id,{m:new Set(e.m),pop:e.pop}] as [number,Empire]));G.ow={...sn.ow};G.round=sn.round;G.last=sn.last;lastWasDouble=false;G.over=0;
 doblePos=sn.doblePos;dobleConquista=sn.dobleConquista;setRankPrev(sn.rank?new Map(sn.rank):null);
 colIdx.clear();sn.col.forEach(([k,v])=>colIdx.set(k,v));
 G.E.forEach(e=>e.m.forEach(paint));refreshFront();
 leaderId=rankList()[0]?.id??null;
 msg("");renderCtl();setHud();frame([...G.S],400);scheduleSync();saveSimState();setRedo()}
/** Cambio de líder (por nº de municipios): suena un aviso propio. */
function checkLeader(){const L=rankList()[0]?.id??null;if(leaderId!==null&&L!==null&&L!==leaderId)sfxX.leader();leaderId=L}

 function afterBattle(extra:string){if(G.mode==="l")return;checkLeader();
  if(G.E.size<=1){fin();return}
  if(G.round%3===0){msg("");showRank(emblemUrl,lab);setNext(true);return}
  nxt();
  if(extra){const pn=$("#pn");pn.insertAdjacentHTML("beforeend",extra)}}
const closeAll=()=>{closeRank();hideMassacre()};
function fin(){if(libreGuard())return;sfx.final();closeAll();G.over=1;clearBattleFocus();frame([...G.S],1400);confetti();hideSimNav();setNext(false);const t=[...G.E.entries()].sort((x,y)=>y[1].m.size-x[1].m.size)[0],c=scope()||"Catalunya";
 G.txt=`Conquesta Catalunya 🎰 Simulació${UM=="c"?" de comarques":""} (${c})\n🏆 ${M[t[0]][0]} domina ${t[1].m.size} de ${G.S.size} ${UL().pl} en ${G.round} batalles`;
 try{localStorage.removeItem(SK());localStorage.setItem(UM=="c"?"cc_simc":"cc_sim",JSON.stringify({seed:simSeed,c,winner:M[t[0]][0],size:t[1].m.size,total:G.S.size,rounds:G.round}))}catch(e){}
 msg((G.last||"")+`<div class="vs-end"><b>🏆 ${G.E.size>1?"Major imperi:":"Conquesta "+c+"!"} ${M[t[0]][0]}</b><br>${G.txt.split("\n")[1]}<br><button id="sh">📤 Comparteix</button><button id="again">🔄 Una altra vegada</button><button class="g" id="mn">🏠 Menú</button></div>`,lastWasDouble)}
initDoble({M:()=>M,rng:()=>simRng(),stopPanelTimer:()=>clearTimeout(pnT),markDouble:()=>{lastWasDouble=true},
 msg,lab,embUrl,loadEmb,setBattleFocus,clearBattleFocus,spinFocus,spinMuniFocus,neighEmpires,neighborMunis,runFusion,pulseBorder,scheduleSync,refreshFront,saveSimState});
if(DEV_TOOLS){watchFrames();initCredits(MM,toast)}
fitAll();msg("");booted=true;
/* Altura de los controles ? CSS (centra el lienzo TikTok en la pantalla) */
if(typeof ResizeObserver!=="undefined"){const ctl=$("#ctl");let lastCtlH=-1;const setH=()=>{const h=Math.round(ctl.getBoundingClientRect().height);if(h===lastCtlH)return;lastCtlH=h;document.documentElement.style.setProperty("--ctl-h",h+"px")};new ResizeObserver(setH).observe(ctl);setH()}
/* Modo TikTok: sin botón «Siguiente batalla»; un toque corto sobre el lienzo avanza (los arrastres de cámara no cuentan) */
{const fr=$("#frame");let dn:{x:number,y:number,t:number}|null=null;
 fr.addEventListener("pointerdown",e=>{dn={x:e.clientX,y:e.clientY,t:performance.now()}},true);
 fr.addEventListener("pointerup",e=>{const s=dn;dn=null;const b=document.body.classList;
  if(!s||!waitNext||!b.contains("tiktok")||!b.contains("sim")||b.contains("tt-prev"))return;
  if(Math.hypot(e.clientX-s.x,e.clientY-s.y)>12||performance.now()-s.t>500)return;
  if((e.target as HTMLElement).closest("button"))return;
  loop()},true)}