import { loadProvincias, provincias, watchTexts } from "./provincias";
import { initFlags, syncFlags } from "./flags";
import "./style.css";
import "./sim-ui.css";
import "./public-ui.css";
import "./screen.css";
import type { Muni, Data } from "./types";
import { loadData } from "./data";
import { $, rng, morph, nm, nameFs, qa } from "./dom";
import type { Empire } from "./types";
import { G, setGame, newGame, SIM } from "./store";
import { computeArcs, makeComarques, calcInscribed, type Arc } from "./geo";
import { initEffects, clearFlashes } from "./effects";
import { initHighlights, clearHighlightCache, dimBorders, setBattleFocus, spinFocus, spinMuniFocus, clearBattleFocus, focusKeep, getBattleFocusIds, resetBattleFocusState } from "./highlights";
import { setRankPrev, rankList, closeRank, showRank } from "./ranking";
import { reducedMotion } from "./dom";
import { initCamera, sz, sc, toW, fitAll, frame, stopCam, camIdle, bb, camBusy, lastIds, idleView, setIdle, setLastIds, resetBounds } from "./camera";
import { parseSimState } from "./sim-export";
import { exportSimFile } from "./sim-storage";
import { type Snap, createSnap, updateRedoButtons, applySnapToGame } from "./snapshots";
import { initSimBattle, runBattle, resetSimStats, setSimStats, getSimStats } from "./sim-battle";
import { initLibreUI, renderLibreTargets, reframeLibre, showLibreGameOver, showLibreVictory } from "./libre-ui";
import { initDoble, hideDoblePopup } from "./doble";
import { watchFrames } from "./perf";
import { initCredits } from "./credits";
import { PAL } from "./colors";
import { initConquest, cancelFusion, runFusion, massacreFusion, hideMassacre, pulseBorder, contactD } from "./conquest";
import { initGameEnd, fin, resetFinal, finalLocked } from "./game-end";
import { showBattleBanner } from "./banner";
import { asset } from "./assets.ts";
import { TT, DEV_TOOLS, ttOpen, initTikTok } from "./tiktok";
import { resetFusion, syncEmblems, setEmblemFocus, type FusionCtx } from "../fusion";
import { sfx } from "./sound";
import { openSoundPanel } from "./sound-panel";
import { getAttackableNeighbors, libreFollowIds } from "./libre";
import { createLibreMode, loadLibreSave, type LibreRuntime } from "./libreMode";
import { badgeUrl } from "./emblem";
import { ESCUDOS_MUNI, ESCUDOS_COMARCA } from "./escudos-disponibles";
import { sfxX } from "./sound-extra";
import { delayMs } from "./timing";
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
type UMode = "m" | "c" | "p";
let UM: UMode = "m";   // unidades del mapa: "m" municipios · "c" comarcas
const UL = () => UM == "p" ? { pl: "provincias", ab: "prov.", un: "Provincia" } : UM == "c" ? { pl: "comarques", ab: "com.", un: "Comarca" } : { pl: "municipis", ab: "mun.", un: "Municipi" };
const simKey = (k: UMode) => k == "p" ? "cc_simp_state" : k == "c" ? "cc_simc_state" : "cc_sim_state";
const SK = () => simKey(UM);
const unitList = (k: UMode) => k == "p" ? provincias()!.M : k == "c" ? buildCom().M : MM;
const LIBRE_KEY = "cc_libre_state";
const scope = () => UM != "m" ? "" : ($("#sc") as HTMLSelectElement).value;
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
  const ids=getBattleFocusIds();
  syncEmblems(ctx,t,{scale,focusIds:ids.length?new Set(ids):undefined})},
 onTap:target=>{if(G?.mode!=="l"||libreGuard())return;const di=(target as Element|null)?.getAttribute("data-i");if(di==null)return;
  const ow=G.ow[+di];libreDef=ow!==undefined&&getAttackableNeighbors(G,i=>M[i][6],G.playerId).includes(ow)?ow:null;renderLibreTargets()}});

/* ---------- Unitats del mapa: municipis (947) → comarques ---------- */
const libreUnit=():UMode=>((document.getElementById("libre-unit") as HTMLSelectElement|null)?.value==="c"?"c":"m");
const libreKey=(k:UMode=UM)=>k==="c"?"cc_librec_state":LIBRE_KEY;
function syncContinue(){$("#bcp").style.display=hasSave(localStorage,"cc_simp_state")?"inline-block":"none";$("#bc").style.display=hasSave(localStorage,"cc_sim_state")?"inline-block":"none";$("#bcc").style.display=hasSave(localStorage,"cc_simc_state")?"inline-block":"none";$("#blc").style.display=hasSave(localStorage,libreKey(libreUnit()))?"inline-block":"none"}
const buildCom=()=>COM??=makeComarques(MM,byC,arcsM);
/** Canvia el mapa entre municipis i comarques (repinta els traçats, fronteres i context de fusió). */
function useUnits(k:UMode){
 if(k===UM)return;
 cancelFusion();resetFusion();
 resetBattleFocusState();setEmblemFocus(null);clearHighlightCache();highlightGroup.innerHTML="";clearContact();borderGroup.innerHTML="";
 $("#nx").textContent=k=="p"?"Siguiente batalla":"Següent batalla";
 UM=k;
 document.body.classList.toggle("spain",k==="p");
 let C:{M:Muni[];arcs:Arc[]}|null=null;
 if(k!="m"){C=k=="p"?provincias()!:buildCom();M=C.M;arcs=C.arcs}else{M=MM;arcs=arcsM}
 N=M.length;resetBounds();
 gg.innerHTML=M.map((m,i)=>`<path data-i="${i}" d="${m[3]}"${k!="m"?' fill-rule="evenodd"':""}/>`).join("");
 P=[...gg.children] as SVGPathElement[];
 svg.querySelector(".can-box")?.remove();
 if(k==="p"){
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  M.forEach((m,i)=>{if(m[7]==="35"||m[7]==="38"){const b=P[i].getBBox();x0=Math.min(x0,b.x);y0=Math.min(y0,b.y);x1=Math.max(x1,b.x+b.width);y1=Math.max(y1,b.y+b.height)}});
  if(x0<Infinity){
   const pad=Math.max(40,(x1-x0)*.05);
   const r=document.createElementNS("http://www.w3.org/2000/svg","rect");
   r.setAttribute("class","can-box");
   r.setAttribute("x",String(x0-pad));r.setAttribute("y",String(y0-pad));
   r.setAttribute("width",String(x1-x0+pad*2));r.setAttribute("height",String(y1-y0+pad*2));
   r.setAttribute("rx","48");r.setAttribute("pointer-events","none");
   r.style.cssText="fill:none;stroke:rgba(180,190,205,0.8);stroke-width:20";
   gg.before(r);
  }
 }
 ctx=mkCtx();
 byName.clear();byCodi.clear();M.forEach((m,i)=>{byName.set(m[0].trim().toLowerCase(),i);byCodi.set(String(m[7]),i)});
 const G2=k=="p"?provincias():k=="c"?COM:null;const P2=k=="p"?provincias():null;
 if(P2&&!P2.geo&&Object.keys(P2.flags).length){for(const m of P2.M){m[8]=m[4];m[9]=m[5];m[10]=150}P2.geo=true}   // con banderas no hay escudos que colocar
 if(G2&&!G2.geo){calcInscribed(G2,svg,P);G2.geo=true}}
/** Pantallas: menú (mapa entero de fondo) / partida (HUD) / simulación (panel de altura fija + controles). */
function showMenu(){resetFinal();setNext(false);closeAll();setIdle(true);useUnits("m");syncContinue();   // «Continuar» aparece en cuanto hay partida guardada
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
  if(!h)resetFinal();
  else if(finalLocked(h,pn))return;
  if(!h){if(!had||pn.classList.contains("leave"))return;if(reducedMotion()){pn.innerHTML="";return}pn.classList.add("leave");pnT=window.setTimeout(()=>{pn.classList.remove("leave");pn.innerHTML=""},280);return}
  clearTimeout(pnT);const wasLeaving=pn.classList.contains("leave");pn.classList.remove("leave");
  if(had&&!wasLeaving){const next=document.createElement("div");next.innerHTML=h;morph(pn,next)}else pn.innerHTML=h;
  if(noAnim)pn.querySelectorAll<HTMLElement>(".vs-card,.vs-card .vs-emb").forEach(el=>{el.style.animation="none"});
  if(!had||wasLeaving){pn.classList.remove("enter");void pn.offsetWidth;pn.classList.add("enter")}};
const libreRuntime:LibreRuntime={
  getUniverse:()=>({S:new Set(M.map((_,i)=>i)),popOf:i=>M[i][2]}),
  load:()=>loadLibreSave(localStorage,libreKey(libreUnit()),(libreUnit()==="c"?(COM?.M.length??buildCom().M.length):MM.length)),
  setSession(session,options){
    setGame({mode:"l",key:"",txt:"",S:session.S,ow:session.ow,E:session.E,round:session.round,last:"",over:0,lives:session.lives,playerId:session.playerId,libreOver:options.terminal?true:false});
    if(options.terminal)try{localStorage.removeItem(libreKey())}catch(e){}
    else if(options.save)saveLibreFromState()
  },
  patchState(next,options){
    G.lives=next.lives;G.libreOver=next.over;
    if(options.terminal)try{localStorage.removeItem(libreKey())}catch(e){}
    else if(options.save)saveLibreFromState()
  },
  snapshot:()=>({lives:G.lives??0,over:G.libreOver??false})
};
const libre=createLibreMode(libreRuntime);
export function libreGuard():boolean{return G.mode==="l"&&(G.libreOver??libre.isOver())}
const owner=(i:number)=>G.ow[i]??null;
let libreDef:number|null=null;

function refreshBorders(){
 syncFlags();
 clearHighlightCache();
 const byOwner=new Map<number,string[]>();
 const addArc=(id:number,d:string)=>{const arr=byOwner.get(id)||[];arr.push(d);byOwner.set(id,arr)};
 arcs.forEach(a=>{
  const x=owner(a.a),y=a.b===null?null:owner(a.b);
  if(x===null||y===null||x===y)return;
  addArc(x,a.d);addArc(y,a.d);
 });
 const existing=new Map<number,SVGPathElement>();
 (Array.from(borderGroup.children) as SVGPathElement[]).forEach(p=>{
  const id=Number(p.dataset.id);
  if(!byOwner.has(id))p.remove();else existing.set(id,p);
 });
 byOwner.forEach((parts,id)=>{
  const d=parts.join(""),c=col(id);
  let p=existing.get(id);
  if(p){
   if(p.getAttribute("d")!==d)p.setAttribute("d",d);
   if(p.getAttribute("stroke")!==c)p.setAttribute("stroke",c);
   return;
  }
  p=document.createElementNS("http://www.w3.org/2000/svg","path");
  p.setAttribute("d",d);
  p.setAttribute("fill","none");
  p.dataset.id=String(id);
  p.setAttribute("stroke",c);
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
 if(id=="dev-fin"&&DEV_TOOLS)forceLastBattle();
 if(id=="pl"){SIM.auto=true;renderCtl();if(waitNext)loop()}
 if(id=="pa"){SIM.auto=false;renderCtl()}   // la batalla en curso termina y luego se detiene
 if(id=="snd")el.textContent=sfx.toggle()?"🔇":"🔊";
 if(id=="ttb")ttOpen(true);
 if(id=="sndcfg")openSoundPanel();
 if(id=="exp")exportSim(UM);
 if(id=="sx"){setNext(false);SIM.auto=false;SIM.tok++;cancelFusion();resetFusion();clearBattleFocus();hideSimNav();showMenu()}
 if(el.dataset.s){SIM.speed=+el.dataset.s;[...el.parentNode!.querySelectorAll<HTMLElement>("[data-s]")].forEach(b=>b.className=b==el?"":"g")}
  if(id=="mn"){hideSimNav();showMenu();$("#note").innerHTML=""}
  if(id=="libre-again"){hideSimNav();showMenu();startLibre(G.playerId??undefined)}
  if(id=="libre-menu"){hideSimNav();showMenu();$("#note").innerHTML=""}
  if(el.dataset.t){battleLibre(+el.dataset.t)}
  if(id=="libre-confirm"){confirmarAtaqueLibre()}}
$("#pn").addEventListener("click",onPanelClick);
$("#ctl").addEventListener("click",onPanelClick);
sfx.speed=()=>SIM.speed;
/* El botón «Siguiente batalla» vive en #ctl, fuera del lienzo */
let waitNext=false;
function setNext(on:boolean){waitNext=on;const b=document.getElementById("nx");if(b)b.hidden=!on}
let simSeed=0,simEp="",simRng:()=>number=Math.random;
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
  if(UM==="p"){const f=provincias()!.flags[m[7]];return f?asset("banderas/"+f):badgeUrl(m[0])}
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
  `<div class="ico">${DEV_TOOLS?`<button class="g" id="rd-draw" disabled title="Repeteix sorteig" aria-label="Repeteix sorteig">🎲</button><button class="g" id="rd-bat" disabled title="Repeteix batalla" aria-label="Repeteix batalla">⚔️</button><button class="g" id="dev-fin" title="Última batalla (dev)" aria-label="Última batalla">🏁</button>`:""}<button class="g" id="snd" title="So" aria-label="So">${sfx.muted()?"🔇":"🔊"}</button><button class="g" id="exp" title="Desa la partida" aria-label="Desa la partida">💾</button>${DEV_TOOLS?`<button class="g" id="ttb" title="Ajustos TikTok" aria-label="Ajustos TikTok">📱</button><button class="g" id="sndcfg" title="Ajustos de so" aria-label="Ajustos de so">🎚️</button>`:""}<button class="g" id="sx" title="Tanca" aria-label="Tanca">✕</button></div>`;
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
[asset("icons/poblacion.svg"),asset("icons/castillo.svg")].forEach(s=>{const im=new Image();im.decoding="sync";im.src=s});
const vsChipsHtml=(e?:Empire)=>e?`<span class="vs-chip-row"><img class="vs-chip-ico vs-chip-ico-pop" src="${asset("icons/poblacion.svg")}" alt="" decoding="sync">${fmtPop(e.pop)} <span class="vs-chip-gold">(x${empMult(e).toFixed(1)})</span></span><span class="vs-chip-row"><img class="vs-chip-ico" src="${asset("icons/castillo.svg")}" alt="" decoding="sync">${e.m.size}</span>`:"";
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
   `<div class="vs-name">${id===null?"":`<img class="vs-emb" src="${embUrl(id)}" alt="" decoding="sync" width="32" height="32" data-n="${qa(lab(id))}" onerror="window.__embFb(this)">`}<div class="reel${id===null?(idle?" idle":" spinning"):""}"><b style="font-size:${nameFs(id===null?"":lab(id))}">${id===null?"":nm(lab(id))}</b></div></div>`+
   `<div class="vs-chips">${vsChipsHtml(e)}</div>`+
   `<div class="vs-dice">${dice}</div>`+`<div class="vs-sum"${settled.length&&e?"":' style="visibility:hidden"'}><span class="f">x ${m.toFixed(1)}</span><span class="r">${(sum*m).toFixed(1)}</span></div>`+`</div>`};
  return `<div class="versus"><div class="vs-side atk">${card(a,ra,"atk","",res==="a")}</div><img class="vs-mid" src="${UM==="p"?asset("icons/vs_icon_esp.png"):asset("icons/vs_icon.png")}" alt="VS"><div class="vs-side def">${card(d,rb,"def","",res==="d")}</div></div>`};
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
/** Sorteo del nombre: cada nombre sustituye al anterior con un fundido suave. */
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
 r.classList.remove("idle");r.classList.toggle("spinning",!last);r.classList.toggle("locked",last);card?.classList.toggle("locked",last);
 b.textContent=text;b.style.fontSize=nameFs(text);
 b.style.opacity="";b.style.transform="";b.classList.remove("tick");
 if(bAlt){bAlt.textContent="";bAlt.style.opacity="0";bAlt.style.transform=""}
 els.cur=0;els.hasText=true;
 if(!rm&&typeof b.animate==="function"&&(last||stepMs>=60)){
  const dur=last?320:Math.max(40,Math.min(160,Math.round(stepMs*0.8)));
  slotAnims[kind].push(b.animate([{opacity:0,transform:"scale(.94)"},{opacity:1,transform:"none"}],{duration:dur,easing:"ease-out"}));
 }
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
const populateLibreUnits=()=>{const list=libreUnit()==="c"?buildCom().M:MM;$("#sc-libre").innerHTML=list.map((m,i)=>`<option value="${i}">${m[0]}</option>`).join("")};
populateLibreUnits();
const luEl=document.getElementById("libre-unit") as HTMLSelectElement|null;
if(luEl)luEl.onchange=()=>{populateLibreUnits();syncContinue()};
$("#bl-aleatori").onclick=()=>{const sel=$<HTMLSelectElement>("#sc-libre");sel.value=String(Math.floor(Math.random()*sel.options.length));};
$("#bl").onclick=()=>{const v=$<HTMLSelectElement>("#sc-libre").value;startLibre(v?+v:undefined);};
$("#blc").onclick=()=>continueLibre();
$("#bs").onclick=()=>{void requestNewSim("m")};
$("#bsc").onclick=()=>{void requestNewSim("c")};
$("#bc").onclick=()=>continueSim("m");
$("#bcc").onclick=()=>continueSim("c");
if(DEV_TOOLS){
}
function forceLastBattle(){
 if(!G||G.mode==="l"||G.E.size<=2)return;
 SIM.tok++;cancelFusion();resetFusion();clearBattleFocus();setNext(false);
 const units=[...G.S];
 // Elegimos 2 extremos opuestos por posición X (o Y si el ámbito es muy vertical)
 const sortedX=[...units].sort((i,j)=>M[i][4]-M[j][4]);
 const sortedY=[...units].sort((i,j)=>M[i][5]-M[j][5]);
 const spanX=Math.abs(M[sortedX[sortedX.length-1]][4]-M[sortedX[0]][4]);
 const spanY=Math.abs(M[sortedY[sortedY.length-1]][5]-M[sortedY[0]][5]);
 const sorted=spanX>=spanY?sortedX:sortedY;
 const seedA=sorted[0],seedB=sorted[sorted.length-1];
 // Reconstruimos 2 imperios contiguos reales por BFS simultáneo
 const side=new Map<number,number>([[seedA,0],[seedB,1]]);
 const q=[seedA,seedB];
 for(let qi=0;qi<q.length;qi++){
  const u=q[qi],s=side.get(u)!;
  for(const v of M[u][6]){if(G.S.has(v)&&!side.has(v)){side.set(v,s);q.push(v)}}
 }
 const a=G.ow[seedA],b=G.ow[seedB]===a?G.ow[sorted[Math.floor(sorted.length/2)]]:G.ow[seedB];
 const empA=G.E.get(a)!,empB=G.E.get(b)!;
 empA.m.clear();empB.m.clear();empA.pop=0;empB.pop=0;
 G.E.clear();G.E.set(a,empA);G.E.set(b,empB);
 for(const u of units){
  const target=side.get(u)===1?b:a;
  const emp=target===a?empA:empB;
  G.ow[u]=target;emp.m.add(u);emp.pop+=M[u][2];
 }
 for(const i of G.S)paint(i);
 refreshFront();setHud();scheduleSync();
 loop({a,d:b});
}
/* ---------- Importar / exportar partida (JSON) ---------- */
function toast(t:string){const e=document.createElement("div");e.className="toast";e.textContent=t;document.body.appendChild(e);setTimeout(()=>e.remove(),2600)}
let saveWarned=false;
function warnSaveFailure(t:string){if(saveWarned)return;saveWarned=true;toast(t)}
function saveOk(){saveWarned=false}
function confirmOverwrite():Promise<boolean>{
  return new Promise(resolve=>{
    const d=document.createElement("dialog");
    d.className="confirm-overwrite";
    d.innerHTML=`<p>Ja tens una partida desada en aquest mode.</p><p>Si comences una partida nova, perdràs l'estat actual. Si vols conservar-la, exporta-la abans de continuar.</p><div class="row"><button class="g" id="confirm-cancel" type="button">Cancel·lar</button><button class="g" id="confirm-ok" type="button">Nova partida</button></div>`;
    document.body.appendChild(d);
    const close=(v:boolean)=>{d.close();resolve(v)};
    d.querySelector("#confirm-cancel")!.addEventListener("click",()=>close(false));
    d.querySelector("#confirm-ok")!.addEventListener("click",()=>close(true));
    d.addEventListener("cancel",e=>{e.preventDefault();close(false)});
    d.addEventListener("click",e=>{if(e.target===d)close(false)});
    d.showModal();
  });
}
async function requestNewSim(kind:UMode){
  if(hasSave(localStorage,simKey(kind))&&!(await confirmOverwrite()))return;
  startSim(kind);
}
/* Format de fitxer SIMPLE (versio 2): només cal llistar els imperis. Els municipis que no hi surten són independents. */
const byName=new Map<string,number>(),byCodi=new Map<string,number>();
M.forEach((m,i)=>{byName.set(m[0].trim().toLowerCase(),i);byCodi.set(String(m[7]),i)});
/* Converteix qualsevol format acceptat (simple v2, antic intern o 'conquestcat-simulation') a l'estat intern. */
function parseSim(j:any){return parseSimState(j,{unitMode:UM,unitPlural:UL().pl,M,byCodi,byName,byC})}
function exportSim(kind:UMode=UM){exportSimFile(kind,unitList(kind),toast)}

$("#bx").onclick=()=>exportSim("m");
$("#bxc").onclick=()=>exportSim("c");
$("#bic").onclick=()=>$<HTMLInputElement>("#fic").click();
$("#bi").onclick=()=>$<HTMLInputElement>("#fi").click();
const onImport=(kind:UMode)=>async(e:Event)=>{
 const inp=e.target as HTMLInputElement,f=inp.files?.[0];inp.value="";if(!f)return;
 try{useUnits(kind);const st=parseSim(JSON.parse(await f.text()));if(!validState(st,M.length))throw new Error("bad");
  const c=kind!="m"?"":typeof st.c==="string"&&byC[st.c]?st.c:"";
  const key=simKey(kind);if(!writeSave(localStorage,key,makeSave({seed:st.seed,ep:String(st.ep||"").slice(0,4),c,round:st.round,S:st.S,ow:st.ow,E:st.E},"sim"))){toast("No s'ha pogut desar la partida importada");return}
  if(kind=="m")$<HTMLSelectElement>("#sc").value=c;$("#note").innerHTML="";toast("Partida importada");continueSim(kind)}
 catch(x:any){useUnits("m");toast(x?.message&&x.message!=="bad"?x.message:"El fitxer no és una partida vàlida")}};
$<HTMLInputElement>("#fi").onchange=onImport("m");
$<HTMLInputElement>("#fic").onchange=onImport("c");
const withProv=(fn:()=>void)=>async()=>{if(await loadProvincias())fn();else toast("Falta public/provincias.json")};
$("#bsp").onclick=withProv(()=>requestNewSim("p"));
$("#bcp").onclick=withProv(()=>continueSim("p"));
$("#bxp").onclick=withProv(()=>exportSim("p"));
$("#bip").onclick=withProv(()=>$<HTMLInputElement>("#fip").click());
$<HTMLInputElement>("#fip").onchange=onImport("p");
watchTexts(()=>UM==="p");
syncContinue();
function startSim(kind:UMode="m"){libreDef=null;lastWasDouble=false;resetSimStats();useUnits(kind);
 snapDraw=snapBat=null;leaderId=null;setRedo();
 closeAll();colIdx.clear();resetFusion();
 clearBattleFocus();
 const c=kind!="m"?"":$<HTMLSelectElement>("#sc").value;
 simSeed=Math.floor(Math.random()*1e9);
 simRng=rng(simSeed);
 simEp="";
 const S=new Set<number>(c?byC[c]:M.map((_,i)=>i));
 SIM.tok++;stopCam();P.forEach(p=>{p.setAttribute("class","");p.style.cssText=""});
 setGame(newGame("s",{S}));
 P.forEach((p,i)=>{if(!S.has(i)){p.style.fill="#17212f";p.style.stroke="#243049"}});
 S.forEach(i=>{G.ow[i]=i;G.E.set(i,{m:new Set([i]),pop:M[i][2]});paint(i)});
 setRankPrev(new Map([...G.E.keys()].map(id=>[id,{pos:-1,size:1}])));
 refreshBorders();
 
 hideMenu(true);frame([...G.S],0);renderCtl();setHud();msg(vsCards(null,null,[],[],undefined,true)+nxt());

 scheduleSync();saveSimState();}
function saveLibreFromState(){const ok=writeSave(localStorage,libreKey(),makeSave({seed:simSeed,ep:simEp,c:scope(),round:G.round,S:[...G.S],ow:G.ow,E:[...G.E.entries()].map(([id,e])=>[id,{m:[...e.m],pop:e.pop}] as SavedEmpire),lives:G.lives,playerId:G.playerId},"libre"));if(!ok){console.warn("No s'ha pogut desar la partida lliure");warnSaveFailure("No s'ha pogut desar la partida lliure. Comprova l'espai del navegador.")}else saveOk()}
function saveSimState(){if(G.mode==="l"){libreRuntime.patchState({lives:G.lives??0,over:G.libreOver??false},{save:true});return}const ok=writeSave(localStorage,SK(),makeSave({seed:simSeed,ep:simEp,c:scope(),round:G.round,S:[...G.S],ow:G.ow,E:[...G.E.entries()].map(([id,e])=>[id,{m:[...e.m],pop:e.pop}] as SavedEmpire),doblePos,stats:getSimStats()},"sim"));if(!ok){console.warn("No s'ha pogut desar la partida");warnSaveFailure("No s'ha pogut desar la partida. Comprova l'espai del navegador.")}else saveOk()}
function continueSim(kind:UMode="m"){libreDef=null;lastWasDouble=false;setSimStats((kind=="c"?undefined:undefined));snapDraw=snapBat=null;leaderId=null;setRedo();closeAll();colIdx.clear();setRankPrev(null);const key=simKey(kind);const limit=unitList(kind).length;const st=readSave(localStorage,key,limit,"sim");if(!st){toast("Partida guardada no vàlida; comença una partida nova");return}useUnits(kind);resetFusion();clearBattleFocus();simSeed=st.seed;simEp=String(st.ep||"");doblePos=typeof st.doblePos==="number"&&Number.isInteger(st.doblePos)&&st.doblePos>=0&&st.doblePos<3?st.doblePos:0;setSimStats(st.stats);simRng=rng(simSeed);SIM.tok++;stopCam();P.forEach(p=>{p.setAttribute("class","");p.style.cssText=""});const r=restoreState(st);const S=r.S;setGame(newGame("s",{S,round:st.round}));G.ow=r.ow;G.E=r.E;P.forEach((p,i)=>{if(!S.has(i)){p.style.fill="#17212f";p.style.stroke="#243049"}});G.E.forEach((e,id)=>e.m.forEach(i=>{G.ow[i]=id}));G.E.forEach((e,id)=>e.m.forEach(i=>paint(i)));fixColors();refreshBorders();scheduleSync();hideMenu(true);frame([...G.S],0);if(G.E.size<=1)fin();else{renderCtl();setHud();msg(vsCards(null,null,[],[],undefined,true)+`<div class="vs-round">Simulació restaurada · <b>${G.E.size}</b> imperis · batalla ${G.round+1}</div>`+nxt())}}
function startLibre(muniId?:number){
  useUnits(libreUnit());snapDraw=snapBat=null;leaderId=null;setRedo();closeAll();colIdx.clear();resetFusion();clearBattleFocus();libreDef=null;
  const si=Math.floor(Math.random()*1e9);simSeed=si;simRng=rng(simSeed);simEp="";SIM.tok++;stopCam();P.forEach(p=>{p.setAttribute("class","");p.style.cssText=""});
  const id=muniId!==undefined?muniId:Math.floor(Math.random()*M.length);
  const livesEl=document.getElementById("libre-lives") as HTMLSelectElement|null;
  const lives=Math.max(1,parseInt(livesEl?.value||"5",10)||5);
  libre.start(id,lives);
  P.forEach((p,i)=>{paint(i);});
  fixColors();refreshBorders();scheduleSync();
  
  hideMenu(true);frame([...G.S],0);renderCtl();setHud();renderLibreTargets();reframeLibre(650);
  try{localStorage.removeItem(LIBRE_KEY)}catch(e){}
}
function continueLibre(){
  libreDef=null;snapDraw=snapBat=null;leaderId=null;setRedo();closeAll();colIdx.clear();resetFusion();clearBattleFocus();
  const result=libre.continueResult();
  if(result.status==="missing"||result.status==="invalid"){toast("Partida lliure no vàlida; comença una partida nova");return}
  useUnits(libreUnit());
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
    case"lose":setHud();{const h=$("#h1");h.classList.remove("life-lost");void h.offsetWidth;h.classList.add("life-lost")}reframeLibre(650);renderLibreTargets();return;
    case"gameOver":setHud();showLibreGameOver();return;
    case"uninvolved":reframeLibre(650);renderLibreTargets();return;
    case"invalid":
      console.error("Decisió de batalla lliure no vàlida", input);
      toast("Estat de batalla no vàlid; recarrega la partida");
      return;
  }
}
function battleLibre(def:number){if(libreGuard())return;const atk=G.playerId??-1;if(atk<0)return;battle(atk,def)}
function spin(c:number[],fin:number,cls:string,cb:()=>void){const kind:"atk"|"def"=cls==="rl"?"atk":"def";
 // Atacantes: c son CLAVES de imperio (se usan tal cual; G.ow[clave] puede apuntar a otro imperio si le quitaron el municipio fundador).
 // Defensores: c son municipios → imperio dueño. Se ilumina la frontera EXTERIOR de todo el imperio (renderHighlights).
 const emp=(i:number)=>kind==="atk"?i:G.ow[i];
 // Secuencia del sorteo (de imperios, no de municipios: dos fronteras del mismo imperio mostrarían el mismo nombre).
 // Se construye de atrás adelante desde el resultado final: dos slots consecutivos nunca son el mismo (a,b,a,c,a,c ✔ · a,b,c,c,c ✖).
  const fe=emp(fin),pool=[...new Set([...c.map(emp),fe])];
  const n=pool.length>1?(kind==="atk"?(pool.length>=6?22:18):16):1;
  const seq:number[]=new Array(n);
  seq[n-1]=fe;for(let k=n-2;k>=0;k--){const o=pool.filter(x=>x!==seq[k+1]);seq[k]=o[Math.floor(Math.random()*o.length)]}
   const stepDelay=(step:number)=>{
    const span=kind==="atk"?26:18,t=Math.max(0,Math.min(1,1-(n-2-step)/span));
    // Empieza rápido ("trrrrrr") y desacelera de forma más lenta y progresiva, sin pausa al final.
    const eased = Math.pow(t, 5);

    return kind === "atk"
      ? 24 + eased * 260
      : 26 + eased * 270;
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
 if(TT.on&&!announced&&G.round%3>0){   // la primera batalla no lleva rótulo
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
  dobleConquista = UM !== "p" && (G.round % 3 === doblePos);
  const a=fx&&fr.has(fx.a)?fx.a:ids[Math.floor(simRng()*ids.length)];
 // Precarga anticipada de los escudos candidatos del defensor en segundo plano durante el sorteo del atacante y el zoom.
 if(!reducedMotion()){const pre=new Set<number>(fr.get(a)!.map(j=>G.ow[j]!));pre.forEach(id=>{if(!embFinal.has(emblemUrl(id)))loadEmb(id)})}
msg(vsCards(null,null,[],[]));
  spin(ids,a,"rl",()=>{setBattleFocus({atk:a,cands:fr.get(a)!.map(j=>G.ow[j]!)});const tokA=SIM.tok;frame([...G.E.get(a)!.m,...fr.get(a)!],550);msg(vsCards(a,null,[],[]));
  const l=fr.get(a)!,d=fx&&l.includes(fx.d)?fx.d:l[Math.floor(simRng()*l.length)];
  if(tokA!==SIM.tok)return;
  spin(l,d,"rd",()=>{setBattleFocus({atk:a,def:G.ow[d]});const tok=SIM.tok;frame([...G.E.get(a)!.m,...G.E.get(G.ow[d])!.m],450).then(camIdle).then(()=>{if(tok===SIM.tok)battle(a,G.ow[d])})})})}
function battle(a:number,d:number){runBattle(a,d)}

/* ---------- Massacre: destello rojo en la frontera + temblor de cámara ---------- */
initEffects(svg);

/* ---------- Repetir sorteig / batalla (botones fuera del lienzo, no salen en la grabación) ---------- */
let snapDraw:Snap|null=null,snapBat:Snap|null=null,leaderId:number|null=null;
function takeSnap():Snap{return createSnap(doblePos,dobleConquista,colIdx)}
function setRedo(){updateRedoButtons(snapDraw,snapBat)}
/** Vuelve al estado guardado y corta cualquier animación en curso. El RNG NO se rebobina: al repetir sale un resultado distinto. */
function restoreSnap(sn:Snap){
 SIM.tok++;stopCam();cancelFusion();resetFusion();
 hideDoblePopup();closeAll();hideMassacre();setNext(false);clearBattleFocus();clearFlashes();
 P.forEach(p=>p.classList.remove("pop","dim"));
 applySnapToGame(sn,colIdx);lastWasDouble=false;
 doblePos=sn.doblePos;dobleConquista=sn.dobleConquista;setRankPrev(sn.rank?new Map(sn.rank):null);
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
initConquest({M:()=>M,arcs:()=>arcs,ctx:()=>ctx,owner,lab,col,paint,refreshBorders,refreshFront,scheduleSync,saveSimState});
initGameEnd({M:()=>M,unit:()=>UM,UL,SK,seed:()=>simSeed,scope,emblemUrl,msg,libreGuard,closeAll:()=>closeAll(),refreshFront,scheduleSync,hideSimNav,setNext,stopPanelTimer:()=>clearTimeout(pnT),wasDouble:()=>lastWasDouble});
initFlags({gg,emblems:emb,P:()=>P,path:i=>M[i][3],empires:()=>[...G.E].map(([id,e])=>[id,e.m]),on:()=>UM==="p"&&Object.keys(provincias()?.flags??{}).length>0,
 flag:id=>{const f=provincias()?.flags[M[id][7]];return f?asset("banderas/"+f):null}});
initHighlights({M:()=>M,P:()=>P,arcs:()=>arcs,owner,col,paint,setEmblemFocus,clearContact,highlightGroup,borderGroup});
initLibreUI({M:()=>M,highlightGroup,getLibreDef:()=>libreDef,msg,vsCards,lab,setNext,closeAll,hideSimNav});
initSimBattle({noExtras:()=>UM==="p",rng:()=>simRng(),empMult,vsCards,msg,showContact,contactLevel,contactBurst,contactD,clearBattleFocus,scheduleSync,refreshFront,saveSimState,runFusion,massacreFusion,neighEmpires,neighborMunis,afterBattle,battleLibreResult,onBattleStart:(a,d)=>{snapBat=takeSnap();snapBat.a=a;snapBat.d=d;setRedo();rerollSide={atk:false,def:false};if(G.mode==="l")dobleConquista=false},onResolveStart:()=>{lastWasDouble=false;if(G.mode==="l"){libreDef=null;highlightGroup.querySelectorAll('[data-def-sel="1"]').forEach(el=>el.remove())}},isDobleConquista:()=>dobleConquista,clearDobleConquista:()=>{dobleConquista=false},setRerollSide:(side,val)=>{rerollSide[side]=val},T});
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